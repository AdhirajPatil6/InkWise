import { Service } from '@toeverything/infra';

import type {
  EvolutionChain,
  EvolutionStep,
  ExtractedIdeaNode,
} from '../types';
import type { IdeaEmbeddingService } from './embedding';

export interface EvolutionCandidatePair {
  olderNodeId: string;
  newerNodeId: string;
  olderTitle: string;
  olderExcerpt: string;
  newerTitle: string;
  newerExcerpt: string;
  similarity: number;
}

export class IdeaEvolutionService extends Service {
  constructor(private readonly embeddingService: IdeaEmbeddingService) {
    super();
  }

  detectEvolutionCandidates(
    nodes: ExtractedIdeaNode[],
    similarityMatrix: Map<string, number>
  ): EvolutionCandidatePair[] {
    const ordered = nodes
      .slice()
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );

    const pairs: EvolutionCandidatePair[] = [];
    for (let i = 0; i < ordered.length; i++) {
      for (let j = i + 1; j < ordered.length; j++) {
        const older = ordered[i];
        const newer = ordered[j];
        const sim = this.embeddingService.getPairSimilarity(
          similarityMatrix,
          older.id,
          newer.id
        );
        // Recognize conceptual lineage without requiring duplicate text
        if (sim >= 0.22 && sim <= 0.96) {
          pairs.push({
            olderNodeId: older.id,
            newerNodeId: newer.id,
            olderTitle: older.title,
            olderExcerpt: older.description || older.fullText,
            newerTitle: newer.title,
            newerExcerpt: newer.description || newer.fullText,
            similarity: sim,
          });
        }
      }
    }

    return pairs.sort((a, b) => b.similarity - a.similarity).slice(0, 20);
  }

  buildEvolutionChains(
    nodes: ExtractedIdeaNode[],
    similarityMatrix: Map<string, number>,
    aiVerdicts?: Array<{
      olderNodeId: string;
      newerNodeId: string;
      isEvolution: boolean;
      role?: 'seed' | 'specialization' | 'extension' | 'pivot';
      summary?: string;
    }>
  ): EvolutionChain[] {
    const nodeById = new Map(nodes.map(n => [n.id, n]));
    const ordered = nodes
      .slice()
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );

    if (ordered.length < 2) return [];

    const verdictMap = new Map<
      string,
      {
        isEvolution: boolean;
        role?: 'seed' | 'specialization' | 'extension' | 'pivot';
        summary?: string;
      }
    >();
    for (const v of aiVerdicts ?? []) {
      verdictMap.set(`${v.olderNodeId}->${v.newerNodeId}`, v);
    }

    // For each newer node, find its strongest chronological predecessor
    const nextMap = new Map<string, string[]>();
    const hasParent = new Set<string>();
    const edgeSummaries = new Map<string, string>();
    const stepRoles = new Map<string, EvolutionStep['role']>();

    for (let j = 1; j < ordered.length; j++) {
      const newer = ordered[j];
      let bestParent: ExtractedIdeaNode | null = null;
      let bestSim = 0.22;

      for (let i = 0; i < j; i++) {
        const older = ordered[i];
        const verdict = verdictMap.get(`${older.id}->${newer.id}`);
        if (verdict && !verdict.isEvolution) continue;

        const sim = this.embeddingService.getPairSimilarity(
          similarityMatrix,
          older.id,
          newer.id
        );
        if (sim > bestSim) {
          bestSim = sim;
          bestParent = older;
        }
      }

      if (bestParent) {
        const siblings = nextMap.get(bestParent.id) ?? [];
        siblings.push(newer.id);
        nextMap.set(bestParent.id, siblings);
        hasParent.add(newer.id);

        const verdict = verdictMap.get(`${bestParent.id}->${newer.id}`);
        stepRoles.set(
          newer.id,
          verdict?.role ??
            (newer.title.length > bestParent.title.length
              ? 'specialization'
              : 'extension')
        );
        if (verdict?.summary) {
          edgeSummaries.set(`${bestParent.id}->${newer.id}`, verdict.summary);
        }
      }
    }

    // Build chains starting from roots (nodes with children and no parent)
    const chains: EvolutionChain[] = [];
    for (const root of ordered) {
      if (hasParent.has(root.id)) continue;
      const children = nextMap.get(root.id);
      if (!children || children.length === 0) continue;

      const visited = new Set<string>();
      const sequence: ExtractedIdeaNode[] = [];
      const dfs = (id: string) => {
        if (visited.has(id)) return;
        visited.add(id);
        const node = nodeById.get(id);
        if (!node) return;
        sequence.push(node);
        const nextIds = nextMap.get(id) ?? [];
        for (const nid of nextIds) {
          dfs(nid);
        }
      };
      dfs(root.id);

      sequence.sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );

      if (sequence.length < 2) continue;

      const steps: EvolutionStep[] = sequence.map((n, idx) => ({
        nodeId: n.id,
        title: n.title,
        timestamp: n.createdAt,
        role: idx === 0 ? 'seed' : (stepRoles.get(n.id) ?? 'extension'),
      }));

      const customSummary = edgeSummaries.get(
        `${sequence[0].id}->${sequence[1].id}`
      );
      const summary =
        customSummary ||
        `Concept evolved across ${sequence.length} stages from "${sequence[0].title.slice(0, 36)}" toward "${sequence[sequence.length - 1].title.slice(0, 36)}".`;

      chains.push({
        id: `evo-${root.id}`,
        title: `${root.title.slice(0, 32)} Evolution`,
        summary,
        steps,
      });
    }

    return chains;
  }
}
