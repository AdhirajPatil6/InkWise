// @vitest-environment happy-dom
import { TextSelection } from '@blocksuite/affine/std';
import { describe, expect, it } from 'vitest';

import { extractTextSelectionAnchor } from '../devil-advocate';

function makeMockCtx(opts: {
  textSel: TextSelection | null;
  models?: Array<{ id: string; text: string }>;
}) {
  const map = new Map(
    (opts.models ?? []).map(m => [
      m.id,
      { model: { id: m.id, text: { toString: () => m.text } } },
    ])
  );
  return {
    store: {
      id: 'doc-123',
      getBlock: (id: string) => map.get(id),
    },
    std: {
      selection: {
        find: () => opts.textSel,
      },
      command: {
        exec: () => [
          true,
          {
            selectedModels: (opts.models ?? []).map(m => ({
              id: m.id,
              text: { toString: () => m.text },
            })),
          },
        ],
      },
    },
  } as any;
}

describe('extractTextSelectionAnchor', () => {
  it('returns null on empty cursor selection', () => {
    const sel = new TextSelection({
      from: { blockId: 'b1', index: 4, length: 0 },
      to: null,
    });
    const res = extractTextSelectionAnchor(
      makeMockCtx({ textSel: sel, models: [{ id: 'b1', text: 'Hello world' }] })
    );
    expect(res).toBeNull();
  });

  it('extracts exact single-block selected sentence and range', () => {
    const sel = new TextSelection({
      from: { blockId: 'b1', index: 6, length: 5 },
      to: null,
    });
    const res = extractTextSelectionAnchor(
      makeMockCtx({
        textSel: sel,
        models: [{ id: 'b1', text: 'Hello world!' }],
      })
    );
    expect(res).not.toBeNull();
    expect(res?.docId).toBe('doc-123');
    expect(res?.selectedText).toBe('world');
    expect(res?.from).toEqual({ blockId: 'b1', index: 6, length: 5 });
    expect(res?.blockIds).toEqual(['b1']);
  });

  it('extracts multi-block passage across paragraphs', () => {
    const sel = new TextSelection({
      from: { blockId: 'b1', index: 6, length: 9 },
      to: { blockId: 'b2', index: 0, length: 6 },
    });
    const res = extractTextSelectionAnchor(
      makeMockCtx({
        textSel: sel,
        models: [
          { id: 'b1', text: 'First claim sentence.' },
          { id: 'b2', text: 'Second evidence sentence.' },
        ],
      })
    );
    expect(res?.selectedText).toBe('claim sentence.\n\nSecond');
    expect(res?.blockIds).toEqual(['b1', 'b2']);
  });
});
