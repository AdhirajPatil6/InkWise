import { Scrollable } from '@affine/component';
import { PageDetailLoading } from '@affine/component/page-detail-skeleton';
import { AIAppEvents, type AIChatParams } from '@affine/core/blocksuite/ai';
import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import { EditorOutlineViewer } from '@affine/core/blocksuite/outline-viewer';
import { AffineErrorBoundary } from '@affine/core/components/affine/affine-error-boundary';
// import { PageAIOnboarding } from '@affine/core/components/affine/ai-onboarding';
import { GlobalPageHistoryModal } from '@affine/core/components/affine/page-history-modal';
import { CommentSidebar } from '@affine/core/components/comment/sidebar';
import { useGuard } from '@affine/core/components/guard';
import { useAppSettingHelper } from '@affine/core/components/hooks/affine/use-app-setting-helper';
import { useEnableAI } from '@affine/core/components/hooks/affine/use-enable-ai';
import { useRegisterBlocksuiteEditorCommands } from '@affine/core/components/hooks/affine/use-register-blocksuite-editor-commands';
import { useActiveBlocksuiteEditor } from '@affine/core/components/hooks/use-block-suite-editor';
import { IdeaGardenOverlayHost } from '@affine/core/components/idea-garden';
import { PageDetailEditor } from '@affine/core/components/page-detail-editor';
import { WorkspacePropertySidebar } from '@affine/core/components/properties/sidebar';
import { TrashPageFooter } from '@affine/core/components/pure/trash-page-footer';
import { TopTip } from '@affine/core/components/top-tip';
import { ServerService } from '@affine/core/modules/cloud';
import { DocService } from '@affine/core/modules/doc';
import { EditorService } from '@affine/core/modules/editor';
import { FeatureFlagService } from '@affine/core/modules/feature-flag';
import { GlobalContextService } from '@affine/core/modules/global-context';
import { JournalService } from '@affine/core/modules/journal';
import { PeekViewService } from '@affine/core/modules/peek-view';
import { RecentDocsService } from '@affine/core/modules/quicksearch';
import {
  type AcademicDocumentContent,
  buildDefaultStyleCustomization,
  computePageLayoutCssVars,
  computeParagraphCssVars,
  computeTypographyCssVars,
  isIeeeLockedTemplate,
  ResearchService,
  resolveAcademicProfile,
} from '@affine/core/modules/research';
import {
  useIsActiveView,
  ViewBody,
  ViewHeader,
  ViewService,
  ViewSidebarTab,
  WorkbenchService,
} from '@affine/core/modules/workbench';
import { WorkspaceService } from '@affine/core/modules/workspace';
import { isNewTabTrigger } from '@affine/core/utils';
import { ServerFeature } from '@affine/graphql';
import track from '@affine/track';
import { DisposableGroup } from '@blocksuite/affine/global/disposable';
import { RefNodeSlotsProvider } from '@blocksuite/affine/inlines/reference';
import { focusBlockEnd } from '@blocksuite/affine/shared/commands';
import { getLastNoteBlock } from '@blocksuite/affine/shared/utils';
import {
  AiIcon,
  ChartPanelIcon,
  CommentIcon,
  ExperimentIcon,
  ExportIcon,
  FrameIcon,
  PropertyIcon,
  TocIcon,
  TodayIcon,
} from '@blocksuite/icons/rc';
import {
  FrameworkScope,
  useLiveData,
  useService,
  useServices,
} from '@toeverything/infra';
import clsx from 'clsx';
import { nanoid } from 'nanoid';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { Subscription } from 'rxjs';

import { PageNotFound } from '../../404';
import { DevilAdvocateDrawer } from '../research/components/devil-advocate-drawer';
import {
  PageModeResearchSidebar,
  type PageModeResearchToolTab,
} from '../research/components/page-mode-research-sidebar';
import {
  PageModeRibbon,
  type PageModeSidebarTab,
} from '../research/components/page-mode-ribbon';
import { PageWritingCoachOverlay } from '../research/components/page-writing-coach-overlay';
import { useDevilAdvocateController } from '../research/components/use-devil-advocate';
import * as styles from './detail-page.css';
import { DetailPageHeader } from './detail-page-header';
import { DetailPageWrapper } from './detail-page-wrapper';
import { EditorAdapterPanel } from './tabs/adapter';
import { EditorAnalyticsPanel } from './tabs/analytics';
import { EditorChatPanel } from './tabs/chat';
import { EditorFramePanel } from './tabs/frame';
import { EditorJournalPanel } from './tabs/journal';
import { EditorOutlinePanel } from './tabs/outline';

const DetailPageImpl = memo(function DetailPageImpl() {
  const {
    workbenchService,
    viewService,
    editorService,
    docService,
    workspaceService,
    globalContextService,
  } = useServices({
    WorkbenchService,
    ViewService,
    EditorService,
    DocService,
    WorkspaceService,
    GlobalContextService,
  });
  const workbench = workbenchService.workbench;
  const editor = editorService.editor;
  const view = viewService.view;
  const workspace = workspaceService.workspace;
  const globalContext = globalContextService.globalContext;
  const doc = docService.doc;

  const mode = useLiveData(editor.mode$);
  const activeSidebarTab = useLiveData(view.activeSidebarTab$);

  const isInTrash = useLiveData(doc.meta$.map(meta => meta.trash));
  const editorContainer = useLiveData(editor.editorContainer$);

  const isSideBarOpen = useLiveData(workbench.sidebarOpen$);
  const { appSettings } = useAppSettingHelper();

  const peekView = useService(PeekViewService).peekView;

  const isActiveView = useIsActiveView();
  // TODO(@eyhn): remove jotai here
  const [_, setActiveBlockSuiteEditor] = useActiveBlocksuiteEditor();

  const enableAI = useEnableAI();

  const featureFlagService = useService(FeatureFlagService);
  const enableAdapterPanel = useLiveData(
    featureFlagService.flags.enable_adapter_panel.$
  );
  const enableViewAnalyticsPanel = useLiveData(
    featureFlagService.flags.enable_view_analytics_panel.$
  );

  const serverService = useService(ServerService);
  const serverConfig = useLiveData(serverService.server.config$);

  // comment may not be supported by the server
  const enableComment =
    workspace.flavour !== 'local' &&
    serverConfig.features.includes(ServerFeature.Comment);

  useEffect(() => {
    if (isActiveView) {
      setActiveBlockSuiteEditor(editorContainer);
    }
  }, [editorContainer, isActiveView, setActiveBlockSuiteEditor]);

  useEffect(() => {
    const disposables: Subscription[] = [];
    const openHandler = (params: AIChatParams | null) => {
      if (!params) {
        return;
      }
      workbench.openSidebar();
      view.activeSidebarTab('chat');
    };
    disposables.push(AIAppEvents.requestOpenWithChat.subscribe(openHandler));
    disposables.push(AIAppEvents.requestSendWithChat.subscribe(openHandler));
    return () => disposables.forEach(d => d.unsubscribe());
  }, [activeSidebarTab, view, workbench]);

  useEffect(() => {
    if (isActiveView) {
      globalContext.docId.set(doc.id);
      globalContext.isDoc.set(true);

      return () => {
        globalContext.docId.set(null);
        globalContext.isDoc.set(false);
      };
    }
    return;
  }, [doc, globalContext, isActiveView]);

  useEffect(() => {
    if (isActiveView) {
      globalContext.docMode.set(mode);

      return () => {
        globalContext.docMode.set(null);
      };
    }
    return;
  }, [doc, globalContext, isActiveView, mode]);

  useEffect(() => {
    if (isActiveView) {
      globalContext.isTrashDoc.set(!!isInTrash);

      return () => {
        globalContext.isTrashDoc.set(null);
      };
    }
    return;
  }, [globalContext, isActiveView, isInTrash]);

  useRegisterBlocksuiteEditorCommands(editor, isActiveView);

  const journalService = useService(JournalService);
  const isJournal = !!useLiveData(journalService.journalDate$(doc.id));

  const onLoad = useCallback(
    (editorContainer: AffineEditorContainer) => {
      const std = editorContainer.std;
      const disposable = new DisposableGroup();

      // Check if journal and handle accordingly to set focus on input block.
      if (isJournal) {
        const rafId = requestAnimationFrame(() => {
          try {
            if (!editorContainer.isConnected) return;
            const page = editorContainer.page;
            const note = getLastNoteBlock(page);
            const std = editorContainer.std;
            if (note) {
              const lastBlock = note.lastChild();
              if (lastBlock) {
                const focusBlock = std.view.getBlock(lastBlock.id) ?? undefined;
                std.command.exec(focusBlockEnd, { focusBlock, force: true });
                return;
              }
            }
            std.command.exec(focusBlockEnd, { force: true });
          } catch (error) {
            console.error('Failed to focus journal body', error);
          }
        });
        disposable.add(() => cancelAnimationFrame(rafId));
      }
      if (std) {
        const refNodeSlots = std.getOptional(RefNodeSlotsProvider);
        if (refNodeSlots) {
          disposable.add(
            // the event should not be emitted by AffineReference
            refNodeSlots.docLinkClicked.subscribe(
              ({ pageId, params, openMode, event, host }) => {
                if (host !== editorContainer.host) {
                  return;
                }
                openMode ??=
                  event && isNewTabTrigger(event)
                    ? 'open-in-new-tab'
                    : 'open-in-active-view';

                if (openMode === 'open-in-new-view') {
                  track.doc.editor.toolbar.openInSplitView();
                } else if (openMode === 'open-in-center-peek') {
                  track.doc.editor.toolbar.openInPeekView();
                } else if (openMode === 'open-in-new-tab') {
                  track.doc.editor.toolbar.openInNewTab();
                }

                if (openMode !== 'open-in-center-peek') {
                  const at = (() => {
                    if (openMode === 'open-in-active-view') {
                      return 'active';
                    }
                    // split view is only supported on electron
                    if (openMode === 'open-in-new-view') {
                      return BUILD_CONFIG.isElectron ? 'tail' : 'new-tab';
                    }
                    if (openMode === 'open-in-new-tab') {
                      return 'new-tab';
                    }
                    return 'active';
                  })();
                  workbench.openDoc(
                    {
                      docId: pageId,
                      mode: params?.mode,
                      blockIds: params?.blockIds,
                      elementIds: params?.elementIds,
                      refreshKey: nanoid(),
                    },
                    {
                      at: at,
                      show: true,
                    }
                  );
                } else {
                  peekView
                    .open({
                      docRef: {
                        docId: pageId,
                      },
                      ...params,
                    })
                    .catch(console.error);
                }
              }
            )
          );
        }
      }

      const unbind = editor.bindEditorContainer(
        editorContainer,
        (editorContainer as any).docTitle, // set from proxy
        scrollViewportRef.current
      );

      return () => {
        unbind();
        disposable.dispose();
      };
    },
    [editor, workbench, peekView, isJournal]
  );

  const [hasScrollTop, setHasScrollTop] = useState(false);

  const openOutlinePanel = useCallback(() => {
    workbench.openSidebar();
    view.activeSidebarTab('outline');
  }, [workbench, view]);

  const scrollViewportRef = useRef<HTMLDivElement | null>(null);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const scrollTop = e.currentTarget.scrollTop;

    const hasScrollTop = scrollTop > 0;
    setHasScrollTop(hasScrollTop);
  }, []);

  const [dragging, setDragging] = useState(false);
  const researchService = useService(ResearchService);
  const researchDocs = useLiveData(researchService.documents$);
  const activeResearchDoc = researchDocs.find(
    d => d.docId === doc.id || d.id === doc.id
  );
  const [ieeeTwoCol, setIeeeTwoCol] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`inkwise:page-two-col:${doc.id}`) === 'true';
    } catch {
      return false;
    }
  });
  const [ribbonReadOnly, setRibbonReadOnly] = useState(false);
  const [ribbonFontFamily, setRibbonFontFamily] = useState('inherit');
  const [ribbonFontSize, setRibbonFontSize] = useState('inherit');
  const [researchTabRequest, setResearchTabRequest] = useState<{
    tab: PageModeResearchToolTab;
    seq: number;
  } | null>(null);

  // Ensure research documents list is loaded and auto-enable 2-col for IEEE papers
  useEffect(() => {
    if (researchDocs.length === 0) {
      void researchService.listDocuments().catch(() => undefined);
    }
  }, [researchDocs.length, researchService]);

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(`inkwise:page-two-col:${doc.id}`);
    } catch {
      saved = null;
    }
    if (saved === 'true' || saved === 'false') {
      setIeeeTwoCol(saved === 'true');
      return;
    }
    if (activeResearchDoc) {
      const sc = activeResearchDoc.structuredContent as unknown as
        | AcademicDocumentContent
        | undefined;
      setIeeeTwoCol(
        isIeeeLockedTemplate(activeResearchDoc.templateType) ||
          sc?.formatting?.columnMode === 'two'
      );
    } else {
      setIeeeTwoCol(false);
    }
  }, [activeResearchDoc, doc.id]);

  const handleToggleTwoCol = useCallback(
    (next: boolean) => {
      setIeeeTwoCol(next);
      try {
        localStorage.setItem(`inkwise:page-two-col:${doc.id}`, String(next));
      } catch {
        // ignore storage errors
      }
      if (activeResearchDoc) {
        const sc = (activeResearchDoc.structuredContent ??
          {}) as unknown as AcademicDocumentContent;
        void researchService
          .updateDocument({
            id: activeResearchDoc.id,
            structuredContent: {
              ...sc,
              formatting: {
                ...sc.formatting,
                columnMode: next ? 'two' : 'one',
              },
            } as any,
          })
          .catch(() => undefined);
      }
    },
    [activeResearchDoc, doc.id, researchService]
  );

  const canEdit = useGuard('Doc_Update', doc.id);

  const readonly = !canEdit || isInTrash || ribbonReadOnly;

  const devilAdvocate = useDevilAdvocateController({
    docId: doc.id,
    isActive: isActiveView,
    getBlockSuiteDoc: () => doc.blockSuiteDoc,
  });

  const activeSc = activeResearchDoc?.structuredContent as unknown as
    | AcademicDocumentContent
    | undefined;
  const activeProfile = resolveAcademicProfile(
    activeSc?.academicStyle?.formatId,
    activeResearchDoc?.templateType,
    activeResearchDoc?.citationStyle
  );
  const activeAcademicStyle = activeSc?.academicStyle
    ? {
        ...buildDefaultStyleCustomization(activeProfile),
        ...activeSc.academicStyle,
      }
    : buildDefaultStyleCustomization(activeProfile);
  const liveAcademicVars: Record<string, string> = activeResearchDoc
    ? {
        ...computeTypographyCssVars(activeAcademicStyle),
        ...computePageLayoutCssVars({
          ...activeAcademicStyle,
          columnCount: ieeeTwoCol
            ? (Math.max(2, activeAcademicStyle.columnCount) as 1 | 2 | 3)
            : 1,
        }),
        ...computeParagraphCssVars(activeAcademicStyle),
      }
    : {};

  const openSidebarTab = useCallback(
    (tabId: PageModeSidebarTab) => {
      workbench.openSidebar();
      view.activeSidebarTab(tabId);
    },
    [workbench, view]
  );

  const handleOpenDeepInsights = useCallback(() => {
    workbench.openSidebar();
    view.activeSidebarTab('research');
    setResearchTabRequest(prev => ({
      tab: 'insights',
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, [workbench, view]);

  const handleOpenWritingCoach = useCallback(() => {
    workbench.openSidebar();
    view.activeSidebarTab('research');
    setResearchTabRequest(prev => ({
      tab: 'writing-coach',
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, [workbench, view]);

  return (
    <FrameworkScope scope={editor.scope}>
      <ViewHeader>
        <DetailPageHeader
          page={doc.blockSuiteDoc}
          workspace={workspace}
          onDragging={setDragging}
        />
      </ViewHeader>
      <ViewBody>
        <div
          className={styles.mainContainer}
          data-dynamic-top-border={BUILD_CONFIG.isElectron}
          data-has-scroll-top={hasScrollTop}
        >
          {mode === 'page' ? (
            <PageModeRibbon
              docId={doc.id}
              docTitle={doc.title$.value ?? ''}
              editorContainer={editorContainer}
              isTwoCol={ieeeTwoCol}
              onToggleTwoCol={handleToggleTwoCol}
              isReadOnly={readonly}
              canEdit={Boolean(canEdit && !isInTrash)}
              onToggleReadOnly={setRibbonReadOnly}
              onOpenSidebarTab={openSidebarTab}
              onOpenDeepInsights={handleOpenDeepInsights}
              onOpenWritingCoach={handleOpenWritingCoach}
              fontFamily={ribbonFontFamily}
              onFontFamilyChange={setRibbonFontFamily}
              fontSizePx={ribbonFontSize}
              onFontSizeChange={setRibbonFontSize}
            />
          ) : null}
          {/* Add a key to force rerender when page changed, to avoid error boundary persisting. */}
          <AffineErrorBoundary key={doc.id}>
            <TopTip pageId={doc.id} workspace={workspace} />
            <Scrollable.Root>
              <Scrollable.Viewport
                onScroll={handleScroll}
                ref={scrollViewportRef}
                data-dragging={dragging}
                data-academic-format={
                  mode === 'page' && activeResearchDoc
                    ? activeProfile.id
                    : undefined
                }
                data-ieee-two-col={
                  mode === 'page' && ieeeTwoCol ? 'true' : undefined
                }
                style={{
                  ...(liveAcademicVars as React.CSSProperties),
                  fontFamily:
                    ribbonFontFamily !== 'inherit'
                      ? ribbonFontFamily
                      : liveAcademicVars['--inkwise-font-family'],
                  fontSize:
                    ribbonFontSize !== 'inherit'
                      ? ribbonFontSize
                      : liveAcademicVars['--inkwise-font-size'],
                }}
                className={clsx(
                  'affine-page-viewport',
                  styles.affineDocViewport,
                  styles.editorContainer,
                  { [styles.pageModeViewportContentBox]: mode === 'page' }
                )}
              >
                <PageDetailEditor onLoad={onLoad} readonly={readonly} />
              </Scrollable.Viewport>
              <Scrollable.Scrollbar
                className={clsx({
                  [styles.scrollbar]: !appSettings.clientBorder,
                })}
              />
            </Scrollable.Root>
            <EditorOutlineViewer
              editor={editorContainer?.host ?? null}
              show={mode === 'page' && !isSideBarOpen}
              openOutlinePanel={openOutlinePanel}
            />
          </AffineErrorBoundary>
          {isInTrash ? <TrashPageFooter /> : null}
          {mode === 'page' && editorContainer && !isInTrash ? (
            <PageWritingCoachOverlay
              doc={doc}
              editorContainer={editorContainer}
              onOpenSidebarCoach={handleOpenWritingCoach}
            />
          ) : null}
          {mode === 'edgeless' && editorContainer && !isInTrash ? (
            <IdeaGardenOverlayHost
              doc={doc}
              editorContainer={editorContainer}
            />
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
        </div>
      </ViewBody>

      {enableAI && (
        <ViewSidebarTab
          tabId="chat"
          icon={<AiIcon />}
          unmountOnInactive={false}
        >
          <EditorChatPanel editor={editorContainer} doc={doc.blockSuiteDoc} />
        </ViewSidebarTab>
      )}

      <ViewSidebarTab
        tabId="research"
        icon={<ExperimentIcon />}
        unmountOnInactive={false}
      >
        <PageModeResearchSidebar
          doc={doc}
          docId={doc.id}
          docTitle={doc.title$.value ?? ''}
          editorContainer={editorContainer}
          isTwoCol={ieeeTwoCol}
          onToggleTwoCol={handleToggleTwoCol}
          requestedTab={researchTabRequest}
        />
      </ViewSidebarTab>

      <ViewSidebarTab tabId="properties" icon={<PropertyIcon />}>
        <Scrollable.Root className={styles.sidebarScrollArea}>
          <Scrollable.Viewport>
            <WorkspacePropertySidebar />
          </Scrollable.Viewport>
          <Scrollable.Scrollbar />
        </Scrollable.Root>
      </ViewSidebarTab>

      <ViewSidebarTab tabId="journal" icon={<TodayIcon />}>
        <Scrollable.Root className={styles.sidebarScrollArea}>
          <Scrollable.Viewport>
            <EditorJournalPanel />
          </Scrollable.Viewport>
          <Scrollable.Scrollbar />
        </Scrollable.Root>
      </ViewSidebarTab>

      <ViewSidebarTab tabId="outline" icon={<TocIcon />}>
        <Scrollable.Root className={styles.sidebarScrollArea}>
          <Scrollable.Viewport>
            <EditorOutlinePanel editor={editorContainer?.host ?? null} />
          </Scrollable.Viewport>
          <Scrollable.Scrollbar />
        </Scrollable.Root>
      </ViewSidebarTab>

      <ViewSidebarTab tabId="frame" icon={<FrameIcon />}>
        <Scrollable.Root className={styles.sidebarScrollArea}>
          <Scrollable.Viewport>
            <EditorFramePanel editor={editorContainer?.host ?? null} />
          </Scrollable.Viewport>
          <Scrollable.Scrollbar />
        </Scrollable.Root>
      </ViewSidebarTab>

      {enableAdapterPanel && (
        <ViewSidebarTab tabId="adapter" icon={<ExportIcon />}>
          <Scrollable.Root className={styles.sidebarScrollArea}>
            <Scrollable.Viewport>
              <EditorAdapterPanel host={editorContainer?.host ?? null} />
            </Scrollable.Viewport>
          </Scrollable.Root>
        </ViewSidebarTab>
      )}

      {workspace.flavour !== 'local' && enableComment && (
        <ViewSidebarTab tabId="comment" icon={<CommentIcon />}>
          <Scrollable.Root className={styles.sidebarScrollArea}>
            <Scrollable.Viewport>
              <CommentSidebar />
            </Scrollable.Viewport>
            <Scrollable.Scrollbar />
          </Scrollable.Root>
        </ViewSidebarTab>
      )}

      {workspace.flavour === 'affine-cloud' && enableViewAnalyticsPanel && (
        <ViewSidebarTab tabId="analytics" icon={<ChartPanelIcon />}>
          <Scrollable.Root className={styles.sidebarScrollArea}>
            <Scrollable.Viewport>
              <EditorAnalyticsPanel workspaceId={workspace.id} docId={doc.id} />
            </Scrollable.Viewport>
            <Scrollable.Scrollbar />
          </Scrollable.Root>
        </ViewSidebarTab>
      )}

      <GlobalPageHistoryModal />
      {/* FIXME: wait for better ai, <PageAIOnboarding /> */}
    </FrameworkScope>
  );
});

export const Component = () => {
  const params = useParams();
  const recentPages = useService(RecentDocsService);

  useEffect(() => {
    if (params.pageId) {
      const pageId = params.pageId;
      localStorage.setItem('last_page_id', pageId);

      recentPages.addRecentDoc(pageId);
    }
  }, [params, recentPages]);

  const pageId = params.pageId;
  const canAccess = useGuard('Doc_Read', pageId ?? '');

  return pageId ? (
    <DetailPageWrapper
      pageId={pageId}
      canAccess={canAccess}
      skeleton={<PageDetailLoading />}
      notFound={<PageNotFound noPermission />}
    >
      <DetailPageImpl />
    </DetailPageWrapper>
  ) : null;
};
