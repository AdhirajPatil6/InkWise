import { Service } from '@toeverything/infra';

import type {
  DiscoveredConnection,
  DiscoverySuggestion,
  ExtractedIdeaNode,
  IdeaCluster,
} from '../types';
import type { IdeaEmbeddingService} from './embedding';
import { tokenizeSemanticTerms } from './embedding';

export function makeConnectionPairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

function sharedConcepts(a: ExtractedIdeaNode, b: ExtractedIdeaNode): string[] {
  const termsA = new Set(
    tokenizeSemanticTerms(`${a.title} ${a.tags.join(' ')} ${a.description}`)
  );
  const termsB = new Set(
    tokenizeSemanticTerms(`${b.title} ${b.tags.join(' ')} ${b.description}`)
  );
  const common: string[] = [];
  for (const t of termsA) {
    if (termsB.has(t) && !t.includes('_') && t.length >= 3) {
      common.push(t);
    }
  }
  return common.slice(0, 4);
}

export class IdeaDiscoveryService extends Service {
  constructor(private readonly embeddingService: IdeaEmbeddingService) {
    super();
  }

  /**
   * Detects promising cross-cluster (and exploratory) hidden connections that
   * are NOT already connected by user-created BlockSuite connectors.
   */
  detectHiddenConnections(
    nodes: ExtractedIdeaNode[],
    clusters: IdeaCluster[],
    similarityMatrix: Map<string, number>,
    rejectedKeys: Set<string>,
    existingSuggestions: DiscoveredConnection[]
  ): DiscoveredConnection[] {
    const nodeCluster = new Map<string, string>();
    for (const c of clusters) {
      for (const nid of c.nodeIds) {
        nodeCluster.set(nid, c.id);
      }
    }

    const existingByPair = new Map(
      existingSuggestions.map(s => [s.pairKey, s])
    );

    const candidates: Array<{
      a: ExtractedIdeaNode;
      b: ExtractedIdeaNode;
      sim: number;
      isCrossCluster: boolean;
      score: number;
      common: string[];
    }> = [];

    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        if (a.isExcluded || b.isExcluded) continue;
        if (
          a.permanentNeighborIds.includes(b.id) ||
          b.permanentNeighborIds.includes(a.id)
        ) {
          continue;
        }

        const pairKey = makeConnectionPairKey(a.id, b.id);
        if (rejectedKeys.has(pairKey)) continue;

        const cA = nodeCluster.get(a.id);
        const cB = nodeCluster.get(b.id);
        const isCrossCluster = Boolean(
          (cA && cB && cA !== cB) || (!cA && cB) || (cA && !cB)
        );

        const sim = this.embeddingService.getPairSimilarity(
          similarityMatrix,
          a.id,
          b.id
        );
        const common = sharedConcepts(a, b);

        // Reward cross-cluster bridges with meaningful semantic overlap (not duplicates, not pure noise)
        if (isCrossCluster && (sim >= 0.14 || common.length >= 1)) {
          const bridgeScore = sim * 0.8 + (common.length > 0 ? 0.18 : 0) + 0.12;
          candidates.push({
            a,
            b,
            sim,
            isCrossCluster: true,
            score: Math.min(0.95, bridgeScore),
            common,
          });
        } else if (!isCrossCluster && sim >= 0.42 && sim <= 0.85) {
          candidates.push({
            a,
            b,
            sim,
            isCrossCluster: false,
            score: sim,
            common,
          });
        }
      }
    }

    candidates.sort((x, y) => y.score - x.score);
    const top = candidates.slice(0, 12);

    return top.map(item => {
      const pairKey = makeConnectionPairKey(item.a.id, item.b.id);
      const prev = existingByPair.get(pairKey);
      if (prev && prev.status === 'accepted') {
        return prev;
      }

      const tier = item.score >= 0.56 ? 'strong' : 'exploratory';
      const bridgeLabel =
        item.common.length > 0
          ? `Both touch on ${item.common.join(', ')}, suggesting a cross-concept bridge.`
          : `Semantic resonance between "${item.a.title.slice(0, 36)}" and "${item.b.title.slice(0, 36)}" across separate regions.`;

      const fallbackExplanation = item.isCrossCluster
        ? `Cross-cluster synthesis: combining "${item.a.title.slice(0, 36)}" with "${item.b.title.slice(0, 36)}" could unlock a unified workflow. ${bridgeLabel}`
        : `Conceptual link: "${item.a.title.slice(0, 36)}" and "${item.b.title.slice(0, 36)}" share complementary structure. ${bridgeLabel}`;

      return {
        id: prev?.id ?? `conn-${pairKey}`,
        pairKey,
        sourceNodeId: item.a.id,
        targetNodeId: item.b.id,
        strength: Number(item.score.toFixed(2)),
        tier: prev?.tier ?? tier,
        relationshipType:
          prev?.relationshipType ??
          (item.isCrossCluster ? 'synergy' : 'extension'),
        explanation: prev?.explanation ?? fallbackExplanation,
        isCrossCluster: item.isCrossCluster,
        status: prev?.status ?? 'pending',
        connectorElementId: prev?.connectorElementId ?? null,
      };
    });
  }

  /**
   * Local heuristic & structural Discovery Mode engine.
   * Analyzes unconnected related documents, emerging unclustered topics,
   * cross-cluster common themes, and recurring concepts without modifying user connectors.
   */
  generateLocalDiscoverySuggestions(
    nodes: ExtractedIdeaNode[],
    clusters: IdeaCluster[],
    connections: DiscoveredConnection[]
  ): DiscoverySuggestion[] {
    const activeNodes = nodes.filter(n => !n.isExcluded);
    const nodeById = new Map(activeNodes.map(n => [n.id, n]));
    const suggestions: DiscoverySuggestion[] = [];

    // 1. Potential relationships: related documents that are NOT connected
    const pendingRelations = connections
      .filter(c => c.status === 'pending')
      .slice(0, 3);

    for (const conn of pendingRelations) {
      const a = nodeById.get(conn.sourceNodeId);
      const b = nodeById.get(conn.targetNodeId);
      if (!a || !b) continue;
      suggestions.push({
        id: `disc-rel-${conn.pairKey}`,
        kind: conn.isCrossCluster ? 'potential_relationship' : 'combination',
        title: `Connect "${a.title.slice(0, 28)}" & "${b.title.slice(0, 28)}"`,
        description: conn.explanation,
        whySuggested: `Unconnected documents with ${Math.round(conn.strength * 100)}% contextual alignment.`,
        relatedNodeIds: [a.id, b.id],
        strength: conn.strength,
        status: 'pending',
      });
    }

    // 2. Emerging topics: cohesive subsets among unclustered / independent nodes
    const clusteredIds = new Set(clusters.flatMap(c => c.nodeIds));
    const wildcards = activeNodes.filter(n => !clusteredIds.has(n.id));
    if (wildcards.length >= 2) {
      const termToWildcards = new Map<string, ExtractedIdeaNode[]>();
      for (const w of wildcards) {
        const terms = new Set(
          tokenizeSemanticTerms(
            `${w.title} ${w.tags.join(' ')} ${w.description}`
          )
        );
        for (const term of terms) {
          if (term.includes('_') || term.length < 4) continue;
          const list = termToWildcards.get(term) ?? [];
          list.push(w);
          termToWildcards.set(term, list);
        }
      }
      const bestEmerging = Array.from(termToWildcards.entries())
        .filter(([, list]) => list.length >= 2)
        .sort((a, b) => b[1].length - a[1].length)[0];

      if (bestEmerging) {
        const [concept, list] = bestEmerging;
        suggestions.push({
          id: `disc-emerging-${concept}`,
          kind: 'emerging_topic',
          title: `Emerging Topic: ${concept.charAt(0).toUpperCase() + concept.slice(1)}`,
          description: `${list.length} independent documents reference "${concept}". Consider grouping them into a dedicated topic cluster.`,
          whySuggested: `Recurring unclustered pattern across ${list
            .slice(0, 3)
            .map(n => `"${n.title.slice(0, 24)}"`)
            .join(', ')}.`,
          relatedNodeIds: list.slice(0, 5).map(n => n.id),
          strength: Math.min(0.92, 0.52 + list.length * 0.08),
          status: 'pending',
        });
      } else if (clusters.length > 0) {
        const w = wildcards[0];
        const c = clusters[0];
        suggestions.push({
          id: `disc-wild-${w.id}`,
          kind: 'unexplored_direction',
          title: `Explore standalone "${w.title.slice(0, 30)}" with "${c.name}"`,
          description: `Investigate how this independent document complements or challenges assumptions in "${c.name}".`,
          whySuggested: `"${w.title.slice(0, 28)}" currently sits outside existing topic clusters.`,
          relatedNodeIds: [w.id, c.nodeIds[0]].filter(Boolean),
          strength: 0.54,
          status: 'pending',
        });
      }
    }

    // 3. Common themes bridging different clusters
    if (clusters.length >= 2) {
      const termClusters = new Map<
        string,
        { clusters: Set<string>; nodes: Set<string> }
      >();
      for (const c of clusters) {
        for (const nid of c.nodeIds) {
          const node = nodeById.get(nid);
          if (!node) continue;
          const terms = new Set(
            tokenizeSemanticTerms(`${node.title} ${node.tags.join(' ')}`)
          );
          for (const term of terms) {
            if (term.includes('_') || term.length < 4) continue;
            const entry = termClusters.get(term) ?? {
              clusters: new Set<string>(),
              nodes: new Set<string>(),
            };
            entry.clusters.add(c.id);
            entry.nodes.add(node.id);
            termClusters.set(term, entry);
          }
        }
      }

      const commonTheme = Array.from(termClusters.entries())
        .filter(([, v]) => v.clusters.size >= 2 && v.nodes.size >= 3)
        .sort(
          (a, b) =>
            b[1].clusters.size - a[1].clusters.size ||
            b[1].nodes.size - a[1].nodes.size
        )[0];

      if (commonTheme) {
        const [themeWord, info] = commonTheme;
        suggestions.push({
          id: `disc-theme-${themeWord}`,
          kind: 'common_theme',
          title: `Cross-Cluster Theme: "${themeWord}"`,
          description: `The concept "${themeWord}" spans ${info.clusters.size} distinct topic clusters across ${info.nodes.size} documents.`,
          whySuggested: `Connecting these shared-theme nodes can surface reusable architecture across separate topics.`,
          relatedNodeIds: Array.from(info.nodes).slice(0, 5),
          strength: Math.min(0.9, 0.58 + info.clusters.size * 0.08),
          status: 'pending',
        });
      }

      // Structural bridge between top 2 clusters if weakly permanently linked
      const sortedClusters = clusters
        .slice()
        .sort((a, b) => b.nodeIds.length - a.nodeIds.length);
      const c1 = sortedClusters[0];
      const c2 = sortedClusters[1];
      suggestions.push({
        id: `disc-bridge-${c1.id}-${c2.id}`,
        kind: 'missing_component',
        title: `Bridge "${c1.name}" and "${c2.name}"`,
        description: `Create a connective note or shared link between "${c1.name}" (${c1.nodeIds.length} docs) and "${c2.name}" (${c2.nodeIds.length} docs).`,
        whySuggested: `Top clusters represent major knowledge hubs with potential architectural overlap.`,
        relatedNodeIds: [
          c1.insights.mostConnectedNodeId ?? c1.nodeIds[0],
          c2.insights.mostConnectedNodeId ?? c2.nodeIds[0],
        ].filter((id): id is string => Boolean(id)),
        strength: 0.64,
        status: 'pending',
      });
    }

    // 4. Frequently recurring concepts across all documents
    const conceptDocs = new Map<string, Set<string>>();
    for (const node of activeNodes) {
      const terms = new Set([
        ...node.tags.map(t => `#${t}`),
        ...tokenizeSemanticTerms(`${node.title} ${node.description}`).filter(
          t => !t.includes('_') && t.length >= 4
        ),
      ]);
      for (const term of terms) {
        const set = conceptDocs.get(term) ?? new Set<string>();
        set.add(node.id);
        conceptDocs.set(term, set);
      }
    }

    const topRecurring = Array.from(conceptDocs.entries())
      .filter(
        ([, ids]) => ids.size >= Math.min(3, Math.max(2, activeNodes.length))
      )
      .sort((a, b) => b[1].size - a[1].size)
      .slice(0, 2);

    for (const [concept, ids] of topRecurring) {
      suggestions.push({
        id: `disc-concept-${concept.replace('#', 'tag-')}`,
        kind: 'recurring_concept',
        title: `Recurring Concept: ${concept}`,
        description: `"${concept}" appears across ${ids.size} documents, making it a strong candidate for a hub reference card or dedicated topic index.`,
        whySuggested: `Mentioned in ${ids.size} of ${activeNodes.length} documents in this Knowledge Garden.`,
        relatedNodeIds: Array.from(ids).slice(0, 6),
        strength: Math.min(0.95, 0.5 + ids.size * 0.07),
        status: 'pending',
      });
    }

    // 5. Next-step extension for highest-degree hub
    const hub = activeNodes
      .slice()
      .sort(
        (a, b) => b.permanentNeighborIds.length - a.permanentNeighborIds.length
      )[0];
    if (hub) {
      suggestions.push({
        id: `disc-ext-${hub.id}`,
        kind: 'extension',
        title: `Deepen hub: "${hub.title.slice(0, 34)}"`,
        description: `Add synthesis notes, open questions, or next actions branching from central hub "${hub.title}".`,
        whySuggested: `Core node with ${hub.permanentNeighborIds.length} permanent connection(s).`,
        relatedNodeIds: [hub.id],
        strength: 0.58,
        status: 'pending',
      });
    }

    return suggestions.slice(0, 12);
  }
}
