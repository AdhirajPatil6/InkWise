import { GardenCanvas } from '@affine/core/desktop/pages/workspace/idea-garden/garden-canvas';
import {
  type PaperAnalysisFields,
  type ResearchPaperObjectType,
  ResearchReadingStatus,
  ResearchService,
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
  DownloadIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  UploadIcon,
} from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { ResearchAiAssistantModal } from '../components/research-ai-panel';
import * as styles from '../research.css';

type ImportMode = 'none' | 'doi' | 'url' | 'manual';

const STATUS_LABELS: Record<string, string> = {
  unread: 'Unread',
  reading: 'Currently Reading',
  completed: 'Completed',
  important: 'Important',
};

function splitCommaList(value: string): string[] {
  return value
    .split(',')
    .map(v => v.trim())
    .filter(Boolean);
}

export const ResearchLibraryPage = () => {
  const researchService = useService(ResearchService);
  const workbench = useService(WorkbenchService).workbench;
  const [searchParams] = useSearchParams();
  const initialProject = searchParams.get('projectId') ?? '';

  const papers = useLiveData(researchService.papers$);
  const projects = useLiveData(researchService.projects$);
  const loading = useLiveData(researchService.loadingLibrary$);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [projectIdFilter, setProjectIdFilter] = useState(initialProject);
  const [analyzingPaperId, setAnalyzingPaperId] = useState<string | null>(null);
  const [aiModalPaperId, setAiModalPaperId] = useState<string | null>(null);
  const [authorFilter, setAuthorFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [venueFilter, setVenueFilter] = useState('');
  const [topicFilter, setTopicFilter] = useState('');
  const [collectionFilter, setCollectionFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [viewMode, setViewMode] = useState<'canvas' | 'list'>('canvas');

  const [selectedPaper, setSelectedPaper] =
    useState<ResearchPaperObjectType | null>(null);
  const [modalMode, setModalMode] = useState<ImportMode>('none');
  const [doiInput, setDoiInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [importProjectId, setImportProjectId] = useState(initialProject);
  const [importCollection, setImportCollection] = useState('');
  const [importTags, setImportTags] = useState('');

  const [manualForm, setManualForm] = useState({
    title: '',
    authors: '',
    publicationYear: '',
    publication: '',
    doi: '',
    publicationUrl: '',
    abstract: '',
    keywords: '',
    tags: '',
    collectionName: '',
    projectId: initialProject,
    readingStatus: ResearchReadingStatus.unread,
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshLibrary = useCallback(async () => {
    setError(null);
    try {
      await Promise.all([
        researchService.listProjects(),
        researchService.listPapers({
          projectId: projectIdFilter || undefined,
          query: query.trim() || undefined,
          author: authorFilter.trim() || undefined,
          publicationYear: yearFilter ? Number(yearFilter) : undefined,
          publication: venueFilter.trim() || undefined,
          topic: topicFilter.trim() || undefined,
          collectionName: collectionFilter || undefined,
          readingStatus:
            statusFilter !== 'all'
              ? (statusFilter as ResearchReadingStatus)
              : undefined,
          isFavorite: favoritesOnly ? true : undefined,
        }),
      ]);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Failed to load Research Library'
      );
    }
  }, [
    authorFilter,
    collectionFilter,
    favoritesOnly,
    projectIdFilter,
    query,
    researchService,
    statusFilter,
    topicFilter,
    venueFilter,
    yearFilter,
  ]);

  useEffect(() => {
    refreshLibrary().catch(() => undefined);
  }, [refreshLibrary]);

  const collections = useMemo(() => {
    const set = new Set<string>();
    for (const p of papers) {
      if (p.collectionName) set.add(p.collectionName);
    }
    return Array.from(set).sort();
  }, [papers]);

  const handlePdfUpload = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const created = await researchService.uploadPaperPdf(file, {
        projectId: projectIdFilter || undefined,
        collectionName: collectionFilter || undefined,
      });
      setSelectedPaper(created);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF upload failed');
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleImportDoi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doiInput.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const created = await researchService.importPaperByDoi(doiInput.trim(), {
        projectId: importProjectId || undefined,
        collectionName: importCollection.trim() || undefined,
        tags: splitCommaList(importTags),
      });
      setSelectedPaper(created);
      setDoiInput('');
      setModalMode('none');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'DOI import failed');
    } finally {
      setBusy(false);
    }
  };

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const created = await researchService.importPaperByUrl(urlInput.trim(), {
        projectId: importProjectId || undefined,
        collectionName: importCollection.trim() || undefined,
        tags: splitCommaList(importTags),
      });
      setSelectedPaper(created);
      setUrlInput('');
      setModalMode('none');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'URL import failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualForm.title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const created = await researchService.createPaper({
        title: manualForm.title.trim(),
        authors: splitCommaList(manualForm.authors),
        publicationYear: manualForm.publicationYear
          ? Number(manualForm.publicationYear)
          : undefined,
        publication: manualForm.publication.trim() || undefined,
        doi: manualForm.doi.trim() || undefined,
        publicationUrl: manualForm.publicationUrl.trim() || undefined,
        abstract: manualForm.abstract.trim() || undefined,
        keywords: splitCommaList(manualForm.keywords),
        tags: splitCommaList(manualForm.tags),
        collectionName: manualForm.collectionName.trim() || undefined,
        projectId: manualForm.projectId || undefined,
        readingStatus: manualForm.readingStatus,
      });
      setSelectedPaper(created);
      setModalMode('none');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create paper');
    } finally {
      setBusy(false);
    }
  };

  const toggleFavorite = async (paper: ResearchPaperObjectType) => {
    const updated = await researchService.updatePaper({
      id: paper.id,
      isFavorite: !paper.isFavorite,
    });
    if (selectedPaper?.id === updated.id) setSelectedPaper(updated);
  };

  const updateReadingStatus = async (
    paper: ResearchPaperObjectType,
    readingStatus: ResearchReadingStatus
  ) => {
    const updated = await researchService.updatePaper({
      id: paper.id,
      readingStatus,
    });
    if (selectedPaper?.id === updated.id) setSelectedPaper(updated);
  };

  const updateCollectionOrTags = async (
    paper: ResearchPaperObjectType,
    collectionName: string,
    tagsCsv: string
  ) => {
    const updated = await researchService.updatePaper({
      id: paper.id,
      collectionName: collectionName.trim() || null,
      tags: splitCommaList(tagsCsv),
    });
    setSelectedPaper(updated);
  };

  return (
    <>
      <ViewTitle title="Research Library — InkWise" />
      <ViewIcon icon="collection" />
      <ViewHeader>
        <div className={styles.headerBar}>
          <div className={styles.headerTitleGroup}>
            <BookPanelIcon />
            <span>Research Library</span>
            <button
              type="button"
              className={
                viewMode === 'canvas' ? styles.primaryBtn : styles.secondaryBtn
              }
              onClick={() => setViewMode('canvas')}
            >
              Canvas Board
            </button>
            <button
              type="button"
              className={
                viewMode === 'list' ? styles.primaryBtn : styles.secondaryBtn
              }
              onClick={() => setViewMode('list')}
            >
              Paper List
            </button>
          </div>
          <div className={styles.quickActionsRow}>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              style={{ display: 'none' }}
              onChange={e => void handlePdfUpload(e.target.files)}
            />
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              data-testid="upload-paper-pdf-btn"
            >
              <UploadIcon /> {busy ? 'Uploading...' : 'Upload PDF'}
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setModalMode('doi')}
            >
              Import DOI
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setModalMode('url')}
            >
              Import URL
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setModalMode('manual')}
            >
              <PlusIcon /> Add Manually
            </button>
          </div>
        </div>
      </ViewHeader>
      <ViewBody>
        <div className={styles.pageContainer}>
          {viewMode === 'canvas' ? (
            <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
              <GardenCanvas />
            </div>
          ) : (
            <div className={styles.scrollBody}>
              <div className={styles.contentMax}>
                {error ? <div className={styles.emptyBox}>{error}</div> : null}

                <div className={styles.filterToolbar}>
                  <SearchIcon />
                  <input
                    className={styles.inputControl}
                    style={{ minWidth: 220, flex: 1 }}
                    placeholder="Search title, abstract, keywords, DOI..."
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                  />
                  <input
                    className={styles.inputControl}
                    style={{ width: 140 }}
                    placeholder="Author"
                    value={authorFilter}
                    onChange={e => setAuthorFilter(e.target.value)}
                  />
                  <input
                    className={styles.inputControl}
                    style={{ width: 90 }}
                    type="number"
                    placeholder="Year"
                    value={yearFilter}
                    onChange={e => setYearFilter(e.target.value)}
                  />
                  <input
                    className={styles.inputControl}
                    style={{ width: 150 }}
                    placeholder="Journal / Conf"
                    value={venueFilter}
                    onChange={e => setVenueFilter(e.target.value)}
                  />
                  <input
                    className={styles.inputControl}
                    style={{ width: 130 }}
                    placeholder="Topic / Tag"
                    value={topicFilter}
                    onChange={e => setTopicFilter(e.target.value)}
                  />
                  <select
                    className={styles.inputControl}
                    value={collectionFilter}
                    onChange={e => setCollectionFilter(e.target.value)}
                    aria-label="Filter collection"
                  >
                    <option value="">All Collections</option>
                    {collections.map(c => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <select
                    className={styles.inputControl}
                    value={projectIdFilter}
                    onChange={e => setProjectIdFilter(e.target.value)}
                    aria-label="Filter project"
                  >
                    <option value="">All Projects</option>
                    {projects.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                  <select
                    className={styles.inputControl}
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value)}
                    aria-label="Filter reading status"
                  >
                    <option value="all">All Statuses</option>
                    <option value="unread">Unread</option>
                    <option value="reading">Currently Reading</option>
                    <option value="completed">Completed</option>
                    <option value="important">Important</option>
                  </select>
                  <button
                    type="button"
                    className={
                      favoritesOnly ? styles.primaryBtn : styles.secondaryBtn
                    }
                    onClick={() => setFavoritesOnly(v => !v)}
                  >
                    <StarIcon /> Favorites
                  </button>
                </div>

                <div className={styles.twoColumnGrid}>
                  <div className={styles.panelCard}>
                    <div className={styles.panelHeader}>
                      <h2 className={styles.panelTitle}>
                        Papers ({papers.length}){loading ? ' · Loading...' : ''}
                      </h2>
                    </div>

                    {papers.length === 0 ? (
                      <div className={styles.emptyBox}>
                        No research papers match your filters. Upload a PDF,
                        import via DOI/URL, or add a record manually.
                      </div>
                    ) : (
                      <div className={styles.listStack}>
                        {papers.map(paper => {
                          const authors = Array.isArray(paper.authors)
                            ? paper.authors
                            : [];
                          const tags = Array.isArray(paper.tags)
                            ? paper.tags
                            : [];
                          const isSelected = selectedPaper?.id === paper.id;
                          return (
                            <div
                              key={paper.id}
                              className={styles.listRow}
                              style={{
                                cursor: 'pointer',
                                borderColor: isSelected
                                  ? 'var(--affine-primary-color)'
                                  : undefined,
                              }}
                              onClick={() => setSelectedPaper(paper)}
                            >
                              <div className={styles.rowMain}>
                                <span className={styles.rowTitle}>
                                  {paper.title}
                                </span>
                                <span className={styles.rowMeta}>
                                  {authors.join(', ') || 'Unknown authors'}
                                  {paper.publicationYear
                                    ? ` · ${paper.publicationYear}`
                                    : ''}
                                  {paper.publication
                                    ? ` · ${paper.publication}`
                                    : ''}
                                </span>
                                <div className={styles.quickActionsRow}>
                                  <span
                                    className={
                                      paper.readingStatus === 'completed'
                                        ? styles.badgeSuccess
                                        : paper.readingStatus === 'important'
                                          ? styles.badgeWarning
                                          : styles.badgePrimary
                                    }
                                  >
                                    {STATUS_LABELS[paper.readingStatus] ??
                                      paper.readingStatus}
                                  </span>
                                  {paper.collectionName ? (
                                    <span className={styles.badge}>
                                      {paper.collectionName}
                                    </span>
                                  ) : null}
                                  {paper.pdfBlobKey ? (
                                    <span className={styles.badge}>PDF</span>
                                  ) : null}
                                  {tags.slice(0, 3).map(tag => (
                                    <span key={tag} className={styles.badge}>
                                      #{tag}
                                    </span>
                                  ))}
                                </div>
                              </div>
                              <div
                                className={styles.quickActionsRow}
                                onClick={e => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  className={styles.secondaryBtn}
                                  title={
                                    paper.isFavorite
                                      ? 'Remove favorite'
                                      : 'Mark favorite'
                                  }
                                  onClick={() => void toggleFavorite(paper)}
                                >
                                  {paper.isFavorite ? '★' : '☆'}
                                </button>
                                <button
                                  type="button"
                                  className={styles.primaryBtn}
                                  onClick={() =>
                                    workbench.open(
                                      `/research/reader/${paper.id}`
                                    )
                                  }
                                >
                                  Read
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className={styles.panelCard}>
                    {selectedPaper ? (
                      <PaperInspector
                        paper={
                          papers.find(p => p.id === selectedPaper.id) ??
                          selectedPaper
                        }
                        analyzing={analyzingPaperId === selectedPaper.id}
                        onAnalyzePaper={async () => {
                          setAnalyzingPaperId(selectedPaper.id);
                          try {
                            await researchService.analyzeResearchPaper(
                              selectedPaper.id
                            );
                          } finally {
                            setAnalyzingPaperId(null);
                          }
                        }}
                        onAskAi={() => setAiModalPaperId(selectedPaper.id)}
                        onOpenReader={() =>
                          workbench.open(`/research/reader/${selectedPaper.id}`)
                        }
                        onDownloadPdf={() => {
                          window.open(
                            researchService.getPaperPdfDownloadUrl(
                              selectedPaper.id
                            ),
                            '_blank',
                            'noopener'
                          );
                        }}
                        onStatusChange={status =>
                          void updateReadingStatus(selectedPaper, status)
                        }
                        onSaveTaxonomy={(collectionName, tagsCsv) =>
                          void updateCollectionOrTags(
                            selectedPaper,
                            collectionName,
                            tagsCsv
                          )
                        }
                        onOpenNotes={() => {
                          if (selectedPaper.personalNotesDocId) {
                            workbench.openDoc(selectedPaper.personalNotesDocId);
                          } else {
                            researchService
                              .saveQuoteToNotes(selectedPaper, {
                                text:
                                  selectedPaper.abstract ||
                                  `Notes for ${selectedPaper.title}`,
                                pageNumber: 1,
                                openAfterSave: true,
                              })
                              .catch(() => undefined);
                          }
                        }}
                        onDelete={() => {
                          researchService
                            .deletePaper(selectedPaper.id)
                            .then(() => {
                              setSelectedPaper(null);
                            })
                            .catch(() => undefined);
                        }}
                      />
                    ) : (
                      <div className={styles.emptyBox}>
                        Select a paper from the library to inspect metadata,
                        abstract, reading status, collections, or open it in the
                        Research Paper Reader.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {modalMode === 'doi' ? (
          <div
            className={styles.modalBackdrop}
            onClick={() => setModalMode('none')}
          >
            <form
              className={styles.modalCard}
              onClick={e => e.stopPropagation()}
              onSubmit={e => void handleImportDoi(e)}
            >
              <h3 style={{ margin: 0 }}>Import Paper by DOI</h3>
              <label className={styles.formField}>
                DOI (e.g. 10.1109/5.771073)
                <input
                  className={styles.inputControl}
                  required
                  value={doiInput}
                  onChange={e => setDoiInput(e.target.value)}
                  placeholder="10.1145/..."
                />
              </label>
              <label className={styles.formField}>
                Project (optional)
                <select
                  className={styles.inputControl}
                  value={importProjectId}
                  onChange={e => setImportProjectId(e.target.value)}
                >
                  <option value="">None</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.formField}>
                Collection & Tags (comma-separated)
                <div className={styles.quickActionsRow}>
                  <input
                    className={styles.inputControl}
                    style={{ flex: 1 }}
                    placeholder="Collection"
                    value={importCollection}
                    onChange={e => setImportCollection(e.target.value)}
                  />
                  <input
                    className={styles.inputControl}
                    style={{ flex: 1 }}
                    placeholder="tag1, tag2"
                    value={importTags}
                    onChange={e => setImportTags(e.target.value)}
                  />
                </div>
              </label>
              <div className={styles.panelHeader}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setModalMode('none')}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={busy}
                >
                  {busy ? 'Importing...' : 'Import via Crossref / OpenAlex'}
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {modalMode === 'url' ? (
          <div
            className={styles.modalBackdrop}
            onClick={() => setModalMode('none')}
          >
            <form
              className={styles.modalCard}
              onClick={e => e.stopPropagation()}
              onSubmit={e => void handleImportUrl(e)}
            >
              <h3 style={{ margin: 0 }}>Import Paper by URL</h3>
              <p className={styles.rowMeta}>
                Supports arXiv URLs (with automatic PDF download), doi.org URLs,
                direct PDF links, and academic landing pages.
              </p>
              <label className={styles.formField}>
                Paper URL
                <input
                  className={styles.inputControl}
                  type="url"
                  required
                  value={urlInput}
                  onChange={e => setUrlInput(e.target.value)}
                  placeholder="https://arxiv.org/abs/1706.03762"
                />
              </label>
              <label className={styles.formField}>
                Project (optional)
                <select
                  className={styles.inputControl}
                  value={importProjectId}
                  onChange={e => setImportProjectId(e.target.value)}
                >
                  <option value="">None</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>
              <div className={styles.panelHeader}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setModalMode('none')}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={busy}
                >
                  {busy ? 'Importing...' : 'Import from URL'}
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {modalMode === 'manual' ? (
          <div
            className={styles.modalBackdrop}
            onClick={() => setModalMode('none')}
          >
            <form
              className={styles.modalCard}
              onClick={e => e.stopPropagation()}
              onSubmit={e => void handleCreateManual(e)}
            >
              <h3 style={{ margin: 0 }}>Add Paper Record Manually</h3>
              <label className={styles.formField}>
                Title *
                <input
                  className={styles.inputControl}
                  required
                  value={manualForm.title}
                  onChange={e =>
                    setManualForm(f => ({ ...f, title: e.target.value }))
                  }
                />
              </label>
              <label className={styles.formField}>
                Authors (comma-separated)
                <input
                  className={styles.inputControl}
                  value={manualForm.authors}
                  onChange={e =>
                    setManualForm(f => ({ ...f, authors: e.target.value }))
                  }
                  placeholder="A. Vaswani, N. Shazeer"
                />
              </label>
              <div className={styles.quickActionsRow}>
                <label className={styles.formField} style={{ flex: 1 }}>
                  Publication Year
                  <input
                    className={styles.inputControl}
                    type="number"
                    value={manualForm.publicationYear}
                    onChange={e =>
                      setManualForm(f => ({
                        ...f,
                        publicationYear: e.target.value,
                      }))
                    }
                  />
                </label>
                <label className={styles.formField} style={{ flex: 2 }}>
                  Journal / Conference
                  <input
                    className={styles.inputControl}
                    value={manualForm.publication}
                    onChange={e =>
                      setManualForm(f => ({
                        ...f,
                        publication: e.target.value,
                      }))
                    }
                  />
                </label>
              </div>
              <div className={styles.quickActionsRow}>
                <label className={styles.formField} style={{ flex: 1 }}>
                  DOI
                  <input
                    className={styles.inputControl}
                    value={manualForm.doi}
                    onChange={e =>
                      setManualForm(f => ({ ...f, doi: e.target.value }))
                    }
                  />
                </label>
                <label className={styles.formField} style={{ flex: 1 }}>
                  Collection
                  <input
                    className={styles.inputControl}
                    value={manualForm.collectionName}
                    onChange={e =>
                      setManualForm(f => ({
                        ...f,
                        collectionName: e.target.value,
                      }))
                    }
                  />
                </label>
              </div>
              <label className={styles.formField}>
                Publication URL
                <input
                  className={styles.inputControl}
                  value={manualForm.publicationUrl}
                  onChange={e =>
                    setManualForm(f => ({
                      ...f,
                      publicationUrl: e.target.value,
                    }))
                  }
                />
              </label>
              <label className={styles.formField}>
                Abstract
                <textarea
                  className={styles.textareaControl}
                  value={manualForm.abstract}
                  onChange={e =>
                    setManualForm(f => ({ ...f, abstract: e.target.value }))
                  }
                />
              </label>
              <div className={styles.quickActionsRow}>
                <label className={styles.formField} style={{ flex: 1 }}>
                  Keywords (comma-separated)
                  <input
                    className={styles.inputControl}
                    value={manualForm.keywords}
                    onChange={e =>
                      setManualForm(f => ({ ...f, keywords: e.target.value }))
                    }
                  />
                </label>
                <label className={styles.formField} style={{ flex: 1 }}>
                  Tags (comma-separated)
                  <input
                    className={styles.inputControl}
                    value={manualForm.tags}
                    onChange={e =>
                      setManualForm(f => ({ ...f, tags: e.target.value }))
                    }
                  />
                </label>
              </div>
              <div className={styles.panelHeader}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setModalMode('none')}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={busy}
                >
                  {busy ? 'Saving...' : 'Save Paper'}
                </button>
              </div>
            </form>
          </div>
        ) : null}
        <ResearchAiAssistantModal
          open={!!aiModalPaperId}
          onClose={() => setAiModalPaperId(null)}
          initialMode="paper_analysis"
          paperId={aiModalPaperId ?? undefined}
          projectId={projectIdFilter || undefined}
        />
      </ViewBody>
    </>
  );
};

const PaperInspector = ({
  paper,
  analyzing,
  onAnalyzePaper,
  onAskAi,
  onOpenReader,
  onDownloadPdf,
  onStatusChange,
  onSaveTaxonomy,
  onOpenNotes,
  onDelete,
}: {
  paper: ResearchPaperObjectType;
  analyzing: boolean;
  onAnalyzePaper: () => Promise<void>;
  onAskAi: () => void;
  onOpenReader: () => void;
  onDownloadPdf: () => void;
  onStatusChange: (status: ResearchReadingStatus) => void;
  onSaveTaxonomy: (collectionName: string, tagsCsv: string) => void;
  onOpenNotes: () => void;
  onDelete: () => void;
}) => {
  const [collectionInput, setCollectionInput] = useState(
    paper.collectionName ?? ''
  );
  const [tagsInput, setTagsInput] = useState(
    (Array.isArray(paper.tags) ? paper.tags : []).join(', ')
  );

  useEffect(() => {
    setCollectionInput(paper.collectionName ?? '');
    setTagsInput((Array.isArray(paper.tags) ? paper.tags : []).join(', '));
  }, [paper]);

  const authors = Array.isArray(paper.authors) ? paper.authors : [];
  const keywords = Array.isArray(paper.keywords) ? paper.keywords : [];

  return (
    <>
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle}>{paper.title}</h2>
        <div className={styles.quickActionsRow}>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={onOpenReader}
          >
            Open Reader
          </button>
          {paper.pdfBlobKey ? (
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={onDownloadPdf}
            >
              <DownloadIcon /> PDF
            </button>
          ) : null}
        </div>
      </div>

      <div className={styles.rowMeta}>
        {authors.join(', ') || 'No authors recorded'}
        {paper.publication ? ` · ${paper.publication}` : ''}
        {paper.publicationYear ? ` (${paper.publicationYear})` : ''}
      </div>

      {paper.doi || paper.publicationUrl ? (
        <div className={styles.rowMeta}>
          {paper.doi ? `DOI: ${paper.doi}` : ''}
          {paper.doi && paper.publicationUrl ? ' · ' : ''}
          {paper.publicationUrl ? (
            <a
              href={paper.publicationUrl}
              target="_blank"
              rel="noreferrer"
              style={{ color: 'inherit' }}
            >
              {paper.publicationUrl}
            </a>
          ) : null}
        </div>
      ) : null}

      <div className={styles.quickActionsRow}>
        <label className={styles.formField} style={{ minWidth: 180 }}>
          Reading Status
          <select
            className={styles.inputControl}
            value={paper.readingStatus}
            onChange={e =>
              onStatusChange(e.target.value as ResearchReadingStatus)
            }
          >
            <option value={ResearchReadingStatus.unread}>Unread</option>
            <option value={ResearchReadingStatus.reading}>
              Currently Reading
            </option>
            <option value={ResearchReadingStatus.completed}>Completed</option>
            <option value={ResearchReadingStatus.important}>Important</option>
          </select>
        </label>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={onOpenNotes}
          >
            {paper.personalNotesDocId
              ? 'Open Research Notes'
              : 'Create Notes Doc'}
          </button>
          <button type="button" className={styles.dangerBtn} onClick={onDelete}>
            Delete Paper
          </button>
        </div>
      </div>

      <div className={styles.panelCard}>
        <div className={styles.panelHeader}>
          <strong style={{ fontSize: 13 }}>
            Structured 9-Field AI Paper Analysis
          </strong>
          <div className={styles.quickActionsRow}>
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={analyzing}
              onClick={() => void onAnalyzePaper()}
            >
              <AiOutlineIcon />{' '}
              {analyzing ? 'Analyzing...' : 'Extract 9 Fields'}
            </button>
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={onAskAi}
            >
              Ask AI About Paper
            </button>
          </div>
        </div>
        {paper.aiAnalysis ? (
          <div className={styles.twoColumnGrid}>
            {Object.entries(
              paper.aiAnalysis as unknown as PaperAnalysisFields &
                Record<string, unknown>
            )
              .filter(([key]) => !['analyzedAt', 'modelId'].includes(key))
              .map(([key, val]) => (
                <div key={key} style={{ fontSize: 12 }}>
                  <strong style={{ textTransform: 'capitalize' }}>
                    {key.replace(/([A-Z])/g, ' $1')}:
                  </strong>{' '}
                  {Array.isArray(val) ? val.join('; ') : String(val ?? '—')}
                </div>
              ))}
          </div>
        ) : (
          <div className={styles.rowMeta}>
            Click Extract 9 Fields to populate Research Problem, Objectives,
            Proposed Methodology, Dataset, Algorithms, Experimental Results,
            Advantages, Limitations, and Future Scope.
          </div>
        )}
      </div>

      {paper.abstract ? (
        <div>
          <strong style={{ fontSize: 13 }}>Abstract</strong>
          <p className={styles.heroSubtitle} style={{ marginTop: 4 }}>
            {paper.abstract}
          </p>
        </div>
      ) : null}

      {keywords.length > 0 ? (
        <div className={styles.quickActionsRow}>
          {keywords.map(k => (
            <span key={k} className={styles.badge}>
              {k}
            </span>
          ))}
        </div>
      ) : null}

      <div className={styles.quickActionsRow}>
        <label className={styles.formField} style={{ flex: 1 }}>
          Collection
          <input
            className={styles.inputControl}
            value={collectionInput}
            onChange={e => setCollectionInput(e.target.value)}
            placeholder="e.g. Core Baselines"
          />
        </label>
        <label className={styles.formField} style={{ flex: 1 }}>
          Tags
          <input
            className={styles.inputControl}
            value={tagsInput}
            onChange={e => setTagsInput(e.target.value)}
            placeholder="transformer, healthcare"
          />
        </label>
        <div style={{ display: 'flex', alignItems: 'flex-end' }}>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => onSaveTaxonomy(collectionInput, tagsInput)}
          >
            Save Metadata
          </button>
        </div>
      </div>
    </>
  );
};

export const Component = ResearchLibraryPage;
