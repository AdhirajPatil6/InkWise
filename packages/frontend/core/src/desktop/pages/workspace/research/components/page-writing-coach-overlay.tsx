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
import { PageWritingGapPanel } from './page-writing-gap-panel';

export interface PageWritingCoachOverlayProps {
  doc: Doc;
  editorContainer: AffineEditorContainer | null;
  onOpenSidebarCoach: () => void;
}

/**
 * Floating bottom-right HUD visible in Page View writing mode.
 * Watches edits and cursor movement live to surface missing Canvas materials
 * even when the right Research Sidebar is collapsed.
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

  // Attach live BlockSuite write watcher + cursor section tracker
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

  return (
    <div
      data-testid="page-writing-coach-overlay"
      style={{
        position: 'absolute',
        right: 20,
        bottom: 20,
        zIndex: 45,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        gap: 8,
        pointerEvents: 'none',
      }}
    >
      {expanded ? (
        <div
          style={{
            pointerEvents: 'auto',
            width: 376,
            maxHeight: '62vh',
            overflowY: 'auto',
            borderRadius: 12,
            border: '1px solid var(--affine-border-color)',
            background: 'var(--affine-background-overlay-panel-color)',
            boxShadow: '0 14px 36px rgba(15, 23, 42, 0.22)',
            padding: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 600 }}>
              Live Writing vs Canvas Check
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
                color: '#059669',
                fontWeight: 500,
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
        onMouseDown={e => e.preventDefault()}
        onClick={() => setExpanded(v => !v)}
        style={{
          pointerEvents: 'auto',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 7,
          height: 32,
          padding: '0 12px',
          borderRadius: 999,
          border: `1px solid ${
            hasActiveMatch
              ? 'rgba(99, 102, 241, 0.55)'
              : missingCount > 0
                ? 'rgba(245, 158, 11, 0.5)'
                : 'var(--affine-border-color)'
          }`,
          background: 'var(--affine-background-overlay-panel-color)',
          color: 'var(--affine-text-primary-color)',
          boxShadow: '0 6px 18px rgba(15, 23, 42, 0.14)',
          fontSize: 12,
          fontWeight: 500,
          cursor: 'pointer',
        }}
      >
        <ExperimentIcon
          style={{
            fontSize: 14,
            color: hasActiveMatch
              ? '#6366f1'
              : missingCount > 0
                ? '#d97706'
                : '#10b981',
          }}
        />
        <span>Canvas Coach</span>
        {snap.totalCanvasMaterials === 0 ? (
          <span style={{ opacity: 0.7, fontSize: 11 }}>No canvas notes</span>
        ) : missingCount > 0 ? (
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: hasActiveMatch ? '#6366f1' : '#d97706',
            }}
          >
            {missingCount} missing · {snap.coveragePercent}%
          </span>
        ) : (
          <span style={{ fontSize: 11, fontWeight: 600, color: '#10b981' }}>
            All {snap.totalCanvasMaterials} covered
          </span>
        )}
      </button>
    </div>
  );
};
