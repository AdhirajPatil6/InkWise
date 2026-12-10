import { Framework } from '@toeverything/infra';
import { describe, expect, it } from 'vitest';

import { IdeaEmbeddingService } from '../services/embedding';
import { IdeaEvolutionService } from '../services/evolution';
import {
  IdeaDiscoveryService,
  makeConnectionPairKey,
} from '../services/serendipity';
import type { ExtractedIdeaNode, IdeaCluster } from '../types';

function makeIdea(
  id: string,
  title: string,
  description: string,
  createdAt = '2026-12-01T10:00:00Z',
  permanentNeighborIds: string[] = []
): ExtractedIdeaNode {
  return {
    id,
    kind: 'note',
    title,
    description,
    tags: [],
    fullText: `${title}\n${description}`,
    contentHash: `h-${id}`,
    xywh: { x: 0, y: 0, w: 260, h: 140 },
    createdAt,
    updatedAt: createdAt,
    permanentNeighborIds,
    isLocked: false,
    isExcluded: false,
  };
}

describe('Idea Garden Hidden Connection Discovery & Evolution Tracking', () => {
  const framework = new Framework();
  framework
    .service(IdeaEmbeddingService, [])
    .service(IdeaDiscoveryService, [IdeaEmbeddingService])
    .service(IdeaEvolutionService, [IdeaEmbeddingService]);
  const provider = framework.provider();
  const embeddingService = provider.get(IdeaEmbeddingService);
  const discoveryService = provider.get(IdeaDiscoveryService);
  const evolutionService = provider.get(IdeaEvolutionService);

  it('detects cross-cluster hidden connections and skips rejected or permanently connected pairs', async () => {
    const nodes = [
      makeIdea(
        'a1',
        'Gamification in Education',
        'Reward students with learning streaks and mastery badges.'
      ),
      makeIdea(
        'b1',
        'Personal Productivity Tracking',
        'Habit streaks, daily goal rewards, and student progress tracking.'
      ),
      makeIdea(
        'b2',
        'Already Linked Note',
        'Student progress dashboard and reward goals.',
        '2026-12-01T12:00:00Z',
        ['a1']
      ),
    ];

    const clusters: IdeaCluster[] = [
      {
        id: 'c-edu',
        name: 'Education',
        isCustomName: false,
        description: '',
        colorIndex: 0,
        nodeIds: ['a1'],
        secondaryNodeIds: [],
        centroid: { x: 0, y: 0 },
        bounds: { x: 0, y: 0, w: 300, h: 200 },
        isCollapsed: false,
        insights: {
          mostConnectedNodeId: 'a1',
          strongestRelationships: [],
          recentNodeIds: ['a1'],
          unexploredDirections: [],
        },
      },
      {
        id: 'c-prod',
        name: 'Productivity',
        isCustomName: false,
        description: '',
        colorIndex: 1,
        nodeIds: ['b1', 'b2'],
        secondaryNodeIds: [],
        centroid: { x: 500, y: 0 },
        bounds: { x: 400, y: 0, w: 300, h: 200 },
        isCollapsed: false,
        insights: {
          mostConnectedNodeId: 'b1',
          strongestRelationships: [],
          recentNodeIds: ['b1'],
          unexploredDirections: [],
        },
      },
    ];

    const embeddings = await embeddingService.resolveEmbeddings(
      'doc-disc',
      nodes
    );
    const matrix = embeddingService.buildSimilarityMatrix(nodes, embeddings);

    const discovered = discoveryService.detectHiddenConnections(
      nodes,
      clusters,
      matrix,
      new Set(),
      []
    );

    expect(
      discovered.some(c => c.pairKey === makeConnectionPairKey('a1', 'b1'))
    ).toBe(true);
    // Already permanently connected pair must not be re-suggested
    expect(
      discovered.some(c => c.pairKey === makeConnectionPairKey('a1', 'b2'))
    ).toBe(false);

    // Rejected pair must stay suppressed
    const suppressed = discoveryService.detectHiddenConnections(
      nodes,
      clusters,
      matrix,
      new Set([makeConnectionPairKey('a1', 'b1')]),
      []
    );
    expect(
      suppressed.some(c => c.pairKey === makeConnectionPairKey('a1', 'b1'))
    ).toBe(false);
  });

  it('tracks chronological idea evolution chains without merging separate ideas', async () => {
    const nodes = [
      makeIdea(
        'e1',
        'AI for Students',
        'Using artificial intelligence to support student learning.',
        '2026-10-01T09:00:00Z'
      ),
      makeIdea(
        'e2',
        'Personalized AI Study Planner',
        'AI study schedule adapting to student learning pace.',
        '2026-10-10T09:00:00Z'
      ),
      makeIdea(
        'e3',
        'AI-Based Weakness Detection',
        'Detecting student learning gaps in the personalized AI study planner.',
        '2026-10-20T09:00:00Z'
      ),
    ];

    const embeddings = await embeddingService.resolveEmbeddings(
      'doc-evo',
      nodes
    );
    const matrix = embeddingService.buildSimilarityMatrix(nodes, embeddings);
    const chains = evolutionService.buildEvolutionChains(nodes, matrix);

    expect(chains.length).toBe(1);
    expect(chains[0].steps.map(s => s.nodeId)).toEqual(['e1', 'e2', 'e3']);
    expect(chains[0].steps[0].role).toBe('seed');
  });

  it('generates emerging topics, common cross-cluster themes, and recurring concepts without mutating existing connections', async () => {
    const nodes = [
      makeIdea(
        'n1',
        'Telemetry Pipeline Overview',
        'Streaming telemetry ingestion and vector indexing across notebooks.'
      ),
      makeIdea(
        'n2',
        'Vector Storage Schema',
        'Vector index partitioning and telemetry metrics.'
      ),
      makeIdea(
        'n3',
        'Edge Search Ranking',
        'Hybrid lexical and vector ranking for telemetry queries.'
      ),
      makeIdea(
        'u1',
        'Quantum Espresso Timer',
        'Extraction flow profiling with telemetry pressure sensor.'
      ),
      makeIdea(
        'u2',
        'Espresso Grinder Calibration',
        'Burr alignment logs and pressure flow calibration.'
      ),
    ];

    const clusters: IdeaCluster[] = [
      {
        id: 'c-search',
        name: 'Search Architecture',
        isCustomName: false,
        description: '',
        colorIndex: 0,
        nodeIds: ['n1', 'n2'],
        secondaryNodeIds: ['n3'],
        centroid: { x: 0, y: 0 },
        bounds: { x: 0, y: 0, w: 300, h: 200 },
        isCollapsed: false,
        insights: {
          mostConnectedNodeId: 'n1',
          strongestRelationships: [],
          recentNodeIds: ['n1'],
          unexploredDirections: [],
        },
      },
      {
        id: 'c-rank',
        name: 'Ranking & Retrieval',
        isCustomName: false,
        description: '',
        colorIndex: 1,
        nodeIds: ['n3'],
        secondaryNodeIds: [],
        centroid: { x: 500, y: 0 },
        bounds: { x: 400, y: 0, w: 300, h: 200 },
        isCollapsed: false,
        insights: {
          mostConnectedNodeId: 'n3',
          strongestRelationships: [],
          recentNodeIds: ['n3'],
          unexploredDirections: [],
        },
      },
    ];

    const embeddings = await embeddingService.resolveEmbeddings(
      'doc-disc-2',
      nodes
    );
    const matrix = embeddingService.buildSimilarityMatrix(nodes, embeddings);
    const conns = discoveryService.detectHiddenConnections(
      nodes,
      clusters,
      matrix,
      new Set(),
      []
    );
    const sug = discoveryService.generateLocalDiscoverySuggestions(
      nodes,
      clusters,
      conns
    );

    const kinds = new Set(sug.map(s => s.kind));
    expect(kinds.has('emerging_topic')).toBe(true);
    expect(kinds.has('common_theme') || kinds.has('recurring_concept')).toBe(
      true
    );
    // Original node permanentNeighborIds untouched
    for (const n of nodes) {
      expect(n.permanentNeighborIds).toEqual([]);
    }
  });
});
