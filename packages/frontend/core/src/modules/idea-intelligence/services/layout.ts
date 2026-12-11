import { Service } from '@toeverything/infra';

import type {
  AutoOrganizeStrategy,
  ExtractedIdeaNode,
  IdeaBounds,
  IdeaCluster,
  OrganizationSnapshot,
} from '../types';
import {
  type BoxEntry,
  type ClusterBoxEntry,
  CollisionSolver,
  computeGroupBounds,
  type IdeaCollisionService,
} from './collision';
import type { IdeaEmbeddingService } from './embedding';

export interface LayoutTarget {
  nodeId: string;
  bounds: IdeaBounds;
}

const GOLDEN_ANGLE = 2.399963229728653;

export class IdeaLayoutService extends Service {
  private readonly undoStacks = new Map<string, OrganizationSnapshot[]>();
  private readonly activeAnimations = new Map<string, number>();
  private readonly collisionService: IdeaCollisionService | CollisionSolver;

  constructor(
    private readonly embeddingService: IdeaEmbeddingService,
    collisionService?: IdeaCollisionService
  ) {
    super();
    this.collisionService =
      collisionService &&
      typeof collisionService.resolveNodeCollisions === 'function'
        ? collisionService
        : new CollisionSolver();
  }

  pushUndoSnapshot(docId: string, snapshot: OrganizationSnapshot): void {
    const stack = this.undoStacks.get(docId) ?? [];
    stack.push(snapshot);
    if (stack.length > 20) {
      stack.shift();
    }
    this.undoStacks.set(docId, stack);
  }

  popUndoSnapshot(docId: string): OrganizationSnapshot | null {
    const stack = this.undoStacks.get(docId);
    if (!stack || stack.length === 0) return null;
    return stack.pop() ?? null;
  }

  hasUndoSnapshot(docId: string): boolean {
    return (this.undoStacks.get(docId)?.length ?? 0) > 0;
  }

  clearUndoStack(docId: string): void {
    this.undoStacks.delete(docId);
  }

  /**
   * Deterministic multi-strategy layout engine replacing the legacy single-spiral layout.
   * Guarantees:
   * - Repeatable identical coordinates for unchanged inputs & strategy.
   * - Strict zero-overlap across all cards, topic headers, and obstacle bounds.
   * - Dedicated accessible placement for independent / unclustered documents.
   */
  computeOrganicLayout(
    nodes: ExtractedIdeaNode[],
    clusters: IdeaCluster[],
    similarityMatrix: Map<string, number>,
    opts: {
      incremental?: boolean;
      movedOrAddedIds?: Set<string>;
      viewportCenter?: { x: number; y: number };
      strategy?: AutoOrganizeStrategy;
      obstacles?: IdeaBounds[];
    } = {}
  ): Record<string, IdeaBounds> {
    if (nodes.length === 0) return {};

    const strategy: AutoOrganizeStrategy = opts.strategy ?? 'balanced';
    const incremental = Boolean(opts.incremental);
    const movedOrAdded = opts.movedOrAddedIds ?? new Set<string>();
    const obstacles = opts.obstacles ?? [];

    const sortedNodes = nodes.slice().sort((a, b) => a.id.localeCompare(b.id));
    const nodeById = new Map(sortedNodes.map(n => [n.id, n]));
    const sortedClusters = clusters
      .slice()
      .sort((a, b) => a.id.localeCompare(b.id));

    const nodeToCluster = new Map<string, IdeaCluster>();
    for (const cluster of sortedClusters) {
      for (const nid of cluster.nodeIds) {
        if (!nodeToCluster.has(nid)) {
          nodeToCluster.set(nid, cluster);
        }
      }
    }

    const pinnedNodeIds = new Set<string>();
    for (const node of sortedNodes) {
      const cluster = nodeToCluster.get(node.id) ?? null;
      const isIncrementalPinned =
        incremental &&
        movedOrAdded.size > 0 &&
        !movedOrAdded.has(node.id) &&
        (!cluster || !cluster.nodeIds.some(id => movedOrAdded.has(id)));
      if (node.isLocked || node.isExcluded || isIncrementalPinned) {
        pinnedNodeIds.add(node.id);
      }
    }

    const center = opts.viewportCenter ?? this.computeCentroid(sortedNodes);
    const nodeBounds = new Map<string, IdeaBounds>();
    for (const node of sortedNodes) {
      nodeBounds.set(node.id, { ...node.xywh });
    }

    if (strategy === 'timeline') {
      return this.computeTimelineLayout(
        sortedNodes,
        sortedClusters,
        nodeBounds,
        pinnedNodeIds,
        center,
        obstacles
      );
    }

    // Step 1: Micro-layout each cluster cleanly around its hub at local origin (0,0),
    // then resolve intra-cluster node collisions.
    const localClusterBoxes = new Map<string, IdeaBounds>();
    const localMemberOffsets = new Map<string, { dx: number; dy: number }>();

    for (const cluster of sortedClusters) {
      const members = cluster.nodeIds
        .map(id => nodeById.get(id))
        .filter((n): n is ExtractedIdeaNode => Boolean(n));
      if (members.length === 0) continue;

      const hubId = cluster.insights.mostConnectedNodeId ?? members[0].id;
      const orderedMembers = members.slice().sort((a, b) => {
        if (a.id === hubId) return -1;
        if (b.id === hubId) return 1;
        const degDiff =
          b.permanentNeighborIds.length - a.permanentNeighborIds.length;
        if (degDiff !== 0) return degDiff;
        return a.id.localeCompare(b.id);
      });

      const localEntries: BoxEntry[] = [];
      if (cluster.isCollapsed) {
        // Collapsed cluster packs compactly into a clean readable mini-grid near anchor
        const cols = Math.min(
          3,
          Math.max(1, Math.ceil(Math.sqrt(orderedMembers.length)))
        );
        const cellW = Math.max(...orderedMembers.map(m => m.xywh.w)) + 44;
        const cellH = Math.max(...orderedMembers.map(m => m.xywh.h)) + 44;
        orderedMembers.forEach((m, idx) => {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          localEntries.push({
            id: m.id,
            clusterId: cluster.id,
            bounds: {
              x: (col - (cols - 1) / 2) * cellW - m.xywh.w / 2,
              y: row * cellH - m.xywh.h / 2,
              w: m.xywh.w,
              h: m.xywh.h,
            },
          });
        });
      } else {
        // Expanded cluster: hub centered, members arranged on dynamically sized rings/grid
        const avgW =
          orderedMembers.reduce((s, m) => s + m.xywh.w, 0) /
          orderedMembers.length;
        const avgH =
          orderedMembers.reduce((s, m) => s + m.xywh.h, 0) /
          orderedMembers.length;
        const radialStep = Math.max(avgW + 96, avgH + 110, 340);

        orderedMembers.forEach((m, idx) => {
          if (idx === 0) {
            localEntries.push({
              id: m.id,
              clusterId: cluster.id,
              bounds: {
                x: -m.xywh.w / 2,
                y: -m.xywh.h / 2,
                w: m.xywh.w,
                h: m.xywh.h,
              },
            });
            return;
          }

          // Ring index around hub so large clusters grow proportionally
          let ring = 1;
          let countBefore = 1;
          while (true) {
            const capacity = ring * 6;
            if (idx < countBefore + capacity) {
              const slotInRing = idx - countBefore;
              const angle =
                (slotInRing / capacity) * Math.PI * 2 -
                Math.PI / 2 +
                ring * 0.25;
              const rx = ring * radialStep * 1.15;
              const ry = ring * (radialStep * 0.85);
              localEntries.push({
                id: m.id,
                clusterId: cluster.id,
                bounds: {
                  x: Math.cos(angle) * rx - m.xywh.w / 2,
                  y: Math.sin(angle) * ry - m.xywh.h / 2,
                  w: m.xywh.w,
                  h: m.xywh.h,
                },
              });
              break;
            }
            countBefore += capacity;
            ring++;
          }
        });
      }

      // Ensure zero overlaps within the cluster with generous breathing room
      this.collisionService.resolveNodeCollisions(localEntries, [], {
        pad: 56,
        maxPasses: 48,
      });

      const clusterRects = localEntries.map(e => e.bounds);
      const groupBox = computeGroupBounds(clusterRects, {
        padX: 44,
        padTop: 76,
        padBottom: 44,
        minWidth: 260,
      });
      const boxCenterX = groupBox.x + groupBox.w / 2;
      const boxCenterY = groupBox.y + groupBox.h / 2;

      localClusterBoxes.set(cluster.id, {
        x: -groupBox.w / 2,
        y: -groupBox.h / 2,
        w: groupBox.w,
        h: groupBox.h,
      });

      for (const entry of localEntries) {
        localMemberOffsets.set(entry.id, {
          dx: entry.bounds.x - boxCenterX,
          dy: entry.bounds.y - boxCenterY,
        });
      }
    }

    // Step 2: Determine macro cluster target centers according to chosen strategy
    const clusterTargets = this.computeMacroClusterTargets(
      sortedClusters,
      localClusterBoxes,
      nodeById,
      similarityMatrix,
      center,
      strategy,
      incremental
    );

    // Assign world bounds for clustered nodes
    const clusterBoxEntries: ClusterBoxEntry[] = [];
    for (const cluster of sortedClusters) {
      const target =
        cluster.isCollapsed && cluster.collapsedAnchor
          ? cluster.collapsedAnchor
          : (clusterTargets.get(cluster.id) ?? center);
      const movableCount = cluster.nodeIds.filter(
        id => !pinnedNodeIds.has(id)
      ).length;
      const memberIds: string[] = [];

      for (const nid of cluster.nodeIds) {
        const node = nodeById.get(nid);
        if (!node) continue;
        memberIds.push(nid);
        if (pinnedNodeIds.has(nid)) {
          nodeBounds.set(nid, { ...node.xywh });
          continue;
        }
        const off = localMemberOffsets.get(nid) ?? {
          dx: -node.xywh.w / 2,
          dy: -node.xywh.h / 2,
        };
        nodeBounds.set(nid, {
          x: Math.round(target.x + off.dx),
          y: Math.round(target.y + off.dy),
          w: node.xywh.w,
          h: node.xywh.h,
        });
      }

      if (memberIds.length > 0) {
        const memberBounds = memberIds
          .map(id => nodeBounds.get(id))
          .filter((b): b is IdeaBounds => Boolean(b));
        clusterBoxEntries.push({
          clusterId: cluster.id,
          nodeIds: memberIds,
          bounds: computeGroupBounds(memberBounds, {
            padX: 44,
            padTop: 76,
            padBottom: 44,
            minWidth: 260,
          }),
          pinned: movableCount === 0,
        });
      }
    }

    // Step 3: Resolve inter-cluster bounding box collisions (keeps headings & hulls cleanly separated)
    this.collisionService.resolveClusterCollisions(
      clusterBoxEntries,
      nodeBounds,
      pinnedNodeIds,
      obstacles,
      { clusterGap: strategy === 'topic' ? 220 : 190, maxPasses: 140 }
    );

    // Step 4: Place independent / unclustered nodes in dedicated accessible zone below / outer halo
    const clusterUnion = this.computeClusterUnionBounds(
      clusterBoxEntries.map(c => c.bounds),
      center
    );
    const independentNodes = sortedNodes.filter(n => !nodeToCluster.has(n.id));
    this.placeIndependentNodes(
      independentNodes,
      nodeBounds,
      pinnedNodeIds,
      clusterUnion,
      center,
      strategy,
      incremental,
      movedOrAdded
    );

    // Step 5: Final deterministic spatial-hash AABB verification pass across ALL nodes
    const allBoxEntries: BoxEntry[] = sortedNodes.map(node => ({
      id: node.id,
      clusterId: nodeToCluster.get(node.id)?.id ?? null,
      pinned: pinnedNodeIds.has(node.id),
      bounds: nodeBounds.get(node.id) ?? { ...node.xywh },
    }));

    this.collisionService.resolveNodeCollisions(allBoxEntries, obstacles, {
      pad: 52,
      maxPasses: 120,
    });

    const output: Record<string, IdeaBounds> = {};
    for (const entry of allBoxEntries) {
      const orig = nodeById.get(entry.id);
      if (!orig) continue;
      if (pinnedNodeIds.has(entry.id)) {
        output[entry.id] = { ...orig.xywh };
      } else {
        output[entry.id] = {
          x: Math.round(entry.bounds.x),
          y: Math.round(entry.bounds.y),
          w: orig.xywh.w,
          h: orig.xywh.h,
        };
      }
    }

    return output;
  }

  private computeMacroClusterTargets(
    clusters: IdeaCluster[],
    localClusterBoxes: Map<string, IdeaBounds>,
    nodeById: Map<string, ExtractedIdeaNode>,
    similarityMatrix: Map<string, number>,
    center: { x: number; y: number },
    strategy: AutoOrganizeStrategy,
    incremental: boolean
  ): Map<string, { x: number; y: number }> {
    const targets = new Map<string, { x: number; y: number }>();
    if (clusters.length === 0) return targets;

    if (incremental) {
      for (const cluster of clusters) {
        if (cluster.centroid) {
          targets.set(cluster.id, { ...cluster.centroid });
        }
      }
    }

    const avgBoxW =
      Array.from(localClusterBoxes.values()).reduce((s, b) => s + b.w, 0) /
        Math.max(1, localClusterBoxes.size) || 560;
    const avgBoxH =
      Array.from(localClusterBoxes.values()).reduce((s, b) => s + b.h, 0) /
        Math.max(1, localClusterBoxes.size) || 420;

    if (strategy === 'topic') {
      // Structured topic islands ordered deterministically by similarity chain
      const ordered = this.orderClustersByAffinity(clusters, similarityMatrix);
      const cols = Math.max(1, Math.ceil(Math.sqrt(ordered.length * 1.2)));
      const cellW = avgBoxW + 220;
      const cellH = avgBoxH + 220;
      const startX = center.x - ((cols - 1) * cellW) / 2;
      const rows = Math.ceil(ordered.length / cols);
      const startY = center.y - ((rows - 1) * cellH) / 2;

      ordered.forEach((c, idx) => {
        if (targets.has(c.id)) return;
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        targets.set(c.id, {
          x: startX + col * cellW,
          y: startY + row * cellH,
        });
      });
      return targets;
    }

    if (strategy === 'connections') {
      // Rank clusters by permanent connector count + semantic bridges -> center-outward concentric rings
      const scoreByCluster = new Map<string, number>();
      for (const c of clusters) {
        let deg = 0;
        for (const nid of c.nodeIds) {
          deg += nodeById.get(nid)?.permanentNeighborIds.length ?? 0;
        }
        deg +=
          c.insights.strongestRelationships.filter(r => r.isCrossCluster)
            .length * 2;
        scoreByCluster.set(c.id, deg * 100 + c.nodeIds.length);
      }
      const ranked = clusters.slice().sort((a, b) => {
        const diff =
          (scoreByCluster.get(b.id) ?? 0) - (scoreByCluster.get(a.id) ?? 0);
        return diff !== 0 ? diff : a.id.localeCompare(b.id);
      });

      const ringStride = Math.max(avgBoxW, avgBoxH) * 1.12 + 240;
      let cursor = 0;
      let ring = 0;
      while (cursor < ranked.length) {
        if (ring === 0) {
          const c = ranked[cursor++];
          if (!targets.has(c.id)) targets.set(c.id, { ...center });
          ring++;
          continue;
        }
        const capacity = ring * 6;
        const count = Math.min(capacity, ranked.length - cursor);
        const radius = ring * ringStride;
        for (let k = 0; k < count; k++) {
          const c = ranked[cursor++];
          if (targets.has(c.id)) continue;
          const angle = (k / count) * Math.PI * 2 - Math.PI / 2;
          targets.set(c.id, {
            x: center.x + Math.cos(angle) * radius * 1.15,
            y: center.y + Math.sin(angle) * radius * 0.95,
          });
        }
        ring++;
      }
      return targets;
    }

    // Default ('balanced'): proportional golden-angle spiral + deterministic semantic affinity nudging
    const ordered = this.orderClustersByAffinity(clusters, similarityMatrix);
    const baseRadius = Math.max(avgBoxW, avgBoxH) * 0.92 + 220;
    const positions = ordered.map((c, idx) => {
      const fixedTarget = targets.get(c.id);
      if (fixedTarget) {
        return { cluster: c, ...fixedTarget, fixed: true };
      }
      const angle = idx * GOLDEN_ANGLE;
      const r = idx === 0 ? 0 : baseRadius * Math.sqrt(idx);
      return {
        cluster: c,
        x: center.x + Math.cos(angle) * r * 1.15,
        y: center.y + Math.sin(angle) * r * 0.92,
        fixed: false,
      };
    });

    // Pull strongly related clusters gently closer over 18 deterministic relaxation steps
    for (let step = 0; step < 18; step++) {
      for (let i = 0; i < positions.length; i++) {
        for (let j = i + 1; j < positions.length; j++) {
          const pA = positions[i];
          const pB = positions[j];
          const aff = this.computeClusterAffinity(
            pA.cluster,
            pB.cluster,
            similarityMatrix
          );
          const dx = pB.x - pA.x;
          const dy = pB.y - pA.y;
          const dist = Math.hypot(dx, dy) || 1;
          const minIdeal =
            ((localClusterBoxes.get(pA.cluster.id)?.w ?? avgBoxW) +
              (localClusterBoxes.get(pB.cluster.id)?.w ?? avgBoxW)) /
              2 +
            200;
          if (dist < minIdeal) {
            const push = (minIdeal - dist) * 0.16;
            if (!pA.fixed) {
              pA.x -= (dx / dist) * push;
              pA.y -= (dy / dist) * push;
            }
            if (!pB.fixed) {
              pB.x += (dx / dist) * push;
              pB.y += (dy / dist) * push;
            }
          } else if (aff > 0.25 && dist > minIdeal * 1.45) {
            const pull = Math.min(28, (dist - minIdeal * 1.45) * aff * 0.08);
            if (!pA.fixed) {
              pA.x += (dx / dist) * pull;
              pA.y += (dy / dist) * pull;
            }
            if (!pB.fixed) {
              pB.x -= (dx / dist) * pull;
              pB.y -= (dy / dist) * pull;
            }
          }
        }
      }
    }

    for (const p of positions) {
      targets.set(p.cluster.id, { x: p.x, y: p.y });
    }
    return targets;
  }

  private computeTimelineLayout(
    sortedNodes: ExtractedIdeaNode[],
    clusters: IdeaCluster[],
    nodeBounds: Map<string, IdeaBounds>,
    pinnedNodeIds: Set<string>,
    center: { x: number; y: number },
    obstacles: IdeaBounds[]
  ): Record<string, IdeaBounds> {
    // Group chronologically by createdAt/updatedAt into balanced columns left -> right
    const timeSorted = sortedNodes.slice().sort((a, b) => {
      const ta = Date.parse(a.createdAt || a.updatedAt) || 0;
      const tb = Date.parse(b.createdAt || b.updatedAt) || 0;
      if (ta !== tb) return ta - tb;
      return a.id.localeCompare(b.id);
    });

    const nodeToClusterIdx = new Map<string, number>();
    clusters.forEach((c, idx) => {
      for (const nid of c.nodeIds) {
        nodeToClusterIdx.set(nid, idx);
      }
    });

    const maxW = Math.max(260, ...timeSorted.map(n => n.xywh.w));
    const maxH = Math.max(140, ...timeSorted.map(n => n.xywh.h));
    const colCount = Math.max(
      1,
      Math.min(12, Math.ceil(Math.sqrt(timeSorted.length * 1.35)))
    );
    const itemsPerCol = Math.max(1, Math.ceil(timeSorted.length / colCount));
    const colStride = maxW + 110;
    const rowStride = maxH + 86;
    const startX = center.x - ((colCount - 1) * colStride) / 2;

    const entries: BoxEntry[] = [];
    timeSorted.forEach((node, idx) => {
      if (pinnedNodeIds.has(node.id)) {
        entries.push({
          id: node.id,
          pinned: true,
          bounds: { ...node.xywh },
        });
        return;
      }

      const col = Math.floor(idx / itemsPerCol);
      const slotInCol = idx % itemsPerCol;
      const laneIdx = nodeToClusterIdx.get(node.id);
      const laneOffsetY =
        laneIdx !== undefined ? (laneIdx % 3) * 18 : itemsPerCol * 8;
      const colHeight = Math.min(
        itemsPerCol,
        timeSorted.length - col * itemsPerCol
      );
      const startY = center.y - ((colHeight - 1) * rowStride) / 2;

      const bounds: IdeaBounds = {
        x: Math.round(startX + col * colStride - node.xywh.w / 2),
        y: Math.round(
          startY + slotInCol * rowStride + laneOffsetY - node.xywh.h / 2
        ),
        w: node.xywh.w,
        h: node.xywh.h,
      };
      nodeBounds.set(node.id, bounds);
      entries.push({ id: node.id, pinned: false, bounds });
    });

    this.collisionService.resolveNodeCollisions(entries, obstacles, {
      pad: 52,
      maxPasses: 120,
    });

    const out: Record<string, IdeaBounds> = {};
    for (const e of entries) {
      out[e.id] = pinnedNodeIds.has(e.id)
        ? { ...(sortedNodes.find(n => n.id === e.id)?.xywh ?? e.bounds) }
        : { ...e.bounds };
    }
    return out;
  }

  private placeIndependentNodes(
    independentNodes: ExtractedIdeaNode[],
    nodeBounds: Map<string, IdeaBounds>,
    pinnedNodeIds: Set<string>,
    clusterUnion: IdeaBounds,
    center: { x: number; y: number },
    strategy: AutoOrganizeStrategy,
    incremental: boolean,
    movedOrAdded: Set<string>
  ): void {
    const movable = independentNodes
      .filter(n => !pinnedNodeIds.has(n.id))
      .sort((a, b) => a.id.localeCompare(b.id));
    if (movable.length === 0) return;

    const maxW = Math.max(240, ...movable.map(n => n.xywh.w));
    const maxH = Math.max(130, ...movable.map(n => n.xywh.h));
    const cellW = maxW + 84;
    const cellH = maxH + 84;

    if (strategy === 'topic' || clusterUnion.w > 0) {
      // Dedicated accessible shelf cleanly positioned below all topic clusters
      const cols = Math.max(
        2,
        Math.min(10, Math.ceil(Math.sqrt(movable.length * 1.5)))
      );
      const rowWidth = (cols - 1) * cellW;
      const shelfTop = clusterUnion.y + clusterUnion.h + 210;
      const baseCenterX =
        clusterUnion.w > 0 ? clusterUnion.x + clusterUnion.w / 2 : center.x;

      movable.forEach((node, idx) => {
        if (incremental && !movedOrAdded.has(node.id)) {
          nodeBounds.set(node.id, { ...node.xywh });
          return;
        }
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        nodeBounds.set(node.id, {
          x: Math.round(
            baseCenterX - rowWidth / 2 + col * cellW - node.xywh.w / 2
          ),
          y: Math.round(shelfTop + row * cellH),
          w: node.xywh.w,
          h: node.xywh.h,
        });
      });
      return;
    }

    const outerRadius =
      Math.max(clusterUnion.w, clusterUnion.h) / 2 +
      Math.max(cellW, cellH) +
      120;
    movable.forEach((node, idx) => {
      const theta = idx * GOLDEN_ANGLE + 0.7;
      const r = outerRadius + Math.floor(idx / 10) * cellH * 1.1;
      nodeBounds.set(node.id, {
        x: Math.round(center.x + Math.cos(theta) * r - node.xywh.w / 2),
        y: Math.round(center.y + Math.sin(theta) * r - node.xywh.h / 2),
        w: node.xywh.w,
        h: node.xywh.h,
      });
    });
  }

  private orderClustersByAffinity(
    clusters: IdeaCluster[],
    similarityMatrix: Map<string, number>
  ): IdeaCluster[] {
    if (clusters.length <= 2) {
      return clusters
        .slice()
        .sort(
          (a, b) =>
            b.nodeIds.length - a.nodeIds.length || a.id.localeCompare(b.id)
        );
    }
    // Start deterministically from the largest cluster, greedily append highest-affinity neighbor
    const remaining = clusters
      .slice()
      .sort(
        (a, b) =>
          b.nodeIds.length - a.nodeIds.length || a.id.localeCompare(b.id)
      );
    const first = remaining.shift();
    if (!first) return [];
    const ordered: IdeaCluster[] = [first];
    while (remaining.length > 0) {
      const anchor = ordered[ordered.length - 1];
      let bestIdx = 0;
      let bestScore = -1;
      for (let i = 0; i < remaining.length; i++) {
        const aff = this.computeClusterAffinity(
          anchor,
          remaining[i],
          similarityMatrix
        );
        if (aff > bestScore) {
          bestScore = aff;
          bestIdx = i;
        }
      }
      ordered.push(remaining.splice(bestIdx, 1)[0]);
    }
    return ordered;
  }

  private computeClusterAffinity(
    a: IdeaCluster,
    b: IdeaCluster,
    similarityMatrix: Map<string, number>
  ): number {
    let sum = 0;
    let count = 0;
    const sampleA = a.nodeIds.slice(0, 8);
    const sampleB = b.nodeIds.slice(0, 8);
    for (const idA of sampleA) {
      for (const idB of sampleB) {
        sum += this.embeddingService.getPairSimilarity(
          similarityMatrix,
          idA,
          idB
        );
        count++;
      }
    }
    return count > 0 ? sum / count : 0;
  }

  private computeClusterUnionBounds(
    rects: IdeaBounds[],
    fallbackCenter: { x: number; y: number }
  ): IdeaBounds {
    if (rects.length === 0) {
      return { x: fallbackCenter.x, y: fallbackCenter.y, w: 0, h: 0 };
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const r of rects) {
      minX = Math.min(minX, r.x);
      minY = Math.min(minY, r.y);
      maxX = Math.max(maxX, r.x + r.w);
      maxY = Math.max(maxY, r.y + r.h);
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  private computeCentroid(nodes: ExtractedIdeaNode[]): {
    x: number;
    y: number;
  } {
    let sx = 0;
    let sy = 0;
    for (const n of nodes) {
      sx += n.xywh.x + n.xywh.w / 2;
      sy += n.xywh.y + n.xywh.h / 2;
    }
    return {
      x: sx / Math.max(1, nodes.length),
      y: sy / Math.max(1, nodes.length),
    };
  }

  cancelAnimation(docId: string): void {
    const rafId = this.activeAnimations.get(docId);
    if (rafId !== undefined) {
      cancelAnimationFrame(rafId);
      this.activeAnimations.delete(docId);
    }
  }

  animatePositions(
    docId: string,
    fromMap: Record<string, IdeaBounds>,
    toMap: Record<string, IdeaBounds>,
    onFrame: (interpolated: Record<string, IdeaBounds>) => void,
    onComplete?: () => void,
    durationMs = 420
  ): void {
    this.cancelAnimation(docId);

    const ids = Object.keys(toMap).filter(id => {
      const from = fromMap[id];
      const to = toMap[id];
      return (
        from &&
        to &&
        (Math.abs(from.x - to.x) > 1 || Math.abs(from.y - to.y) > 1)
      );
    });

    if (ids.length === 0 || typeof requestAnimationFrame === 'undefined') {
      onFrame(toMap);
      onComplete?.();
      return;
    }

    const startTime = performance.now();
    const step = (now: number) => {
      const elapsed = now - startTime;
      const rawT = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - rawT, 3);

      const frameMap: Record<string, IdeaBounds> = {};
      for (const id of ids) {
        const f = fromMap[id];
        const t = toMap[id];
        frameMap[id] = {
          x: f.x + (t.x - f.x) * eased,
          y: f.y + (t.y - f.y) * eased,
          w: t.w,
          h: t.h,
        };
      }

      onFrame(frameMap);

      if (rawT < 1) {
        this.activeAnimations.set(docId, requestAnimationFrame(step));
      } else {
        this.activeAnimations.delete(docId);
        onFrame(toMap);
        onComplete?.();
      }
    };

    this.activeAnimations.set(docId, requestAnimationFrame(step));
  }
}
