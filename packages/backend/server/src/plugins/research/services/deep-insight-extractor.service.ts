import { createHash } from 'node:crypto';

import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import * as Y from 'yjs';

import { Config } from '../../../base';
import { DocReader, PgWorkspaceDocStorageAdapter } from '../../../core/doc';
import { PermissionAccess } from '../../../core/permission';
import { Models } from '../../../models';
import { ExtractedUnitsResponseSchema } from '../schemas/deep-insight.schema';
import {
  callGeminiEmbedding,
  callGeminiStructuredJson,
  resolveGeminiApiKey,
} from './gemini-client';

export interface DecodedCanvasBlock {
  docId: string;
  canvasId: string;
  docTitle: string;
  blockId: string;
  flavour: string;
  positionIndex: number;
  text: string;
  contentHash: string;
  sourceCreatedAt: Date;
}

export interface TemporalSnapshotDelta {
  docId: string;
  docTitle: string;
  timestamp: string;
  summary: string;
}

const EXTRACTION_SYSTEM_PROMPT = `You are InkWise Knowledge Unit Extractor.
Break raw canvas blocks (notes, shapes, sticky notes, paragraphs, lists) into atomic epistemic units.

Allowed unit_type values:
claim, observation, fact, hypothesis, argument, definition, question, decision, conclusion, example, assumption, prediction.

Rules:
1. Reference source_block_index ONLY from the numbered input blocks [B0], [B1], ...
2. excerpt MUST come directly from the source block text without inventing facts or citations.
3. Extract 2-8 concise normalized entities per unit (concepts, methods, systems, phenomena, variables).
4. Set domain_tag to a concise 1-2 word topic label (e.g. "distributed_systems", "neuroscience", "product_growth").`;

const EXTRACTION_JSON_SCHEMA = {
  type: 'OBJECT',
  properties: {
    units: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          source_block_index: { type: 'INTEGER' },
          unit_type: { type: 'STRING' },
          excerpt: { type: 'STRING' },
          entities: { type: 'ARRAY', items: { type: 'STRING' } },
          domain_tag: { type: 'STRING' },
        },
        required: ['source_block_index', 'unit_type', 'excerpt', 'entities'],
      },
    },
  },
  required: ['units'],
};

function readYTextOrString(val: unknown): string {
  if (typeof val === 'string') return val.trim();
  if (val instanceof Y.Text) return val.toString().trim();
  if (val && typeof val === 'object' && 'toString' in val) {
    const str = String(val).trim();
    return str === '[object Object]' ? '' : str;
  }
  return '';
}

/**
 * Pure Yjs decoder for BlockSuite snapshots covering both regular text blocks
 * (`affine:paragraph`, `affine:list`, `affine:callout`) and Edgeless canvas surface
 * items (`affine:surface` shapes, sticky text, mindmap nodes, connector labels).
 */
export function decodeYjsSnapshotBlocks(
  docId: string,
  docTitle: string,
  bin: Uint8Array,
  sourceCreatedAt: Date
): DecodedCanvasBlock[] {
  const ydoc = new Y.Doc();
  Y.applyUpdate(ydoc, bin);

  const blocksMap = ydoc.getMap<Y.Map<unknown>>('blocks');
  const results: DecodedCanvasBlock[] = [];
  let pos = 0;

  blocksMap.forEach((yBlock, blockKey) => {
    if (!(yBlock instanceof Y.Map)) return;
    const flavour = String(yBlock.get('sys:flavour') ?? 'unknown');
    const blockId = String(yBlock.get('sys:id') ?? blockKey);

    // 1. Standard text / paragraph / list / code / latex blocks
    const propText = readYTextOrString(yBlock.get('prop:text'));
    if (propText && propText.length >= 12) {
      results.push({
        docId,
        canvasId: docId,
        docTitle,
        blockId,
        flavour,
        positionIndex: pos++,
        text: propText,
        contentHash: createHash('sha256')
          .update(`${flavour}:${propText}`)
          .digest('hex'),
        sourceCreatedAt,
      });
    }

    // 2. Surface canvas elements (edgeless shapes, text boxes, connectors, mindmap nodes)
    if (flavour === 'affine:surface') {
      const elements = yBlock.get('prop:elements');
      if (elements instanceof Y.Map) {
        const inner = elements.get('value') ?? elements;
        if (inner instanceof Y.Map) {
          inner.forEach((elVal, elId) => {
            if (!(elVal instanceof Y.Map)) return;
            const elType = String(elVal.get('type') ?? 'element');
            const text = readYTextOrString(elVal.get('text'));
            const title = readYTextOrString(elVal.get('title'));
            const combined = [title, text].filter(Boolean).join(': ').trim();
            if (combined.length >= 10) {
              results.push({
                docId,
                canvasId: docId,
                docTitle,
                blockId: `${blockId}:${String(elId)}`,
                flavour: `affine:surface:${elType}`,
                positionIndex: pos++,
                text: combined,
                contentHash: createHash('sha256')
                  .update(`surface:${elType}:${combined}`)
                  .digest('hex'),
                sourceCreatedAt,
              });
            }
          });
        }
      }
    }
  });

  // Fallback for Workspace title if document had only root title
  if (results.length === 0 && docTitle.trim().length >= 12) {
    const t = docTitle.trim();
    results.push({
      docId,
      canvasId: docId,
      docTitle: t,
      blockId: `${docId}:title`,
      flavour: 'affine:page',
      positionIndex: 0,
      text: t,
      contentHash: createHash('sha256').update(`title:${t}`).digest('hex'),
      sourceCreatedAt,
    });
  }

  return results;
}

@Injectable()
export class DeepInsightExtractorService {
  private readonly logger = new Logger(DeepInsightExtractorService.name);

  constructor(
    private readonly models: Models,
    private readonly ac: PermissionAccess,
    private readonly docReader: DocReader,
    private readonly docStorage: PgWorkspaceDocStorageAdapter,
    @Optional() @Inject(Config) private readonly config?: Config
  ) {}

  private get prisma() {
    return this.models.research.client;
  }

  /**
   * Lists only documents/canvases in the workspace that `userId` is permitted to read (`Doc.Read`).
   */
  async getAccessibleDocs(
    userId: string,
    workspaceId: string,
    canvasId?: string
  ) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');

    const docs = await this.prisma.workspaceDoc.findMany({
      where: {
        workspaceId,
        blocked: false,
        ...(canvasId ? { docId: canvasId } : {}),
      },
      take: 80,
    });

    const readable: typeof docs = [];
    for (const d of docs) {
      if (d.docId === workspaceId) continue; // skip workspace root meta doc
      try {
        const canRead = await this.ac
          .user(userId)
          .workspace(workspaceId)
          .doc(d.docId)
          .can('Doc.Read');
        if (canRead) {
          readable.push(d);
        }
      } catch {
        // Deny by default if permission check cannot resolve
      }
    }
    return readable;
  }

  /**
   * Reads recent SnapshotHistory entries across accessible canvases for Thought Evolution analysis.
   */
  async collectTemporalDeltas(
    userId: string,
    workspaceId: string,
    canvasId?: string
  ): Promise<TemporalSnapshotDelta[]> {
    const accessible = await this.getAccessibleDocs(
      userId,
      workspaceId,
      canvasId
    );
    const titleMap = new Map(
      accessible.map(d => [d.docId, d.title || 'Untitled Canvas'])
    );
    const docIds = accessible.map(d => d.docId).slice(0, 20);
    if (!docIds.length) return [];

    const snapshots = await this.prisma.snapshotHistory.findMany({
      where: {
        workspaceId,
        id: { in: docIds },
      },
      orderBy: { timestamp: 'asc' },
      take: 40,
    });

    const deltas: TemporalSnapshotDelta[] = [];
    for (const snap of snapshots) {
      const blocks = decodeYjsSnapshotBlocks(
        snap.id,
        titleMap.get(snap.id) ?? 'Untitled Canvas',
        snap.blob,
        snap.timestamp
      );
      if (blocks.length === 0) continue;
      deltas.push({
        docId: snap.id,
        docTitle: titleMap.get(snap.id) ?? 'Untitled Canvas',
        timestamp: snap.timestamp.toISOString(),
        summary: blocks
          .slice(0, 6)
          .map(b => b.text)
          .join(' | ')
          .slice(0, 600),
      });
    }
    return deltas;
  }

  /**
   * Incrementally extracts Knowledge Units, Entities, and 1024d pgvector embeddings
   * from accessible canvases. Unchanged blocks (matching `contentHash`) are skipped.
   */
  async extractIncrementalForWorkspace(params: {
    userId: string;
    workspaceId: string;
    canvasId?: string;
    forceReindex?: boolean;
    fetchImpl?: typeof fetch;
    onProgress?: (pct: number, msg: string) => Promise<void>;
  }): Promise<{
    extractedCount: number;
    skippedUnchangedCount: number;
    totalUnits: number;
  }> {
    const fetchImpl = params.fetchImpl ?? fetch;
    const accessibleDocs = await this.getAccessibleDocs(
      params.userId,
      params.workspaceId,
      params.canvasId
    );

    if (accessibleDocs.length === 0) {
      return { extractedCount: 0, skippedUnchangedCount: 0, totalUnits: 0 };
    }

    const allBlocks: DecodedCanvasBlock[] = [];
    for (const d of accessibleDocs) {
      const record = await this.docReader.getDoc(params.workspaceId, d.docId);
      const bin =
        record?.bin ??
        (await this.docStorage.getDoc(params.workspaceId, d.docId))?.bin;
      if (!bin) continue;

      const ts = record?.timestamp ? new Date(record.timestamp) : new Date();
      const blocks = decodeYjsSnapshotBlocks(
        d.docId,
        d.title || 'Untitled Note',
        bin,
        ts
      );
      allBlocks.push(...blocks);
    }

    const existingUnits = await this.prisma.deepInsightUnit.findMany({
      where: {
        workspaceId: params.workspaceId,
        userId: params.userId,
        ...(params.canvasId ? { canvasId: params.canvasId } : {}),
      },
      select: {
        id: true,
        sourceDocId: true,
        blockId: true,
        contentHash: true,
      },
    });

    const existingHashSet = new Set(
      existingUnits.map(u => `${u.sourceDocId}::${u.blockId}::${u.contentHash}`)
    );

    // Clean up stale units whose blocks were deleted or modified
    const activeHashKeys = new Set(
      allBlocks.map(b => `${b.docId}::${b.blockId}::${b.contentHash}`)
    );
    const staleIds = existingUnits
      .filter(
        u =>
          params.forceReindex ||
          !activeHashKeys.has(
            `${u.sourceDocId}::${u.blockId}::${u.contentHash}`
          )
      )
      .map(u => u.id);

    if (staleIds.length > 0) {
      await this.prisma.deepInsightUnit.deleteMany({
        where: { id: { in: staleIds } },
      });
    }

    const changedBlocks = params.forceReindex
      ? allBlocks
      : allBlocks.filter(
          b =>
            !existingHashSet.has(`${b.docId}::${b.blockId}::${b.contentHash}`)
        );

    const skippedUnchangedCount = allBlocks.length - changedBlocks.length;
    if (changedBlocks.length === 0) {
      const count = await this.prisma.deepInsightUnit.count({
        where: {
          workspaceId: params.workspaceId,
          userId: params.userId,
          ...(params.canvasId ? { canvasId: params.canvasId } : {}),
        },
      });
      return {
        extractedCount: 0,
        skippedUnchangedCount,
        totalUnits: count,
      };
    }

    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey) {
      throw new Error(
        'Gemini API key is not configured on the server (set GEMINI_API_KEY).'
      );
    }

    let extractedCount = 0;
    const BATCH_SIZE = 18;
    for (let i = 0; i < changedBlocks.length; i += BATCH_SIZE) {
      const batch = changedBlocks.slice(i, i + BATCH_SIZE);
      if (params.onProgress) {
        const pct = Math.min(
          35,
          10 + Math.round(((i + batch.length) / changedBlocks.length) * 25)
        );
        await params.onProgress(
          pct,
          `Extracting knowledge units (${i + batch.length}/${changedBlocks.length} blocks)...`
        );
      }

      const promptLines = batch
        .map(
          (b, idx) =>
            `[B${idx}] (${b.docTitle} | ${b.flavour}): ${b.text.slice(0, 1200)}`
        )
        .join('\n\n');

      const raw = await callGeminiStructuredJson({
        apiKey,
        systemPrompt: EXTRACTION_SYSTEM_PROMPT,
        userPrompt: `Extract atomic knowledge units from these blocks:\n\n${promptLines}`,
        responseSchema: EXTRACTION_JSON_SCHEMA,
        temperature: 0.15,
        maxOutputTokens: 4096,
        timeoutMs: 35_000,
        fetchImpl,
        logger: this.logger,
      });

      const parsed = ExtractedUnitsResponseSchema.safeParse(raw);
      if (!parsed.success) continue;

      for (let uIdx = 0; uIdx < parsed.data.units.length; uIdx++) {
        const extracted = parsed.data.units[uIdx];
        const sourceBlock = batch[extracted.source_block_index];
        if (!sourceBlock) continue;

        const cleanExcerpt = extracted.excerpt.trim();
        if (cleanExcerpt.length < 8) continue;

        const embedding = await callGeminiEmbedding({
          apiKey,
          text: `${extracted.unit_type}: ${cleanExcerpt} (${extracted.entities.join(', ')})`,
          dimensions: 1024,
          fetchImpl,
          logger: this.logger,
        });

        const unitRow = await this.prisma.deepInsightUnit.create({
          data: {
            workspaceId: params.workspaceId,
            userId: params.userId,
            canvasId: sourceBlock.canvasId,
            sourceDocId: sourceBlock.docId,
            blockId: sourceBlock.blockId,
            flavour: sourceBlock.flavour,
            unitType: extracted.unit_type,
            originalText: sourceBlock.text,
            contentHash: sourceBlock.contentHash,
            positionIndex: uIdx,
            sourceCreatedAt: sourceBlock.sourceCreatedAt,
            entities: extracted.entities,
            metadata: {
              docTitle: sourceBlock.docTitle,
              excerpt: cleanExcerpt,
              domainTag: extracted.domain_tag || 'general',
              rawPositionIndex: sourceBlock.positionIndex,
            },
          },
        });

        // Store pgvector 1024-d vector cleanly via parameterized SQL
        const vectorLiteral = `[${embedding.join(',')}]`;
        await this.prisma.$executeRaw`
          UPDATE deep_insight_units
          SET embedding = ${vectorLiteral}::vector
          WHERE id = ${unitRow.id}
        `;

        // Upsert entities linking back to this unit & doc
        for (const entityName of extracted.entities) {
          const normalized = entityName.trim().toLowerCase();
          if (normalized.length < 2) continue;
          const existingEntity = await this.prisma.deepInsightEntity.findUnique(
            {
              where: {
                workspaceId_normalizedName: {
                  workspaceId: params.workspaceId,
                  normalizedName: normalized,
                },
              },
            }
          );

          if (existingEntity) {
            const nextUnits = Array.from(
              new Set([
                ...((existingEntity.unitIds as string[]) || []),
                unitRow.id,
              ])
            );
            const nextDocs = Array.from(
              new Set([
                ...((existingEntity.docIds as string[]) || []),
                sourceBlock.docId,
              ])
            );
            await this.prisma.deepInsightEntity.update({
              where: { id: existingEntity.id },
              data: { unitIds: nextUnits, docIds: nextDocs },
            });
          } else {
            await this.prisma.deepInsightEntity.create({
              data: {
                workspaceId: params.workspaceId,
                normalizedName: normalized,
                displayName: entityName.trim(),
                unitIds: [unitRow.id],
                docIds: [sourceBlock.docId],
              },
            });
          }
        }

        extractedCount += 1;
      }
    }

    const totalUnits = await this.prisma.deepInsightUnit.count({
      where: {
        workspaceId: params.workspaceId,
        userId: params.userId,
        ...(params.canvasId ? { canvasId: params.canvasId } : {}),
      },
    });

    return {
      extractedCount,
      skippedUnchangedCount,
      totalUnits,
    };
  }
}
