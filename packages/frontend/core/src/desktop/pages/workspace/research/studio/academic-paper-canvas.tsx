import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import { PageDetailEditor } from '@affine/core/components/page-detail-editor';
import { DetailPageWrapper } from '@affine/core/desktop/pages/workspace/detail-page/detail-page-wrapper';
import {
  type AcademicAuthor,
  type AcademicDocumentContent,
  type ResearchDocumentObjectType,
  ResearchTemplateType,
  type StudioContextSelection,
  type WritingAssistanceAction,
  type WritingAssistanceResponse,
} from '@affine/core/modules/research';
import { AiOutlineIcon, PlusIcon, QuoteIcon } from '@blocksuite/icons/rc';
import { useCallback, useEffect, useRef, useState } from 'react';

import * as styles from '../research.css';
import * as studioStyles from './studio-layout.css';

const EXTRA_AI_TOOLS: Array<{
  label: string;
  kind: 'writing' | 'assistant';
  writingAction?: WritingAssistanceAction;
  assistantPrompt?: string;
}> = [
  { label: 'Summarize Selection', kind: 'writing', writingAction: 'shorten' },
  {
    label: 'Find Repetitive Content',
    kind: 'writing',
    writingAction: 'find_repetition',
  },
  {
    label: 'Flag Unsupported Claims',
    kind: 'writing',
    writingAction: 'find_unsupported_claims',
  },
  {
    label: 'Suggest Missing Sections',
    kind: 'assistant',
    assistantPrompt:
      'Analyze the current manuscript structure and suggest any missing standard academic sections.',
  },
  {
    label: 'Explain Technical Concepts',
    kind: 'assistant',
    assistantPrompt:
      'Explain the core technical concepts in the active selection or methodology section.',
  },
];

export interface AcademicPaperCanvasProps {
  activeDoc: ResearchDocumentObjectType | null;
  content: AcademicDocumentContent | null;
  previewOpen: boolean;
  previewSvg: string;
  previewBusy: boolean;
  undoCount: number;
  aiBusy: boolean;
  aiSuggestion: WritingAssistanceResponse | null;
  aiAssistantAnswer: string | null;
  onChangeContent: (next: AcademicDocumentContent) => void;
  onEditorLoad: (editor: AffineEditorContainer) => void;
  onSelectContext: (ctx: StudioContextSelection) => void;
  onOpenFormatAutoModal: () => void;
  onUndoFormatting: () => void;
  onCreatePaperClick: () => void;
  onOpenCitePicker: () => void;
  onRunAiImproveSelection: (
    action: WritingAssistanceAction,
    text?: string
  ) => void;
  onChallengeSelection?: (text?: string) => void;
  onRunAssistantPrompt: (prompt: string) => void;
  onAcceptAiSuggestion: () => void;
  onInsertAiAtCursor: (text: string) => void;
  onDismissAiSuggestion: () => void;
  onDismissAiAnswer: () => void;
  fontFamily?: string;
  fontSizePx?: string;
  onJumpReady?: (jumpFn: (area: string, sectionId?: string) => void) => void;
}

export const AcademicPaperCanvas = ({
  activeDoc,
  content,
  previewOpen,
  previewSvg,
  previewBusy,
  undoCount,
  aiBusy,
  aiSuggestion,
  aiAssistantAnswer,
  onChangeContent,
  onEditorLoad,
  onSelectContext,
  onOpenFormatAutoModal,
  onUndoFormatting,
  onCreatePaperClick,
  onOpenCitePicker,
  onRunAiImproveSelection,
  onChallengeSelection,
  onRunAssistantPrompt,
  onAcceptAiSuggestion,
  onInsertAiAtCursor,
  onDismissAiSuggestion,
  onDismissAiAnswer,
  fontFamily,
  fontSizePx,
  onJumpReady,
}: AcademicPaperCanvasProps) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const abstractRef = useRef<HTMLTextAreaElement | null>(null);
  const indexTermsRef = useRef<HTMLInputElement | null>(null);
  const referencesRef = useRef<HTMLDivElement | null>(null);
  const editorMountRef = useRef<HTMLDivElement | null>(null);

  const [selectedPassage, setSelectedPassage] = useState('');
  const [askAiOpen, setAskAiOpen] = useState(false);
  const [askPrompt, setAskPrompt] = useState('');
  const [moreAiOpen, setMoreAiOpen] = useState(false);

  // Register section jump helper for Document Structure & Document Checker
  useEffect(() => {
    if (!onJumpReady) return;
    onJumpReady((area: string, sectionId?: string) => {
      if (area === 'abstract' && abstractRef.current) {
        abstractRef.current.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
        abstractRef.current.focus();
        return;
      }
      if (area === 'indexTerms' && indexTermsRef.current) {
        indexTermsRef.current.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
        indexTermsRef.current.focus();
        return;
      }
      if (area === 'references' && referencesRef.current) {
        referencesRef.current.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
        return;
      }
      if (editorMountRef.current) {
        const secHeading = content?.sections.find(
          s => s.id === sectionId
        )?.heading;
        if (secHeading) {
          const headings = editorMountRef.current.querySelectorAll(
            'h1, h2, h3, [data-block-id]'
          );
          for (const el of Array.from(headings)) {
            if (
              el.textContent?.toLowerCase().includes(secHeading.toLowerCase())
            ) {
              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
              return;
            }
          }
        }
        editorMountRef.current.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }
    });
  }, [content?.sections, onJumpReady]);

  // Track text selection cleanly for contextual right sidebar + bottom AI bar without overlapping BlockSuite's toolbar
  const captureSelectionContext = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      return;
    }
    const text = sel.toString().trim();
    if (text.length < 2) return;
    if (
      scrollRef.current &&
      sel.anchorNode &&
      !scrollRef.current.contains(sel.anchorNode)
    ) {
      return;
    }
    setSelectedPassage(text);
    if (/^\[@[^\]]+\]$|^\[[\d,\s-]+\]$/.test(text)) {
      onSelectContext({
        type: 'citation',
        label: text,
        citeKey: text.replace(/^\[@?/, '').replace(/\]$/, ''),
        selectedText: text,
      });
    } else {
      onSelectContext({
        type: 'paragraph',
        label: 'Selected Passage',
        selectedText: text,
      });
    }
  }, [onSelectContext]);

  useEffect(() => {
    const handler = () => captureSelectionContext();
    document.addEventListener('mouseup', handler);
    document.addEventListener('keyup', handler);
    return () => {
      document.removeEventListener('mouseup', handler);
      document.removeEventListener('keyup', handler);
    };
  }, [captureSelectionContext]);

  if (!activeDoc || !content) {
    return (
      <div className={studioStyles.paperCanvasScroll}>
        <div
          className={studioStyles.paperSheet}
          style={{
            textAlign: 'center',
            alignItems: 'center',
            padding: '56px 36px',
          }}
        >
          <span className={studioStyles.paperSectionBadge}>
            InkWise Academic Writing Studio
          </span>
          <h2 style={{ margin: 0, fontSize: 22, color: '#171717' }}>
            Start Your Research Manuscript
          </h2>
          <p
            style={{
              margin: 0,
              fontSize: 13.5,
              color: '#777782',
              maxWidth: 480,
            }}
          >
            Create a structured academic paper using IEEE Conference, IEEE
            Journal, Research Proposal, Literature Review, or Thesis templates,
            or format existing notes automatically into an IEEE layout.
          </p>
          <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
            <button
              type="button"
              className={studioStyles.primaryActionBtn}
              onClick={onCreatePaperClick}
            >
              <PlusIcon /> New Research Paper
            </button>
            <button
              type="button"
              className={studioStyles.compactBtn}
              onClick={onOpenFormatAutoModal}
            >
              Format Document Automatically
            </button>
          </div>
        </div>
      </div>
    );
  }

  const fmt = content.formatting;
  const isTwoColPaper =
    activeDoc.templateType === ResearchTemplateType.ieee_conference ||
    activeDoc.templateType === ResearchTemplateType.ieee_journal ||
    fmt?.columnMode === 'two';

  return (
    <div
      className={studioStyles.centerSplitGrid}
      style={{ position: 'relative' }}
    >
      {/* Main Paper Editor Canvas */}
      <div
        ref={scrollRef}
        className={studioStyles.paperCanvasScroll}
        onClick={() =>
          onSelectContext({ type: 'document', label: content.title })
        }
      >
        {/* Subtle Paper Utility Strip */}
        <div
          style={{
            maxWidth: 820,
            margin: '0 auto 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className={styles.badgePrimary}>
              {activeDoc.templateType.replace(/_/g, ' ').toUpperCase()}
            </span>
            <span className={styles.badge}>
              {isTwoColPaper ? 'IEEE 2-Col Spec' : 'Single Column'}
            </span>
            <span className={styles.badge}>{content.wordCount ?? 0} words</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className={studioStyles.compactBtn}
              onClick={e => {
                e.stopPropagation();
                onOpenFormatAutoModal();
              }}
              data-testid="format-as-ieee-btn"
            >
              Format Document Automatically
            </button>
            {undoCount > 0 ? (
              <button
                type="button"
                className={studioStyles.compactBtn}
                onClick={e => {
                  e.stopPropagation();
                  onUndoFormatting();
                }}
              >
                Undo Auto-Format ({undoCount})
              </button>
            ) : null}
          </div>
        </div>

        {/* White Academic Paper Page (forced crisp light theme variables) */}
        <article
          className={studioStyles.paperSheet}
          data-two-col={isTwoColPaper ? 'true' : undefined}
          style={{
            fontFamily:
              fontFamily && fontFamily !== 'inherit' ? fontFamily : undefined,
            fontSize:
              fontSizePx && fontSizePx !== 'inherit'
                ? fontSizePx
                : fmt?.fontSizePt
                  ? `${Math.max(13, fmt.fontSizePt + 4)}px`
                  : undefined,
            lineHeight: fmt?.lineSpacing ?? 1.6,
          }}
          onClick={e => e.stopPropagation()}
        >
          {/* TITLE */}
          <textarea
            className={studioStyles.paperTitleTextarea}
            rows={2}
            value={content.title}
            placeholder="Paper Title"
            onChange={e =>
              onChangeContent({ ...content, title: e.target.value })
            }
          />

          {/* AUTHORS */}
          <div className={studioStyles.paperAuthorsRow}>
            {content.authors.map((author, idx) => (
              <div key={idx} className={studioStyles.paperAuthorCard}>
                <input
                  className={studioStyles.inlinePlainInput}
                  style={{ fontWeight: 600 }}
                  placeholder="Author Name"
                  value={author.name}
                  onChange={e => {
                    const next: AcademicAuthor[] = [...content.authors];
                    next[idx] = { ...next[idx], name: e.target.value };
                    onChangeContent({ ...content, authors: next });
                  }}
                />
                <input
                  className={studioStyles.inlinePlainInput}
                  style={{
                    fontSize: 11.5,
                    color: '#52525B',
                    fontStyle: 'italic',
                  }}
                  placeholder="Department / University"
                  value={author.affiliation ?? ''}
                  onChange={e => {
                    const next = [...content.authors];
                    next[idx] = { ...next[idx], affiliation: e.target.value };
                    onChangeContent({ ...content, authors: next });
                  }}
                />
                <input
                  className={studioStyles.inlinePlainInput}
                  style={{ fontSize: 11, color: '#52525B' }}
                  placeholder="email@university.edu"
                  value={author.email ?? ''}
                  onChange={e => {
                    const next = [...content.authors];
                    next[idx] = { ...next[idx], email: e.target.value };
                    onChangeContent({ ...content, authors: next });
                  }}
                />
              </div>
            ))}
            <button
              type="button"
              className={studioStyles.compactBtn}
              style={{ alignSelf: 'center', height: 26, fontSize: 11 }}
              onClick={() =>
                onChangeContent({
                  ...content,
                  authors: [
                    ...content.authors,
                    {
                      name: 'Author Name',
                      affiliation: 'University Name',
                      email: 'author@edu',
                    },
                  ],
                })
              }
            >
              + Author
            </button>
          </div>

          {/* ABSTRACT */}
          <div className={studioStyles.paperAbstractBox}>
            <span className={studioStyles.paperSectionBadge}>Abstract</span>
            <textarea
              ref={abstractRef}
              className={studioStyles.paperAbstractTextarea}
              value={content.abstract}
              placeholder="Write your abstract here..."
              onChange={e =>
                onChangeContent({ ...content, abstract: e.target.value })
              }
              onFocus={() =>
                onSelectContext({
                  type: 'paragraph',
                  label: 'Abstract',
                  selectedText: content.abstract,
                })
              }
            />
          </div>

          {/* INDEX TERMS */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '6px 12px',
              borderRadius: 7,
              background: '#FAFAFC',
              border: '1px solid #E5E5EA',
            }}
          >
            <span
              className={studioStyles.paperSectionBadge}
              style={{ flexShrink: 0 }}
            >
              Index Terms
            </span>
            <input
              ref={indexTermsRef}
              style={{
                flex: 1,
                border: 'none',
                outline: 'none',
                background: 'transparent',
                fontSize: 12.5,
                color: '#171717',
              }}
              value={(content.indexTerms ?? []).join(', ')}
              placeholder="Machine Learning, Healthcare, Prediction, Artificial Intelligence"
              onChange={e =>
                onChangeContent({
                  ...content,
                  indexTerms: e.target.value
                    .split(',')
                    .map(s => s.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>

          {/* BLOCKSUITE MANUSCRIPT BODY EDITOR (native selection toolbar unobstructed; Info bar hidden) */}
          <div
            ref={editorMountRef}
            className="affine-page-viewport"
            style={{
              position: 'relative',
              minHeight: 420,
              containerName: 'viewport',
              containerType: 'inline-size',
            }}
            onClick={() =>
              onSelectContext({ type: 'paragraph', label: 'Manuscript Body' })
            }
          >
            <DetailPageWrapper
              pageId={activeDoc.docId}
              canAccess
              skeleton={
                <div className={styles.emptyBox}>Loading editor...</div>
              }
              notFound={
                <div className={styles.emptyBox}>
                  Initializing InkWise BlockSuite manuscript...
                </div>
              }
            >
              <PageDetailEditor onLoad={onEditorLoad} hideDocMetaHeader />
            </DetailPageWrapper>
          </div>

          {/* REFERENCES SECTION */}
          <div
            ref={referencesRef}
            style={{
              paddingTop: 12,
              borderTop: '1px solid #E5E5EA',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span className={studioStyles.paperSectionBadge}>References</span>
              <button
                type="button"
                className={studioStyles.compactBtn}
                style={{ height: 24, fontSize: 11 }}
                onClick={e => {
                  e.stopPropagation();
                  onOpenCitePicker();
                }}
              >
                + Cite Reference
              </button>
            </div>
            {(content.references ?? []).length === 0 ? (
              <div style={{ fontSize: 12.5, color: '#777782' }}>
                [1] Add citations using the Citation Tools panel or Cite button.
              </div>
            ) : (
              (content.references ?? []).map((refLine, idx) => (
                <div
                  key={idx}
                  onClick={e => {
                    e.stopPropagation();
                    onSelectContext({
                      type: 'citation',
                      label: `Reference [${idx + 1}]`,
                      selectedText: refLine,
                    });
                  }}
                  style={{
                    fontSize: 12.5,
                    color: '#171717',
                    lineHeight: 1.5,
                    cursor: 'pointer',
                    padding: '2px 4px',
                    borderRadius: 4,
                  }}
                >
                  {refLine}
                </div>
              ))
            )}
          </div>
        </article>
      </div>

      {/* FLOATING BOTTOM AI BAR (anchored at bottom of editor, never overlapping selection toolbar) */}
      <div
        className={studioStyles.floatingBottomAiWrapper}
        style={previewOpen ? { left: '28%' } : undefined}
      >
        {/* AI Ask Prompt Popover */}
        {askAiOpen ? (
          <form
            className={studioStyles.floatingAiPopoverCard}
            onSubmit={e => {
              e.preventDefault();
              if (!askPrompt.trim()) return;
              onRunAssistantPrompt(askPrompt.trim());
              setAskAiOpen(false);
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <strong style={{ fontSize: 12.5, color: '#7040C8' }}>
                Ask InkWise Research AI
              </strong>
              <button
                type="button"
                className={studioStyles.compactBtn}
                style={{ height: 22, fontSize: 11 }}
                onClick={() => setAskAiOpen(false)}
              >
                Close
              </button>
            </div>
            <textarea
              autoFocus
              className={styles.textareaControl}
              style={{ minHeight: 54, fontSize: 12.5 }}
              placeholder="Ask about your paper, request citations, structure help, or explanations..."
              value={askPrompt}
              onChange={e => setAskPrompt(e.target.value)}
            />
            <div
              style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}
            >
              <button
                type="submit"
                className={studioStyles.primaryActionBtn}
                disabled={aiBusy || !askPrompt.trim()}
              >
                <AiOutlineIcon /> {aiBusy ? 'Thinking...' : 'Run AI'}
              </button>
            </div>
          </form>
        ) : null}

        {/* Non-Destructive AI Suggestion / Answer Preview Card */}
        {aiSuggestion || aiAssistantAnswer ? (
          <div className={studioStyles.floatingAiPopoverCard}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <strong style={{ fontSize: 12.5, color: '#7040C8' }}>
                {aiSuggestion
                  ? 'Suggested Revision (Approval Required)'
                  : 'Research AI Response'}
              </strong>
              <button
                type="button"
                className={studioStyles.compactBtn}
                style={{ height: 22, fontSize: 11 }}
                onClick={() => {
                  onDismissAiSuggestion();
                  onDismissAiAnswer();
                }}
              >
                Dismiss
              </button>
            </div>
            <div
              style={{
                fontSize: 12.5,
                lineHeight: 1.55,
                color: '#171717',
                whiteSpace: 'pre-wrap',
                background: '#FAFAFC',
                padding: '8px 10px',
                borderRadius: 8,
                border: '1px solid #E5E5EA',
              }}
            >
              {aiSuggestion ? aiSuggestion.suggestedText : aiAssistantAnswer}
            </div>
            <div
              style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}
            >
              {aiSuggestion ? (
                <button
                  type="button"
                  className={studioStyles.primaryActionBtn}
                  onClick={onAcceptAiSuggestion}
                >
                  Replace Selection
                </button>
              ) : null}
              <button
                type="button"
                className={studioStyles.compactBtn}
                onClick={() => {
                  const txt = aiSuggestion
                    ? aiSuggestion.suggestedText
                    : aiAssistantAnswer || '';
                  if (txt) onInsertAiAtCursor(txt);
                  onDismissAiSuggestion();
                  onDismissAiAnswer();
                }}
              >
                Insert at Cursor
              </button>
            </div>
          </div>
        ) : null}

        {/* Bottom Floating Pill Bar */}
        <div
          className={studioStyles.floatingBottomAiBar}
          onMouseDown={e => e.preventDefault()}
        >
          <button
            type="button"
            className={studioStyles.selectionToolBtn}
            data-active={askAiOpen}
            style={{
              background: askAiOpen ? '#7040C8' : '#F0EAFE',
              color: askAiOpen ? '#FFFFFF' : '#7040C8',
              fontWeight: 600,
            }}
            disabled={aiBusy}
            onClick={() => {
              setMoreAiOpen(false);
              setAskAiOpen(o => !o);
            }}
          >
            <AiOutlineIcon /> Ask AI
          </button>
          <button
            type="button"
            className={studioStyles.selectionToolBtn}
            disabled={aiBusy}
            onClick={() =>
              onRunAiImproveSelection(
                'improve_tone',
                selectedPassage || undefined
              )
            }
          >
            Improve
          </button>
          {onChallengeSelection ? (
            <button
              type="button"
              className={studioStyles.selectionToolBtn}
              disabled={aiBusy || !selectedPassage}
              title={
                selectedPassage
                  ? 'Challenge selected reasoning with AI Devil’s Advocate'
                  : 'Select text in the paper to challenge it'
              }
              onClick={() => onChallengeSelection(selectedPassage || undefined)}
            >
              Challenge with AI
            </button>
          ) : null}
          <button
            type="button"
            className={studioStyles.selectionToolBtn}
            disabled={aiBusy}
            onClick={() =>
              onRunAiImproveSelection(
                'simplify_writing',
                selectedPassage || undefined
              )
            }
          >
            Simplify
          </button>
          <button
            type="button"
            className={studioStyles.selectionToolBtn}
            disabled={aiBusy}
            onClick={() =>
              onRunAiImproveSelection('expand', selectedPassage || undefined)
            }
          >
            Expand
          </button>
          <button
            type="button"
            className={studioStyles.selectionToolBtn}
            disabled={aiBusy}
            onClick={() =>
              onRunAiImproveSelection(
                'check_grammar',
                selectedPassage || undefined
              )
            }
          >
            Grammar
          </button>
          <button
            type="button"
            className={studioStyles.selectionToolBtn}
            disabled={aiBusy}
            onClick={() =>
              onRunAssistantPrompt(
                'Review the active manuscript and suggest where verified references should be cited.'
              )
            }
          >
            Suggest Citations
          </button>

          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className={studioStyles.selectionToolBtn}
              disabled={aiBusy}
              onClick={() => {
                setAskAiOpen(false);
                setMoreAiOpen(o => !o);
              }}
            >
              More AI ▴
            </button>
            {moreAiOpen ? (
              <div
                className={studioStyles.dropdownMenu}
                style={{
                  top: 'auto',
                  bottom: 'calc(100% + 8px)',
                  right: 0,
                  minWidth: 215,
                }}
              >
                {EXTRA_AI_TOOLS.map(tool => (
                  <button
                    key={tool.label}
                    type="button"
                    className={studioStyles.dropdownItem}
                    onClick={() => {
                      setMoreAiOpen(false);
                      if (tool.kind === 'writing' && tool.writingAction) {
                        onRunAiImproveSelection(
                          tool.writingAction,
                          selectedPassage || undefined
                        );
                      } else if (tool.assistantPrompt) {
                        onRunAssistantPrompt(tool.assistantPrompt);
                      }
                    }}
                  >
                    {tool.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <span
            style={{
              width: 1,
              height: 18,
              background: '#E5E5EA',
              margin: '0 2px',
            }}
          />

          <button
            type="button"
            className={studioStyles.selectionToolBtn}
            onClick={onOpenCitePicker}
          >
            <QuoteIcon /> Cite
          </button>
        </div>
      </div>

      {/* Live Official 2-Column IEEE Typst Preview Pane (Toggled from Top Toolbar) */}
      {previewOpen ? (
        <div
          style={{
            width: '44%',
            minWidth: 340,
            borderLeft: '1px solid #E5E5EA',
            background: '#E8E9EE',
            overflowY: 'auto',
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 700, color: '#171717' }}>
              Live Typeset Preview ({activeDoc.templateType.replace(/_/g, ' ')})
            </span>
            {previewBusy ? (
              <span className={styles.badgePrimary}>Rendering...</span>
            ) : (
              <span className={styles.badgeSuccess}>Official Spec</span>
            )}
          </div>
          {previewSvg ? (
            <div
              style={{
                background: '#FFFFFF',
                border: '1px solid #E5E5EA',
                borderRadius: 6,
                boxShadow: '0 4px 16px rgba(23, 23, 23, 0.1)',
                overflow: 'hidden',
              }}
              dangerouslySetInnerHTML={{ __html: previewSvg }}
            />
          ) : (
            <div className={styles.emptyBox}>Compiling live preview...</div>
          )}
        </div>
      ) : null}
    </div>
  );
};
