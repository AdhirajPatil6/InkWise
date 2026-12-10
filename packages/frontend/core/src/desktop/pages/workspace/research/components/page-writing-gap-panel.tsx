import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import type { Doc } from '@affine/core/modules/doc';
import {
  type CanvasMaterialKind,
  type PageCanvasSourceMode,
  type PageMissingMaterialSuggestion,
  PageWritingGapService,
} from '@affine/core/modules/knowledge-gap';
import { WorkbenchService } from '@affine/core/modules/workbench';
import {
  AiOutlineIcon,
  FrameIcon,
  PlusIcon,
  ResetIcon,
} from '@blocksuite/icons/rc';
import {
  useLiveData,
  useService,
  useServiceOptional,
} from '@toeverything/infra';
import { useCallback, useState } from 'react';

import {
  type CursorPosition,
  type EditorSelectionSnapshot,
  insertSurfaceRefAtCursor,
  insertTextAtCursor,
  insertWorkspaceCanvasDocAtCursor,
} from './page-mode-editor-helpers';
import * as styles from './page-mode-research.css';

const KIND_LABELS: Record<CanvasMaterialKind, string> = {
  canvas_note: 'Canvas Note',
  shape: 'Canvas Shape',
  frame: 'Frame',
  mindmap: 'Mind Map',
  edgeless_text: 'Canvas Text',
  linked_doc: 'Linked Doc',
  image: 'Canvas Image',
  bookmark: 'Bookmark',
  bin_snippet: 'Research Bin',
};

export interface PageWritingGapPanelProps {
  doc: Doc | null;
  editorContainer: AffineEditorContainer | null;
  getSnapshot?: () => EditorSelectionSnapshot | null;
  onCursorMoved?: (pos: CursorPosition) => void;
  onInserted?: (message: string) => void;
  compact?: boolean;
  onExpandToSidebar?: () => void;
}

/**
 * Live Page-Mode Canvas Coverage & Writing Coach panel:
 * tells the author what is missing from what they are currently writing
 * and lets them insert grounded content, citations, or visual diagrams
 * directly from their Edgeless Canvas materials at the cursor.
 */
export const PageWritingGapPanel = ({
  doc,
  editorContainer,
  getSnapshot,
  onCursorMoved,
  onInserted,
  compact = false,
  onExpandToSidebar,
}: PageWritingGapPanelProps) => {
  const pageWritingGap = useServiceOptional(PageWritingGapService);
  const workbench = useService(WorkbenchService).workbench;
  const snap = useLiveData(
    pageWritingGap && doc ? pageWritingGap.getSnapshot$(doc.id) : undefined
  );
  const [aiBusyId, setAiBusyId] = useState<string | null>(null);
  const [showCovered, setShowCovered] = useState(false);

  const handleInsertText = useCallback(
    (text: string, label: string) => {
      insertTextAtCursor(
        editorContainer,
        text,
        getSnapshot ? getSnapshot() : null,
        onCursorMoved
      );
      onInserted?.(`Added "${label}" from canvas into draft.`);
      if (pageWritingGap && doc) {
        setTimeout(() => pageWritingGap.analyzePageWriting(doc), 120);
      }
    },
    [
      doc,
      editorContainer,
      getSnapshot,
      onCursorMoved,
      onInserted,
      pageWritingGap,
    ]
  );

  const handleEmbedVisual = useCallback(
    (item: PageMissingMaterialSuggestion) => {
      if (!item.material.blockId || !item.material.surfaceRefFlavour) return;
      const ok = insertSurfaceRefAtCursor(
        editorContainer,
        item.material.blockId,
        item.material.surfaceRefFlavour,
        getSnapshot ? getSnapshot() : null,
        onCursorMoved
      );
      if (ok) {
        onInserted?.(`Embedded visual "${item.material.title}" from canvas.`);
        if (pageWritingGap && doc) {
          setTimeout(() => pageWritingGap.analyzePageWriting(doc), 120);
        }
      }
    },
    [
      doc,
      editorContainer,
      getSnapshot,
      onCursorMoved,
      onInserted,
      pageWritingGap,
    ]
  );

  const handleEmbedCanvasDoc = useCallback(
    (item: PageMissingMaterialSuggestion) => {
      if (!item.material.sourceDocId) return;
      const ok = insertWorkspaceCanvasDocAtCursor(
        editorContainer,
        item.material.sourceDocId,
        getSnapshot ? getSnapshot() : null,
        onCursorMoved
      );
      if (ok) {
        onInserted?.(
          `Embedded canvas board "${item.material.sourceDocTitle}" at cursor.`
        );
        if (pageWritingGap && doc) {
          setTimeout(() => pageWritingGap.analyzePageWriting(doc), 120);
        }
      }
    },
    [
      doc,
      editorContainer,
      getSnapshot,
      onCursorMoved,
      onInserted,
      pageWritingGap,
    ]
  );

  const handleSynthesize = useCallback(
    async (item: PageMissingMaterialSuggestion) => {
      if (!pageWritingGap || !doc) return;
      setAiBusyId(item.id);
      try {
        await pageWritingGap.synthesizeSuggestion(doc, item.id);
      } finally {
        setAiBusyId(null);
      }
    },
    [doc, pageWritingGap]
  );

  if (!pageWritingGap || !doc || !snap) {
    return (
      <div className={styles.cardBox}>
        <div className={styles.mutedText}>
          Canvas Writing Coach is initializing for this document...
        </div>
      </div>
    );
  }

  const actionable = snap.suggestions.filter(
    s => s.status === 'missing' || s.status === 'partial'
  );
  const covered = snap.suggestions.filter(s => s.status === 'covered');
  const dismissed = snap.suggestions.filter(s => s.status === 'dismissed');
  const displayedActionable = compact ? actionable.slice(0, 4) : actionable;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Coverage Header & Source Scope */}
      <div className={styles.cardBox}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 6,
          }}
        >
          <strong style={{ fontSize: 12.5 }}>Canvas Writing Coach</strong>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button
              type="button"
              className={styles.secondaryBtn}
              style={{ padding: '3px 7px', fontSize: 11 }}
              onClick={() => pageWritingGap.analyzePageWriting(doc)}
              title="Re-scan draft against canvas materials"
            >
              <ResetIcon style={{ fontSize: 12 }} /> Refresh
            </button>
            {compact && onExpandToSidebar ? (
              <button
                type="button"
                className={styles.secondaryBtn}
                style={{ padding: '3px 7px', fontSize: 11 }}
                onClick={onExpandToSidebar}
              >
                Full Panel
              </button>
            ) : null}
          </div>
        </div>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <span className={styles.mutedText} style={{ fontSize: 11 }}>
            Compare writing against canvas source:
          </span>
          <select
            className={styles.inputControl}
            style={{ fontSize: 11.5, padding: '4px 6px' }}
            value={
              snap.sourceMode === 'specific_canvas_doc' &&
              snap.targetCanvasDocId
                ? `doc:${snap.targetCanvasDocId}`
                : snap.sourceMode
            }
            onChange={e => {
              const val = e.target.value;
              if (val.startsWith('doc:')) {
                pageWritingGap.setSourceMode(
                  doc.id,
                  'specific_canvas_doc',
                  val.slice(4)
                );
              } else {
                pageWritingGap.setSourceMode(
                  doc.id,
                  val as PageCanvasSourceMode
                );
              }
              pageWritingGap.analyzePageWriting(doc);
            }}
          >
            <option value="all_workspace_canvas">
              All Workspace Canvas + Research Bin
            </option>
            <option value="current_doc_canvas">
              Only This Doc&apos;s Edgeless Canvas
            </option>
            {snap.availableCanvasDocs.map(c => (
              <option key={c.id} value={`doc:${c.id}`}>
                Board: {c.title}
              </option>
            ))}
          </select>
        </label>

        {snap.totalCanvasMaterials === 0 ? (
          <div className={styles.mutedText} style={{ fontSize: 11.5 }}>
            No canvas materials found yet in this scope. Add notes, shapes, mind
            maps, or frames in Edgeless Canvas (or clip snippets to Research
            Bin) — they will appear here live as you write.
          </div>
        ) : (
          <>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 11.5,
              }}
            >
              <span>
                <strong>{snap.coveredCount}</strong> /{' '}
                {snap.totalCanvasMaterials} covered ({snap.coveragePercent}%)
              </span>
              <span
                style={{
                  color: snap.missingCount > 0 ? '#d97706' : '#10b981',
                  fontWeight: 600,
                }}
              >
                {snap.missingCount} missing · {snap.partialCount} partial
              </span>
            </div>
            <div
              style={{
                height: 6,
                borderRadius: 999,
                background: 'var(--affine-hover-color)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${snap.coveragePercent}%`,
                  height: '100%',
                  background:
                    snap.coveragePercent >= 75
                      ? '#10b981'
                      : snap.coveragePercent >= 40
                        ? '#3b82f6'
                        : '#f59e0b',
                  transition: 'width 0.25s ease',
                }}
              />
            </div>
            {snap.draft.activeSectionHeading ? (
              <div className={styles.mutedText} style={{ fontSize: 11 }}>
                Writing in: <strong>{snap.draft.activeSectionHeading}</strong>
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* Missing & Should Be Added From Canvas */}
      {displayedActionable.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className={styles.sectionLabel}>
            Missing From Writing — Add From Canvas ({actionable.length})
          </div>
          {displayedActionable.map(item => (
            <div
              key={item.id}
              className={styles.itemRowCard}
              style={{
                borderLeft: item.matchesActiveSection
                  ? '3px solid #6366f1'
                  : item.status === 'missing'
                    ? '3px solid #f59e0b'
                    : '3px solid #38bdf8',
                gap: 6,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                  {item.material.title}
                </span>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {item.matchesActiveSection ? (
                    <span
                      className={styles.daKeywordChip}
                      style={{
                        background: 'rgba(99,102,241,0.16)',
                        color: '#6366f1',
                        fontWeight: 600,
                      }}
                    >
                      Fits current section
                    </span>
                  ) : null}
                  <span className={styles.daKeywordChip}>
                    {KIND_LABELS[item.material.kind]}
                  </span>
                </div>
              </div>

              <div className={styles.mutedText} style={{ fontSize: 11 }}>
                Source: {item.material.sourceDocTitle} · Coverage:{' '}
                {Math.round(item.coverageRatio * 100)}%
              </div>

              <div style={{ fontSize: 12, lineHeight: 1.45 }}>
                <strong>What&apos;s missing:</strong> {item.reasonMissing}
              </div>

              {item.missingTerms.length > 0 ? (
                <div className={styles.daChipRow}>
                  {item.missingTerms.slice(0, 5).map(term => (
                    <span key={term} className={styles.daKeywordChip}>
                      + {term}
                    </span>
                  ))}
                </div>
              ) : null}

              <div
                className={styles.daQuoteCard}
                style={{ fontSize: 11.5, maxHeight: 110 }}
              >
                <strong>Should add: </strong>
                {item.aiSynthesizedText ?? item.readyToInsertText}
              </div>

              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  style={{ padding: '4px 8px', fontSize: 11.5 }}
                  onMouseDown={e => e.preventDefault()}
                  onClick={() =>
                    handleInsertText(
                      item.aiSynthesizedText ?? item.readyToInsertText,
                      item.material.title
                    )
                  }
                >
                  <PlusIcon style={{ fontSize: 12 }} /> Insert at Cursor
                </button>

                {item.canEmbedVisual ? (
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    style={{ padding: '4px 8px', fontSize: 11 }}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => handleEmbedVisual(item)}
                  >
                    <FrameIcon style={{ fontSize: 12 }} /> Embed Diagram
                  </button>
                ) : null}

                {item.canEmbedCanvasDoc ? (
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    style={{ padding: '4px 8px', fontSize: 11 }}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => handleEmbedCanvasDoc(item)}
                  >
                    Embed Board
                  </button>
                ) : null}

                {!compact ? (
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    style={{ padding: '4px 8px', fontSize: 11 }}
                    disabled={aiBusyId === item.id}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => void handleSynthesize(item)}
                  >
                    <AiOutlineIcon style={{ fontSize: 12 }} />{' '}
                    {aiBusyId === item.id ? 'Drafting...' : 'Draft Bridge'}
                  </button>
                ) : null}

                {!item.material.isFromCurrentDoc &&
                item.material.kind !== 'bin_snippet' &&
                item.material.sourceDocId ? (
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    style={{ padding: '4px 7px', fontSize: 11 }}
                    onClick={() =>
                      workbench.open(`/${item.material.sourceDocId}`)
                    }
                  >
                    Open Source
                  </button>
                ) : null}

                <button
                  type="button"
                  className={styles.secondaryBtn}
                  style={{ padding: '4px 7px', fontSize: 11 }}
                  onClick={() => pageWritingGap.dismissSuggestion(doc, item.id)}
                >
                  Dismiss
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : snap.totalCanvasMaterials > 0 ? (
        <div className={styles.badgeSuccess}>
          All active canvas materials are represented in your draft!
        </div>
      ) : null}

      {/* Methodologies, Caveats & Conflicts to Reconcile */}
      {snap.facetReminders.length > 0 && !compact ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className={styles.sectionLabel}>
            Evidence Gaps & Conflicts to Address ({snap.facetReminders.length})
          </div>
          {snap.facetReminders.map(rem => (
            <div key={rem.id} className={styles.itemRowCard}>
              <div style={{ fontSize: 12, fontWeight: 600 }}>{rem.title}</div>
              <div className={styles.mutedText} style={{ fontSize: 11.5 }}>
                {rem.detail}
              </div>
              <div>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  style={{ padding: '4px 8px', fontSize: 11 }}
                  onMouseDown={e => e.preventDefault()}
                  onClick={() =>
                    handleInsertText(rem.suggestedAdditionText, rem.title)
                  }
                >
                  <PlusIcon style={{ fontSize: 12 }} /> Add to Draft
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* Already Covered / Dismissed Accordion */}
      {!compact && (covered.length > 0 || dismissed.length > 0) ? (
        <div className={styles.cardBox}>
          <button
            type="button"
            className={styles.daSectionHeader}
            onClick={() => setShowCovered(v => !v)}
          >
            <span>
              Covered ({covered.length}) &amp; Dismissed ({dismissed.length})
            </span>
            <span style={{ fontSize: 11 }}>
              {showCovered ? 'Hide' : 'Show'}
            </span>
          </button>
          {showCovered ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {covered.map(item => (
                <div
                  key={item.id}
                  style={{
                    fontSize: 11.5,
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 6,
                    padding: '4px 0',
                    borderTop: '1px solid var(--affine-border-color)',
                  }}
                >
                  <span>✓ {item.material.title}</span>
                  <span className={styles.mutedText}>
                    {Math.round(item.coverageRatio * 100)}%
                  </span>
                </div>
              ))}
              {dismissed.map(item => (
                <div
                  key={item.id}
                  style={{
                    fontSize: 11.5,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 0',
                    borderTop: '1px solid var(--affine-border-color)',
                  }}
                >
                  <span className={styles.mutedText}>
                    Dismissed: {item.material.title}
                  </span>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    style={{ padding: '2px 6px', fontSize: 10.5 }}
                    onClick={() =>
                      pageWritingGap.restoreSuggestion(doc, item.id)
                    }
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
