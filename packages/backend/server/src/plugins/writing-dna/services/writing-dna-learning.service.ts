import {
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';

import { BadRequest, JobQueue, OnEvent, OnJob } from '../../../base';
import { PermissionAccess } from '../../../core/permission';
import { Models } from '../../../models';
import {
  BUILTIN_WRITING_CONTEXTS,
  CONTEXT_LABELS,
  CreateCustomProfileSchema,
  DEFAULT_FEATURE_CONFIG,
  ExplanationDnaSchema,
  ExpressionDnaSchema,
  GrammarDnaSchema,
  IngestSampleSchema,
  ManualOverridesSchema,
  ResetProfileSchema,
  StructureDnaSchema,
  ToneDnaSchema,
  UpdatePreferencesSchema,
  UpdateProfileSchema,
  VocabularyDnaSchema,
} from '../schemas/writing-dna.schema';
import { WritingDnaLinguisticsService } from './writing-dna-linguistics.service';
import { WritingDnaMiddlewareService } from './writing-dna-middleware.service';
import {
  normalizeForFingerprint,
  sha256Text,
  WritingDnaProvenanceService,
} from './writing-dna-provenance.service';

declare global {
  interface Jobs {
    'research.writingDna.learnDoc': {
      workspaceId: string;
      docId: string;
      userId?: string;
    };
  }
}

@Injectable()
export class WritingDnaLearningService {
  private readonly logger = new Logger(WritingDnaLearningService.name);

  constructor(
    private readonly models: Models,
    private readonly linguistics: WritingDnaLinguisticsService,
    private readonly provenance: WritingDnaProvenanceService,
    private readonly middleware: WritingDnaMiddlewareService,
    private readonly ac: PermissionAccess,
    @Optional() private readonly queue?: JobQueue
  ) {}

  @OnEvent('doc.updated')
  async onDocUpdated(payload: Events['doc.updated']) {
    if (!this.queue) return;
    try {
      await this.queue.add(
        'research.writingDna.learnDoc',
        {
          workspaceId: payload.workspaceId,
          docId: payload.docId,
        },
        {
          jobId: `writing-dna/${payload.workspaceId}/${payload.docId}`,
          delay: 15_000,
          attempts: 1,
        }
      );
    } catch {
      // Background optimization should never throw on doc save
    }
  }

  @OnJob('research.writingDna.learnDoc')
  async handleBackgroundLearnDocJob(
    payload: Jobs['research.writingDna.learnDoc']
  ) {
    const db = this.models.writingDna.client;
    const [docRecord, snapshot] = await Promise.all([
      db.workspaceDoc.findUnique({
        where: {
          workspaceId_docId: {
            workspaceId: payload.workspaceId,
            docId: payload.docId,
          },
        },
      }),
      db.snapshot.findUnique({
        where: {
          workspaceId_id: {
            workspaceId: payload.workspaceId,
            id: payload.docId,
          },
        },
      }),
    ]);
    if (!snapshot) return;

    const targetUserId =
      payload.userId ?? snapshot.updatedBy ?? snapshot.createdBy ?? undefined;
    if (!targetUserId) {
      this.logger.debug(
        `Skipping doc ${payload.docId} with no user attribution`
      );
      return;
    }

    const pref = await this.models.writingDna.getPreference(targetUserId);
    if (pref && !pref.learningEnabled) return;

    await this.ingestDocSnapshotForUser({
      userId: targetUserId,
      workspaceId: payload.workspaceId,
      docId: payload.docId,
      docTitle: docRecord?.title ?? undefined,
      blob: snapshot.blob,
      snapshotCreatedBy: snapshot.createdBy,
      snapshotUpdatedBy: snapshot.updatedBy,
      explicitOptIn: false,
    });
  }

  async ingestDocSnapshotForUser(params: {
    userId: string;
    workspaceId: string;
    docId: string;
    docTitle?: string;
    blob: Uint8Array;
    snapshotCreatedBy?: string | null;
    snapshotUpdatedBy?: string | null;
    explicitOptIn?: boolean;
  }): Promise<{ learned: boolean; reason?: string; contextKey?: string }> {
    const pref = await this.models.writingDna.getPreference(params.userId);
    if (pref && !pref.learningEnabled && !params.explicitOptIn) {
      return { learned: false, reason: 'learning_disabled' };
    }

    const excludedDocIds = Array.isArray(pref?.excludedDocIds)
      ? (pref.excludedDocIds as string[])
      : [];

    const researchDoc = await this.models.research
      .getDocumentByDocId(params.workspaceId, params.docId)
      .catch(() => null);

    const extracted = await this.provenance.extractVerifiedUserTextFromSnapshot(
      {
        userId: params.userId,
        blob: params.blob,
        docTitle: params.docTitle,
        snapshotCreatedBy: params.snapshotCreatedBy,
        snapshotUpdatedBy: params.snapshotUpdatedBy,
        excludedDocIds,
        docId: params.docId,
        isResearchDocument: Boolean(researchDoc),
        explicitOptIn: params.explicitOptIn,
      }
    );

    if (extracted.skippedReasons.excludedDoc) {
      return { learned: false, reason: 'excluded_doc' };
    }
    if (extracted.skippedReasons.collaboratorDoc) {
      return { learned: false, reason: 'collaborator_authored' };
    }
    if (!extracted.acceptedText || extracted.wordCount < 25) {
      return { learned: false, reason: 'insufficient_original_words' };
    }

    const existingDup = await this.models.writingDna.findSampleByHash(
      params.userId,
      extracted.contentHash
    );
    if (existingDup) {
      return { learned: false, reason: 'duplicate_sample' };
    }

    await this.applySampleAndRefreshProfile({
      userId: params.userId,
      workspaceId: params.workspaceId,
      docId: params.docId,
      contextKey: extracted.contextKey,
      sourceType: params.explicitOptIn ? 'external_opt_in' : 'doc_edit',
      text: extracted.acceptedText,
      contentHash: extracted.contentHash,
      wordCount: extracted.wordCount,
    });

    return {
      learned: true,
      contextKey: extracted.contextKey,
    };
  }

  private async applySampleAndRefreshProfile(params: {
    userId: string;
    workspaceId?: string | null;
    docId?: string | null;
    contextKey: string;
    sourceType: 'doc_edit' | 'manual_sample' | 'external_opt_in';
    text: string;
    contentHash: string;
    wordCount: number;
    fetchImpl?: typeof fetch;
  }) {
    const signals = this.linguistics.analyzeTextDeterministically(params.text);
    const deepLlm = await this.linguistics.extractDeepSignalsWithLlm(
      params.text,
      params.fetchImpl
    );

    const sample = await this.models.writingDna.createSample({
      userId: params.userId,
      workspaceId: params.workspaceId ?? null,
      docId: params.docId ?? null,
      contextKey: params.contextKey,
      sourceType: params.sourceType,
      contentHash: params.contentHash,
      wordCount: params.wordCount,
      excerpt: params.text.slice(0, 500),
      extractedSignals: {
        deterministic: signals,
        ...(deepLlm ? { llm: deepLlm } : {}),
      } as any,
      provenanceStatus: 'accepted',
      included: true,
    });

    const existing = await this.models.writingDna.getProfile(
      params.userId,
      params.contextKey
    );

    const merged = this.linguistics.mergeSignalsIntoProfile({
      contextKey: params.contextKey,
      existingSampleCount: existing?.sampleCount ?? 0,
      existingWordCount: existing?.wordCount ?? 0,
      existingVocabulary: existing?.vocabularyDna,
      existingGrammar: existing?.grammarDna,
      existingStructure: existing?.structureDna,
      existingTone: existing?.toneDna,
      existingExplanation: existing?.explanationDna,
      existingExpression: existing?.expressionDna,
      manualOverrides: existing?.manualOverrides,
      signals,
      deepLlm,
    });

    const nextVersion = (existing?.version ?? 0) + 1;
    const saved = await this.models.writingDna.upsertProfile(
      params.userId,
      params.contextKey,
      {
        label:
          existing?.label ??
          CONTEXT_LABELS[params.contextKey] ??
          params.contextKey,
        isCustom:
          existing?.isCustom ??
          !BUILTIN_WRITING_CONTEXTS.includes(params.contextKey as any),
        version: nextVersion,
        confidence: merged.confidence,
        sampleCount: merged.sampleCount,
        wordCount: merged.wordCount,
        vocabularyDna: merged.vocabularyDna as any,
        grammarDna: merged.grammarDna as any,
        structureDna: merged.structureDna as any,
        toneDna: merged.toneDna as any,
        explanationDna: merged.explanationDna as any,
        expressionDna: merged.expressionDna as any,
      }
    );

    if (
      nextVersion === 1 ||
      Object.keys(merged.evolutionDelta).length > 0 ||
      nextVersion % 3 === 0
    ) {
      await this.models.writingDna.createSnapshot({
        userId: params.userId,
        profileId: saved.id,
        contextKey: params.contextKey,
        version: nextVersion,
        snapshotData: {
          vocabularyDna: merged.vocabularyDna,
          grammarDna: merged.grammarDna,
          structureDna: merged.structureDna,
          toneDna: merged.toneDna,
          explanationDna: merged.explanationDna,
          expressionDna: merged.expressionDna,
        } as any,
        evolutionDelta: merged.evolutionDelta as any,
      });
    }

    this.middleware.invalidateUserCache(params.userId);
    return { sample, profile: saved };
  }

  async ingestExplicitSample(
    userId: string,
    rawBody: unknown,
    fetchImpl?: typeof fetch
  ) {
    const parsed = IngestSampleSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid writing sample payload.'
      );
    }

    const { text, sourceType, docId, workspaceId } = parsed.data;
    const { cleanedText, aiBlocksSkipped } =
      sourceType === 'external_opt_in'
        ? { cleanedText: text, aiBlocksSkipped: 0 }
        : await this.provenance.filterTextAgainstAiFingerprints(userId, text);

    if (!cleanedText.trim()) {
      throw new BadRequest(
        'Provided text appears to be previously AI-generated and cannot be learned as your voice.'
      );
    }

    const wordCount = cleanedText.split(/\s+/).filter(Boolean).length;
    if (wordCount < 15) {
      throw new BadRequest(
        'Please provide at least 15 words of original writing so the engine can extract meaningful patterns.'
      );
    }

    const contentHash = sha256Text(normalizeForFingerprint(cleanedText));
    const dup = await this.models.writingDna.findSampleByHash(
      userId,
      contentHash
    );
    if (dup) {
      return {
        duplicate: true,
        aiBlocksSkipped,
        sample: dup,
      };
    }

    const contextKey =
      parsed.data.contextKey ??
      this.provenance.inferContextFromDocument({ text: cleanedText });

    const res = await this.applySampleAndRefreshProfile({
      userId,
      workspaceId,
      docId,
      contextKey,
      sourceType,
      text: cleanedText,
      contentHash,
      wordCount,
      fetchImpl,
    });

    return {
      duplicate: false,
      aiBlocksSkipped,
      ...res,
    };
  }

  async analyzeWorkspaceForUser(userId: string, workspaceId: string) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    const db = this.models.writingDna.client;
    const docs = await db.workspaceDoc.findMany({
      where: { workspaceId, blocked: false },
      take: 40,
    });

    let processed = 0;
    let learned = 0;

    for (const meta of docs) {
      if (meta.docId === workspaceId) continue;
      try {
        await this.ac
          .user(userId)
          .workspace(workspaceId)
          .doc(meta.docId)
          .assert('Doc.Read');
      } catch {
        continue;
      }

      const snap = await db.snapshot.findUnique({
        where: { workspaceId_id: { workspaceId, id: meta.docId } },
      });
      if (!snap) continue;
      processed += 1;
      const res = await this.ingestDocSnapshotForUser({
        userId,
        workspaceId,
        docId: meta.docId,
        docTitle: meta.title ?? undefined,
        blob: snap.blob,
        snapshotCreatedBy: snap.createdBy,
        snapshotUpdatedBy: snap.updatedBy,
        explicitOptIn: false,
      });
      if (res.learned) learned += 1;
    }

    return { processed, learned };
  }

  async getOverview(userId: string) {
    let pref = await this.models.writingDna.getPreference(userId);
    if (!pref) {
      pref = await this.models.writingDna.upsertPreference(userId, {});
    }
    const [profiles, samples, snapshots] = await Promise.all([
      this.models.writingDna.listProfiles(userId),
      this.models.writingDna.listSamples(userId, undefined, 30),
      this.models.writingDna.listSnapshots(userId, undefined, 20),
    ]);

    const totalSamples = profiles.reduce((sum, p) => sum + p.sampleCount, 0);
    const totalWords = profiles.reduce((sum, p) => sum + p.wordCount, 0);
    const minSamples = pref?.minSamplesThreshold ?? 0;
    const minWords = pref?.minWordsThreshold ?? 0;
    const activeReadyProfiles = profiles.filter(
      p => p.sampleCount >= minSamples && p.wordCount >= minWords
    );

    return {
      preference: {
        ...pref,
        featureConfig: {
          ...DEFAULT_FEATURE_CONFIG,
          ...(pref.featureConfig as Record<string, boolean>),
        },
        excludedDocIds: Array.isArray(pref.excludedDocIds)
          ? (pref.excludedDocIds as string[])
          : [],
      },
      readiness: {
        ready: activeReadyProfiles.length > 0,
        minSamplesRequired: pref.minSamplesThreshold,
        minWordsRequired: pref.minWordsThreshold,
        totalSamples,
        totalWords,
        readyProfileCount: activeReadyProfiles.length,
      },
      builtinContexts: BUILTIN_WRITING_CONTEXTS.map(key => ({
        contextKey: key,
        label: CONTEXT_LABELS[key] ?? key,
      })),
      profiles,
      samples,
      snapshots,
    };
  }

  async updatePreferences(userId: string, rawBody: unknown) {
    const parsed = UpdatePreferencesSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid preferences update.'
      );
    }

    const existing = await this.models.writingDna.getPreference(userId);
    const mergedFeatures = {
      ...DEFAULT_FEATURE_CONFIG,
      ...(existing?.featureConfig as Record<string, boolean> | null),
      ...parsed.data.featureConfig,
    };

    const updated = await this.models.writingDna.upsertPreference(userId, {
      personalizationEnabled: parsed.data.personalizationEnabled,
      learningEnabled: parsed.data.learningEnabled,
      consistencyCheckEnabled: parsed.data.consistencyCheckEnabled,
      manualContextKey: parsed.data.manualContextKey,
      featureConfig: mergedFeatures as any,
      excludedDocIds: parsed.data.excludedDocIds as any,
    });

    this.middleware.invalidateUserCache(userId);
    return updated;
  }

  async createCustomProfile(userId: string, rawBody: unknown) {
    const parsed = CreateCustomProfileSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid custom profile payload.'
      );
    }
    const key = parsed.data.contextKey.toLowerCase();
    const saved = await this.models.writingDna.upsertProfile(userId, key, {
      label: parsed.data.label,
      isCustom: true,
      sampleCount: 3,
      wordCount: 300,
      confidence: 0.7,
      vocabularyDna: VocabularyDnaSchema.parse({}) as any,
      grammarDna: GrammarDnaSchema.parse({}) as any,
      structureDna: StructureDnaSchema.parse(
        parsed.data.structureDna ?? {}
      ) as any,
      toneDna: ToneDnaSchema.parse(parsed.data.toneDna ?? {}) as any,
      explanationDna: ExplanationDnaSchema.parse(
        parsed.data.explanationDna ?? {}
      ) as any,
      expressionDna: ExpressionDnaSchema.parse({}) as any,
    });
    this.middleware.invalidateUserCache(userId);
    return saved;
  }

  async updateProfile(userId: string, contextKey: string, rawBody: unknown) {
    const parsed = UpdateProfileSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid profile edit.'
      );
    }
    const existing = await this.models.writingDna.getProfile(
      userId,
      contextKey
    );
    if (!existing) {
      throw new NotFoundException(`Profile "${contextKey}" not found.`);
    }

    const vocab = VocabularyDnaSchema.parse({
      ...(existing.vocabularyDna as Record<string, unknown>),
      ...parsed.data.vocabularyDna,
    });
    const grammar = GrammarDnaSchema.parse({
      ...(existing.grammarDna as Record<string, unknown>),
      ...parsed.data.grammarDna,
    });
    const structure = StructureDnaSchema.parse({
      ...(existing.structureDna as Record<string, unknown>),
      ...parsed.data.structureDna,
    });
    const tone = ToneDnaSchema.parse({
      ...(existing.toneDna as Record<string, unknown>),
      ...parsed.data.toneDna,
    });
    const explanation = ExplanationDnaSchema.parse({
      ...(existing.explanationDna as Record<string, unknown>),
      ...parsed.data.explanationDna,
    });
    const expression = ExpressionDnaSchema.parse({
      ...(existing.expressionDna as Record<string, unknown>),
      ...parsed.data.expressionDna,
    });
    const overrides = ManualOverridesSchema.parse({
      ...(existing.manualOverrides as Record<string, unknown>),
      ...parsed.data.manualOverrides,
    });

    if (parsed.data.removePreferenceItem) {
      const { pillar, field, value } = parsed.data.removePreferenceItem;
      const filterOut = (arr: string[]) =>
        arr.filter(v => v.toLowerCase() !== value.toLowerCase());

      if (pillar === 'vocabulary' && Array.isArray((vocab as any)[field])) {
        (vocab as any)[field] = filterOut((vocab as any)[field]);
      } else if (
        pillar === 'grammar' &&
        Array.isArray((grammar as any)[field])
      ) {
        (grammar as any)[field] = filterOut((grammar as any)[field]);
      } else if (
        pillar === 'expression' &&
        Array.isArray((expression as any)[field])
      ) {
        (expression as any)[field] = filterOut((expression as any)[field]);
      } else if (
        pillar === 'explanation' &&
        Array.isArray((explanation as any)[field])
      ) {
        (explanation as any)[field] = filterOut((explanation as any)[field]);
      }

      if (!overrides.removedItems.includes(value)) {
        overrides.removedItems.push(value);
      }
    }

    const updated = await this.models.writingDna.upsertProfile(
      userId,
      contextKey,
      {
        label: parsed.data.label ?? existing.label,
        version: existing.version + 1,
        vocabularyDna: vocab as any,
        grammarDna: grammar as any,
        structureDna: structure as any,
        toneDna: tone as any,
        explanationDna: explanation as any,
        expressionDna: expression as any,
        manualOverrides: overrides as any,
      }
    );
    this.middleware.invalidateUserCache(userId);
    return updated;
  }

  async deleteSample(userId: string, sampleId: string) {
    const res = await this.models.writingDna.deleteSample(userId, sampleId);
    this.middleware.invalidateUserCache(userId);
    return { deleted: res.count > 0 };
  }

  async resetProfiles(userId: string, rawBody: unknown) {
    const parsed = ResetProfileSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequest('Invalid reset payload.');
    }
    await this.models.writingDna.deleteAllUserProfilesAndSamples(
      userId,
      parsed.data.contextKey
    );
    if (!parsed.data.contextKey) {
      await this.models.writingDna.upsertPreference(userId, {
        manualContextKey: null,
      });
    }
    this.middleware.invalidateUserCache(userId);
    return { reset: true, contextKey: parsed.data.contextKey ?? 'all' };
  }
}
