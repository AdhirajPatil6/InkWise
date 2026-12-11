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
  ExperimentIcon,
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
import * as baseStyles from './page-mode-research.css';
import * as styles from './page-writing-coach.css';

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

type CoachSubTab = 'missing' | 'facets' | 'covered';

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
  const [subTab, setSubTab] = useState<CoachSubTab>('missing');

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
      <div className={styles.telemetryCard}>
        <div className={baseStyles.mutedText}>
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

  const meterColor =
    snap.coveragePercent >= 75
      ? '#10b981'
      : snap.coveragePercent >= 40
        ? '#1e96eb'
        : '#f59e0b';

  return (
    <div className={styles.coachRoot}>
      {/* Telemetry & Source Scope Header */}
      <div className={styles.telemetryCard}>
        <div className={styles.telemetryHeader}>
          <div className={styles.telemetryTitleGroup}>
            <span className={styles.telemetryIcon}>
              <ExperimentIcon style={{ fontSize: 14 }} />
            </span>
            <strong style={{ fontSize: 12.5, letterSpacing: '-0.01em' }}>
              Canvas Writing Coach
            </strong>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button
              type="button"
              className={baseStyles.secondaryBtn}
              style={{ padding: '3px 7px', fontSize: 11 }}
              onClick={() => pageWritingGap.analyzePageWriting(doc)}
              title="Re-scan draft against canvas materials"
            >
              <ResetIcon style={{ fontSize: 12 }} /> Refresh
            </button>
            {compact && onExpandToSidebar ? (
              <button
                type="button"
                className={baseStyles.secondaryBtn}
                style={{ padding: '3px 8px', fontSize: 11 }}
                onClick={onExpandToSidebar}
              >
                Full Panel
              </button>
            ) : null}
          </div>
        </div>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <span className={baseStyles.mutedText} style={{ fontSize: 11 }}>
            Compare writing against canvas source:
          </span>
          <select
            className={baseStyles.inputControl}
            style={{ fontSize: 11.5, padding: '4px 7px' }}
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
          <div className={baseStyles.mutedText} style={{ fontSize: 11.5 }}>
            No canvas materials found yet in this scope. Add notes, shapes, mind
            maps, or frames in Edgeless Canvas (or clip snippets to Research
            Bin) — they will appear here live as you write.
          </div>
        ) : (
          <>
            <div className={styles.telemetryStatsRow}>
              <span>
                <strong>{snap.coveredCount}</strong> /{' '}
                {snap.totalCanvasMaterials} covered ({snap.coveragePercent}%)
              </span>
              <span
                style={{
                  color: snap.missingCount > 0 ? '#f59e0b' : '#10b981',
                  fontWeight: 700,
                }}
              >
                {snap.missingCount} missing · {snap.partialCount} partial
              </span>
            </div>
            <div className={styles.meterTrack}>
              <div
                className={styles.meterFill}
                style={{
                  width: `${snap.coveragePercent}%`,
                  background: meterColor,
                }}
              />
            </div>
            {snap.draft.activeSectionHeading ? (
              <div className={styles.activeSectionPill}>
                <span>Active section:</span>
                <strong style={{ color: 'var(--affine-text-primary-color)' }}>
                  {snap.draft.activeSectionHeading}
                </strong>
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* Sub-navigation when inside full sidebar */}
      {!compact && snap.totalCanvasMaterials > 0 ? (
        <div className={styles.coachTabBar} role="tablist">
          <button
            type="button"
            className={styles.coachTabBtn}
            data-active={subTab === 'missing'}
            onClick={() => setSubTab('missing')}
          >
            Missing ({actionable.length})
          </button>
          <button
            type="button"
            className={styles.coachTabBtn}
            data-active={subTab === 'facets'}
            onClick={() => setSubTab('facets')}
          >
            Evidence ({snap.facetReminders.length})
          </button>
          <button
            type="button"
            className={styles.coachTabBtn}
            data-active={subTab === 'covered'}
            onClick={() => setSubTab('covered')}
          >
            Covered ({covered.length + dismissed.length})
          </button>
        </div>
      ) : null}

      {/* Missing & Ready-to-Add Cards */}
      {(compact || subTab === 'missing') &&
        (displayedActionable.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className={baseStyles.sectionLabel}>
              Missing From Writing — Add From Canvas ({actionable.length})
            </div>
            {displayedActionable.map(item => {
              const borderAccent = item.matchesActiveSection
                ? '#6366f1'
                : item.status === 'missing'
                  ? '#f59e0b'
                  : '#0ea5e9';
              return (
                <div
                  key={item.id}
                  className={styles.suggestionCard}
                  style={{ borderLeftColor: borderAccent }}
                >
                  <div className={styles.cardHeaderRow}>
                    <span className={styles.cardTitle}>
                      {item.material.title}
                    </span>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {item.matchesActiveSection ? (
                        <span className={styles.fitsBadge}>
                          Fits current section
                        </span>
                      ) : null}
                      <span className={styles.pillBadge}>
                        {KIND_LABELS[item.material.kind]}
                      </span>
                    </div>
                  </div>

                  <div
                    className={baseStyles.mutedText}
                    style={{ fontSize: 11 }}
                  >
                    Source: {item.material.sourceDocTitle} · Coverage:{' '}
                    {Math.round(item.coverageRatio * 100)}%
                  </div>

                  <div className={styles.missingZone}>
                    <strong
                      style={{ color: 'var(--affine-text-primary-color)' }}
                    >
                      What&apos;s missing:
                    </strong>{' '}
                    {item.reasonMissing}
                  </div>

                  {item.missingTerms.length > 0 ? (
                    <div className={styles.termChipRow}>
                      {item.missingTerms.slice(0, 5).map(term => (
                        <span key={term} className={styles.termChip}>
                          + {term}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <div className={styles.additionPreviewBox}>
                    <strong>Should add: </strong>
                    {item.aiSynthesizedText ?? item.readyToInsertText}
                  </div>

                  <div className={styles.actionRow}>
                    <button
                      type="button"
                      className={baseStyles.primaryBtn}
                      style={{ padding: '4px 9px', fontSize: 11.5 }}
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
                        className={baseStyles.secondaryBtn}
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
                        className={baseStyles.secondaryBtn}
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
                        className={baseStyles.secondaryBtn}
                        style={{ padding: '4px 8px', fontSize: 11 }}
                        disabled={aiBusyId === item.id}
                        onMouseDown={e => e.preventDefault()}
                        onClick={() => {
                          handleSynthesize(item).catch(() => undefined);
                        }}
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
                        className={baseStyles.secondaryBtn}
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
                      className={baseStyles.secondaryBtn}
                      style={{ padding: '4px 7px', fontSize: 11 }}
                      onClick={() =>
                        pageWritingGap.dismissSuggestion(doc, item.id)
                      }
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : snap.totalCanvasMaterials > 0 ? (
          <div className={baseStyles.badgeSuccess}>
            All active canvas materials are represented in your draft!
          </div>
        ) : null)}

      {/* Evidence Gaps & Conflicts */}
      {!compact && subTab === 'facets' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {snap.facetReminders.length === 0 ? (
            <div className={styles.telemetryCard}>
              <div className={baseStyles.mutedText}>
                No unaddressed methodology, limitation, or conflict reminders
                for this draft.
              </div>
            </div>
          ) : (
            snap.facetReminders.map(rem => (
              <div
                key={rem.id}
                className={styles.suggestionCard}
                style={{
                  borderLeftColor:
                    rem.category === 'conflict' ? '#ef4444' : '#f59e0b',
                }}
              >
                <div className={styles.cardTitle}>{rem.title}</div>
                <div className={styles.missingZone}>{rem.detail}</div>
                <div className={styles.additionPreviewBox}>
                  {rem.suggestedAdditionText}
                </div>
                <div className={styles.actionRow}>
                  <button
                    type="button"
                    className={baseStyles.primaryBtn}
                    style={{ padding: '4px 9px', fontSize: 11 }}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() =>
                      handleInsertText(rem.suggestedAdditionText, rem.title)
                    }
                  >
                    <PlusIcon style={{ fontSize: 12 }} /> Add to Draft
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Already Covered & Dismissed */}
      {!compact && subTab === 'covered' && (
        <div className={styles.telemetryCard}>
          {covered.length === 0 && dismissed.length === 0 ? (
            <div className={baseStyles.mutedText}>
              No canvas materials marked covered or dismissed yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {covered.map(item => (
                <div
                  key={item.id}
                  style={{
                    fontSize: 11.5,
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 6,
                    padding: '5px 0',
                    borderBottom: '1px solid var(--affine-border-color)',
                  }}
                >
                  <span>✓ {item.material.title}</span>
                  <span style={{ color: '#10b981', fontWeight: 600 }}>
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
                    padding: '5px 0',
                    borderBottom: '1px solid var(--affine-border-color)',
                  }}
                >
                  <span className={baseStyles.mutedText}>
                    Dismissed: {item.material.title}
                  </span>
                  <button
                    type="button"
                    className={baseStyles.secondaryBtn}
                    style={{ padding: '2px 7px', fontSize: 10.5 }}
                    onClick={() =>
                      pageWritingGap.restoreSuggestion(doc, item.id)
                    }
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
