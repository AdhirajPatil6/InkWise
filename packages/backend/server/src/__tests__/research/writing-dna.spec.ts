import ava from 'ava';
import * as Y from 'yjs';

import { ResearchAiService } from '../../plugins/research/services/research-ai.service';
import { WritingDnaConsistencyService } from '../../plugins/writing-dna/services/writing-dna-consistency.service';
import { WritingDnaLearningService } from '../../plugins/writing-dna/services/writing-dna-learning.service';
import { WritingDnaLinguisticsService } from '../../plugins/writing-dna/services/writing-dna-linguistics.service';
import { WritingDnaMiddlewareService } from '../../plugins/writing-dna/services/writing-dna-middleware.service';
import { WritingDnaProvenanceService } from '../../plugins/writing-dna/services/writing-dna-provenance.service';

function makeYjsDocBlob(
  blocks: Array<{
    id: string;
    flavour: string;
    propType?: string;
    text: string;
  }>
): Uint8Array {
  const doc = new Y.Doc();
  const blocksMap = doc.getMap<Y.Map<unknown>>('blocks');
  for (const b of blocks) {
    const m = new Y.Map<unknown>();
    m.set('sys:id', b.id);
    m.set('sys:flavour', b.flavour);
    if (b.propType) m.set('prop:type', b.propType);
    const yt = new Y.Text();
    yt.insert(0, b.text);
    m.set('prop:text', yt);
    blocksMap.set(b.id, m);
  }
  return Y.encodeStateAsUpdate(doc);
}

function makeInMemoryModels() {
  const preferences = new Map<string, any>();
  const profiles = new Map<string, any>();
  const samples = new Map<string, any>();
  const snapshots: any[] = [];
  const fingerprints = new Map<string, any>();

  const writingDna = {
    client: {
      workspaceDoc: { findUnique: async () => null, findMany: async () => [] },
      snapshot: { findUnique: async () => null },
    },
    async getPreference(userId: string) {
      return preferences.get(userId) ?? null;
    },
    async upsertPreference(userId: string, data: any) {
      const prev = preferences.get(userId) ?? {
        id: `pref-${userId}`,
        userId,
        personalizationEnabled: true,
        learningEnabled: true,
        consistencyCheckEnabled: false,
        manualContextKey: null,
        minSamplesThreshold: 3,
        minWordsThreshold: 250,
        featureConfig: {},
        excludedDocIds: [],
      };
      const next = {
        ...prev,
        ...Object.fromEntries(
          Object.entries(data).filter(([, v]) => v !== undefined)
        ),
      };
      preferences.set(userId, next);
      return next;
    },
    async listProfiles(userId: string) {
      return Array.from(profiles.values()).filter(p => p.userId === userId);
    },
    async getProfile(userId: string, contextKey: string) {
      return profiles.get(`${userId}::${contextKey}`) ?? null;
    },
    async upsertProfile(userId: string, contextKey: string, data: any) {
      const key = `${userId}::${contextKey}`;
      const prev = profiles.get(key) ?? {
        id: `prof-${key}`,
        userId,
        contextKey,
        label: data.label ?? contextKey,
        isCustom: false,
        version: 1,
        confidence: 0,
        sampleCount: 0,
        wordCount: 0,
        vocabularyDna: {},
        grammarDna: {},
        structureDna: {},
        toneDna: {},
        explanationDna: {},
        expressionDna: {},
        manualOverrides: {},
      };
      const next = { ...prev, ...data, userId, contextKey };
      profiles.set(key, next);
      return next;
    },
    async deleteAllUserProfilesAndSamples(userId: string, contextKey?: string) {
      for (const [k, v] of profiles.entries()) {
        if (
          v.userId === userId &&
          (!contextKey || v.contextKey === contextKey)
        ) {
          profiles.delete(k);
        }
      }
      for (const [k, v] of samples.entries()) {
        if (
          v.userId === userId &&
          (!contextKey || v.contextKey === contextKey)
        ) {
          samples.delete(k);
        }
      }
    },
    async listSamples(userId: string) {
      return Array.from(samples.values()).filter(s => s.userId === userId);
    },
    async findSampleByHash(userId: string, contentHash: string) {
      return samples.get(`${userId}::${contentHash}`) ?? null;
    },
    async createSample(data: any) {
      const key = `${data.userId}::${data.contentHash}`;
      const row = { id: `smp-${samples.size + 1}`, ...data };
      samples.set(key, row);
      return row;
    },
    async deleteSample(userId: string, sampleId: string) {
      for (const [k, v] of samples.entries()) {
        if (v.userId === userId && v.id === sampleId) {
          samples.delete(k);
          return { count: 1 };
        }
      }
      return { count: 0 };
    },
    async createSnapshot(data: any) {
      const snap = { id: `snap-${snapshots.length + 1}`, ...data };
      snapshots.push(snap);
      return snap;
    },
    async listSnapshots(userId: string) {
      return snapshots.filter(s => s.userId === userId);
    },
    async recordFingerprint(data: any) {
      fingerprints.set(`${data.userId}::${data.contentHash}`, data);
      return data;
    },
    async findMatchingFingerprints(userId: string, hashes: string[]) {
      return hashes
        .map(h => fingerprints.get(`${userId}::${h}`))
        .filter(Boolean);
    },
  };

  return {
    writingDna,
    research: {
      getDocumentByDocId: async () => null,
    },
  } as any;
}

const SAMPLE_ACADEMIC_1 =
  'In this empirical study, we evaluate latency across distributed pipelines under sustained concurrency. Moreover, the main reason is that batch scheduling introduces hidden queuing overhead inside worker pools. For example, consider a worker pool handling bursty analytical queries where memory pressure rises rapidly.';
const SAMPLE_ACADEMIC_2 =
  'This means that deterministic schedulers outperform greedy heuristics under sustained mixed load across storage nodes. In simple terms, isolating background indexing tasks prevents tail-latency spikes across interactive user queries. Consider how cache locality interacts with task concurrency during long reasoning jobs.';
const SAMPLE_ACADEMIC_3 =
  'Basically, our methodology separates ingestion from reasoning stages cleanly across every pipeline run. Specifically, atomic units are extracted first, followed by cross-domain graph construction and validation. As a result, verification precision improves substantially without sacrificing recall or increasing latency.';

ava(
  'Linguistics & Learning respect minimum threshold, extract expressions & explanation style, and isolate users',
  async t => {
    const models = makeInMemoryModels();
    const linguistics = new WritingDnaLinguisticsService();
    const provenance = new WritingDnaProvenanceService(models);
    const middleware = new WritingDnaMiddlewareService(models, provenance);
    const ac = {
      user: () => ({ workspace: () => ({ assert: async () => undefined }) }),
    } as any;
    const learning = new WritingDnaLearningService(
      models,
      linguistics,
      provenance,
      middleware,
      ac
    );

    const stubLlmFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      preferred_phrases: [
                        'moreover',
                        'in simple terms',
                        'basically',
                      ],
                      primary_explanation_style: 'example_first',
                      formality: 'academic',
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    // Below threshold (1 sample < 3): middleware must remain neutral
    await learning.ingestExplicitSample(
      'user-a',
      {
        text: SAMPLE_ACADEMIC_1 + ' ' + SAMPLE_ACADEMIC_1,
        contextKey: 'academic_writing',
      },
      stubLlmFetch
    );
    const beforeReady = await middleware.resolveDirective({
      userId: 'user-a',
      taskType: 'chatbot',
      contextHint: 'academic_writing',
    });
    t.false(beforeReady.applied);
    t.is(beforeReady.reason, 'insufficient_samples');

    // Add samples 2 & 3 (>250 words total)
    await learning.ingestExplicitSample(
      'user-a',
      {
        text: SAMPLE_ACADEMIC_2 + ' ' + SAMPLE_ACADEMIC_2,
        contextKey: 'academic_writing',
      },
      stubLlmFetch
    );
    await learning.ingestExplicitSample(
      'user-a',
      {
        text:
          SAMPLE_ACADEMIC_3 + ' ' + SAMPLE_ACADEMIC_3 + ' ' + SAMPLE_ACADEMIC_1,
        contextKey: 'academic_writing',
      },
      stubLlmFetch
    );

    // Duplicate sample should be detected
    const dupRes = await learning.ingestExplicitSample(
      'user-a',
      {
        text:
          SAMPLE_ACADEMIC_3 + ' ' + SAMPLE_ACADEMIC_3 + ' ' + SAMPLE_ACADEMIC_1,
        contextKey: 'academic_writing',
      },
      stubLlmFetch
    );
    t.true(dupRes.duplicate);

    const readyA = await middleware.resolveDirective({
      userId: 'user-a',
      taskType: 'explain',
      contextHint: 'academic_writing',
    });
    t.true(readyA.applied);
    t.true(
      readyA.directiveBlock.includes('example_first') ||
        readyA.directiveBlock.includes('moreover') ||
        readyA.directiveBlock.includes('basically')
    );

    // Strict user isolation: user-b has zero profile and gets nothing from user-a
    const userB = await middleware.resolveDirective({
      userId: 'user-b',
      taskType: 'chatbot',
      contextHint: 'academic_writing',
    });
    t.false(userB.applied);
    t.is(userB.reason, 'insufficient_samples');
  }
);

ava(
  'Provenance blocks AI-generated fingerprints, quotes, collaborator docs, and excluded docs',
  async t => {
    const models = makeInMemoryModels();
    const provenance = new WritingDnaProvenanceService(models);

    const aiGenerated =
      'This AI-generated paragraph summarizes quantum error correction mechanisms across topological surface codes in modern hardware.';
    await provenance.recordGeneratedText({
      userId: 'user-a',
      docId: 'doc-1',
      sourceFeature: 'chatbot',
      text: aiGenerated,
    });

    const userOwnParagraph =
      'Basically, my own architectural design keeps scheduling isolated so tail latency stays predictable across every research pipeline run.';

    const blob = makeYjsDocBlob([
      {
        id: 'b1',
        flavour: 'affine:paragraph',
        propType: 'text',
        text: userOwnParagraph,
      },
      {
        id: 'b2',
        flavour: 'affine:paragraph',
        propType: 'quote',
        text: 'Quoted external paper excerpt that must never be learned.',
      },
      {
        id: 'b3',
        flavour: 'affine:paragraph',
        propType: 'text',
        text: aiGenerated,
      },
      {
        id: 'b4',
        flavour: 'affine:paragraph',
        propType: 'h1',
        text: 'References',
      },
      {
        id: 'b5',
        flavour: 'affine:paragraph',
        propType: 'text',
        text: 'Smith et al. 2024 Journal of Distributed Systems.',
      },
    ]);

    const ownResult = await provenance.extractVerifiedUserTextFromSnapshot({
      userId: 'user-a',
      blob,
      docId: 'doc-1',
      snapshotUpdatedBy: 'user-a',
    });

    t.true(ownResult.acceptedText.includes('tail latency stays predictable'));
    t.false(ownResult.acceptedText.includes('Quoted external paper'));
    t.false(ownResult.acceptedText.includes('quantum error correction'));
    t.false(ownResult.acceptedText.includes('Smith et al.'));
    t.is(ownResult.skippedReasons.aiBlocksSkipped, 1);
    t.true(ownResult.skippedReasons.quoteBlocksSkipped >= 1);

    // Collaborator doc check
    const collabResult = await provenance.extractVerifiedUserTextFromSnapshot({
      userId: 'user-a',
      blob,
      docId: 'doc-1',
      snapshotUpdatedBy: 'user-other',
    });
    t.true(collabResult.skippedReasons.collaboratorDoc);
    t.is(collabResult.acceptedText, '');

    // Excluded doc check
    const excludedResult = await provenance.extractVerifiedUserTextFromSnapshot(
      {
        userId: 'user-a',
        blob,
        docId: 'doc-1',
        snapshotUpdatedBy: 'user-a',
        excludedDocIds: ['doc-1'],
      }
    );
    t.true(excludedResult.skippedReasons.excludedDoc);
    t.is(excludedResult.acceptedText, '');
  }
);

ava(
  'Middleware applies task-specific rules, contextual profiles, disable toggles, and integrates with ResearchAiService',
  async t => {
    const models = makeInMemoryModels();
    const linguistics = new WritingDnaLinguisticsService();
    const provenance = new WritingDnaProvenanceService(models);
    const middleware = new WritingDnaMiddlewareService(models, provenance);
    const consistency = new WritingDnaConsistencyService(linguistics);

    // Seed user-a with ready academic_writing and casual_notes profiles
    await models.writingDna.upsertProfile('user-a', 'academic_writing', {
      label: 'Academic Writing',
      sampleCount: 4,
      wordCount: 420,
      confidence: 0.78,
      vocabularyDna: {
        commonPhrases: ['moreover', 'in simple terms'],
        avoidedWords: ['synergy', 'utilize'],
      },
      structureDna: {
        avgSentenceLength: 16,
        lengthPreference: 'medium_balanced',
        organizationStyle: 'structured_headings',
      },
      toneDna: {
        formality: 'academic',
        detailLevel: 'detailed',
      },
      explanationDna: {
        primaryStructure: 'step_by_step',
        prefersPracticalExamples: true,
      },
    });

    await models.writingDna.upsertProfile('user-a', 'casual_notes', {
      label: 'Casual Notes',
      sampleCount: 4,
      wordCount: 310,
      confidence: 0.72,
      toneDna: { formality: 'casual', detailLevel: 'concise' },
      structureDna: { avgSentenceLength: 10, lengthPreference: 'short_punchy' },
    });

    // 1. Contextual selection
    const acad = await middleware.resolveDirective({
      userId: 'user-a',
      taskType: 'writing_generation',
      contextHint: 'academic_writing',
    });
    t.is(acad.contextKey, 'academic_writing');

    const casual = await middleware.resolveDirective({
      userId: 'user-a',
      taskType: 'chatbot',
      docId: 'note-1',
    });
    t.is(casual.contextKey, 'casual_notes');

    // 2. Grammar & Canvas fact separation directives
    const grammar = await middleware.resolveDirective({
      userId: 'user-a',
      actionId: 'Improve grammar for it',
      contextHint: 'academic_writing',
    });
    t.true(grammar.directiveBlock.includes('GRAMMAR RULE'));

    const canvasChat = await middleware.resolveDirective({
      userId: 'user-a',
      hasCanvasContext: true,
      contextHint: 'academic_writing',
    });
    t.true(canvasChat.directiveBlock.includes('FACT SEPARATION RULE'));

    // 3. Consistency checker detects avoided word & contraction drift
    const draftCheck = consistency.evaluateDraft({
      text: "We should utilize synergy here because we can't verify the rest of the pipeline metrics right now.",
      vocabularyDna: acad.vocabularyDna,
      structureDna: acad.structureDna,
      toneDna: acad.toneDna,
      taskType: 'rewrite',
    });
    t.true(draftCheck.score < 0.72);
    t.true(draftCheck.issues.some(i => i.includes('avoided')));

    // 4. Integration with ResearchAiService preserves system prompt & passes Writing DNA when enabled
    const seenPrompts: string[] = [];
    const fakeRuntime = {
      text: async (
        _cond: unknown,
        msgs: Array<{ role: string; content: string }>
      ) => {
        seenPrompts.push(msgs[0].content);
        return JSON.stringify({
          aiAnalysis:
            'Moreover, isolating background tasks preserves deterministic tail latency.',
          keyPoints: ['Clarity improved cleanly'],
        });
      },
    } as any;

    const ac = {
      user: () => ({ workspace: () => ({ assert: async () => undefined }) }),
    } as any;
    const researchAi = new ResearchAiService(
      models,
      ac,
      {} as any,
      fakeRuntime,
      undefined,
      middleware,
      consistency
    );

    await researchAi.runWritingAssistance({
      userId: 'user-a',
      workspaceId: 'ws-1',
      action: 'rewrite_professional',
      text: 'Separating background work keeps latency stable across requests.',
    });
    t.true(seenPrompts[0].includes('<writing_dna_personalization'));

    // 5. Disabling personalization restores normal AI prompt without Writing DNA block
    await models.writingDna.upsertPreference('user-a', {
      personalizationEnabled: false,
    });
    middleware.invalidateUserCache('user-a');

    await researchAi.runWritingAssistance({
      userId: 'user-a',
      workspaceId: 'ws-1',
      action: 'rewrite_professional',
      text: 'Separating background work keeps latency stable across requests.',
    });
    t.false(seenPrompts[1].includes('<writing_dna_personalization'));

    // 6. Clamps sub-1 avgParagraphSentences cleanly on sparse/bullet notes and legacy DB rows
    const sparseSignals = linguistics.analyzeTextDeterministically(
      'Item A.\n\nItem B.\n\nItem C.\n\nThis note has only one real multi-word sentence.'
    );
    t.true(sparseSignals.avgParagraphSentences >= 1);
    const clampedMerge = linguistics.mergeSignalsIntoProfile({
      contextKey: 'casual_notes',
      existingSampleCount: 1,
      existingWordCount: 50,
      existingVocabulary: {},
      existingGrammar: {},
      existingStructure: { avgParagraphSentences: 0.4, avgSentenceLength: 2 },
      existingTone: {},
      existingExplanation: {},
      existingExpression: {},
      manualOverrides: {},
      signals: sparseSignals,
    });
    t.true(clampedMerge.structureDna.avgParagraphSentences >= 1);
    t.true(clampedMerge.structureDna.avgSentenceLength >= 3);
  }
);
