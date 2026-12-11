import { GardenCanvas } from '@affine/core/desktop/pages/workspace/idea-garden/garden-canvas';
import {
  type LiteratureReviewSynthesisResult,
  type ResearchAssistantMode,
  type ResearchAssistantResponse,
  type ResearchDocumentObjectType,
  ResearchReadingStatus,
  ResearchService,
  ResearchTemplateType,
} from '@affine/core/modules/research';
import { WorkbenchService } from '@affine/core/modules/workbench';
import {
  AiOutlineIcon,
  PlusIcon,
  SearchIcon,
  UploadIcon,
} from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { DeepInsightsPanel } from '../insights';
import * as styles from '../research.css';
import type { ReferenceFilterBucket } from './research-explorer-sidebar';
import * as studioStyles from './studio-layout.css';
import type { StudioWorkspaceTab } from './studio-top-toolbar';

const TEMPLATE_GALLERY: Array<{
  type: ResearchTemplateType;
  name: string;
  badge: string;
  description: string;
}> = [
  {
    type: ResearchTemplateType.ieee_conference,
    name: 'IEEE Conference Paper',
    badge: 'Official 2-Column',
    description:
      'US Letter, 10pt font, Abstract, Index Terms, Roman sections I–V, IEEE citations & Typst/DOCX/LaTeX parity.',
  },
  {
    type: ResearchTemplateType.ieee_journal,
    name: 'IEEE Journal Paper',
    badge: '2-Column Transactions',
    description:
      'Extended journal format with author biographies, multi-section experimental evaluation, and IEEE bibliography.',
  },
  {
    type: ResearchTemplateType.research_proposal,
    name: 'Research Proposal',
    badge: 'Single Column',
    description:
      'Problem Statement, Objectives, Research Questions, Proposed Methodology, Timeline & Expected Contributions.',
  },
  {
    type: ResearchTemplateType.literature_review,
    name: 'Literature Review Manuscript',
    badge: 'Systematic Survey',
    description:
      'Search Scope, Taxonomy, Comparative Analysis, Research Gaps & Future Directions.',
  },
  {
    type: ResearchTemplateType.thesis_chapter,
    name: 'Thesis Chapter',
    badge: 'Long-form Academic',
    description:
      'Structured thesis chapter with formal subsections, definitions, experiments, and unified bibliography.',
  },
  {
    type: ResearchTemplateType.generic_academic,
    name: 'Generic Academic Paper',
    badge: 'Flexible Formatting',
    description:
      'Clean single-column or custom-column manuscript with unrestricted margins, spacing, and typography.',
  },
];

export interface StudioWorkspaceViewsProps {
  activeTab: Exclude<StudioWorkspaceTab, 'editor'>;
  activeDoc: ResearchDocumentObjectType | null;
  referenceBucket: ReferenceFilterBucket;
  onReturnToEditor: () => void;
  onInsertCitationIntoActiveDoc: (citeKey: string) => void;
  onCreateFromTemplate: (templateType: ResearchTemplateType) => void;
  onAppendTextToActiveDoc: (heading: string, body: string) => void;
}

export const StudioWorkspaceViews = ({
  activeTab,
  activeDoc,
  referenceBucket,
  onReturnToEditor,
  onInsertCitationIntoActiveDoc,
  onCreateFromTemplate,
  onAppendTextToActiveDoc,
}: StudioWorkspaceViewsProps) => {
  const researchService = useService(ResearchService);
  const workbench = useService(WorkbenchService).workbench;

  const papers = useLiveData(researchService.papers$);
  const references = useLiveData(researchService.references$);
  const entries = useLiveData(researchService.literatureEntries$);
  const projects = useLiveData(researchService.projects$);

  const fileRef = useRef<HTMLInputElement>(null);
  const [libraryViewMode, setLibraryViewMode] = useState<'canvas' | 'list'>(
    'canvas'
  );
  const [paperQuery, setPaperQuery] = useState('');
  const [doiImport, setDoiImport] = useState('');
  const [refQuery, setRefQuery] = useState('');
  const [refBucketState, setRefBucketState] =
    useState<ReferenceFilterBucket>(referenceBucket);
  const [bibtexDraft, setBibtexDraft] = useState('');
  const [showBibtexBox, setShowBibtexBox] = useState(false);

  const [litProjectId, setLitProjectId] = useState(
    activeDoc?.projectId ?? projects[0]?.id ?? ''
  );
  const [litSynthesis, setLitSynthesis] =
    useState<LiteratureReviewSynthesisResult | null>(null);

  const [aiMode, setAiMode] =
    useState<ResearchAssistantMode>('research_assistant');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResult, setAiResult] = useState<ResearchAssistantResponse | null>(
    null
  );

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setRefBucketState(referenceBucket);
  }, [referenceBucket]);

  useEffect(() => {
    if (activeTab === 'literature') {
      researchService
        .listLiteratureReviewEntries(litProjectId || undefined)
        .catch(() => undefined);
    }
  }, [activeTab, litProjectId, researchService]);

  const filteredPapers = useMemo(() => {
    const q = paperQuery.trim().toLowerCase();
    return papers.filter(
      p =>
        !q ||
        p.title.toLowerCase().includes(q) ||
        (p.abstract ?? '').toLowerCase().includes(q)
    );
  }, [paperQuery, papers]);

  const filteredReferences = useMemo(() => {
    const q = refQuery.trim().toLowerCase();
    return references.filter(r => {
      if (refBucketState === 'ieee' && r.citationStyle !== 'ieee') return false;
      if (refBucketState === 'apa' && r.citationStyle !== 'apa') return false;
      if (refBucketState === 'bibtex' && !r.bibtex?.trim()) return false;
      if (refBucketState === 'unverified' && r.doi?.trim()) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) || r.citeKey.toLowerCase().includes(q)
      );
    });
  }, [refBucketState, refQuery, references]);

  const handleUploadPdf = useCallback(
    async (files: FileList | null) => {
      const file = files?.[0];
      if (!file) return;
      setBusy(true);
      setErr(null);
      try {
        const paper = await researchService.uploadPaperPdf(file, {
          projectId: activeDoc?.projectId ?? undefined,
        });
        setMsg(`Uploaded PDF "${paper.title}" to Research Library.`);
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'PDF upload failed');
      } finally {
        setBusy(false);
        if (fileRef.current) fileRef.current.value = '';
      }
    },
    [activeDoc?.projectId, researchService]
  );

  if (activeTab === 'insights') {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 16px',
            borderBottom: '1px solid #E5E5EA',
            background: '#FFFFFF',
            flexShrink: 0,
          }}
        >
          <span className={studioStyles.paperSectionBadge}>
            Workspace Tool · DEEP INSIGHTS
          </span>
          <button
            type="button"
            className={studioStyles.compactBtn}
            onClick={onReturnToEditor}
          >
            Back to Paper Editor
          </button>
        </div>
        <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
          <DeepInsightsPanel
            defaultCanvasId={activeDoc?.docId}
            onInsertToActiveDoc={
              activeDoc
                ? (heading, body) => {
                    onAppendTextToActiveDoc(heading, body);
                    onReturnToEditor();
                  }
                : undefined
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className={studioStyles.paperCanvasScroll}>
      <div
        style={{
          maxWidth: 960,
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span className={studioStyles.paperSectionBadge}>
            Workspace Tool · {activeTab.toUpperCase()}
          </span>
          <button
            type="button"
            className={studioStyles.compactBtn}
            onClick={onReturnToEditor}
          >
            Back to Paper Editor
          </button>
        </div>

        {msg ? <div className={styles.badgeSuccess}>{msg}</div> : null}
        {err ? <div className={styles.badgeWarning}>{err}</div> : null}

        {/* RESEARCH LIBRARY VIEW (Already-Built GardenCanvas + Paper Library) */}
        {activeTab === 'library' ? (
          <div className={styles.panelCard} style={{ padding: 14 }}>
            <div className={styles.panelHeader}>
              <div className={styles.quickActionsRow}>
                <h2 className={styles.panelTitle}>
                  Research Library ({papers.length})
                </h2>
                <button
                  type="button"
                  className={
                    libraryViewMode === 'canvas'
                      ? styles.primaryBtn
                      : styles.secondaryBtn
                  }
                  onClick={() => setLibraryViewMode('canvas')}
                >
                  Canvas Board
                </button>
                <button
                  type="button"
                  className={
                    libraryViewMode === 'list'
                      ? styles.primaryBtn
                      : styles.secondaryBtn
                  }
                  onClick={() => setLibraryViewMode('list')}
                >
                  Paper List
                </button>
              </div>
              <div className={styles.quickActionsRow}>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/pdf"
                  style={{ display: 'none' }}
                  onChange={e => void handleUploadPdf(e.target.files)}
                />
                <button
                  type="button"
                  className={styles.primaryBtn}
                  disabled={busy}
                  onClick={() => fileRef.current?.click()}
                >
                  <UploadIcon /> Upload PDF
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => workbench.open('/research/library')}
                >
                  Open Full Library
                </button>
              </div>
            </div>

            {libraryViewMode === 'canvas' ? (
              <div
                style={{
                  height: 540,
                  borderRadius: 10,
                  overflow: 'hidden',
                  border: '1px solid #E5E5EA',
                  position: 'relative',
                }}
              >
                <GardenCanvas />
              </div>
            ) : (
              <>
                <div className={styles.quickActionsRow}>
                  <div
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                    className={styles.inputControl}
                  >
                    <SearchIcon style={{ color: '#777782' }} />
                    <input
                      style={{
                        border: 'none',
                        outline: 'none',
                        width: '100%',
                        fontSize: 13,
                      }}
                      placeholder="Search papers by title or abstract..."
                      value={paperQuery}
                      onChange={e => setPaperQuery(e.target.value)}
                    />
                  </div>
                  <input
                    className={styles.inputControl}
                    style={{ width: 220 }}
                    placeholder="Import DOI (10.xxxx/...)"
                    value={doiImport}
                    onChange={e => setDoiImport(e.target.value)}
                  />
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    disabled={busy || !doiImport.trim()}
                    onClick={() => {
                      void (async () => {
                        setBusy(true);
                        setErr(null);
                        try {
                          const p = await researchService.importPaperByDoi(
                            doiImport.trim()
                          );
                          setDoiImport('');
                          setMsg(`Imported "${p.title}" via DOI.`);
                        } catch (e) {
                          setErr(
                            e instanceof Error ? e.message : 'DOI import failed'
                          );
                        } finally {
                          setBusy(false);
                        }
                      })().catch(() => undefined);
                    }}
                  >
                    Import DOI
                  </button>
                </div>

                <div className={styles.listStack}>
                  {filteredPapers.length === 0 ? (
                    <div className={styles.emptyBox}>
                      No papers found. Upload a PDF or import via DOI.
                    </div>
                  ) : (
                    filteredPapers.map(paper => (
                      <div key={paper.id} className={styles.listRow}>
                        <div className={styles.rowMain}>
                          <span className={styles.rowTitle}>{paper.title}</span>
                          <span className={styles.rowMeta}>
                            {Array.isArray(paper.authors)
                              ? (paper.authors as string[])
                                  .slice(0, 3)
                                  .join(', ')
                              : ''}{' '}
                            {paper.publicationYear
                              ? `· ${paper.publicationYear}`
                              : ''}{' '}
                            {paper.publication ? `· ${paper.publication}` : ''}
                          </span>
                        </div>
                        <div className={styles.quickActionsRow}>
                          <select
                            className={styles.inputControl}
                            style={{ padding: '4px 8px', fontSize: 12 }}
                            value={paper.readingStatus}
                            onChange={e =>
                              void researchService.updatePaper({
                                id: paper.id,
                                readingStatus: e.target
                                  .value as ResearchReadingStatus,
                              })
                            }
                          >
                            <option value={ResearchReadingStatus.unread}>
                              Unread
                            </option>
                            <option value={ResearchReadingStatus.reading}>
                              Reading
                            </option>
                            <option value={ResearchReadingStatus.completed}>
                              Completed
                            </option>
                            <option value={ResearchReadingStatus.important}>
                              Important
                            </option>
                          </select>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            onClick={() =>
                              workbench.open(`/research/reader/${paper.id}`)
                            }
                          >
                            Open Reader
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        ) : null}

        {/* LITERATURE REVIEW VIEW */}
        {activeTab === 'literature' ? (
          <div className={styles.panelCard}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>
                Literature Review Matrix ({entries.length})
              </h2>
              <div className={styles.quickActionsRow}>
                <select
                  className={styles.inputControl}
                  value={litProjectId}
                  onChange={e => setLitProjectId(e.target.value)}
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
                  className={styles.primaryBtn}
                  disabled={busy || !litProjectId}
                  onClick={() => {
                    if (!litProjectId) return;
                    void (async () => {
                      setBusy(true);
                      setErr(null);
                      try {
                        const res =
                          await researchService.synthesizeLiteratureReview(
                            litProjectId
                          );
                        setLitSynthesis(res);
                      } catch (e) {
                        setErr(
                          e instanceof Error ? e.message : 'Synthesis failed'
                        );
                      } finally {
                        setBusy(false);
                      }
                    })().catch(() => undefined);
                  }}
                >
                  <AiOutlineIcon /> Synthesize Review
                </button>
              </div>
            </div>

            {litSynthesis ? (
              <div
                className={styles.panelCard}
                style={{ background: '#F0EAFE' }}
              >
                <div className={styles.panelHeader}>
                  <strong>AI Literature Synthesis</strong>
                  {activeDoc ? (
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      onClick={() => {
                        onAppendTextToActiveDoc(
                          'Related Work',
                          litSynthesis.draftMarkdown
                        );
                        onReturnToEditor();
                      }}
                    >
                      Insert into Related Work
                    </button>
                  ) : null}
                </div>
                <div style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>
                  {litSynthesis.draftMarkdown}
                </div>
              </div>
            ) : null}

            <div className={styles.listStack}>
              {entries.length === 0 ? (
                <div className={styles.emptyBox}>
                  No literature matrix entries yet. Open Full Matrix or extract
                  papers from Library.
                </div>
              ) : (
                entries.map(entry => (
                  <div key={entry.id} className={styles.panelCard}>
                    <div className={styles.rowTitle}>
                      {entry.paperTitle ||
                        papers.find(p => p.id === entry.paperId)?.title ||
                        entry.paperId}
                    </div>
                    <div style={{ fontSize: 12, color: '#777782' }}>
                      <strong>Objective:</strong> {entry.objective || '—'} ·{' '}
                      <strong>Method:</strong> {entry.methodology || '—'} ·{' '}
                      <strong>Future Scope:</strong> {entry.futureScope || '—'}
                    </div>
                    <div style={{ fontSize: 12, color: '#171717' }}>
                      <strong>Findings:</strong> {entry.findings || '—'} ·{' '}
                      <strong>Limitations:</strong> {entry.limitations || '—'}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : null}

        {/* REFERENCES VIEW */}
        {activeTab === 'references' ? (
          <div className={styles.panelCard}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>
                Reference Manager ({filteredReferences.length})
              </h2>
              <div className={styles.quickActionsRow}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setShowBibtexBox(b => !b)}
                >
                  <PlusIcon /> Import BibTeX
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => workbench.open('/research/references')}
                >
                  Full Reference Manager
                </button>
              </div>
            </div>

            <div className={styles.quickActionsRow}>
              {(
                [
                  ['all', 'All'],
                  ['ieee', 'IEEE'],
                  ['apa', 'APA'],
                  ['bibtex', 'Imported BibTeX'],
                  ['unverified', 'Unverified'],
                ] as const
              ).map(([b, label]) => (
                <button
                  key={b}
                  type="button"
                  className={
                    refBucketState === b
                      ? styles.primaryBtn
                      : styles.secondaryBtn
                  }
                  onClick={() => setRefBucketState(b)}
                >
                  {label}
                </button>
              ))}
              <input
                className={styles.inputControl}
                style={{ flex: 1, minWidth: 180 }}
                placeholder="Search title or citeKey..."
                value={refQuery}
                onChange={e => setRefQuery(e.target.value)}
              />
            </div>

            {showBibtexBox ? (
              <div className={styles.listStack}>
                <textarea
                  className={styles.textareaControl}
                  placeholder="@article{key2025, title={...}, author={...}, year={2025}}"
                  value={bibtexDraft}
                  onChange={e => setBibtexDraft(e.target.value)}
                />
                <div className={styles.quickActionsRow}>
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    disabled={busy || !bibtexDraft.trim()}
                    onClick={() => {
                      void (async () => {
                        setBusy(true);
                        try {
                          const imported = await researchService.importBibtex(
                            bibtexDraft,
                            activeDoc?.projectId ?? undefined
                          );
                          setBibtexDraft('');
                          setShowBibtexBox(false);
                          setMsg(
                            `Imported ${imported.length} BibTeX reference(s).`
                          );
                        } catch (e) {
                          setErr(
                            e instanceof Error
                              ? e.message
                              : 'BibTeX import failed'
                          );
                        } finally {
                          setBusy(false);
                        }
                      })().catch(() => undefined);
                    }}
                  >
                    Import BibTeX Entries
                  </button>
                </div>
              </div>
            ) : null}

            <div className={styles.listStack}>
              {filteredReferences.map((r, idx) => (
                <div key={r.id} className={styles.listRow}>
                  <div className={styles.rowMain}>
                    <span className={styles.rowTitle}>
                      [{idx + 1}] {r.title}
                    </span>
                    <span className={styles.rowMeta}>
                      [@{r.citeKey}] · {r.citationStyle.toUpperCase()} ·{' '}
                      {r.publicationYear ?? 'n.d.'}
                      {r.doi ? ` · DOI: ${r.doi}` : ' · Unverified DOI'}
                    </span>
                  </div>
                  {activeDoc ? (
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      onClick={() => {
                        onInsertCitationIntoActiveDoc(r.citeKey);
                        onReturnToEditor();
                      }}
                    >
                      Cite in Paper
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* RESEARCH AI VIEW */}
        {activeTab === 'ai' ? (
          <div className={styles.panelCard}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>
                InkWise Research AI (5 Grounded Modes)
              </h2>
            </div>
            <div className={styles.quickActionsRow}>
              {(
                [
                  ['research_assistant', 'Research Assistant'],
                  ['literature_review', 'Literature Review'],
                  ['academic_writing', 'Academic Writing'],
                  ['paper_analysis', 'Paper Analysis'],
                  ['citation_assistant', 'Citation Assistant'],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  className={
                    aiMode === m ? styles.primaryBtn : styles.secondaryBtn
                  }
                  onClick={() => setAiMode(m)}
                >
                  {label}
                </button>
              ))}
            </div>

            <textarea
              className={styles.textareaControl}
              placeholder="Ask Research AI grounded in your workspace papers, references, and active manuscript..."
              value={aiPrompt}
              onChange={e => setAiPrompt(e.target.value)}
            />

            <div className={styles.quickActionsRow}>
              <button
                type="button"
                className={styles.primaryBtn}
                disabled={busy}
                onClick={() => {
                  void (async () => {
                    setBusy(true);
                    setErr(null);
                    try {
                      const resp = await researchService.askResearchAi({
                        mode: aiMode,
                        prompt:
                          aiPrompt.trim() || 'Analyze active research context',
                        projectId: activeDoc?.projectId ?? undefined,
                        documentId: activeDoc?.id,
                      });
                      setAiResult(resp);
                    } catch (e) {
                      setErr(
                        e instanceof Error ? e.message : 'Research AI failed'
                      );
                    } finally {
                      setBusy(false);
                    }
                  })().catch(() => undefined);
                }}
              >
                <AiOutlineIcon /> {busy ? 'Analyzing...' : 'Ask Research AI'}
              </button>
            </div>

            {aiResult ? (
              <div
                className={styles.panelCard}
                style={{ background: '#FAFAFC' }}
              >
                <div className={styles.panelHeader}>
                  <strong>AI Output ({aiResult.mode})</strong>
                  {activeDoc ? (
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => {
                        onAppendTextToActiveDoc(
                          'AI Research Notes',
                          aiResult.answer
                        );
                        onReturnToEditor();
                      }}
                    >
                      Append to Paper
                    </button>
                  ) : null}
                </div>
                <div style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>
                  {aiResult.answer}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* TEMPLATES GALLERY VIEW */}
        {activeTab === 'templates' ? (
          <div className={styles.twoColumnGrid}>
            {TEMPLATE_GALLERY.map(tpl => (
              <div key={tpl.type} className={styles.panelCard}>
                <div className={styles.panelHeader}>
                  <strong style={{ fontSize: 14 }}>{tpl.name}</strong>
                  <span className={styles.badgePrimary}>{tpl.badge}</span>
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: 12.5,
                    color: '#777782',
                    lineHeight: 1.5,
                  }}
                >
                  {tpl.description}
                </p>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    onClick={() => onCreateFromTemplate(tpl.type)}
                  >
                    Use Template
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
};
