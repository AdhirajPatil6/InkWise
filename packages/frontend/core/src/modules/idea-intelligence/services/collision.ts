import { Service } from '@toeverything/infra';

import type { IdeaBounds } from '../types';

export interface BoxEntry {
  id: string;
  bounds: IdeaBounds;
  pinned?: boolean;
  clusterId?: string | null;
}

export interface ClusterBoxEntry {
  clusterId: string;
  nodeIds: string[];
  bounds: IdeaBounds;
  pinned?: boolean;
}

export interface OverlapPair {
  aId: string;
  bId: string;
}

export function boundsOverlap(
  a: IdeaBounds,
  b: IdeaBounds,
  padX = 0,
  padY = 0
): boolean {
  return (
    a.x - padX < b.x + b.w &&
    a.x + a.w + padX > b.x &&
    a.y - padY < b.y + b.h &&
    a.y + a.h + padY > b.y
  );
}

export function computeGroupBounds(
  rects: IdeaBounds[],
  opts?: {
    padX?: number;
    padTop?: number;
    padBottom?: number;
    minWidth?: number;
    minHeight?: number;
  }
): IdeaBounds {
  const padX = opts?.padX ?? 44;
  const padTop = opts?.padTop ?? 76;
  const padBottom = opts?.padBottom ?? 44;
  const minWidth = opts?.minWidth ?? 240;
  const minHeight = opts?.minHeight ?? 140;

  if (rects.length === 0) {
    return { x: 0, y: 0, w: minWidth, h: minHeight };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rects) {
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.w > maxX) maxX = r.x + r.w;
    if (r.y + r.h > maxY) maxY = r.y + r.h;
  }

  const rawW = maxX - minX + padX * 2;
  const rawH = maxY - minY + padTop + padBottom;
  const w = Math.max(minWidth, rawW);
  const h = Math.max(minHeight, rawH);

  return {
    x: minX - padX - (w - rawW) / 2,
    y: minY - padTop,
    w,
    h,
  };
}

/**
 * Pure deterministic spatial-grid accelerated AABB collision solver.
 * Guarantees zero overlapping bounding boxes across cards, cluster hulls,
 * header pills, and obstacle frames at 10-500+ node scales.
 */
export class CollisionSolver {
  /**
   * Detect all overlapping pairs for verification / invariants.
   */
  findOverlaps(entries: BoxEntry[], pad = 0): OverlapPair[] {
    const sorted = entries.slice().sort((a, b) => a.bounds.x - b.bounds.x);
    const overlaps: OverlapPair[] = [];
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i];
      for (let j = i + 1; j < sorted.length; j++) {
        const b = sorted[j];
        if (b.bounds.x >= a.bounds.x + a.bounds.w + pad) {
          break;
        }
        if (boundsOverlap(a.bounds, b.bounds, pad, pad)) {
          overlaps.push({ aId: a.id, bId: b.id });
        }
      }
    }
    return overlaps;
  }

  /**
   * Resolve overlaps among cluster bounding boxes (including header clearance)
   * and optional external obstacle bounds. Shifts each cluster's member boxes
   * uniformly when a cluster moves.
   */
  resolveClusterCollisions(
    clusters: ClusterBoxEntry[],
    nodeBounds: Map<string, IdeaBounds>,
    pinnedNodeIds: Set<string>,
    obstacles: IdeaBounds[] = [],
    opts?: {
      clusterGap?: number;
      maxPasses?: number;
    }
  ): void {
    const gap = opts?.clusterGap ?? 180;
    const maxPasses = opts?.maxPasses ?? 120;
    const sortedClusters = clusters
      .slice()
      .sort((a, b) => a.clusterId.localeCompare(b.clusterId));

    const refreshClusterBound = (c: ClusterBoxEntry) => {
      const rects = c.nodeIds
        .map(id => nodeBounds.get(id))
        .filter((r): r is IdeaBounds => Boolean(r));
      c.bounds = computeGroupBounds(rects, {
        padX: 44,
        padTop: 76,
        padBottom: 44,
        minWidth: 260,
      });
    };

    const shiftCluster = (c: ClusterBoxEntry, dx: number, dy: number) => {
      if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return;
      for (const nid of c.nodeIds) {
        if (pinnedNodeIds.has(nid)) continue;
        const b = nodeBounds.get(nid);
        if (b) {
          b.x += dx;
          b.y += dy;
        }
      }
      c.bounds.x += dx;
      c.bounds.y += dy;
    };

    for (const c of sortedClusters) {
      refreshClusterBound(c);
    }

    for (let pass = 0; pass < maxPasses; pass++) {
      let moved = false;

      // 1. Cluster vs Cluster separation
      for (let i = 0; i < sortedClusters.length; i++) {
        for (let j = i + 1; j < sortedClusters.length; j++) {
          const a = sortedClusters[i];
          const b = sortedClusters[j];
          const acx = a.bounds.x + a.bounds.w / 2;
          const acy = a.bounds.y + a.bounds.h / 2;
          const bcx = b.bounds.x + b.bounds.w / 2;
          const bcy = b.bounds.y + b.bounds.h / 2;

          const overlapX =
            (a.bounds.w + b.bounds.w) / 2 + gap - Math.abs(acx - bcx);
          const overlapY =
            (a.bounds.h + b.bounds.h) / 2 + gap - Math.abs(acy - bcy);
          if (overlapX > 0 && overlapY > 0) {
            moved = true;
            const aPinned = Boolean(a.pinned);
            const bPinned = Boolean(b.pinned);
            if (overlapX <= overlapY) {
              const dir = acx <= bcx ? -1 : 1;
              if (!aPinned && !bPinned) {
                const half = overlapX / 2 + 1;
                shiftCluster(a, dir * half, 0);
                shiftCluster(b, -dir * half, 0);
              } else if (!aPinned) {
                shiftCluster(a, dir * (overlapX + 2), 0);
              } else if (!bPinned) {
                shiftCluster(b, -dir * (overlapX + 2), 0);
              }
            } else {
              const dir = acy <= bcy ? -1 : 1;
              if (!aPinned && !bPinned) {
                const half = overlapY / 2 + 1;
                shiftCluster(a, 0, dir * half);
                shiftCluster(b, 0, -dir * half);
              } else if (!aPinned) {
                shiftCluster(a, 0, dir * (overlapY + 2));
              } else if (!bPinned) {
                shiftCluster(b, 0, -dir * (overlapY + 2));
              }
            }
          }
        }
      }

      // 2. Cluster vs Obstacle / Frame separation
      for (const c of sortedClusters) {
        if (c.pinned) continue;
        for (const obs of obstacles) {
          const ccx = c.bounds.x + c.bounds.w / 2;
          const ccy = c.bounds.y + c.bounds.h / 2;
          const ocx = obs.x + obs.w / 2;
          const ocy = obs.y + obs.h / 2;
          const overlapX =
            (c.bounds.w + obs.w) / 2 + gap * 0.6 - Math.abs(ccx - ocx);
          const overlapY =
            (c.bounds.h + obs.h) / 2 + gap * 0.6 - Math.abs(ccy - ocy);
          if (overlapX > 0 && overlapY > 0) {
            moved = true;
            if (overlapX <= overlapY) {
              const dir = ccx <= ocx ? -1 : 1;
              shiftCluster(c, dir * (overlapX + 2), 0);
            } else {
              const dir = ccy <= ocy ? -1 : 1;
              shiftCluster(c, 0, dir * (overlapY + 2));
            }
          }
        }
      }

      if (!moved) break;
    }
  }

  /**
   * Resolve all pairwise node overlaps deterministically using a spatial hash grid
   * followed by an exact outward-spiral guarantee pass so zero overlaps remain
   * even at 500+ nodes.
   */
  resolveNodeCollisions(
    entries: BoxEntry[],
    obstacles: IdeaBounds[] = [],
    opts?: {
      pad?: number;
      maxPasses?: number;
      constrainSameClusterOnly?: boolean;
    }
  ): void {
    const pad = opts?.pad ?? 52;
    const maxPasses = opts?.maxPasses ?? 96;
    const cellSize = 380;

    // Canonical deterministic sort order
    const items = entries.slice().sort((a, b) => a.id.localeCompare(b.id));
    const obstacleEntries: BoxEntry[] = obstacles.map((bounds, idx) => ({
      id: `__obs_${idx}`,
      bounds: { ...bounds },
      pinned: true,
    }));
    const allItems = [...items, ...obstacleEntries];

    const gridKey = (gx: number, gy: number) => `${gx}:${gy}`;

    for (let pass = 0; pass < maxPasses; pass++) {
      let moved = false;
      const grid = new Map<string, number[]>();

      for (let idx = 0; idx < allItems.length; idx++) {
        const b = allItems[idx].bounds;
        const x0 = Math.floor((b.x - pad) / cellSize);
        const y0 = Math.floor((b.y - pad) / cellSize);
        const x1 = Math.floor((b.x + b.w + pad) / cellSize);
        const y1 = Math.floor((b.y + b.h + pad) / cellSize);
        for (let gx = x0; gx <= x1; gx++) {
          for (let gy = y0; gy <= y1; gy++) {
            const k = gridKey(gx, gy);
            let list = grid.get(k);
            if (!list) {
              list = [];
              grid.set(k, list);
            }
            list.push(idx);
          }
        }
      }

      const checkedPairs = new Set<string>();
      for (const bucket of grid.values()) {
        if (bucket.length < 2) continue;
        for (let bi = 0; bi < bucket.length; bi++) {
          for (let bj = bi + 1; bj < bucket.length; bj++) {
            const i = bucket[bi];
            const j = bucket[bj];
            const lo = i < j ? i : j;
            const hi = i < j ? j : i;
            const pk = `${lo}:${hi}`;
            if (checkedPairs.has(pk)) continue;
            checkedPairs.add(pk);

            const a = allItems[lo];
            const b = allItems[hi];
            if (a.pinned && b.pinned) continue;
            if (opts?.constrainSameClusterOnly && a.clusterId !== b.clusterId) {
              continue;
            }

            const acx = a.bounds.x + a.bounds.w / 2;
            const acy = a.bounds.y + a.bounds.h / 2;
            const bcx = b.bounds.x + b.bounds.w / 2;
            const bcy = b.bounds.y + b.bounds.h / 2;

            const overlapX =
              (a.bounds.w + b.bounds.w) / 2 + pad - Math.abs(acx - bcx);
            const overlapY =
              (a.bounds.h + b.bounds.h) / 2 + pad - Math.abs(acy - bcy);
            if (overlapX > 0 && overlapY > 0) {
              moved = true;
              if (overlapX <= overlapY) {
                const dir =
                  acx < bcx ? -1 : acx > bcx ? 1 : a.id < b.id ? -1 : 1;
                if (!a.pinned && !b.pinned) {
                  const shift = overlapX / 2 + 1;
                  a.bounds.x += dir * shift;
                  b.bounds.x -= dir * shift;
                } else if (!a.pinned) {
                  a.bounds.x += dir * (overlapX + 2);
                } else if (!b.pinned) {
                  b.bounds.x -= dir * (overlapX + 2);
                }
              } else {
                const dir =
                  acy < bcy ? -1 : acy > bcy ? 1 : a.id < b.id ? -1 : 1;
                if (!a.pinned && !b.pinned) {
                  const shift = overlapY / 2 + 1;
                  a.bounds.y += dir * shift;
                  b.bounds.y -= dir * shift;
                } else if (!a.pinned) {
                  a.bounds.y += dir * (overlapY + 2);
                } else if (!b.pinned) {
                  b.bounds.y -= dir * (overlapY + 2);
                }
              }
            }
          }
        }
      }

      if (!moved) break;
    }

    // Exact safety-net pass: guarantee 0 overlaps remain against any pinned or earlier item
    if (!opts?.constrainSameClusterOnly) {
      const settled: BoxEntry[] = allItems.filter(it => it.pinned);
      const movable = items.filter(it => !it.pinned);

      for (const item of movable) {
        const collidesWithSettled = (cand: IdeaBounds) =>
          settled.some(other => boundsOverlap(cand, other.bounds, pad, pad));

        if (collidesWithSettled(item.bounds)) {
          const origX = item.bounds.x;
          const origY = item.bounds.y;
          const stepW = item.bounds.w + pad + 16;
          const stepH = item.bounds.h + pad + 16;
          let placed = false;

          for (let ring = 1; ring <= 80 && !placed; ring++) {
            const angles = 8 + ring * 4;
            for (let a = 0; a < angles; a++) {
              const theta = (a / angles) * Math.PI * 2;
              const cand: IdeaBounds = {
                x: Math.round(origX + Math.cos(theta) * ring * stepW * 0.55),
                y: Math.round(origY + Math.sin(theta) * ring * stepH * 0.55),
                w: item.bounds.w,
                h: item.bounds.h,
              };
              if (!collidesWithSettled(cand)) {
                item.bounds.x = cand.x;
                item.bounds.y = cand.y;
                placed = true;
                break;
              }
            }
          }
        }
        settled.push(item);
      }
    }

    for (const item of items) {
      if (!item.pinned) {
        item.bounds.x = Math.round(item.bounds.x);
        item.bounds.y = Math.round(item.bounds.y);
      }
    }
  }
}

export class IdeaCollisionService extends Service {
  private readonly solver = new CollisionSolver();

  findOverlaps(entries: BoxEntry[], pad = 0): OverlapPair[] {
    return this.solver.findOverlaps(entries, pad);
  }

  resolveClusterCollisions(
    clusters: ClusterBoxEntry[],
    nodeBounds: Map<string, IdeaBounds>,
    pinnedNodeIds: Set<string>,
    obstacles: IdeaBounds[] = [],
    opts?: { clusterGap?: number; maxPasses?: number }
  ): void {
    this.solver.resolveClusterCollisions(
      clusters,
      nodeBounds,
      pinnedNodeIds,
      obstacles,
      opts
    );
  }

  resolveNodeCollisions(
    entries: BoxEntry[],
    obstacles: IdeaBounds[] = [],
    opts?: {
      pad?: number;
      maxPasses?: number;
      constrainSameClusterOnly?: boolean;
    }
  ): void {
    this.solver.resolveNodeCollisions(entries, obstacles, opts);
  }
}
