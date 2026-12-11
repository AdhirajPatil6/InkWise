import {
  type GapAnalysisRecommendationsSummary,
  type PaperRecommendationItem,
  ResearchService,
  ResearchTaskCategory,
  type ResearchTaskObjectType,
  ResearchTaskPriority,
  ResearchTaskStatus,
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
  CheckBoxCheckLinearIcon,
  PlusIcon,
  SearchIcon,
} from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import * as styles from '../research.css';

const CATEGORY_LABELS: Record<ResearchTaskCategory, string> = {
  [ResearchTaskCategory.literature_review]: 'Literature Review',
  [ResearchTaskCategory.reading]: 'Reading',
  [ResearchTaskCategory.experimentation]: 'Experimentation',
  [ResearchTaskCategory.data_collection]: 'Data Collection',
  [ResearchTaskCategory.writing]: 'Writing',
  [ResearchTaskCategory.editing]: 'Editing',
  [ResearchTaskCategory.submission]: 'Submission',
};

const STATUS_LABELS: Record<ResearchTaskStatus, string> = {
  [ResearchTaskStatus.todo]: 'To Do',
  [ResearchTaskStatus.in_progress]: 'In Progress',
  [ResearchTaskStatus.review]: 'Review',
  [ResearchTaskStatus.done]: 'Done',
};

const PRIORITY_LABELS: Record<ResearchTaskPriority, string> = {
  [ResearchTaskPriority.low]: 'Low',
  [ResearchTaskPriority.medium]: 'Medium',
  [ResearchTaskPriority.high]: 'High',
  [ResearchTaskPriority.urgent]: 'Urgent',
};

function priorityBadgeClass(priority: ResearchTaskPriority) {
  if (
    priority === ResearchTaskPriority.urgent ||
    priority === ResearchTaskPriority.high
  ) {
    return styles.badgeWarning;
  }
  if (priority === ResearchTaskPriority.medium) {
    return styles.badgePrimary;
  }
  return styles.badge;
}

export const ResearchTasksPage = () => {
  const researchService = useService(ResearchService);
  const workbench = useService(WorkbenchService).workbench;
  const [searchParams] = useSearchParams();
  const initialProjectId = searchParams.get('projectId') ?? '';

  const tasks = useLiveData(researchService.tasks$);
  const projects = useLiveData(researchService.projects$);

  const [projectFilter, setProjectFilter] = useState(initialProjectId);
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');

  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newProjectId, setNewProjectId] = useState(initialProjectId);
  const [newCategory, setNewCategory] = useState<ResearchTaskCategory>(
    ResearchTaskCategory.reading
  );
  const [newPriority, setNewPriority] = useState<ResearchTaskPriority>(
    ResearchTaskPriority.medium
  );
  const [newMilestone, setNewMilestone] = useState('');
  const [newDueDate, setNewDueDate] = useState('');

  const [topicQuery, setTopicQuery] = useState('');
  const [gapSummary, setGapSummary] =
    useState<GapAnalysisRecommendationsSummary | null>(null);
  const [importedTitles, setImportedTitles] = useState<Record<string, boolean>>(
    {}
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    setError(null);
    try {
      const [projs] = await Promise.all([
        researchService.listProjects(),
        researchService.listTasks(projectFilter || undefined),
      ]);
      if (!newProjectId && projs[0]) {
        setNewProjectId(projs[0].id);
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Failed to load Research Tasks'
      );
    }
  }, [newProjectId, projectFilter, researchService]);

  useEffect(() => {
    refreshAll().catch(() => undefined);
  }, [refreshAll]);

  const filteredTasks = useMemo(() => {
    return tasks.filter(task => {
      if (projectFilter && task.projectId !== projectFilter) return false;
      if (categoryFilter && task.category !== categoryFilter) return false;
      if (statusFilter && task.status !== statusFilter) return false;
      return true;
    });
  }, [categoryFilter, projectFilter, statusFilter, tasks]);

  const completedCount = useMemo(
    () =>
      filteredTasks.filter(t => t.status === ResearchTaskStatus.done).length,
    [filteredTasks]
  );

  const projectTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projects) {
      map.set(p.id, p.title);
    }
    return map;
  }, [projects]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetProject = newProjectId || projects[0]?.id;
    if (!targetProject || !newTitle.trim()) {
      setError('Select a research project and enter a task title.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await researchService.createTask({
        projectId: targetProject,
        title: newTitle.trim(),
        description: newDesc.trim() || undefined,
        category: newCategory,
        priority: newPriority,
        milestone: newMilestone.trim() || undefined,
        dueDate: newDueDate
          ? new Date(`${newDueDate}T00:00:00.000Z`).toISOString()
          : undefined,
      });
      setShowNewModal(false);
      setNewTitle('');
      setNewDesc('');
      setNewMilestone('');
      setNewDueDate('');
      setStatusNotice('Task added to research plan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task');
    } finally {
      setBusy(false);
    }
  };

  const handleSuggestTasks = async () => {
    const targetProject = projectFilter || projects[0]?.id;
    if (!targetProject) {
      setError('Create or select a research project first to suggest tasks.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await researchService.suggestResearchTasks(targetProject);
      setStatusNotice(
        `Added ${created.length} AI-suggested task(s) tailored to your project state.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to suggest research tasks'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRunGapAnalysis = async () => {
    setBusy(true);
    setError(null);
    try {
      const summary = await researchService.getGapAnalysisAndRecommendations({
        projectId: projectFilter || undefined,
        topicQuery: topicQuery.trim() || undefined,
      });
      setGapSummary(summary);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to analyze research gaps'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleImportRecommendation = async (rec: PaperRecommendationItem) => {
    const targetProject = projectFilter || undefined;
    setBusy(true);
    setError(null);
    try {
      if (rec.doi) {
        await researchService.importPaperByDoi(rec.doi, {
          projectId: targetProject,
        });
      } else {
        await researchService.createPaper({
          projectId: targetProject,
          title: rec.title,
          authors: rec.authors,
          publicationYear: rec.publicationYear ?? undefined,
          publication: rec.publication ?? undefined,
          publicationUrl: rec.url ?? undefined,
        });
      }
      setImportedTitles(prev => ({ ...prev, [rec.title]: true }));
      setStatusNotice(`Imported "${rec.title}" into Research Library.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to import recommended paper'
      );
    } finally {
      setBusy(false);
    }
  };

  const recommendations = useMemo(() => {
    if (!gapSummary || !Array.isArray(gapSummary.recommendations)) return [];
    return gapSummary.recommendations as unknown as PaperRecommendationItem[];
  }, [gapSummary]);

  return (
    <>
      <ViewTitle title="Research Tasks & Gap Analysis — InkWise" />
      <ViewIcon icon="collection" />
      <ViewHeader>
        <div className={styles.headerBar}>
          <div className={styles.headerTitleGroup}>
            <CheckBoxCheckLinearIcon />
            <span>Research Task Manager & Gap Discovery</span>
          </div>
          <div className={styles.quickActionsRow}>
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={busy}
              onClick={() => void handleSuggestTasks()}
            >
              <AiOutlineIcon /> Suggest Tasks with AI
            </button>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={projects.length === 0}
              onClick={() => setShowNewModal(true)}
            >
              <PlusIcon /> New Research Task
            </button>
          </div>
        </div>
      </ViewHeader>
      <ViewBody>
        <div className={styles.pageContainer}>
          <div className={styles.scrollBody}>
            <div className={styles.contentMax}>
              {error ? <div className={styles.emptyBox}>{error}</div> : null}
              {statusNotice ? (
                <div className={styles.heroCard}>
                  <div className={styles.panelHeader}>
                    <span className={styles.rowTitle}>{statusNotice}</span>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => setStatusNotice(null)}
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Collaboration & Summary Metrics */}
              <div className={styles.metricsGrid}>
                <div className={styles.metricCard}>
                  <span className={styles.metricLabel}>Filtered Tasks</span>
                  <span className={styles.metricValue}>
                    {filteredTasks.length}
                  </span>
                  <span className={styles.metricHint}>
                    {completedCount} completed
                  </span>
                </div>
                <div className={styles.metricCard}>
                  <span className={styles.metricLabel}>Completion Rate</span>
                  <span className={styles.metricValue}>
                    {filteredTasks.length > 0
                      ? `${Math.round((completedCount / filteredTasks.length) * 100)}%`
                      : '0%'}
                  </span>
                  <span className={styles.metricHint}>Across 7 categories</span>
                </div>
                <div className={styles.metricCard}>
                  <span className={styles.metricLabel}>Collaboration ACL</span>
                  <span className={styles.metricValue}>Active</span>
                  <span className={styles.metricHint}>
                    Workspace Owner / Admin / Collaborator role-enforced
                  </span>
                </div>
              </div>

              {/* Filter Toolbar */}
              <div className={styles.filterToolbar}>
                <select
                  className={styles.inputControl}
                  value={projectFilter}
                  onChange={e => setProjectFilter(e.target.value)}
                >
                  <option value="">All Research Projects</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
                <select
                  className={styles.inputControl}
                  value={categoryFilter}
                  onChange={e => setCategoryFilter(e.target.value)}
                >
                  <option value="">All 7 Categories</option>
                  {Object.values(ResearchTaskCategory).map(cat => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
                <select
                  className={styles.inputControl}
                  value={statusFilter}
                  onChange={e => setStatusFilter(e.target.value)}
                >
                  <option value="">All Statuses</option>
                  {Object.values(ResearchTaskStatus).map(st => (
                    <option key={st} value={st}>
                      {STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => workbench.open('/research/projects')}
                >
                  Manage Projects
                </button>
              </div>

              {/* Two-column Task Board + Gap Analysis / Recommendations */}
              <div className={styles.twoColumnGrid}>
                <div className={styles.panelCard}>
                  <div className={styles.panelHeader}>
                    <h3 className={styles.panelTitle}>
                      Research Lifecycle Tasks ({filteredTasks.length})
                    </h3>
                  </div>

                  {filteredTasks.length === 0 ? (
                    <div className={styles.emptyBox}>
                      No tasks match these filters yet. Create a manual task or
                      click &quot;Suggest Tasks with AI&quot;.
                    </div>
                  ) : (
                    <div className={styles.listStack}>
                      {filteredTasks.map((task: ResearchTaskObjectType) => (
                        <div key={task.id} className={styles.listRow}>
                          <div className={styles.rowMain}>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                flexWrap: 'wrap',
                              }}
                            >
                              <span
                                className={styles.rowTitle}
                                style={{
                                  textDecoration:
                                    task.status === ResearchTaskStatus.done
                                      ? 'line-through'
                                      : 'none',
                                }}
                              >
                                {task.title}
                              </span>
                              <span className={styles.badgePrimary}>
                                {CATEGORY_LABELS[task.category]}
                              </span>
                              <span
                                className={priorityBadgeClass(task.priority)}
                              >
                                {PRIORITY_LABELS[task.priority]}
                              </span>
                              {task.aiSuggested ? (
                                <span className={styles.badgeSuccess}>
                                  AI Suggested
                                </span>
                              ) : null}
                            </div>
                            <span className={styles.rowMeta}>
                              {projectTitleById.get(task.projectId) ??
                                'Project'}
                              {task.milestone
                                ? ` · Milestone: ${task.milestone}`
                                : ''}
                              {task.dueDate
                                ? ` · Due ${new Date(task.dueDate).toLocaleDateString()}`
                                : ''}
                            </span>
                            {task.description ? (
                              <span
                                className={styles.rowMeta}
                                style={{ whiteSpace: 'normal' }}
                              >
                                {task.description}
                              </span>
                            ) : null}
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                            }}
                          >
                            <select
                              className={styles.inputControl}
                              value={task.status}
                              onChange={e =>
                                void researchService.updateTask({
                                  id: task.id,
                                  status: e.target.value as ResearchTaskStatus,
                                })
                              }
                            >
                              {Object.values(ResearchTaskStatus).map(st => (
                                <option key={st} value={st}>
                                  {STATUS_LABELS[st]}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              className={styles.dangerBtn}
                              onClick={() =>
                                void researchService.deleteTask(task.id)
                              }
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Research Gap Analysis & OpenAlex Paper Recommendations */}
                <div className={styles.panelCard}>
                  <div className={styles.panelHeader}>
                    <h3 className={styles.panelTitle}>
                      Research Gap Analysis & OpenAlex Discovery
                    </h3>
                  </div>
                  <div className={styles.quickActionsRow}>
                    <input
                      className={styles.inputControl}
                      style={{ flex: 1, minWidth: 200 }}
                      value={topicQuery}
                      onChange={e => setTopicQuery(e.target.value)}
                      placeholder="Topic keywords (optional, defaults to project papers)..."
                    />
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      disabled={busy}
                      onClick={() => void handleRunGapAnalysis()}
                    >
                      <SearchIcon />{' '}
                      {busy ? 'Scanning...' : 'Analyze Gaps & Discover'}
                    </button>
                  </div>

                  {!gapSummary ? (
                    <div className={styles.emptyBox}>
                      Run Gap Analysis to detect unanswered limitations across
                      your Literature Review matrix, identify underexplored
                      themes, and fetch real OpenAlex scholarly paper
                      recommendations.
                    </div>
                  ) : (
                    <div className={styles.listStack}>
                      <div>
                        <strong style={{ fontSize: 13 }}>
                          Identified Research Gaps ({gapSummary.gaps.length})
                        </strong>
                        {gapSummary.gaps.length === 0 ? (
                          <div className={styles.rowMeta}>
                            No gaps recorded yet — add Literature Review entries
                            with Limitations or provide a topic query.
                          </div>
                        ) : (
                          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                            {gapSummary.gaps.map((g, idx) => (
                              <li key={idx} style={{ fontSize: 12 }}>
                                {g}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {gapSummary.underexploredThemes.length > 0 ? (
                        <div>
                          <strong style={{ fontSize: 13 }}>
                            Key Themes / Query Terms
                          </strong>
                          <div
                            className={styles.quickActionsRow}
                            style={{ marginTop: 6 }}
                          >
                            {gapSummary.underexploredThemes.map(theme => (
                              <span key={theme} className={styles.badgePrimary}>
                                {theme}
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      <div>
                        <strong style={{ fontSize: 13 }}>
                          Recommended Papers from OpenAlex (
                          {recommendations.length})
                        </strong>
                        {recommendations.length === 0 ? (
                          <div className={styles.rowMeta}>
                            No live OpenAlex results returned (check network or
                            broaden topic query).
                          </div>
                        ) : (
                          <div
                            className={styles.listStack}
                            style={{ marginTop: 8 }}
                          >
                            {recommendations.map((rec, idx) => (
                              <div key={idx} className={styles.listRow}>
                                <div className={styles.rowMain}>
                                  <span className={styles.rowTitle}>
                                    {rec.title}
                                  </span>
                                  <span className={styles.rowMeta}>
                                    {rec.authors.slice(0, 3).join(', ') ||
                                      'Unknown authors'}
                                    {rec.publication
                                      ? ` · ${rec.publication}`
                                      : ''}
                                    {rec.publicationYear
                                      ? ` (${rec.publicationYear})`
                                      : ''}
                                    {` · ${rec.citedByCount} citations`}
                                  </span>
                                  {rec.doi ? (
                                    <span className={styles.rowMeta}>
                                      DOI: {rec.doi}
                                    </span>
                                  ) : null}
                                </div>
                                <button
                                  type="button"
                                  className={
                                    importedTitles[rec.title]
                                      ? styles.secondaryBtn
                                      : styles.primaryBtn
                                  }
                                  disabled={
                                    busy || Boolean(importedTitles[rec.title])
                                  }
                                  onClick={() =>
                                    void handleImportRecommendation(rec)
                                  }
                                >
                                  {importedTitles[rec.title]
                                    ? 'Imported'
                                    : 'Import to Library'}
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Create Research Task Modal */}
        {showNewModal ? (
          <div
            className={styles.modalBackdrop}
            onClick={() => setShowNewModal(false)}
          >
            <form
              className={styles.modalCard}
              onClick={e => e.stopPropagation()}
              onSubmit={e => void handleCreateTask(e)}
            >
              <h3 style={{ margin: 0 }}>Create Research Task</h3>
              <label className={styles.formField}>
                Project *
                <select
                  className={styles.inputControl}
                  value={newProjectId}
                  onChange={e => setNewProjectId(e.target.value)}
                  required
                >
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.formField}>
                Task Title *
                <input
                  className={styles.inputControl}
                  required
                  value={newTitle}
                  onChange={e => setNewTitle(e.target.value)}
                  placeholder="e.g. Synthesize IEEE baselines in Literature Matrix"
                />
              </label>
              <label className={styles.formField}>
                Description
                <textarea
                  className={styles.textareaControl}
                  value={newDesc}
                  onChange={e => setNewDesc(e.target.value)}
                />
              </label>
              <div className={styles.quickActionsRow}>
                <label className={styles.formField} style={{ flex: 1 }}>
                  Category
                  <select
                    className={styles.inputControl}
                    value={newCategory}
                    onChange={e =>
                      setNewCategory(e.target.value as ResearchTaskCategory)
                    }
                  >
                    {Object.values(ResearchTaskCategory).map(cat => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.formField} style={{ flex: 1 }}>
                  Priority
                  <select
                    className={styles.inputControl}
                    value={newPriority}
                    onChange={e =>
                      setNewPriority(e.target.value as ResearchTaskPriority)
                    }
                  >
                    {Object.values(ResearchTaskPriority).map(pr => (
                      <option key={pr} value={pr}>
                        {PRIORITY_LABELS[pr]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className={styles.quickActionsRow}>
                <label className={styles.formField} style={{ flex: 1 }}>
                  Milestone (optional)
                  <input
                    className={styles.inputControl}
                    value={newMilestone}
                    onChange={e => setNewMilestone(e.target.value)}
                    placeholder="e.g. Camera-Ready Submission"
                  />
                </label>
                <label className={styles.formField} style={{ flex: 1 }}>
                  Due Date (optional)
                  <input
                    type="date"
                    className={styles.inputControl}
                    value={newDueDate}
                    onChange={e => setNewDueDate(e.target.value)}
                  />
                </label>
              </div>
              <div className={styles.panelHeader}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setShowNewModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={busy}
                >
                  {busy ? 'Saving...' : 'Create Task'}
                </button>
              </div>
            </form>
          </div>
        ) : null}
      </ViewBody>
    </>
  );
};

export const Component = ResearchTasksPage;
