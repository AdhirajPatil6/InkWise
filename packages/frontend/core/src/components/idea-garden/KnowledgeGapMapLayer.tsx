import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import type { IdeaGardenDocSnapshot } from '@affine/core/modules/idea-intelligence';
import type { KnowledgeGapAnalysisSnapshot } from '@affine/core/modules/knowledge-gap';
import { GfxControllerIdentifier } from '@blocksuite/std/gfx';
import { useEffect, useMemo, useState } from 'react';

import * as styles from './idea-garden.css';

export interface KnowledgeGapMapLayerProps {
  editorContainer?: AffineEditorContainer | null;
  gardenSnapshot: IdeaGardenDocSnapshot;
  gapSnapshot: KnowledgeGapAnalysisSnapshot;
  onSelectGapItem?: (
    tab: 'coverage' | 'contradictions' | 'questions',
    itemId: string
  ) => void;
}

export const KnowledgeGapMapLayer = ({
  editorContainer,
  gardenSnapshot,
  gapSnapshot,
  onSelectGapItem,
}: KnowledgeGapMapLayerProps) => {
  const [viewport, setViewport] = useState({
    zoom: 1,
    translateX: 0,
    translateY: 0,
  });

  useEffect(() => {
    const gfx = editorContainer?.std?.get(GfxControllerIdentifier);
    if (!gfx) return;
    const sync = () => {
      setViewport({
        zoom: gfx.viewport.zoom,
        translateX: gfx.viewport.translateX,
        translateY: gfx.viewport.translateY,
      });
    };
    sync();
    const sub = gfx.viewport.viewportUpdated.subscribe(sync);
    return () => sub.unsubscribe();
  }, [editorContainer]);

  const nodeById = useMemo(
    () => new Map(gardenSnapshot.nodes.map(n => [n.id, n])),
    [gardenSnapshot.nodes]
  );

  const toScreenCenter = (id: string) => {
    const node = nodeById.get(id);
    if (!node) return null;
    return {
      x: (node.xywh.x + node.xywh.w / 2) * viewport.zoom + viewport.translateX,
      y: (node.xywh.y + node.xywh.h / 2) * viewport.zoom + viewport.translateY,
    };
  };

  if (!gapSnapshot.gapMapEnabled || gapSnapshot.version === 0) {
    return null;
  }

  return (
    <div
      className={styles.overlayRoot}
      data-testid="knowledge-gap-map-layer"
      style={{ zIndex: 5 }}
    >
      <svg className={styles.svgLayer}>
        {/* Contradiction crimson curved bridges between conflicting canvas sources */}
        {gapSnapshot.contradictions.map(cont => {
          const left = cont.claims[0];
          const right = cont.claims[1];
          if (!left || !right) return null;
          const p1 = toScreenCenter(left.sourceId);
          const p2 = toScreenCenter(right.sourceId);
          if (!p1 || !p2) return null;

          const mx = (p1.x + p2.x) / 2;
          const my = (p1.y + p2.y) / 2 - 48;
          const d = `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
          const stroke =
            cont.reviewStatus === 'dismissed'
              ? 'rgba(148, 163, 184, 0.45)'
              : cont.reviewStatus === 'confirmed_contradiction'
                ? '#ef4444'
                : '#f97316';

          return (
            <g key={`gap-map-cont-${cont.id}`}>
              <path
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={
                  cont.reviewStatus === 'confirmed_contradiction' ? 2.8 : 2
                }
                strokeDasharray="6 4"
              />
              <path
                d={d}
                className={styles.aiLinkHitArea}
                onClick={e => {
                  e.stopPropagation();
                  onSelectGapItem?.('contradictions', cont.id);
                }}
              />
            </g>
          );
        })}
      </svg>

      {/* Well-Supported & Weakly-Supported Theme Badges anchored beside first source */}
      {gapSnapshot.themes.slice(0, 8).map((theme, idx) => {
        const anchorNodeId = theme.sourceIds.find(id => nodeById.has(id));
        const anchor = anchorNodeId ? nodeById.get(anchorNodeId) : null;
        const sx = anchor
          ? Math.round(anchor.xywh.x * viewport.zoom + viewport.translateX)
          : 28 + (idx % 3) * 210;
        const sy = anchor
          ? Math.round(
              (anchor.xywh.y + anchor.xywh.h) * viewport.zoom +
                viewport.translateY +
                8
            )
          : 82 + Math.floor(idx / 3) * 44;

        const isWell = theme.supportLevel === 'well_supported';
        return (
          <button
            key={`map-${theme.id}`}
            type="button"
            className={styles.gapMapPin}
            data-variant={isWell ? 'supported' : 'weak'}
            style={{ left: `${sx}px`, top: `${sy}px` }}
            onClick={e => {
              e.stopPropagation();
              onSelectGapItem?.('coverage', theme.id);
            }}
            title={theme.coverageLabel}
          >
            <span>{isWell ? '●' : '▲'}</span>
            <span>{theme.theme}</span>
            <span className={styles.clusterCountBadge}>
              {theme.sourceIds.length}
            </span>
          </button>
        );
      })}

      {/* Unexplored Gap & Research Question Pins anchored smoothly near source or margin */}
      {gapSnapshot.researchQuestions.slice(0, 5).map((q, idx) => {
        const anchorId = q.relatedSourceIds.find(id => nodeById.has(id));
        const anchor = anchorId ? nodeById.get(anchorId) : null;
        const sx = anchor
          ? Math.round(
              (anchor.xywh.x + anchor.xywh.w) * viewport.zoom +
                viewport.translateX -
                18
            )
          : 32;
        const sy = anchor
          ? Math.round(anchor.xywh.y * viewport.zoom + viewport.translateY - 16)
          : 190 + idx * 42;

        return (
          <button
            key={`map-q-${q.id}`}
            type="button"
            className={styles.gapMapPin}
            data-variant="question"
            style={{ left: `${sx}px`, top: `${sy}px` }}
            onClick={e => {
              e.stopPropagation();
              onSelectGapItem?.('questions', q.id);
            }}
            title={`AI-Suggested Question (${q.status}): ${q.editedQuestion ?? q.question}`}
          >
            <span>?</span>
            <span>{(q.editedQuestion ?? q.question).slice(0, 28)}…</span>
          </button>
        );
      })}
    </div>
  );
};
