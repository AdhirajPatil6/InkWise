import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import type { IdeaGardenDocSnapshot } from '@affine/core/modules/idea-intelligence';
import { Bound } from '@blocksuite/global/gfx';
import { GfxControllerIdentifier } from '@blocksuite/std/gfx';
import { useCallback, useEffect, useMemo, useState } from 'react';

import * as styles from './idea-garden.css';

export interface GardenMinimapAndControlsProps {
  editorContainer: AffineEditorContainer;
  snapshot: IdeaGardenDocSnapshot;
}

const ZOOM_MIN = 0.15;
const ZOOM_MAX = 2.5;
const ZOOM_STEP = 0.15;

export function computeAllVisibleCanvasBound(
  snapshot: IdeaGardenDocSnapshot
): Bound | null {
  const rects = snapshot.nodes.filter(n => !n.isExcluded).map(n => n.xywh);
  for (const c of snapshot.clusters) {
    if (c.nodeIds.length > 0 && c.bounds.w > 0 && c.bounds.h > 0) {
      rects.push(c.bounds);
    }
  }
  if (rects.length === 0) return null;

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

  return new Bound(
    minX - 60,
    minY - 80,
    Math.max(320, maxX - minX + 120),
    Math.max(240, maxY - minY + 140)
  );
}

export const GardenMinimapAndControls = ({
  editorContainer,
  snapshot,
}: GardenMinimapAndControlsProps) => {
  const [vpState, setVpState] = useState({
    zoom: 1,
    viewX: 0,
    viewY: 0,
    width: 1200,
    height: 800,
  });

  useEffect(() => {
    const gfx = editorContainer.std?.get(GfxControllerIdentifier);
    if (!gfx) return;

    const sync = () => {
      const vp = gfx.viewport;
      setVpState({
        zoom: vp.zoom,
        viewX: vp.viewportMinXY.x,
        viewY: vp.viewportMinXY.y,
        width: vp.width || 1200,
        height: vp.height || 800,
      });
    };

    sync();
    const sub = gfx.viewport.viewportUpdated.subscribe(sync);
    return () => sub.unsubscribe();
  }, [editorContainer]);

  const worldBound = useMemo(
    () =>
      computeAllVisibleCanvasBound(snapshot) ??
      new Bound(-400, -300, 1000, 700),
    [snapshot]
  );

  const mapW = 180;
  const mapH = 112;
  const scale = Math.min(mapW / worldBound.w, mapH / worldBound.h);
  const offsetX = (mapW - worldBound.w * scale) / 2;
  const offsetY = (mapH - worldBound.h * scale) / 2;

  const toMapX = (wx: number) => (wx - worldBound.x) * scale + offsetX;
  const toMapY = (wy: number) => (wy - worldBound.y) * scale + offsetY;

  const handleFitToScreen = useCallback(() => {
    const gfx = editorContainer.std?.get(GfxControllerIdentifier);
    if (!gfx) return;
    const bound = computeAllVisibleCanvasBound(snapshot);
    if (bound) {
      gfx.viewport.setViewportByBound(bound, [64, 64, 64, 64], true);
    } else {
      gfx.fitToScreen();
    }
  }, [editorContainer, snapshot]);

  const handleZoomBy = useCallback(
    (delta: number) => {
      const gfx = editorContainer.std?.get(GfxControllerIdentifier);
      if (!gfx) return;
      const next = Math.min(
        ZOOM_MAX,
        Math.max(ZOOM_MIN, gfx.viewport.zoom + delta)
      );
      gfx.viewport.smoothZoom(next);
    },
    [editorContainer]
  );

  const handleResetZoom = useCallback(() => {
    const gfx = editorContainer.std?.get(GfxControllerIdentifier);
    if (!gfx) return;
    gfx.viewport.smoothZoom(1);
  }, [editorContainer]);

  const handleMinimapClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const gfx = editorContainer.std?.get(GfxControllerIdentifier);
      if (!gfx) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const wx = (px - offsetX) / scale + worldBound.x;
      const wy = (py - offsetY) / scale + worldBound.y;
      const vw = Math.max(260, vpState.width / Math.max(0.2, vpState.zoom));
      const vh = Math.max(200, vpState.height / Math.max(0.2, vpState.zoom));
      gfx.viewport.setViewportByBound(
        new Bound(wx - vw / 2, wy - vh / 2, vw, vh),
        [16, 16, 16, 16],
        true
      );
    },
    [
      editorContainer,
      offsetX,
      offsetY,
      scale,
      vpState.height,
      vpState.width,
      vpState.zoom,
      worldBound.x,
      worldBound.y,
    ]
  );

  const query = snapshot.searchQuery.trim().toLowerCase();
  const vpWorldW = vpState.width / Math.max(0.1, vpState.zoom);
  const vpWorldH = vpState.height / Math.max(0.1, vpState.zoom);

  return (
    <div className={styles.navHudContainer} data-testid="idea-garden-nav-hud">
      <div
        className={styles.minimapCard}
        title="Minimap — click to jump camera"
      >
        <svg
          width={mapW}
          height={mapH}
          viewBox={`0 0 ${mapW} ${mapH}`}
          onClick={handleMinimapClick}
        >
          {snapshot.clusters.map(c => (
            <rect
              key={`mm-c-${c.id}`}
              x={toMapX(c.bounds.x)}
              y={toMapY(c.bounds.y)}
              width={Math.max(4, c.bounds.w * scale)}
              height={Math.max(4, c.bounds.h * scale)}
              rx={4}
              fill={
                snapshot.selectedClusterId === c.id
                  ? 'rgba(99, 102, 241, 0.28)'
                  : 'rgba(148, 163, 184, 0.14)'
              }
              stroke="rgba(148, 163, 184, 0.45)"
              strokeWidth={1}
            />
          ))}

          {snapshot.nodes.map(n => {
            const isMatch =
              query.length > 0 &&
              `${n.title} ${n.description} ${n.tags.join(' ')}`
                .toLowerCase()
                .includes(query);
            return (
              <rect
                key={`mm-n-${n.id}`}
                x={toMapX(n.xywh.x)}
                y={toMapY(n.xywh.y)}
                width={Math.max(3, n.xywh.w * scale)}
                height={Math.max(2, n.xywh.h * scale)}
                rx={1}
                fill={
                  isMatch
                    ? '#f59e0b'
                    : n.isLocked
                      ? '#10b981'
                      : 'rgba(226, 232, 240, 0.72)'
                }
              />
            );
          })}

          <rect
            x={toMapX(vpState.viewX)}
            y={toMapY(vpState.viewY)}
            width={Math.max(8, vpWorldW * scale)}
            height={Math.max(8, vpWorldH * scale)}
            fill="rgba(99, 102, 241, 0.12)"
            stroke="#818cf8"
            strokeWidth={1.25}
            rx={2}
          />
        </svg>
      </div>

      <div className={styles.zoomControlBar}>
        <button
          type="button"
          className={styles.subtleActionBtn}
          onClick={() => handleZoomBy(-ZOOM_STEP)}
          title="Zoom Out"
          aria-label="Zoom Out"
        >
          −
        </button>
        <button
          type="button"
          className={styles.subtleActionBtn}
          onClick={handleResetZoom}
          title="Reset Zoom to 100%"
          style={{ minWidth: 52 }}
        >
          {Math.round(vpState.zoom * 100)}%
        </button>
        <button
          type="button"
          className={styles.subtleActionBtn}
          onClick={() => handleZoomBy(ZOOM_STEP)}
          title="Zoom In"
          aria-label="Zoom In"
        >
          +
        </button>
        <button
          type="button"
          className={styles.subtleActionBtn}
          onClick={handleFitToScreen}
          title="Fit all visible Knowledge Garden elements to screen"
        >
          Fit Screen
        </button>
      </div>
    </div>
  );
};
