import { useService, useLiveData } from '@toeverything/infra';
import { WorkspaceService } from '@affine/core/modules/workspace';
import { DocsService } from '@affine/core/modules/doc';
import { IdeaIntelligenceService } from '@affine/core/modules/idea-intelligence';
import { IdeaSerendipityService } from '@affine/core/modules/idea-intelligence';
import { useEffect, useState, useRef } from 'react';
import * as styles from './idea-garden.css';
import { DetailPageWrapper } from '../detail-page/detail-page-wrapper';
import { PageDetailLoading } from '@affine/component/page-detail-skeleton';
import { PageNotFound } from '../../404';
import { SerendipityCard } from './serendipity-card';

// A mock implementation of the Garden Canvas leveraging the affine DetailPageWrapper
export const GardenCanvas = () => {
  const workspaceService = useService(WorkspaceService);
  const docsService = useService(DocsService);
  const intelligenceService = useService(IdeaIntelligenceService);
  const serendipityService = useService(IdeaSerendipityService);
  
  const suggestions = useLiveData(serendipityService.suggestions$);
  
  const [gardenPageId, setGardenPageId] = useState<string | null>(null);
  const docsList = useLiveData(docsService.list.docs$);
  const isCreatingRef = useRef(false);

  useEffect(() => {
    if (!docsList || isCreatingRef.current) return;
    
    // Find a doc titled 'Idea Garden' or create one
    const existingGarden = docsList.find(doc => doc.meta$.value.title === 'Idea Garden');
    if (existingGarden) {
      if (gardenPageId !== existingGarden.id) {
        setGardenPageId(existingGarden.id);
      }
    } else {
      isCreatingRef.current = true;
      const newDoc = docsService.createDoc();
      // ensure it is in edgeless mode by default
      newDoc.setPrimaryMode('edgeless');
      docsService.changeDocTitle(newDoc.id, 'Idea Garden').catch(console.error);
      setGardenPageId(newDoc.id);
    }
  }, [docsList, docsService]);

  const handleAutoOrganize = async () => {
    if (!gardenPageId) return;
    const { doc, release } = docsService.open(gardenPageId);
    
    // In a real implementation, we would extract all blocks that represent "ideas",
    // pass them to the intelligence service, and then update their positions in the doc.
    console.log("Triggering Auto-organize on doc:", doc.id);
    
    const blocks = Array.from(doc.blockSuiteDoc.blocks.values());
    const ideaBlocks = blocks.filter(b => b.model.flavour === 'affine:note' || b.model.flavour === 'affine:edgeless-text');
    
    if (ideaBlocks.length === 0) {
      console.log("No ideas found to organize.");
      release();
      return;
    }

    const nodes = ideaBlocks.map(b => {
      // Parse xywh, e.g. "[0,0,100,100]"
      const xywhStr = (b.model as any).xywh;
      let x = 0, y = 0, w = 100, h = 100;
      if (xywhStr) {
        try {
          const parsed = JSON.parse(xywhStr);
          if (Array.isArray(parsed)) {
            [x, y, w, h] = parsed;
          }
        } catch (e) {
          // ignore parsing error
        }
      }
      return {
        id: b.id,
        position: { x, y },
        velocity: { x: 0, y: 0 },
        isLocked: false,
        mass: 1,
        _w: w,
        _h: h
      };
    });
    
    const updatedNodes = await intelligenceService.autoOrganize(nodes, doc);
    
    // Write back the new coordinates
    doc.blockSuiteDoc.transact(() => {
      for (const node of updatedNodes) {
        const b = doc.blockSuiteDoc.getBlockById(node.id);
        if (b) {
          const newXywh = `[${Math.round(node.position.x)},${Math.round(node.position.y)},${(node as any)._w},${(node as any)._h}]`;
          doc.blockSuiteDoc.updateBlock(b, { xywh: newXywh });
        }
      }
    });
    
    console.log("Auto-organized and updated coordinates for nodes.");
    release();
  };

  if (!gardenPageId) {
    return <PageDetailLoading />;
  }

  return (
    <div className={styles.canvasContainer}>
      {/* Floating Action Button for Auto Organize */}
      <div style={{ position: 'absolute', top: 16, right: 16, zIndex: 100, display: 'flex', gap: 8 }}>
        <button 
          onClick={handleAutoOrganize}
          style={{ padding: '8px 16px', background: 'var(--affine-primary-color)', color: 'var(--affine-white)', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600 }}>
          Auto-organize
        </button>
      </div>

      {suggestions && suggestions.length > 0 && (
        <SerendipityCard
          suggestion={suggestions[0].suggestedText}
          onDismiss={() => {
            console.log("Dismissed serendipity suggestion", suggestions[0].id);
            // Would normally update service state
          }}
          onExplore={() => {
            console.log("Exploring serendipity suggestion", suggestions[0].id);
            // Create a new idea combining them
          }}
        />
      )}

      <DetailPageWrapper
        pageId={gardenPageId}
        canAccess={true}
        skeleton={<PageDetailLoading />}
        notFound={<PageNotFound noPermission />}
      >
        {/* We would render the actual PageDetailEditor here, but since DetailPageWrapper sets up the context, we can just render our own canvas or the standard editor component */}
        <IdeaGardenInner editorPageId={gardenPageId} />
      </DetailPageWrapper>
    </div>
  );
};

// We need to import the actual PageDetailEditor here to render the canvas
import { PageDetailEditor } from '@affine/core/components/page-detail-editor';

const IdeaGardenInner = ({ editorPageId }: { editorPageId: string }) => {
  return <PageDetailEditor readonly={false} onLoad={() => {
    console.log("Idea Garden editor loaded");
  }} />;
};

