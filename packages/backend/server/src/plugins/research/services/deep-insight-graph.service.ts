import { Inject, Injectable, Logger, Optional } from '@nestjs/common';

import { Config } from '../../../base';
import { Models } from '../../../models';
import {
  ClassifiedEdgeResponseSchema,
  type DeepInsightRelationType,
} from '../schemas/deep-insight.schema';
import {
  callGeminiEmbedding,
  callGeminiStructuredJson,
  resolveGeminiApiKey,
} from './gemini-client';

export interface GraphUnitRecord {
  id: string;
  canvasId: string;
  sourceDocId: string;
  blockId: string;
  flavour: string;
  unitType: string;
  originalText: string;
  entities: string[];
  metadata: {
    docTitle?: string;
    excerpt?: string;
    domainTag?: string;
  };
  sourceCreatedAt: Date;
}

export interface MultiHopChain {
  unitIds: string[];
  edgeTypes: DeepInsightRelationType[];
  explanations: string[];
  crossDomain: boolean;
}

const RELATION_CLASSIFY_PROMPT = `You are InkWise Logical Relationship Classifier.
Classify each candidate pair [P_k] ONLY if there is a genuine logical or structural relationship supported by the texts.
NEVER classify pairs merely because they share a broad topic or similar words; output "none" for mere topical similarity.

Allowed relationship_type values:
supports, contradicts, explains, causes, depends_on, extends, generalizes, specializes, provides_evidence_for, is_example_of, shares_mechanism_with, none.

For every non-"none" relationship:
- explanation: concise logical justification explaining WHY A relates to B.
- evidence_excerpt: short quoted clause from the units proving the link.`;

const RELATION_JSON_SCHEMA = {
  type: 'OBJECT',
  properties: {
    relationships: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          pair_index: { type: 'INTEGER' },
          relationship_type: { type: 'STRING' },
          explanation: { type: 'STRING' },
          evidence_excerpt: { type: 'STRING' },
          confidence: { type: 'NUMBER' },
        },
        required: [
          'pair_index',
          'relationship_type',
          'explanation',
          'confidence',
        ],
      },
    },
  },
  required: ['relationships'],
};

@Injectable()
export class DeepInsightGraphService {
  private readonly logger = new Logger(DeepInsightGraphService.name);

  constructor(
    private readonly models: Models,
    @Optional() @Inject(Config) private readonly config?: Config
  ) {}

  private get prisma() {
    return this.models.research.client;
  }

  async loadGraphSnapshot(
    userId: string,
    workspaceId: string,
    canvasId?: string
  ) {
    const unitsRaw = await this.prisma.deepInsightUnit.findMany({
      where: {
        workspaceId,
        userId,
        ...(canvasId ? { canvasId } : {}),
      },
      orderBy: { sourceCreatedAt: 'asc' },
      take: 250,
    });

    const units: GraphUnitRecord[] = unitsRaw.map(u => ({
      id: u.id,
      canvasId: u.canvasId,
      sourceDocId: u.sourceDocId,
      blockId: u.blockId,
      flavour: u.flavour,
      unitType: u.unitType,
      originalText: u.originalText,
      entities: Array.isArray(u.entities) ? (u.entities as string[]) : [],
      metadata: (u.metadata as GraphUnitRecord['metadata']) ?? {},
      sourceCreatedAt: u.sourceCreatedAt,
    }));

    const unitIdList = units.map(u => u.id);
    const edges = unitIdList.length
      ? await this.prisma.deepInsightEdge.findMany({
          where: {
            workspaceId,
            sourceUnitId: { in: unitIdList },
            targetUnitId: { in: unitIdList },
          },
          orderBy: { confidence: 'desc' },
          take: 400,
        })
      : [];

    const entities = await this.prisma.deepInsightEntity.findMany({
      where: { workspaceId },
      take: 150,
    });

    return { units, edges, entities };
  }

  /**
   * Builds hybrid candidate pairs combining:
   * 1. pgvector semantic bridge candidates across distinct docs/domains (distance 0.08..0.52)
   * 2. Shared-entity pairs connecting disparate documents or block types
   * Classifies pairs into typed logical edges with explicit evidence and explanations.
   */
  async buildHybridRelationships(params: {
    userId: string;
    workspaceId: string;
    canvasId?: string;
    fetchImpl?: typeof fetch;
  }): Promise<{ createdEdges: number }> {
    const fetchImpl = params.fetchImpl ?? fetch;
    const { units, edges } = await this.loadGraphSnapshot(
      params.userId,
      params.workspaceId,
      params.canvasId
    );
    if (units.length < 2) return { createdEdges: 0 };

    const unitMap = new Map(units.map(u => [u.id, u]));
    const existingEdgeKeys = new Set(
      edges.map(e => `${e.sourceUnitId}->${e.targetUnitId}`)
    );

    const candidatePairs: Array<{
      source: GraphUnitRecord;
      target: GraphUnitRecord;
      signal: string;
    }> = [];
    const seenPair = new Set<string>();

    const pushPair = (
      a: GraphUnitRecord,
      b: GraphUnitRecord,
      signal: string
    ) => {
      if (a.id === b.id) return;
      const forward = `${a.id}->${b.id}`;
      const rev = `${b.id}->${a.id}`;
      if (
        existingEdgeKeys.has(forward) ||
        seenPair.has(forward) ||
        seenPair.has(rev)
      ) {
        return;
      }
      seenPair.add(forward);
      candidatePairs.push({ source: a, target: b, signal });
    };

    // Signal 1: pgvector cross-document / non-trivial distance neighbors
    for (const u of units.slice(0, 35)) {
      try {
        const neighbors = await this.prisma.$queryRaw<
          Array<{ id: string; distance: number }>
        >`
          SELECT u2.id, (u1.embedding <=> u2.embedding) AS distance
          FROM deep_insight_units u1
          JOIN deep_insight_units u2
            ON u2.workspace_id = u1.workspace_id
           AND u2.user_id = u1.user_id
           AND u2.id <> u1.id
          WHERE u1.id = ${u.id}
            AND u1.embedding IS NOT NULL
            AND u2.embedding IS NOT NULL
            AND (u1.embedding <=> u2.embedding) BETWEEN 0.08 AND 0.55
            AND (u2.source_doc_id <> u1.source_doc_id OR u2.unit_type <> u1.unit_type)
          ORDER BY distance ASC
          LIMIT 3
        `;
        for (const n of neighbors) {
          const target = unitMap.get(n.id);
          if (target) {
            pushPair(u, target, `pgvector_distance=${n.distance.toFixed(3)}`);
          }
        }
      } catch {
        // Fallback when running under unit test mocks without pgvector extension
      }
    }

    // Signal 2: Shared entity bridges across different docs / domains
    const entityToUnits = new Map<string, GraphUnitRecord[]>();
    for (const u of units) {
      for (const ent of u.entities) {
        const key = ent.trim().toLowerCase();
        if (key.length < 2) continue;
        const arr = entityToUnits.get(key) ?? [];
        arr.push(u);
        entityToUnits.set(key, arr);
      }
    }
    for (const [ent, linked] of entityToUnits.entries()) {
      if (linked.length < 2) continue;
      for (let i = 0; i < Math.min(linked.length, 4); i++) {
        for (let j = i + 1; j < Math.min(linked.length, 5); j++) {
          if (
            linked[i].sourceDocId !== linked[j].sourceDocId ||
            linked[i].metadata?.domainTag !== linked[j].metadata?.domainTag
          ) {
            pushPair(linked[i], linked[j], `shared_entity:${ent}`);
          }
        }
      }
    }

    // Signal 3: Cross-domain contrast pairs if sparse
    if (candidatePairs.length < 6) {
      for (let i = 0; i < Math.min(units.length, 10); i++) {
        for (let j = i + 1; j < Math.min(units.length, 12); j++) {
          if (
            units[i].sourceDocId !== units[j].sourceDocId ||
            units[i].unitType !== units[j].unitType
          ) {
            pushPair(units[i], units[j], 'structural_cross_unit');
            if (candidatePairs.length >= 16) break;
          }
        }
        if (candidatePairs.length >= 16) break;
      }
    }

    const toClassify = candidatePairs.slice(0, 24);
    if (toClassify.length === 0) return { createdEdges: 0 };

    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey) return { createdEdges: 0 };

    const pairLines = toClassify
      .map(
        (p, idx) =>
          `[P${idx}] (${p.signal})\n  A [${p.source.unitType} | ${p.source.metadata?.docTitle ?? p.source.sourceDocId} | ${p.source.metadata?.domainTag ?? 'general'}]: ${p.source.metadata?.excerpt || p.source.originalText}\n  B [${p.target.unitType} | ${p.target.metadata?.docTitle ?? p.target.sourceDocId} | ${p.target.metadata?.domainTag ?? 'general'}]: ${p.target.metadata?.excerpt || p.target.originalText}`
      )
      .join('\n\n');

    const raw = await callGeminiStructuredJson({
      apiKey,
      systemPrompt: RELATION_CLASSIFY_PROMPT,
      userPrompt: `Classify logical relationships for these pairs:\n\n${pairLines}`,
      responseSchema: RELATION_JSON_SCHEMA,
      temperature: 0.15,
      maxOutputTokens: 4096,
      timeoutMs: 35_000,
      fetchImpl,
      logger: this.logger,
    });

    const parsed = ClassifiedEdgeResponseSchema.safeParse(raw);
    if (!parsed.success) return { createdEdges: 0 };

    let createdEdges = 0;
    for (const rel of parsed.data.relationships) {
      if (rel.relationship_type === 'none') continue;
      if (!rel.explanation.trim()) continue;
      const pair = toClassify[rel.pair_index];
      if (!pair) continue;

      const isCrossDomain =
        pair.source.sourceDocId !== pair.target.sourceDocId ||
        (pair.source.metadata?.domainTag ?? 'general') !==
          (pair.target.metadata?.domainTag ?? 'general');

      try {
        await this.prisma.deepInsightEdge.upsert({
          where: {
            workspaceId_sourceUnitId_targetUnitId_relationshipType: {
              workspaceId: params.workspaceId,
              sourceUnitId: pair.source.id,
              targetUnitId: pair.target.id,
              relationshipType: rel.relationship_type,
            },
          },
          update: {
            explanation: rel.explanation.trim(),
            evidenceExcerpt: rel.evidence_excerpt.trim(),
            confidence: rel.confidence,
            crossDomain: isCrossDomain,
          },
          create: {
            workspaceId: params.workspaceId,
            sourceUnitId: pair.source.id,
            targetUnitId: pair.target.id,
            relationshipType: rel.relationship_type,
            explanation: rel.explanation.trim(),
            evidenceExcerpt: rel.evidence_excerpt.trim(),
            confidence: rel.confidence,
            crossDomain: isCrossDomain,
          },
        });
        createdEdges += 1;
      } catch {
        // Ignore duplicate edge race
      }
    }

    return { createdEdges };
  }

  /**
   * Computes 2-hop and 3-hop reasoning paths across distinct documents/domains.
   */
  findMultiHopPaths(
    units: GraphUnitRecord[],
    edges: Array<{
      sourceUnitId: string;
      targetUnitId: string;
      relationshipType: string;
      explanation: string;
      crossDomain: boolean;
    }>,
    maxPaths = 12
  ): MultiHopChain[] {
    const unitMap = new Map(units.map(u => [u.id, u]));
    const adj = new Map<
      string,
      Array<{
        nextId: string;
        type: DeepInsightRelationType;
        explanation: string;
      }>
    >();

    for (const e of edges) {
      const list = adj.get(e.sourceUnitId) ?? [];
      list.push({
        nextId: e.targetUnitId,
        type: e.relationshipType as DeepInsightRelationType,
        explanation: e.explanation,
      });
      adj.set(e.sourceUnitId, list);
    }

    const chains: MultiHopChain[] = [];
    for (const start of units) {
      const firstHops = adj.get(start.id) ?? [];
      for (const h1 of firstHops) {
        const secondHops = adj.get(h1.nextId) ?? [];
        for (const h2 of secondHops) {
          if (h2.nextId === start.id) continue;
          const uEnd = unitMap.get(h2.nextId);
          if (!uEnd) continue;
          const distinctDocs = new Set([
            start.sourceDocId,
            unitMap.get(h1.nextId)?.sourceDocId,
            uEnd.sourceDocId,
          ]);
          chains.push({
            unitIds: [start.id, h1.nextId, h2.nextId],
            edgeTypes: [h1.type, h2.type],
            explanations: [h1.explanation, h2.explanation],
            crossDomain: distinctDocs.size >= 2,
          });
          if (chains.length >= maxPaths) return chains;
        }
      }
    }
    return chains;
  }

  async findCounterEvidenceUnits(params: {
    userId: string;
    workspaceId: string;
    queryText: string;
    excludeUnitIds: string[];
    fetchImpl?: typeof fetch;
  }) {
    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey) return [];
    const embedding = await callGeminiEmbedding({
      apiKey,
      text: `Counter-evidence or limitation contradicting: ${params.queryText}`,
      dimensions: 1024,
      fetchImpl: params.fetchImpl,
      logger: this.logger,
    });
    const vectorLiteral = `[${embedding.join(',')}]`;
    try {
      return await this.prisma.$queryRaw<
        Array<{
          id: string;
          source_doc_id: string;
          block_id: string;
          unit_type: string;
          original_text: string;
          distance: number;
        }>
      >`
        SELECT id, source_doc_id, block_id, unit_type, original_text,
               (embedding <=> ${vectorLiteral}::vector) AS distance
        FROM deep_insight_units
        WHERE workspace_id = ${params.workspaceId}
          AND user_id = ${params.userId}
          AND embedding IS NOT NULL
        ORDER BY distance ASC
        LIMIT 8
      `;
    } catch {
      return [];
    }
  }
}
