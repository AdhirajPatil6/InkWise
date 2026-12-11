import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import { WorkspaceDialogService } from '@affine/core/modules/dialogs';
import { type Doc, DocsService } from '@affine/core/modules/doc';
import {
  type AcademicDocumentContent,
  type AcademicSection,
  CitationStyleType,
  type FormatAsIeeePreview,
  getDefaultFormattingForTemplate,
  isIeeeLockedTemplate,
  type ResearchDocumentObjectType,
  type ResearchExplorerFolder,
  ResearchService,
  ResearchTemplateType,
  type StudioContextSelection,
  validateAcademicDocument,
  type WritingAssistanceAction,
  type WritingAssistanceResponse,
} from '@affine/core/modules/research';
import { getTypstRenderer } from '@affine/core/modules/typst/renderer';
import {
  ViewBody,
  ViewIcon,
  ViewTitle,
  WorkbenchService,
} from '@affine/core/modules/workbench';
import { insertTableBlockCommand } from '@blocksuite/affine/blocks/table';
import { BlockSelection, TextSelection } from '@blocksuite/affine/std';
import { type BlockModel, Text } from '@blocksuite/affine/store';
import { useLiveData, useService } from '@toeverything/infra';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';

import { DevilAdvocateDrawer } from '../components/devil-advocate-drawer';
import { PageModeRibbon } from '../components/page-mode-ribbon';
import { PageWritingCoachOverlay } from '../components/page-writing-coach-overlay';
import { useDevilAdvocateController } from '../components/use-devil-advocate';
import * as styles from '../research.css';
import { AcademicPaperCanvas } from './academic-paper-canvas';
import {
  ContextualToolsSidebar,
  type StudioRightSidebarTab,
} from './contextual-tools-sidebar';
import { buildClientTypstSource, IEEE_TYPST_FONT_URLS } from './ieee-typst';
import {
  type ReferenceFilterBucket,
  ResearchExplorerSidebar,
} from './research-explorer-sidebar';
import * as studioStyles from './studio-layout.css';
import {
  StudioTopToolbar,
  type StudioWorkspaceTab,
} from './studio-top-toolbar';
import { StudioWorkspaceViews } from './studio-workspace-views';

const TEMPLATE_OPTIONS: Array<{
  value: ResearchTemplateType;
  label: string;
}> = [
  {
    value: ResearchTemplateType.ieee_conference,
    label: 'IEEE Conference Paper (Official 2-Col)',
  },
  {
    value: ResearchTemplateType.ieee_journal,
    label: 'IEEE Journal Paper (2-Col)',
  },
  {
    value: ResearchTemplateType.generic_academic,
    label: 'Generic Academic Research Paper',
  },
  {
    value: ResearchTemplateType.literature_review,
    label: 'Literature Review Manuscript',
  },
  { value: ResearchTemplateType.research_proposal, label: 'Research Proposal' },
  { value: ResearchTemplateType.thesis_chapter, label: 'Thesis Chapter' },
];

export const AcademicWritingStudioPage = () => {
  const { docId: routeDocId } = useParams<{ docId?: string }>();
  const [searchParams] = useSearchParams();
  const initialTemplate =
    (searchParams.get('template') as ResearchTemplateType) ||
    ResearchTemplateType.ieee_conference;
  const initialProjectId = searchParams.get('projectId') ?? '';

  const researchService = useService(ResearchService);
  const docsService = useService(DocsService);
  const workbench = useService(WorkbenchService).workbench;
  const workspaceDialogService = useService(WorkspaceDialogService);

  const documents = useLiveData(researchService.documents$);
  const projects = useLiveData(researchService.projects$);
  const papers = useLiveData(researchService.papers$);
  const references = useLiveData(researchService.references$);
  const profile = useLiveData(researchService.profile$);

  // Panel layout state (collapsible + resizable)
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(250);
  const [rightWidth, setRightWidth] = useState(330);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [requestedRightTab, setRequestedRightTab] = useState<{
    tab: StudioRightSidebarTab;
    seq: number;
  } | null>(null);
  const [ribbonFontFamily, setRibbonFontFamily] = useState('inherit');
  const [ribbonFontSize, setRibbonFontSize] = useState('inherit');
  const [ribbonReadOnly, setRibbonReadOnly] = useState(false);
  const [editorContainer, setEditorContainer] =
    useState<AffineEditorContainer | null>(null);
  const [studioDoc, setStudioDoc] = useState<Doc | null>(null);

  const openRightSidebarTab = useCallback((tab: StudioRightSidebarTab) => {
    setRightOpen(true);
    setRequestedRightTab(prev => ({ tab, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  // Workspace view & document state (preserved across tab switches)
  const [activeTab, setActiveTab] = useState<StudioWorkspaceTab>('editor');
  const [referenceBucket, setReferenceBucket] =
    useState<ReferenceFilterBucket>('all');
  const [activeDoc, setActiveDoc] = useState<ResearchDocumentObjectType | null>(
    null
  );
  const [content, setContent] = useState<AcademicDocumentContent | null>(null);
  const [dirty, setDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [contextSelection, setContextSelection] =
    useState<StudioContextSelection>({ type: 'document' });

  // Preview state
  const [previewSvg, setPreviewSvg] = useState('');
  const [previewBusy, setPreviewBusy] = useState(false);

  // Modals & Popovers
  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTemplate, setNewTemplate] =
    useState<ResearchTemplateType>(initialTemplate);
  const [newProjectId, setNewProjectId] = useState(initialProjectId);
  const [pendingFolderId, setPendingFolderId] = useState<string | null>(null);

  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showFormatModal, setShowFormatModal] = useState(false);
  const [rawPasteText, setRawPasteText] = useState('');
  const [formatPreview, setFormatPreview] =
    useState<FormatAsIeeePreview | null>(null);
  const [formatRoles, setFormatRoles] = useState<Record<number, string>>({});

  const [showCiteModal, setShowCiteModal] = useState(false);
  const [citeSearch, setCiteSearch] = useState('');
  const [citeTargetSectionIdx, setCiteTargetSectionIdx] = useState(0);

  const [quickRefModal, setQuickRefModal] = useState<
    'none' | 'manual' | 'doi' | 'bibtex' | 'ris'
  >('none');
  const [quickRefText, setQuickRefText] = useState('');
  const [quickRefManual, setQuickRefManual] = useState({
    title: '',
    authors: '',
    year: '',
    publication: '',
    doi: '',
  });

  // AI Writing / Research Tools state
  const [aiBusy, setAiBusy] = useState(false);
  const [aiSuggestion, setAiSuggestion] =
    useState<WritingAssistanceResponse | null>(null);
  const [aiAssistantAnswer, setAiAssistantAnswer] = useState<string | null>(
    null
  );

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const editorContainerRef = useRef<AffineEditorContainer | null>(null);
  const lastCursorRef = useRef<{ blockId: string; index: number } | null>(null);
  const jumpFnRef = useRef<((area: string, sectionId?: string) => void) | null>(
    null
  );
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const syncingBlockSuiteRef = useRef(false);

  const handleEditorLoad = useCallback((editor: AffineEditorContainer) => {
    editorContainerRef.current = editor;
    setEditorContainer(editor);
    const captureCursor = () => {
      const sel = editor.std?.selection;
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
    captureCursor();
    const sub = editor.std?.selection.slots.changed.subscribe(captureCursor);
    return () => {
      sub?.unsubscribe();
    };
  }, []);

  const devilAdvocate = useDevilAdvocateController({
    docId: activeDoc?.docId ?? '',
    isActive: activeTab === 'editor' && Boolean(activeDoc),
    getBlockSuiteDoc: () => editorContainerRef.current?.page ?? null,
  });

  const handleChallengeSelectionFromStudio = useCallback(
    (fallbackText?: string) => {
      const editor = editorContainerRef.current;
      const textSel = editor?.std?.selection.find(TextSelection);
      if (
        editor &&
        textSel &&
        (Boolean(textSel.to) || textSel.from.length > 0)
      ) {
        const fromBlock = editor.page.getBlock(textSel.from.blockId)?.model;
        const raw = fromBlock?.text?.toString() ?? '';
        const selectedText = !textSel.to
          ? raw.slice(
              textSel.from.index,
              textSel.from.index + textSel.from.length
            )
          : fallbackText || raw;
        devilAdvocate
          .runAnalysis({
            docId: editor.page.id,
            selectedText: selectedText || fallbackText || '',
            from: {
              blockId: textSel.from.blockId,
              index: textSel.from.index,
              length: textSel.from.length,
            },
            to: textSel.to
              ? {
                  blockId: textSel.to.blockId,
                  index: textSel.to.index,
                  length: textSel.to.length,
                }
              : null,
            blockIds: [textSel.from.blockId],
          })
          .catch(() => undefined);
        return;
      }
      if (fallbackText?.trim()) {
        devilAdvocate
          .runAnalysis({
            docId: activeDoc?.docId ?? '',
            selectedText: fallbackText.trim(),
            from: { blockId: '', index: 0, length: 0 },
            to: null,
            blockIds: [],
          })
          .catch(() => undefined);
      }
    },
    [activeDoc?.docId, devilAdvocate]
  );

  const explorerFolders: ResearchExplorerFolder[] = useMemo(() => {
    const settings = (profile?.settings ?? {}) as Record<string, unknown>;
    return Array.isArray(settings.explorerFolders)
      ? (settings.explorerFolders as ResearchExplorerFolder[])
      : [];
  }, [profile?.settings]);

  const ensureBackingBlockSuiteDoc = useCallback(
    async (doc: ResearchDocumentObjectType) => {
      if (!docsService.list.doc$(doc.docId).value) {
        docsService.createDoc({
          id: doc.docId,
          primaryMode: 'page',
          title: doc.title,
        });
        await researchService.syncStructuredContentToBlockSuiteDoc(
          doc.docId,
          doc.structuredContent as unknown as AcademicDocumentContent,
          { bodyOnly: true }
        );
      }
    },
    [docsService, researchService]
  );

  const selectDocument = useCallback(
    async (doc: ResearchDocumentObjectType) => {
      const normalized = researchService.normalizeStructuredContent(
        doc.structuredContent as unknown as Partial<AcademicDocumentContent>,
        doc.title,
        doc.templateType
      );
      setActiveDoc(doc);
      setContent(normalized);
      setDirty(false);
      setContextSelection({ type: 'document', label: normalized.title });
      await ensureBackingBlockSuiteDoc(doc);
    },
    [ensureBackingBlockSuiteDoc, researchService]
  );

  const loadStudio = useCallback(async () => {
    setError(null);
    try {
      const [docs] = await Promise.all([
        researchService.listDocuments(),
        researchService.listProjects(),
        researchService.listPapers(),
        researchService.listReferences(),
        researchService.getWorkspaceProfile(),
      ]);
      if (routeDocId) {
        const match =
          docs.find(d => d.id === routeDocId || d.docId === routeDocId) ??
          (await researchService.getDocument(routeDocId));
        await selectDocument(match);
      } else if (searchParams.get('template')) {
        if (docs[0]) await selectDocument(docs[0]);
        setShowNewModal(true);
      } else if (docs[0]) {
        await selectDocument(docs[0]);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load Writing Studio'
      );
    }
  }, [researchService, routeDocId, searchParams, selectDocument]);

  useEffect(() => {
    if (!activeDoc?.docId) {
      setStudioDoc(null);
      return;
    }
    const opened = docsService.open(activeDoc.docId);
    setStudioDoc(opened.doc);
    return () => {
      opened.release();
    };
  }, [activeDoc?.docId, docsService]);

  useEffect(() => {
    loadStudio().catch(() => undefined);
  }, [loadStudio]);

  const handleContentChange = useCallback((next: AcademicDocumentContent) => {
    setContent(next);
    setDirty(true);
  }, []);

  const handleSaveManuscript = useCallback(
    async (opts?: { silent?: boolean; syncToBlockSuite?: boolean }) => {
      if (!activeDoc || !content) return;
      setSaving(true);
      if (!opts?.silent) setError(null);
      try {
        let merged = content;
        if (!syncingBlockSuiteRef.current) {
          merged = await researchService.syncBlockSuiteDocToStructuredContent(
            activeDoc.docId,
            content
          );
        }
        const updated = await researchService.updateDocument({
          id: activeDoc.id,
          title: merged.title,
          templateType: activeDoc.templateType,
          citationStyle: activeDoc.citationStyle,
          structuredContent: merged as any,
        });
        if (opts?.syncToBlockSuite) {
          await researchService.syncStructuredContentToBlockSuiteDoc(
            updated.docId,
            merged
          );
        }
        setActiveDoc(updated);
        setContent(
          researchService.normalizeStructuredContent(
            updated.structuredContent as unknown as Partial<AcademicDocumentContent>,
            updated.title,
            updated.templateType
          )
        );
        setDirty(false);
        setLastSavedAt(
          new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })
        );
        if (!opts?.silent) {
          setStatusMessage('Manuscript saved.');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to save draft');
      } finally {
        setSaving(false);
      }
    },
    [activeDoc, content, researchService]
  );

  // Autosave after 2.5s of inactivity when dirty
  useEffect(() => {
    if (!dirty || !activeDoc || !content || saving) return;
    const timer = setTimeout(() => {
      handleSaveManuscript({ silent: true }).catch(() => undefined);
    }, 2500);
    return () => clearTimeout(timer);
  }, [activeDoc, content, dirty, handleSaveManuscript, saving]);

  // Compile official IEEE Typst preview in browser WASM when preview is open
  const renderTypstPreview = useCallback(async () => {
    if (!previewOpen || !content || !activeDoc) return;
    setPreviewBusy(true);
    try {
      const typstCode = buildClientTypstSource(content, activeDoc.templateType);
      const { svg } = await getTypstRenderer().render({
        code: typstCode,
        options: { fontUrls: IEEE_TYPST_FONT_URLS },
      });
      setPreviewSvg(svg);
    } catch (err) {
      console.warn('Typst preview render failed:', err);
    } finally {
      setPreviewBusy(false);
    }
  }, [activeDoc, content, previewOpen]);

  useEffect(() => {
    if (!previewOpen) return;
    const timer = setTimeout(() => {
      renderTypstPreview().catch(() => undefined);
    }, 350);
    return () => clearTimeout(timer);
  }, [previewOpen, renderTypstPreview]);

  // Live Document Checker validation
  const validationIssues = useMemo(() => {
    if (!content || !activeDoc) return [];
    return validateAcademicDocument(
      content,
      activeDoc.templateType,
      references
    );
  }, [activeDoc, content, references]);

  const handleCreatePaper = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const created = await researchService.createDocument({
        title: newTitle.trim() || undefined,
        templateType: newTemplate,
        citationStyle: CitationStyleType.ieee,
        projectId: newProjectId || undefined,
      });
      if (pendingFolderId) {
        const nextFolders = explorerFolders.map(f =>
          f.id === pendingFolderId
            ? {
                ...f,
                itemRefs: [
                  ...f.itemRefs,
                  { kind: 'doc' as const, id: created.id },
                ],
              }
            : f
        );
        await researchService.saveExplorerFolders(nextFolders);
      }
      await selectDocument(created);
      setActiveTab('editor');
      setNewTitle('');
      setPendingFolderId(null);
      setShowNewModal(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to create manuscript'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCreateFromTemplate = async (
    templateType: ResearchTemplateType
  ) => {
    setSaving(true);
    setError(null);
    try {
      const created = await researchService.createDocument({
        templateType,
        citationStyle: CitationStyleType.ieee,
        projectId: activeDoc?.projectId ?? undefined,
      });
      await selectDocument(created);
      setActiveTab('editor');
      setStatusMessage(
        `Created new ${templateType.replace(/_/g, ' ')} manuscript.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Template creation failed');
    } finally {
      setSaving(false);
    }
  };

  const handleAnalyzeFormatAsIeee = async () => {
    setError(null);
    let sourceText = rawPasteText.trim();
    if (!sourceText && activeDoc) {
      sourceText = await researchService.readBlockSuiteDocPlainText(
        activeDoc.docId
      );
      setRawPasteText(sourceText);
    }
    if (!sourceText) {
      setError('Paste text or write in the document before formatting.');
      return;
    }
    try {
      const preview = await researchService.previewFormatAsIeee(
        sourceText,
        activeDoc?.templateType ?? ResearchTemplateType.ieee_conference
      );
      setFormatPreview(preview);
      setFormatRoles({});
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'IEEE structure detection failed'
      );
    }
  };

  const handleConfirmApplyIeee = async () => {
    if (!formatPreview) return;
    setSaving(true);
    setError(null);
    try {
      let targetDoc = activeDoc;
      if (!targetDoc) {
        targetDoc = await researchService.createDocument({
          title:
            (formatPreview.structuredContent as any).title ||
            'Formatted IEEE Paper',
          templateType: ResearchTemplateType.ieee_conference,
        });
      }

      const nextContent = structuredClone(
        formatPreview.structuredContent
      ) as unknown as AcademicDocumentContent;
      for (const [idxStr, customHeading] of Object.entries(formatRoles)) {
        const idx = Number(idxStr);
        if (nextContent.sections[idx] && customHeading.trim()) {
          nextContent.sections[idx].heading = customHeading.trim();
        }
      }

      const applied = await researchService.applyFormatAsIeee({
        documentId: targetDoc.id,
        structuredContent: nextContent as any,
        templateType: ResearchTemplateType.ieee_conference,
      });
      await selectDocument(applied);
      setShowFormatModal(false);
      setFormatPreview(null);
      setStatusMessage(
        'Formatted document into IEEE layout. Undo anytime via Undo Auto-Format.'
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to apply IEEE formatting'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUndoFormatting = async () => {
    if (!activeDoc) return;
    setSaving(true);
    setError(null);
    try {
      const restored = await researchService.undoDocumentFormatting(
        activeDoc.id
      );
      await selectDocument(restored);
      setStatusMessage('Restored pre-formatted document snapshot.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nothing to undo');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async (
    format: 'pdf' | 'docx' | 'tex' | 'bib' | 'md'
  ) => {
    if (!activeDoc || !content) return;
    if (format !== 'pdf') {
      window.open(
        researchService.getDocumentExportUrl(activeDoc.id, format),
        '_blank',
        'noopener'
      );
      return;
    }
    setPreviewBusy(true);
    setError(null);
    try {
      const typstCode = buildClientTypstSource(content, activeDoc.templateType);
      const { pdf } = await getTypstRenderer().renderPdf({
        code: typstCode,
        options: { fontUrls: IEEE_TYPST_FONT_URLS },
      });
      const blob = new Blob([pdf], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(content.title || 'ieee-paper').replace(/[^a-zA-Z0-9._-]+/g, '_')}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to export IEEE PDF'
      );
    } finally {
      setPreviewBusy(false);
    }
  };

  const getTargetCursorModel = useCallback((): {
    targetModel: BlockModel | null;
    cursorIndex: number;
    noteBlock: BlockModel | null;
  } => {
    const editor = editorContainerRef.current;
    const bsPage = editor?.page;
    if (!bsPage) return { targetModel: null, cursorIndex: 0, noteBlock: null };
    const [note] = bsPage.getBlocksByFlavour('affine:note');
    const noteBlock = note?.model ?? null;
    const sel = editor?.std?.selection;
    const textSel = sel?.find(TextSelection);
    if (textSel) {
      const m = bsPage.getBlock(textSel.from.blockId)?.model ?? null;
      if (m) {
        return {
          targetModel: m,
          cursorIndex: textSel.from.index,
          noteBlock: noteBlock ?? null,
        };
      }
    }
    const blockSel = sel?.find(BlockSelection);
    if (blockSel) {
      const m = bsPage.getBlock(blockSel.blockId)?.model ?? null;
      if (m) {
        return {
          targetModel: m,
          cursorIndex: 0,
          noteBlock: noteBlock ?? null,
        };
      }
    }
    if (lastCursorRef.current?.blockId) {
      const m = bsPage.getBlock(lastCursorRef.current.blockId)?.model ?? null;
      if (m) {
        return {
          targetModel: m,
          cursorIndex: lastCursorRef.current.index,
          noteBlock: noteBlock ?? null,
        };
      }
    }
    const lastChild =
      noteBlock?.children[noteBlock.children.length - 1] ?? null;
    return {
      targetModel: lastChild,
      cursorIndex: lastChild?.text?.length ?? 0,
      noteBlock: noteBlock ?? null,
    };
  }, []);

  const syncFromBlockSuiteToState = useCallback(
    async (baseContent: AcademicDocumentContent) => {
      if (!activeDoc) return;
      const synced = await researchService.syncBlockSuiteDocToStructuredContent(
        activeDoc.docId,
        baseContent
      );
      setContent(synced);
      setDirty(true);
    },
    [activeDoc, researchService]
  );

  const insertBlocksAtCursor = useCallback(
    (
      specs: Array<{ flavour: string; props: Record<string, unknown> }>
    ): string[] => {
      const bsPage = editorContainerRef.current?.page;
      if (!bsPage) return [];
      const { targetModel, noteBlock } = getTargetCursorModel();
      if (targetModel && noteBlock && targetModel.id !== noteBlock.id) {
        const insertedIds = bsPage.addSiblingBlocks(
          targetModel,
          specs as any,
          'after'
        );
        const lastId = insertedIds[insertedIds.length - 1];
        if (lastId) {
          lastCursorRef.current = { blockId: lastId, index: 0 };
        }
        return insertedIds;
      }
      if (noteBlock) {
        const ids: string[] = [];
        for (const spec of specs) {
          const id = bsPage.addBlock(
            spec.flavour as never,
            spec.props as never,
            noteBlock.id
          );
          ids.push(id);
        }
        const lastId = ids[ids.length - 1];
        if (lastId) {
          lastCursorRef.current = { blockId: lastId, index: 0 };
        }
        return ids;
      }
      return [];
    },
    [getTargetCursorModel]
  );

  const insertTextAtCursor = useCallback(
    (textToInsert: string) => {
      if (!content) return;
      const { targetModel, cursorIndex } = getTargetCursorModel();
      if (targetModel?.text) {
        const pos = Math.max(0, Math.min(cursorIndex, targetModel.text.length));
        targetModel.text.insert(textToInsert, pos);
        lastCursorRef.current = {
          blockId: targetModel.id,
          index: pos + textToInsert.length,
        };
        syncFromBlockSuiteToState(content).catch(() => undefined);
      } else {
        insertBlocksAtCursor([
          {
            flavour: 'affine:paragraph',
            props: { text: new Text(textToInsert) },
          },
        ]);
        syncFromBlockSuiteToState(content).catch(() => undefined);
      }
    },
    [
      content,
      getTargetCursorModel,
      insertBlocksAtCursor,
      syncFromBlockSuiteToState,
    ]
  );

  const handleAddSectionAtCursor = useCallback(
    (level: 1 | 2) => {
      if (!content) return;
      const headingText = level === 1 ? 'New Section' : 'New Subsection';
      insertBlocksAtCursor([
        {
          flavour: 'affine:paragraph',
          props: {
            type: level === 1 ? 'h1' : 'h2',
            text: new Text(headingText),
          },
        },
        {
          flavour: 'affine:paragraph',
          props: {
            text: new Text('Write section content here...'),
          },
        },
      ]);
      syncFromBlockSuiteToState(content).catch(() => undefined);
      setStatusMessage(
        `Inserted ${level === 1 ? 'Section' : 'Subsection'} at cursor.`
      );
    },
    [content, insertBlocksAtCursor, syncFromBlockSuiteToState]
  );

  const handleInsertBlock = (
    kind:
      | 'figure'
      | 'table'
      | 'equation'
      | 'algorithm'
      | 'footnote'
      | 'pageBreak'
      | 'crossRef'
      | 'appendix'
  ) => {
    if (!content) return;
    const editor = editorContainerRef.current;
    const bsPage = editor?.page;
    const { targetModel } = getTargetCursorModel();

    if (kind === 'figure') {
      const nextNum = (content.figures?.length ?? 0) + 1;
      const figId = `fig-${nextNum}`;
      const captionText = `Fig. ${nextNum}. Describe empirical architecture or experimental curve.`;
      insertBlocksAtCursor([
        {
          flavour: 'affine:paragraph',
          props: {
            type: 'quote',
            text: new Text(
              `[Figure ${nextNum} Placeholder — Attach or Paste Image Here]`
            ),
          },
        },
        {
          flavour: 'affine:paragraph',
          props: {
            text: new Text(captionText),
          },
        },
      ]);
      handleContentChange({
        ...content,
        figures: [
          ...(content.figures ?? []),
          {
            id: figId,
            number: nextNum,
            caption: 'Describe empirical architecture or experimental curve.',
            description: `Figure ${nextNum}`,
          },
        ],
      });
      setContextSelection({
        type: 'figure',
        label: `Fig. ${nextNum}`,
        figureId: figId,
      });
      setStatusMessage(`Inserted Fig. ${nextNum} at cursor.`);
      return;
    }

    if (kind === 'table') {
      const nextNum = (content.tables?.length ?? 0) + 1;
      const tblId = `tbl-${nextNum}`;
      insertBlocksAtCursor([
        {
          flavour: 'affine:paragraph',
          props: {
            text: new Text(`TABLE ${nextNum}: Experimental Comparison`),
          },
        },
      ]);
      const nextTarget = getTargetCursorModel().targetModel ?? targetModel;
      if (editor?.std && nextTarget) {
        try {
          editor.std.command.exec(insertTableBlockCommand, {
            selectedModels: [nextTarget],
            place: 'after',
          });
        } catch {
          insertBlocksAtCursor([
            {
              flavour: 'affine:paragraph',
              props: {
                text: new Text('| Method | Metric A | Metric B |'),
              },
            },
          ]);
        }
      }
      handleContentChange({
        ...content,
        tables: [
          ...(content.tables ?? []),
          {
            id: tblId,
            number: nextNum,
            caption: 'Experimental Comparison',
            headers: ['Method', 'Metric A', 'Metric B'],
            rows: [['Proposed', '—', '—']],
          },
        ],
      });
      setContextSelection({
        type: 'table',
        label: `Table ${nextNum}`,
        tableId: tblId,
      });
      setStatusMessage(`Inserted Table ${nextNum} at cursor.`);
      return;
    }

    if (kind === 'equation') {
      const nextNum = (content.equations?.length ?? 0) + 1;
      const eqId = `eq-${nextNum}`;
      insertBlocksAtCursor([
        {
          flavour: 'affine:latex',
          props: { latex: 'y = W x + b' },
        },
      ]);
      handleContentChange({
        ...content,
        equations: [
          ...(content.equations ?? []),
          { id: eqId, number: nextNum, latex: 'y = W x + b' },
        ],
      });
      setContextSelection({
        type: 'equation',
        label: `Equation (${nextNum})`,
        equationId: eqId,
      });
      setStatusMessage(`Inserted Equation (${nextNum}) at cursor.`);
      return;
    }

    if (kind === 'appendix') {
      insertBlocksAtCursor([
        {
          flavour: 'affine:paragraph',
          props: {
            type: 'h1',
            text: new Text('Appendix A: Supplementary Proofs'),
          },
        },
        {
          flavour: 'affine:paragraph',
          props: {
            text: new Text(
              'Provide supplementary derivations or hyperparameters here.'
            ),
          },
        },
      ]);
      syncFromBlockSuiteToState(content).catch(() => undefined);
      setStatusMessage('Inserted Appendix section at cursor.');
      return;
    }

    if (bsPage) {
      if (kind === 'algorithm') {
        insertBlocksAtCursor([
          {
            flavour: 'affine:code',
            props: {
              language: 'text',
              text: new Text(
                'Algorithm 1: Proposed Procedure\nInput: Dataset D\nOutput: Optimal parameters theta*'
              ),
            },
          },
        ]);
        setStatusMessage('Inserted Algorithm block at cursor.');
      } else if (kind === 'footnote') {
        insertBlocksAtCursor([
          {
            flavour: 'affine:paragraph',
            props: { text: new Text('[Footnote]: Add explanatory note.') },
          },
        ]);
        setStatusMessage('Inserted Footnote at cursor.');
      } else if (kind === 'pageBreak') {
        insertBlocksAtCursor([{ flavour: 'affine:divider', props: {} }]);
        setStatusMessage('Inserted Page Break at cursor.');
      } else if (kind === 'crossRef') {
        insertTextAtCursor(' (see Fig. 1, Section II)');
        setStatusMessage('Inserted Cross-Reference at cursor.');
      }
    }
  };

  const handleRunWritingAi = async (
    action: WritingAssistanceAction,
    textOverride?: string
  ) => {
    const text =
      textOverride?.trim() ||
      window.getSelection()?.toString().trim() ||
      getTargetCursorModel().targetModel?.text?.toString().trim() ||
      content?.sections[0]?.body ||
      content?.abstract ||
      '';
    if (!text) {
      setError('Place cursor in a paragraph or select text for AI assistance.');
      return;
    }
    setAiBusy(true);
    setError(null);
    setAiAssistantAnswer(null);
    try {
      const resp = await researchService.runWritingAssistance(
        action,
        text,
        content?.title
      );
      setAiSuggestion(resp);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Writing assistance failed'
      );
    } finally {
      setAiBusy(false);
    }
  };

  const handleRunAssistantPrompt = async (promptText: string) => {
    if (!activeDoc) return;
    setAiBusy(true);
    setError(null);
    setAiSuggestion(null);
    try {
      const resp = await researchService.askResearchAi({
        mode: 'academic_writing',
        prompt: promptText,
        projectId: activeDoc.projectId ?? undefined,
        documentId: activeDoc.id,
        selectedText: contextSelection.selectedText,
      });
      setAiAssistantAnswer(resp.answer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI Research tool failed');
    } finally {
      setAiBusy(false);
    }
  };

  const handleAcceptSuggestion = () => {
    if (!aiSuggestion || !content) return;
    // First replace inside live BlockSuite block at cursor if matching text is found
    const { targetModel } = getTargetCursorModel();
    if (targetModel?.text) {
      const fullBlockText = targetModel.text.toString();
      const matchIdx = fullBlockText.indexOf(aiSuggestion.originalText);
      if (matchIdx >= 0) {
        targetModel.text.replace(
          matchIdx,
          aiSuggestion.originalText.length,
          aiSuggestion.suggestedText
        );
        syncFromBlockSuiteToState(content).catch(() => undefined);
        setStatusMessage('Replaced selection in manuscript.');
        setAiSuggestion(null);
        return;
      }
    }

    const idx = content.sections.findIndex(s =>
      s.body.includes(aiSuggestion.originalText)
    );
    if (idx >= 0) {
      const nextSections = [...content.sections];
      nextSections[idx] = {
        ...nextSections[idx],
        body: nextSections[idx].body.replace(
          aiSuggestion.originalText,
          aiSuggestion.suggestedText
        ),
      };
      handleContentChange({ ...content, sections: nextSections });
      setStatusMessage(
        `Applied AI suggestion to "${nextSections[idx].heading}".`
      );
    } else if (
      content.abstract &&
      content.abstract.includes(aiSuggestion.originalText)
    ) {
      handleContentChange({
        ...content,
        abstract: content.abstract.replace(
          aiSuggestion.originalText,
          aiSuggestion.suggestedText
        ),
      });
      setStatusMessage('Applied AI suggestion to Abstract.');
    }
    setAiSuggestion(null);
  };

  // Resizer drag helper for left/right sidebars
  const startResize = (side: 'left' | 'right', startX: number) => {
    const initial = side === 'left' ? leftWidth : rightWidth;
    const onMove = (ev: MouseEvent) => {
      const delta = ev.clientX - startX;
      if (side === 'left') {
        setLeftWidth(Math.max(190, Math.min(380, initial + delta)));
      } else {
        setRightWidth(Math.max(240, Math.min(440, initial - delta)));
      }
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const activeProjectName = useMemo(
    () => projects.find(p => p.id === activeDoc?.projectId)?.title,
    [activeDoc?.projectId, projects]
  );

  const undoCount = Array.isArray(content?.undoHistory)
    ? content.undoHistory.length
    : 0;

  return (
    <>
      <ViewTitle
        title={
          content
            ? `${content.title} — InkWise Studio`
            : 'InkWise Research Studio'
        }
      />
      <ViewIcon icon="page" />
      <ViewBody>
        <div className={studioStyles.studioShell}>
          {/* 1. TOP TOOLBAR (68px) */}
          <StudioTopToolbar
            activeDoc={activeDoc}
            documentTitle={content?.title ?? activeDoc?.title ?? ''}
            projectName={activeProjectName}
            saving={saving}
            dirty={dirty}
            lastSavedAt={lastSavedAt}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            leftSidebarOpen={leftOpen}
            rightSidebarOpen={rightOpen}
            onToggleLeftSidebar={() => setLeftOpen(o => !o)}
            onToggleRightSidebar={() => setRightOpen(o => !o)}
            previewOpen={previewOpen}
            onTogglePreview={() => setPreviewOpen(p => !p)}
            canUndo={Boolean(
              editorContainerRef.current?.page.canUndo || undoCount > 0
            )}
            canRedo={Boolean(editorContainerRef.current?.page.canRedo)}
            onUndo={() => {
              const page = editorContainerRef.current?.page;
              if (page?.canUndo) page.undo();
              else if (undoCount > 0) {
                handleUndoFormatting().catch(() => undefined);
              }
            }}
            onRedo={() => {
              const page = editorContainerRef.current?.page;
              if (page?.canRedo) page.redo();
            }}
            onBack={() => workbench.open('/research')}
            onRenameTitle={nextTitle => {
              if (!content) return;
              handleContentChange({ ...content, title: nextTitle });
            }}
            onSave={() => {
              handleSaveManuscript({ syncToBlockSuite: false }).catch(
                () => undefined
              );
            }}
            onOpenSettings={() => setShowSettingsModal(true)}
            onShare={() => {
              if (!activeDoc) return;
              const url = window.location.href;
              navigator.clipboard?.writeText(url).catch(() => undefined);
              setStatusMessage(
                'Copied workspace manuscript link to clipboard.'
              );
            }}
            isReadOnly={ribbonReadOnly}
            onToggleReadOnly={setRibbonReadOnly}
            onOpenComments={() => openRightSidebarTab('tools')}
            onExport={fmt => {
              handleExport(fmt).catch(() => undefined);
            }}
          />

          {statusMessage ? (
            <div
              style={{
                padding: '5px 16px',
                fontSize: 12,
                background: '#ECFDF5',
                color: '#177A50',
                borderBottom: '1px solid #A7F3D0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span>{statusMessage}</span>
              <button
                type="button"
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  color: '#177A50',
                }}
                onClick={() => setStatusMessage(null)}
              >
                ×
              </button>
            </div>
          ) : null}

          {error ? (
            <div
              style={{
                padding: '5px 16px',
                fontSize: 12,
                background: '#FEF2F2',
                color: '#DC2626',
                borderBottom: '1px solid #FECACA',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span>{error}</span>
              <button
                type="button"
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  color: '#DC2626',
                }}
                onClick={() => setError(null)}
              >
                ×
              </button>
            </div>
          ) : null}

          {/* 3-COLUMN WORKSPACE BODY */}
          <div className={studioStyles.workspaceBody}>
            {/* 2. LEFT SIDEBAR — RESEARCH EXPLORER */}
            {leftOpen ? (
              <>
                <ResearchExplorerSidebar
                  width={leftWidth}
                  projects={projects}
                  documents={documents}
                  papers={papers}
                  references={references}
                  folders={explorerFolders}
                  activeDocId={activeDoc?.id}
                  content={content}
                  onChangeContent={handleContentChange}
                  onAddSectionAtCursor={handleAddSectionAtCursor}
                  onJumpToTarget={(area, secId) => {
                    setActiveTab('editor');
                    setTimeout(() => jumpFnRef.current?.(area, secId), 40);
                  }}
                  onSelectDocument={doc => {
                    selectDocument(doc).catch(() => undefined);
                    setActiveTab('editor');
                  }}
                  onOpenPaper={paper =>
                    workbench.open(`/research/reader/${paper.id}`)
                  }
                  onOpenTemplate={tpl => {
                    handleCreateFromTemplate(tpl).catch(() => undefined);
                  }}
                  onOpenReferencesBucket={bucket => {
                    setReferenceBucket(bucket);
                    setActiveTab('references');
                  }}
                  onOpenTab={setActiveTab}
                  onCreateDocument={opts => {
                    setNewProjectId(opts?.projectId ?? '');
                    setPendingFolderId(opts?.folderId ?? null);
                    setShowNewModal(true);
                  }}
                  onCreateFolder={(name, parentId, projectId) => {
                    const nextFolders: ResearchExplorerFolder[] = [
                      ...explorerFolders,
                      {
                        id: `fld-${Date.now()}`,
                        name,
                        parentId,
                        projectId: projectId ?? null,
                        itemRefs: [],
                      },
                    ];
                    researchService
                      .saveExplorerFolders(nextFolders)
                      .catch(() => undefined);
                  }}
                  onRenameFolder={(folderId, nextName) => {
                    const nextFolders = explorerFolders.map(f =>
                      f.id === folderId ? { ...f, name: nextName } : f
                    );
                    researchService
                      .saveExplorerFolders(nextFolders)
                      .catch(() => undefined);
                  }}
                  onDeleteFolder={folderId => {
                    const nextFolders = explorerFolders.filter(
                      f => f.id !== folderId && f.parentId !== folderId
                    );
                    researchService
                      .saveExplorerFolders(nextFolders)
                      .catch(() => undefined);
                  }}
                  onRenameDocument={(doc, nextTitle) => {
                    researchService
                      .updateDocument({ id: doc.id, title: nextTitle })
                      .then(updated => {
                        if (activeDoc?.id === updated.id && content) {
                          setActiveDoc(updated);
                          setContent({ ...content, title: updated.title });
                        }
                      })
                      .catch(() => undefined);
                  }}
                  onDuplicateDocument={doc => {
                    researchService
                      .duplicateDocument(doc)
                      .then(dup => {
                        selectDocument(dup).catch(() => undefined);
                        setStatusMessage(`Duplicated "${doc.title}".`);
                      })
                      .catch(() => undefined);
                  }}
                  onDeleteDocument={doc => {
                    researchService
                      .deleteDocument(doc.id)
                      .then(() => {
                        if (activeDoc?.id === doc.id) {
                          setActiveDoc(null);
                          setContent(null);
                        }
                        setStatusMessage(`Deleted "${doc.title}".`);
                      })
                      .catch(() => undefined);
                  }}
                  onMoveDocumentToTarget={(docId, target) => {
                    const cleanedFolders = explorerFolders.map(f => ({
                      ...f,
                      itemRefs: f.itemRefs.filter(
                        r => !(r.kind === 'doc' && r.id === docId)
                      ),
                    }));
                    const updatedFolders = target.folderId
                      ? cleanedFolders.map(f =>
                          f.id === target.folderId
                            ? {
                                ...f,
                                itemRefs: [
                                  ...f.itemRefs,
                                  { kind: 'doc' as const, id: docId },
                                ],
                              }
                            : f
                        )
                      : cleanedFolders;
                    researchService
                      .saveExplorerFolders(updatedFolders)
                      .catch(() => undefined);
                    if (target.projectId !== undefined) {
                      researchService
                        .updateDocument({
                          id: docId,
                          projectId: target.projectId,
                        })
                        .catch(() => undefined);
                    }
                  }}
                  onImportFile={() => importInputRef.current?.click()}
                  onOpenNoteDoc={noteDocId => workbench.openDoc(noteDocId)}
                />
                <div
                  className={studioStyles.resizeDivider}
                  onMouseDown={e => startResize('left', e.clientX)}
                />
              </>
            ) : null}

            {/* 3. CENTER PANEL — PAPER EDITOR OR WORKSPACE TOOL VIEW */}
            <main className={studioStyles.centerArea}>
              {activeTab === 'editor' ? (
                <>
                  {activeDoc ? (
                    <PageModeRibbon
                      docId={activeDoc.docId}
                      docTitle={
                        content?.title ??
                        activeDoc.title ??
                        'Untitled Manuscript'
                      }
                      editorContainer={editorContainer}
                      isTwoCol={Boolean(
                        activeDoc.templateType ===
                          ResearchTemplateType.ieee_conference ||
                        activeDoc.templateType ===
                          ResearchTemplateType.ieee_journal ||
                        content?.formatting?.columnMode === 'two'
                      )}
                      onToggleTwoCol={twoCol => {
                        if (!activeDoc || !content) return;
                        const fmt =
                          content.formatting ??
                          getDefaultFormattingForTemplate(
                            activeDoc.templateType
                          );
                        handleContentChange({
                          ...content,
                          formatting: {
                            ...fmt,
                            columnMode: twoCol ? 'two' : 'single',
                          },
                        });
                      }}
                      isReadOnly={ribbonReadOnly}
                      canEdit
                      hideQuickControls
                      onToggleReadOnly={setRibbonReadOnly}
                      onOpenSidebarTab={tabId => {
                        if (tabId === 'outline') {
                          setLeftOpen(true);
                          return;
                        }
                        openRightSidebarTab('tools');
                      }}
                      onOpenDeepInsights={() => openRightSidebarTab('insights')}
                      onOpenWritingCoach={() => openRightSidebarTab('coach')}
                      onShare={() => {
                        const url = window.location.href;
                        navigator.clipboard
                          ?.writeText(url)
                          .catch(() => undefined);
                        setStatusMessage(
                          'Copied workspace manuscript link to clipboard.'
                        );
                      }}
                      fontFamily={ribbonFontFamily}
                      onFontFamilyChange={setRibbonFontFamily}
                      fontSizePx={ribbonFontSize}
                      onFontSizeChange={setRibbonFontSize}
                    />
                  ) : null}
                  <AcademicPaperCanvas
                    activeDoc={activeDoc}
                    content={content}
                    previewOpen={previewOpen}
                    previewSvg={previewSvg}
                    previewBusy={previewBusy}
                    undoCount={undoCount}
                    aiBusy={aiBusy}
                    aiSuggestion={aiSuggestion}
                    aiAssistantAnswer={aiAssistantAnswer}
                    fontFamily={ribbonFontFamily}
                    fontSizePx={ribbonFontSize}
                    onChangeContent={handleContentChange}
                    onEditorLoad={handleEditorLoad}
                    onSelectContext={setContextSelection}
                    onOpenFormatAutoModal={() => setShowFormatModal(true)}
                    onUndoFormatting={() => {
                      handleUndoFormatting().catch(() => undefined);
                    }}
                    onCreatePaperClick={() => setShowNewModal(true)}
                    onOpenCitePicker={() => setShowCiteModal(true)}
                    onRunAiImproveSelection={(action, text) => {
                      handleRunWritingAi(action, text).catch(() => undefined);
                    }}
                    onChallengeSelection={handleChallengeSelectionFromStudio}
                    onRunAssistantPrompt={p => {
                      handleRunAssistantPrompt(p).catch(() => undefined);
                    }}
                    onAcceptAiSuggestion={handleAcceptSuggestion}
                    onInsertAiAtCursor={txt => {
                      insertTextAtCursor(txt);
                      setStatusMessage('Inserted AI text at cursor.');
                    }}
                    onDismissAiSuggestion={() => setAiSuggestion(null)}
                    onDismissAiAnswer={() => setAiAssistantAnswer(null)}
                    onJumpReady={fn => {
                      jumpFnRef.current = fn;
                    }}
                  />
                  {studioDoc ? (
                    <PageWritingCoachOverlay
                      doc={studioDoc}
                      editorContainer={editorContainer}
                      onOpenSidebarCoach={() => openRightSidebarTab('coach')}
                    />
                  ) : null}
                </>
              ) : (
                <StudioWorkspaceViews
                  activeTab={activeTab}
                  activeDoc={activeDoc}
                  referenceBucket={referenceBucket}
                  onReturnToEditor={() => setActiveTab('editor')}
                  onInsertCitationIntoActiveDoc={citeKey => {
                    const marker = ` [@${citeKey}]`;
                    insertTextAtCursor(marker);
                    setStatusMessage(`Inserted [@${citeKey}] at cursor.`);
                  }}
                  onCreateFromTemplate={tpl => {
                    handleCreateFromTemplate(tpl).catch(() => undefined);
                  }}
                  onAppendTextToActiveDoc={(heading, body) => {
                    if (!content) return;
                    insertBlocksAtCursor([
                      {
                        flavour: 'affine:paragraph',
                        props: { type: 'h1', text: new Text(heading) },
                      },
                      {
                        flavour: 'affine:paragraph',
                        props: { text: new Text(body) },
                      },
                    ]);
                    syncFromBlockSuiteToState(content).catch(() => undefined);
                    setStatusMessage(`Inserted "${heading}" at cursor.`);
                  }}
                />
              )}
            </main>

            {/* 4. RIGHT SIDEBAR — CONTEXTUAL RESEARCH PAPER TOOLS */}
            {rightOpen ? (
              <>
                <div
                  className={studioStyles.resizeDivider}
                  onMouseDown={e => startResize('right', e.clientX)}
                />
                <ContextualToolsSidebar
                  width={rightWidth}
                  activeDoc={activeDoc}
                  studioDoc={studioDoc}
                  editorContainer={editorContainer}
                  requestedRightTab={requestedRightTab}
                  content={content}
                  contextSelection={contextSelection}
                  references={references}
                  validationIssues={validationIssues}
                  aiBusy={aiBusy}
                  aiSuggestion={aiSuggestion}
                  aiAssistantAnswer={aiAssistantAnswer}
                  onChangeContent={handleContentChange}
                  onChangeTemplate={nextTemplate => {
                    if (!activeDoc || !content) return;
                    const nextFmt =
                      getDefaultFormattingForTemplate(nextTemplate);
                    researchService
                      .updateDocument({
                        id: activeDoc.id,
                        templateType: nextTemplate,
                        structuredContent: {
                          ...content,
                          formatting: nextFmt,
                        } as any,
                      })
                      .then(updated => {
                        setActiveDoc(updated);
                        setContent({
                          ...content,
                          formatting: nextFmt,
                        });
                        setStatusMessage(
                          isIeeeLockedTemplate(nextTemplate)
                            ? 'Switched to Official IEEE Template (specs enforced).'
                            : `Switched template to ${nextTemplate.replace(/_/g, ' ')}.`
                        );
                      })
                      .catch(() => undefined);
                  }}
                  onChangeCitationStyle={nextStyle => {
                    if (!activeDoc) return;
                    researchService
                      .updateDocument({
                        id: activeDoc.id,
                        citationStyle: nextStyle,
                      })
                      .then(setActiveDoc)
                      .catch(() => undefined);
                  }}
                  onJumpToTarget={(area, secId) => {
                    setActiveTab('editor');
                    setTimeout(() => jumpFnRef.current?.(area, secId), 40);
                  }}
                  onInsertBlock={handleInsertBlock}
                  onOpenCiteModal={() => setShowCiteModal(true)}
                  onOpenQuickRefTool={mode => setQuickRefModal(mode)}
                  onRenumberBibliography={() => {
                    if (!activeDoc || !content) return;
                    const combined = content.sections
                      .map(s => `[[SEC:${s.id}]]\n${s.body}`)
                      .join('\n\n[[SEC_END]]\n\n');
                    researchService
                      .formatDocumentCitations(
                        combined,
                        activeDoc.citationStyle,
                        activeDoc.projectId ?? undefined
                      )
                      .then(res => {
                        const blocks = res.renumberedText.split(
                          '\n\n[[SEC_END]]\n\n'
                        );
                        const updatedSections = content.sections.map(
                          (s, idx) => {
                            const rawBlock = blocks[idx] ?? '';
                            const body = rawBlock
                              .replace(`[[SEC:${s.id}]]\n`, '')
                              .trim();
                            return { ...s, body: body || s.body };
                          }
                        );
                        handleContentChange({
                          ...content,
                          sections: updatedSections,
                          references:
                            res.formattedBibliography.length > 0
                              ? res.formattedBibliography
                              : content.references,
                        });
                        setStatusMessage(
                          `Renumbered ${res.citedOrder.length} citation(s) in ${res.style.toUpperCase()} format.`
                        );
                      })
                      .catch(() => undefined);
                  }}
                  onRunWritingAi={(action, txt) => {
                    handleRunWritingAi(action, txt).catch(() => undefined);
                  }}
                  onRunAssistantPrompt={p => {
                    handleRunAssistantPrompt(p).catch(() => undefined);
                  }}
                  onAcceptAiSuggestion={handleAcceptSuggestion}
                  onDismissAiSuggestion={() => setAiSuggestion(null)}
                  onInsertAtCursor={(heading, body) => {
                    if (!content) return;
                    insertBlocksAtCursor([
                      {
                        flavour: 'affine:paragraph',
                        props: { type: 'h2', text: new Text(heading) },
                      },
                      ...(body
                        ? [
                            {
                              flavour: 'affine:paragraph',
                              props: { text: new Text(body) },
                            },
                          ]
                        : []),
                    ]);
                    syncFromBlockSuiteToState(content).catch(() => undefined);
                    setStatusMessage(`Inserted "${heading}" at cursor.`);
                  }}
                  onStatusMessage={msg => setStatusMessage(msg)}
                  onOpenDeepInsights={() => openRightSidebarTab('insights')}
                  onOpenWritingDnaSettings={() =>
                    workspaceDialogService.open('setting', {
                      activeTab: 'writing-dna',
                    })
                  }
                  onExport={fmt => {
                    handleExport(fmt).catch(() => undefined);
                  }}
                />
              </>
            ) : null}
          </div>
        </div>

        {/* Hidden File Import Input (PDF or BibTeX) */}
        <input
          ref={importInputRef}
          type="file"
          accept=".pdf,.bib,.ris"
          style={{ display: 'none' }}
          onChange={e => {
            const input = e.target;
            const file = input.files?.[0];
            if (!file) return;
            (async () => {
              try {
                if (file.name.toLowerCase().endsWith('.pdf')) {
                  const paper = await researchService.uploadPaperPdf(file, {
                    projectId: activeDoc?.projectId ?? undefined,
                  });
                  setStatusMessage(`Imported PDF "${paper.title}" to Library.`);
                } else if (file.name.toLowerCase().endsWith('.bib')) {
                  const text = await file.text();
                  const refs = await researchService.importBibtex(
                    text,
                    activeDoc?.projectId ?? undefined
                  );
                  setStatusMessage(
                    `Imported ${refs.length} BibTeX references.`
                  );
                } else if (file.name.toLowerCase().endsWith('.ris')) {
                  const text = await file.text();
                  const refs = await researchService.importRis(
                    text,
                    activeDoc?.projectId ?? undefined
                  );
                  setStatusMessage(`Imported ${refs.length} RIS references.`);
                }
              } catch (err) {
                setError(
                  err instanceof Error ? err.message : 'File import failed'
                );
              } finally {
                input.value = '';
              }
            })().catch(() => undefined);
          }}
        />

        {/* New Manuscript Modal */}
        {showNewModal ? (
          <div
            className={styles.modalBackdrop}
            onClick={() => setShowNewModal(false)}
          >
            <form
              className={styles.modalCard}
              onClick={e => e.stopPropagation()}
              onSubmit={e => {
                handleCreatePaper(e).catch(() => undefined);
              }}
            >
              <h3 style={{ margin: 0 }}>Create Research Manuscript</h3>
              <label className={styles.formField}>
                Paper Title
                <input
                  className={styles.inputControl}
                  value={newTitle}
                  onChange={e => setNewTitle(e.target.value)}
                  placeholder="e.g. Machine Learning Approaches for Predictive Healthcare Systems"
                />
              </label>
              <label className={styles.formField}>
                Academic Template
                <select
                  className={styles.inputControl}
                  value={newTemplate}
                  onChange={e =>
                    setNewTemplate(e.target.value as ResearchTemplateType)
                  }
                >
                  {TEMPLATE_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.formField}>
                Research Project
                <select
                  className={styles.inputControl}
                  value={newProjectId}
                  onChange={e => setNewProjectId(e.target.value)}
                >
                  <option value="">Workspace Root (Standalone)</option>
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
                  onClick={() => setShowNewModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={saving}
                >
                  Create Paper
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {/* Document Settings Modal */}
        {showSettingsModal && activeDoc && content ? (
          <div
            className={styles.modalBackdrop}
            onClick={() => setShowSettingsModal(false)}
          >
            <div
              className={styles.modalCard}
              onClick={e => e.stopPropagation()}
            >
              <h3 style={{ margin: 0 }}>Document Settings</h3>
              <label className={styles.formField}>
                Manuscript Title
                <input
                  className={styles.inputControl}
                  value={content.title}
                  onChange={e =>
                    handleContentChange({ ...content, title: e.target.value })
                  }
                />
              </label>
              <label className={styles.formField}>
                Assigned Research Project
                <select
                  className={styles.inputControl}
                  value={activeDoc.projectId ?? ''}
                  onChange={e => {
                    const projectId = e.target.value || null;
                    researchService
                      .updateDocument({
                        id: activeDoc.id,
                        projectId,
                      })
                      .then(setActiveDoc)
                      .catch(err =>
                        setError(
                          err instanceof Error
                            ? err.message
                            : 'Failed to update project'
                        )
                      );
                  }}
                >
                  <option value="">Workspace Root (Standalone)</option>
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
                  onClick={() => setShowSettingsModal(false)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => {
                    handleSaveManuscript().catch(() => undefined);
                    setShowSettingsModal(false);
                  }}
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Format Document Automatically Modal */}
        {showFormatModal ? (
          <div
            className={styles.modalBackdrop}
            onClick={() => setShowFormatModal(false)}
          >
            <div
              className={styles.modalCard}
              style={{ maxWidth: 740 }}
              onClick={e => e.stopPropagation()}
            >
              <h3 style={{ margin: 0 }}>
                Format Document Automatically (IEEE Verification)
              </h3>
              <p className={styles.rowMeta}>
                Detects title, authors, abstract, keywords, and section headings
                without inventing missing information.
              </p>
              <textarea
                className={styles.textareaControl}
                style={{ minHeight: 130 }}
                value={rawPasteText}
                onChange={e => setRawPasteText(e.target.value)}
                placeholder="Paste unformatted paper text or click Detect Sections to analyze the active manuscript..."
              />
              <div className={styles.quickActionsRow}>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => {
                    handleAnalyzeFormatAsIeee().catch(() => undefined);
                  }}
                >
                  Detect Structure & Preview
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setShowFormatModal(false)}
                >
                  Close
                </button>
              </div>

              {formatPreview ? (
                <div className={styles.listStack}>
                  {formatPreview.warnings.map((w, idx) => (
                    <span key={idx} className={styles.badgeWarning}>
                      {w}
                    </span>
                  ))}
                  {formatPreview.missingSections.length > 0 ? (
                    <div className={styles.rowMeta}>
                      <strong>Missing Sections:</strong>{' '}
                      {formatPreview.missingSections.join(', ')}
                    </div>
                  ) : null}
                  <div className={styles.panelCard} style={{ padding: 10 }}>
                    <strong style={{ fontSize: 12 }}>
                      Detected Sections — Edit Role if Needed
                    </strong>
                    {(
                      (formatPreview.structuredContent as any).sections ?? []
                    ).map((s: AcademicSection, idx: number) => (
                      <div key={s.id} className={styles.quickActionsRow}>
                        <span className={styles.badge}>L{s.level}</span>
                        <input
                          className={styles.inputControl}
                          style={{ flex: 1 }}
                          value={formatRoles[idx] ?? s.heading}
                          onChange={e =>
                            setFormatRoles(prev => ({
                              ...prev,
                              [idx]: e.target.value,
                            }))
                          }
                        />
                      </div>
                    ))}
                  </div>
                  <div className={styles.panelHeader}>
                    <span className={styles.rowMeta}>
                      Creates an automatic Undo snapshot before applying.
                    </span>
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      disabled={saving}
                      onClick={() => {
                        handleConfirmApplyIeee().catch(() => undefined);
                      }}
                    >
                      Apply IEEE Template
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Insert Citation Modal */}
        {showCiteModal && content ? (
          <div
            className={styles.modalBackdrop}
            onClick={() => setShowCiteModal(false)}
          >
            <div
              className={styles.modalCard}
              style={{ maxWidth: 620 }}
              onClick={e => e.stopPropagation()}
            >
              <h3 style={{ margin: 0 }}>
                Insert Citation from Reference Manager
              </h3>
              <label className={styles.formField}>
                Target Section
                <select
                  className={styles.inputControl}
                  value={citeTargetSectionIdx}
                  onChange={e =>
                    setCiteTargetSectionIdx(Number(e.target.value))
                  }
                >
                  {content.sections.map((s, idx) => (
                    <option key={s.id} value={idx}>
                      {s.heading}
                    </option>
                  ))}
                </select>
              </label>
              <input
                className={styles.inputControl}
                placeholder="Search workspace references..."
                value={citeSearch}
                onChange={e => setCiteSearch(e.target.value)}
              />
              <div
                className={styles.listStack}
                style={{ maxHeight: 260, overflowY: 'auto' }}
              >
                {references
                  .filter(r => {
                    const q = citeSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      r.title.toLowerCase().includes(q) ||
                      r.citeKey.toLowerCase().includes(q)
                    );
                  })
                  .map(refItem => (
                    <div key={refItem.id} className={styles.listRow}>
                      <div className={styles.rowMain}>
                        <span className={styles.rowTitle}>{refItem.title}</span>
                        <span className={styles.rowMeta}>
                          [@{refItem.citeKey}] ·{' '}
                          {refItem.publicationYear ?? 'n.d.'}
                        </span>
                      </div>
                      <button
                        type="button"
                        className={styles.primaryBtn}
                        onClick={() => {
                          const marker = ` [@${refItem.citeKey}]`;
                          insertTextAtCursor(marker);
                          setStatusMessage(
                            `Inserted [@${refItem.citeKey}] at cursor.`
                          );
                          setShowCiteModal(false);
                        }}
                      >
                        Insert at Cursor
                      </button>
                    </div>
                  ))}
              </div>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setShowCiteModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        ) : null}

        {/* Quick Reference Add / DOI / BibTeX / RIS Modal */}
        {quickRefModal !== 'none' ? (
          <div
            className={styles.modalBackdrop}
            onClick={() => setQuickRefModal('none')}
          >
            <div
              className={styles.modalCard}
              onClick={e => e.stopPropagation()}
            >
              <h3 style={{ margin: 0 }}>
                {quickRefModal === 'manual'
                  ? 'Add Reference'
                  : quickRefModal === 'doi'
                    ? 'Import Reference via DOI'
                    : quickRefModal === 'bibtex'
                      ? 'Import BibTeX'
                      : 'Import RIS'}
              </h3>
              {quickRefModal === 'manual' ? (
                <>
                  <input
                    className={styles.inputControl}
                    placeholder="Paper title *"
                    value={quickRefManual.title}
                    onChange={e =>
                      setQuickRefManual(p => ({ ...p, title: e.target.value }))
                    }
                  />
                  <input
                    className={styles.inputControl}
                    placeholder="Authors (comma-separated)"
                    value={quickRefManual.authors}
                    onChange={e =>
                      setQuickRefManual(p => ({
                        ...p,
                        authors: e.target.value,
                      }))
                    }
                  />
                  <input
                    className={styles.inputControl}
                    placeholder="Venue / Journal / Conference"
                    value={quickRefManual.publication}
                    onChange={e =>
                      setQuickRefManual(p => ({
                        ...p,
                        publication: e.target.value,
                      }))
                    }
                  />
                  <div className={studioStyles.compactGrid2}>
                    <input
                      className={styles.inputControl}
                      placeholder="Year (e.g. 2025)"
                      value={quickRefManual.year}
                      onChange={e =>
                        setQuickRefManual(p => ({ ...p, year: e.target.value }))
                      }
                    />
                    <input
                      className={styles.inputControl}
                      placeholder="DOI"
                      value={quickRefManual.doi}
                      onChange={e =>
                        setQuickRefManual(p => ({ ...p, doi: e.target.value }))
                      }
                    />
                  </div>
                </>
              ) : quickRefModal === 'doi' ? (
                <input
                  className={styles.inputControl}
                  placeholder="Enter DOI (e.g. 10.1109/CVPR.2016.90)"
                  value={quickRefText}
                  onChange={e => setQuickRefText(e.target.value)}
                />
              ) : (
                <textarea
                  className={styles.textareaControl}
                  style={{ minHeight: 140 }}
                  placeholder={
                    quickRefModal === 'bibtex'
                      ? '@article{key2025, ...}'
                      : 'TY  - JOUR\nTI  - ...'
                  }
                  value={quickRefText}
                  onChange={e => setQuickRefText(e.target.value)}
                />
              )}
              <div className={styles.panelHeader}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setQuickRefModal('none')}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => {
                    (async () => {
                      try {
                        if (quickRefModal === 'manual') {
                          if (!quickRefManual.title.trim()) return;
                          await researchService.createReference({
                            title: quickRefManual.title.trim(),
                            authors: quickRefManual.authors
                              .split(',')
                              .map(s => s.trim())
                              .filter(Boolean),
                            publicationYear: quickRefManual.year
                              ? Number(quickRefManual.year)
                              : undefined,
                            publication:
                              quickRefManual.publication || undefined,
                            doi: quickRefManual.doi || undefined,
                            projectId: activeDoc?.projectId ?? undefined,
                            citationStyle:
                              activeDoc?.citationStyle ??
                              CitationStyleType.ieee,
                          });
                          setStatusMessage('Reference added.');
                        } else if (quickRefModal === 'doi') {
                          await researchService.importReferenceByDoi(
                            quickRefText.trim(),
                            activeDoc?.projectId ?? undefined,
                            activeDoc?.citationStyle ?? CitationStyleType.ieee
                          );
                          setStatusMessage('Imported reference from DOI.');
                        } else if (quickRefModal === 'bibtex') {
                          const imported = await researchService.importBibtex(
                            quickRefText,
                            activeDoc?.projectId ?? undefined
                          );
                          setStatusMessage(
                            `Imported ${imported.length} BibTeX reference(s).`
                          );
                        } else if (quickRefModal === 'ris') {
                          const imported = await researchService.importRis(
                            quickRefText,
                            activeDoc?.projectId ?? undefined
                          );
                          setStatusMessage(
                            `Imported ${imported.length} RIS reference(s).`
                          );
                        }
                        setQuickRefText('');
                        setQuickRefManual({
                          title: '',
                          authors: '',
                          year: '',
                          publication: '',
                          doi: '',
                        });
                        setQuickRefModal('none');
                      } catch (err) {
                        setError(
                          err instanceof Error
                            ? err.message
                            : 'Reference action failed'
                        );
                      }
                    })().catch(() => undefined);
                  }}
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        ) : null}
        <DevilAdvocateDrawer
          open={devilAdvocate.open}
          anchor={devilAdvocate.anchor}
          loading={devilAdvocate.loading}
          error={devilAdvocate.error}
          analysis={devilAdvocate.analysis}
          onClose={devilAdvocate.close}
          onRetry={devilAdvocate.retry}
          onReplaceSelection={devilAdvocate.replaceSelection}
        />
      </ViewBody>
    </>
  );
};

export const Component = AcademicWritingStudioPage;
