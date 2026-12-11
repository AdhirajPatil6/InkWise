import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import type { Doc } from '@affine/core/modules/doc';
import { PageWritingGapService } from '@affine/core/modules/knowledge-gap';
import { BlockSelection, TextSelection } from '@blocksuite/affine/std';
import { CloseIcon, ExperimentIcon } from '@blocksuite/icons/rc';
import { useLiveData, useServiceOptional } from '@toeverything/infra';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  captureSelectionSnapshot,
  type CursorPosition,
  type EditorSelectionSnapshot,
} from './page-mode-editor-helpers';
import * as styles from './page-writing-coach.css';
import { PageWritingGapPanel } from './page-writing-gap-panel';

export interface PageWritingCoachOverlayProps {
  doc: Doc;
  editorContainer: AffineEditorContainer | null;
  onOpenSidebarCoach: () => void;
}

/**
 * Floating bottom-right HUD visible in Page View writing mode (both Document Page Mode
 * and Writing Studio). Watches edits and cursor movement live to surface missing
 * Canvas materials even when the right sidebar is collapsed.
 */
export const PageWritingCoachOverlay = ({
  doc,
  editorContainer,
  onOpenSidebarCoach,
}: PageWritingCoachOverlayProps) => {
  const pageWritingGap = useServiceOptional(PageWritingGapService);
  const snap = useLiveData(
    pageWritingGap ? pageWritingGap.getSnapshot$(doc.id) : undefined
  );
  const [expanded, setExpanded] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const selectionSnapshotRef = useRef<EditorSelectionSnapshot | null>(null);
  const lastCursorRef = useRef<CursorPosition | null>(null);

  const getSnapshot = useCallback(
    () =>
      captureSelectionSnapshot(editorContainer) ??
      selectionSnapshotRef.current ??
      (lastCursorRef.current
        ? { selections: [], cursor: lastCursorRef.current }
        : null),
    [editorContainer]
  );

  const updateCursor = useCallback((pos: CursorPosition) => {
    lastCursorRef.current = pos;
    selectionSnapshotRef.current = {
      selections: selectionSnapshotRef.current?.selections ?? [],
      cursor: pos,
    };
  }, []);

  useEffect(() => {
    if (!pageWritingGap) return;
    const detach = pageWritingGap.attachPageWritingWatcher(doc);
    return () => {
      detach();
    };
  }, [doc, pageWritingGap]);

  useEffect(() => {
    if (!editorContainer?.std || !pageWritingGap) return;
    const onSelectionChange = () => {
      const s = captureSelectionSnapshot(editorContainer);
      if (s) {
        selectionSnapshotRef.current = s;
        if (s.cursor) lastCursorRef.current = s.cursor;
      }
      const sel = editorContainer.std?.selection;
      const textSel = sel?.find(TextSelection);
      const blockSel = sel?.find(BlockSelection);
      const activeId = textSel?.from.blockId ?? blockSel?.blockId;
      if (activeId) {
        pageWritingGap.setActiveBlock(doc.id, activeId);
        pageWritingGap.analyzePageWriting(doc);
      }
    };
    const sub =
      editorContainer.std.selection.slots.changed.subscribe(onSelectionChange);
    return () => sub.unsubscribe();
  }, [doc, editorContainer, pageWritingGap]);

  useEffect(() => {
    if (!statusToast) return;
    const t = setTimeout(() => setStatusToast(null), 2600);
    return () => clearTimeout(t);
  }, [statusToast]);

  if (!pageWritingGap || !snap) return null;

  const missingCount = snap.missingCount + snap.partialCount;
  const hasActiveMatch = snap.suggestions.some(
    s =>
      (s.status === 'missing' || s.status === 'partial') &&
      s.matchesActiveSection
  );

  const accentColor = hasActiveMatch
    ? '#818cf8'
    : missingCount > 0
      ? '#f59e0b'
      : '#10b981';

  return (
    <div
      data-testid="page-writing-coach-overlay"
      className={styles.overlayContainer}
    >
      {expanded ? (
        <div className={styles.overlayPopover}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 700 }}>
              Live Writing vs. Canvas Check
            </span>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-label="Close Canvas Writing Coach"
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--affine-text-secondary-color)',
                cursor: 'pointer',
                padding: 2,
                display: 'inline-flex',
              }}
            >
              <CloseIcon style={{ fontSize: 15 }} />
            </button>
          </div>
          {statusToast ? (
            <div
              style={{
                fontSize: 11.5,
                padding: '6px 8px',
                borderRadius: 6,
                background: 'rgba(16, 185, 129, 0.14)',
                color: '#10b981',
                fontWeight: 600,
              }}
            >
              {statusToast}
            </div>
          ) : null}
          <PageWritingGapPanel
            doc={doc}
            editorContainer={editorContainer}
            getSnapshot={getSnapshot}
            onCursorMoved={updateCursor}
            onInserted={msg => setStatusToast(msg)}
            compact
            onExpandToSidebar={() => {
              setExpanded(false);
              onOpenSidebarCoach();
            }}
          />
        </div>
      ) : null}

      <button
        type="button"
        data-testid="page-writing-coach-pill"
        className={styles.overlayPill}
        onMouseDown={e => e.preventDefault()}
        onClick={() => setExpanded(v => !v)}
        style={{
          borderColor:
            hasActiveMatch || missingCount > 0
              ? accentColor
              : 'var(--affine-border-color)',
        }}
      >
        <span
          className={styles.statusDot}
          style={{ background: accentColor }}
        />
        <ExperimentIcon style={{ fontSize: 14, color: accentColor }} />
        <span>Canvas Coach</span>
        {snap.totalCanvasMaterials === 0 ? (
          <span style={{ opacity: 0.65, fontSize: 11 }}>No canvas notes</span>
        ) : missingCount > 0 ? (
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: accentColor,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {missingCount} missing · {snap.coveragePercent}%
          </span>
        ) : (
          <span style={{ fontSize: 11, fontWeight: 700, color: '#10b981' }}>
            All {snap.totalCanvasMaterials} covered
          </span>
        )}
      </button>
    </div>
  );
};
