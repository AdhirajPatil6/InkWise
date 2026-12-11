import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import type { Doc } from '@affine/core/modules/doc';
import {
  type DiscoveredConnection,
  type ExtractedIdeaNode,
  type IdeaCluster,
  type IdeaGardenDocSnapshot,
  IdeaIntelligenceService,
} from '@affine/core/modules/idea-intelligence';
import { Bound } from '@blocksuite/global/gfx';
import { GfxControllerIdentifier } from '@blocksuite/std/gfx';
import { useService } from '@toeverything/infra';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import * as styles from './idea-garden.css';

const CLUSTER_PALETTE = [
  {
    fill: 'rgba(99, 102, 241, 0.07)',
    stroke: 'rgba(99, 102, 241, 0.38)',
    accent: '#6366f1',
  },
  {
    fill: 'rgba(16, 185, 129, 0.07)',
    stroke: 'rgba(16, 185, 129, 0.38)',
    accent: '#10b981',
  },
  {
    fill: 'rgba(245, 158, 11, 0.07)',
    stroke: 'rgba(245, 158, 11, 0.38)',
    accent: '#f59e0b',
  },
  {
    fill: 'rgba(236, 72, 153, 0.07)',
    stroke: 'rgba(236, 72, 153, 0.38)',
    accent: '#ec4899',
  },
  {
    fill: 'rgba(14, 165, 233, 0.07)',
    stroke: 'rgba(14, 165, 233, 0.38)',
    accent: '#0ea5e9',
  },
  {
    fill: 'rgba(139, 92, 246, 0.07)',
    stroke: 'rgba(139, 92, 246, 0.38)',
    accent: '#8b5cf6',
  },
];

interface ViewportState {
  zoom: number;
  translateX: number;
  translateY: number;
}

function convexHull(
  points: Array<{ x: number; y: number }>
): Array<{ x: number; y: number }> {
  if (points.length <= 3) return points;
  const pts = points
    .slice()
    .sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (
    o: { x: number; y: number },
    a: { x: number; y: number },
    b: { x: number; y: number }
  ) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Array<{ x: number; y: number }> = [];
  for (const p of pts) {
    while (
      lower.length >= 2 &&
      cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0
    ) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Array<{ x: number; y: number }> = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (
      upper.length >= 2 &&
      cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0
    ) {
      upper.pop();
    }
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return [...lower, ...upper];
}

function buildOrganicClusterPath(
  members: ExtractedIdeaNode[],
  vp: ViewportState
): string | null {
  if (members.length === 0) return null;
  const padX = 24 * vp.zoom;
  const padTop = 44 * vp.zoom;
  const padBottom = 22 * vp.zoom;
  const corners: Array<{ x: number; y: number }> = [];
  for (const m of members) {
    const x1 = m.xywh.x * vp.zoom + vp.translateX - padX;
    const y1 = m.xywh.y * vp.zoom + vp.translateY - padTop;
    const x2 = (m.xywh.x + m.xywh.w) * vp.zoom + vp.translateX + padX;
    const y2 = (m.xywh.y + m.xywh.h) * vp.zoom + vp.translateY + padBottom;
    corners.push(
      { x: x1, y: y1 },
      { x: x2, y: y1 },
      { x: x2, y: y2 },
      { x: x1, y: y2 }
    );
  }
  const hull = convexHull(corners);
  if (hull.length < 3) return null;

  const n = hull.length;
  const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  });

  const start = mid(hull[n - 1], hull[0]);
  const parts: string[] = [`M ${start.x.toFixed(1)} ${start.y.toFixed(1)}`];
  for (let i = 0; i < n; i++) {
    const curr = hull[i];
    const next = hull[(i + 1) % n];
    const m = mid(curr, next);
    parts.push(
      `Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${m.x.toFixed(1)} ${m.y.toFixed(1)}`
    );
  }
  parts.push('Z');
  return parts.join(' ');
}

export interface EdgelessIdeaGardenLayerProps {
  doc: Doc;
  editorContainer: AffineEditorContainer;
  snapshot: IdeaGardenDocSnapshot;
}

export const EdgelessIdeaGardenLayer = ({
  doc,
  editorContainer,
  snapshot,
}: EdgelessIdeaGardenLayerProps) => {
  const intelligence = useService(IdeaIntelligenceService);
  const [viewport, setViewport] = useState<ViewportState>({
    zoom: 1,
    translateX: 0,
    translateY: 0,
  });
  const [hoveredConn, setHoveredConn] = useState<{
    conn: DiscoveredConnection;
    x: number;
    y: number;
  } | null>(null);
  const [pinnedConn, setPinnedConn] = useState<{
    conn: DiscoveredConnection;
    x: number;
    y: number;
  } | null>(null);
  const [editingClusterId, setEditingClusterId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const dragClusterRef = useRef<{
    clusterId: string;
    lastClientX: number;
    lastClientY: number;
    recordedUndo: boolean;
  } | null>(null);

  useEffect(() => {
    const std = editorContainer.std;
    if (!std) return;
    const gfx = std.get(GfxControllerIdentifier);
    if (!gfx) return;

    const syncViewport = () => {
      const vp = gfx.viewport;
      setViewport({
        zoom: vp.zoom,
        translateX: vp.translateX,
        translateY: vp.translateY,
      });
    };

    syncViewport();
    const subVp = gfx.viewport.viewportUpdated.subscribe(syncViewport);
    const subSel = gfx.selection.slots.updated.subscribe(() => {
      const ids = gfx.selection.selectedIds;
      const firstId = ids.length === 1 ? ids[0] : null;
      intelligence.selectNode(doc.id, firstId);
    });

    return () => {
      subVp.unsubscribe();
      subSel.unsubscribe();
    };
  }, [doc.id, editorContainer, intelligence]);

  const nodeById = useMemo(
    () => new Map(snapshot.nodes.map(n => [n.id, n])),
    [snapshot.nodes]
  );

  const searchLower = snapshot.searchQuery.trim().toLowerCase();
  const matchedNodeIds = useMemo(() => {
    if (!searchLower) return null;
    const set = new Set<string>();
    for (const n of snapshot.nodes) {
      const text =
        `${n.title} ${n.description} ${n.tags.join(' ')}`.toLowerCase();
      if (text.includes(searchLower)) set.add(n.id);
    }
    return set;
  }, [searchLower, snapshot.nodes]);

  const toScreenCenter = useCallback(
    (node: ExtractedIdeaNode) => {
      const mx = node.xywh.x + node.xywh.w / 2;
      const my = node.xywh.y + node.xywh.h / 2;
      return {
        x: mx * viewport.zoom + viewport.translateX,
        y: my * viewport.zoom + viewport.translateY,
      };
    },
    [viewport]
  );

  const focusClusterCamera = useCallback(
    (cluster: IdeaCluster) => {
      const gfx = editorContainer.std?.get(GfxControllerIdentifier);
      if (!gfx) return;
      const bound = new Bound(
        cluster.bounds.x - 40,
        cluster.bounds.y - 60,
        Math.max(300, cluster.bounds.w + 80),
        Math.max(240, cluster.bounds.h + 100)
      );
      gfx.viewport.setViewportByBound(bound, [64, 64, 64, 64], true);
    },
    [editorContainer]
  );

  const handleClusterDragStart = useCallback(
    (e: React.PointerEvent, clusterId: string) => {
      if ((e.target as HTMLElement).closest('button, input')) return;
      e.stopPropagation();
      e.preventDefault();
      dragClusterRef.current = {
        clusterId,
        lastClientX: e.clientX,
        lastClientY: e.clientY,
        recordedUndo: false,
      };

      const onMove = (moveEvt: PointerEvent) => {
        const drag = dragClusterRef.current;
        if (!drag) return;
        const dx = (moveEvt.clientX - drag.lastClientX) / viewport.zoom;
        const dy = (moveEvt.clientY - drag.lastClientY) / viewport.zoom;
        drag.lastClientX = moveEvt.clientX;
        drag.lastClientY = moveEvt.clientY;
        if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
          intelligence.moveClusterByDelta(
            doc,
            drag.clusterId,
            dx,
            dy,
            !drag.recordedUndo
          );
          drag.recordedUndo = true;
        }
      };

      const onUp = () => {
        dragClusterRef.current = null;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [doc, intelligence, viewport.zoom]
  );

  const activeConnPopover = pinnedConn ?? hoveredConn;

  // Reduce edge clutter on dense canvases unless node/cluster focused
  const visibleConnections = useMemo(() => {
    if (!snapshot.showConnectionWires) return [];
    const pending = snapshot.connections.filter(c => c.status === 'pending');
    if (snapshot.selectedNodeId) {
      return pending.filter(
        c =>
          c.sourceNodeId === snapshot.selectedNodeId ||
          c.targetNodeId === snapshot.selectedNodeId
      );
    }
    if (snapshot.selectedClusterId) {
      const cl = snapshot.clusters.find(
        c => c.id === snapshot.selectedClusterId
      );
      const set = new Set(cl?.nodeIds ?? []);
      return pending.filter(
        c => set.has(c.sourceNodeId) || set.has(c.targetNodeId)
      );
    }
    return pending.slice(0, snapshot.nodes.length > 30 ? 10 : 18);
  }, [
    snapshot.clusters,
    snapshot.connections,
    snapshot.nodes.length,
    snapshot.selectedClusterId,
    snapshot.selectedNodeId,
    snapshot.showConnectionWires,
  ]);

  // Precompute non-overlapping screen header positions
  const headerPositions = useMemo(() => {
    const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
    const coords = new Map<string, { x: number; y: number }>();

    for (const cluster of snapshot.clusters) {
      const members = cluster.nodeIds
        .map(id => nodeById.get(id))
        .filter((n): n is ExtractedIdeaNode => Boolean(n));
      if (members.length === 0) continue;

      const minX = Math.min(...members.map(m => m.xywh.x));
      const minY = Math.min(...members.map(m => m.xywh.y));
      let sx = Math.round(minX * viewport.zoom + viewport.translateX - 10);
      let sy = Math.round(minY * viewport.zoom + viewport.translateY - 38);
      const pillW = 240;
      const pillH = 30;

      // Avoid pill overlap when deeply zoomed out
      for (let guard = 0; guard < 6; guard++) {
        const overlaps = placed.some(
          p =>
            sx < p.x + p.w + 8 &&
            sx + pillW + 8 > p.x &&
            sy < p.y + p.h + 6 &&
            sy + pillH + 6 > p.y
        );
        if (!overlaps) break;
        sy -= 34;
      }

      placed.push({ x: sx, y: sy, w: pillW, h: pillH });
      coords.set(cluster.id, { x: sx, y: sy });
    }
    return coords;
  }, [nodeById, snapshot.clusters, viewport]);

  return (
    <div
      className={styles.overlayRoot}
      data-testid="edgeless-idea-garden-layer"
    >
      <svg className={styles.svgLayer}>
        <defs>
          <marker
            id="idea-garden-evo-arrow"
            markerWidth="8"
            markerHeight="8"
            refX="6"
            refY="4"
            orient="auto"
          >
            <path d="M 0 1 L 7 4 L 0 7 z" fill="#10b981" />
          </marker>
        </defs>

        {/* 1. Subtle Cluster Topic Hulls */}
        {snapshot.clusters.map(cluster => {
          const members = cluster.nodeIds
            .map(id => nodeById.get(id))
            .filter((n): n is ExtractedIdeaNode => Boolean(n));
          const path = buildOrganicClusterPath(members, viewport);
          if (!path) return null;
          const palette =
            CLUSTER_PALETTE[cluster.colorIndex % CLUSTER_PALETTE.length];
          const isSelected = snapshot.selectedClusterId === cluster.id;
          const isDimmed = Boolean(snapshot.selectedClusterId) && !isSelected;

          return (
            <path
              key={cluster.id}
              d={path}
              fill={palette.fill}
              stroke={palette.stroke}
              opacity={isDimmed ? 0.32 : 1}
              strokeWidth={isSelected ? 2.5 : 1.5}
              strokeDasharray={cluster.isCollapsed ? '6 4' : undefined}
            />
          );
        })}

        {/* 2. Topic Central Hub Accent Rings */}
        {snapshot.clusters.map(cluster => {
          const hubId = cluster.insights.mostConnectedNodeId;
          const hub = hubId ? nodeById.get(hubId) : null;
          if (!hub) return null;
          const palette =
            CLUSTER_PALETTE[cluster.colorIndex % CLUSTER_PALETTE.length];
          const sx = hub.xywh.x * viewport.zoom + viewport.translateX - 5;
          const sy = hub.xywh.y * viewport.zoom + viewport.translateY - 5;
          const sw = hub.xywh.w * viewport.zoom + 10;
          const sh = hub.xywh.h * viewport.zoom + 10;
          const isDimmed =
            Boolean(snapshot.selectedClusterId) &&
            snapshot.selectedClusterId !== cluster.id;

          return (
            <rect
              key={`hub-${cluster.id}-${hub.id}`}
              x={sx}
              y={sy}
              width={Math.max(12, sw)}
              height={Math.max(12, sh)}
              rx={10}
              stroke={palette.accent}
              className={styles.hubRingRect}
              opacity={isDimmed ? 0.25 : 0.72}
            />
          );
        })}

        {/* 3. Search Highlight Halos */}
        {matchedNodeIds &&
          Array.from(matchedNodeIds).map(id => {
            const node = nodeById.get(id);
            if (!node) return null;
            return (
              <rect
                key={`match-${id}`}
                x={node.xywh.x * viewport.zoom + viewport.translateX - 6}
                y={node.xywh.y * viewport.zoom + viewport.translateY - 6}
                width={node.xywh.w * viewport.zoom + 12}
                height={node.xywh.h * viewport.zoom + 12}
                rx={10}
                fill="rgba(245, 158, 11, 0.08)"
                stroke="#f59e0b"
                strokeWidth={2}
              />
            );
          })}

        {/* 4. Smooth Curved AI-Discovered Connections */}
        {visibleConnections.map(conn => {
          const src = nodeById.get(conn.sourceNodeId);
          const tgt = nodeById.get(conn.targetNodeId);
          if (!src || !tgt) return null;

          const p1 = toScreenCenter(src);
          const p2 = toScreenCenter(tgt);
          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          const arcOffset = Math.min(120, Math.hypot(dx, dy) * 0.18);
          const c1x =
            p1.x + dx * 0.28 - (dy / (Math.hypot(dx, dy) || 1)) * arcOffset;
          const c1y =
            p1.y + dy * 0.28 + (dx / (Math.hypot(dx, dy) || 1)) * arcOffset;
          const c2x =
            p1.x + dx * 0.72 - (dy / (Math.hypot(dx, dy) || 1)) * arcOffset;
          const c2y =
            p1.y + dy * 0.72 + (dx / (Math.hypot(dx, dy) || 1)) * arcOffset;
          const midX = (c1x + c2x) / 2;
          const midY = (c1y + c2y) / 2;
          const d = `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;

          const isHighlighted =
            snapshot.selectedNodeId === conn.sourceNodeId ||
            snapshot.selectedNodeId === conn.targetNodeId ||
            activeConnPopover?.conn.id === conn.id;

          const strokeColor = conn.tier === 'strong' ? '#7c3aed' : '#6366f1';

          return (
            <g key={conn.id}>
              <path
                d={d}
                className={
                  conn.tier === 'strong'
                    ? styles.aiLinkStrong
                    : styles.aiLinkExploratory
                }
                stroke={strokeColor}
                opacity={
                  snapshot.selectedNodeId && !isHighlighted
                    ? 0.2
                    : conn.tier === 'strong'
                      ? 0.85
                      : 0.55
                }
              />
              <path
                d={d}
                className={styles.aiLinkHitArea}
                onMouseEnter={() => {
                  if (!pinnedConn) {
                    setHoveredConn({ conn, x: midX, y: midY });
                  }
                }}
                onMouseLeave={() => {
                  setHoveredConn(prev =>
                    prev?.conn.id === conn.id ? null : prev
                  );
                }}
                onClick={e => {
                  e.stopPropagation();
                  setPinnedConn({ conn, x: midX, y: midY });
                }}
              />
            </g>
          );
        })}

        {/* 5. Optional Chronological Idea Evolution Paths */}
        {snapshot.evolutionOverlayEnabled &&
          snapshot.evolutionChains.map(chain =>
            chain.steps.slice(0, -1).map((step, idx) => {
              const nextStep = chain.steps[idx + 1];
              const fromNode = nodeById.get(step.nodeId);
              const toNode = nodeById.get(nextStep.nodeId);
              if (!fromNode || !toNode) return null;
              const p1 = toScreenCenter(fromNode);
              const p2 = toScreenCenter(toNode);
              const cx = (p1.x + p2.x) / 2;
              const cy = (p1.y + p2.y) / 2 - 42;
              const d = `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
              return (
                <path
                  key={`${chain.id}-${step.nodeId}-${nextStep.nodeId}`}
                  d={d}
                  className={styles.evolutionArc}
                  markerEnd="url(#idea-garden-evo-arrow)"
                />
              );
            })
          )}
      </svg>

      {/* Non-overlapping Cluster Headers */}
      {snapshot.clusters.map((cluster: IdeaCluster) => {
        const pos = headerPositions.get(cluster.id);
        if (!pos) return null;
        const palette =
          CLUSTER_PALETTE[cluster.colorIndex % CLUSTER_PALETTE.length];
        const isSelected = snapshot.selectedClusterId === cluster.id;
        const isDimmed = Boolean(snapshot.selectedClusterId) && !isSelected;

        return (
          <div
            key={`hdr-${cluster.id}`}
            className={styles.clusterHeaderPill}
            data-selected={isSelected || undefined}
            data-dimmed={isDimmed || undefined}
            style={{
              left: `${pos.x}px`,
              top: `${pos.y}px`,
              borderColor: palette.stroke,
            }}
            onPointerDown={e => handleClusterDragStart(e, cluster.id)}
            onClick={e => {
              e.stopPropagation();
              const nextSel = isSelected ? null : cluster.id;
              intelligence.selectCluster(doc.id, nextSel);
              if (nextSel) {
                focusClusterCamera(cluster);
              }
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                backgroundColor: palette.accent,
                flexShrink: 0,
              }}
            />

            {editingClusterId === cluster.id ? (
              <input
                autoFocus
                value={renameDraft}
                onChange={e => setRenameDraft(e.target.value)}
                onClick={e => e.stopPropagation()}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    intelligence
                      .renameCluster(doc, cluster.id, renameDraft)
                      .catch(() => undefined);
                    setEditingClusterId(null);
                  } else if (e.key === 'Escape') {
                    setEditingClusterId(null);
                  }
                }}
                onBlur={() => {
                  intelligence
                    .renameCluster(doc, cluster.id, renameDraft)
                    .catch(() => undefined);
                  setEditingClusterId(null);
                }}
                style={{
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  color: 'inherit',
                  fontSize: 12,
                  fontWeight: 600,
                  width: 120,
                }}
              />
            ) : (
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
                onDoubleClick={e => {
                  e.stopPropagation();
                  setEditingClusterId(cluster.id);
                  setRenameDraft(cluster.name);
                }}
                title="Click to highlight & inspect • Double-click to rename • Drag to move cluster"
              >
                {cluster.name}
              </span>
            )}

            <span
              className={styles.clusterCountBadge}
              title={
                cluster.secondaryNodeIds.length > 0
                  ? `${cluster.nodeIds.length} primary + ${cluster.secondaryNodeIds.length} related`
                  : `${cluster.nodeIds.length} items`
              }
            >
              {cluster.nodeIds.length}
            </span>

            <button
              type="button"
              className={styles.clusterActionIconBtn}
              title="Open Topic in Focus View"
              onClick={e => {
                e.stopPropagation();
                intelligence
                  .setFocusedCluster(doc, cluster.id, true)
                  .catch(() => undefined);
              }}
            >
              ◎
            </button>

            <button
              type="button"
              className={styles.clusterActionIconBtn}
              title={
                cluster.isCollapsed ? 'Expand cluster' : 'Collapse cluster'
              }
              onClick={e => {
                e.stopPropagation();
                intelligence
                  .toggleCollapseCluster(doc, cluster.id)
                  .catch(() => undefined);
              }}
            >
              {cluster.isCollapsed ? '+' : '−'}
            </button>
          </div>
        );
      })}

      {/* Hover / Click AI Connection Explanation Popover */}
      {snapshot.showConnectionWires && activeConnPopover && (
        <div
          className={styles.connectionPopover}
          style={{
            left: `${Math.max(16, Math.round(activeConnPopover.x - 145))}px`,
            top: `${Math.max(64, Math.round(activeConnPopover.y + 14))}px`,
          }}
          onClick={e => e.stopPropagation()}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <span
              style={{
                fontWeight: 600,
                color: '#7c3aed',
                textTransform: 'capitalize',
              }}
            >
              AI {activeConnPopover.conn.relationshipType} •{' '}
              {activeConnPopover.conn.tier} (
              {Math.round(activeConnPopover.conn.strength * 100)}%)
            </span>
            {pinnedConn && (
              <button
                type="button"
                className={styles.clusterActionIconBtn}
                onClick={() => setPinnedConn(null)}
                title="Close"
              >
                ✕
              </button>
            )}
          </div>
          <div
            style={{
              color: 'var(--affine-text-primary-color)',
              lineHeight: 1.45,
            }}
          >
            {activeConnPopover.conn.explanation}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
            <button
              type="button"
              className={styles.subtleActionBtn}
              onClick={() => {
                intelligence
                  .rejectConnection(doc, activeConnPopover.conn.id)
                  .catch(() => undefined);
                setPinnedConn(null);
                setHoveredConn(null);
              }}
            >
              Reject
            </button>
            <button
              type="button"
              className={styles.primaryActionBtn}
              onClick={() => {
                intelligence
                  .acceptConnection(doc, activeConnPopover.conn.id)
                  .catch(() => undefined);
                setPinnedConn(null);
                setHoveredConn(null);
              }}
            >
              Accept &amp; Connect
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
