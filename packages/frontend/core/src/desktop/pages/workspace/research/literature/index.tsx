import { KnowledgeGapPanel } from '@affine/core/components/idea-garden';
import {
  type LiteratureReviewEntryObjectType,
  type LiteratureReviewSynthesisResult,
  ResearchService,
  ResearchTemplateType,
} from '@affine/core/modules/research';
import {
  ViewBody,
  ViewHeader,
  ViewIcon,
  ViewTitle,
  WorkbenchService,
} from '@affine/core/modules/workbench';
import { AiOutlineIcon, PlusIcon, ViewLayersIcon } from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import { useCallback, useEffect, useState } from 'react';

import { ResearchAiAssistantModal } from '../components/research-ai-panel';
import * as styles from '../research.css';

export const LiteratureReviewPage = () => {
  const researchService = useService(ResearchService);
  const workbench = useService(WorkbenchService).workbench;

  const entries = useLiveData(researchService.literatureEntries$);
  const papers = useLiveData(researchService.papers$);
  const projects = useLiveData(researchService.projects$);

  const [projectId, setProjectId] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [topic, setTopic] = useState('');
  const [synthesis, setSynthesis] =
    useState<LiteratureReviewSynthesisResult | null>(null);
  const [editingEntry, setEditingEntry] =
    useState<LiteratureReviewEntryObjectType | null>(null);
  const [showAddPaper, setShowAddPaper] = useState(false);
  const [paperToAddId, setPaperToAddId] = useState('');
  const [aiAssistantOpen, setAiAssistantOpen] = useState(false);
  const [gapDetectorOpen, setGapDetectorOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshData = useCallback(async () => {
    setError(null);
    try {
      const [projs] = await Promise.all([
        researchService.listProjects(),
        researchService.listPapers(),
        researchService.listLiteratureReviewEntries(projectId || undefined),
      ]);
      if (!projectId && projs[0]) {
        setProjectId(projs[0].id);
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Failed to load Literature Review'
      );
    }
  }, [projectId, researchService]);

  useEffect(() => {
    refreshData().catch(() => undefined);
  }, [refreshData]);

  const handleAddPaperFromLibrary = async (withAi: boolean) => {
    const targetProject = projectId || projects[0]?.id;
    if (!targetProject || !paperToAddId) {
      setError('Select a research project and a paper from your library.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (withAi) {
        await researchService.extractPaperToLiteratureReview(
          targetProject,
          paperToAddId
        );
      } else {
        await researchService.upsertLiteratureReviewEntry({
          projectId: targetProject,
          paperId: paperToAddId,
        });
      }
      setShowAddPaper(false);
      setPaperToAddId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add paper');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEntryEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    setBusy(true);
    setError(null);
    try {
      await researchService.upsertLiteratureReviewEntry({
        projectId: editingEntry.projectId,
        paperId: editingEntry.paperId,
        objective: editingEntry.objective ?? undefined,
        methodology: editingEntry.methodology ?? undefined,
        findings: editingEntry.findings ?? undefined,
        limitations: editingEntry.limitations ?? undefined,
        futureScope: editingEntry.futureScope ?? undefined,
        userNotes: editingEntry.userNotes ?? undefined,
      });
      setEditingEntry(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save row');
    } finally {
      setBusy(false);
    }
  };

  const handleSynthesize = async () => {
    const targetProject = projectId || entries[0]?.projectId || projects[0]?.id;
    if (!targetProject) {
      setError('Create or select a project first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await researchService.synthesizeLiteratureReview(
        targetProject,
        selectedIds.length > 0 ? selectedIds : undefined,
        topic.trim() || undefined
      );
      setSynthesis(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Synthesis failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSendDraftToStudio = async () => {
    if (!synthesis) return;
    setBusy(true);
    try {
      const created = await researchService.createDocument({
        title: topic.trim() || 'Comparative Literature Review',
        templateType: ResearchTemplateType.literature_review,
        projectId: projectId || undefined,
        structuredContent: {
          title: topic.trim() || 'Comparative Literature Review',
          authors: [],
          abstract: synthesis.similarities.join(' '),
          indexTerms: [],
          sections: [
            {
              id: 'lit-draft',
              heading: 'Synthesis and Comparative Analysis',
              level: 1,
              body: synthesis.draftMarkdown,
            },
            {
              id: 'lit-gaps',
              heading: 'Identified Research Gaps',
              level: 1,
              body: synthesis.researchGaps.map(g => `- ${g}`).join('\n'),
            },
          ],
          figures: [],
          tables: [],
          equations: [],
          acknowledgment: '',
          references: [],
          wordCount: synthesis.draftMarkdown.split(/\s+/).length,
        } as any,
      });
      workbench.openDoc(created.docId || created.id);
      workbench.openSidebar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open in Studio');
    } finally {
      setBusy(false);
    }
  };

  const toggleSelected = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  return (
    <>
      <ViewTitle title="Literature Review Manager — InkWise" />
      <ViewIcon icon="collection" />
      <ViewHeader>
        <div className={styles.headerBar}>
          <div className={styles.headerTitleGroup}>
            <ViewLayersIcon />
            <span>Literature Review Comparison Matrix</span>
          </div>
          <div className={styles.quickActionsRow}>
            <select
              className={styles.inputControl}
              value={projectId}
              onChange={e => setProjectId(e.target.value)}
            >
              <option value="">All Projects</option>
              {projects.map(p => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setShowAddPaper(true)}
            >
              <PlusIcon /> Add Paper from Library
            </button>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={busy || entries.length === 0}
              onClick={() => void handleSynthesize()}
            >
              <AiOutlineIcon /> Compare & Synthesize (
              {selectedIds.length || entries.length})
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setAiAssistantOpen(true)}
            >
              <AiOutlineIcon /> Ask AI
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setGapDetectorOpen(v => !v)}
            >
              Knowledge Gaps
            </button>
          </div>
        </div>
      </ViewHeader>
      <ViewBody>
        <div className={styles.pageContainer}>
          <div className={styles.scrollBody}>
            <div className={styles.contentMax}>
              {error ? <div className={styles.emptyBox}>{error}</div> : null}

              <div className={styles.filterToolbar}>
                <input
                  className={styles.inputControl}
                  style={{ flex: 1 }}
                  placeholder="Optional review theme / synthesis topic..."
                  value={topic}
                  onChange={e => setTopic(e.target.value)}
                />
              </div>

              <div className={styles.panelCard} style={{ overflowX: 'auto' }}>
                {entries.length === 0 ? (
                  <div className={styles.emptyBox}>
                    No papers in your Literature Review table yet. Click{' '}
                    <strong>Add Paper from Library</strong> to extract and
                    compare studies side by side.
                  </div>
                ) : (
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      fontSize: 13,
                    }}
                  >
                    <thead>
                      <tr
                        style={{
                          textAlign: 'left',
                          borderBottom: '1px solid rgba(148,163,184,0.35)',
                        }}
                      >
                        <th style={{ padding: 8 }}>Select</th>
                        <th style={{ padding: 8 }}>Paper</th>
                        <th style={{ padding: 8 }}>Year</th>
                        <th style={{ padding: 8 }}>Objective</th>
                        <th style={{ padding: 8 }}>Methodology</th>
                        <th style={{ padding: 8 }}>Findings</th>
                        <th style={{ padding: 8 }}>Limitations</th>
                        <th style={{ padding: 8 }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entries.map(entry => (
                        <tr
                          key={entry.id}
                          style={{
                            borderBottom: '1px solid rgba(148,163,184,0.18)',
                            verticalAlign: 'top',
                          }}
                        >
                          <td style={{ padding: 8 }}>
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(entry.id)}
                              onChange={() => toggleSelected(entry.id)}
                            />
                          </td>
                          <td style={{ padding: 8, minWidth: 170 }}>
                            <strong>{entry.paperTitle}</strong>
                            {entry.aiExtracted ? (
                              <div>
                                <span className={styles.badgePrimary}>
                                  AI Extracted
                                </span>
                              </div>
                            ) : null}
                          </td>
                          <td style={{ padding: 8 }}>
                            {entry.paperYear ?? '—'}
                          </td>
                          <td style={{ padding: 8, minWidth: 160 }}>
                            {entry.objective || '—'}
                          </td>
                          <td style={{ padding: 8, minWidth: 160 }}>
                            {entry.methodology || '—'}
                          </td>
                          <td style={{ padding: 8, minWidth: 160 }}>
                            {entry.findings || '—'}
                          </td>
                          <td style={{ padding: 8, minWidth: 160 }}>
                            {entry.limitations || '—'}
                          </td>
                          <td style={{ padding: 8 }}>
                            <div className={styles.quickActionsRow}>
                              <button
                                type="button"
                                className={styles.secondaryBtn}
                                style={{ padding: '4px 8px', fontSize: 12 }}
                                onClick={() => setEditingEntry(entry)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className={styles.secondaryBtn}
                                style={{ padding: '4px 8px', fontSize: 12 }}
                                onClick={() =>
                                  void researchService.extractPaperToLiteratureReview(
                                    entry.projectId,
                                    entry.paperId
                                  )
                                }
                              >
                                Re-Extract
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {synthesis ? (
                <div className={styles.panelCard}>
                  <div className={styles.panelHeader}>
                    <h2 className={styles.panelTitle}>
                      Comparative Synthesis & Draft ({synthesis.sourceCount}{' '}
                      papers)
                    </h2>
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      disabled={busy}
                      onClick={() => void handleSendDraftToStudio()}
                    >
                      Open Draft in Writing Studio
                    </button>
                  </div>
                  <div className={styles.twoColumnGrid}>
                    <div>
                      <strong style={{ fontSize: 13 }}>Similarities</strong>
                      <ul>
                        {synthesis.similarities.map((s, i) => (
                          <li key={i} style={{ fontSize: 13 }}>
                            {s}
                          </li>
                        ))}
                      </ul>
                      <strong style={{ fontSize: 13 }}>Differences</strong>
                      <ul>
                        {synthesis.differences.map((d, i) => (
                          <li key={i} style={{ fontSize: 13 }}>
                            {d}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <strong style={{ fontSize: 13 }}>
                        Identified Research Gaps
                      </strong>
                      <ul>
                        {synthesis.researchGaps.map((g, i) => (
                          <li key={i} style={{ fontSize: 13 }}>
                            {g}
                          </li>
                        ))}
                      </ul>
                      <strong style={{ fontSize: 13 }}>
                        Suggested Outline
                      </strong>
                      <ul>
                        {synthesis.outline.map((o, i) => (
                          <li key={i} style={{ fontSize: 13 }}>
                            {o}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <strong style={{ fontSize: 13 }}>
                    Cited Literature Review Draft
                  </strong>
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 8,
                      background: 'rgba(148,163,184,0.1)',
                      whiteSpace: 'pre-wrap',
                      fontSize: 13,
                    }}
                  >
                    {synthesis.draftMarkdown}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {showAddPaper ? (
          <div
            className={styles.modalBackdrop}
            onClick={() => setShowAddPaper(false)}
          >
            <div
              className={styles.modalCard}
              onClick={e => e.stopPropagation()}
            >
              <h3 style={{ margin: 0 }}>
                Add Paper from Library to Literature Review
              </h3>
              <label className={styles.formField}>
                Paper
                <select
                  className={styles.inputControl}
                  value={paperToAddId}
                  onChange={e => setPaperToAddId(e.target.value)}
                >
                  <option value="">Select paper...</option>
                  {papers.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                      {p.publicationYear ? ` (${p.publicationYear})` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <div className={styles.quickActionsRow}>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  disabled={busy || !paperToAddId}
                  onClick={() => void handleAddPaperFromLibrary(true)}
                >
                  Add & Extract with AI
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={busy || !paperToAddId}
                  onClick={() => void handleAddPaperFromLibrary(false)}
                >
                  Add Empty Row
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setShowAddPaper(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {editingEntry ? (
          <div
            className={styles.modalBackdrop}
            onClick={() => setEditingEntry(null)}
          >
            <form
              className={styles.modalCard}
              onClick={e => e.stopPropagation()}
              onSubmit={e => void handleSaveEntryEdit(e)}
            >
              <h3 style={{ margin: 0 }}>Edit Comparison Entry</h3>
              <div className={styles.rowMeta}>{editingEntry.paperTitle}</div>
              <label className={styles.formField}>
                Objective
                <textarea
                  className={styles.textareaControl}
                  value={editingEntry.objective ?? ''}
                  onChange={e =>
                    setEditingEntry(prev =>
                      prev ? { ...prev, objective: e.target.value } : prev
                    )
                  }
                />
              </label>
              <label className={styles.formField}>
                Methodology
                <textarea
                  className={styles.textareaControl}
                  value={editingEntry.methodology ?? ''}
                  onChange={e =>
                    setEditingEntry(prev =>
                      prev ? { ...prev, methodology: e.target.value } : prev
                    )
                  }
                />
              </label>
              <label className={styles.formField}>
                Findings
                <textarea
                  className={styles.textareaControl}
                  value={editingEntry.findings ?? ''}
                  onChange={e =>
                    setEditingEntry(prev =>
                      prev ? { ...prev, findings: e.target.value } : prev
                    )
                  }
                />
              </label>
              <label className={styles.formField}>
                Limitations
                <textarea
                  className={styles.textareaControl}
                  value={editingEntry.limitations ?? ''}
                  onChange={e =>
                    setEditingEntry(prev =>
                      prev ? { ...prev, limitations: e.target.value } : prev
                    )
                  }
                />
              </label>
              <div className={styles.panelHeader}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setEditingEntry(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={busy}
                >
                  Save Row
                </button>
              </div>
            </form>
          </div>
        ) : null}
        <ResearchAiAssistantModal
          open={aiAssistantOpen}
          onClose={() => setAiAssistantOpen(false)}
          initialMode="literature_review"
          projectId={projectId || undefined}
        />
        {gapDetectorOpen ? (
          <KnowledgeGapPanel
            scopeKey={`lit-matrix:${projectId || 'all'}`}
            initialScopeType="literature_matrix"
            initialProjectId={projectId || undefined}
            onClose={() => setGapDetectorOpen(false)}
          />
        ) : null}
      </ViewBody>
    </>
  );
};

export const Component = LiteratureReviewPage;
