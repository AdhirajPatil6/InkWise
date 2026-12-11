import { createHash } from 'node:crypto';

import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';

import { BadRequest, Config } from '../../../base';
import { DocReader, DocWriter } from '../../../core/doc';
import { PermissionAccess } from '../../../core/permission';
import { Models } from '../../../models';
import {
  ChallengeInsightRequestSchema,
  type DeepInsightMode,
  DiscoveryBatchResponseSchema,
  type DiscoveryCandidate,
  DismissInsightSchema,
  SaveToCanvasSchema,
  VerificationVerdictSchema,
} from '../schemas/deep-insight.schema';
import {
  DeepInsightExtractorService,
  type TemporalSnapshotDelta,
} from './deep-insight-extractor.service';
import {
  DeepInsightGraphService,
  type GraphUnitRecord,
} from './deep-insight-graph.service';
import { callGeminiStructuredJson, resolveGeminiApiKey } from './gemini-client';

const MODE_DISCOVERY_INSTRUCTIONS: Record<DeepInsightMode, string> = {
  deep_discovery: `DISCOVERY MODE: Deep Discovery.
Discover ONLY non-obvious, complex, multi-step patterns across disparate notes/canvases:
- Cross-Domain Patterns (common mechanisms across different topics)
- Hidden Variables (latent factors explaining multiple seemingly unrelated observations)
- Multi-Hop Reasoning Chains connecting >= 2 distinct units or canvases
- Subtle Contradictions (distinguish real conceptual conflicts from context differences or evolution).
REJECT ordinary semantic similarity or simple summaries.`,

  hidden_assumptions: `DISCOVERY MODE: Hidden Assumptions.
Audit arguments, claims, decisions, and conclusions to expose:
- Missing premises & unstated causal assumptions
- Unsupported conclusions & weak reasoning chains
- Context-blind generalizations & alternative explanations
State clearly WHICH assumption needs empirical or logical verification.`,

  consequence_explorer: `DISCOVERY MODE: Consequence Explorer.
Trace 2nd-order and 3rd-order consequences implied by combining existing observations/claims across canvases.
Explicitly distinguish directly supported conclusions ("supported"), reasonable deductions ("reasoned_deduction"), and indirect speculative implications ("speculative").`,

  thought_evolution: `DISCOVERY MODE: Thought Evolution.
Analyze chronological timestamps and revision snapshots to uncover:
- Changing opinions or shifting conclusions over time
- Abandoned ideas vs emerging themes
- Repeatedly asked questions that remain unresolved across notes.`,

  hypothesis_generator: `DISCOVERY MODE: Novel Hypothesis Generator.
Combine multiple independent knowledge units across canvases to formulate testable NEW hypotheses.
Include supporting units, explicit reasoning chain, underlying assumptions, potential counter-evidence, missing info, and concrete ways to test/investigate.
NEVER present hypotheses as established facts — set speculation_level="hypothesis".`,
};

const DISCOVERY_JSON_SCHEMA = {
  type: 'OBJECT',
  properties: {
    discoveries: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          category: { type: 'STRING' },
          title: { type: 'STRING' },
          summary: { type: 'STRING' },
          connected_concepts: { type: 'ARRAY', items: { type: 'STRING' } },
          supporting_unit_ids: { type: 'ARRAY', items: { type: 'STRING' } },
          reasoning_chain: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                step: { type: 'STRING' },
                kind: { type: 'STRING', enum: ['evidence', 'inference'] },
                unit_id: { type: 'STRING' },
              },
              required: ['step', 'kind'],
            },
          },
          counter_evidence: { type: 'ARRAY', items: { type: 'STRING' } },
          underlying_assumptions: { type: 'ARRAY', items: { type: 'STRING' } },
          missing_information: { type: 'ARRAY', items: { type: 'STRING' } },
          investigation_suggestions: {
            type: 'ARRAY',
            items: { type: 'STRING' },
          },
          speculation_level: {
            type: 'STRING',
            enum: [
              'supported',
              'reasoned_deduction',
              'hypothesis',
              'speculative',
            ],
          },
          non_obviousness_score: { type: 'NUMBER' },
          novelty_score: { type: 'NUMBER' },
          confidence_score: { type: 'NUMBER' },
        },
        required: [
          'category',
          'title',
          'summary',
          'supporting_unit_ids',
          'reasoning_chain',
          'speculation_level',
        ],
      },
    },
  },
  required: ['discoveries'],
};

const VERIFICATION_SYSTEM_PROMPT = `You are an INDEPENDENT Skeptical Verification Auditor for InkWise Deep Insight Engine.
You MUST NOT simply trust candidate discoveries. Verify each candidate strictly against the VERBATIM source units provided:
1. Does the original evidence actually support the claim?
2. Is every step in the reasoning chain logically coherent?
3. Is any intermediate step fabricated or unsupported?
4. Does contradictory evidence exist in the knowledge graph or units?
5. Is the candidate merely restating/paraphrasing existing information from one note? (If yes -> verdict="rejected", is_mere_restatement=true)
6. Does the conclusion rely on an unverified assumption?
7. If interesting and plausible but uncertain or missing direct evidence, set verdict="hypothesis_retained" and adjusted_speculation_level="hypothesis".
Reject fabricated or unsupported discoveries with verdict="rejected".`;

const VERIFICATION_JSON_SCHEMA = {
  type: 'OBJECT',
  properties: {
    verdicts: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          candidate_index: { type: 'INTEGER' },
          verdict: {
            type: 'STRING',
            enum: ['verified', 'hypothesis_retained', 'rejected'],
          },
          evidence_supported: { type: 'BOOLEAN' },
          reasoning_coherent: { type: 'BOOLEAN' },
          is_mere_restatement: { type: 'BOOLEAN' },
          contradiction_notes: { type: 'STRING' },
          unverified_assumptions: { type: 'ARRAY', items: { type: 'STRING' } },
          adjusted_confidence: { type: 'NUMBER' },
          adjusted_speculation_level: {
            type: 'STRING',
            enum: [
              'supported',
              'reasoned_deduction',
              'hypothesis',
              'speculative',
            ],
          },
          reviewer_notes: { type: 'STRING' },
        },
        required: [
          'candidate_index',
          'verdict',
          'evidence_supported',
          'reasoning_coherent',
          'is_mere_restatement',
        ],
      },
    },
  },
  required: ['verdicts'],
};

@Injectable()
export class DeepInsightEngineService {
  private readonly logger = new Logger(DeepInsightEngineService.name);

  constructor(
    private readonly models: Models,
    private readonly ac: PermissionAccess,
    private readonly extractor: DeepInsightExtractorService,
    private readonly graph: DeepInsightGraphService,
    private readonly docReader: DocReader,
    private readonly docWriter: DocWriter,
    @Optional() @Inject(Config) private readonly config?: Config
  ) {}

  private get prisma() {
    return this.models.research.client;
  }

  computeInsightFingerprint(title: string, unitIds: string[]): string {
    const normalized = `${title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')}::${[...unitIds].sort().join(',')}`;
    return createHash('sha256').update(normalized).digest('hex');
  }

  /**
   * Executes full two-stage pipeline:
   * 1. Incremental extraction + hybrid graph construction
   * 2. Stage 1 Discovery -> Stage 2 Independent Verification -> Novelty Ranking & Dedup
   */
  async executePipelineJob(params: {
    jobId: string;
    userId: string;
    workspaceId: string;
    mode: DeepInsightMode;
    canvasId?: string;
    forceReindex?: boolean;
    fetchImpl?: typeof fetch;
  }): Promise<{ savedCount: number; rejectedCount: number }> {
    const fetchImpl = params.fetchImpl ?? fetch;
    const updateJob = async (
      status: string,
      progressPct: number,
      stageMessage: string,
      error?: string
    ) => {
      await this.prisma.deepInsightJob.update({
        where: { id: params.jobId },
        data: {
          status,
          progressPct,
          stageMessage,
          ...(error ? { error } : {}),
        },
      });
    };

    try {
      await updateJob(
        'extracting',
        10,
        'Extracting traceable knowledge units from canvases...'
      );
      const extractRes = await this.extractor.extractIncrementalForWorkspace({
        userId: params.userId,
        workspaceId: params.workspaceId,
        canvasId: params.canvasId,
        forceReindex: params.forceReindex,
        fetchImpl,
        onProgress: async (pct, msg) => updateJob('extracting', pct, msg),
      });

      if (extractRes.totalUnits === 0) {
        await updateJob(
          'completed',
          100,
          'No readable canvas text or blocks found yet. Add notes or canvas items and re-run.'
        );
        return { savedCount: 0, rejectedCount: 0 };
      }

      await updateJob(
        'building_graph',
        45,
        'Classifying logical relationships & multi-hop bridges...'
      );
      await this.graph.buildHybridRelationships({
        userId: params.userId,
        workspaceId: params.workspaceId,
        canvasId: params.canvasId,
        fetchImpl,
      });

      const { units, edges } = await this.graph.loadGraphSnapshot(
        params.userId,
        params.workspaceId,
        params.canvasId
      );
      const temporalDeltas =
        params.mode === 'thought_evolution'
          ? await this.extractor.collectTemporalDeltas(
              params.userId,
              params.workspaceId,
              params.canvasId
            )
          : [];

      await updateJob(
        'discovering',
        65,
        `Running Stage 1 Discovery (${params.mode.replace(/_/g, ' ')})...`
      );
      const candidates = await this.runDiscoveryStage({
        mode: params.mode,
        units,
        edges,
        temporalDeltas,
        fetchImpl,
      });

      await updateJob(
        'verifying',
        85,
        `Running Stage 2 Independent Verification on ${candidates.length} candidate(s)...`
      );
      const { accepted, rejectedCount } = await this.runVerificationAndRank({
        workspaceId: params.workspaceId,
        userId: params.userId,
        jobId: params.jobId,
        canvasId: params.canvasId,
        mode: params.mode,
        candidates,
        units,
        edges,
        fetchImpl,
      });

      await updateJob(
        'completed',
        100,
        `Completed: ${accepted.length} verified insight(s) discovered (${rejectedCount} unsupported/restated candidate(s) filtered).`
      );
      return { savedCount: accepted.length, rejectedCount };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Deep Insight job failed';
      await updateJob('failed', 100, 'Deep Insight analysis failed', msg);
      throw err;
    }
  }

  /**
   * STAGE 1 — DISCOVERY ENGINE
   */
  async runDiscoveryStage(params: {
    mode: DeepInsightMode;
    units: GraphUnitRecord[];
    edges: Array<{
      sourceUnitId: string;
      targetUnitId: string;
      relationshipType: string;
      explanation: string;
      crossDomain: boolean;
    }>;
    temporalDeltas: TemporalSnapshotDelta[];
    fetchImpl?: typeof fetch;
  }): Promise<DiscoveryCandidate[]> {
    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey) {
      throw new Error('Gemini API key is not configured (GEMINI_API_KEY).');
    }

    const multiHopPaths = this.graph.findMultiHopPaths(
      params.units,
      params.edges,
      10
    );

    const unitsContext = params.units
      .slice(0, 55)
      .map(
        u =>
          `- unit_id="${u.id}" | doc="${u.metadata?.docTitle ?? u.sourceDocId}" | domain="${u.metadata?.domainTag ?? 'general'}" | type=${u.unitType} | time=${u.sourceCreatedAt.toISOString()} | text="${u.originalText.slice(0, 350).replace(/"/g, "'")}"`
      )
      .join('\n');

    const edgesContext = params.edges
      .slice(0, 40)
      .map(
        e =>
          `- ${e.sourceUnitId} --[${e.relationshipType}${e.crossDomain ? ' CROSS-DOMAIN' : ''}]--> ${e.targetUnitId}: ${e.explanation}`
      )
      .join('\n');

    const pathsContext = multiHopPaths
      .map(
        p =>
          `- CHAIN: ${p.unitIds.join(' -> ')} via [${p.edgeTypes.join(', ')}] (${p.explanations.join(' | ')})`
      )
      .join('\n');

    const temporalContext = params.temporalDeltas
      .slice(0, 20)
      .map(t => `- [${t.timestamp}] ${t.docTitle}: ${t.summary}`)
      .join('\n');

    const prompt = [
      MODE_DISCOVERY_INSTRUCTIONS[params.mode],
      '',
      'AVAILABLE TRACEABLE KNOWLEDGE UNITS (cite ONLY exact unit_id values):',
      unitsContext,
      '',
      'VERIFIED GRAPH RELATIONSHIPS:',
      edgesContext || '(none yet)',
      '',
      pathsContext ? `MULTI-HOP PATHS:\n${pathsContext}` : '',
      temporalContext ? `TEMPORAL SNAPSHOT HISTORY:\n${temporalContext}` : '',
      '',
      'Generate 3 to 5 concise, high-novelty, non-obvious candidate insights with traceable unit_id citations.',
    ]
      .filter(Boolean)
      .join('\n');

    const raw = await callGeminiStructuredJson({
      apiKey,
      systemPrompt:
        'You are InkWise Deep Insight Discovery Stage. Generate non-obvious candidate discoveries grounded strictly in the provided knowledge unit IDs.',
      userPrompt: prompt,
      responseSchema: DISCOVERY_JSON_SCHEMA,
      temperature: 0.35,
      maxOutputTokens: 8192,
      timeoutMs: 45_000,
      fetchImpl: params.fetchImpl,
      logger: this.logger,
    });

    const parsed = DiscoveryBatchResponseSchema.safeParse(raw);
    return parsed.success ? parsed.data.discoveries : [];
  }

  /**
   * STAGE 2 — INDEPENDENT VERIFICATION, ANTI-RESTATEMENT & NOVELTY RANKER
   */
  async runVerificationAndRank(params: {
    workspaceId: string;
    userId: string;
    jobId: string;
    canvasId?: string;
    mode: DeepInsightMode;
    candidates: DiscoveryCandidate[];
    units: GraphUnitRecord[];
    edges: Array<{
      sourceUnitId: string;
      targetUnitId: string;
      relationshipType: string;
      explanation: string;
    }>;
    fetchImpl?: typeof fetch;
  }) {
    const unitMap = new Map(params.units.map(u => [u.id, u]));

    // 1. Deterministic source existence & anti-empty filter BEFORE LLM audit
    const groundedCandidates: Array<{
      candidate: DiscoveryCandidate;
      validUnits: GraphUnitRecord[];
    }> = [];

    let rejectedCount = 0;
    for (const c of params.candidates) {
      const validIds = Array.from(
        new Set(c.supporting_unit_ids.filter(id => unitMap.has(id)))
      );
      // Also capture unit_ids referenced inside reasoning_chain steps
      for (const step of c.reasoning_chain) {
        if (
          step.unit_id &&
          unitMap.has(step.unit_id) &&
          !validIds.includes(step.unit_id)
        ) {
          validIds.push(step.unit_id);
        }
      }
      if (validIds.length === 0) {
        rejectedCount += 1;
        continue;
      }
      groundedCandidates.push({
        candidate: { ...c, supporting_unit_ids: validIds },
        validUnits: validIds.flatMap(id => {
          const u = unitMap.get(id);
          return u ? [u] : [];
        }),
      });
    }

    if (groundedCandidates.length === 0) {
      return { accepted: [], rejectedCount };
    }

    // 2. Independent Verification Auditor pass against verbatim source units
    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey) {
      throw new Error('Gemini API key missing during verification stage.');
    }

    const verifyPromptLines = groundedCandidates
      .map((item, idx) => {
        const evidenceLines = item.validUnits
          .map(
            u =>
              `  * unit_id="${u.id}" (doc="${u.metadata?.docTitle ?? u.sourceDocId}", block="${u.blockId}"): "${u.originalText.slice(0, 400)}"`
          )
          .join('\n');
        const contradicting = params.edges
          .filter(
            e =>
              e.relationshipType === 'contradicts' &&
              item.validUnits.some(
                u => u.id === e.sourceUnitId || u.id === e.targetUnitId
              )
          )
          .map(e => `  ! CONTRADICTION EDGE: ${e.explanation}`)
          .join('\n');

        return [
          `[CANDIDATE ${idx}] Title: "${item.candidate.title}"`,
          `Summary: ${item.candidate.summary}`,
          `Reasoning Chain: ${item.candidate.reasoning_chain.map(r => `[${r.kind}] ${r.step}`).join(' -> ')}`,
          `Verbatim Cited Source Units:\n${evidenceLines}`,
          contradicting ? `Known Graph Contradictions:\n${contradicting}` : '',
        ]
          .filter(Boolean)
          .join('\n');
      })
      .join('\n\n---\n\n');

    const rawVerdicts = await callGeminiStructuredJson({
      apiKey,
      systemPrompt: VERIFICATION_SYSTEM_PROMPT,
      userPrompt: `Verify each candidate insight strictly against its verbatim cited units:\n\n${verifyPromptLines}`,
      responseSchema: VERIFICATION_JSON_SCHEMA,
      temperature: 0.1,
      maxOutputTokens: 6144,
      timeoutMs: 45_000,
      fetchImpl: params.fetchImpl,
      logger: this.logger,
    });

    const parsedVerdicts = VerificationVerdictSchema.safeParse(rawVerdicts);
    const verdictMap = new Map(
      (parsedVerdicts.success ? parsedVerdicts.data.verdicts : []).map(v => [
        v.candidate_index,
        v,
      ])
    );

    // Load historical fingerprints for duplicate discovery suppression
    const priorHistory = await this.prisma.deepInsightDiscovery.findMany({
      where: {
        workspaceId: params.workspaceId,
        userId: params.userId,
        dismissed: false,
      },
      select: { fingerprintHash: true, title: true },
      take: 100,
    });
    const priorHashes = new Set(priorHistory.map(p => p.fingerprintHash));

    const acceptedRecords = [];
    for (let idx = 0; idx < groundedCandidates.length; idx++) {
      const { candidate, validUnits } = groundedCandidates[idx];
      const verdict = verdictMap.get(idx);

      if (
        !verdict ||
        verdict.verdict === 'rejected' ||
        verdict.is_mere_restatement ||
        (!verdict.evidence_supported &&
          verdict.verdict !== 'hypothesis_retained')
      ) {
        rejectedCount += 1;
        continue;
      }

      const fingerprintHash = this.computeInsightFingerprint(
        candidate.title,
        candidate.supporting_unit_ids
      );
      if (priorHashes.has(fingerprintHash)) {
        // Already discovered previously; avoid duplicate bloat
        continue;
      }
      priorHashes.add(fingerprintHash);

      // Novelty & Quality Ranker (prioritizes cross-domain span & reasoning depth over raw unit count)
      const distinctDocs = new Set(validUnits.map(u => u.sourceDocId)).size;
      const distinctDomains = new Set(
        validUnits.map(u => u.metadata?.domainTag ?? 'general')
      ).size;
      const crossDomainBonus = Math.min(
        0.25,
        (distinctDocs - 1) * 0.1 + (distinctDomains - 1) * 0.08
      );
      const reasoningDepthBonus = Math.min(
        0.15,
        candidate.reasoning_chain.filter(s => s.kind === 'inference').length *
          0.05
      );
      const heuristicNovelty = Number(
        Math.min(
          0.99,
          candidate.novelty_score * 0.6 +
            candidate.non_obviousness_score * 0.25 +
            crossDomainBonus +
            reasoningDepthBonus
        ).toFixed(3)
      );

      const finalConfidence = Number(
        Math.min(
          0.98,
          verdict.adjusted_confidence * 0.7 + candidate.confidence_score * 0.3
        ).toFixed(3)
      );

      const evidenceLocations = validUnits.map(u => ({
        unitId: u.id,
        docId: u.sourceDocId,
        canvasId: u.canvasId,
        blockId: u.blockId,
        docTitle: u.metadata?.docTitle ?? 'Untitled Canvas',
        unitType: u.unitType,
        excerpt: (u.metadata?.excerpt || u.originalText).slice(0, 260),
      }));

      const saved = await this.prisma.deepInsightDiscovery.create({
        data: {
          workspaceId: params.workspaceId,
          userId: params.userId,
          jobId: params.jobId,
          canvasId: params.canvasId ?? null,
          mode: params.mode,
          category: candidate.category,
          title: candidate.title,
          summary: candidate.summary,
          fingerprintHash,
          noveltyScore: heuristicNovelty,
          confidenceScore: finalConfidence,
          speculationLevel:
            params.mode === 'hypothesis_generator'
              ? 'hypothesis'
              : verdict.adjusted_speculation_level,
          verificationStatus: verdict.verdict,
          discoveryBody: {
            connectedConcepts: candidate.connected_concepts,
            supportingUnitIds: candidate.supporting_unit_ids,
            evidenceLocations,
            reasoningChain: candidate.reasoning_chain,
            counterEvidence: candidate.counter_evidence,
            underlyingAssumptions: Array.from(
              new Set([
                ...candidate.underlying_assumptions,
                ...verdict.unverified_assumptions,
              ])
            ),
            missingInformation: candidate.missing_information,
            investigationSuggestions: candidate.investigation_suggestions,
          },
          verificationReport: {
            verdict: verdict.verdict,
            evidenceSupported: verdict.evidence_supported,
            reasoningCoherent: verdict.reasoning_coherent,
            isMereRestatement: verdict.is_mere_restatement,
            contradictionNotes: verdict.contradiction_notes,
            reviewerNotes: verdict.reviewer_notes,
          },
        },
      });
      acceptedRecords.push(saved);
    }

    return { accepted: acceptedRecords, rejectedCount };
  }

  async listInsightsAndGraph(params: {
    userId: string;
    workspaceId: string;
    mode?: DeepInsightMode;
    canvasId?: string;
    includeDismissed?: boolean;
  }) {
    await this.ac
      .user(params.userId)
      .workspace(params.workspaceId)
      .assert('Workspace.Read');

    const [insights, graphSnapshot, accessibleDocs, latestJob] =
      await Promise.all([
        this.prisma.deepInsightDiscovery.findMany({
          where: {
            workspaceId: params.workspaceId,
            userId: params.userId,
            ...(params.mode ? { mode: params.mode } : {}),
            ...(params.canvasId ? { canvasId: params.canvasId } : {}),
            ...(params.includeDismissed ? {} : { dismissed: false }),
          },
          orderBy: [{ noveltyScore: 'desc' }, { createdAt: 'desc' }],
          take: 60,
        }),
        this.graph.loadGraphSnapshot(
          params.userId,
          params.workspaceId,
          params.canvasId
        ),
        this.extractor.getAccessibleDocs(params.userId, params.workspaceId),
        this.prisma.deepInsightJob.findFirst({
          where: {
            workspaceId: params.workspaceId,
            userId: params.userId,
          },
          orderBy: { createdAt: 'desc' },
        }),
      ]);

    return {
      insights,
      graph: {
        units: graphSnapshot.units.slice(0, 80),
        edges: graphSnapshot.edges.slice(0, 120),
        entities: graphSnapshot.entities.slice(0, 60),
      },
      canvases: accessibleDocs.map(d => ({
        docId: d.docId,
        title: d.title || 'Untitled Note',
        mode: d.mode,
      })),
      latestJob,
    };
  }

  async getInsightDetail(
    userId: string,
    workspaceId: string,
    insightId: string
  ) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    const insight = await this.prisma.deepInsightDiscovery.findFirst({
      where: { id: insightId, workspaceId, userId },
    });
    if (!insight) {
      throw new NotFoundException(`Insight ${insightId} not found.`);
    }
    return insight;
  }

  async challengeOrFindCounterEvidence(
    userId: string,
    workspaceId: string,
    insightId: string,
    rawBody: unknown,
    fetchImpl: typeof fetch = fetch
  ) {
    const parsed = ChallengeInsightRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(parsed.error.message);
    }
    const insight = await this.getInsightDetail(userId, workspaceId, insightId);
    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey) {
      throw new BadRequest('GEMINI_API_KEY is not configured on the server.');
    }

    const counterUnits = await this.graph.findCounterEvidenceUnits({
      userId,
      workspaceId,
      queryText: `${insight.title} ${insight.summary}`,
      excludeUnitIds: [],
      fetchImpl,
    });

    const responseSchema = {
      type: 'OBJECT',
      properties: {
        critique_summary: { type: 'STRING' },
        counterarguments: { type: 'ARRAY', items: { type: 'STRING' } },
        weakest_assumptions: { type: 'ARRAY', items: { type: 'STRING' } },
        evidence_gaps: { type: 'ARRAY', items: { type: 'STRING' } },
      },
      required: ['critique_summary', 'counterarguments'],
    };

    const userPrompt = [
      `Action: ${parsed.data.action}`,
      `Insight Title: ${insight.title}`,
      `Insight Summary: ${insight.summary}`,
      `Candidate Canvas Units Potentially Relevant as Counter-Evidence:`,
      counterUnits
        .map(
          u =>
            `- [${u.unit_type} | doc=${u.source_doc_id} | block=${u.block_id}]: ${u.original_text.slice(0, 320)}`
        )
        .join('\n') || '(none found in current workspace index)',
    ].join('\n\n');

    const analysis = await callGeminiStructuredJson({
      apiKey,
      systemPrompt:
        'Challenge this AI-discovered insight rigorously. Surface genuine counter-evidence from the user’s canvas units, identify weak assumptions, and never fabricate external citations.',
      userPrompt,
      responseSchema,
      temperature: 0.25,
      maxOutputTokens: 3072,
      timeoutMs: 35_000,
      fetchImpl,
      logger: this.logger,
    });

    return {
      insightId,
      action: parsed.data.action,
      analysis,
      matchedCounterUnits: counterUnits,
    };
  }

  async dismissInsight(
    userId: string,
    workspaceId: string,
    insightId: string,
    rawBody: unknown
  ) {
    const parsed = DismissInsightSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(parsed.error.message);
    }
    await this.getInsightDetail(userId, workspaceId, insightId);
    return await this.prisma.deepInsightDiscovery.update({
      where: { id: insightId },
      data: { dismissed: parsed.data.dismissed },
    });
  }

  async saveInsightToCanvas(
    userId: string,
    workspaceId: string,
    insightId: string,
    rawBody: unknown
  ) {
    const parsed = SaveToCanvasSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(parsed.error.message);
    }
    const insight = await this.getInsightDetail(userId, workspaceId, insightId);
    const body = (insight.discoveryBody ?? {}) as {
      reasoningChain?: Array<{ step: string; kind: string }>;
      evidenceLocations?: Array<{
        docTitle?: string;
        docId: string;
        blockId: string;
        excerpt: string;
      }>;
      underlyingAssumptions?: string[];
    };

    const markdownLines = [
      `## Deep Insight: ${insight.title}`,
      '',
      `**Category:** ${insight.category} | **Speculation Level:** ${insight.speculationLevel} | **Confidence:** ${Math.round(insight.confidenceScore * 100)}%`,
      '',
      insight.summary,
      '',
      '### Reasoning Chain',
      ...(body.reasoningChain ?? []).map(
        (r, i) => `${i + 1}. **[${r.kind.toUpperCase()}]** ${r.step}`
      ),
      '',
      '### Evidence Sources',
      ...(body.evidenceLocations ?? []).map(
        ev =>
          `- **${ev.docTitle ?? ev.docId}** (\`#${ev.blockId}\`): "${ev.excerpt}"`
      ),
    ];

    if (body.underlyingAssumptions?.length) {
      markdownLines.push(
        '',
        '### Assumptions to Verify',
        ...body.underlyingAssumptions.map(a => `- ${a}`)
      );
    }

    const markdown = markdownLines.join('\n');
    let savedDocId = parsed.data.targetDocId;

    if (savedDocId) {
      await this.ac
        .user(userId)
        .workspace(workspaceId)
        .doc(savedDocId)
        .assert('Doc.Update');
      const existingMd = await this.docReader
        .getDocMarkdown(workspaceId, savedDocId, false)
        .catch(() => null);
      const mergedMarkdown = existingMd?.markdown?.trim()
        ? `${existingMd.markdown.trimEnd()}\n\n---\n\n${markdown}`
        : markdown;
      await this.docWriter.updateDoc(
        workspaceId,
        savedDocId,
        mergedMarkdown,
        userId
      );
    } else {
      await this.ac
        .user(userId)
        .workspace(workspaceId)
        .assert('Workspace.CreateDoc');
      const created = await this.docWriter.createDoc(
        workspaceId,
        `Insight: ${insight.title}`.slice(0, 120),
        markdown,
        userId
      );
      savedDocId = created.docId;
    }

    await this.prisma.deepInsightDiscovery.update({
      where: { id: insight.id },
      data: { savedToDocId: savedDocId },
    });

    return { docId: savedDocId, insightId: insight.id };
  }
}
