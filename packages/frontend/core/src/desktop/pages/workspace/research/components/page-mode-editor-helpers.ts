import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import { insertImagesCommand } from '@blocksuite/affine/blocks/image';
import { insertLatexBlockCommand } from '@blocksuite/affine/blocks/latex';
import { updateBlockType } from '@blocksuite/affine/blocks/note';
import {
  EdgelessCRUDIdentifier,
  getSurfaceBlock,
} from '@blocksuite/affine/blocks/surface';
import { insertSurfaceRefBlockCommand } from '@blocksuite/affine/blocks/surface-ref';
import { insertTableBlockCommand } from '@blocksuite/affine/blocks/table';
import {
  formatBlockCommand,
  toggleBold,
  toggleCode,
  toggleItalic,
  toggleStrike,
  toggleUnderline,
} from '@blocksuite/affine/inlines/preset';
import { MindmapStyle } from '@blocksuite/affine/model';
import {
  getBlockSelectionsCommand,
  getSelectedBlocksCommand,
  getSelectedModelsCommand,
  getTextSelectionCommand,
} from '@blocksuite/affine/shared/commands';
import { BlockSelection, TextSelection } from '@blocksuite/affine/std';
import {
  type BaseSelection,
  type BlockModel,
  Text,
} from '@blocksuite/affine/store';

export interface CursorPosition {
  blockId: string;
  index: number;
}

export interface EditorSelectionSnapshot {
  selections: BaseSelection[];
  cursor: CursorPosition | null;
}

export type InlineFormatKind =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'code';

export type ParagraphStyleKind =
  | 'normal'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'quote'
  | 'bulleted'
  | 'numbered'
  | 'todo'
  | 'code';

export type AcademicInsertKind =
  | 'section'
  | 'subsection'
  | 'figure'
  | 'table'
  | 'equation'
  | 'algorithm'
  | 'footnote'
  | 'divider'
  | 'appendix';

export interface EdgelessCanvasItem {
  id: string;
  label: string;
  kind: 'frame' | 'mindmap' | 'group' | 'shape';
  refFlavour: string;
}

/** Capture current BlockSuite selection + cursor whenever selection changes. */
export function captureSelectionSnapshot(
  editorContainer: AffineEditorContainer | null
): EditorSelectionSnapshot | null {
  const std = editorContainer?.std;
  if (!std) return null;
  const current = std.selection.value;
  if (!current || current.length === 0) return null;

  let cursor: CursorPosition | null = null;
  const textSel = std.selection.find(TextSelection);
  if (textSel) {
    cursor = { blockId: textSel.from.blockId, index: textSel.from.index };
  } else {
    const blockSel = std.selection.find(BlockSelection);
    if (blockSel) {
      cursor = { blockId: blockSel.blockId, index: 0 };
    }
  }

  return {
    selections: [...current],
    cursor,
  };
}

/**
 * Restore the last active BlockSuite selection when a button/panel interaction
 * temporarily cleared focus from `<editor-host>`, and resolve target models.
 */
export function restoreAndResolveModels(
  editorContainer: AffineEditorContainer | null,
  snapshot?: EditorSelectionSnapshot | null
): BlockModel[] {
  const std = editorContainer?.std;
  const bsPage = editorContainer?.page;
  if (!std || !bsPage) return [];

  if (std.selection.value.length === 0 && snapshot?.selections.length) {
    try {
      std.selection.set(snapshot.selections);
    } catch {
      // Fallback below if stale selection references deleted blocks
    }
  }

  const [, selCtx] = std.command
    .chain()
    .tryAll(c => [
      c.pipe(getTextSelectionCommand),
      c.pipe(getBlockSelectionsCommand),
    ])
    .pipe(getSelectedModelsCommand, { types: ['text', 'block'] })
    .run();

  if (selCtx.selectedModels && selCtx.selectedModels.length > 0) {
    return selCtx.selectedModels;
  }

  const { targetModel } = getCursorModel(editorContainer, snapshot?.cursor);
  if (targetModel) {
    if (targetModel.text) {
      try {
        std.selection.set([
          std.selection.create(TextSelection, {
            from: {
              blockId: targetModel.id,
              index: Math.min(snapshot?.cursor?.index ?? 0, targetModel.text.length),
              length: 0,
            },
            to: null,
          }),
        ]);
      } catch {
        // ignore if block cannot take text selection
      }
    } else {
      try {
        std.selection.set([
          std.selection.create(BlockSelection, { blockId: targetModel.id }),
        ]);
      } catch {
        // ignore
      }
    }
    return [targetModel];
  }

  return [];
}

/** Resolve active or fallback BlockSuite cursor target inside the root note. */
export function getCursorModel(
  editorContainer: AffineEditorContainer | null,
  fallbackCursor?: CursorPosition | null
): {
  targetModel: BlockModel | null;
  cursorIndex: number;
  noteBlock: BlockModel | null;
} {
  const bsPage = editorContainer?.page;
  if (!bsPage) return { targetModel: null, cursorIndex: 0, noteBlock: null };
  const [note] = bsPage.getBlocksByFlavour('affine:note');
  const noteBlock = note?.model ?? null;
  const sel = editorContainer?.std?.selection;

  const textSel = sel?.find(TextSelection);
  if (textSel) {
    const m = bsPage.getBlock(textSel.from.blockId)?.model ?? null;
    if (m) return { targetModel: m, cursorIndex: textSel.from.index, noteBlock };
  }

  const blockSel = sel?.find(BlockSelection);
  if (blockSel) {
    const m = bsPage.getBlock(blockSel.blockId)?.model ?? null;
    if (m) return { targetModel: m, cursorIndex: 0, noteBlock };
  }

  if (fallbackCursor?.blockId) {
    const m = bsPage.getBlock(fallbackCursor.blockId)?.model ?? null;
    if (m) {
      return {
        targetModel: m,
        cursorIndex: fallbackCursor.index,
        noteBlock,
      };
    }
  }

  const lastChild = noteBlock?.children[noteBlock.children.length - 1] ?? null;
  return {
    targetModel: lastChild,
    cursorIndex: lastChild?.text?.length ?? 0,
    noteBlock,
  };
}

/** Insert blocks right after the current cursor block (or append to note). */
export function insertBlocksAtCursor(
  editorContainer: AffineEditorContainer | null,
  specs: Array<{ flavour: string; props: Record<string, unknown> }>,
  snapshot?: EditorSelectionSnapshot | null,
  onCursorMoved?: (pos: CursorPosition) => void
): string[] {
  const bsPage = editorContainer?.page;
  const std = editorContainer?.std;
  if (!bsPage) return [];

  const models = restoreAndResolveModels(editorContainer, snapshot);
  const { targetModel: fallbackModel, noteBlock } = getCursorModel(
    editorContainer,
    snapshot?.cursor
  );
  const anchor = models[models.length - 1] ?? fallbackModel;

  let insertedIds: string[] = [];
  if (anchor && noteBlock && anchor.id !== noteBlock.id) {
    insertedIds = bsPage.addSiblingBlocks(anchor, specs as any, 'after');
  } else if (noteBlock) {
    for (const spec of specs) {
      const id = bsPage.addBlock(
        spec.flavour as never,
        spec.props as never,
        noteBlock.id
      );
      insertedIds.push(id);
    }
  }

  const lastId = insertedIds[insertedIds.length - 1];
  if (lastId) {
    onCursorMoved?.({ blockId: lastId, index: 0 });
    if (std) {
      const insertedModel = bsPage.getBlock(lastId)?.model;
      if (insertedModel?.text) {
        try {
          std.selection.set([
            std.selection.create(TextSelection, {
              from: { blockId: lastId, index: 0, length: 0 },
              to: null,
            }),
          ]);
        } catch {
          // ignore
        }
      } else {
        try {
          std.selection.set([
            std.selection.create(BlockSelection, { blockId: lastId }),
          ]);
        } catch {
          // ignore
        }
      }
    }
  }
  return insertedIds;
}

/** Insert inline text at current cursor inside BlockSuite text model. */
export function insertTextAtCursor(
  editorContainer: AffineEditorContainer | null,
  text: string,
  snapshot?: EditorSelectionSnapshot | null,
  onCursorMoved?: (pos: CursorPosition) => void
): void {
  restoreAndResolveModels(editorContainer, snapshot);
  const { targetModel, cursorIndex } = getCursorModel(
    editorContainer,
    snapshot?.cursor
  );
  if (targetModel?.text) {
    const pos = Math.max(0, Math.min(cursorIndex, targetModel.text.length));
    targetModel.text.insert(text, pos);
    onCursorMoved?.({
      blockId: targetModel.id,
      index: pos + text.length,
    });
  } else {
    insertBlocksAtCursor(
      editorContainer,
      [{ flavour: 'affine:paragraph', props: { text: new Text(text) } }],
      snapshot,
      onCursorMoved
    );
  }
}

/**
 * Execute AFFiNE's built-in inline formatting (Bold, Italic, Underline, Strike, Code)
 * directly on the currently selected text or selected blocks.
 */
export function runInlineFormatting(
  editorContainer: AffineEditorContainer | null,
  kind: InlineFormatKind,
  snapshot?: EditorSelectionSnapshot | null
): boolean {
  const std = editorContainer?.std;
  if (!std) return false;

  restoreAndResolveModels(editorContainer, snapshot);

  const inlineCmdMap: Record<InlineFormatKind, typeof toggleBold> = {
    bold: toggleBold,
    italic: toggleItalic,
    underline: toggleUnderline,
    strike: toggleStrike,
    code: toggleCode,
  };

  const textSel = std.selection.find(TextSelection);
  if (textSel) {
    const [ok] = std.command.exec(inlineCmdMap[kind]);
    if (ok) return true;
  }

  const blockSelections = std.selection.filter(BlockSelection);
  if (blockSelections.length > 0) {
    const [ok] = std.command.exec(formatBlockCommand, {
      blockSelections,
      styles: { [kind]: true },
    });
    if (ok) return true;
  }

  return false;
}

/**
 * Convert selected text / active blocks in-place using AFFiNE's built-in
 * `updateBlockType` command (same command used by Slash Menu & Format Bar).
 */
export function applyParagraphStyle(
  editorContainer: AffineEditorContainer | null,
  style: ParagraphStyleKind,
  snapshot?: EditorSelectionSnapshot | null
): boolean {
  const std = editorContainer?.std;
  if (!std) return false;

  const models = restoreAndResolveModels(editorContainer, snapshot);

  const conversionMap: Record<
    ParagraphStyleKind,
    { flavour: string; type?: string }
  > = {
    normal: { flavour: 'affine:paragraph', type: 'text' },
    h1: { flavour: 'affine:paragraph', type: 'h1' },
    h2: { flavour: 'affine:paragraph', type: 'h2' },
    h3: { flavour: 'affine:paragraph', type: 'h3' },
    quote: { flavour: 'affine:paragraph', type: 'quote' },
    bulleted: { flavour: 'affine:list', type: 'bulleted' },
    numbered: { flavour: 'affine:list', type: 'numbered' },
    todo: { flavour: 'affine:list', type: 'todo' },
    code: { flavour: 'affine:code' },
  };

  const { flavour, type } = conversionMap[style];

  const [ok] = std.command
    .chain()
    .tryAll(c => [
      c.pipe(getTextSelectionCommand),
      c.pipe(getBlockSelectionsCommand),
    ])
    .pipe(getSelectedBlocksCommand, { types: ['text', 'block'] })
    .pipe(updateBlockType, {
      flavour,
      ...(type ? { props: { type } } : {}),
    })
    .run();

  if (ok) return true;

  const blockComps = models
    .map(m => std.view.getBlock(m.id))
    .filter((b): b is NonNullable<typeof b> => Boolean(b));

  if (blockComps.length > 0) {
    const [fallbackOk] = std.command.exec(updateBlockType, {
      flavour,
      ...(type ? { props: { type } } : {}),
      selectedBlocks: blockComps,
    });
    return fallbackOk;
  }

  return false;
}

/**
 * Insert structured academic element using AFFiNE's native BlockSuite commands
 * (`insertImagesCommand`, `insertLatexBlockCommand`, `insertTableBlockCommand`, etc.).
 */
export function insertAcademicBlock(
  editorContainer: AffineEditorContainer | null,
  kind: AcademicInsertKind,
  snapshot?: EditorSelectionSnapshot | null,
  onCursorMoved?: (pos: CursorPosition) => void
): void {
  const std = editorContainer?.std;
  const models = restoreAndResolveModels(editorContainer, snapshot);
  const { targetModel: fallbackModel } = getCursorModel(
    editorContainer,
    snapshot?.cursor
  );
  const targetModel = models[models.length - 1] ?? fallbackModel;

  if (kind === 'figure') {
    if (std && targetModel) {
      const [ok, ctx] = std.command
        .chain()
        .pipe(insertImagesCommand, {
          selectedModels: [targetModel],
          placement: 'after',
          removeEmptyLine: false,
        })
        .run();
      if (ok) {
        void ctx.insertedImageIds?.catch(console.error);
        return;
      }
    }
    return;
  }

  if (kind === 'equation') {
    if (std && targetModel) {
      const [ok] = std.command.exec(insertLatexBlockCommand, {
        selectedModels: [targetModel],
        place: 'after',
        removeEmptyLine: false,
      });
      if (ok) return;
    }
    insertBlocksAtCursor(
      editorContainer,
      [{ flavour: 'affine:latex', props: { latex: 'y = W x + b' } }],
      snapshot,
      onCursorMoved
    );
    return;
  }

  if (kind === 'table') {
    if (std && targetModel) {
      const [ok] = std.command.exec(insertTableBlockCommand, {
        selectedModels: [targetModel],
        place: 'after',
      });
      if (ok) return;
    }
    insertBlocksAtCursor(
      editorContainer,
      [
        {
          flavour: 'affine:paragraph',
          props: { text: new Text('TABLE I: Experimental Results') },
        },
      ],
      snapshot,
      onCursorMoved
    );
    return;
  }

  const specsByKind: Record<
    Exclude<AcademicInsertKind, 'figure' | 'equation' | 'table'>,
    Array<{ flavour: string; props: Record<string, unknown> }>
  > = {
    section: [
      {
        flavour: 'affine:paragraph',
        props: { type: 'h1', text: new Text('New Section') },
      },
      {
        flavour: 'affine:paragraph',
        props: { text: new Text('Write section content...') },
      },
    ],
    subsection: [
      {
        flavour: 'affine:paragraph',
        props: { type: 'h2', text: new Text('Subsection') },
      },
    ],
    algorithm: [
      {
        flavour: 'affine:code',
        props: {
          language: 'python',
          text: new Text('Algorithm 1: Procedure\nInput: D\nOutput: theta*'),
        },
      },
    ],
    footnote: [
      {
        flavour: 'affine:paragraph',
        props: { text: new Text('[Footnote]: Explanatory note.') },
      },
    ],
    divider: [{ flavour: 'affine:divider', props: { type: 'divider' } }],
    appendix: [
      {
        flavour: 'affine:paragraph',
        props: {
          type: 'h1',
          text: new Text('Appendix A: Supplementary Material'),
        },
      },
    ],
  };

  insertBlocksAtCursor(
    editorContainer,
    specsByKind[kind],
    snapshot,
    onCursorMoved
  );
}

/** List Frames, Mindmaps, Groups, and Shapes on the current document's Edgeless canvas. */
export function listCurrentDocEdgelessItems(
  editorContainer: AffineEditorContainer | null
): EdgelessCanvasItem[] {
  const bsPage = editorContainer?.page;
  if (!bsPage) return [];

  const items: EdgelessCanvasItem[] = [];

  const frames = bsPage.getBlocksByFlavour('affine:frame');
  for (const frame of frames) {
    const titleText =
      (frame.model.props as { title?: { toString?: () => string } })?.title?.toString?.() ||
      'Untitled Frame';
    items.push({
      id: frame.id,
      label: titleText,
      kind: 'frame',
      refFlavour: 'affine:frame',
    });
  }

  const surface = getSurfaceBlock(bsPage);
  if (surface) {
    for (const el of surface.elementModels) {
      if (el.type === 'mindmap') {
        items.push({
          id: el.id,
          label: 'Mind Map',
          kind: 'mindmap',
          refFlavour: 'mindmap',
        });
      } else if (el.type === 'group') {
        const title =
          (el as unknown as { title?: { toString?: () => string } }).title?.toString?.() ||
          'Group';
        items.push({
          id: el.id,
          label: title,
          kind: 'group',
          refFlavour: 'group',
        });
      } else if (el.type === 'shape') {
        const shapeText =
          (el as unknown as { text?: { toString?: () => string } }).text?.toString?.() ||
          'Shape Diagram';
        items.push({
          id: el.id,
          label: shapeText,
          kind: 'shape',
          refFlavour: 'shape',
        });
      }
    }
  }

  return items;
}

/** Embed an existing Edgeless canvas element at the cursor via `affine:surface-ref`. */
export function insertSurfaceRefAtCursor(
  editorContainer: AffineEditorContainer | null,
  referenceId: string,
  refFlavour: string,
  snapshot?: EditorSelectionSnapshot | null,
  onCursorMoved?: (pos: CursorPosition) => void
): boolean {
  const std = editorContainer?.std;
  const models = restoreAndResolveModels(editorContainer, snapshot);
  const { targetModel: fallbackModel } = getCursorModel(
    editorContainer,
    snapshot?.cursor
  );
  const targetModel = models[models.length - 1] ?? fallbackModel;

  if (std && targetModel) {
    try {
      const [ok, result] = std.command.exec(insertSurfaceRefBlockCommand, {
        reference: referenceId,
        place: 'after',
        removeEmptyLine: false,
        selectedModels: [targetModel],
      });
      if (ok && result?.insertedSurfaceRefBlockId) {
        std.selection.set([
          std.selection.create(BlockSelection, {
            blockId: result.insertedSurfaceRefBlockId,
          }),
        ]);
        onCursorMoved?.({ blockId: result.insertedSurfaceRefBlockId, index: 0 });
        return true;
      }
    } catch {
      // Fall through to direct sibling insertion below
    }
  }

  const ids = insertBlocksAtCursor(
    editorContainer,
    [
      {
        flavour: 'affine:surface-ref',
        props: { reference: referenceId, refFlavour },
      },
    ],
    snapshot,
    onCursorMoved
  );
  return ids.length > 0;
}

/** Create a new Frame or Mind Map on the current doc's Edgeless surface and embed it at cursor. */
export function createAndInsertEdgelessElement(
  editorContainer: AffineEditorContainer | null,
  kind: 'frame' | 'mindmap',
  snapshot?: EditorSelectionSnapshot | null,
  onCursorMoved?: (pos: CursorPosition) => void
): boolean {
  const bsPage = editorContainer?.page;
  const std = editorContainer?.std;
  if (!bsPage) return false;

  let surface = getSurfaceBlock(bsPage);
  if (!surface && bsPage.root) {
    bsPage.addBlock('affine:surface' as never, {} as never, bsPage.root.id);
    surface = getSurfaceBlock(bsPage);
  }
  if (!surface) return false;

  if (kind === 'frame') {
    const existingFrames = bsPage.getBlocksByFlavour('affine:frame').length;
    const xOffset = existingFrames * 920;
    const frameId = bsPage.addBlock(
      'affine:frame' as never,
      {
        xywh: `[${xOffset},0,840,540]`,
        title: new Text(`Figure Frame ${existingFrames + 1}`),
      } as never,
      surface.id
    );
    return insertSurfaceRefAtCursor(
      editorContainer,
      frameId,
      'affine:frame',
      snapshot,
      onCursorMoved
    );
  }

  const crud = std?.getOptional(EdgelessCRUDIdentifier);
  const rootNode = {
    text: 'Central Topic',
    xywh: '[0,0,160,52]',
    children: [
      { text: 'Method', xywh: '[300,-60,110,38]', children: [] },
      { text: 'Dataset', xywh: '[300,0,110,38]', children: [] },
      { text: 'Results', xywh: '[300,60,110,38]', children: [] },
    ],
  };

  let mindmapId: string | undefined;
  if (crud) {
    mindmapId = crud.addElement('mindmap', {
      style: MindmapStyle.ONE,
      children: rootNode,
    });
  } else {
    mindmapId = surface.addElement({
      type: 'mindmap',
      style: MindmapStyle.ONE,
      children: rootNode,
    } as any);
  }

  if (!mindmapId) return false;
  return insertSurfaceRefAtCursor(
    editorContainer,
    mindmapId,
    'mindmap',
    snapshot,
    onCursorMoved
  );
}

/** Embed another workspace document/Edgeless whiteboard at cursor via `affine:embed-synced-doc`. */
export function insertWorkspaceCanvasDocAtCursor(
  editorContainer: AffineEditorContainer | null,
  targetDocId: string,
  snapshot?: EditorSelectionSnapshot | null,
  onCursorMoved?: (pos: CursorPosition) => void
): boolean {
  const ids = insertBlocksAtCursor(
    editorContainer,
    [
      {
        flavour: 'affine:embed-synced-doc',
        props: { pageId: targetDocId },
      },
    ],
    snapshot,
    onCursorMoved
  );
  return ids.length > 0;
}
