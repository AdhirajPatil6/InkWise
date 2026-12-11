import {
  CitationStyleType,
  type ResearchProjectObjectType,
  type ResearchProjectStatus,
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
import { FolderIcon, PlusIcon } from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';

import * as styles from '../research.css';

interface ProjectFormState {
  title: string;
  description: string;
  objectivesText: string;
  questionsText: string;
  milestonesText: string;
  status: ResearchProjectStatus;
}

const EMPTY_FORM: ProjectFormState = {
  title: '',
  description: '',
  objectivesText: '',
  questionsText: '',
  milestonesText: '',
  status: 'active' as ResearchProjectStatus,
};

function parseLines(text: string): string[] {
  return text
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean);
}

export const ResearchProjectsPage = () => {
  const { projectId } = useParams<{ projectId?: string }>();
  const researchService = useService(ResearchService);
  const workbench = useService(WorkbenchService).workbench;

  const projects = useLiveData(researchService.projects$);
  const papers = useLiveData(researchService.papers$);

  const [selectedId, setSelectedId] = useState<string | null>(
    projectId ?? null
  );
  const [showModal, setShowModal] = useState(false);
  const [editingProject, setEditingProject] =
    useState<ResearchProjectObjectType | null>(null);
  const [form, setForm] = useState<ProjectFormState>(EMPTY_FORM);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setError(null);
      await Promise.all([
        researchService.listProjects(),
        researchService.listPapers(),
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load projects');
    }
  }, [researchService]);

  useEffect(() => {
    loadData().catch(() => undefined);
  }, [loadData]);

  useEffect(() => {
    if (projectId) {
      setSelectedId(projectId);
    }
  }, [projectId]);

  const filteredProjects = useMemo(() => {
    if (statusFilter === 'all') return projects;
    return projects.filter(p => p.status === statusFilter);
  }, [projects, statusFilter]);

  const activeProject = useMemo(() => {
    if (selectedId) {
      return (
        projects.find(p => p.id === selectedId) ?? filteredProjects[0] ?? null
      );
    }
    return filteredProjects[0] ?? null;
  }, [filteredProjects, projects, selectedId]);

  const scopedPapers = useMemo(() => {
    if (!activeProject) return [];
    return papers.filter(p => p.projectId === activeProject.id);
  }, [activeProject, papers]);

  const openCreateModal = () => {
    setEditingProject(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  const openEditModal = (project: ResearchProjectObjectType) => {
    setEditingProject(project);
    const obj = Array.isArray(project.objectives) ? project.objectives : [];
    const qs = Array.isArray(project.researchQuestions)
      ? project.researchQuestions
      : [];
    const tl = Array.isArray(project.timeline) ? project.timeline : [];
    setForm({
      title: project.title,
      description: project.description ?? '',
      objectivesText: obj.map(String).join('\n'),
      questionsText: qs.map(String).join('\n'),
      milestonesText: tl
        .map((item: any) =>
          typeof item === 'string'
            ? item
            : `${item.phase ?? item.title ?? ''}${item.targetDate ? ` (${item.targetDate})` : ''}`
        )
        .filter(Boolean)
        .join('\n'),
      status: project.status,
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const timeline = parseLines(form.milestonesText).map(line => {
        const match = line.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
        if (match) {
          return { phase: match[1].trim(), targetDate: match[2].trim() };
        }
        return { phase: line };
      });
      if (editingProject) {
        const updated = await researchService.updateProject({
          id: editingProject.id,
          title: form.title.trim(),
          description: form.description.trim() || undefined,
          objectives: parseLines(form.objectivesText),
          researchQuestions: parseLines(form.questionsText),
          timeline: timeline as any,
          status: form.status,
        });
        setSelectedId(updated.id);
      } else {
        const created = await researchService.createProject({
          title: form.title.trim(),
          description: form.description.trim() || undefined,
          objectives: parseLines(form.objectivesText),
          researchQuestions: parseLines(form.questionsText),
          timeline: timeline as any,
        });
        setSelectedId(created.id);
      }
      setShowModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save project');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      await researchService.deleteProject(id);
      if (selectedId === id) {
        setSelectedId(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete project');
    }
  };

  return (
    <>
      <ViewTitle title="Research Projects — InkWise" />
      <ViewIcon icon="collection" />
      <ViewHeader>
        <div className={styles.headerBar}>
          <div className={styles.headerTitleGroup}>
            <FolderIcon />
            <span>Research Projects</span>
          </div>
          <div className={styles.quickActionsRow}>
            <select
              className={styles.inputControl}
              aria-label="Filter project status"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="archived">Archived</option>
            </select>
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={openCreateModal}
              data-testid="create-research-project-btn"
            >
              <PlusIcon /> New Project
            </button>
          </div>
        </div>
      </ViewHeader>
      <ViewBody>
        <div className={styles.pageContainer}>
          <div className={styles.scrollBody}>
            <div className={styles.contentMax}>
              {error ? <div className={styles.emptyBox}>{error}</div> : null}

              <div className={styles.twoColumnGrid}>
                <div className={styles.panelCard}>
                  <div className={styles.panelHeader}>
                    <h2 className={styles.panelTitle}>
                      Projects ({filteredProjects.length})
                    </h2>
                  </div>
                  {filteredProjects.length === 0 ? (
                    <div className={styles.emptyBox}>
                      No research projects yet. Create a project to organize
                      papers, research questions, milestones, and drafts.
                    </div>
                  ) : (
                    <div className={styles.listStack}>
                      {filteredProjects.map(project => {
                        const isSelected = activeProject?.id === project.id;
                        const count = papers.filter(
                          p => p.projectId === project.id
                        ).length;
                        return (
                          <div
                            key={project.id}
                            className={styles.listRow}
                            style={{
                              cursor: 'pointer',
                              borderColor: isSelected
                                ? 'var(--affine-primary-color)'
                                : undefined,
                            }}
                            onClick={() => {
                              setSelectedId(project.id);
                              workbench.open(
                                `/research/projects/${project.id}`
                              );
                            }}
                          >
                            <div className={styles.rowMain}>
                              <span className={styles.rowTitle}>
                                {project.title}
                              </span>
                              <span className={styles.rowMeta}>
                                {count} paper{count === 1 ? '' : 's'}
                                {project.description
                                  ? ` · ${project.description}`
                                  : ''}
                              </span>
                            </div>
                            <span
                              className={
                                project.status === 'completed'
                                  ? styles.badgeSuccess
                                  : project.status === 'active'
                                    ? styles.badgePrimary
                                    : styles.badge
                              }
                            >
                              {project.status}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className={styles.panelCard}>
                  {activeProject ? (
                    <>
                      <div className={styles.panelHeader}>
                        <div>
                          <h2 className={styles.panelTitle}>
                            {activeProject.title}
                          </h2>
                          <span className={styles.rowMeta}>
                            Status: {activeProject.status}
                          </span>
                        </div>
                        <div className={styles.quickActionsRow}>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            onClick={() => openEditModal(activeProject)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className={styles.dangerBtn}
                            onClick={() => void handleDelete(activeProject.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </div>

                      {activeProject.description ? (
                        <p className={styles.heroSubtitle}>
                          {activeProject.description}
                        </p>
                      ) : null}

                      <div>
                        <strong style={{ fontSize: 13 }}>Objectives</strong>
                        {Array.isArray(activeProject.objectives) &&
                        activeProject.objectives.length > 0 ? (
                          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                            {activeProject.objectives.map(
                              (obj: any, idx: number) => (
                                <li key={idx} style={{ fontSize: 13 }}>
                                  {String(obj)}
                                </li>
                              )
                            )}
                          </ul>
                        ) : (
                          <div className={styles.rowMeta}>
                            No objectives added yet.
                          </div>
                        )}
                      </div>

                      <div>
                        <strong style={{ fontSize: 13 }}>
                          Research Questions
                        </strong>
                        {Array.isArray(activeProject.researchQuestions) &&
                        activeProject.researchQuestions.length > 0 ? (
                          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                            {activeProject.researchQuestions.map(
                              (q: any, idx: number) => (
                                <li key={idx} style={{ fontSize: 13 }}>
                                  {String(q)}
                                </li>
                              )
                            )}
                          </ul>
                        ) : (
                          <div className={styles.rowMeta}>
                            No research questions added yet.
                          </div>
                        )}
                      </div>

                      <div>
                        <strong style={{ fontSize: 13 }}>Timeline</strong>
                        {Array.isArray(activeProject.timeline) &&
                        activeProject.timeline.length > 0 ? (
                          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                            {activeProject.timeline.map(
                              (item: any, idx: number) => (
                                <li key={idx} style={{ fontSize: 13 }}>
                                  {item.phase ?? item.title ?? String(item)}
                                  {item.targetDate
                                    ? ` — ${item.targetDate}`
                                    : ''}
                                </li>
                              )
                            )}
                          </ul>
                        ) : (
                          <div className={styles.rowMeta}>
                            No milestones added yet.
                          </div>
                        )}
                      </div>

                      <div className={styles.panelHeader}>
                        <strong style={{ fontSize: 13 }}>
                          Linked Papers ({scopedPapers.length})
                        </strong>
                        <div className={styles.quickActionsRow}>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            onClick={() =>
                              workbench.open(
                                `/research/library?projectId=${activeProject.id}`
                              )
                            }
                          >
                            Add / View Papers
                          </button>
                          <button
                            type="button"
                            className={styles.primaryBtn}
                            onClick={() => {
                              researchService
                                .createDocument({
                                  title: `${activeProject.title} — IEEE Paper`,
                                  templateType:
                                    ResearchTemplateType.ieee_conference,
                                  citationStyle: CitationStyleType.ieee,
                                  projectId: activeProject.id,
                                })
                                .then(created => {
                                  workbench.openDoc(created.docId);
                                  workbench.openSidebar();
                                })
                                .catch(e =>
                                  setError(
                                    e instanceof Error
                                      ? e.message
                                      : 'Failed to create document'
                                  )
                                );
                            }}
                          >
                            Start IEEE Paper
                          </button>
                        </div>
                      </div>

                      {scopedPapers.length > 0 ? (
                        <div className={styles.listStack}>
                          {scopedPapers.map(paper => (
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
                                  ).join(', ') || 'Unknown authors'}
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
                      ) : null}
                    </>
                  ) : (
                    <div className={styles.emptyBox}>
                      Select or create a project to view details.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {showModal ? (
          <div
            className={styles.modalBackdrop}
            onClick={() => setShowModal(false)}
          >
            <form
              className={styles.modalCard}
              onClick={e => e.stopPropagation()}
              onSubmit={e => void handleSave(e)}
            >
              <h3 style={{ margin: 0 }}>
                {editingProject
                  ? 'Edit Research Project'
                  : 'Create Research Project'}
              </h3>
              <label className={styles.formField}>
                Project Title *
                <input
                  className={styles.inputControl}
                  required
                  value={form.title}
                  onChange={e =>
                    setForm(prev => ({ ...prev, title: e.target.value }))
                  }
                  placeholder="e.g. Efficient Multimodal Transformers for Clinical Imaging"
                />
              </label>
              <label className={styles.formField}>
                Description
                <textarea
                  className={styles.textareaControl}
                  value={form.description}
                  onChange={e =>
                    setForm(prev => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Scope, hypothesis, target conference..."
                />
              </label>
              {editingProject ? (
                <label className={styles.formField}>
                  Status
                  <select
                    className={styles.inputControl}
                    value={form.status}
                    onChange={e =>
                      setForm(prev => ({
                        ...prev,
                        status: e.target.value as ResearchProjectStatus,
                      }))
                    }
                  >
                    <option value="active">Active</option>
                    <option value="completed">Completed</option>
                    <option value="archived">Archived</option>
                  </select>
                </label>
              ) : null}
              <label className={styles.formField}>
                Objectives (one per line)
                <textarea
                  className={styles.textareaControl}
                  value={form.objectivesText}
                  onChange={e =>
                    setForm(prev => ({
                      ...prev,
                      objectivesText: e.target.value,
                    }))
                  }
                  placeholder="Survey 2023-2026 baselines&#10;Design quantized attention layer"
                />
              </label>
              <label className={styles.formField}>
                Research Questions (one per line)
                <textarea
                  className={styles.textareaControl}
                  value={form.questionsText}
                  onChange={e =>
                    setForm(prev => ({
                      ...prev,
                      questionsText: e.target.value,
                    }))
                  }
                  placeholder="RQ1: How does token pruning affect diagnostic recall?"
                />
              </label>
              <label className={styles.formField}>
                Milestones (one per line, optional &quot;(YYYY-MM-DD)&quot;)
                <textarea
                  className={styles.textareaControl}
                  value={form.milestonesText}
                  onChange={e =>
                    setForm(prev => ({
                      ...prev,
                      milestonesText: e.target.value,
                    }))
                  }
                  placeholder="Literature Review Complete (2026-12-15)&#10;IEEE Draft Submission (2027-01-10)"
                />
              </label>
              <div className={styles.panelHeader}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setShowModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={saving || !form.title.trim()}
                >
                  {saving
                    ? 'Saving...'
                    : editingProject
                      ? 'Save Changes'
                      : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        ) : null}
      </ViewBody>
    </>
  );
};

export const Component = ResearchProjectsPage;
