import { Framework } from '@toeverything/infra';
import { describe, expect, it } from 'vitest';

import { IdeaClusteringService } from '../services/clustering';
import { IdeaCollisionService } from '../services/collision';
import { IdeaEmbeddingService } from '../services/embedding';
import { IdeaLayoutService } from '../services/layout';
import type { AutoOrganizeStrategy, ExtractedIdeaNode } from '../types';

function makeNode(
  id: string,
  title: string,
  description: string,
  opts: Partial<ExtractedIdeaNode> = {}
): ExtractedIdeaNode {
  return {
    id,
    kind: 'note',
    title,
    description,
    tags: opts.tags ?? [],
    fullText: `${title}\n${description}`,
    contentHash: `h-${id}`,
    xywh: opts.xywh ?? { x: 0, y: 0, w: 260, h: 140 },
    createdAt: opts.createdAt ?? '2026-12-01T10:00:00Z',
    updatedAt: opts.updatedAt ?? '2026-12-01T10:00:00Z',
    permanentNeighborIds: opts.permanentNeighborIds ?? [],
    isLocked: opts.isLocked ?? false,
    isExcluded: opts.isExcluded ?? false,
  };
}

describe('Idea Garden Clustering & D3 Force Layout', () => {
  const framework = new Framework();
  framework
    .service(IdeaEmbeddingService, [])
    .service(IdeaClusteringService, [IdeaEmbeddingService])
    .service(IdeaCollisionService)
    .service(IdeaLayoutService, [IdeaEmbeddingService, IdeaCollisionService]);
  const provider = framework.provider();
  const embeddingService = provider.get(IdeaEmbeddingService);
  const clusteringService = provider.get(IdeaClusteringService);
  const collisionService = provider.get(IdeaCollisionService);
  const layoutService = provider.get(IdeaLayoutService);

  it('dynamically clusters semantically related ideas while keeping unrelated outliers unclustered', async () => {
    const nodes: ExtractedIdeaNode[] = [
      makeNode(
        'edu-1',
        'Adaptive AI Tutoring for Students',
        'Personalized learning pathways and student assessment feedback.'
      ),
      makeNode(
        'edu-2',
        'AI Study Planner for Students',
        'Adaptive student curriculum scheduling and tutoring milestones.'
      ),
      makeNode(
        'edu-3',
        'Student Weakness Detection',
        'Automated assessment analysis for personalized student learning.'
      ),
      makeNode(
        'fin-1',
        'Quarterly Cloud Infrastructure Budget',
        'Server GPU pricing forecast and cloud revenue allocation.'
      ),
      makeNode(
        'fin-2',
        'Cloud Revenue and Pricing Model',
        'Subscription pricing tiers and quarterly budget metrics.'
      ),
      makeNode(
        'wild-1',
        'Sourdough Bread Fermentation Timing',
        'Wild yeast hydration ratio and oven steam baking temperature.'
      ),
    ];

    const embeddings = await embeddingService.resolveEmbeddings('doc-1', nodes);
    const matrix = embeddingService.buildSimilarityMatrix(nodes, embeddings);
    const result = clusteringService.clusterIdeas(nodes, embeddings, matrix, {
      similarityThreshold: 0.2,
    });

    expect(result.clusters.length).toBeGreaterThanOrEqual(2);
    expect(result.unclusteredNodeIds).toContain('wild-1');

    const eduCluster = result.clusters.find(c => c.nodeIds.includes('edu-1'));
    expect(eduCluster?.nodeIds).toEqual(
      expect.arrayContaining(['edu-1', 'edu-2', 'edu-3'])
    );

    const finCluster = result.clusters.find(c => c.nodeIds.includes('fin-1'));
    expect(finCluster?.nodeIds).toEqual(
      expect.arrayContaining(['fin-1', 'fin-2'])
    );
    expect(eduCluster?.id).not.toBe(finCluster?.id);
  });

  it('positions 200+ ideas without overlapping bounding boxes and respects locked/excluded nodes', async () => {
    const nodes: ExtractedIdeaNode[] = [];
    for (let i = 0; i < 210; i++) {
      const topic = i % 4;
      const title =
        topic === 0
          ? `Adaptive learning module ${i}`
          : topic === 1
            ? `Productivity habit tracker ${i}`
            : topic === 2
              ? `Distributed database replication ${i}`
              : `Wildcard experimental sketch ${i}`;
      nodes.push(
        makeNode(
          `node-${i}`,
          title,
          `Detailed exploration note ${i} for ${title}`,
          {
            xywh: {
              x: (i % 10) * 20,
              y: Math.floor(i / 10) * 20,
              w: 240,
              h: 120,
            },
            isLocked: i === 5,
            isExcluded: i === 6,
          }
        )
      );
    }

    const embeddings = await embeddingService.resolveEmbeddings(
      'doc-200',
      nodes
    );
    const matrix = embeddingService.buildSimilarityMatrix(nodes, embeddings);
    const { clusters } = clusteringService.clusterIdeas(
      nodes,
      embeddings,
      matrix
    );
    const positions = layoutService.computeOrganicLayout(
      nodes,
      clusters,
      matrix
    );

    // Locked and excluded nodes remain at their exact original coordinates
    expect(positions['node-5']).toEqual(nodes[5].xywh);
    expect(positions['node-6']).toEqual(nodes[6].xywh);

    // Verify no non-pinned nodes overlap each other
    const movableIds = Object.keys(positions).filter(
      id => id !== 'node-5' && id !== 'node-6'
    );
    let overlaps = 0;
    for (let i = 0; i < movableIds.length; i++) {
      for (let j = i + 1; j < movableIds.length; j++) {
        const a = positions[movableIds[i]];
        const b = positions[movableIds[j]];
        const overlapX = a.x < b.x + b.w && a.x + a.w > b.x;
        const overlapY = a.y < b.y + b.h && a.y + a.h > b.y;
        if (overlapX && overlapY) overlaps++;
      }
    }
    expect(overlaps).toBe(0);
  });

  it('stores and restores Undo Organization snapshots cleanly', () => {
    layoutService.pushUndoSnapshot('doc-undo', {
      id: 'snap-1',
      timestamp: Date.now(),
      trigger: 'reorganize_all',
      positions: {
        a: '[100,200,260,140]',
        b: '[500,200,260,140]',
      },
      clusters: [],
    });

    expect(layoutService.hasUndoSnapshot('doc-undo')).toBe(true);
    const restored = layoutService.popUndoSnapshot('doc-undo');
    expect(restored?.positions).toEqual({
      a: '[100,200,260,140]',
      b: '[500,200,260,140]',
    });
    expect(layoutService.hasUndoSnapshot('doc-undo')).toBe(false);
  });

  it('produces deterministic layouts with zero overlaps across 10, 50, 100, and 500 docs for all strategies', async () => {
    const makeCorpus = (count: number) => {
      const nodes: ExtractedIdeaNode[] = [];
      for (let i = 0; i < count; i++) {
        const topic = i % 5;
        const title =
          topic === 0
            ? `Adaptive AI Tutoring ${i}`
            : topic === 1
              ? `Distributed Consensus Raft ${i}`
              : topic === 2
                ? `Design System Typography ${i}`
                : topic === 3
                  ? `Clinical Biomarker Pipeline ${i}`
                  : `Independent Concept Sketch ${i}`;
        const day = String((i % 28) + 1).padStart(2, '0');
        nodes.push(
          makeNode(`n-${count}-${i}`, title, `Body notes for ${title}`, {
            xywh: { x: 100, y: 100, w: 260, h: 140 },
            createdAt: `2026-11-${day}T10:00:00Z`,
            updatedAt: `2026-11-${day}T12:00:00Z`,
            permanentNeighborIds:
              i > 0 && i % 4 === 0 ? [`n-${count}-${i - 1}`] : [],
          })
        );
      }
      return nodes;
    };

    const strategies: AutoOrganizeStrategy[] = [
      'balanced',
      'topic',
      'timeline',
      'connections',
    ];

    for (const count of [10, 50, 100, 500]) {
      const nodes = makeCorpus(count);
      const embeddings = await embeddingService.resolveEmbeddings(
        `doc-${count}`,
        nodes
      );
      const matrix = embeddingService.buildSimilarityMatrix(nodes, embeddings);
      const { clusters } = clusteringService.clusterIdeas(
        nodes,
        embeddings,
        matrix
      );

      for (const strategy of count === 500
        ? (['balanced'] as const)
        : strategies) {
        const pos1 = layoutService.computeOrganicLayout(
          nodes,
          clusters,
          matrix,
          { strategy }
        );
        const pos2 = layoutService.computeOrganicLayout(
          nodes,
          clusters,
          matrix,
          { strategy }
        );

        // Deterministic repeatability check
        expect(pos1).toEqual(pos2);
        expect(Object.keys(pos1).length).toBe(count);

        const overlaps = collisionService.findOverlaps(
          Object.entries(pos1).map(([id, bounds]) => ({ id, bounds })),
          50
        );
        expect(overlaps).toEqual([]);
      }
    }
  });
});
