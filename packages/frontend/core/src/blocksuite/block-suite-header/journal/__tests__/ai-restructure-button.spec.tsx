/**
 * @vitest-environment happy-dom
 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const notifyMock = vi.fn();

const lifepagesMock = {
  createDraft: vi.fn().mockResolvedValue({ id: 'jrn-1' }),
  uploadFiles: vi.fn().mockResolvedValue({
    uploaded: [{ id: 'uploaded-img-1' }],
  }),
  generateJournal: vi.fn().mockResolvedValue({
    id: 'jrn-1',
    location: 'Mumbai',
    media: [
      {
        id: 'uploaded-img-1',
        sectionId: 'sec-1',
        placementStatus: 'auto_placed',
        caption: 'Morning Gateway waterfront',
      },
    ],
    generatedContent: {
      title: 'Morning Express to Mumbai',
      date: '2026-12-08',
      location: 'Mumbai',
      introduction: 'Set off early to meet friends.',
      sections: [
        {
          id: 'sec-1',
          heading: 'Gateway of India Harbor',
          time_label: '9:00 AM',
          location: 'Colaba',
          content: 'Arrived by the waterfront and took harbor photos.',
        },
      ],
      reflections: 'Refreshing spontaneous morning.',
      closing_summary: 'Great trip by the sea.',
    },
  }),
};

const journalServiceMock = {
  ['journalDate$']: () => ({ value: '2026-12-08' }),
};

vi.mock('@affine/component', () => ({
  Button: ({ children, ...props }: any) => (
    <button type="button" {...props}>
      {children}
    </button>
  ),
  notify: (...args: any[]) => notifyMock(...args),
}));

vi.mock('@affine/core/modules/journal', () => ({
  JournalService: class JournalService {},
}));

vi.mock('@affine/core/modules/lifepages', () => ({
  LifePagesService: class LifePagesService {},
}));

vi.mock('@blocksuite/icons/rc', () => ({
  AiIcon: () => <span>ai</span>,
}));

vi.mock('@blocksuite/affine/store', () => ({
  Text: class MockText {
    constructor(public readonly value: string) {}
    toString() {
      return this.value;
    }
  },
}));

vi.mock('@toeverything/infra', () => ({
  useLiveData: (v: { value: unknown }) => v?.value,
  useService: (token: { name?: string }) => {
    if (token?.name === 'JournalService') return journalServiceMock;
    return lifepagesMock;
  },
}));

import { JournalAiRestructureButton } from '../ai-restructure-button';

describe('JournalAiRestructureButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  test('extracts journal notes + media blobs, calls LifePages pipeline, and restructures blocks in place', async () => {
    const imgModel = {
      id: 'blk-img-1',
      flavour: 'affine:image',
      props: { sourceId: 'blob-1', name: 'gateway.jpg' },
      children: [],
    };
    const rawParaModel = {
      id: 'blk-text-1',
      flavour: 'affine:paragraph',
      text: {
        toString: () => 'Took the 7 AM train. Visited Gateway of India.',
      },
      children: [],
    };
    const noteModel: any = {
      id: 'note-1',
      flavour: 'affine:note',
      children: [rawParaModel, imgModel],
    };

    const blocks = new Map<string, any>([
      ['note-1', noteModel],
      ['blk-img-1', imgModel],
      ['blk-text-1', rawParaModel],
    ]);
    let seq = 1;

    const fakePage: any = {
      id: 'doc-journal-1',
      getBlocksByFlavour: (f: string) =>
        f === 'affine:note' ? [{ id: 'note-1', model: noteModel }] : [],
      blobSync: {
        get: vi
          .fn()
          .mockResolvedValue(new Blob(['img-bytes'], { type: 'image/jpeg' })),
      },
      captureSync: vi.fn(),
      deleteBlock: vi.fn((m: any) => {
        noteModel.children = noteModel.children.filter(
          (c: any) => c.id !== m.id
        );
        blocks.delete(m.id);
      }),
      addBlock: vi.fn((flavour: string, props: any) => {
        const id = `new-blk-${seq++}`;
        const model = { id, flavour, ...props, children: [] };
        blocks.set(id, model);
        noteModel.children.push(model);
        return id;
      }),
      getBlock: vi.fn((id: string) => {
        const model = blocks.get(id);
        return model ? { model } : undefined;
      }),
      updateBlock: vi.fn((m: any, patch: any) => {
        Object.assign(m.props, patch);
      }),
      moveBlocks: vi.fn(),
    };

    render(<JournalAiRestructureButton page={fakePage} />);

    fireEvent.click(screen.getByTestId('journal-ai-restructure-button'));

    await waitFor(() => {
      expect(lifepagesMock.createDraft).toHaveBeenCalledWith({
        originalInput: 'Took the 7 AM train. Visited Gateway of India.',
        journalDate: '2026-12-08',
        writingStyle: 'storytelling',
      });
      expect(lifepagesMock.uploadFiles).toHaveBeenCalledTimes(1);
      expect(lifepagesMock.generateJournal).toHaveBeenCalled();
      expect(fakePage.deleteBlock).toHaveBeenCalledWith(rawParaModel);
      expect(fakePage.deleteBlock).not.toHaveBeenCalledWith(imgModel);
      expect(fakePage.moveBlocks).toHaveBeenCalled();
      expect(fakePage.updateBlock).toHaveBeenCalledWith(imgModel, {
        caption: 'Morning Gateway waterfront',
      });
      expect(fakePage.captureSync).toHaveBeenCalledTimes(2);
      expect(notifyMock).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Journal restructured with AI' })
      );
    });
  });
});
