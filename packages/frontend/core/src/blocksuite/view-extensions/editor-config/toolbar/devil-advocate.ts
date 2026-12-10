import {
  devilAdvocateEvents,
  type DevilAdvocateSelectionAnchor,
} from '@affine/core/modules/research';
import { getSelectedModelsCommand } from '@blocksuite/affine/shared/commands';
import {
  ActionPlacement,
  type ToolbarAction,
  type ToolbarContext,
} from '@blocksuite/affine/shared/services';
import { TextSelection } from '@blocksuite/affine/std';
import { ExplainIcon } from '@blocksuite/icons/lit';

/**
 * Extracts selected plain text and exact BlockSuite TextSelection range across
 * single-block and multi-block selections without altering editor state.
 */
export function extractTextSelectionAnchor(
  ctx: ToolbarContext
): DevilAdvocateSelectionAnchor | null {
  const std = ctx.std;
  const textSel = std.selection.find(TextSelection);
  if (!textSel) return null;

  const hasRange = Boolean(textSel.to) || textSel.from.length > 0;
  if (!hasRange) return null;

  const [, modelCtx] = std.command.exec(getSelectedModelsCommand, {
    types: ['text'],
  });
  const selectedModels = modelCtx.selectedModels ?? [];

  const parts: string[] = [];
  const blockIds: string[] = [];

  if (selectedModels.length > 0) {
    for (let i = 0; i < selectedModels.length; i++) {
      const m = selectedModels[i];
      const fullText = m.text?.toString() ?? '';
      if (!fullText) continue;

      let sliceText = fullText;
      if (!textSel.to) {
        if (m.id === textSel.from.blockId) {
          sliceText = fullText.slice(
            textSel.from.index,
            textSel.from.index + textSel.from.length
          );
        } else {
          continue;
        }
      } else if (m.id === textSel.from.blockId && m.id === textSel.to.blockId) {
        const start = Math.min(textSel.from.index, textSel.to.index);
        const end = Math.max(
          textSel.from.index + textSel.from.length,
          textSel.to.index + textSel.to.length
        );
        sliceText = fullText.slice(start, end);
      } else if (m.id === textSel.from.blockId) {
        sliceText = fullText.slice(textSel.from.index);
      } else if (m.id === textSel.to.blockId) {
        sliceText = fullText.slice(0, textSel.to.index + textSel.to.length);
      }

      if (sliceText) {
        parts.push(sliceText);
        blockIds.push(m.id);
      }
    }
  } else {
    const fallbackModel = std.store.getBlock(textSel.from.blockId)?.model;
    const raw = fallbackModel?.text?.toString() ?? '';
    const slice = raw.slice(
      textSel.from.index,
      textSel.from.index + textSel.from.length
    );
    if (slice) {
      parts.push(slice);
      blockIds.push(textSel.from.blockId);
    }
  }

  const selectedText = parts.join('\n\n').trim();
  if (!selectedText) return null;

  return {
    docId: ctx.store.id,
    selectedText,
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
    blockIds,
  };
}

/**
 * Floating toolbar action integrated natively into BlockSuite's selection toolbar.
 */
export const devilAdvocateToolbarAction: ToolbarAction = {
  id: 'A.challenge-with-ai',
  placement: ActionPlacement.Start,
  score: 10,
  label: 'Challenge with AI',
  showLabel: true,
  tooltip: 'Challenge reasoning with AI Devil’s Advocate',
  icon: ExplainIcon(),
  when: ctx => {
    if (ctx.flags.isHovering()) return false;
    const textSel = ctx.std.selection.find(TextSelection);
    if (!textSel) return false;
    return Boolean(textSel.to) || textSel.from.length > 0;
  },
  run: ctx => {
    const anchor = extractTextSelectionAnchor(ctx);
    if (!anchor) return;
    devilAdvocateEvents.requestAnalyze.next(anchor);
  },
};
