import {
  CitationStyleType,
  type ResearchPaperObjectType,
  ResearchProjectStatus,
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
import {
  AiOutlineIcon,
  BookPanelIcon,
  CheckBoxCheckLinearIcon,
  ExperimentIcon,
  FolderIcon,
  PageIcon,
  PlusIcon,
  QuoteIcon,
  UploadIcon,
  ViewLayersIcon,
} from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { ResearchAiAssistantModal } from '../components/research-ai-panel';
import * as styles from '../research.css';

export const ResearchDashboardPage = () => {
  const researchService = useService(ResearchService);
  const workbench = useService(WorkbenchService).workbench;

  const dashboard = useLiveData(researchService.dashboard$);
  const profile = useLiveData(researchService.profile$);
  const loading = useLiveData(researchService.loadingDashboard$);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [searchParams] = useSearchParams();
  const [aiModalOpen, setAiModalOpen] = useState(
    () => searchParams.get('assistant') === '1'
  );
  const [enabling, setEnabling] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showNewProject, setShowNewProject] = useState(false);
  const [newProjectTitle, setNewProjectTitle] = useState('');
  const [newProjectDesc, setNewProjectDesc] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.get('assistant') === '1') {
      setAiModalOpen(true);
    }
  }, [searchParams]);

  const loadDashboard = useCallback(async () => {
    setError(null);
    try {
      await researchService.refreshDashboard();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Failed to load Research Dashboard'
      );
    }
  }, [researchService]);

  useEffect(() => {
    loadDashboard().catch(() => undefined);
  }, [loadDashboard]);

  const handleEnableResearchLab = async () => {
    setEnabling(true);
    setError(null);
    try {
      await researchService.enableResearchWorkspace('research_lab', {
        defaultCitationStyle: 'ieee',
      });
      await researchService.refreshDashboard();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Failed to enable Research Lab'
      );
    } finally {
      setEnabling(false);
    }
  };

  const handleQuickUploadPdf = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const paper: ResearchPaperObjectType =
        await researchService.uploadPaperPdf(file);
      await researchService.refreshDashboard();
      workbench.open(`/research/reader/${paper.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to upload PDF');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleQuickCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectTitle.trim()) return;
    setError(null);
    try {
      const created = await researchService.createProject({
        title: newProjectTitle.trim(),
        description: newProjectDesc.trim() || undefined,
      });
      setNewProjectTitle('');
      setNewProjectDesc('');
      setShowNewProject(false);
      await researchService.refreshDashboard();
      workbench.open(`/research/projects/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create project');
    }
  };

  const handleCreatePaperInPageMode = useCallback(
    async (templateType = ResearchTemplateType.ieee_conference) => {
      try {
        const created = await researchService.createDocument({
          title:
            templateType === ResearchTemplateType.ieee_conference
              ? 'Untitled IEEE Paper'
              : 'Untitled Research Paper',
          templateType,
          citationStyle: CitationStyleType.ieee,
        });
        workbench.openDoc(created.docId);
        workbench.openSidebar();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to create research paper'
        );
      }
    },
    [researchService, workbench]
  );

  const totalPapers = dashboard?.totalPapers ?? 0;
  const completedPapers = dashboard?.completedPapers ?? 0;
  const totalTasks = dashboard?.totalTasks ?? 0;
  const completedTasks = dashboard?.completedTasks ?? 0;
  const litReviewCount = dashboard?.litReviewEntriesCount ?? 0;
  const recentDocuments = dashboard?.recentDocuments ?? [];
  const totalWords = recentDocuments.reduce(
    (sum, doc) => sum + Number((doc.structuredContent as any)?.wordCount ?? 0),
    0
  );

  return (
    <>
      <ViewTitle title="RESEARCH LAB — InkWise" />
      <ViewIcon icon="collection" />
      <ViewHeader>
        <div className={styles.headerBar}>
          <div className={styles.headerTitleGroup}>
            <ExperimentIcon />
            <span>RESEARCH LAB — Dashboard</span>
          </div>
          <div className={styles.quickActionsRow}>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => void loadDashboard()}
              disabled={loading}
            >
              {loading ? 'Refreshing...' : 'Refresh'}
            </button>
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={() =>
                void handleCreatePaperInPageMode(
                  ResearchTemplateType.ieee_conference
                )
              }
            >
              <PageIcon /> Open IEEE Paper Template
            </button>
          </div>
        </div>
      </ViewHeader>
      <ViewBody>
        <div className={styles.pageContainer}>
          <div className={styles.scrollBody}>
            <div className={styles.contentMax}>
              {error ? <div className={styles.emptyBox}>{error}</div> : null}

              <div className={styles.heroCard}>
                <div className={styles.panelHeader}>
                  <div>
                    <h1 className={styles.heroTitle}>
                      InkWise Research Workspace
                    </h1>
                    <p className={styles.heroSubtitle}>
                      Manage topic exploration, paper libraries, PDF
                      annotations, literature comparisons, citations, and
                      official IEEE academic manuscripts in one place.
                    </p>
                  </div>
                  {researchService.isCloudWorkspace && !profile ? (
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      disabled={enabling}
                      onClick={() => void handleEnableResearchLab()}
                    >
                      {enabling ? 'Configuring...' : 'Enable Research Lab Mode'}
                    </button>
                  ) : profile ? (
                    <span className={styles.badgeSuccess}>
                      Research Lab Active
                    </span>
                  ) : null}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  style={{ display: 'none' }}
                  onChange={e => void handleQuickUploadPdf(e.target.files)}
                />

                <div className={styles.quickActionsRow}>
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    onClick={() => void handleCreatePaperInPageMode()}
                  >
                    <PlusIcon /> New Research Paper
                  </button>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <UploadIcon /> {uploading ? 'Importing...' : 'Import PDF'}
                  </button>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => workbench.open('/research/references?new=1')}
                  >
                    <QuoteIcon /> Add Reference
                  </button>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => workbench.open('/research/literature')}
                  >
                    <ViewLayersIcon /> Start Literature Review
                  </button>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => setShowNewProject(true)}
                  >
                    <FolderIcon /> Create Research Project
                  </button>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() =>
                      void handleCreatePaperInPageMode(
                        ResearchTemplateType.ieee_conference
                      )
                    }
                  >
                    <PageIcon /> Open IEEE Paper Template
                  </button>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => setAiModalOpen(true)}
                  >
                    <AiOutlineIcon /> Ask Research AI
                  </button>
                </div>
              </div>

              <div className={styles.metricsGrid}>
                <div className={styles.metricCard}>
                  <span className={styles.metricLabel}>Active Projects</span>
                  <span className={styles.metricValue}>
                    {dashboard?.activeProjects?.length ?? 0}
                  </span>
                  <span className={styles.metricHint}>
                    Organized objectives & timelines
                  </span>
                </div>
                <div className={styles.metricCard}>
                  <span className={styles.metricLabel}>Paper Library</span>
                  <span className={styles.metricValue}>{totalPapers}</span>
                  <span className={styles.metricHint}>
                    {completedPapers} completed
                  </span>
                </div>
                <div className={styles.metricCard}>
                  <span className={styles.metricLabel}>Literature Review</span>
                  <span className={styles.metricValue}>{litReviewCount}</span>
                  <span className={styles.metricHint}>
                    Structured paper comparisons
                  </span>
                </div>
                <div className={styles.metricCard}>
                  <span className={styles.metricLabel}>Writing Progress</span>
                  <span className={styles.metricValue}>
                    {totalWords.toLocaleString()}
                  </span>
                  <span className={styles.metricHint}>
                    words across {recentDocuments.length} draft
                    {recentDocuments.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className={styles.metricCard}>
                  <span className={styles.metricLabel}>Research Tasks</span>
                  <span className={styles.metricValue}>
                    {completedTasks}/{totalTasks}
                  </span>
                  <span className={styles.metricHint}>
                    {dashboard?.pendingTasks?.length ?? 0} pending items
                  </span>
                </div>
              </div>

              <div className={styles.twoColumnGrid}>
                <section className={styles.panelCard}>
                  <div className={styles.panelHeader}>
                    <h2 className={styles.panelTitle}>
                      Active Research Projects
                    </h2>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => workbench.open('/research/projects')}
                    >
                      View All
                    </button>
                  </div>
                  {(dashboard?.activeProjects?.length ?? 0) === 0 ? (
                    <div className={styles.emptyBox}>
                      No active research projects yet.
                    </div>
                  ) : (
                    <div className={styles.listStack}>
                      {(dashboard?.activeProjects ?? []).map(project => (
                        <div
                          key={project.id}
                          className={styles.listRow}
                          style={{ cursor: 'pointer' }}
                          onClick={() =>
                            workbench.open(`/research/projects/${project.id}`)
                          }
                        >
                          <div className={styles.rowMain}>
                            <span className={styles.rowTitle}>
                              {project.title}
                            </span>
                            <span className={styles.rowMeta}>
                              {project.description || 'Research project'}
                            </span>
                          </div>
                          <span className={styles.badgePrimary}>
                            {project.status ?? ResearchProjectStatus.active}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className={styles.panelCard}>
                  <div className={styles.panelHeader}>
                    <h2 className={styles.panelTitle}>
                      Recently Opened Papers
                    </h2>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => workbench.open('/research/library')}
                    >
                      <BookPanelIcon /> Library
                    </button>
                  </div>
                  {(dashboard?.recentPapers?.length ?? 0) === 0 ? (
                    <div className={styles.emptyBox}>
                      Upload a PDF or import a paper via DOI / URL to begin
                      reading.
                    </div>
                  ) : (
                    <div className={styles.listStack}>
                      {(dashboard?.recentPapers ?? []).map(paper => (
                        <div
                          key={paper.id}
                          className={styles.listRow}
                          style={{ cursor: 'pointer' }}
                          onClick={() =>
                            workbench.open(`/research/reader/${paper.id}`)
                          }
                        >
                          <div className={styles.rowMain}>
                            <span className={styles.rowTitle}>
                              {paper.title}
                            </span>
                            <span className={styles.rowMeta}>
                              {(Array.isArray(paper.authors)
                                ? paper.authors
                                : []
                              )
                                .slice(0, 3)
                                .join(', ') || 'Unknown authors'}
                              {paper.publicationYear
                                ? ` · ${paper.publicationYear}`
                                : ''}
                            </span>
                          </div>
                          <span className={styles.badge}>
                            {paper.readingStatus}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className={styles.panelCard}>
                  <div className={styles.panelHeader}>
                    <h2 className={styles.panelTitle}>
                      Academic Drafts & Writing Progress
                    </h2>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => workbench.open('/research/studio')}
                    >
                      Open Studio
                    </button>
                  </div>
                  {recentDocuments.length === 0 ? (
                    <div className={styles.emptyBox}>
                      No academic drafts yet. Launch the Writing Studio with an
                      IEEE Conference template.
                    </div>
                  ) : (
                    <div className={styles.listStack}>
                      {recentDocuments.map(doc => (
                        <div
                          key={doc.id}
                          className={styles.listRow}
                          style={{ cursor: 'pointer' }}
                          onClick={() => {
                            workbench.openDoc(doc.docId || doc.id);
                            workbench.openSidebar();
                          }}
                        >
                          <div className={styles.rowMain}>
                            <span className={styles.rowTitle}>{doc.title}</span>
                            <span className={styles.rowMeta}>
                              {doc.templateType} · {doc.citationStyle} ·{' '}
                              {Number(
                                (doc.structuredContent as any)?.wordCount ?? 0
                              )}{' '}
                              words
                            </span>
                          </div>
                          <span className={styles.badgePrimary}>Open</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className={styles.panelCard}>
                  <div className={styles.panelHeader}>
                    <h2 className={styles.panelTitle}>
                      Pending Research Tasks
                    </h2>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => workbench.open('/research/tasks')}
                    >
                      <CheckBoxCheckLinearIcon /> Manage Tasks
                    </button>
                  </div>
                  {(dashboard?.pendingTasks?.length ?? 0) === 0 ? (
                    <div className={styles.emptyBox}>
                      No pending research tasks.
                    </div>
                  ) : (
                    <div className={styles.listStack}>
                      {(dashboard?.pendingTasks ?? []).map(task => (
                        <div
                          key={task.id}
                          className={styles.listRow}
                          style={{ cursor: 'pointer' }}
                          onClick={() => workbench.open('/research/tasks')}
                        >
                          <div className={styles.rowMain}>
                            <span className={styles.rowTitle}>
                              {task.title}
                            </span>
                            <span className={styles.rowMeta}>
                              {task.category} · Priority: {task.priority}
                            </span>
                          </div>
                          <span className={styles.badgeWarning}>
                            {task.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className={styles.panelCard}>
                  <div className={styles.panelHeader}>
                    <h2 className={styles.panelTitle}>Recent Research Notes</h2>
                  </div>
                  {(dashboard?.recentNotes?.length ?? 0) === 0 ? (
                    <div className={styles.emptyBox}>
                      Save highlights or quotes from any paper to build your
                      research notes.
                    </div>
                  ) : (
                    <div className={styles.listStack}>
                      {(dashboard?.recentNotes ?? []).map(note => (
                        <div
                          key={note.docId}
                          className={styles.listRow}
                          style={{ cursor: 'pointer' }}
                          onClick={() => workbench.openDoc(note.docId)}
                        >
                          <div className={styles.rowMain}>
                            <span className={styles.rowTitle}>
                              {note.title || 'Untitled Research Note'}
                            </span>
                            <span className={styles.rowMeta}>
                              {note.summary || 'Open note document'}
                            </span>
                          </div>
                          <span className={styles.badge}>Note</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className={styles.panelCard}>
                  <div className={styles.panelHeader}>
                    <h2 className={styles.panelTitle}>
                      Recently Added References
                    </h2>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => workbench.open('/research/references')}
                    >
                      Reference Manager
                    </button>
                  </div>
                  {(dashboard?.recentReferences?.length ?? 0) === 0 ? (
                    <div className={styles.emptyBox}>
                      References are added automatically from DOI imports,
                      BibTeX/RIS, or PDF imports.
                    </div>
                  ) : (
                    <div className={styles.listStack}>
                      {(dashboard?.recentReferences ?? []).map(refItem => (
                        <div key={refItem.id} className={styles.listRow}>
                          <div className={styles.rowMain}>
                            <span className={styles.rowTitle}>
                              {refItem.title}
                            </span>
                            <span className={styles.rowMeta}>
                              [{refItem.citeKey}] ·{' '}
                              {(Array.isArray(refItem.authors)
                                ? refItem.authors
                                : []
                              ).join(', ') || 'Unknown'}{' '}
                              {refItem.publicationYear
                                ? `(${refItem.publicationYear})`
                                : ''}
                            </span>
                          </div>
                          <span className={styles.badge}>
                            {refItem.citationStyle.toUpperCase()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          </div>
        </div>

        {showNewProject ? (
          <div
            className={styles.modalBackdrop}
            onClick={() => setShowNewProject(false)}
          >
            <form
              className={styles.modalCard}
              onClick={e => e.stopPropagation()}
              onSubmit={e => void handleQuickCreateProject(e)}
            >
              <h3 style={{ margin: 0 }}>Create Research Project</h3>
              <label className={styles.formField}>
                Project Title *
                <input
                  className={styles.inputControl}
                  required
                  value={newProjectTitle}
                  onChange={e => setNewProjectTitle(e.target.value)}
                  placeholder="e.g. Low-Rank Adaptation for Scientific LLMs"
                />
              </label>
              <label className={styles.formField}>
                Description
                <textarea
                  className={styles.textareaControl}
                  value={newProjectDesc}
                  onChange={e => setNewProjectDesc(e.target.value)}
                  placeholder="Research objective and scope..."
                />
              </label>
              <div className={styles.panelHeader}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setShowNewProject(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.primaryBtn}>
                  Create Project
                </button>
              </div>
            </form>
          </div>
        ) : null}
        <ResearchAiAssistantModal
          open={aiModalOpen}
          onClose={() => setAiModalOpen(false)}
          projectId={dashboard?.activeProjects?.[0]?.id}
        />
      </ViewBody>
    </>
  );
};

export const Component = ResearchDashboardPage;
