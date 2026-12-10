import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import type { Doc } from '@affine/core/modules/doc';
import { type IdeaGardenDocSnapshot } from '@affine/core/modules/idea-intelligence';
import {
  type ContradictionReviewStatus,
  type GapFeedbackStatus,
  KnowledgeGapService,
  type ResearchScopeSelection,
  type ResearchScopeType,
} from '@affine/core/modules/knowledge-gap';
import { ResearchService } from '@affine/core/modules/research';
import { WorkbenchService } from '@affine/core/modules/workbench';
import { Bound } from '@blocksuite/global/gfx';
import { GfxControllerIdentifier } from '@blocksuite/std/gfx';
import {
  useLiveData,
  useService,
  useServiceOptional,
} from '@toeverything/infra';
import { useEffect, useMemo, useState } from 'react';

import * as styles from './idea-garden.css';

export interface KnowledgeGapPanelProps {
  scopeKey: string;
  doc?: Doc | null;
  editorContainer?: AffineEditorContainer | null;
  gardenSnapshot?: IdeaGardenDocSnapshot | null;
  initialScopeType?: ResearchScopeType;
  initialProjectId?: string;
  focusedItem?: {
    tab: 'coverage' | 'contradictions' | 'questions';
    itemId: string;
  } | null;
  onClose?: () => void;
}

const SCOPE_LABELS: Record<ResearchScopeType, string> = {
  entire_canvas: 'Entire Research Canvas',
  selected_canvas_objects: 'Selected Canvas Objects',
  research_bin_snippets: 'Selected Research Bin Snippets',
  paper_collection: 'Paper Collection / Project',
  literature_matrix: 'Literature Review Matrix',
};

const GAP_STATUS_LABELS: Record<GapFeedbackStatus, string> = {
  relevant: 'Relevant',
  under_investigation: 'Under Investigation',
  addressed: 'Already Addressed',
  irrelevant: 'Irrelevant',
};

export const KnowledgeGapPanel = ({
  scopeKey,
  doc,
  editorContainer,
  gardenSnapshot,
  initialScopeType = 'entire_canvas',
  initialProjectId,
  focusedItem,
  onClose,
}: KnowledgeGapPanelProps) => {
  const gapService = useService(KnowledgeGapService);
  const researchService = useServiceOptional(ResearchService);
  const workbenchService = useServiceOptional(WorkbenchService);

  const snapshot = useLiveData(gapService.getSnapshot$(scopeKey));
  const binSnippets = useLiveData(gapService.binSnippets$);
  const papers = useLiveData(researchService?.papers$) ?? [];
  const projects = useLiveData(researchService?.projects$) ?? [];
  const litEntries = useLiveData(researchService?.literatureEntries$) ?? [];

  const [tab, setTab] = useState<
    'coverage' | 'contradictions' | 'questions' | 'bin'
  >(focusedItem?.tab ?? 'coverage');
  const [scopeType, setScopeType] =
    useState<ResearchScopeType>(initialScopeType);
  const [selectedCanvasIds, setSelectedCanvasIds] = useState<string[]>([]);
  const [selectedSnippetIds, setSelectedSnippetIds] = useState<string[]>([]);
  const [selectedPaperIds, setSelectedPaperIds] = useState<string[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    initialProjectId ?? ''
  );
  const [selectedMatrixIds, setSelectedMatrixIds] = useState<string[]>([]);
  const [editingQId, setEditingQId] = useState<string | null>(null);
  const [questionDraft, setQuestionDraft] = useState('');
  const [externalQuery, setExternalQuery] = useState('');
  const [externalBusy, setExternalBusy] = useState(false);

  useEffect(() => {
    void gapService.initialize(scopeKey);
  }, [gapService, scopeKey]);

  useEffect(() => {
    if (focusedItem) {
      setTab(focusedItem.tab);
    }
  }, [focusedItem]);

  useEffect(() => {
    const preselected = gardenSnapshot?.selectedNodeId
      ? [gardenSnapshot.selectedNodeId]
      : [];
    if (
      scopeType === 'selected_canvas_objects' &&
      selectedCanvasIds.length === 0 &&
      preselected.length > 0
    ) {
      setSelectedCanvasIds(preselected);
    }
  }, [gardenSnapshot?.selectedNodeId, scopeType, selectedCanvasIds.length]);

  const activeScope: ResearchScopeSelection = useMemo(
    () => ({
      scopeType,
      canvasDocId: doc?.id ?? scopeKey,
      selectedCanvasNodeIds: selectedCanvasIds,
      selectedSnippetIds,
      paperIds: selectedPaperIds.length > 0 ? selectedPaperIds : undefined,
      projectId: selectedProjectId || undefined,
      literatureEntryIds:
        selectedMatrixIds.length > 0 ? selectedMatrixIds : undefined,
    }),
    [
      doc?.id,
      scopeKey,
      scopeType,
      selectedCanvasIds,
      selectedMatrixIds,
      selectedPaperIds,
      selectedProjectId,
      selectedSnippetIds,
    ]
  );

  // Continuous analysis change watcher
  useEffect(() => {
    if (snapshot.version === 0) return;
    void gapService.checkForCollectionChanges(scopeKey, activeScope, doc);
  }, [
    activeScope,
    binSnippets.length,
    doc,
    gapService,
    gardenSnapshot?.nodes.length,
    litEntries.length,
    papers.length,
    scopeKey,
    snapshot.version,
  ]);

  const handleRunDetection = () => {
    void gapService.runAnalysis(scopeKey, activeScope, doc);
  };

  const handleOpenSource = (src: {
    sourceId: string;
    docId?: string;
    paperId?: string;
  }) => {
    const sourceObj = snapshot.sources.find(s => s.id === src.sourceId);
    const paperId = src.paperId ?? sourceObj?.paperId;
    const docId = src.docId ?? sourceObj?.docId;

    if (paperId && workbenchService?.workbench) {
      workbenchService.workbench.open(`/research/reader/${paperId}`);
      return;
    }
    if (docId && docId !== doc?.id && workbenchService?.workbench) {
      workbenchService.workbench.openDoc(docId);
      return;
    }
    const canvasNode = gardenSnapshot?.nodes.find(n => n.id === src.sourceId);
    const gfx = editorContainer?.std?.get(GfxControllerIdentifier);
    if (canvasNode && gfx) {
      gfx.viewport.setViewportByBound(
        new Bound(
          canvasNode.xywh.x - 140,
          canvasNode.xywh.y - 140,
          canvasNode.xywh.w + 280,
          canvasNode.xywh.h + 280
        ),
        [48, 48, 48, 48],
        true
      );
    }
  };

  const handleConnectToSelectedNode = async (
    gapId: string,
    gapTitle: string,
    gapBody: string
  ) => {
    if (!doc) return;
    const targetNodeId =
      gardenSnapshot?.selectedNodeId ?? gardenSnapshot?.nodes[0]?.id;
    if (!targetNodeId) return;
    await gapService.connectGapToCanvasObject(doc, {
      gapId,
      gapTitle,
      gapBody,
      targetCanvasNodeId: targetNodeId,
    });
  };

  const handleSearchExternal = async () => {
    const q =
      externalQuery.trim() ||
      snapshot.themes
        .filter(t => t.supportLevel === 'weakly_supported')
        .slice(0, 2)
        .map(t => t.theme)
        .join(' ') ||
      snapshot.themes[0]?.theme ||
      '';
    if (!q) return;
    setExternalBusy(true);
    try {
      await gapService.searchExternalLiterature(scopeKey, q);
    } finally {
      setExternalBusy(false);
    }
  };

  const toggleId = (
    list: string[],
    id: string,
    setter: (next: string[]) => void
  ) => {
    if (list.includes(id)) setter(list.filter(x => x !== id));
    else setter([...list, id]);
  };

  return (
    <aside
      className={styles.gapPanel}
      data-testid="knowledge-gap-panel"
      aria-label="Knowledge Gap Detector and Research Intelligence"
    >
      <div className={styles.panelHeader}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <strong style={{ fontSize: 14 }}>Knowledge Gap Detector</strong>
          <span
            style={{
              fontSize: 11,
              color: 'var(--affine-text-secondary-color)',
            }}
          >
            {snapshot.version > 0
              ? `v${snapshot.version} • ${snapshot.metrics.documentsAnalyzed} sources · ${snapshot.metrics.snippetsAnalyzed} snippets`
              : 'Evidence-grounded gap & contradiction detection'}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          {doc && snapshot.version > 0 && (
            <button
              type="button"
              className={styles.subtleActionBtn}
              data-active={snapshot.gapMapEnabled}
              onClick={() => gapService.toggleGapMap(scopeKey)}
              title="Toggle Research Gap Map pins and contradiction arcs on canvas"
            >
              Gap Map
            </button>
          )}
          {onClose && (
            <button
              type="button"
              className={styles.clusterActionIconBtn}
              onClick={onClose}
              title="Close Knowledge Gap Detector"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* 1. Explicit Research Scope Selector */}
      <div
        style={{
          padding: '10px 14px',
          borderBottom: '1px solid var(--affine-border-color)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <select
            aria-label="Research analysis scope"
            value={scopeType}
            onChange={e => setScopeType(e.target.value as ResearchScopeType)}
            className={styles.filterSelect}
            style={{ flex: 1 }}
          >
            {Object.entries(SCOPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <button
            type="button"
            className={styles.primaryActionBtn}
            disabled={snapshot.isAnalyzing}
            onClick={handleRunDetection}
          >
            {snapshot.isAnalyzing
              ? 'Analyzing…'
              : snapshot.version > 0
                ? 'Refresh Analysis'
                : 'Analyze Gaps'}
          </button>
        </div>

        {/* Scope-specific explicit selection checklist (no silent inclusions) */}
        {scopeType === 'selected_canvas_objects' && gardenSnapshot && (
          <div className={styles.scopeChecklist}>
            {gardenSnapshot.nodes.map(n => (
              <label key={n.id} className={styles.scopeCheckItem}>
                <input
                  type="checkbox"
                  checked={selectedCanvasIds.includes(n.id)}
                  onChange={() =>
                    toggleId(selectedCanvasIds, n.id, setSelectedCanvasIds)
                  }
                />
                <span>{n.title}</span>
              </label>
            ))}
          </div>
        )}

        {scopeType === 'research_bin_snippets' && (
          <div className={styles.scopeChecklist}>
            {binSnippets.length === 0 ? (
              <span
                style={{
                  fontSize: 11,
                  color: 'var(--affine-text-secondary-color)',
                }}
              >
                Research Bin is empty. Save snippets from PDF Reader or Canvas
                Selection.
              </span>
            ) : (
              binSnippets.map(s => (
                <label key={s.id} className={styles.scopeCheckItem}>
                  <input
                    type="checkbox"
                    checked={
                      selectedSnippetIds.length === 0 ||
                      selectedSnippetIds.includes(s.id)
                    }
                    onChange={() =>
                      toggleId(selectedSnippetIds, s.id, setSelectedSnippetIds)
                    }
                  />
                  <span>
                    {s.sourceTitle}: "{s.excerpt.slice(0, 48)}…"
                  </span>
                </label>
              ))
            )}
          </div>
        )}

        {(scopeType === 'paper_collection' ||
          scopeType === 'literature_matrix') && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {projects.length > 0 && (
              <select
                aria-label="Filter by research project"
                value={selectedProjectId}
                onChange={e => setSelectedProjectId(e.target.value)}
                className={styles.filterSelect}
              >
                <option value="">All Scoped Projects</option>
                {projects.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            )}
            {scopeType === 'paper_collection' && papers.length > 0 && (
              <div className={styles.scopeChecklist}>
                {papers.slice(0, 16).map(p => (
                  <label key={p.id} className={styles.scopeCheckItem}>
                    <input
                      type="checkbox"
                      checked={selectedPaperIds.includes(p.id)}
                      onChange={() =>
                        toggleId(selectedPaperIds, p.id, setSelectedPaperIds)
                      }
                    />
                    <span>{p.title}</span>
                  </label>
                ))}
              </div>
            )}
            {scopeType === 'literature_matrix' && litEntries.length > 0 && (
              <div className={styles.scopeChecklist}>
                {litEntries.slice(0, 16).map(e => (
                  <label key={e.id} className={styles.scopeCheckItem}>
                    <input
                      type="checkbox"
                      checked={selectedMatrixIds.includes(e.id)}
                      onChange={() =>
                        toggleId(selectedMatrixIds, e.id, setSelectedMatrixIds)
                      }
                    />
                    <span>Matrix Row: {e.paperId.slice(0, 12)}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Included material transparency pill */}
        {snapshot.version > 0 && (
          <div
            style={{
              fontSize: 11,
              color: 'var(--affine-text-secondary-color)',
            }}
          >
            <strong>Included Scope:</strong> {snapshot.metrics.scopeDescription}
          </div>
        )}
      </div>

      {/* Continuous Analysis Notification + Version Diff */}
      {snapshot.hasCollectionChanged && (
        <div className={styles.diffBanner}>
          <span>
            Collection changed (+{snapshot.pendingSourceDeltaCount} source
            delta). Previous feedback will be preserved.
          </span>
          <button
            type="button"
            className={styles.primaryActionBtn}
            onClick={handleRunDetection}
          >
            Refresh
          </button>
        </div>
      )}

      {snapshot.versionDiff && (
        <div
          style={{
            padding: '6px 14px',
            fontSize: 11,
            backgroundColor: 'rgba(16, 185, 129, 0.08)',
            borderBottom: '1px solid var(--affine-border-color)',
          }}
        >
          <strong>Updated from v{snapshot.versionDiff.previousVersion}:</strong>{' '}
          {snapshot.versionDiff.newThemes.length} new theme(s) •{' '}
          {snapshot.versionDiff.resolvedGaps.length} gap(s) newly supported •{' '}
          {snapshot.versionDiff.newContradictions.length} new conflict(s) •{' '}
          {snapshot.versionDiff.preservedFeedbackCount} feedback preserved
        </div>
      )}

      {/* Navigation Tabs */}
      <div
        style={{
          display: 'flex',
          gap: 4,
          padding: '8px 14px 0',
        }}
      >
        <button
          type="button"
          className={styles.segmentedBtn}
          data-active={tab === 'coverage'}
          onClick={() => setTab('coverage')}
        >
          Coverage ({snapshot.themes.length + snapshot.facetGaps.length})
        </button>
        <button
          type="button"
          className={styles.segmentedBtn}
          data-active={tab === 'contradictions'}
          onClick={() => setTab('contradictions')}
        >
          Conflicts ({snapshot.contradictions.length})
        </button>
        <button
          type="button"
          className={styles.segmentedBtn}
          data-active={tab === 'questions'}
          onClick={() => setTab('questions')}
        >
          Questions ({snapshot.researchQuestions.length})
        </button>
        <button
          type="button"
          className={styles.segmentedBtn}
          data-active={tab === 'bin'}
          onClick={() => setTab('bin')}
        >
          Bin ({binSnippets.length})
        </button>
      </div>

      <div className={styles.panelBody}>
        {/* Insufficiency / Limitation Transparency Banner */}
        {snapshot.metrics.isInsufficient && (
          <div
            className={styles.sectionCard}
            style={{ borderColor: '#f59e0b' }}
            data-testid="insufficient-collection-warning"
          >
            <span className={styles.sectionLabel}>
              Insufficient Collection for Full Gap Detection
            </span>
            <div style={{ fontSize: 12 }}>
              {snapshot.metrics.insufficiencyReason}
            </div>
            <div
              style={{
                fontSize: 11,
                color: 'var(--affine-text-secondary-color)',
              }}
            >
              {snapshot.metrics.limitationsNote}
            </div>
          </div>
        )}

        {tab === 'coverage' && (
          <>
            {snapshot.version === 0 ? (
              <div className={styles.sectionCard}>
                <div style={{ fontSize: 12 }}>
                  Choose a research scope above and click{' '}
                  <strong>Analyze Gaps</strong> to inspect theme coverage,
                  underrepresented populations/methods/time periods,
                  limitations, and conflicting claims.
                </div>
              </div>
            ) : (
              <>
                <div
                  style={{
                    fontSize: 11,
                    color: 'var(--affine-text-secondary-color)',
                  }}
                >
                  {snapshot.metrics.limitationsNote}{' '}
                  {snapshot.metrics.confidenceDisclaimer}
                </div>

                {/* Themes Coverage */}
                {snapshot.themes.map(theme => (
                  <div
                    key={theme.id}
                    className={styles.sectionCard}
                    data-testid={`theme-card-${theme.id}`}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <strong style={{ fontSize: 13 }}>{theme.theme}</strong>
                      <span
                        className={styles.clusterCountBadge}
                        style={{
                          color:
                            theme.supportLevel === 'well_supported'
                              ? '#10b981'
                              : '#f59e0b',
                        }}
                      >
                        {theme.supportLevel === 'well_supported'
                          ? 'Well Supported'
                          : 'Weakly Supported'}
                      </span>
                    </div>
                    <div style={{ fontSize: 11 }}>{theme.coverageLabel}</div>
                    {theme.excerpts.slice(0, 2).map(ex => (
                      <div
                        key={ex.snippetId}
                        style={{
                          fontSize: 11,
                          padding: '5px 7px',
                          borderRadius: 6,
                          backgroundColor:
                            'var(--affine-background-primary-color)',
                        }}
                      >
                        <div>"{ex.excerpt.slice(0, 140)}"</div>
                        <button
                          type="button"
                          className={styles.subtleActionBtn}
                          style={{
                            marginTop: 4,
                            padding: '2px 6px',
                            fontSize: 10,
                          }}
                          onClick={() =>
                            handleOpenSource({ sourceId: ex.sourceId })
                          }
                        >
                          Open Source: {ex.sourceTitle}
                          {ex.pageNumber ? ` (p. ${ex.pageNumber})` : ''}
                        </button>
                      </div>
                    ))}
                  </div>
                ))}

                {/* Facet Gaps */}
                {snapshot.facetGaps.map(gap => (
                  <div
                    key={gap.id}
                    className={styles.sectionCard}
                    data-testid={`facet-gap-${gap.id}`}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <span className={styles.sectionLabel}>
                        {gap.category}
                      </span>
                      <select
                        aria-label={`Status for ${gap.title}`}
                        value={gap.status}
                        onChange={e =>
                          void gapService.setGapStatus(
                            scopeKey,
                            gap.id,
                            e.target.value as GapFeedbackStatus
                          )
                        }
                        className={styles.filterSelect}
                        style={{ height: 22, fontSize: 11 }}
                      >
                        {Object.entries(GAP_STATUS_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>
                      {gap.title}
                    </div>
                    <div style={{ fontSize: 12 }}>{gap.description}</div>
                    <div
                      style={{
                        fontSize: 10,
                        color: '#f59e0b',
                        fontWeight: 600,
                      }}
                    >
                      {gap.scopeDisclaimer}
                    </div>
                    {gap.supportingExcerpts.slice(0, 2).map(ex => (
                      <div
                        key={ex.snippetId}
                        style={{
                          fontSize: 11,
                          padding: '5px 7px',
                          borderRadius: 6,
                          backgroundColor:
                            'var(--affine-background-primary-color)',
                        }}
                      >
                        "{ex.excerpt.slice(0, 140)}" —{' '}
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenSource({ sourceId: ex.sourceId })
                          }
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: 'var(--affine-primary-color)',
                            cursor: 'pointer',
                            padding: 0,
                            fontSize: 11,
                          }}
                        >
                          {ex.sourceTitle}
                          {ex.pageNumber ? ` p.${ex.pageNumber}` : ''}
                        </button>
                      </div>
                    ))}
                    {doc && (
                      <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                        <button
                          type="button"
                          className={styles.subtleActionBtn}
                          onClick={() =>
                            void gapService.convertGapOrQuestionToCanvasNote(
                              doc,
                              {
                                id: gap.id,
                                title: gap.title,
                                body: `${gap.description}\n\n${gap.scopeDisclaimer}`,
                              }
                            )
                          }
                        >
                          Add Gap Note
                        </button>
                        {gardenSnapshot?.selectedNodeId && (
                          <button
                            type="button"
                            className={styles.subtleActionBtn}
                            onClick={() =>
                              void handleConnectToSelectedNode(
                                gap.id,
                                gap.title,
                                gap.description
                              )
                            }
                          >
                            Connect Selected
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </>
            )}
          </>
        )}

        {tab === 'contradictions' && (
          <>
            {snapshot.contradictions.length === 0 ? (
              <div className={styles.sectionCard}>
                <div style={{ fontSize: 12 }}>
                  No opposing claims detected in the currently scoped sources.
                  Add multiple papers/snippets reporting outcomes on overlapping
                  concepts to audit potential contradictions.
                </div>
              </div>
            ) : (
              snapshot.contradictions.map(cont => (
                <div
                  key={cont.id}
                  className={styles.sectionCard}
                  data-testid={`contradiction-${cont.id}`}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <span className={styles.sectionLabel}>
                      Potential Conflict: {cont.topic}
                    </span>
                    <span className={styles.clusterCountBadge}>
                      {cont.reviewStatus.replace(/_/g, ' ')}
                    </span>
                  </div>

                  {cont.claims.map((cl, idx) => (
                    <div
                      key={`${cl.sourceId}-${idx}`}
                      style={{
                        padding: 8,
                        borderRadius: 8,
                        backgroundColor:
                          'var(--affine-background-primary-color)',
                        fontSize: 11,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 3,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}
                      >
                        <strong>
                          Claim {idx + 1}: {cl.sourceTitle}
                          {cl.pageNumber ? ` (p. ${cl.pageNumber})` : ''}
                        </strong>
                        <button
                          type="button"
                          onClick={() => handleOpenSource(cl)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: 'var(--affine-primary-color)',
                            cursor: 'pointer',
                            fontSize: 11,
                          }}
                        >
                          Open Source
                        </button>
                      </div>
                      <div>"{cl.excerpt.slice(0, 220)}"</div>
                      {(cl.methodology || cl.population || cl.context) && (
                        <div
                          style={{
                            color: 'var(--affine-text-secondary-color)',
                          }}
                        >
                          {[
                            cl.methodology ? `Method: ${cl.methodology}` : '',
                            cl.population ? `Sample: ${cl.population}` : '',
                            cl.context ? `Context: ${cl.context}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </div>
                  ))}

                  {(cont.methodologyDifferences.length > 0 ||
                    cont.populationContextDifferences.length > 0) && (
                    <div
                      style={{
                        fontSize: 11,
                        color: 'var(--affine-text-secondary-color)',
                      }}
                    >
                      <strong>Differences Detected:</strong>{' '}
                      {[
                        ...cont.methodologyDifferences,
                        ...cont.populationContextDifferences,
                      ].join(' ')}
                    </div>
                  )}

                  <div style={{ fontSize: 11 }}>
                    <strong>Possible Explanations:</strong>{' '}
                    {cont.possibleExplanations.join(' ')}
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {(
                      [
                        ['confirmed_contradiction', 'Confirm Conflict'],
                        ['methodology_difference', 'Method Diff'],
                        ['context_difference', 'Context Diff'],
                        ['dismissed', 'Dismiss'],
                      ] as Array<[ContradictionReviewStatus, string]>
                    ).map(([statusKey, btnLabel]) => (
                      <button
                        key={statusKey}
                        type="button"
                        className={styles.subtleActionBtn}
                        data-active={cont.reviewStatus === statusKey}
                        onClick={() =>
                          void gapService.reviewContradiction(
                            scopeKey,
                            cont.id,
                            statusKey
                          )
                        }
                      >
                        {btnLabel}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </>
        )}

        {tab === 'questions' && (
          <>
            {snapshot.researchQuestions.map(q => (
              <div
                key={q.id}
                className={styles.sectionCard}
                data-testid={`research-question-${q.id}`}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <span className={styles.sectionLabel}>
                    AI-Suggested Question ·{' '}
                    {q.confidenceLevel.replace(/_/g, ' ')}
                  </span>
                  <select
                    aria-label="Gap question status"
                    value={q.status}
                    onChange={e =>
                      void gapService.setGapStatus(
                        scopeKey,
                        q.id,
                        e.target.value as GapFeedbackStatus
                      )
                    }
                    className={styles.filterSelect}
                    style={{ height: 22, fontSize: 11 }}
                  >
                    {Object.entries(GAP_STATUS_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>

                {editingQId === q.id ? (
                  <div
                    style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
                  >
                    <textarea
                      value={questionDraft}
                      onChange={e => setQuestionDraft(e.target.value)}
                      rows={3}
                      style={{
                        width: '100%',
                        borderRadius: 6,
                        padding: 6,
                        fontSize: 12,
                        border: '1px solid var(--affine-border-color)',
                        backgroundColor:
                          'var(--affine-background-primary-color)',
                        color: 'var(--affine-text-primary-color)',
                      }}
                    />
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className={styles.primaryActionBtn}
                        onClick={() => {
                          void gapService.editResearchQuestion(
                            scopeKey,
                            q.id,
                            questionDraft
                          );
                          setEditingQId(null);
                        }}
                      >
                        Save Edit
                      </button>
                      <button
                        type="button"
                        className={styles.subtleActionBtn}
                        onClick={() => setEditingQId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: 13, fontWeight: 600 }}>
                    {q.editedQuestion || q.question}
                  </div>
                )}

                <div style={{ fontSize: 11 }}>
                  <strong>Why it emerged:</strong> {q.whyEmerged}
                </div>
                <div style={{ fontSize: 11 }}>
                  <strong>Missing evidence:</strong> {q.missingEvidence}
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: 'var(--affine-text-secondary-color)',
                  }}
                >
                  <strong>Limitations:</strong> {q.limitations}
                </div>
                <div style={{ fontSize: 11 }}>
                  <strong>Next Actions:</strong> Keywords:{' '}
                  {q.nextActions.suggestedKeywords.join(', ')} · Methods:{' '}
                  {q.nextActions.methodologiesToExplore.join(', ')}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <button
                    type="button"
                    className={styles.subtleActionBtn}
                    onClick={() => {
                      setEditingQId(q.id);
                      setQuestionDraft(q.editedQuestion || q.question);
                    }}
                  >
                    Edit Question
                  </button>
                  {doc && (
                    <button
                      type="button"
                      className={styles.primaryActionBtn}
                      onClick={() =>
                        void gapService.convertGapOrQuestionToCanvasNote(doc, {
                          id: q.id,
                          title: q.editedQuestion || q.question,
                          body: `Why it emerged: ${q.whyEmerged}\nMissing evidence: ${q.missingEvidence}\nKeywords: ${q.nextActions.suggestedKeywords.join(', ')}`,
                        })
                      }
                    >
                      Convert to Canvas Note
                    </button>
                  )}
                </div>
              </div>
            ))}

            {/* Explicit External Literature Search (OpenAlex) */}
            <div className={styles.sectionCard}>
              <span className={styles.sectionLabel}>
                Optional External Literature Lookup (OpenAlex)
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  value={externalQuery}
                  onChange={e => setExternalQuery(e.target.value)}
                  placeholder="Keywords to verify external papers…"
                  className={styles.toolbarSearchInput}
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  className={styles.subtleActionBtn}
                  disabled={externalBusy}
                  onClick={() => void handleSearchExternal()}
                >
                  {externalBusy ? 'Searching…' : 'Search OpenAlex'}
                </button>
              </div>
              {snapshot.externalRecommendations.map((ext, i) => (
                <div
                  key={`${ext.doi ?? ext.title}-${i}`}
                  style={{
                    fontSize: 11,
                    padding: 6,
                    borderRadius: 6,
                    backgroundColor: 'var(--affine-background-primary-color)',
                  }}
                >
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      color: '#0ea5e9',
                    }}
                  >
                    External Source (OpenAlex — Not in Workspace)
                  </span>
                  <div style={{ fontWeight: 600 }}>{ext.title}</div>
                  <div style={{ color: 'var(--affine-text-secondary-color)' }}>
                    {ext.authors.slice(0, 3).join(', ')}
                    {ext.publicationYear ? ` (${ext.publicationYear})` : ''}
                    {ext.doi ? ` · DOI: ${ext.doi}` : ''}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'bin' && (
          <>
            <div style={{ fontSize: 12 }}>
              <strong>
                Research Bin ({binSnippets.length} collected snippets)
              </strong>
            </div>
            {binSnippets.length === 0 ? (
              <div className={styles.sectionCard}>
                <span style={{ fontSize: 12 }}>
                  Select any PDF annotation in Paper Reader or select a card on
                  the Edgeless Canvas and click <strong>+ Research Bin</strong>.
                </span>
              </div>
            ) : (
              binSnippets.map(s => (
                <div key={s.id} className={styles.sectionCard}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <strong style={{ fontSize: 12 }}>{s.sourceTitle}</strong>
                    <button
                      type="button"
                      className={styles.clusterActionIconBtn}
                      onClick={() => void gapService.removeSnippetFromBin(s.id)}
                      title="Remove from Research Bin"
                    >
                      ✕
                    </button>
                  </div>
                  <div style={{ fontSize: 11 }}>{s.excerpt}</div>
                </div>
              ))
            )}
          </>
        )}
      </div>
    </aside>
  );
};
