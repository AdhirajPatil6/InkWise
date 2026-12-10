import { PageDetailLoading } from '@affine/component/page-detail-skeleton';
import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import { IdeaGardenOverlayHost } from '@affine/core/components/idea-garden';
import { PageDetailEditor } from '@affine/core/components/page-detail-editor';
import { DocService, DocsService } from '@affine/core/modules/doc';
import { useLiveData, useService } from '@toeverything/infra';
import { useCallback, useEffect, useRef, useState } from 'react';

import { PageNotFound } from '../../404';
import { DetailPageWrapper } from '../detail-page/detail-page-wrapper';
import * as styles from './idea-garden.css';

export const GardenCanvas = () => {
  const docsService = useService(DocsService);
  const [gardenPageId, setGardenPageId] = useState<string | null>(null);
  const docsList = useLiveData(docsService.list.docs$);
  const isCreatingRef = useRef(false);

  useEffect(() => {
    if (!docsList || isCreatingRef.current) return;

    const existingGarden = docsList.find(
      doc => doc.meta$.value.title === 'Idea Garden'
    );
    if (existingGarden) {
      if (gardenPageId !== existingGarden.id) {
        setGardenPageId(existingGarden.id);
      }
    } else {
      isCreatingRef.current = true;
      const newDoc = docsService.createDoc();
      newDoc.setPrimaryMode('edgeless');
      docsService.changeDocTitle(newDoc.id, 'Idea Garden').catch(console.error);
      setGardenPageId(newDoc.id);
    }
  }, [docsList, docsService, gardenPageId]);

  if (!gardenPageId) {
    return <PageDetailLoading />;
  }

  return (
    <div className={styles.canvasContainer}>
      <DetailPageWrapper
        pageId={gardenPageId}
        canAccess={true}
        skeleton={<PageDetailLoading />}
        notFound={<PageNotFound noPermission />}
      >
        <IdeaGardenInner />
      </DetailPageWrapper>
    </div>
  );
};

const IdeaGardenInner = () => {
  const doc = useService(DocService).doc;
  const [editorContainer, setEditorContainer] =
    useState<AffineEditorContainer | null>(null);

  const handleLoad = useCallback((editor: AffineEditorContainer) => {
    setEditorContainer(editor);
    return () => setEditorContainer(null);
  }, []);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <PageDetailEditor readonly={false} onLoad={handleLoad} />
      {editorContainer && (
        <IdeaGardenOverlayHost doc={doc} editorContainer={editorContainer} />
      )}
    </div>
  );
};
