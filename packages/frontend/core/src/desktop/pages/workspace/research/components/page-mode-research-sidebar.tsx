import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import { GardenCanvas } from '@affine/core/desktop/pages/workspace/idea-garden/garden-canvas';
import { WorkspaceDialogService } from '@affine/core/modules/dialogs';
import { type Doc, DocsService } from '@affine/core/modules/doc';
import {
  type AcademicDocumentContent,
  type AcademicEngineValidationIssue,
  type AcademicFormatId,
  type AcademicStyleCustomization,
  buildDefaultStyleCustomization,
  buildProfileLatexSource,
  buildProfileTypstSource,
  CitationStyleType,
  convertDocumentFormat,
  parseRisText,
  type ResearchDocumentObjectType,
  ResearchReadingStatus,
  ResearchService,
  ResearchTemplateType,
  resolveAcademicProfile,
  runAcademicQualityValidation,
  synchronizeCitationsAndBibliography,
  validateBeforeExport,
  type WritingAssistanceAction,
  type WritingAssistanceResponse,
} from '@affine/core/modules/research';
import { getTypstRenderer } from '@affine/core/modules/typst/renderer';
import { WorkbenchService } from '@affine/core/modules/workbench';
import { BlockSelection, TextSelection } from '@blocksuite/affine/std';
import {
  AiOutlineIcon,
  BookPanelIcon,
  DownloadIcon,
  ExperimentIcon,
  PlusIcon,
  QuoteIcon,
} from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import clsx from 'clsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { DeepInsightsPanel } from '../insights';
import { IEEE_TYPST_FONT_URLS } from '../studio/ieee-typst';
import {
  CaptionsAndNotesPanel,
  CollapsibleInspectorGroup,
  type ContextGroupId,
  DocumentProfilePanel,
  EquationsAndAlgorithmsPanel,
  FiguresManagerPanel,
  HeadingsAndTocPanel,
  PageLayoutAndColumnsPanel,
  TablesManagerPanel,
  TypographyAndParagraphPanel,
  ValidationInspectorPanel,
} from './academic-inspector-panels';
import { EdgelessInsertPicker } from './edgeless-insert-picker';
import {
  captureSelectionSnapshot,
  type CursorPosition,
  type EditorSelectionSnapshot,
  getCursorModel,
  insertAcademicBlock,
  insertTextAtCursor,
} from './page-mode-editor-helpers';
import * as styles from './page-mode-research.css';
import { PageWritingGapPanel } from './page-writing-gap-panel';

export type PageModeResearchToolTab =
  | 'format'
  | 'cite'
  | 'insert'
  | 'ai'
  | 'writing-coach'
  | 'insights'
  | 'check'
  | 'library';
type RightToolTab = PageModeResearchToolTab;
type DetectedContextKind =
  | 'document'
  | 'paragraph'
  | 'heading'
  | 'figure'
  | 'table'
  | 'equation'
  | 'citation';

export interface PageModeResearchSidebarProps {
  doc?: Doc;
  docId: string;
  docTitle: string;
  editorContainer: AffineEditorContainer | null;
  isTwoCol: boolean;
  onToggleTwoCol: (twoCol: boolean) => void;
  requestedTab?: { tab: PageModeResearchToolTab; seq: number } | null;
}

/**
 * Contextual Research Workspace Tools & Academic Formatting Engine panel rendered inside
 * AFFiNE Page Mode's right sidebar (<ViewSidebarTab tabId="research">).
 */
export const PageModeResearchSidebar = ({
  doc,
  docId,
  docTitle,
  editorContainer,
  isTwoCol,
  onToggleTwoCol,
  requestedTab,
}: PageModeResearchSidebarProps) => {
  const researchService = useService(ResearchService);
  const docsService = useService(DocsService);
  const workbench = useService(WorkbenchService).workbench;
  const workspaceDialogService = useService(WorkspaceDialogService);
  const resolvedDoc = useMemo(
    () => doc ?? docsService.loaded(docId)?.doc ?? null,
    [doc, docId, docsService]
  );

  const documents = useLiveData(researchService.documents$);
  const papers = useLiveData(researchService.papers$);
  const references = useLiveData(researchService.references$);
  const projects = useLiveData(researchService.projects$);

  const [tab, setTab] = useState<RightToolTab>(requestedTab?.tab ?? 'format');

  useEffect(() => {
    if (requestedTab?.tab) {
      setTab(requestedTab.tab);
    }
  }, [requestedTab]);
  const [openGroups, setOpenGroups] = useState<Set<ContextGroupId>>(
    () => new Set(['document', 'typography'])
  );
  const [contextKind, setContextKind] =
    useState<DetectedContextKind>('document');

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refSearch, setRefSearch] = useState('');
  const [doiInput, setDoiInput] = useState('');
  const [bibtexInput, setBibtexInput] = useState('');
  const [risInput, setRisInput] = useState('');
  const [manualCiteTitle, setManualCiteTitle] = useState('');
  const [manualCiteAuthors, setManualCiteAuthors] = useState('');
  const [manualCiteYear, setManualCiteYear] = useState('');
  const [paperSearch, setPaperSearch] = useState('');
  const [showLibraryCanvas, setShowLibraryCanvas] = useState(false);
  const [aiSuggestion, setAiSuggestion] =
    useState<WritingAssistanceResponse | null>(null);
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);

  const lastCursorRef = useRef<CursorPosition | null>(null);
  const selectionSnapshotRef = useRef<EditorSelectionSnapshot | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    void Promise.all([
      researchService.listDocuments(),
      researchService.listPapers(),
      researchService.listReferences(),
      researchService.listProjects(),
    ]).catch(() => undefined);
  }, [researchService]);

  // Contextual selection detection inside BlockSuite Page Mode
  useEffect(() => {
    if (!editorContainer?.std) return;
    const capture = () => {
      const snap = captureSelectionSnapshot(editorContainer);
      if (snap) {
        selectionSnapshotRef.current = snap;
        if (snap.cursor) lastCursorRef.current = snap.cursor;
      }
      const bsPage = editorContainer.page;
      const sel = editorContainer.std?.selection;
      const textSel = sel?.find(TextSelection);
      const blockSel = sel?.find(BlockSelection);
      const activeId = textSel?.from.blockId ?? blockSel?.blockId;
      if (!activeId || !bsPage) {
        setContextKind('document');
        return;
      }
      const model = bsPage.getBlock(activeId)?.model as any;
      const flavour = model?.flavour as string | undefined;
      const blockType = model?.type as string | undefined;
      const txt = model?.text?.toString?.() ?? '';

      let detected: DetectedContextKind = 'document';
      if (flavour === 'affine:image') detected = 'figure';
      else if (flavour === 'affine:table') detected = 'table';
      else if (flavour === 'affine:latex') detected = 'equation';
      else if (/\[@[a-zA-Z0-9_.:-]+\]/.test(txt)) detected = 'citation';
      else if (
        flavour === 'affine:paragraph' &&
        (blockType === 'h1' || blockType === 'h2' || blockType === 'h3')
      ) {
        detected = 'heading';
      } else if (flavour === 'affine:paragraph' || flavour === 'affine:list') {
        detected = 'paragraph';
      }
      setContextKind(detected);

      const autoGroupMap: Record<DetectedContextKind, ContextGroupId> = {
        document: 'document',
        paragraph: 'typography',
        heading: 'headings',
        figure: 'figures',
        table: 'tables',
        equation: 'equations',
        citation: 'citations',
      };
      const targetGroup = autoGroupMap[detected];
      setOpenGroups(prev => {
        if (prev.has(targetGroup)) return prev;
        return new Set([targetGroup]);
      });
    };
    capture();
    const sub = editorContainer.std.selection.slots.changed.subscribe(capture);
    return () => sub.unsubscribe();
  }, [editorContainer]);

  const activeResearchDoc: ResearchDocumentObjectType | null = useMemo(
    () => documents.find(d => d.docId === docId || d.id === docId) ?? null,
    [docId, documents]
  );

  const normalizedContent = useMemo(() => {
    const raw = (activeResearchDoc?.structuredContent ??
      {}) as Partial<AcademicDocumentContent>;
    return researchService.normalizeStructuredContent(
      raw,
      docTitle || 'Untitled Research Paper',
      activeResearchDoc?.templateType ?? ResearchTemplateType.ieee_conference
    );
  }, [activeResearchDoc, docTitle, researchService]);

  const activeProfile = useMemo(
    () =>
      resolveAcademicProfile(
        normalizedContent.academicStyle?.formatId,
        activeResearchDoc?.templateType,
        activeResearchDoc?.citationStyle
      ),
    [
      activeResearchDoc?.citationStyle,
      activeResearchDoc?.templateType,
      normalizedContent.academicStyle?.formatId,
    ]
  );

  const activeStyle: AcademicStyleCustomization = useMemo(
    () => ({
      ...buildDefaultStyleCustomization(activeProfile),
      ...normalizedContent.academicStyle,
      columnCount: isTwoCol
        ? (Math.max(2, normalizedContent.academicStyle?.columnCount ?? 2) as
            | 1
            | 2
            | 3)
        : 1,
    }),
    [activeProfile, isTwoCol, normalizedContent.academicStyle]
  );

  const persistStructuredContent = useCallback(
    (nextContent: AcademicDocumentContent, toastMessage?: string) => {
      if (!activeResearchDoc) return;
      if (toastMessage) setMsg(toastMessage);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        void researchService
          .updateDocument({
            id: activeResearchDoc.id,
            title: nextContent.title,
            structuredContent: nextContent as any,
          })
          .catch(e =>
            setErr(e instanceof Error ? e.message : 'Autosave failed')
          );
      }, 220);
    },
    [activeResearchDoc, researchService]
  );

  const handleUpdateStyle = useCallback(
    (patch: Partial<AcademicStyleCustomization>) => {
      const nextStyle: AcademicStyleCustomization = {
        ...activeStyle,
        ...patch,
      };
      if (patch.columnCount !== undefined) {
        onToggleTwoCol(patch.columnCount >= 2);
      }
      const nextContent: AcademicDocumentContent = {
        ...normalizedContent,
        academicStyle: nextStyle,
        formatting: {
          ...(normalizedContent.formatting ?? {
            columnMode: 'two',
            fontFamily: nextStyle.fontFamily,
            fontSizePt: nextStyle.fontSizePt,
            lineSpacing: nextStyle.lineSpacing,
            paragraphSpacingPt: nextStyle.paragraphSpacingAfterPt,
            headingStyle: 'ieee_roman',
            pageSize: 'us-letter',
            marginTopInches: nextStyle.marginTopInches,
            marginBottomInches: nextStyle.marginBottomInches,
            marginLeftInches: nextStyle.marginLeftInches,
            marginRightInches: nextStyle.marginRightInches,
            figurePlacement: 'top',
            tablePlacement: 'top',
          }),
          columnMode: nextStyle.columnCount >= 2 ? 'two' : 'single',
          fontFamily: nextStyle.fontFamily,
          fontSizePt: nextStyle.fontSizePt,
          lineSpacing: nextStyle.lineSpacing,
          paragraphSpacingPt: nextStyle.paragraphSpacingAfterPt,
          pageSize: nextStyle.paperSize === 'a4' ? 'a4' : 'us-letter',
          marginTopInches: nextStyle.marginTopInches,
          marginBottomInches: nextStyle.marginBottomInches,
          marginLeftInches: nextStyle.marginLeftInches,
          marginRightInches: nextStyle.marginRightInches,
        },
      };
      persistStructuredContent(nextContent);
    },
    [activeStyle, normalizedContent, onToggleTwoCol, persistStructuredContent]
  );

  const handleConvertFormat = useCallback(
    async (targetFormatId: AcademicFormatId) => {
      const targetProfile = resolveAcademicProfile(targetFormatId);
      const converted = convertDocumentFormat(
        normalizedContent,
        activeProfile.id,
        targetProfile,
        references
      );
      onToggleTwoCol(converted.nextStyle.columnCount >= 2);
      if (activeResearchDoc) {
        await researchService.updateDocument({
          id: activeResearchDoc.id,
          templateType: targetProfile.templateType,
          citationStyle: targetProfile.citations.style,
          structuredContent: converted.nextContent as any,
        });
      }
      setMsg(
        `Applied ${targetProfile.displayName}${
          converted.report.warnings.length > 0
            ? ` (${converted.report.warnings.length} note${
                converted.report.warnings.length === 1 ? '' : 's'
              })`
            : ''
        }.`
      );
    },
    [
      activeProfile.id,
      activeResearchDoc,
      normalizedContent,
      onToggleTwoCol,
      references,
      researchService,
    ]
  );

  const handleEnableResearchMode = async () => {
    setBusy(true);
    setErr(null);
    try {
      const plain = await researchService.readBlockSuiteDocPlainText(docId);
      const preview = plain
        ? await researchService.previewFormatAsIeee(
            plain,
            ResearchTemplateType.ieee_conference
          )
        : null;
      await researchService.createDocument({
        docId,
        title: docTitle || 'Untitled Research Paper',
        templateType: ResearchTemplateType.ieee_conference,
        citationStyle: CitationStyleType.ieee,
        projectId: projects[0]?.id,
        structuredContent: preview?.structuredContent as any,
      });
      onToggleTwoCol(true);
      setMsg('Academic Research Engine & IEEE 2-column mode enabled.');
    } catch (e) {
      setErr(
        e instanceof Error ? e.message : 'Failed to enable Research tools'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleFormatAsIeeeAuto = async () => {
    setBusy(true);
    setErr(null);
    try {
      const plain = await researchService.readBlockSuiteDocPlainText(docId);
      if (!plain.trim()) {
        setErr('Add content to the page before formatting.');
        return;
      }
      const preview = await researchService.previewFormatAsIeee(
        plain,
        activeResearchDoc?.templateType ?? ResearchTemplateType.ieee_conference
      );
      if (activeResearchDoc) {
        await researchService.applyFormatAsIeee({
          documentId: activeResearchDoc.id,
          structuredContent: preview.structuredContent as any,
          templateType: activeResearchDoc.templateType,
        });
      } else {
        await researchService.createDocument({
          docId,
          title: docTitle || 'Formatted IEEE Paper',
          templateType: ResearchTemplateType.ieee_conference,
          structuredContent: preview.structuredContent as any,
        });
      }
      onToggleTwoCol(true);
      setMsg('Formatted document with IEEE structure.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Auto-format failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRunWritingAi = async (
    action: WritingAssistanceAction,
    customContext?: string
  ) => {
    const selectedText =
      window.getSelection()?.toString().trim() ||
      getCursorModel(editorContainer, lastCursorRef.current)
        .targetModel?.text?.toString()
        .trim() ||
      customContext ||
      '';
    if (!selectedText) {
      setErr('Select text or place cursor in a paragraph first.');
      return;
    }
    setBusy(true);
    setErr(null);
    setAiAnswer(null);
    try {
      const resp = await researchService.runWritingAssistance(
        action,
        selectedText,
        docTitle
      );
      setAiSuggestion(resp);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'AI assistance failed');
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async (
    format: 'pdf' | 'docx' | 'tex' | 'bib' | 'md'
  ) => {
    if (!activeResearchDoc) {
      setErr('Enable Research Paper Tools first to export academic formats.');
      return;
    }
    const preflight = validateBeforeExport(normalizedContent, activeProfile);
    if (preflight.warnings.length > 0) {
      setMsg(`Export note: ${preflight.warnings[0]}`);
    }
    if (format === 'docx' || format === 'bib' || format === 'md') {
      window.open(
        researchService.getDocumentExportUrl(activeResearchDoc.id, format),
        '_blank',
        'noopener'
      );
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const synced = await researchService.syncBlockSuiteDocToStructuredContent(
        docId,
        normalizedContent
      );
      if (format === 'tex') {
        const tex = buildProfileLatexSource(
          synced,
          activeProfile,
          activeStyle,
          references
        );
        const blob = new Blob([tex], {
          type: 'application/x-tex;charset=utf-8',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(docTitle || 'manuscript').replace(/[^a-zA-Z0-9._-]+/g, '_')}.tex`;
        a.click();
        URL.revokeObjectURL(url);
        return;
      }
      const typstCode = buildProfileTypstSource(
        synced,
        activeProfile,
        activeStyle,
        references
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
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Export failed');
    } finally {
      setBusy(false);
    }
  };

  const validationIssues: AcademicEngineValidationIssue[] = useMemo(
    () =>
      runAcademicQualityValidation(
        normalizedContent,
        activeProfile,
        activeStyle,
        references
      ),
    [activeProfile, activeStyle, normalizedContent, references]
  );

  const handleFocusIssueTarget = useCallback(
    (issue: AcademicEngineValidationIssue) => {
      const groupByArea: Partial<
        Record<AcademicEngineValidationIssue['targetArea'], ContextGroupId>
      > = {
        typography: 'typography',
        title: 'document',
        authors: 'document',
        abstract: 'document',
        indexTerms: 'document',
        layout: 'layout',
        section: 'headings',
        figure: 'figures',
        table: 'tables',
        equation: 'equations',
        references: 'citations',
      };
      const targetGrp = groupByArea[issue.targetArea] ?? 'document';
      if (targetGrp === 'citations') {
        setTab('cite');
      } else {
        setTab('format');
        setOpenGroups(new Set([targetGrp]));
      }
      if (issue.targetId && editorContainer?.std && editorContainer.page) {
        const block = editorContainer.page.getBlock(issue.targetId);
        if (block) {
          editorContainer.std.selection.set([
            editorContainer.std.selection.create(BlockSelection, {
              blockId: block.id,
            }),
          ]);
        }
      }
    },
    [editorContainer]
  );

  const toggleGroup = useCallback((id: ContextGroupId) => {
    setOpenGroups(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const filteredRefs = useMemo(() => {
    const q = refSearch.trim().toLowerCase();
    return references.filter(
      r =>
        !q ||
        r.title.toLowerCase().includes(q) ||
        r.citeKey.toLowerCase().includes(q)
    );
  }, [refSearch, references]);

  const filteredPapers = useMemo(() => {
    const q = paperSearch.trim().toLowerCase();
    return papers.filter(p => !q || p.title.toLowerCase().includes(q));
  }, [paperSearch, papers]);

  return (
    <div className={styles.sidebarRoot}>
      <div className={styles.sidebarHeader}>
        <div className={styles.sidebarHeaderTitle}>
          <ExperimentIcon style={{ fontSize: 16 }} />
          <span>Academic Engine</span>
        </div>
        {activeResearchDoc ? (
          <button
            type="button"
            className={styles.secondaryBtn}
            style={{ padding: '4px 9px', fontSize: 11.5 }}
            onClick={() =>
              workbench.open(`/research/studio/${activeResearchDoc.id}`)
            }
          >
            Full Studio
          </button>
        ) : null}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: 11.5,
        }}
      >
        <span className={styles.mutedText}>
          Profile: <strong>{activeProfile.shortName}</strong>
        </span>
        <span className={styles.ribbonStatusChip}>Context: {contextKind}</span>
      </div>

      {!activeResearchDoc ? (
        <div className={styles.cardBox}>
          <div className={styles.mutedText}>
            Link this page to InkWise Academic Engine for IEEE, APA 7, MLA 9,
            Chicago, ACM, Springer LNCS formatting, citations, and exports.
          </div>
          <button
            type="button"
            className={styles.primaryBtn}
            disabled={busy}
            onClick={() => void handleEnableResearchMode()}
          >
            Enable Academic Paper Tools
          </button>
        </div>
      ) : null}

      <div className={styles.toolTabRow}>
        {(
          [
            ['format', 'Format'],
            ['cite', `Cite (${references.length})`],
            ['insert', 'Insert'],
            ['ai', 'AI'],
            ['writing-coach', 'Coach'],
            ['insights', 'Insights'],
            ['check', `Check (${validationIssues.length})`],
            ['library', 'Library'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={clsx(
              styles.toolTabBtn,
              tab === id && styles.toolTabBtnActive
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {msg ? <div className={styles.badgeSuccess}>{msg}</div> : null}
      {err ? <div className={styles.badgeWarning}>{err}</div> : null}

      {/* CONTEXTUAL ACADEMIC FORMATTING & PUBLISHING ENGINE */}
      {tab === 'format' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <CollapsibleInspectorGroup
            id="document"
            title="1. Document, Title & Authors"
            badge={activeProfile.shortName}
            open={openGroups.has('document')}
            onToggle={toggleGroup}
          >
            <DocumentProfilePanel
              content={normalizedContent}
              profile={activeProfile}
              onUpdateContent={persistStructuredContent}
              onConvertFormat={id => void handleConvertFormat(id)}
            />
          </CollapsibleInspectorGroup>

          <CollapsibleInspectorGroup
            id="typography"
            title="2. Typography & Paragraph"
            badge={`${activeStyle.fontSizePt}pt`}
            open={openGroups.has('typography')}
            onToggle={toggleGroup}
          >
            <TypographyAndParagraphPanel
              profile={activeProfile}
              style={activeStyle}
              editorContainer={editorContainer}
              getSnapshot={getSnapshot}
              onUpdateStyle={handleUpdateStyle}
            />
          </CollapsibleInspectorGroup>

          <CollapsibleInspectorGroup
            id="headings"
            title="3. Headings & Table of Contents"
            badge={`${normalizedContent.sections.length}`}
            open={openGroups.has('headings')}
            onToggle={toggleGroup}
          >
            <HeadingsAndTocPanel
              content={normalizedContent}
              profile={activeProfile}
            />
          </CollapsibleInspectorGroup>

          <CollapsibleInspectorGroup
            id="layout"
            title="4. Page Layout & Columns"
            badge={`${activeStyle.columnCount}-Col`}
            open={openGroups.has('layout')}
            onToggle={toggleGroup}
          >
            <PageLayoutAndColumnsPanel
              style={activeStyle}
              editorContainer={editorContainer}
              getSnapshot={getSnapshot}
              onCursorMoved={updateCursor}
              onUpdateStyle={handleUpdateStyle}
            />
          </CollapsibleInspectorGroup>

          <CollapsibleInspectorGroup
            id="figures"
            title="5. Figures & Captions"
            badge={`${normalizedContent.figures.length}`}
            open={openGroups.has('figures')}
            onToggle={toggleGroup}
          >
            <FiguresManagerPanel
              content={normalizedContent}
              profile={activeProfile}
              editorContainer={editorContainer}
              getSnapshot={getSnapshot}
              onCursorMoved={updateCursor}
              onUpdateContent={persistStructuredContent}
              onRunAiOnSelection={prompt =>
                void handleRunWritingAi('improve_clarity', prompt)
              }
            />
          </CollapsibleInspectorGroup>

          <CollapsibleInspectorGroup
            id="tables"
            title="6. Tables & CSV Import"
            badge={`${normalizedContent.tables.length}`}
            open={openGroups.has('tables')}
            onToggle={toggleGroup}
          >
            <TablesManagerPanel
              content={normalizedContent}
              profile={activeProfile}
              editorContainer={editorContainer}
              getSnapshot={getSnapshot}
              onCursorMoved={updateCursor}
              onUpdateContent={persistStructuredContent}
            />
          </CollapsibleInspectorGroup>

          <CollapsibleInspectorGroup
            id="equations"
            title="7. Equations & Algorithms"
            badge={`${normalizedContent.equations.length}`}
            open={openGroups.has('equations')}
            onToggle={toggleGroup}
          >
            <EquationsAndAlgorithmsPanel
              content={normalizedContent}
              editorContainer={editorContainer}
              getSnapshot={getSnapshot}
              onCursorMoved={updateCursor}
              onUpdateContent={persistStructuredContent}
            />
          </CollapsibleInspectorGroup>

          <CollapsibleInspectorGroup
            id="captions"
            title="8. Footnotes, Endnotes & Attribution"
            badge={`${normalizedContent.footnotes?.length ?? 0}`}
            open={openGroups.has('captions')}
            onToggle={toggleGroup}
          >
            <CaptionsAndNotesPanel
              content={normalizedContent}
              editorContainer={editorContainer}
              getSnapshot={getSnapshot}
              onCursorMoved={updateCursor}
              onUpdateContent={persistStructuredContent}
            />
          </CollapsibleInspectorGroup>

          <button
            type="button"
            className={styles.secondaryBtn}
            disabled={busy}
            onClick={() => void handleFormatAsIeeeAuto()}
          >
            Auto-Format Manuscript Structure
          </button>

          <div className={styles.sectionLabel}>Export Publication</div>
          <div className={styles.btnGrid2}>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={busy}
              onClick={() => void handleExport('pdf')}
            >
              <DownloadIcon /> PDF
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => void handleExport('docx')}
            >
              DOCX
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => void handleExport('tex')}
            >
              LaTeX (.tex)
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => void handleExport('bib')}
            >
              BibTeX (.bib)
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => void handleExport('md')}
            >
              Markdown (.md)
            </button>
          </div>
        </div>
      ) : null}

      {/* CITATIONS & BIBLIOGRAPHY TAB */}
      {tab === 'cite' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <input
            className={styles.inputControl}
            placeholder="Search references to cite at cursor..."
            value={refSearch}
            onChange={e => setRefSearch(e.target.value)}
          />
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              className={styles.inputControl}
              style={{ flex: 1 }}
              placeholder="Import DOI (10.xxxx/...)"
              value={doiInput}
              onChange={e => setDoiInput(e.target.value)}
            />
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={!doiInput.trim() || busy}
              onClick={() => {
                void (async () => {
                  setBusy(true);
                  try {
                    const ref = await researchService.importReferenceByDoi(
                      doiInput.trim()
                    );
                    setDoiInput('');
                    setMsg(`Imported [@${ref.citeKey}].`);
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
              Add DOI
            </button>
          </div>
          <textarea
            className={styles.textareaControl}
            placeholder="Paste BibTeX entry to import..."
            value={bibtexInput}
            onChange={e => setBibtexInput(e.target.value)}
          />
          {bibtexInput.trim() ? (
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={() => {
                researchService
                  .importBibtex(bibtexInput)
                  .then(res => {
                    setBibtexInput('');
                    setMsg(`Imported ${res.length} BibTeX reference(s).`);
                  })
                  .catch(e =>
                    setErr(
                      e instanceof Error ? e.message : 'BibTeX import failed'
                    )
                  );
              }}
            >
              Import BibTeX
            </button>
          ) : null}
          <textarea
            className={styles.textareaControl}
            placeholder="Paste RIS records (TY  - JOUR ... ER  -)..."
            value={risInput}
            onChange={e => setRisInput(e.target.value)}
          />
          {risInput.trim() ? (
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={() => {
                void (async () => {
                  const parsed = parseRisText(risInput);
                  for (const item of parsed) {
                    await researchService.createReference({
                      title: item.title,
                      authors: item.authors,
                      publicationYear: item.publicationYear,
                      publication: item.publication,
                      doi: item.doi,
                      citeKey: item.citeKey,
                    });
                  }
                  setRisInput('');
                  setMsg(`Imported ${parsed.length} RIS reference(s).`);
                })().catch(e =>
                  setErr(e instanceof Error ? e.message : 'RIS import failed')
                );
              }}
            >
              Import RIS ({parseRisText(risInput).length})
            </button>
          ) : null}
          <div className={styles.cardBox}>
            <div className={styles.sectionLabel}>Manual Reference Entry</div>
            <input
              className={styles.inputControl}
              placeholder="Title"
              value={manualCiteTitle}
              onChange={e => setManualCiteTitle(e.target.value)}
            />
            <div className={styles.btnGrid2}>
              <input
                className={styles.inputControl}
                placeholder="Authors (comma)"
                value={manualCiteAuthors}
                onChange={e => setManualCiteAuthors(e.target.value)}
              />
              <input
                className={styles.inputControl}
                placeholder="Year"
                value={manualCiteYear}
                onChange={e => setManualCiteYear(e.target.value)}
              />
            </div>
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={!manualCiteTitle.trim()}
              onClick={() => {
                researchService
                  .createReference({
                    title: manualCiteTitle.trim(),
                    authors: manualCiteAuthors
                      .split(',')
                      .map(s => s.trim())
                      .filter(Boolean),
                    publicationYear: Number(manualCiteYear) || undefined,
                  })
                  .then(created => {
                    setManualCiteTitle('');
                    setManualCiteAuthors('');
                    setManualCiteYear('');
                    setMsg(`Added [@${created.citeKey}].`);
                  })
                  .catch(e =>
                    setErr(
                      e instanceof Error ? e.message : 'Save reference failed'
                    )
                  );
              }}
            >
              Save Reference
            </button>
          </div>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => {
              const sync = synchronizeCitationsAndBibliography(
                normalizedContent.sections.map(s => s.body).join('\n'),
                references,
                activeProfile
              );
              persistStructuredContent(
                {
                  ...normalizedContent,
                  references:
                    sync.formattedReferences.length > 0
                      ? sync.formattedReferences
                      : normalizedContent.references,
                },
                `Synced ${sync.formattedReferences.length} ${activeProfile.shortName} references`
              );
            }}
          >
            Sync {activeProfile.shortName} Bibliography
          </button>
          {filteredRefs.map(r => (
            <div key={r.id} className={styles.itemRowCard}>
              <div style={{ fontSize: 12.5, fontWeight: 600 }}>{r.title}</div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span className={styles.mutedText}>[@{r.citeKey}]</span>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => {
                    insertTextAtCursor(
                      editorContainer,
                      ` [@${r.citeKey}]`,
                      getSnapshot(),
                      updateCursor
                    );
                    setMsg(`Inserted [@${r.citeKey}] at cursor.`);
                  }}
                >
                  <QuoteIcon /> Cite
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* INSERT TAB */}
      {tab === 'insert' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className={styles.btnGrid2}>
            <button
              type="button"
              className={styles.secondaryBtn}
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
              <PlusIcon /> Section H1
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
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
              <PlusIcon /> Subsection
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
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
              + Figure / Image
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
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
              + Table
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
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
              + Equation
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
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
              + Algorithm
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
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
              + Footnote
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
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
              + Divider
            </button>
          </div>

          <div className={styles.cardBox}>
            <div className={styles.sectionLabel}>
              Insert from Edgeless Canvas
            </div>
            <EdgelessInsertPicker
              docId={docId}
              editorContainer={editorContainer}
              getSnapshot={getSnapshot}
              onCursorMoved={updateCursor}
              onInserted={m => setMsg(m)}
            />
          </div>
        </div>
      ) : null}

      {/* AI TAB */}
      {tab === 'ai' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {(
            [
              ['improve_tone', 'Improve Academic Writing'],
              ['simplify_writing', 'Simplify Technical Language'],
              ['expand', 'Expand Paragraph'],
              ['shorten', 'Summarize Selection'],
              ['check_grammar', 'Check Grammar'],
              ['find_repetition', 'Find Repetitive Content'],
              ['find_unsupported_claims', 'Flag Unsupported Claims'],
            ] as Array<[WritingAssistanceAction, string]>
          ).map(([action, label]) => (
            <button
              key={action}
              type="button"
              className={styles.secondaryBtn}
              disabled={busy}
              style={{ justifyContent: 'flex-start' }}
              onClick={() => void handleRunWritingAi(action)}
            >
              <AiOutlineIcon /> {label}
            </button>
          ))}

          <button
            type="button"
            className={styles.secondaryBtn}
            style={{ justifyContent: 'space-between', marginTop: 4 }}
            onClick={() =>
              workspaceDialogService.open('setting', {
                activeTab: 'writing-dna',
              })
            }
          >
            <span>Personal Writing DNA</span>
            <span style={{ opacity: 0.7, fontSize: 11 }}>Configure →</span>
          </button>

          {aiSuggestion ? (
            <div className={styles.aiRevisionBox}>
              <strong style={{ fontSize: 12 }}>Suggested Revision</strong>
              <div style={{ fontSize: 12, whiteSpace: 'pre-wrap' }}>
                {aiSuggestion.suggestedText}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  style={{ fontSize: 11.5 }}
                  onClick={() => {
                    insertTextAtCursor(
                      editorContainer,
                      aiSuggestion.suggestedText,
                      getSnapshot(),
                      updateCursor
                    );
                    setAiSuggestion(null);
                  }}
                >
                  Insert at Cursor
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  style={{ fontSize: 11.5 }}
                  onClick={() => setAiSuggestion(null)}
                >
                  Dismiss
                </button>
              </div>
            </div>
          ) : null}

          {aiAnswer ? (
            <div style={{ fontSize: 12, whiteSpace: 'pre-wrap' }}>
              {aiAnswer}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* DOCUMENT VALIDATION CHECKER TAB */}
      {tab === 'check' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <ValidationInspectorPanel
            issues={validationIssues}
            onFocusIssueTarget={handleFocusIssueTarget}
          />
        </div>
      ) : null}

      {/* CANVAS WRITING COACH TAB */}
      {tab === 'writing-coach' ? (
        <PageWritingGapPanel
          doc={resolvedDoc}
          editorContainer={editorContainer}
          getSnapshot={getSnapshot}
          onCursorMoved={updateCursor}
          onInserted={m => setMsg(m)}
        />
      ) : null}

      {/* RESEARCH LIBRARY TAB */}
      {tab === 'insights' ? (
        <div
          style={{
            flex: 1,
            minHeight: 520,
            display: 'flex',
            flexDirection: 'column',
            borderRadius: 10,
            overflow: 'hidden',
            border: '1px solid var(--affine-border-color)',
          }}
        >
          <DeepInsightsPanel
            compact
            defaultCanvasId={docId}
            onInsertToActiveDoc={(heading, body) => {
              insertTextAtCursor(
                editorContainer,
                `${heading}\n\n${body}`,
                getSnapshot(),
                updateCursor
              );
              setMsg(`Inserted "${heading}" into document.`);
            }}
          />
        </div>
      ) : null}

      {tab === 'library' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={
                !showLibraryCanvas ? styles.primaryBtn : styles.secondaryBtn
              }
              style={{ flex: 1, fontSize: 12 }}
              onClick={() => setShowLibraryCanvas(false)}
            >
              <BookPanelIcon /> Papers ({papers.length})
            </button>
            <button
              type="button"
              className={
                showLibraryCanvas ? styles.primaryBtn : styles.secondaryBtn
              }
              style={{ flex: 1, fontSize: 12 }}
              onClick={() => setShowLibraryCanvas(true)}
            >
              Garden Canvas
            </button>
          </div>

          {showLibraryCanvas ? (
            <div className={styles.canvasBox}>
              <GardenCanvas />
            </div>
          ) : (
            <>
              <input
                className={styles.inputControl}
                placeholder="Filter papers..."
                value={paperSearch}
                onChange={e => setPaperSearch(e.target.value)}
              />
              {filteredPapers.map(paper => (
                <div key={paper.id} className={styles.itemRowCard}>
                  <div style={{ fontSize: 12.5, fontWeight: 600 }}>
                    {paper.title}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span className={styles.mutedText}>
                      {paper.readingStatus === ResearchReadingStatus.important
                        ? 'Important'
                        : paper.readingStatus}
                    </span>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      style={{ padding: '3px 9px', fontSize: 11.5 }}
                      onClick={() =>
                        workbench.open(`/research/reader/${paper.id}`)
                      }
                    >
                      Open Reader
                    </button>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
};
