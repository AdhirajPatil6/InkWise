import { KnowledgeGapService } from '@affine/core/modules/knowledge-gap';
import {
  type PDF,
  type PDFBookmarkItem,
  type PDFPageTextLayout,
  type PDFSearchMatch,
  PDFService,
  PDFStatus,
  type PDFTextRun,
} from '@affine/core/modules/pdf';
import { type NormalizedRect } from '@affine/core/modules/pdf/renderer';
import {
  type ReaderAiAction,
  type ReaderAiResponse,
  ResearchAnnotationType,
  type ResearchPaperAnnotationObjectType,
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
  BookmarkIcon,
  DownloadIcon,
  PageIcon,
  SearchIcon,
} from '@blocksuite/icons/rc';
import {
  useLiveData,
  useService,
  useServiceOptional,
} from '@toeverything/infra';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';

import * as styles from '../research.css';

const HIGHLIGHT_COLORS = [
  { label: 'Amber', value: '#facc15' },
  { label: 'Emerald', value: '#4ade80' },
  { label: 'Sky', value: '#38bdf8' },
  { label: 'Rose', value: '#fb7185' },
];

const READER_AI_ACTIONS: Array<{ id: ReaderAiAction; label: string }> = [
  { id: 'explain_paragraph', label: 'Explain Selected Paragraph' },
  { id: 'simplify_terminology', label: 'Simplify Technical Terminology' },
  { id: 'summarize_section', label: 'Summarize Selected Section' },
  { id: 'extract_findings', label: 'Extract Important Findings' },
  { id: 'identify_methodology', label: 'Identify Methodology' },
  { id: 'explain_equations', label: 'Explain Equations' },
  { id: 'generate_questions', label: 'Generate Questions' },
  { id: 'extract_limitations', label: 'Extract Limitations' },
  { id: 'future_directions', label: 'Identify Future Directions' },
];

function mergeSelectionRects(runs: PDFTextRun[]): NormalizedRect[] {
  if (runs.length === 0) return [];
  const sorted = [...runs].sort((a, b) =>
    Math.abs(a.rect.y - b.rect.y) < 0.008
      ? a.rect.x - b.rect.x
      : a.rect.y - b.rect.y
  );
  const lines: NormalizedRect[] = [];
  for (const run of sorted) {
    const last = lines[lines.length - 1];
    if (
      last &&
      Math.abs(last.y - run.rect.y) < Math.max(0.012, last.height * 0.65)
    ) {
      const right = Math.max(last.x + last.width, run.rect.x + run.rect.width);
      const bottom = Math.max(
        last.y + last.height,
        run.rect.y + run.rect.height
      );
      last.x = Math.min(last.x, run.rect.x);
      last.y = Math.min(last.y, run.rect.y);
      last.width = right - last.x;
      last.height = bottom - last.y;
    } else {
      lines.push({ ...run.rect });
    }
  }
  return lines;
}

const ReaderPdfPage = ({
  pdf,
  pageNum,
  pageWidth,
  pageHeight,
  zoom,
  annotations,
  searchHighlights,
  activeHighlightRects,
  onTextSelected,
}: {
  pdf: PDF;
  pageNum: number;
  pageWidth: number;
  pageHeight: number;
  zoom: number;
  annotations: ResearchPaperAnnotationObjectType[];
  searchHighlights: NormalizedRect[];
  activeHighlightRects: NormalizedRect[];
  onTextSelected: (payload: {
    pageNumber: number;
    text: string;
    rects: NormalizedRect[];
  }) => void;
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(pageNum < 2);
  const [textLayout, setTextLayout] = useState<PDFPageTextLayout | null>(null);

  const renderWidth = Math.max(200, Math.round(pageWidth * zoom));
  const renderHeight = Math.max(260, Math.round(pageHeight * zoom));
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
        }
      },
      { rootMargin: '300px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    const key = `reader-${renderWidth}x${renderHeight}x${dpr}`;
    const { page, release } = pdf.page(pageNum, key);
    const sub = page.bitmap$.subscribe(bitmap => {
      const canvas = canvasRef.current;
      if (!canvas || !bitmap) return;
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(bitmap, 0, 0);
    });
    page.render({
      width: renderWidth,
      height: renderHeight,
      scale: dpr,
    });

    let active = true;
    pdf
      .extractPageText(pageNum)
      .then(layout => {
        if (active) setTextLayout(layout);
      })
      .catch(err => console.warn('Failed to extract PDF page text', err));

    return () => {
      active = false;
      sub.unsubscribe();
      release();
    };
  }, [dpr, pageNum, pdf, renderHeight, renderWidth, visible]);

  const handleMouseUp = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !containerRef.current || !textLayout) return;
    const selectedRuns: PDFTextRun[] = [];
    const range = sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
    if (!range) return;

    const spanNodes = containerRef.current.querySelectorAll<HTMLSpanElement>(
      'span[data-run-index]'
    );
    spanNodes.forEach(span => {
      if (sel.containsNode(span, true)) {
        const idx = Number(span.dataset.runIndex);
        const run = textLayout.runs[idx];
        if (run) selectedRuns.push(run);
      }
    });

    const text =
      sel.toString().trim() || selectedRuns.map(r => r.text).join(' ');
    if (!text) return;

    onTextSelected({
      pageNumber: pageNum + 1,
      text,
      rects: mergeSelectionRects(selectedRuns),
    });
  };

  return (
    <div
      ref={containerRef}
      data-pdf-page={pageNum + 1}
      onMouseUp={handleMouseUp}
      style={{
        position: 'relative',
        width: renderWidth,
        height: renderHeight,
        margin: '0 auto 20px',
        background: '#ffffff',
        boxShadow: '0 4px 18px rgba(0,0,0,0.16)',
        borderRadius: 4,
        overflow: 'hidden',
        userSelect: 'text',
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          display: 'block',
          width: renderWidth,
          height: renderHeight,
        }}
      />

      {/* Persistent Highlight & Search Rects */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
        }}
      >
        {annotations.map(ann => {
          const rects = Array.isArray(ann.rects)
            ? (ann.rects as NormalizedRect[])
            : [];
          return rects.map((r, idx) => (
            <div
              key={`${ann.id}-${idx}`}
              title={ann.commentText || ann.selectedText || ''}
              style={{
                position: 'absolute',
                left: `${r.x * 100}%`,
                top: `${r.y * 100}%`,
                width: `${r.width * 100}%`,
                height: `${r.height * 100}%`,
                background: ann.color || '#facc15',
                opacity: 0.34,
                borderRadius: 2,
              }}
            />
          ));
        })}
        {searchHighlights.map((r, idx) => (
          <div
            key={`search-${idx}`}
            style={{
              position: 'absolute',
              left: `${r.x * 100}%`,
              top: `${r.y * 100}%`,
              width: `${r.width * 100}%`,
              height: `${r.height * 100}%`,
              background: '#f97316',
              opacity: 0.42,
              outline: '1px solid #ea580c',
              borderRadius: 2,
            }}
          />
        ))}
        {activeHighlightRects.map((r, idx) => (
          <div
            key={`active-sel-${idx}`}
            style={{
              position: 'absolute',
              left: `${r.x * 100}%`,
              top: `${r.y * 100}%`,
              width: `${r.width * 100}%`,
              height: `${r.height * 100}%`,
              background: '#38bdf8',
              opacity: 0.28,
              borderRadius: 2,
            }}
          />
        ))}
      </div>

      {/* Transparent Selectable Text Run Overlay */}
      {textLayout ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            color: 'transparent',
            lineHeight: 1,
          }}
        >
          {textLayout.runs.map((run, idx) => (
            <span
              key={idx}
              data-run-index={idx}
              style={{
                position: 'absolute',
                left: `${run.rect.x * 100}%`,
                top: `${run.rect.y * 100}%`,
                width: `${run.rect.width * 100}%`,
                height: `${run.rect.height * 100}%`,
                fontSize: `${Math.max(8, run.rect.height * renderHeight * 0.9)}px`,
                whiteSpace: 'pre',
                overflow: 'hidden',
                cursor: 'text',
              }}
            >
              {`${run.text} `}
            </span>
          ))}
        </div>
      ) : null}

      <div
        style={{
          position: 'absolute',
          bottom: 6,
          right: 10,
          fontSize: 11,
          color: '#64748b',
          pointerEvents: 'none',
        }}
      >
        p. {pageNum + 1}
      </div>
    </div>
  );
};

export const ResearchPaperReaderPage = () => {
  const { paperId = '' } = useParams<{ paperId: string }>();
  const [searchParams] = useSearchParams();
  const researchService = useService(ResearchService);
  const gapService = useServiceOptional(KnowledgeGapService);
  const pdfService = useService(PDFService);
  const workbench = useService(WorkbenchService).workbench;

  const [paper, setPaper] = useState<ResearchPaperObjectType | null>(null);
  const [annotations, setAnnotations] = useState<
    ResearchPaperAnnotationObjectType[]
  >([]);
  const [bookmarks, setBookmarks] = useState<PDFBookmarkItem[]>([]);
  const [pdfEntity, setPdfEntity] = useState<PDF | null>(null);

  const [zoom, setZoom] = useState(1.15);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageJumpInput, setPageJumpInput] = useState('1');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<PDFSearchMatch[]>([]);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [selectedColor, setSelectedColor] = useState(HIGHLIGHT_COLORS[0].value);
  const [rightTab, setRightTab] = useState<'annotations' | 'bookmarks' | 'ai'>(
    searchParams.get('ai') ? 'ai' : 'annotations'
  );

  const [selection, setSelection] = useState<{
    pageNumber: number;
    text: string;
    rects: NormalizedRect[];
  } | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [aiResult, setAiResult] = useState<ReaderAiResponse | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pdfViewportRef = useRef<HTMLDivElement>(null);

  const pdfState = useLiveData(
    useMemo(() => (pdfEntity ? pdfEntity.state$ : null), [pdfEntity])
  );

  const loadPaperAndPdf = useCallback(async () => {
    if (!paperId) return;
    setError(null);
    try {
      const [loadedPaper, loadedAnnotations] = await Promise.all([
        researchService.getPaper(paperId),
        researchService.listAnnotations(paperId),
      ]);
      setPaper(loadedPaper);
      setAnnotations(loadedAnnotations);
      await researchService.markPaperOpened(paperId).catch(() => undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load paper');
    }
  }, [paperId, researchService]);

  useEffect(() => {
    loadPaperAndPdf().catch(() => undefined);
  }, [loadPaperAndPdf]);

  useEffect(() => {
    if (!paper?.pdfBlobKey) {
      setPdfEntity(null);
      return;
    }
    const { pdf, release } = pdfService.getWithLoader(
      `research:${paper.id}:${paper.pdfBlobKey}`,
      () => researchService.fetchPaperPdfBuffer(paper.id)
    );
    setPdfEntity(pdf);
    return () => {
      release();
    };
  }, [paper?.id, paper?.pdfBlobKey, pdfService, researchService]);

  useEffect(() => {
    if (pdfEntity && pdfState?.status === PDFStatus.Opened) {
      pdfEntity
        .getBookmarks()
        .then(setBookmarks)
        .catch(() => setBookmarks([]));
    }
  }, [pdfEntity, pdfState?.status]);

  const scrollToPage = useCallback((pageNumOneBased: number) => {
    setCurrentPage(pageNumOneBased);
    setPageJumpInput(String(pageNumOneBased));
    const pageEl = pdfViewportRef.current?.querySelector<HTMLElement>(
      `[data-pdf-page="${pageNumOneBased}"]`
    );
    pageEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleRunSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfEntity || !searchQuery.trim()) {
      setSearchMatches([]);
      return;
    }
    try {
      const results = await pdfEntity.search(searchQuery.trim(), false);
      setSearchMatches(results);
      setActiveMatchIdx(0);
      if (results[0]) {
        scrollToPage(results[0].pageNum + 1);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
    }
  };

  const handleStepMatch = (delta: number) => {
    if (searchMatches.length === 0) return;
    const nextIdx =
      (activeMatchIdx + delta + searchMatches.length) % searchMatches.length;
    setActiveMatchIdx(nextIdx);
    const match = searchMatches[nextIdx];
    if (match) {
      scrollToPage(match.pageNum + 1);
    }
  };

  const handleCreateAnnotation = async (
    type: ResearchAnnotationType,
    overrideComment?: string
  ) => {
    if (!paper) return;
    const targetPage =
      type === ResearchAnnotationType.bookmark
        ? currentPage
        : (selection?.pageNumber ?? currentPage);
    try {
      const created = await researchService.createAnnotation({
        paperId: paper.id,
        type,
        pageNumber: targetPage,
        rects: (type === ResearchAnnotationType.bookmark
          ? []
          : (selection?.rects ?? [])) as any,
        selectedText:
          type === ResearchAnnotationType.bookmark
            ? `Bookmark on Page ${targetPage}`
            : selection?.text || undefined,
        color: selectedColor,
        commentText: overrideComment ?? (commentDraft.trim() || undefined),
      });
      setAnnotations(prev => [...prev, created]);
      setCommentDraft('');
      setStatusMessage(
        type === ResearchAnnotationType.bookmark
          ? `Bookmarked page ${targetPage}.`
          : 'Saved annotation to paper.'
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to create annotation'
      );
    }
  };

  const handleDeleteAnnotation = async (id: string) => {
    try {
      await researchService.deleteAnnotation(id);
      setAnnotations(prev => prev.filter(a => a.id !== id));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to delete annotation'
      );
    }
  };

  const handleSaveQuoteToNotes = async (openAfterSave = false) => {
    if (!paper || !selection?.text) return;
    try {
      const { noteDocId } = await researchService.saveQuoteToNotes(paper, {
        text: selection.text,
        pageNumber: selection.pageNumber,
        comment: commentDraft.trim() || undefined,
        openAfterSave,
      });
      setPaper(prev =>
        prev ? { ...prev, personalNotesDocId: noteDocId } : prev
      );
      setStatusMessage(
        `Saved passage from page ${selection.pageNumber} into Research Notes.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save quote');
    }
  };

  const handleReaderAi = async (action: ReaderAiAction) => {
    if (!paper) return;
    setRightTab('ai');
    setAiBusy(true);
    setError(null);
    try {
      const result = await researchService.runReaderAiAction(paper.id, action, {
        selectedText: selection?.text,
        pageNumber: selection?.pageNumber ?? currentPage,
      });
      setAiResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI analysis failed');
    } finally {
      setAiBusy(false);
    }
  };

  const pageCount =
    pdfState?.status === PDFStatus.Opened ? pdfState.meta.pageCount : 0;

  return (
    <>
      <ViewTitle title={paper ? `${paper.title} — Reader` : 'Paper Reader'} />
      <ViewIcon icon="pdf" />
      <ViewHeader>
        <div className={styles.headerBar}>
          <div className={styles.headerTitleGroup} style={{ minWidth: 0 }}>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => workbench.open('/research/library')}
            >
              Library
            </button>
            <span
              style={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                maxWidth: 420,
              }}
            >
              {paper?.title ?? 'Loading paper...'}
            </span>
          </div>

          <div className={styles.quickActionsRow}>
            {paper ? (
              <select
                className={styles.inputControl}
                aria-label="Reading status"
                value={paper.readingStatus}
                onChange={e => {
                  const status = e.target.value as ResearchReadingStatus;
                  researchService
                    .updatePaper({
                      id: paper.id,
                      readingStatus: status,
                    })
                    .then(updated => {
                      setPaper(updated);
                    })
                    .catch(() => undefined);
                }}
              >
                <option value={ResearchReadingStatus.unread}>Unread</option>
                <option value={ResearchReadingStatus.reading}>
                  Currently Reading
                </option>
                <option value={ResearchReadingStatus.completed}>
                  Completed
                </option>
                <option value={ResearchReadingStatus.important}>
                  Important
                </option>
              </select>
            ) : null}

            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={!pageCount || currentPage <= 1}
              onClick={() => scrollToPage(Math.max(1, currentPage - 1))}
            >
              Prev
            </button>
            <form
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              onSubmit={e => {
                e.preventDefault();
                const target = Math.max(
                  1,
                  Math.min(pageCount || 1, Number(pageJumpInput) || 1)
                );
                scrollToPage(target);
              }}
            >
              <input
                className={styles.inputControl}
                style={{ width: 52, textAlign: 'center' }}
                value={pageJumpInput}
                onChange={e => setPageJumpInput(e.target.value)}
                aria-label="Current page number"
              />
              <span className={styles.rowMeta}>/ {pageCount || '?'}</span>
            </form>
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={!pageCount || currentPage >= pageCount}
              onClick={() => scrollToPage(Math.min(pageCount, currentPage + 1))}
            >
              Next
            </button>

            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() =>
                setZoom(z => Math.max(0.6, +(z - 0.15).toFixed(2)))
              }
            >
              -
            </button>
            <span className={styles.badge}>{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() =>
                setZoom(z => Math.min(2.5, +(z + 0.15).toFixed(2)))
              }
            >
              +
            </button>

            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() =>
                void handleCreateAnnotation(ResearchAnnotationType.bookmark)
              }
            >
              <BookmarkIcon /> Bookmark
            </button>

            {paper?.pdfBlobKey ? (
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() =>
                  window.open(
                    researchService.getPaperPdfDownloadUrl(paper.id),
                    '_blank',
                    'noopener'
                  )
                }
              >
                <DownloadIcon /> Download PDF
              </button>
            ) : null}
          </div>
        </div>
      </ViewHeader>
      <ViewBody>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 370px',
            height: '100%',
            overflow: 'hidden',
          }}
        >
          {/* Main PDF Canvas & Search Strip */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              background: '#e2e8f0',
            }}
          >
            <div
              className={styles.filterToolbar}
              style={{
                borderRadius: 0,
                borderLeft: 'none',
                borderRight: 'none',
                borderTop: 'none',
              }}
            >
              <form
                onSubmit={e => void handleRunSearch(e)}
                style={{
                  display: 'flex',
                  gap: 8,
                  alignItems: 'center',
                  flex: 1,
                }}
              >
                <SearchIcon />
                <input
                  className={styles.inputControl}
                  style={{ flex: 1, maxWidth: 320 }}
                  placeholder="Search inside PDF..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />
                <button type="submit" className={styles.secondaryBtn}>
                  Find
                </button>
                {searchMatches.length > 0 ? (
                  <>
                    <span className={styles.badge}>
                      {activeMatchIdx + 1} / {searchMatches.length}
                    </span>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => handleStepMatch(-1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => handleStepMatch(1)}
                    >
                      ↓
                    </button>
                  </>
                ) : null}
              </form>

              <div className={styles.quickActionsRow}>
                {HIGHLIGHT_COLORS.map(c => (
                  <button
                    key={c.value}
                    type="button"
                    aria-label={`Highlight color ${c.label}`}
                    onClick={() => setSelectedColor(c.value)}
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      border:
                        selectedColor === c.value
                          ? '2px solid #0f172a'
                          : '1px solid rgba(0,0,0,0.2)',
                      background: c.value,
                      cursor: 'pointer',
                    }}
                  />
                ))}
                {selection ? (
                  <>
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      onClick={() =>
                        void handleCreateAnnotation(
                          ResearchAnnotationType.highlight
                        )
                      }
                    >
                      Highlight Selection
                    </button>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => void handleSaveQuoteToNotes(true)}
                    >
                      <PageIcon /> Save Quote to Notes
                    </button>
                  </>
                ) : null}
              </div>
            </div>

            {statusMessage ? (
              <div
                style={{
                  padding: '6px 14px',
                  fontSize: 12,
                  background: '#ecfdf5',
                  color: '#065f46',
                }}
              >
                {statusMessage}
              </div>
            ) : null}
            {error ? (
              <div
                style={{
                  padding: '8px 14px',
                  fontSize: 12,
                  background: '#fef2f2',
                  color: '#991b1b',
                }}
              >
                {error}
              </div>
            ) : null}

            <div
              ref={pdfViewportRef}
              style={{ flex: 1, overflowY: 'auto', padding: '20px 16px' }}
            >
              {!paper?.pdfBlobKey && paper ? (
                <div
                  className={styles.panelCard}
                  style={{ maxWidth: 680, margin: '24px auto' }}
                >
                  <h2 className={styles.panelTitle}>{paper.title}</h2>
                  <p className={styles.heroSubtitle}>
                    No PDF file is attached to this paper record yet. Upload a
                    PDF from the Research Library or review its stored abstract
                    and run AI analysis using the right sidebar.
                  </p>
                  {paper.abstract ? (
                    <p style={{ fontSize: 14, lineHeight: '22px' }}>
                      {paper.abstract}
                    </p>
                  ) : null}
                </div>
              ) : pdfState?.status === PDFStatus.Opened && pdfEntity ? (
                pdfState.meta.pageSizes.map((size, idx) => (
                  <ReaderPdfPage
                    key={idx}
                    pdf={pdfEntity}
                    pageNum={idx}
                    pageWidth={size.width}
                    pageHeight={size.height}
                    zoom={zoom}
                    annotations={annotations.filter(
                      a =>
                        a.pageNumber === idx + 1 &&
                        a.type !== ResearchAnnotationType.bookmark
                    )}
                    searchHighlights={searchMatches
                      .filter(m => m.pageNum === idx)
                      .flatMap(m => m.rects)}
                    activeHighlightRects={
                      selection?.pageNumber === idx + 1 ? selection.rects : []
                    }
                    onTextSelected={payload => {
                      setSelection(payload);
                      setCurrentPage(payload.pageNumber);
                      setPageJumpInput(String(payload.pageNumber));
                    }}
                  />
                ))
              ) : pdfState?.status === PDFStatus.Error ? (
                <div className={styles.emptyBox}>
                  Failed to render PDF: {pdfState.error.message}
                </div>
              ) : (
                <div className={styles.emptyBox}>Loading PDF document...</div>
              )}
            </div>
          </div>

          {/* Right Sidebar: Annotations, Bookmarks & 9 AI Reader Tools */}
          <aside
            style={{
              borderLeft: '1px solid rgba(148, 163, 184, 0.25)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              background: 'var(--affine-background-primary-color)',
            }}
          >
            <div
              className={styles.quickActionsRow}
              style={{
                padding: '10px 12px',
                borderBottom: '1px solid rgba(148, 163, 184, 0.2)',
              }}
            >
              <button
                type="button"
                className={
                  rightTab === 'annotations'
                    ? styles.primaryBtn
                    : styles.secondaryBtn
                }
                onClick={() => setRightTab('annotations')}
              >
                Notes ({annotations.length})
              </button>
              <button
                type="button"
                className={
                  rightTab === 'bookmarks'
                    ? styles.primaryBtn
                    : styles.secondaryBtn
                }
                onClick={() => setRightTab('bookmarks')}
              >
                Outline
              </button>
              <button
                type="button"
                className={
                  rightTab === 'ai' ? styles.primaryBtn : styles.secondaryBtn
                }
                onClick={() => setRightTab('ai')}
              >
                <AiOutlineIcon /> Reader AI
              </button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: 14 }}>
              {rightTab === 'annotations' ? (
                <div className={styles.listStack}>
                  {selection ? (
                    <div className={styles.panelCard} style={{ padding: 12 }}>
                      <strong style={{ fontSize: 12 }}>
                        Selected Passage (p. {selection.pageNumber})
                      </strong>
                      <div
                        className={styles.rowMeta}
                        style={{
                          whiteSpace: 'normal',
                          maxHeight: 80,
                          overflow: 'auto',
                        }}
                      >
                        &ldquo;{selection.text}&rdquo;
                      </div>
                      <textarea
                        className={styles.textareaControl}
                        placeholder="Add comment or annotation note..."
                        value={commentDraft}
                        onChange={e => setCommentDraft(e.target.value)}
                      />
                      <div className={styles.quickActionsRow}>
                        <button
                          type="button"
                          className={styles.primaryBtn}
                          onClick={() =>
                            void handleCreateAnnotation(
                              ResearchAnnotationType.comment
                            )
                          }
                        >
                          Save Comment
                        </button>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => void handleSaveQuoteToNotes(true)}
                        >
                          Save to Notes
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className={styles.rowMeta}>
                      Drag across text on any PDF page to highlight, annotate,
                      explain with AI, or save quotes into Research Notes.
                    </div>
                  )}

                  {annotations.map(ann => (
                    <div
                      key={ann.id}
                      className={styles.panelCard}
                      style={{ padding: 12 }}
                    >
                      <div className={styles.panelHeader}>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          style={{ padding: '2px 8px', fontSize: 11 }}
                          onClick={() => scrollToPage(ann.pageNumber)}
                        >
                          p. {ann.pageNumber} · {ann.type}
                        </button>
                        {gapService && (ann.selectedText || ann.commentText) ? (
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            style={{ padding: '2px 8px', fontSize: 11 }}
                            onClick={() =>
                              void gapService.addSnippetToBin({
                                sourceId: `paper:${paperId}`,
                                sourceKind: 'research_paper',
                                sourceTitle: paper?.title ?? 'Research Paper',
                                paperId,
                                annotationId: ann.id,
                                pageNumber: ann.pageNumber,
                                excerpt:
                                  ann.selectedText || ann.commentText || '',
                                comment: ann.commentText ?? undefined,
                                tags: Array.isArray(paper?.tags)
                                  ? paper.tags.map(String)
                                  : [],
                              })
                            }
                          >
                            + Research Bin
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className={styles.dangerBtn}
                          style={{ padding: '2px 8px', fontSize: 11 }}
                          onClick={() => void handleDeleteAnnotation(ann.id)}
                        >
                          Remove
                        </button>
                      </div>
                      {ann.selectedText ? (
                        <div
                          style={{
                            fontSize: 12,
                            borderLeft: `3px solid ${ann.color || '#facc15'}`,
                            paddingLeft: 8,
                          }}
                        >
                          {ann.selectedText}
                        </div>
                      ) : null}
                      {ann.commentText ? (
                        <div
                          className={styles.rowMeta}
                          style={{ whiteSpace: 'normal' }}
                        >
                          {ann.commentText}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}

              {rightTab === 'bookmarks' ? (
                <div className={styles.listStack}>
                  <strong style={{ fontSize: 13 }}>PDF Document Outline</strong>
                  {bookmarks.length === 0 ? (
                    <div className={styles.rowMeta}>
                      No embedded PDF outline entries found.
                    </div>
                  ) : (
                    bookmarks.map((bm, i) => (
                      <div
                        key={i}
                        className={styles.listRow}
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                          if (bm.pageNumber !== null) {
                            scrollToPage(bm.pageNumber + 1);
                          }
                        }}
                      >
                        <span className={styles.rowTitle}>{bm.title}</span>
                        {bm.pageNumber !== null ? (
                          <span className={styles.badge}>
                            p. {bm.pageNumber + 1}
                          </span>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>
              ) : null}

              {rightTab === 'ai' ? (
                <div className={styles.listStack}>
                  <strong style={{ fontSize: 13 }}>
                    Reader AI Tools (Grounded in Paper)
                  </strong>
                  {selection ? (
                    <div className={styles.rowMeta}>
                      Targeting selection on p. {selection.pageNumber}
                    </div>
                  ) : (
                    <div className={styles.rowMeta}>
                      Tip: Select a paragraph or equation first, or run an
                      action over the whole paper.
                    </div>
                  )}

                  <div className={styles.quickActionsRow}>
                    {READER_AI_ACTIONS.map(tool => (
                      <button
                        key={tool.id}
                        type="button"
                        className={styles.secondaryBtn}
                        disabled={aiBusy}
                        onClick={() => void handleReaderAi(tool.id)}
                      >
                        {tool.label}
                      </button>
                    ))}
                  </div>

                  {aiBusy ? (
                    <div className={styles.emptyBox}>
                      Analyzing paper content...
                    </div>
                  ) : null}

                  {aiResult ? (
                    <div className={styles.panelCard} style={{ padding: 12 }}>
                      <span className={styles.badgePrimary}>
                        Model: {aiResult.modelId}
                      </span>
                      <strong style={{ fontSize: 12 }}>
                        Verified From Paper Sources
                      </strong>
                      {aiResult.verifiedFromSource.length === 0 ? (
                        <div className={styles.rowMeta}>
                          No direct source snippets returned.
                        </div>
                      ) : (
                        <ul style={{ margin: 0, paddingLeft: 16 }}>
                          {aiResult.verifiedFromSource.map((src, idx) => (
                            <li key={idx} style={{ fontSize: 12 }}>
                              {src}
                            </li>
                          ))}
                        </ul>
                      )}
                      <strong style={{ fontSize: 12 }}>
                        AI Analysis & Explanation
                      </strong>
                      <div style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>
                        {aiResult.aiAnalysis}
                      </div>
                      {aiResult.keyPoints.length > 0 ? (
                        <ul style={{ margin: 0, paddingLeft: 16 }}>
                          {aiResult.keyPoints.map((kp, idx) => (
                            <li key={idx} style={{ fontSize: 12 }}>
                              {kp}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </aside>
        </div>
      </ViewBody>
    </>
  );
};

export const Component = ResearchPaperReaderPage;
