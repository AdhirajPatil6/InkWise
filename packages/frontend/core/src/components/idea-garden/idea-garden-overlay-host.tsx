import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import type { Doc } from '@affine/core/modules/doc';
import { IdeaIntelligenceService } from '@affine/core/modules/idea-intelligence';
import { KnowledgeGapService } from '@affine/core/modules/knowledge-gap';
import { GfxControllerIdentifier } from '@blocksuite/std/gfx';
import {
  useLiveData,
  useService,
  useServiceOptional,
} from '@toeverything/infra';
import { useEffect, useState } from 'react';

import { ClusterInsightsPanel } from './cluster-insights-panel';
import { DiscoveryModeDrawer } from './discovery-mode-drawer';
import { EdgelessIdeaGardenLayer } from './edgeless-idea-garden-layer';
import { FocusView } from './focus-view';
import { GardenMinimapAndControls } from './garden-minimap-and-controls';
import { IdeaGardenToolbar } from './idea-garden-toolbar';
import { IdeaSelectionContextBar } from './idea-selection-context-bar';
import { KnowledgeGapMapLayer } from './knowledge-gap-map-layer';
import { KnowledgeGapPanel } from './knowledge-gap-panel';
import { LibraryView } from './library-view';

export interface IdeaGardenOverlayHostProps {
  doc: Doc;
  editorContainer: AffineEditorContainer;
}

export const IdeaGardenOverlayHost = ({
  doc,
  editorContainer,
}: IdeaGardenOverlayHostProps) => {
  const intelligence = useService(IdeaIntelligenceService);
  const gapService = useServiceOptional(KnowledgeGapService);
  const snapshot = useLiveData(intelligence.getSnapshot$(doc.id));
  const gapSnapshot = useLiveData(
    gapService ? gapService.getSnapshot$(doc.id) : undefined
  );

  const [gapPanelOpen, setGapPanelOpen] = useState(false);
  const [focusedGapItem, setFocusedGapItem] = useState<{
    tab: 'coverage' | 'contradictions' | 'questions';
    itemId: string;
  } | null>(null);

  useEffect(() => {
    intelligence.initializeDoc(doc).catch(console.error);
    const detach = intelligence.attachAutoWatcher(doc);
    const handleCreateIdea = (evt: Event) => {
      const detail = (evt as CustomEvent<{ title?: string; text?: string }>)
        .detail;
      const title = detail?.title?.trim() || 'Captured Idea';
      const body = detail?.text?.trim() || '';
      if (!title && !body) return;
      const gfx = editorContainer.std?.get(GfxControllerIdentifier);
      intelligence.createIdeaFromSuggestion(doc, {
        title,
        description: body,
        relatedNodeIds: gfx?.selection.selectedIds ?? [],
      });
    };
    window.addEventListener(
      'inkwise:create-idea-from-selection',
      handleCreateIdea
    );
    return () => {
      detach();
      window.removeEventListener(
        'inkwise:create-idea-from-selection',
        handleCreateIdea
      );
    };
  }, [doc, editorContainer, intelligence]);

  const selectedCluster = snapshot.selectedClusterId
    ? (snapshot.clusters.find(c => c.id === snapshot.selectedClusterId) ?? null)
    : null;

  const selectedNode = snapshot.selectedNodeId
    ? (snapshot.nodes.find(n => n.id === snapshot.selectedNodeId) ?? null)
    : null;

  const gapCount = gapSnapshot
    ? gapSnapshot.facetGaps.length + gapSnapshot.contradictions.length
    : 0;

  return (
    <>
      {snapshot.activeView === 'galaxy' && (
        <>
          <EdgelessIdeaGardenLayer
            doc={doc}
            editorContainer={editorContainer}
            snapshot={snapshot}
          />
          {gapService && gapSnapshot && (
            <KnowledgeGapMapLayer
              editorContainer={editorContainer}
              gardenSnapshot={snapshot}
              gapSnapshot={gapSnapshot}
              onSelectGapItem={(tab, itemId) => {
                setFocusedGapItem({ tab, itemId });
                setGapPanelOpen(true);
              }}
            />
          )}
          <GardenMinimapAndControls
            editorContainer={editorContainer}
            snapshot={snapshot}
          />
        </>
      )}

      {snapshot.activeView === 'library' && (
        <LibraryView
          doc={doc}
          editorContainer={editorContainer}
          snapshot={snapshot}
        />
      )}

      {snapshot.activeView === 'focus' && (
        <FocusView
          doc={doc}
          editorContainer={editorContainer}
          snapshot={snapshot}
        />
      )}

      <IdeaGardenToolbar
        doc={doc}
        editorContainer={editorContainer}
        snapshot={snapshot}
        gapPanelOpen={gapPanelOpen}
        gapCount={gapCount}
        onToggleGapPanel={
          gapService ? () => setGapPanelOpen(v => !v) : undefined
        }
      />

      {snapshot.activeView === 'galaxy' && selectedNode && (
        <IdeaSelectionContextBar
          doc={doc}
          snapshot={snapshot}
          selectedNode={selectedNode}
        />
      )}

      {snapshot.activeView === 'galaxy' && selectedCluster && !gapPanelOpen && (
        <ClusterInsightsPanel
          doc={doc}
          editorContainer={editorContainer}
          snapshot={snapshot}
          cluster={selectedCluster}
        />
      )}

      {snapshot.discoveryEnabled && (
        <DiscoveryModeDrawer
          doc={doc}
          editorContainer={editorContainer}
          snapshot={snapshot}
        />
      )}

      {gapService && gapPanelOpen && (
        <KnowledgeGapPanel
          scopeKey={doc.id}
          doc={doc}
          editorContainer={editorContainer}
          gardenSnapshot={snapshot}
          focusedItem={focusedGapItem}
          onClose={() => setGapPanelOpen(false)}
        />
      )}
    </>
  );
};
