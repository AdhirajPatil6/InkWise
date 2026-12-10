import { Service } from '@toeverything/infra';

import type {
  ClusterRelationshipSummary,
  ClusterSubtopic,
  ExtractedIdeaNode,
  IdeaBounds,
  IdeaCluster,
} from '../types';
import type { IdeaEmbeddingService} from './embedding';
import { tokenizeSemanticTerms } from './embedding';

export interface ClusteringOptions {
  previousClusters?: IdeaCluster[];
  manualClusterOverrides?: Record<string, string>;
  incremental?: boolean;
  similarityThreshold?: number;
  mergeThreshold?: number;
  splitThreshold?: number;
  secondaryThreshold?: number;
}

export interface ClusteringResult {
  clusters: IdeaCluster[];
  unclusteredNodeIds: string[];
}

function titleCase(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function deriveFallbackClusterName(nodes: ExtractedIdeaNode[]): string {
  const freq = new Map<string, number>();
  for (const node of nodes) {
    const terms = new Set(
      tokenizeSemanticTerms(`${node.title} ${node.tags.join(' ')}`)
    );
    for (const term of terms) {
      if (term.includes('_') && term.length > 22) continue;
      freq.set(term, (freq.get(term) ?? 0) + 1);
    }
  }
  const ranked = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([t]) => t.replace(/_/g, ' '))
    .filter(t => t.length >= 3);

  if (ranked.length >= 2) {
    return `${titleCase(ranked[0])} & ${titleCase(ranked[1])}`;
  }
  if (ranked.length === 1) {
    return `${titleCase(ranked[0])} Themes`;
  }
  return nodes[0]?.title.slice(0, 28) || 'Emerging Cluster';
}

function deriveFallbackDescription(
  name: string,
  nodes: ExtractedIdeaNode[]
): string {
  const titles = nodes
    .slice(0, 3)
    .map(n => `"${n.title.slice(0, 40)}"`)
    .join(', ');
  return `Dynamic grouping of ${nodes.length} related ideas around ${name}, including ${titles}.`;
}

function deriveFallbackDirections(nodes: ExtractedIdeaNode[]): string[] {
  const tags = Array.from(new Set(nodes.flatMap(n => n.tags))).slice(0, 3);
  if (tags.length >= 2) {
    return [
      `Bridge #${tags[0]} concepts with #${tags[1]} workflows.`,
      `Identify edge cases across the ${nodes.length} connected ideas.`,
    ];
  }
  return [
    `Synthesize "${nodes[0]?.title.slice(0, 32) ?? 'core idea'}" with adjacent clusters.`,
    'Explore practical next steps or counter-examples for this theme.',
  ];
}

export function computeClusterGeometry(
  members: ExtractedIdeaNode[],
  fallbackCenter?: { x: number; y: number }
): { centroid: { x: number; y: number }; bounds: IdeaBounds } {
  if (members.length === 0) {
    const c = fallbackCenter ?? { x: 0, y: 0 };
    return {
      centroid: c,
      bounds: { x: c.x - 160, y: c.y - 100, w: 320, h: 200 },
    };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let sumX = 0;
  let sumY = 0;

  for (const m of members) {
    const cx = m.xywh.x + m.xywh.w / 2;
    const cy = m.xywh.y + m.xywh.h / 2;
    sumX += cx;
    sumY += cy;
    minX = Math.min(minX, m.xywh.x);
    minY = Math.min(minY, m.xywh.y);
    maxX = Math.max(maxX, m.xywh.x + m.xywh.w);
    maxY = Math.max(maxY, m.xywh.y + m.xywh.h);
  }

  const padX = 44;
  const padTop = 76;
  const padBottom = 44;
  const rawW = maxX - minX + padX * 2;
  const w = Math.max(260, rawW);
  return {
    centroid: {
      x: sumX / members.length,
      y: sumY / members.length,
    },
    bounds: {
      x: minX - padX - (w - rawW) / 2,
      y: minY - padTop,
      w,
      h: Math.max(160, maxY - minY + padTop + padBottom),
    },
  };
}

export class IdeaClusteringService extends Service {
  constructor(private readonly embeddingService: IdeaEmbeddingService) {
    super();
  }

  clusterIdeas(
    nodes: ExtractedIdeaNode[],
    embeddings: Map<string, number[]>,
    similarityMatrix: Map<string, number>,
    opts: ClusteringOptions = {}
  ): ClusteringResult {
    const activeNodes = nodes.filter(n => !n.isExcluded);
    const nodeById = new Map(activeNodes.map(n => [n.id, n]));
    const simThreshold = opts.similarityThreshold ?? 0.28;
    const mergeThreshold = opts.mergeThreshold ?? 0.48;
    const splitThreshold = opts.splitThreshold ?? 0.16;
    const secondaryThreshold = opts.secondaryThreshold ?? 0.34;
    const manualOverrides = opts.manualClusterOverrides ?? {};

    if (activeNodes.length < 2) {
      return {
        clusters: [],
        unclusteredNodeIds: activeNodes.map(n => n.id),
      };
    }

    const sampleList = (ids: string[], cap = 14): string[] => {
      if (ids.length <= cap) return ids;
      const step = Math.ceil(ids.length / cap);
      const out: string[] = [];
      for (let i = 0; i < ids.length; i += step) {
        out.push(ids[i]);
      }
      return out;
    };

    const avgCentroidSim = (idsA: string[], idsB: string[]): number => {
      const sA = sampleList(idsA);
      const sB = sampleList(idsB);
      if (!sA.length || !sB.length) return 0;
      let total = 0;
      let maxSim = 0;
      let count = 0;
      for (const a of sA) {
        for (const b of sB) {
          if (a === b) continue;
          const sim = this.embeddingService.getPairSimilarity(
            similarityMatrix,
            a,
            b
          );
          total += sim;
          if (sim > maxSim) maxSim = sim;
          count++;
        }
      }
      if (count === 0) return 0;
      const avg = total / count;
      return avg * 0.65 + maxSim * 0.35;
    };

    const internalCohesion = (ids: string[]): number => {
      const sampled = sampleList(ids, 18);
      if (sampled.length < 2) return 1;
      let total = 0;
      let count = 0;
      for (let i = 0; i < sampled.length; i++) {
        for (let j = i + 1; j < sampled.length; j++) {
          total += this.embeddingService.getPairSimilarity(
            similarityMatrix,
            sampled[i],
            sampled[j]
          );
          count++;
        }
      }
      return count > 0 ? total / count : 0;
    };

    // Start from previous clusters in incremental mode, or build from scratch
    let rawGroups: Array<{
      id: string;
      nodeIds: string[];
      prev?: IdeaCluster;
    }> = [];

    const assigned = new Set<string>();

    if (opts.incremental && opts.previousClusters?.length) {
      for (const prev of opts.previousClusters) {
        const surviving = prev.nodeIds.filter(
          id =>
            nodeById.has(id) &&
            (!manualOverrides[id] || manualOverrides[id] === prev.id)
        );
        if (surviving.length > 0) {
          rawGroups.push({ id: prev.id, nodeIds: surviving, prev });
          surviving.forEach(id => assigned.add(id));
        }
      }
    }

    // Apply manual cluster assignments first
    for (const [nodeId, targetClusterId] of Object.entries(manualOverrides)) {
      if (!nodeById.has(nodeId)) continue;
      if (assigned.has(nodeId)) continue;
      let group = rawGroups.find(g => g.id === targetClusterId);
      if (!group) {
        const prev = opts.previousClusters?.find(c => c.id === targetClusterId);
        group = { id: targetClusterId, nodeIds: [], prev };
        rawGroups.push(group);
      }
      group.nodeIds.push(nodeId);
      assigned.add(nodeId);
    }

    // Assign unassigned nodes to best matching existing cluster if above threshold
    const unassigned = activeNodes.filter(n => !assigned.has(n.id));
    if (opts.incremental && rawGroups.length > 0) {
      for (const node of unassigned) {
        let bestGroup: (typeof rawGroups)[number] | null = null;
        let bestScore = simThreshold;
        for (const group of rawGroups) {
          const score = avgCentroidSim([node.id], group.nodeIds);
          if (score > bestScore) {
            bestScore = score;
            bestGroup = group;
          }
        }
        if (bestGroup) {
          bestGroup.nodeIds.push(node.id);
          assigned.add(node.id);
        }
      }
    }

    // Clustering on remaining unassigned nodes
    const poolNodes = activeNodes
      .filter(n => !assigned.has(n.id))
      .sort((a, b) => a.id.localeCompare(b.id));

    if (poolNodes.length > 48) {
      // Fast O(N * K) centroid-guided clustering for 50-500+ document canvases
      const buckets: Array<{ nodeIds: string[]; repIds: string[] }> = [];
      for (const node of poolNodes) {
        let bestIdx = -1;
        let bestScore = simThreshold;
        for (let bi = 0; bi < buckets.length; bi++) {
          const reps = buckets[bi].repIds;
          let sum = 0;
          let maxS = 0;
          for (const rId of reps) {
            const s = this.embeddingService.getPairSimilarity(
              similarityMatrix,
              node.id,
              rId
            );
            sum += s;
            if (s > maxS) maxS = s;
          }
          const score = (sum / reps.length) * 0.6 + maxS * 0.4;
          if (score > bestScore) {
            bestScore = score;
            bestIdx = bi;
          }
        }
        if (bestIdx >= 0) {
          const b = buckets[bestIdx];
          b.nodeIds.push(node.id);
          if (b.repIds.length < 8) b.repIds.push(node.id);
        } else {
          buckets.push({ nodeIds: [node.id], repIds: [node.id] });
        }
      }

      for (const b of buckets) {
        if (b.nodeIds.length >= 2) {
          rawGroups.push({
            id: `cluster-${b.nodeIds.slice().sort()[0]}`,
            nodeIds: b.nodeIds,
          });
        }
      }
    } else {
      // Exact agglomerative mutual-cohesion clustering for compact canvases
      const pool = poolNodes.map(n => [n.id]);
      while (pool.length >= 2) {
        let bestI = -1;
        let bestJ = -1;
        let bestSim = simThreshold;

        for (let i = 0; i < pool.length; i++) {
          for (let j = i + 1; j < pool.length; j++) {
            const sim = avgCentroidSim(pool[i], pool[j]);
            if (sim > bestSim) {
              bestSim = sim;
              bestI = i;
              bestJ = j;
            }
          }
        }

        if (bestI === -1 || bestJ === -1) break;
        const merged = [...pool[bestI], ...pool[bestJ]];
        pool.splice(bestJ, 1);
        pool.splice(bestI, 1);
        pool.push(merged);
      }

      for (const groupIds of pool) {
        if (groupIds.length >= 2) {
          rawGroups.push({
            id: `cluster-${groupIds.slice().sort()[0]}`,
            nodeIds: groupIds,
          });
        }
      }
    }

    // Split semantically diverse clusters (> 3 members whose cohesion dropped)
    const splitGroups: typeof rawGroups = [];
    for (const group of rawGroups) {
      if (
        group.nodeIds.length >= 4 &&
        internalCohesion(group.nodeIds) < splitThreshold
      ) {
        // Find farthest seed pair to split along
        let seedA = group.nodeIds[0];
        let seedB = group.nodeIds[1];
        let minSim = Infinity;
        for (let i = 0; i < group.nodeIds.length; i++) {
          for (let j = i + 1; j < group.nodeIds.length; j++) {
            const sim = this.embeddingService.getPairSimilarity(
              similarityMatrix,
              group.nodeIds[i],
              group.nodeIds[j]
            );
            if (sim < minSim) {
              minSim = sim;
              seedA = group.nodeIds[i];
              seedB = group.nodeIds[j];
            }
          }
        }
        const left: string[] = [];
        const right: string[] = [];
        for (const id of group.nodeIds) {
          if (manualOverrides[id] === group.id) {
            left.push(id);
            continue;
          }
          const simA =
            id === seedA
              ? 1
              : this.embeddingService.getPairSimilarity(
                  similarityMatrix,
                  id,
                  seedA
                );
          const simB =
            id === seedB
              ? 1
              : this.embeddingService.getPairSimilarity(
                  similarityMatrix,
                  id,
                  seedB
                );
          if (simA >= simB) left.push(id);
          else right.push(id);
        }
        if (left.length >= 2 && right.length >= 2) {
          splitGroups.push({
            id: group.id,
            nodeIds: left,
            prev: group.prev,
          });
          splitGroups.push({
            id: `cluster-${right.slice().sort()[0]}`,
            nodeIds: right,
          });
          continue;
        }
      }
      splitGroups.push(group);
    }
    rawGroups = splitGroups;

    // Merge overlapping clusters whose cross-cohesion exceeds mergeThreshold
    let mergedChanged = true;
    while (mergedChanged && rawGroups.length >= 2) {
      mergedChanged = false;
      outer: for (let i = 0; i < rawGroups.length; i++) {
        for (let j = i + 1; j < rawGroups.length; j++) {
          const sim = avgCentroidSim(
            rawGroups[i].nodeIds,
            rawGroups[j].nodeIds
          );
          if (sim >= mergeThreshold) {
            const keepFirst =
              rawGroups[i].prev?.isCustomName ||
              rawGroups[i].nodeIds.length >= rawGroups[j].nodeIds.length;
            const primary = keepFirst ? rawGroups[i] : rawGroups[j];
            const secondary = keepFirst ? rawGroups[j] : rawGroups[i];
            primary.nodeIds = Array.from(
              new Set([...primary.nodeIds, ...secondary.nodeIds])
            );
            rawGroups.splice(keepFirst ? j : i, 1);
            mergedChanged = true;
            break outer;
          }
        }
      }
    }

    // Filter out singletons (unless manually assigned >= 1) so outliers stay unclustered
    const validGroups = rawGroups.filter(
      g =>
        g.nodeIds.length >= 2 ||
        g.nodeIds.some(id => manualOverrides[id] === g.id)
    );

    const clusteredSet = new Set(validGroups.flatMap(g => g.nodeIds));
    const unclusteredNodeIds = activeNodes
      .filter(n => !clusteredSet.has(n.id))
      .map(n => n.id);

    const clusters: IdeaCluster[] = validGroups.map((group, idx) => {
      const members = group.nodeIds
        .map(id => nodeById.get(id))
        .filter((n): n is ExtractedIdeaNode => Boolean(n));

      // Secondary conceptual memberships across clusters (without duplicating nodes)
      const secondaryNodeIds: string[] = [];
      for (const candidate of activeNodes) {
        if (group.nodeIds.includes(candidate.id)) continue;
        const avgSim = avgCentroidSim([candidate.id], group.nodeIds);
        if (avgSim >= secondaryThreshold) {
          secondaryNodeIds.push(candidate.id);
        }
      }

      const prevMatch =
        group.prev ??
        opts.previousClusters?.find(
          pc =>
            pc.id === group.id ||
            pc.nodeIds.filter(id => group.nodeIds.includes(id)).length >=
              Math.ceil(group.nodeIds.length / 2)
        );

      const isCustomName = Boolean(prevMatch?.isCustomName);
      const name =
        isCustomName && prevMatch?.name
          ? prevMatch.name
          : deriveFallbackClusterName(members);
      const description =
        prevMatch?.description && isCustomName
          ? prevMatch.description
          : deriveFallbackDescription(name, members);

      const geometry = computeClusterGeometry(members, prevMatch?.centroid);

      // Compute most connected idea & strongest relationships
      const scoreByMember = new Map<string, number>();
      const rels: ClusterRelationshipSummary[] = [];
      for (let i = 0; i < members.length; i++) {
        const a = members[i];
        let total = a.permanentNeighborIds.length * 0.5;
        for (let j = 0; j < activeNodes.length; j++) {
          const b = activeNodes[j];
          if (a.id === b.id) continue;
          const sim = this.embeddingService.getPairSimilarity(
            similarityMatrix,
            a.id,
            b.id
          );
          if (group.nodeIds.includes(b.id)) {
            total += sim;
            if (a.id < b.id && sim > 0.2) {
              rels.push({
                sourceNodeId: a.id,
                targetNodeId: b.id,
                sourceTitle: a.title,
                targetTitle: b.title,
                strength: Number(sim.toFixed(2)),
                isCrossCluster: false,
              });
            }
          } else if (sim >= secondaryThreshold) {
            rels.push({
              sourceNodeId: a.id,
              targetNodeId: b.id,
              sourceTitle: a.title,
              targetTitle: b.title,
              strength: Number(sim.toFixed(2)),
              isCrossCluster: true,
            });
          }
        }
        scoreByMember.set(a.id, total);
      }

      const mostConnectedNodeId =
        Array.from(scoreByMember.entries()).sort(
          (a, b) => b[1] - a[1]
        )[0]?.[0] ??
        members[0]?.id ??
        null;

      const recentNodeIds = members
        .slice()
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )
        .slice(0, 3)
        .map(m => m.id);

      const strongestRelationships = rels
        .sort((a, b) => b.strength - a.strength)
        .slice(0, 5);

      const subtopics = this.buildClusterSubtopics(
        group.id,
        members,
        mostConnectedNodeId,
        similarityMatrix
      );

      return {
        id: group.id,
        name,
        isCustomName,
        description,
        colorIndex: prevMatch?.colorIndex ?? idx % 6,
        nodeIds: group.nodeIds,
        secondaryNodeIds,
        centroid: geometry.centroid,
        bounds: geometry.bounds,
        isCollapsed: prevMatch?.isCollapsed ?? false,
        collapsedAnchor: prevMatch?.collapsedAnchor,
        subtopics,
        insights: {
          mostConnectedNodeId,
          strongestRelationships,
          recentNodeIds,
          unexploredDirections: prevMatch?.insights?.unexploredDirections
            ?.length
            ? prevMatch.insights.unexploredDirections
            : deriveFallbackDirections(members),
        },
      };
    });

    // Guarantee embeddings arg is acknowledged cleanly even if similarityMatrix already used it
    void embeddings.size;

    return {
      clusters,
      unclusteredNodeIds,
    };
  }

  private buildClusterSubtopics(
    clusterId: string,
    members: ExtractedIdeaNode[],
    hubId: string | null,
    similarityMatrix: Map<string, number>
  ): ClusterSubtopic[] {
    const branchCandidates = members
      .filter(m => m.id !== hubId)
      .sort((a, b) => a.id.localeCompare(b.id));
    if (branchCandidates.length === 0) {
      return [];
    }
    if (branchCandidates.length <= 3) {
      return [
        {
          id: `${clusterId}:sub:core`,
          name: 'Core Ideas',
          nodeIds: branchCandidates.map(m => m.id),
        },
      ];
    }

    // Group non-hub members into up to 3 semantic sub-branches deterministically
    const branchCount = Math.min(
      3,
      Math.max(2, Math.ceil(branchCandidates.length / 4))
    );
    const seeds: ExtractedIdeaNode[] = [branchCandidates[0]];
    while (seeds.length < branchCount) {
      let bestCandidate: ExtractedIdeaNode | null = null;
      let lowestMaxSim = Infinity;
      for (const cand of branchCandidates) {
        if (seeds.some(s => s.id === cand.id)) continue;
        let maxSimToSeeds = 0;
        for (const seed of seeds) {
          const sim = this.embeddingService.getPairSimilarity(
            similarityMatrix,
            cand.id,
            seed.id
          );
          if (sim > maxSimToSeeds) maxSimToSeeds = sim;
        }
        if (maxSimToSeeds < lowestMaxSim) {
          lowestMaxSim = maxSimToSeeds;
          bestCandidate = cand;
        }
      }
      if (!bestCandidate) break;
      seeds.push(bestCandidate);
    }

    const buckets = seeds.map(s => [s]);
    for (const cand of branchCandidates) {
      if (seeds.some(s => s.id === cand.id)) continue;
      let bestIdx = 0;
      let bestSim = -1;
      for (let i = 0; i < seeds.length; i++) {
        const sim = this.embeddingService.getPairSimilarity(
          similarityMatrix,
          cand.id,
          seeds[i].id
        );
        if (sim > bestSim) {
          bestSim = sim;
          bestIdx = i;
        }
      }
      buckets[bestIdx].push(cand);
    }

    return buckets
      .filter(b => b.length > 0)
      .map((bucket, idx) => ({
        id: `${clusterId}:sub:${idx}`,
        name: deriveFallbackClusterName(bucket),
        nodeIds: bucket.map(m => m.id),
      }));
  }
}
