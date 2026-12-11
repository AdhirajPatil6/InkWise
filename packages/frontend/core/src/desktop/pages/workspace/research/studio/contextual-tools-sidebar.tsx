import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import type { Doc } from '@affine/core/modules/doc';
import {
  type AcademicDocumentContent,
  type AcademicFormattingConfig,
  CitationStyleType,
  type DocumentValidationIssue,
  getDefaultFormattingForTemplate,
  isIeeeLockedTemplate,
  type ResearchDocumentObjectType,
  type ResearchReferenceObjectType,
  ResearchTemplateType,
  type StudioContextSelection,
  type WritingAssistanceAction,
  type WritingAssistanceResponse,
} from '@affine/core/modules/research';
import {
  AiOutlineIcon,
  ArrowDownSmallIcon,
  ArrowRightSmallIcon,
  CodeBlockIcon,
  DownloadIcon,
  ImageIcon,
  LockIcon,
  SearchIcon,
  TableIcon,
  TeXIcon,
  WarningIcon,
} from '@blocksuite/icons/rc';
import { cssVar } from '@toeverything/theme';
import { cssVarV2 } from '@toeverything/theme/v2';
import { useEffect, useMemo, useState } from 'react';

import { PageWritingGapPanel } from '../components/page-writing-gap-panel';
import { DeepInsightsPanel } from '../insights';
import * as styles from '../research.css';
import * as studioStyles from './studio-layout.css';

export type StudioRightSidebarTab = 'tools' | 'insights' | 'coach';

type AccordionKey =
  | 'formatting'
  | 'citations'
  | 'insert'
  | 'ai'
  | 'checker'
  | 'export';

const AI_RESEARCH_TOOLS: Array<{
  label: string;
  kind: 'writing' | 'assistant';
  writingAction?: WritingAssistanceAction;
  assistantPrompt?: string;
}> = [
  {
    label: 'Improve Academic Writing',
    kind: 'writing',
    writingAction: 'improve_tone',
  },
  {
    label: 'Simplify Technical Language',
    kind: 'writing',
    writingAction: 'simplify_writing',
  },
  {
    label: 'Expand Paragraph',
    kind: 'writing',
    writingAction: 'expand',
  },
  {
    label: 'Summarize Selection',
    kind: 'writing',
    writingAction: 'shorten',
  },
  {
    label: 'Check Grammar',
    kind: 'writing',
    writingAction: 'check_grammar',
  },
  {
    label: 'Find Repetitive Content',
    kind: 'writing',
    writingAction: 'find_repetition',
  },
  {
    label: 'Suggest Citations',
    kind: 'assistant',
    assistantPrompt:
      'Review the active manuscript and suggest where verified references should be cited.',
  },
  {
    label: 'Identify Unsupported Claims',
    kind: 'writing',
    writingAction: 'find_unsupported_claims',
  },
  {
    label: 'Suggest Missing Sections',
    kind: 'assistant',
    assistantPrompt:
      'Analyze the current manuscript structure and list any missing standard academic sections.',
  },
  {
    label: 'Explain Technical Concepts',
    kind: 'assistant',
    assistantPrompt:
      'Explain the core technical concepts in the active selection or methodology section.',
  },
];

export interface ContextualToolsSidebarProps {
  width: number;
  activeDoc: ResearchDocumentObjectType | null;
  studioDoc?: Doc | null;
  editorContainer?: AffineEditorContainer | null;
  requestedRightTab?: {
    tab: StudioRightSidebarTab;
    seq: number;
  } | null;
  content: AcademicDocumentContent | null;
  contextSelection: StudioContextSelection;
  references: ResearchReferenceObjectType[];
  validationIssues: DocumentValidationIssue[];
  aiBusy: boolean;
  aiSuggestion: WritingAssistanceResponse | null;
  aiAssistantAnswer: string | null;
  onChangeContent: (next: AcademicDocumentContent) => void;
  onChangeTemplate: (templateType: ResearchTemplateType) => void;
  onChangeCitationStyle: (style: CitationStyleType) => void;
  onJumpToTarget: (area: string, sectionId?: string) => void;
  onInsertBlock: (
    kind:
      | 'figure'
      | 'table'
      | 'equation'
      | 'algorithm'
      | 'footnote'
      | 'pageBreak'
      | 'crossRef'
      | 'appendix'
  ) => void;
  onOpenCiteModal: () => void;
  onOpenQuickRefTool: (mode: 'manual' | 'doi' | 'bibtex' | 'ris') => void;
  onRenumberBibliography: () => void;
  onRunWritingAi: (
    action: WritingAssistanceAction,
    textOverride?: string
  ) => void;
  onRunAssistantPrompt: (prompt: string) => void;
  onAcceptAiSuggestion: () => void;
  onDismissAiSuggestion: () => void;
  onInsertAtCursor?: (heading: string, body?: string) => void;
  onStatusMessage?: (message: string) => void;
  onOpenDeepInsights?: () => void;
  onOpenWritingDnaSettings?: () => void;
  onExport: (format: 'pdf' | 'docx' | 'tex' | 'bib' | 'md') => void;
}

export const ContextualToolsSidebar = ({
  width,
  activeDoc,
  studioDoc,
  editorContainer,
  requestedRightTab,
  content,
  contextSelection,
  references,
  validationIssues,
  aiBusy,
  aiSuggestion,
  aiAssistantAnswer,
  onChangeContent,
  onChangeTemplate,
  onChangeCitationStyle,
  onJumpToTarget,
  onInsertBlock,
  onOpenCiteModal,
  onOpenQuickRefTool,
  onRenumberBibliography,
  onRunWritingAi,
  onRunAssistantPrompt,
  onAcceptAiSuggestion,
  onDismissAiSuggestion,
  onInsertAtCursor,
  onStatusMessage,
  onOpenDeepInsights,
  onOpenWritingDnaSettings,
  onExport,
}: ContextualToolsSidebarProps) => {
  const [rightTab, setRightTab] = useState<StudioRightSidebarTab>('tools');
  const [openSections, setOpenSections] = useState<
    Record<AccordionKey, boolean>
  >({
    formatting: true,
    citations: true,
    insert: false,
    ai: false,
    checker: false,
    export: false,
  });

  useEffect(() => {
    if (requestedRightTab) {
      setRightTab(requestedRightTab.tab);
    }
  }, [requestedRightTab]);

  const [refSearch, setRefSearch] = useState('');
  const [aiTextDraft, setAiTextDraft] = useState('');

  const toggleSection = (key: AccordionKey) =>
    setOpenSections(prev => ({ ...prev, [key]: !prev[key] }));

  const templateType =
    activeDoc?.templateType ?? ResearchTemplateType.ieee_conference;
  const ieeeLocked = isIeeeLockedTemplate(templateType);
  const formatting: AcademicFormattingConfig = useMemo(
    () => content?.formatting ?? getDefaultFormattingForTemplate(templateType),
    [content?.formatting, templateType]
  );

  const updateFormatting = (patch: Partial<AcademicFormattingConfig>) => {
    if (!content || ieeeLocked) return;
    onChangeContent({
      ...content,
      formatting: { ...formatting, ...patch },
    });
  };

  const matchedCitation = useMemo(() => {
    if (contextSelection.type !== 'citation' || !contextSelection.citeKey) {
      return null;
    }
    return references.find(r => r.citeKey === contextSelection.citeKey) ?? null;
  }, [contextSelection, references]);

  const selectedFigure = useMemo(
    () =>
      contextSelection.type === 'figure'
        ? (content?.figures.find(f => f.id === contextSelection.figureId) ??
          null)
        : null,
    [content?.figures, contextSelection]
  );

  const selectedTable = useMemo(
    () =>
      contextSelection.type === 'table'
        ? (content?.tables.find(t => t.id === contextSelection.tableId) ?? null)
        : null,
    [content?.tables, contextSelection]
  );

  const selectedEquation = useMemo(
    () =>
      contextSelection.type === 'equation'
        ? (content?.equations.find(e => e.id === contextSelection.equationId) ??
          null)
        : null,
    [content?.equations, contextSelection]
  );

  const filteredRefs = useMemo(() => {
    const q = refSearch.trim().toLowerCase();
    return references
      .filter(
        r =>
          !q ||
          r.title.toLowerCase().includes(q) ||
          r.citeKey.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [refSearch, references]);

  return (
    <aside className={studioStyles.rightSidebar} style={{ width }}>
      <div className={studioStyles.sidebarHeader}>
        <span className={studioStyles.sidebarTitle}>
          {rightTab === 'insights'
            ? 'Deep Insights'
            : rightTab === 'coach'
              ? 'Canvas Coach'
              : 'Research Inspector'}
        </span>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '2px 8px',
            borderRadius: 999,
            fontSize: 10.5,
            fontWeight: 700,
            background: cssVar('primaryColor'),
            color: '#FFFFFF',
            letterSpacing: '0.04em',
          }}
        >
          {rightTab === 'tools'
            ? contextSelection.type.toUpperCase()
            : rightTab === 'insights'
              ? 'GRAPH'
              : 'LIVE'}
        </span>
      </div>

      <div
        className={studioStyles.rightSidebarTabRow}
        role="tablist"
        aria-label="Writing Studio Inspector Tabs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={rightTab === 'tools'}
          className={studioStyles.rightSidebarTabBtn}
          data-active={rightTab === 'tools'}
          onClick={() => setRightTab('tools')}
        >
          Tools
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={rightTab === 'insights'}
          className={studioStyles.rightSidebarTabBtn}
          data-active={rightTab === 'insights'}
          onClick={() => setRightTab('insights')}
        >
          Deep Insights
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={rightTab === 'coach'}
          className={studioStyles.rightSidebarTabBtn}
          data-active={rightTab === 'coach'}
          onClick={() => setRightTab('coach')}
        >
          Canvas Coach
        </button>
      </div>

      {rightTab === 'insights' ? (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <DeepInsightsPanel
            compact
            defaultCanvasId={activeDoc?.docId}
            onInsertToActiveDoc={(heading, body) =>
              onInsertAtCursor?.(heading, body)
            }
          />
        </div>
      ) : rightTab === 'coach' ? (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            padding: '10px',
          }}
        >
          <PageWritingGapPanel
            doc={studioDoc ?? null}
            editorContainer={editorContainer ?? null}
            onInserted={onStatusMessage}
          />
        </div>
      ) : (
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {/* CONTEXTUAL SELECTION PANEL */}
          <div className={studioStyles.contextBanner}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 13,
                fontWeight: 700,
                color: cssVar('textPrimaryColor'),
              }}
            >
              <span>
                {contextSelection.label ||
                  (contextSelection.type === 'document'
                    ? 'Document Overview'
                    : contextSelection.type)}
              </span>
            </div>

            {contextSelection.type === 'document' && content ? (
              <div
                style={{
                  fontSize: 12.5,
                  fontWeight: 500,
                  color: cssVar('textSecondaryColor'),
                }}
              >
                {content.sections.length} sections · {content.wordCount} words ·{' '}
                {content.references.length} refs
              </div>
            ) : null}

            {contextSelection.type === 'paragraph' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 12.5, color: '#3F3F46' }}>
                  {contextSelection.selectedText
                    ? `"${contextSelection.selectedText.slice(0, 72)}${contextSelection.selectedText.length > 72 ? '...' : ''}"`
                    : 'Editing paragraph text'}
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    style={{ height: 24, fontSize: 11 }}
                    disabled={aiBusy}
                    onClick={() =>
                      onRunWritingAi(
                        'improve_tone',
                        contextSelection.selectedText
                      )
                    }
                  >
                    Improve Tone
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    style={{ height: 24, fontSize: 11 }}
                    disabled={aiBusy}
                    onClick={() =>
                      onRunWritingAi(
                        'simplify_writing',
                        contextSelection.selectedText
                      )
                    }
                  >
                    Simplify
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    style={{ height: 24, fontSize: 11 }}
                    disabled={aiBusy}
                    onClick={() =>
                      onRunWritingAi('expand', contextSelection.selectedText)
                    }
                  >
                    Expand
                  </button>
                </div>
              </div>
            ) : null}

            {selectedFigure && content ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <input
                  className={styles.inputControl}
                  style={{ padding: '4px 7px', fontSize: 12 }}
                  value={selectedFigure.caption}
                  placeholder="Figure caption"
                  onChange={e =>
                    onChangeContent({
                      ...content,
                      figures: content.figures.map(f =>
                        f.id === selectedFigure.id
                          ? { ...f, caption: e.target.value }
                          : f
                      ),
                    })
                  }
                />
                <input
                  className={styles.inputControl}
                  style={{ padding: '4px 7px', fontSize: 12 }}
                  value={selectedFigure.description ?? ''}
                  placeholder="Figure description / alt"
                  onChange={e =>
                    onChangeContent({
                      ...content,
                      figures: content.figures.map(f =>
                        f.id === selectedFigure.id
                          ? { ...f, description: e.target.value }
                          : f
                      ),
                    })
                  }
                />
              </div>
            ) : null}

            {selectedTable && content ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <input
                  className={styles.inputControl}
                  style={{ padding: '4px 7px', fontSize: 12 }}
                  value={selectedTable.caption}
                  placeholder="Table caption"
                  onChange={e =>
                    onChangeContent({
                      ...content,
                      tables: content.tables.map(t =>
                        t.id === selectedTable.id
                          ? { ...t, caption: e.target.value }
                          : t
                      ),
                    })
                  }
                />
                <button
                  type="button"
                  className={studioStyles.compactBtn}
                  style={{ height: 24, fontSize: 11 }}
                  onClick={() =>
                    onChangeContent({
                      ...content,
                      tables: content.tables.map(t =>
                        t.id === selectedTable.id
                          ? {
                              ...t,
                              rows: [...t.rows, t.headers.map(() => '—')],
                            }
                          : t
                      ),
                    })
                  }
                >
                  + Add Table Row
                </button>
              </div>
            ) : null}

            {selectedEquation && content ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <input
                  className={styles.inputControl}
                  style={{
                    padding: '4px 7px',
                    fontSize: 12,
                    fontFamily: 'monospace',
                  }}
                  value={selectedEquation.latex}
                  placeholder="LaTeX expression"
                  onChange={e =>
                    onChangeContent({
                      ...content,
                      equations: content.equations.map(eq =>
                        eq.id === selectedEquation.id
                          ? { ...eq, latex: e.target.value }
                          : eq
                      ),
                    })
                  }
                />
              </div>
            ) : null}

            {contextSelection.type === 'citation' ? (
              <div style={{ fontSize: 11.5, color: '#171717' }}>
                {matchedCitation ? (
                  <>
                    <strong>{matchedCitation.title}</strong>
                    <div style={{ color: '#777782', marginTop: 2 }}>
                      Key: [@{matchedCitation.citeKey}] ·{' '}
                      {matchedCitation.publicationYear ?? 'n.d.'}
                      {matchedCitation.doi
                        ? ` · DOI: ${matchedCitation.doi}`
                        : ''}
                    </div>
                  </>
                ) : (
                  <span>{contextSelection.selectedText}</span>
                )}
              </div>
            ) : null}
          </div>

          {/* SECTION B: ACADEMIC FORMATTING */}
          <div className={studioStyles.accordionSection}>
            <button
              type="button"
              className={studioStyles.accordionTrigger}
              onClick={() => toggleSection('formatting')}
            >
              <span>B. Academic Formatting</span>
              {openSections.formatting ? (
                <ArrowDownSmallIcon />
              ) : (
                <ArrowRightSmallIcon />
              )}
            </button>
            {openSections.formatting && activeDoc ? (
              <div className={studioStyles.accordionBody}>
                <label className={styles.formField}>
                  Document Template
                  <select
                    className={styles.inputControl}
                    value={activeDoc.templateType}
                    onChange={e =>
                      onChangeTemplate(e.target.value as ResearchTemplateType)
                    }
                  >
                    <option value={ResearchTemplateType.ieee_conference}>
                      IEEE Conference (Official 2-Col)
                    </option>
                    <option value={ResearchTemplateType.ieee_journal}>
                      IEEE Journal (Official 2-Col)
                    </option>
                    <option value={ResearchTemplateType.generic_academic}>
                      Generic Academic
                    </option>
                    <option value={ResearchTemplateType.literature_review}>
                      Literature Review
                    </option>
                    <option value={ResearchTemplateType.research_proposal}>
                      Research Proposal
                    </option>
                    <option value={ResearchTemplateType.thesis_chapter}>
                      Thesis / APA / MLA Style
                    </option>
                  </select>
                </label>

                {ieeeLocked ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: '#F4F4F6',
                      border: '1px solid #171717',
                      color: '#171717',
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    <LockIcon style={{ fontSize: 16, flexShrink: 0 }} />
                    <span>
                      IEEE specification locked (US Letter, 2-Col, 10pt,
                      0.75&quot;/1.0&quot;/0.625&quot;)
                    </span>
                  </div>
                ) : null}

                <div className={studioStyles.compactGrid2}>
                  <label className={styles.formField}>
                    Columns
                    <select
                      className={styles.inputControl}
                      disabled={ieeeLocked}
                      value={formatting.columnMode}
                      onChange={e =>
                        updateFormatting({
                          columnMode: e.target.value as 'single' | 'two',
                        })
                      }
                    >
                      <option value="single">Single Column</option>
                      <option value="two">Two Column</option>
                    </select>
                  </label>
                  <label className={styles.formField}>
                    Page Size
                    <select
                      className={styles.inputControl}
                      disabled={ieeeLocked}
                      value={formatting.pageSize}
                      onChange={e =>
                        updateFormatting({
                          pageSize: e.target.value as 'us-letter' | 'a4',
                        })
                      }
                    >
                      <option value="us-letter">US Letter</option>
                      <option value="a4">A4</option>
                    </select>
                  </label>
                  <label className={styles.formField}>
                    Font Size (pt)
                    <input
                      type="number"
                      className={styles.inputControl}
                      disabled={ieeeLocked}
                      value={formatting.fontSizePt}
                      min={9}
                      max={14}
                      onChange={e =>
                        updateFormatting({ fontSizePt: Number(e.target.value) })
                      }
                    />
                  </label>
                  <label className={styles.formField}>
                    Line Spacing
                    <input
                      type="number"
                      step="0.05"
                      className={styles.inputControl}
                      disabled={ieeeLocked}
                      value={formatting.lineSpacing}
                      min={1}
                      max={2}
                      onChange={e =>
                        updateFormatting({
                          lineSpacing: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                  <label className={styles.formField}>
                    Figure Placement
                    <select
                      className={styles.inputControl}
                      disabled={ieeeLocked}
                      value={formatting.figurePlacement}
                      onChange={e =>
                        updateFormatting({
                          figurePlacement: e.target.value as
                            | 'top'
                            | 'here'
                            | 'bottom',
                        })
                      }
                    >
                      <option value="top">Top of Column</option>
                      <option value="here">Inline Here</option>
                      <option value="bottom">Bottom</option>
                    </select>
                  </label>
                  <label className={styles.formField}>
                    Table Placement
                    <select
                      className={styles.inputControl}
                      disabled={ieeeLocked}
                      value={formatting.tablePlacement}
                      onChange={e =>
                        updateFormatting({
                          tablePlacement: e.target.value as
                            | 'top'
                            | 'here'
                            | 'bottom',
                        })
                      }
                    >
                      <option value="top">Top of Column</option>
                      <option value="here">Inline Here</option>
                      <option value="bottom">Bottom</option>
                    </select>
                  </label>
                </div>
              </div>
            ) : null}
          </div>

          {/* SECTION C: CITATION TOOLS */}
          <div className={studioStyles.accordionSection}>
            <button
              type="button"
              className={studioStyles.accordionTrigger}
              onClick={() => toggleSection('citations')}
            >
              <span>C. Citation Tools</span>
              {openSections.citations ? (
                <ArrowDownSmallIcon />
              ) : (
                <ArrowRightSmallIcon />
              )}
            </button>
            {openSections.citations && activeDoc ? (
              <div className={studioStyles.accordionBody}>
                <label className={styles.formField}>
                  Citation Style
                  <select
                    className={styles.inputControl}
                    value={activeDoc.citationStyle}
                    onChange={e =>
                      onChangeCitationStyle(e.target.value as CitationStyleType)
                    }
                  >
                    <option value={CitationStyleType.ieee}>IEEE</option>
                    <option value={CitationStyleType.apa}>APA 7</option>
                    <option value={CitationStyleType.mla}>MLA 9</option>
                    <option value={CitationStyleType.chicago}>Chicago</option>
                  </select>
                </label>

                <div className={studioStyles.compactGrid2}>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={onOpenCiteModal}
                  >
                    + Insert Citation
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={() => onOpenQuickRefTool('manual')}
                  >
                    + Add Reference
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={() => onOpenQuickRefTool('doi')}
                  >
                    DOI Lookup
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={() => onOpenQuickRefTool('bibtex')}
                  >
                    Import BibTeX
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={() => onOpenQuickRefTool('ris')}
                  >
                    Import RIS
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={() => toggleSection('checker')}
                  >
                    Check Citations
                  </button>
                </div>

                <button
                  type="button"
                  className={studioStyles.primaryActionBtn}
                  style={{ justifyContent: 'center', width: '100%' }}
                  onClick={onRenumberBibliography}
                >
                  Generate / Renumber Bibliography
                </button>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '7px 10px',
                    borderRadius: 8,
                    background: '#FFFFFF',
                    border: '1px solid #D4D4DC',
                  }}
                >
                  <SearchIcon style={{ fontSize: 16, color: '#27272A' }} />
                  <input
                    value={refSearch}
                    onChange={e => setRefSearch(e.target.value)}
                    placeholder="Search references..."
                    style={{
                      border: 'none',
                      outline: 'none',
                      fontSize: 13,
                      fontWeight: 500,
                      width: '100%',
                      color: '#171717',
                    }}
                  />
                </div>

                {filteredRefs.map(r => (
                  <div
                    key={r.id}
                    onClick={onOpenCiteModal}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: '1px solid #D4D4DC',
                      background: '#FFFFFF',
                      cursor: 'pointer',
                      fontSize: 12.5,
                    }}
                  >
                    <div style={{ fontWeight: 700, color: '#171717' }}>
                      [@{r.citeKey}]
                    </div>
                    <div
                      style={{
                        color: '#3F3F46',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {r.title}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          {/* SECTION D: INSERT TOOLS */}
          <div className={studioStyles.accordionSection}>
            <button
              type="button"
              className={studioStyles.accordionTrigger}
              onClick={() => toggleSection('insert')}
            >
              <span>D. Insert Tools</span>
              {openSections.insert ? (
                <ArrowDownSmallIcon />
              ) : (
                <ArrowRightSmallIcon />
              )}
            </button>
            {openSections.insert ? (
              <div className={studioStyles.accordionBody}>
                <div className={studioStyles.compactGrid2}>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={() => onInsertBlock('figure')}
                  >
                    <ImageIcon /> Figure
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={() => onInsertBlock('table')}
                  >
                    <TableIcon /> Table
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={() => onInsertBlock('equation')}
                  >
                    <TeXIcon /> Equation
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={() => onInsertBlock('algorithm')}
                  >
                    <CodeBlockIcon /> Algorithm
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={() => onInsertBlock('footnote')}
                  >
                    Footnote
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={() => onInsertBlock('pageBreak')}
                  >
                    Page Break
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={() => onInsertBlock('crossRef')}
                  >
                    Cross-Ref
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={() => onInsertBlock('appendix')}
                  >
                    Appendix
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          {/* SECTION E: AI RESEARCH TOOLS */}
          <div className={studioStyles.accordionSection}>
            <button
              type="button"
              className={studioStyles.accordionTrigger}
              onClick={() => toggleSection('ai')}
            >
              <span
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <AiOutlineIcon style={{ fontSize: 16, color: '#171717' }} />
                E. AI Research Tools
              </span>
              {openSections.ai ? (
                <ArrowDownSmallIcon />
              ) : (
                <ArrowRightSmallIcon />
              )}
            </button>
            {openSections.ai ? (
              <div className={studioStyles.accordionBody}>
                <textarea
                  className={styles.textareaControl}
                  style={{ minHeight: 56, fontSize: 12 }}
                  placeholder="Select text in paper or paste passage here..."
                  value={aiTextDraft || contextSelection.selectedText || ''}
                  onChange={e => setAiTextDraft(e.target.value)}
                />
                <div
                  style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
                >
                  {AI_RESEARCH_TOOLS.map(tool => (
                    <button
                      key={tool.label}
                      type="button"
                      className={studioStyles.compactBtn}
                      disabled={aiBusy}
                      style={{ justifyContent: 'flex-start' }}
                      onClick={() => {
                        const targetText =
                          aiTextDraft.trim() || contextSelection.selectedText;
                        if (tool.kind === 'writing' && tool.writingAction) {
                          onRunWritingAi(tool.writingAction, targetText);
                        } else if (tool.assistantPrompt) {
                          onRunAssistantPrompt(tool.assistantPrompt);
                        }
                      }}
                    >
                      {tool.label}
                    </button>
                  ))}
                  {onOpenDeepInsights ? (
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      style={{ marginTop: 4, justifyContent: 'center' }}
                      onClick={onOpenDeepInsights}
                    >
                      <AiOutlineIcon /> Open Deep Insight Engine
                    </button>
                  ) : null}
                  {onOpenWritingDnaSettings ? (
                    <button
                      type="button"
                      className={studioStyles.compactBtn}
                      style={{ justifyContent: 'space-between' }}
                      onClick={onOpenWritingDnaSettings}
                    >
                      <span>Personal Writing DNA</span>
                      <span style={{ opacity: 0.7 }}>Settings →</span>
                    </button>
                  ) : null}
                </div>

                {aiSuggestion ? (
                  <div
                    style={{
                      padding: 10,
                      borderRadius: 8,
                      background: cssVar('backgroundSecondaryColor'),
                      border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                      fontSize: 12.5,
                    }}
                  >
                    <strong style={{ color: cssVar('textPrimaryColor') }}>
                      Suggested Revision (Approval Required)
                    </strong>
                    <div
                      style={{
                        whiteSpace: 'pre-wrap',
                        color: cssVar('textPrimaryColor'),
                      }}
                    >
                      {aiSuggestion.suggestedText}
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className={studioStyles.primaryActionBtn}
                        style={{
                          height: 26,
                          fontSize: 11,
                          flex: 1,
                          justifyContent: 'center',
                        }}
                        onClick={onAcceptAiSuggestion}
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        className={studioStyles.compactBtn}
                        style={{ height: 26, fontSize: 11 }}
                        onClick={onDismissAiSuggestion}
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ) : null}

                {aiAssistantAnswer ? (
                  <div
                    style={{
                      padding: 10,
                      borderRadius: 8,
                      background: cssVar('backgroundSecondaryColor'),
                      border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
                      fontSize: 12,
                      color: cssVar('textPrimaryColor'),
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {aiAssistantAnswer}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* SECTION F: DOCUMENT CHECKER */}
          <div className={studioStyles.accordionSection}>
            <button
              type="button"
              className={studioStyles.accordionTrigger}
              onClick={() => toggleSection('checker')}
            >
              <span
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <span>F. Document Checker</span>
                <span
                  className={
                    validationIssues.length === 0
                      ? styles.badgeSuccess
                      : styles.badgeWarning
                  }
                >
                  {validationIssues.length}
                </span>
              </span>
              {openSections.checker ? (
                <ArrowDownSmallIcon />
              ) : (
                <ArrowRightSmallIcon />
              )}
            </button>
            {openSections.checker ? (
              <div className={studioStyles.accordionBody}>
                {validationIssues.length === 0 ? (
                  <div className={styles.badgeSuccess}>
                    All structural, citation & IEEE checks pass.
                  </div>
                ) : (
                  validationIssues.map(issue => (
                    <button
                      key={issue.id}
                      type="button"
                      onClick={() =>
                        onJumpToTarget(issue.targetArea, issue.targetSectionId)
                      }
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 7,
                        padding: '7px 8px',
                        borderRadius: 7,
                        border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
                        background: cssVar('backgroundSecondaryColor'),
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <WarningIcon
                        style={{
                          fontSize: 16,
                          color:
                            issue.severity === 'error' ? '#DC2626' : '#D97706',
                          flexShrink: 0,
                          marginTop: 1,
                        }}
                      />
                      <div style={{ fontSize: 12.5 }}>
                        <div
                          style={{
                            fontWeight: 700,
                            color: cssVar('textPrimaryColor'),
                          }}
                        >
                          {issue.category}
                        </div>
                        <div style={{ color: cssVar('textSecondaryColor') }}>
                          {issue.message}
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            ) : null}
          </div>

          {/* SECTION G: EXPORT */}
          <div className={studioStyles.accordionSection}>
            <button
              type="button"
              className={studioStyles.accordionTrigger}
              onClick={() => toggleSection('export')}
            >
              <span>G. Export</span>
              {openSections.export ? (
                <ArrowDownSmallIcon />
              ) : (
                <ArrowRightSmallIcon />
              )}
            </button>
            {openSections.export ? (
              <div className={studioStyles.accordionBody}>
                <button
                  type="button"
                  className={studioStyles.primaryActionBtn}
                  style={{ justifyContent: 'center' }}
                  onClick={() => onExport('pdf')}
                >
                  <DownloadIcon /> Export as PDF (Official Layout)
                </button>
                <div className={studioStyles.compactGrid2}>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={() => onExport('docx')}
                  >
                    DOCX
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={() => onExport('tex')}
                  >
                    LaTeX (.tex)
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={() => onExport('bib')}
                  >
                    BibTeX (.bib)
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    onClick={() => onExport('md')}
                  >
                    Markdown (.md)
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </aside>
  );
};
