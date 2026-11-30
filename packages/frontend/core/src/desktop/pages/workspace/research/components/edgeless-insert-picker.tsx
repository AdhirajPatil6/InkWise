import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import { DocsService } from '@affine/core/modules/doc';
import { EditorService } from '@affine/core/modules/editor';
import {
  FrameIcon,
  MindmapIcon,
  PageIcon,
  PlusIcon,
} from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import { useMemo, useState } from 'react';

import {
  createAndInsertEdgelessElement,
  type CursorPosition,
  type EditorSelectionSnapshot,
  insertSurfaceRefAtCursor,
  insertWorkspaceCanvasDocAtCursor,
  listCurrentDocEdgelessItems,
} from './page-mode-editor-helpers';
import * as styles from './page-mode-research.css';

export interface EdgelessInsertPickerProps {
  docId: string;
  editorContainer: AffineEditorContainer | null;
  getSnapshot: () => EditorSelectionSnapshot | null;
  onCursorMoved: (pos: CursorPosition) => void;
  onInserted?: (message: string) => void;
}

/**
 * Shared picker allowing users to insert existing Edgeless canvas elements
 * (Frames, Mindmaps, Groups, Shapes) from the current doc, create new ones
 * directly onto the Edgeless surface, switch to Edgeless to draw, or embed
 * any other workspace whiteboard/canvas doc at the active cursor.
 */
export const EdgelessInsertPicker = ({
  docId,
  editorContainer,
  getSnapshot,
  onCursorMoved,
  onInserted,
}: EdgelessInsertPickerProps) => {
  const docsService = useService(DocsService);
  const editor = useService(EditorService).editor;
  const allDocs = useLiveData(docsService.list.docs$);
  const [docSearch, setDocSearch] = useState('');

  const currentItems = useMemo(
    () => listCurrentDocEdgelessItems(editorContainer),
    [editorContainer]
  );

  const otherDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return allDocs
      .filter(d => {
        if (d.id === docId) return false;
        const meta = d.meta$.value;
        if (meta?.trash) return false;
        const title = (meta?.title || 'Untitled').toLowerCase();
        return !q || title.includes(q);
      })
      .slice(0, 8);
  }, [allDocs, docId, docSearch]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className={styles.btnGrid2}>
        <button
          type="button"
          className={styles.secondaryBtn}
          onMouseDown={e => e.preventDefault()}
          onClick={() => {
            const ok = createAndInsertEdgelessElement(
              editorContainer,
              'frame',
              getSnapshot(),
              onCursorMoved
            );
            if (ok) onInserted?.('Inserted new Edgeless Frame at cursor');
          }}
        >
          <FrameIcon /> New Frame
        </button>
        <button
          type="button"
          className={styles.secondaryBtn}
          onMouseDown={e => e.preventDefault()}
          onClick={() => {
            const ok = createAndInsertEdgelessElement(
              editorContainer,
              'mindmap',
              getSnapshot(),
              onCursorMoved
            );
            if (ok) onInserted?.('Inserted Mind Map from Edgeless at cursor');
          }}
        >
          <MindmapIcon /> New Mind Map
        </button>
      </div>

      <button
        type="button"
        className={styles.primaryBtn}
        onMouseDown={e => e.preventDefault()}
        onClick={() => editor.setMode('edgeless')}
      >
        <FrameIcon /> Switch to Edgeless Canvas to Draw
      </button>

      <div className={styles.sectionLabel}>
        Current Doc Edgeless Elements ({currentItems.length})
      </div>
      {currentItems.length === 0 ? (
        <div className={styles.mutedText}>
          No frames, mind maps, or shapes on this doc&apos;s Edgeless canvas yet.
          Create one above or switch to Edgeless mode to draw diagrams.
        </div>
      ) : (
        <div className={styles.edgelessList}>
          {currentItems.map(item => (
            <button
              key={item.id}
              type="button"
              className={styles.edgelessListItem}
              onMouseDown={e => e.preventDefault()}
              onClick={() => {
                const ok = insertSurfaceRefAtCursor(
                  editorContainer,
                  item.id,
                  item.refFlavour,
                  getSnapshot(),
                  onCursorMoved
                );
                if (ok) {
                  onInserted?.(`Inserted Edgeless ${item.kind}: ${item.label}`);
                }
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <FrameIcon style={{ fontSize: 14 }} />
                <span>{item.label}</span>
              </span>
              <span className={styles.mutedText}>{item.kind}</span>
            </button>
          ))}
        </div>
      )}

      <div className={styles.sectionLabel}>Embed Workspace Canvas / Doc</div>
      <input
        className={styles.inputControl}
        placeholder="Search workspace whiteboards & docs..."
        value={docSearch}
        onChange={e => setDocSearch(e.target.value)}
      />
      <div className={styles.edgelessList}>
        {otherDocs.length === 0 ? (
          <div className={styles.mutedText}>No matching workspace docs found.</div>
        ) : (
          otherDocs.map(docRecord => {
            const title = docRecord.meta$.value?.title || 'Untitled';
            return (
              <button
                key={docRecord.id}
                type="button"
                className={styles.edgelessListItem}
                onMouseDown={e => e.preventDefault()}
                onClick={() => {
                  const ok = insertWorkspaceCanvasDocAtCursor(
                    editorContainer,
                    docRecord.id,
                    getSnapshot(),
                    onCursorMoved
                  );
                  if (ok) onInserted?.(`Embedded "${title}" at cursor`);
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <PageIcon style={{ fontSize: 14 }} />
                  <span>{title}</span>
                </span>
                <PlusIcon style={{ fontSize: 13 }} />
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
