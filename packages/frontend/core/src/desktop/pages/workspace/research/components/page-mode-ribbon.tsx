import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import {
  CitationStyleType,
  isIeeeLockedTemplate,
  ResearchService,
  ResearchTemplateType,
  type WritingAssistanceAction,
} from '@affine/core/modules/research';
import { getTypstRenderer } from '@affine/core/modules/typst/renderer';
import { WorkbenchService } from '@affine/core/modules/workbench';
import { BlockSelection, TextSelection } from '@blocksuite/affine/std';
import {
  AiOutlineIcon,
  ArrowDownSmallIcon,
  ArrowUpSmallIcon,
  BoldIcon,
  BookPanelIcon,
  BulletedListIcon,
  CheckBoxCheckLinearIcon,
  CodeBlockIcon,
  CodeIcon,
  CommentIcon,
  CopyIcon,
  DividerIcon,
  DownloadIcon,
  EdgelessIcon,
  EditIcon,
  ExperimentIcon,
  FrameIcon,
  ImageIcon,
  ItalicIcon,
  MindmapIcon,
  NewPageIcon,
  NumberedListIcon,
  PasteIcon,
  PropertyIcon,
  QuoteIcon,
  SearchIcon,
  ShareIcon,
  SplitViewIcon,
  StrikeThroughIcon,
  TableIcon,
  TeXIcon,
  TocIcon,
  UnderLineIcon,
  ViewIcon,
} from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import clsx from 'clsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  buildClientTypstSource,
  IEEE_TYPST_FONT_URLS,
} from '../studio/ieee-typst';
import { EdgelessInsertPicker } from './edgeless-insert-picker';
import {
  applyParagraphStyle,
  captureSelectionSnapshot,
  createAndInsertEdgelessElement,
  type CursorPosition,
  type EditorSelectionSnapshot,
  getCursorModel,
  insertAcademicBlock,
  insertTextAtCursor,
  runInlineFormatting,
} from './page-mode-editor-helpers';
import * as styles from './page-mode-research.css';

type RibbonTab =
  | 'file'
  | 'home'
  | 'insert'
  | 'design'
  | 'layout'
  | 'references'
  | 'review'
  | 'view'
  | 'help';

export type PageModeSidebarTab =
  | 'research'
  | 'comment'
  | 'outline'
  | 'properties'
  | 'chat';

export interface PageModeRibbonProps {
  docId: string;
  docTitle: string;
  editorContainer: AffineEditorContainer | null;
  isTwoCol: boolean;
  onToggleTwoCol: (twoCol: boolean) => void;
  isReadOnly: boolean;
  canEdit: boolean;
  onToggleReadOnly: (readOnly: boolean) => void;
  onOpenSidebarTab: (tabId: PageModeSidebarTab) => void;
  onOpenDeepInsights?: () => void;
  onOpenWritingCoach?: () => void;
  onFind?: () => void;
  onShare?: () => void;
  fontFamily: string;
  onFontFamilyChange: (font: string) => void;
  fontSizePx: string;
  onFontSizeChange: (size: string) => void;
}

const RIBBON_TABS: Array<{ id: RibbonTab; label: string }> = [
  { id: 'file', label: 'File' },
  { id: 'home', label: 'Home' },
  { id: 'insert', label: 'Insert' },
  { id: 'design', label: 'Design' },
  { id: 'layout', label: 'Layout' },
  { id: 'references', label: 'References' },
  { id: 'review', label: 'Review' },
  { id: 'view', label: 'View' },
  { id: 'help', label: 'Help' },
];

/**
 * Word-style horizontal Ribbon toolbar for AFFiNE Page Mode, styled with
 * AFFiNE's native dark/light theme tokens and wired to BlockSuite commands,
 * IEEE layout formatting, Research citations, AI writing tools, and exports.
 */
export const PageModeRibbon = ({
  docId,
  docTitle,
  editorContainer,
  isTwoCol,
  onToggleTwoCol,
  isReadOnly,
  canEdit,
  onToggleReadOnly,
  onOpenSidebarTab,
  onOpenDeepInsights,
  onOpenWritingCoach,
  onFind,
  onShare,
  fontFamily,
  onFontFamilyChange,
  fontSizePx,
  onFontSizeChange,
}: PageModeRibbonProps) => {
  const researchService = useService(ResearchService);
  const workbench = useService(WorkbenchService).workbench;
  const documents = useLiveData(researchService.documents$);
  const references = useLiveData(researchService.references$);
  const projects = useLiveData(researchService.projects$);

  const [activeTab, setActiveTab] = useState<RibbonTab>('home');
  const [collapsed, setCollapsed] = useState(false);
  const [activeStyle, setActiveStyle] = useState<string>('normal');
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [edgelessMenuOpen, setEdgelessMenuOpen] = useState(false);

  const lastCursorRef = useRef<CursorPosition | null>(null);
  const selectionSnapshotRef = useRef<EditorSelectionSnapshot | null>(null);
  const updateCursor = useCallback((pos: CursorPosition) => {
    lastCursorRef.current = pos;
    selectionSnapshotRef.current = {
      selections: selectionSnapshotRef.current?.selections ?? [],
      cursor: pos,
    };
  }, []);
  const getSnapshot = useCallback(
    () =>
      captureSelectionSnapshot(editorContainer) ??
      selectionSnapshotRef.current ??
      (lastCursorRef.current
        ? { selections: [], cursor: lastCursorRef.current }
        : null),
    [editorContainer]
  );

  useEffect(() => {
    if (!editorContainer?.std) return;
    const capture = () => {
      const snap = captureSelectionSnapshot(editorContainer);
      if (snap) {
        selectionSnapshotRef.current = snap;
        if (snap.cursor) lastCursorRef.current = snap.cursor;
        return;
      }
      const sel = editorContainer.std?.selection;
      const textSel = sel?.find(TextSelection);
      if (textSel) {
        lastCursorRef.current = {
          blockId: textSel.from.blockId,
          index: textSel.from.index,
        };
        return;
      }
      const blockSel = sel?.find(BlockSelection);
      if (blockSel) {
        lastCursorRef.current = { blockId: blockSel.blockId, index: 0 };
      }
    };
    capture();
    const sub = editorContainer.std.selection.slots.changed.subscribe(capture);
    return () => sub.unsubscribe();
  }, [editorContainer]);

  const activeResearchDoc = useMemo(
    () => documents.find(d => d.docId === docId || d.id === docId) ?? null,
    [docId, documents]
  );

  const showToast = useCallback((text: string) => {
    setStatus(text);
  }, []);

  const ensureResearchDoc = useCallback(async () => {
    if (activeResearchDoc) return activeResearchDoc;
    const created = await researchService.createDocument({
      docId,
      title: docTitle || 'Untitled Research Paper',
      templateType: ResearchTemplateType.ieee_conference,
      citationStyle: CitationStyleType.ieee,
      projectId: projects[0]?.id,
    });
    return created;
  }, [activeResearchDoc, docId, docTitle, projects, researchService]);

  const handleCopySelection = useCallback(async () => {
    const selected =
      window.getSelection()?.toString() ||
      getCursorModel(
        editorContainer,
        lastCursorRef.current
      ).targetModel?.text?.toString() ||
      '';
    if (!selected) {
      showToast('Select text to copy');
      return;
    }
    await navigator.clipboard?.writeText(selected).catch(() => undefined);
    showToast('Copied selection');
  }, [editorContainer, showToast]);

  const handlePasteAtCursor = useCallback(async () => {
    try {
      const clip = await navigator.clipboard?.readText();
      if (clip) {
        insertTextAtCursor(editorContainer, clip, getSnapshot(), updateCursor);
        showToast('Pasted from clipboard');
      }
    } catch {
      showToast('Use Cmd/Ctrl+V to paste directly into the page');
    }
  }, [editorContainer, getSnapshot, showToast, updateCursor]);

  const handleExport = useCallback(
    async (format: 'pdf' | 'docx' | 'tex' | 'bib' | 'md') => {
      setBusy(true);
      try {
        const researchDoc = await ensureResearchDoc();
        if (format !== 'pdf') {
          window.open(
            researchService.getDocumentExportUrl(researchDoc.id, format),
            '_blank',
            'noopener'
          );
          showToast(`Exported ${format.toUpperCase()}`);
          return;
        }
        const baseContent = researchService.normalizeStructuredContent(
          researchDoc.structuredContent as any,
          docTitle,
          researchDoc.templateType
        );
        const synced =
          await researchService.syncBlockSuiteDocToStructuredContent(
            docId,
            baseContent
          );
        const typstCode = buildClientTypstSource(
          synced,
          researchDoc.templateType
        );
        const { pdf } = await getTypstRenderer().renderPdf({
          code: typstCode,
          options: { fontUrls: IEEE_TYPST_FONT_URLS },
        });
        const blob = new Blob([pdf], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(docTitle || 'research-paper').replace(/[^a-zA-Z0-9._-]+/g, '_')}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Exported IEEE PDF');
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Export failed');
      } finally {
        setBusy(false);
      }
    },
    [docId, docTitle, ensureResearchDoc, researchService, showToast]
  );

  const handleAutoFormatIeee = useCallback(async () => {
    setBusy(true);
    try {
      const researchDoc = await ensureResearchDoc();
      const plain = await researchService.readBlockSuiteDocPlainText(docId);
      if (!plain.trim()) {
        onToggleTwoCol(true);
        showToast('Enabled IEEE 2-column mode');
        return;
      }
      const preview = await researchService.previewFormatAsIeee(
        plain,
        researchDoc.templateType
      );
      await researchService.applyFormatAsIeee({
        documentId: researchDoc.id,
        structuredContent: preview.structuredContent as any,
        templateType: researchDoc.templateType,
      });
      onToggleTwoCol(true);
      showToast('Formatted with IEEE 2-column structure');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Auto-format failed');
    } finally {
      setBusy(false);
    }
  }, [docId, ensureResearchDoc, onToggleTwoCol, researchService, showToast]);

  const handleQuickAi = useCallback(
    async (action: WritingAssistanceAction, label: string) => {
      const selected =
        window.getSelection()?.toString().trim() ||
        getCursorModel(editorContainer, lastCursorRef.current)
          .targetModel?.text?.toString()
          .trim() ||
        '';
      if (!selected) {
        onOpenSidebarTab('research');
        showToast('Select text first or use Research Tools sidebar');
        return;
      }
      setBusy(true);
      try {
        const res = await researchService.runWritingAssistance(
          action,
          selected,
          docTitle
        );
        if (res?.suggestedText) {
          insertTextAtCursor(
            editorContainer,
            `\n${res.suggestedText}`,
            getSnapshot(),
            updateCursor
          );
          showToast(`${label} inserted below cursor`);
        }
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'AI action failed');
      } finally {
        setBusy(false);
      }
    },
    [
      docTitle,
      editorContainer,
      getSnapshot,
      onOpenSidebarTab,
      researchService,
      showToast,
      updateCursor,
    ]
  );

  const handleNewIeeePaper = useCallback(async () => {
    setBusy(true);
    try {
      const created = await researchService.createDocument({
        title: 'Untitled IEEE Paper',
        templateType: ResearchTemplateType.ieee_conference,
        citationStyle: CitationStyleType.ieee,
        projectId: projects[0]?.id,
      });
      workbench.openDoc(created.docId);
    } finally {
      setBusy(false);
    }
  }, [projects, researchService, workbench]);

  return (
    <div className={styles.ribbonContainer}>
      {/* Row 1: Word-style Category Tab Bar + Quick Actions */}
      <div className={styles.ribbonTabRow}>
        <div className={styles.ribbonTabList} role="tablist">
          {RIBBON_TABS.map(tab => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={clsx(
                styles.ribbonTab,
                activeTab === tab.id && styles.ribbonTabActive
              )}
              onClick={() => {
                setActiveTab(tab.id);
                if (collapsed) setCollapsed(false);
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className={styles.ribbonRightControls}>
          {status ? (
            <span className={styles.ribbonStatusChip}>{status}</span>
          ) : null}
          <button
            type="button"
            className={styles.ribbonQuickBtn}
            onClick={() => onOpenSidebarTab('comment')}
            title="Open Comments"
          >
            <CommentIcon style={{ fontSize: 14 }} /> Comments
          </button>
          <button
            type="button"
            className={styles.ribbonQuickBtn}
            disabled={!canEdit}
            onClick={() => onToggleReadOnly(!isReadOnly)}
            title={canEdit ? 'Toggle Editing / Read-only mode' : 'Read-only'}
          >
            {isReadOnly ? (
              <ViewIcon style={{ fontSize: 14 }} />
            ) : (
              <EditIcon style={{ fontSize: 14 }} />
            )}
            {isReadOnly ? 'Viewing' : 'Editing'}
          </button>
          <button
            type="button"
            className={styles.ribbonPrimaryQuickBtn}
            onClick={() => (onShare ? onShare() : void handleExport('pdf'))}
            title="Share or export paper"
          >
            <ShareIcon style={{ fontSize: 14 }} /> Share
          </button>
          <button
            type="button"
            className={styles.ribbonCollapseBtn}
            onClick={() => setCollapsed(prev => !prev)}
            title={collapsed ? 'Expand Ribbon' : 'Collapse Ribbon'}
          >
            {collapsed ? (
              <ArrowDownSmallIcon style={{ fontSize: 16 }} />
            ) : (
              <ArrowUpSmallIcon style={{ fontSize: 16 }} />
            )}
          </button>
        </div>
      </div>

      {/* Row 2: Active Ribbon Strip */}
      {!collapsed ? (
        <div className={styles.ribbonCommandBar}>
          {activeTab === 'home' ? (
            <>
              {/* Clipboard */}
              <div className={styles.ribbonGroup} aria-label="Clipboard">
                <div className={styles.ribbonGroupBody}>
                  <button
                    type="button"
                    className={styles.ribbonToolBtn}
                    title="Paste"
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => void handlePasteAtCursor()}
                  >
                    <PasteIcon style={{ fontSize: 14 }} />
                    <span>Paste</span>
                  </button>
                  <button
                    type="button"
                    className={styles.ribbonToolBtn}
                    title="Copy"
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => void handleCopySelection()}
                  >
                    <CopyIcon style={{ fontSize: 13 }} />
                    <span>Copy</span>
                  </button>
                  <button
                    type="button"
                    className={styles.ribbonToolBtn}
                    title="Cut selection"
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => {
                      document.execCommand?.('cut');
                      showToast('Cut selection');
                    }}
                  >
                    Cut
                  </button>
                </div>
              </div>

              {/* Font */}
              <div className={styles.ribbonGroup}>
                <div className={styles.ribbonGroupBody}>
                  <div className={styles.ribbonGroupColumn}>
                    <div className={styles.ribbonRow}>
                      <select
                        className={styles.ribbonSelect}
                        style={{ maxWidth: 110 }}
                        aria-label="Font family"
                        value={fontFamily}
                        onChange={e => onFontFamilyChange(e.target.value)}
                      >
                        <option value="inherit">Default Sans</option>
                        <option value='"Times New Roman", Georgia, serif'>
                          Times New Roman (IEEE)
                        </option>
                        <option value='Georgia, Cambria, "Times New Roman", serif'>
                          Georgia Serif
                        </option>
                        <option value="Inter, system-ui, sans-serif">
                          Inter
                        </option>
                        <option value="ui-monospace, SFMono-Regular, monospace">
                          Monospace
                        </option>
                      </select>
                      <select
                        className={styles.ribbonSelect}
                        style={{ maxWidth: 66 }}
                        aria-label="Font size"
                        value={fontSizePx}
                        onChange={e => onFontSizeChange(e.target.value)}
                      >
                        <option value="inherit">Auto</option>
                        <option value="12px">10 pt</option>
                        <option value="14px">11 pt</option>
                        <option value="16px">12 pt</option>
                        <option value="18px">14 pt</option>
                        <option value="20px">16 pt</option>
                      </select>
                    </div>
                    <div className={styles.ribbonRow}>
                      <button
                        type="button"
                        className={styles.ribbonToolBtn}
                        title="Bold"
                        onMouseDown={e => e.preventDefault()}
                        onClick={() =>
                          runInlineFormatting(
                            editorContainer,
                            'bold',
                            getSnapshot()
                          )
                        }
                      >
                        <BoldIcon style={{ fontSize: 14 }} />
                      </button>
                      <button
                        type="button"
                        className={styles.ribbonToolBtn}
                        title="Italic"
                        onMouseDown={e => e.preventDefault()}
                        onClick={() =>
                          runInlineFormatting(
                            editorContainer,
                            'italic',
                            getSnapshot()
                          )
                        }
                      >
                        <ItalicIcon style={{ fontSize: 14 }} />
                      </button>
                      <button
                        type="button"
                        className={styles.ribbonToolBtn}
                        title="Underline"
                        onMouseDown={e => e.preventDefault()}
                        onClick={() =>
                          runInlineFormatting(
                            editorContainer,
                            'underline',
                            getSnapshot()
                          )
                        }
                      >
                        <UnderLineIcon style={{ fontSize: 14 }} />
                      </button>
                      <button
                        type="button"
                        className={styles.ribbonToolBtn}
                        title="Strikethrough"
                        onMouseDown={e => e.preventDefault()}
                        onClick={() =>
                          runInlineFormatting(
                            editorContainer,
                            'strike',
                            getSnapshot()
                          )
                        }
                      >
                        <StrikeThroughIcon style={{ fontSize: 14 }} />
                      </button>
                      <button
                        type="button"
                        className={styles.ribbonToolBtn}
                        title="Inline Code"
                        onMouseDown={e => e.preventDefault()}
                        onClick={() =>
                          runInlineFormatting(
                            editorContainer,
                            'code',
                            getSnapshot()
                          )
                        }
                      >
                        <CodeIcon style={{ fontSize: 14 }} />
                      </button>
                    </div>
                  </div>
                </div>
                <span className={styles.ribbonGroupLabel}>Font</span>
              </div>

              {/* Paragraph */}
              <div className={styles.ribbonGroup}>
                <div className={styles.ribbonGroupBody}>
                  <div className={styles.ribbonGroupColumn}>
                    <div className={styles.ribbonRow}>
                      <button
                        type="button"
                        className={styles.ribbonToolBtn}
                        title="Bulleted List"
                        onMouseDown={e => e.preventDefault()}
                        onClick={() =>
                          applyParagraphStyle(
                            editorContainer,
                            'bulleted',
                            getSnapshot()
                          )
                        }
                      >
                        <BulletedListIcon style={{ fontSize: 14 }} />
                      </button>
                      <button
                        type="button"
                        className={styles.ribbonToolBtn}
                        title="Numbered List"
                        onMouseDown={e => e.preventDefault()}
                        onClick={() =>
                          applyParagraphStyle(
                            editorContainer,
                            'numbered',
                            getSnapshot()
                          )
                        }
                      >
                        <NumberedListIcon style={{ fontSize: 14 }} />
                      </button>
                      <button
                        type="button"
                        className={styles.ribbonToolBtn}
                        title="Checklist"
                        onMouseDown={e => e.preventDefault()}
                        onClick={() =>
                          applyParagraphStyle(
                            editorContainer,
                            'todo',
                            getSnapshot()
                          )
                        }
                      >
                        <CheckBoxCheckLinearIcon style={{ fontSize: 14 }} />
                      </button>
                    </div>
                    <div className={styles.ribbonRow}>
                      <button
                        type="button"
                        className={styles.ribbonToolBtn}
                        title="Blockquote"
                        onMouseDown={e => e.preventDefault()}
                        onClick={() =>
                          applyParagraphStyle(
                            editorContainer,
                            'quote',
                            getSnapshot()
                          )
                        }
                      >
                        <QuoteIcon style={{ fontSize: 14 }} />
                      </button>
                      <button
                        type="button"
                        className={styles.ribbonToolBtn}
                        title="Divider"
                        onMouseDown={e => e.preventDefault()}
                        onClick={() =>
                          insertAcademicBlock(
                            editorContainer,
                            'divider',
                            getSnapshot(),
                            updateCursor
                          )
                        }
                      >
                        <DividerIcon style={{ fontSize: 14 }} />
                      </button>
                    </div>
                  </div>
                </div>
                <span className={styles.ribbonGroupLabel}>Paragraph</span>
              </div>

              {/* Styles Segmented Chips */}
              <div className={styles.ribbonGroup} aria-label="Styles">
                <div className={styles.ribbonGroupBody}>
                  <div className={styles.styleGallery}>
                    {(
                      [
                        [
                          'normal',
                          'Text',
                          'Normal body text',
                          styles.styleTilePreviewNormal,
                        ],
                        [
                          'h1',
                          'H1',
                          'Section Heading 1',
                          styles.styleTilePreviewH1,
                        ],
                        [
                          'h2',
                          'H2',
                          'Subsection Heading 2',
                          styles.styleTilePreviewH2,
                        ],
                        [
                          'h3',
                          'H3',
                          'Sub-heading 3',
                          styles.styleTilePreviewH2,
                        ],
                        [
                          'quote',
                          'Quote',
                          'Abstract / Blockquote',
                          styles.styleTilePreviewSub,
                        ],
                      ] as const
                    ).map(([kind, label, tooltip, previewCls]) => (
                      <button
                        key={kind}
                        type="button"
                        title={tooltip}
                        className={clsx(
                          styles.styleTile,
                          activeStyle === kind && styles.styleTileActive
                        )}
                        onMouseDown={e => e.preventDefault()}
                        onClick={() => {
                          setActiveStyle(kind);
                          applyParagraphStyle(
                            editorContainer,
                            kind,
                            getSnapshot()
                          );
                        }}
                      >
                        <span className={previewCls}>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Editing & Research Intelligence */}
              <div
                className={styles.ribbonIntelligenceGroup}
                aria-label="Editing & Research"
              >
                <div className={styles.ribbonGroupBody}>
                  <button
                    type="button"
                    className={styles.ribbonToolBtn}
                    onClick={() =>
                      onFind ? onFind() : onOpenSidebarTab('outline')
                    }
                    title="Find or open outline"
                  >
                    <SearchIcon style={{ fontSize: 14 }} /> Find
                  </button>
                  <button
                    type="button"
                    className={styles.ribbonAiPill}
                    disabled={busy}
                    onClick={() =>
                      void handleQuickAi('improve_tone', 'Improved tone')
                    }
                    title="Refine academic tone with AI"
                  >
                    <AiOutlineIcon style={{ fontSize: 14, color: '#818cf8' }} />
                    <span>AI Improve</span>
                  </button>
                  <button
                    type="button"
                    className={styles.ribbonToolBtn}
                    onClick={() => onOpenSidebarTab('research')}
                    title="Open Academic Tools & Inspector"
                  >
                    <ExperimentIcon style={{ fontSize: 14 }} />
                    <span>Tools</span>
                  </button>
                  <button
                    type="button"
                    className={styles.ribbonAiPill}
                    onClick={() =>
                      onOpenDeepInsights
                        ? onOpenDeepInsights()
                        : onOpenSidebarTab('research')
                    }
                    title="Open Deep Insight Engine in sidebar"
                  >
                    <AiOutlineIcon style={{ fontSize: 14, color: '#818cf8' }} />
                    <span>Deep Insights</span>
                  </button>
                  <button
                    type="button"
                    className={styles.ribbonCoachPill}
                    onClick={() =>
                      onOpenWritingCoach
                        ? onOpenWritingCoach()
                        : onOpenSidebarTab('research')
                    }
                    title="Open live Canvas Coach (shows what is missing from canvas)"
                  >
                    <ExperimentIcon
                      style={{ fontSize: 14, color: '#34d399' }}
                    />
                    <span>Canvas Coach</span>
                  </button>
                </div>
              </div>
            </>
          ) : null}

          {activeTab === 'insert' ? (
            <>
              <div className={styles.ribbonGroup}>
                <div className={styles.ribbonGroupBody}>
                  <button
                    type="button"
                    className={styles.ribbonTallBtn}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() =>
                      insertAcademicBlock(
                        editorContainer,
                        'section',
                        getSnapshot(),
                        updateCursor
                      )
                    }
                  >
                    <NewPageIcon style={{ fontSize: 17 }} />
                    <span>Section H1</span>
                  </button>
                  <button
                    type="button"
                    className={styles.ribbonTallBtn}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() =>
                      insertAcademicBlock(
                        editorContainer,
                        'subsection',
                        getSnapshot(),
                        updateCursor
                      )
                    }
                  >
                    <NewPageIcon style={{ fontSize: 17 }} />
                    <span>Subsec H2</span>
                  </button>
                  <button
                    type="button"
                    className={styles.ribbonTallBtn}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() =>
                      insertAcademicBlock(
                        editorContainer,
                        'figure',
                        getSnapshot(),
                        updateCursor
                      )
                    }
                  >
                    <ImageIcon style={{ fontSize: 17 }} />
                    <span>Figure / Img</span>
                  </button>
                  <button
                    type="button"
                    className={styles.ribbonTallBtn}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() =>
                      insertAcademicBlock(
                        editorContainer,
                        'table',
                        getSnapshot(),
                        updateCursor
                      )
                    }
                  >
                    <TableIcon style={{ fontSize: 17 }} />
                    <span>Table</span>
                  </button>
                  <button
                    type="button"
                    className={styles.ribbonTallBtn}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() =>
                      insertAcademicBlock(
                        editorContainer,
                        'equation',
                        getSnapshot(),
                        updateCursor
                      )
                    }
                  >
                    <TeXIcon style={{ fontSize: 17 }} />
                    <span>Equation</span>
                  </button>
                  <button
                    type="button"
                    className={styles.ribbonTallBtn}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() =>
                      insertAcademicBlock(
                        editorContainer,
                        'algorithm',
                        getSnapshot(),
                        updateCursor
                      )
                    }
                  >
                    <CodeBlockIcon style={{ fontSize: 17 }} />
                    <span>Algorithm</span>
                  </button>
                  <button
                    type="button"
                    className={styles.ribbonTallBtn}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() =>
                      insertAcademicBlock(
                        editorContainer,
                        'footnote',
                        getSnapshot(),
                        updateCursor
                      )
                    }
                  >
                    <QuoteIcon style={{ fontSize: 17 }} />
                    <span>Footnote</span>
                  </button>
                  <button
                    type="button"
                    className={styles.ribbonTallBtn}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() =>
                      insertAcademicBlock(
                        editorContainer,
                        'divider',
                        getSnapshot(),
                        updateCursor
                      )
                    }
                  >
                    <DividerIcon style={{ fontSize: 17 }} />
                    <span>Divider</span>
                  </button>
                  <button
                    type="button"
                    className={styles.ribbonTallBtn}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() =>
                      insertAcademicBlock(
                        editorContainer,
                        'appendix',
                        getSnapshot(),
                        updateCursor
                      )
                    }
                  >
                    <BookPanelIcon style={{ fontSize: 17 }} />
                    <span>Appendix</span>
                  </button>
                </div>
                <span className={styles.ribbonGroupLabel}>
                  Insert Academic Elements at Cursor
                </span>
              </div>

              <div className={styles.ribbonGroup}>
                <div className={styles.ribbonGroupBody}>
                  <button
                    type="button"
                    className={styles.ribbonTallBtn}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => {
                      const ok = createAndInsertEdgelessElement(
                        editorContainer,
                        'frame',
                        getSnapshot(),
                        updateCursor
                      );
                      if (ok) showToast('Inserted Edgeless Frame');
                    }}
                  >
                    <FrameIcon style={{ fontSize: 17 }} />
                    <span>New Frame</span>
                  </button>
                  <button
                    type="button"
                    className={styles.ribbonTallBtn}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => {
                      const ok = createAndInsertEdgelessElement(
                        editorContainer,
                        'mindmap',
                        getSnapshot(),
                        updateCursor
                      );
                      if (ok) showToast('Inserted Mind Map');
                    }}
                  >
                    <MindmapIcon style={{ fontSize: 17 }} />
                    <span>Mind Map</span>
                  </button>
                  <div className={styles.ribbonPopoverWrap}>
                    <button
                      type="button"
                      className={clsx(
                        styles.ribbonTallBtn,
                        edgelessMenuOpen && styles.ribbonToolBtnActive
                      )}
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => setEdgelessMenuOpen(prev => !prev)}
                    >
                      <EdgelessIcon style={{ fontSize: 17 }} />
                      <span>From Edgeless</span>
                    </button>
                    {edgelessMenuOpen ? (
                      <div className={styles.ribbonPopoverPanel}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: 8,
                          }}
                        >
                          <strong style={{ fontSize: 12.5 }}>
                            Insert from Edgeless Canvas
                          </strong>
                          <button
                            type="button"
                            className={styles.ribbonToolBtn}
                            onClick={() => setEdgelessMenuOpen(false)}
                          >
                            Close
                          </button>
                        </div>
                        <EdgelessInsertPicker
                          docId={docId}
                          editorContainer={editorContainer}
                          getSnapshot={getSnapshot}
                          onCursorMoved={updateCursor}
                          onInserted={msg => {
                            showToast(msg);
                            setEdgelessMenuOpen(false);
                          }}
                        />
                      </div>
                    ) : null}
                  </div>
                </div>
                <span className={styles.ribbonGroupLabel}>Edgeless Canvas</span>
              </div>
            </>
          ) : null}

          {activeTab === 'design' ? (
            <div className={styles.ribbonGroup}>
              <div className={styles.ribbonGroupBody}>
                <select
                  className={styles.ribbonSelect}
                  aria-label="Academic Template"
                  value={
                    activeResearchDoc?.templateType ??
                    ResearchTemplateType.ieee_conference
                  }
                  onChange={e => {
                    const tpl = e.target.value as ResearchTemplateType;
                    void (async () => {
                      const docRec = await ensureResearchDoc();
                      await researchService.updateDocument({
                        id: docRec.id,
                        templateType: tpl,
                      });
                      onToggleTwoCol(isIeeeLockedTemplate(tpl));
                      showToast(`Template: ${tpl.replace(/_/g, ' ')}`);
                    })().catch(() => undefined);
                  }}
                >
                  <option value={ResearchTemplateType.ieee_conference}>
                    IEEE Conference (2-Col)
                  </option>
                  <option value={ResearchTemplateType.ieee_journal}>
                    IEEE Journal (2-Col)
                  </option>
                  <option value={ResearchTemplateType.generic_academic}>
                    Generic Academic
                  </option>
                  <option value={ResearchTemplateType.literature_review}>
                    Literature Review
                  </option>
                  <option value={ResearchTemplateType.thesis_chapter}>
                    Thesis Chapter
                  </option>
                </select>
                <button
                  type="button"
                  className={styles.ribbonToolBtn}
                  disabled={busy}
                  onClick={() => void handleAutoFormatIeee()}
                >
                  <ExperimentIcon style={{ fontSize: 14 }} /> Auto-Format IEEE
                </button>
              </div>
              <span className={styles.ribbonGroupLabel}>
                Academic Design & Templates
              </span>
            </div>
          ) : null}

          {activeTab === 'layout' ? (
            <div className={styles.ribbonGroup}>
              <div className={styles.ribbonGroupBody}>
                <button
                  type="button"
                  className={clsx(
                    styles.ribbonTallBtn,
                    !isTwoCol && styles.ribbonToolBtnActive
                  )}
                  onClick={() => onToggleTwoCol(false)}
                >
                  <SplitViewIcon style={{ fontSize: 17 }} />
                  <span>1 Column</span>
                </button>
                <button
                  type="button"
                  className={clsx(
                    styles.ribbonTallBtn,
                    isTwoCol && styles.ribbonToolBtnActive
                  )}
                  onClick={() => onToggleTwoCol(true)}
                >
                  <SplitViewIcon style={{ fontSize: 17 }} />
                  <span>2 Col (IEEE)</span>
                </button>
              </div>
              <span className={styles.ribbonGroupLabel}>Page Columns</span>
            </div>
          ) : null}

          {activeTab === 'references' ? (
            <div className={styles.ribbonGroup}>
              <div className={styles.ribbonGroupBody}>
                <button
                  type="button"
                  className={styles.ribbonTallBtn}
                  onClick={() => onOpenSidebarTab('research')}
                >
                  <QuoteIcon style={{ fontSize: 17 }} />
                  <span>Citations ({references.length})</span>
                </button>
                {references.slice(0, 3).map(ref => (
                  <button
                    key={ref.id}
                    type="button"
                    className={styles.ribbonToolBtn}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => {
                      insertTextAtCursor(
                        editorContainer,
                        ` [@${ref.citeKey}]`,
                        getSnapshot(),
                        updateCursor
                      );
                      showToast(`Cited [@${ref.citeKey}]`);
                    }}
                  >
                    + [@{ref.citeKey}]
                  </button>
                ))}
              </div>
              <span className={styles.ribbonGroupLabel}>
                Citations & Bibliography
              </span>
            </div>
          ) : null}

          {activeTab === 'review' ? (
            <div className={styles.ribbonGroup}>
              <div className={styles.ribbonGroupBody}>
                <button
                  type="button"
                  className={styles.ribbonTallBtn}
                  disabled={busy}
                  onClick={() =>
                    void handleQuickAi('improve_tone', 'Academic tone')
                  }
                >
                  <AiOutlineIcon style={{ fontSize: 17 }} />
                  <span>Improve Tone</span>
                </button>
                <button
                  type="button"
                  className={styles.ribbonTallBtn}
                  disabled={busy}
                  onClick={() =>
                    void handleQuickAi('simplify_writing', 'Simplified')
                  }
                >
                  <AiOutlineIcon style={{ fontSize: 17 }} />
                  <span>Simplify</span>
                </button>
                <button
                  type="button"
                  className={styles.ribbonTallBtn}
                  disabled={busy}
                  onClick={() =>
                    void handleQuickAi('check_grammar', 'Grammar fix')
                  }
                >
                  <AiOutlineIcon style={{ fontSize: 17 }} />
                  <span>Grammar</span>
                </button>
                <button
                  type="button"
                  className={styles.ribbonTallBtn}
                  onClick={() => onOpenSidebarTab('comment')}
                >
                  <CommentIcon style={{ fontSize: 17 }} />
                  <span>Comments</span>
                </button>
              </div>
              <span className={styles.ribbonGroupLabel}>
                Review & AI Proofing
              </span>
            </div>
          ) : null}

          {activeTab === 'view' ? (
            <div className={styles.ribbonGroup}>
              <div className={styles.ribbonGroupBody}>
                <button
                  type="button"
                  className={styles.ribbonTallBtn}
                  onClick={() => onOpenSidebarTab('outline')}
                >
                  <TocIcon style={{ fontSize: 17 }} />
                  <span>Outline</span>
                </button>
                <button
                  type="button"
                  className={styles.ribbonTallBtn}
                  onClick={() => onOpenSidebarTab('research')}
                >
                  <ExperimentIcon style={{ fontSize: 17 }} />
                  <span>Research</span>
                </button>
                <button
                  type="button"
                  className={styles.ribbonTallBtn}
                  onClick={() =>
                    onOpenDeepInsights
                      ? onOpenDeepInsights()
                      : onOpenSidebarTab('research')
                  }
                >
                  <AiOutlineIcon style={{ fontSize: 17 }} />
                  <span>Deep Insights</span>
                </button>
                <button
                  type="button"
                  className={styles.ribbonTallBtn}
                  onClick={() =>
                    onOpenWritingCoach
                      ? onOpenWritingCoach()
                      : onOpenSidebarTab('research')
                  }
                >
                  <ExperimentIcon style={{ fontSize: 17 }} />
                  <span>Canvas Coach</span>
                </button>
                <button
                  type="button"
                  className={styles.ribbonTallBtn}
                  onClick={() => onOpenSidebarTab('properties')}
                >
                  <PropertyIcon style={{ fontSize: 17 }} />
                  <span>Properties</span>
                </button>
                <button
                  type="button"
                  className={styles.ribbonTallBtn}
                  onClick={() =>
                    workbench.open(
                      activeResearchDoc
                        ? `/research/studio/${activeResearchDoc.id}`
                        : '/research/studio'
                    )
                  }
                >
                  <SplitViewIcon style={{ fontSize: 17 }} />
                  <span>Full Studio</span>
                </button>
              </div>
              <span className={styles.ribbonGroupLabel}>Workspace Views</span>
            </div>
          ) : null}

          {activeTab === 'file' ? (
            <div className={styles.ribbonGroup}>
              <div className={styles.ribbonGroupBody}>
                <button
                  type="button"
                  className={styles.ribbonTallBtn}
                  disabled={busy}
                  onClick={() => void handleNewIeeePaper()}
                >
                  <NewPageIcon style={{ fontSize: 17 }} />
                  <span>New IEEE Paper</span>
                </button>
                <button
                  type="button"
                  className={styles.ribbonTallBtn}
                  disabled={busy}
                  onClick={() => void handleExport('pdf')}
                >
                  <DownloadIcon style={{ fontSize: 17 }} />
                  <span>Export PDF</span>
                </button>
                <button
                  type="button"
                  className={styles.ribbonTallBtn}
                  onClick={() => void handleExport('docx')}
                >
                  <DownloadIcon style={{ fontSize: 17 }} />
                  <span>DOCX</span>
                </button>
                <button
                  type="button"
                  className={styles.ribbonTallBtn}
                  onClick={() => void handleExport('tex')}
                >
                  <DownloadIcon style={{ fontSize: 17 }} />
                  <span>LaTeX</span>
                </button>
                <button
                  type="button"
                  className={styles.ribbonTallBtn}
                  onClick={() => void handleExport('bib')}
                >
                  <DownloadIcon style={{ fontSize: 17 }} />
                  <span>BibTeX</span>
                </button>
              </div>
              <span className={styles.ribbonGroupLabel}>
                Manuscript File & Export
              </span>
            </div>
          ) : null}

          {activeTab === 'help' ? (
            <div className={styles.ribbonGroup}>
              <div className={styles.ribbonGroupBody}>
                <button
                  type="button"
                  className={styles.ribbonToolBtn}
                  onClick={() => workbench.open('/research')}
                >
                  Research Dashboard
                </button>
                <button
                  type="button"
                  className={styles.ribbonToolBtn}
                  onClick={() => onOpenSidebarTab('chat')}
                >
                  <AiOutlineIcon style={{ fontSize: 14 }} /> InkWise AI
                  Assistant
                </button>
              </div>
              <span className={styles.ribbonGroupLabel}>Help & Shortcuts</span>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
