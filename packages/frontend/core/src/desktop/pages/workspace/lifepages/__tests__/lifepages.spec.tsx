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
import type { PropsWithChildren } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const workbenchOpen = vi.fn();
let mockPathname = '/lifepages/new';
let mockRouteParams: { journalId?: string } = {};

const mockJournal = {
  id: 'jrn-1',
  userId: 'user-1',
  workspaceId: 'ws-1',
  title: 'Mumbai Spontaneous Day Trip',
  description: 'A lively day trip with friends by the harbor.',
  journalDate: '2026-06-15T00:00:00.000Z',
  endDate: null,
  location: 'Mumbai',
  writingStyle: 'travel_journal' as const,
  coverMediaId: 'med-1',
  chapterTitle: 'Mumbai · Jun 2026',
  tags: ['travel', 'friends'],
  originalInput: 'Went to Mumbai with friends at 7 AM.',
  companionNotes: [],
  status: 'ready' as const,
  processingStage: null,
  error: null,
  createdAt: '2026-06-15T08:00:00.000Z',
  updatedAt: '2026-06-15T18:00:00.000Z',
  media: [
    {
      id: 'med-1',
      journalId: 'jrn-1',
      eventId: null,
      sectionId: 'sec-1',
      fileUrl: '/api/journals/jrn-1/media/med-1/file',
      mimeType: 'image/jpeg',
      fileType: 'image' as const,
      fileSize: 2048,
      originalFilename: 'gateway.jpg',
      isDuplicateOf: null,
      extractedText: null,
      imageDescription: 'Gateway of India waterfront',
      transcript: null,
      timestamp: '2026-06-15T09:00:00.000Z',
      exifMetadata: {},
      placementMode: 'inline' as const,
      placementConfidence: 0.65,
      placementStatus: 'suggested' as const,
      caption: 'Morning harbor view',
      positionOrder: 0,
    },
  ],
  generatedContent: {
    title: 'Mumbai Spontaneous Day Trip',
    description: 'A lively day trip with friends by the harbor.',
    date: '2026-06-15',
    location: 'Mumbai',
    introduction: 'The day began early at the station.',
    sections: [
      {
        id: 'sec-1',
        heading: 'Gateway of India Morning',
        content: 'We stepped out along the waterfront in bright sun.',
        event_type: 'travel',
        time_label: '9:00 AM',
        location: 'Gateway of India',
        uncertain_timing: false,
        media: [],
      },
    ],
    reflections: 'Gratitude for unplanned adventures.',
    closing_summary: 'An unforgettable summer memory.',
    unassigned_media: [],
    tags: ['travel', 'friends'],
    ai_generated: true,
  },
};

const lifepagesMock = {
  ['dashboard$']: {
    value: {
      journals: [mockJournal],
      stats: {
        totalJournals: 1,
        totalPhotos: 1,
        totalDocuments: 0,
        totalAudioNotes: 0,
        uniqueLocations: 1,
      },
      collections: [
        { name: 'Mumbai · Jun 2026', count: 1, journalIds: ['jrn-1'] },
      ],
      calendarDates: { '2026-06-15': 1 },
      connections: [],
    },
  },
  ['loading$']: { value: false },
  ['error$']: { value: null },
  refreshDashboard: vi.fn().mockResolvedValue(undefined),
  getTimeline: vi.fn().mockResolvedValue({ timeline: [], connections: [] }),
  searchMemories: vi.fn().mockResolvedValue({ query: 'Mumbai', results: [] }),
  getSummary: vi.fn().mockResolvedValue({
    period: 'monthly',
    year: 2026,
    month: 6,
    entryCount: 1,
    summary: 'Monthly recap',
    highlights: ['Mumbai Spontaneous Day Trip'],
  }),
  createDraft: vi.fn().mockResolvedValue(mockJournal),
  uploadFiles: vi.fn().mockResolvedValue({ uploaded: [] }),
  getCompanionQuestions: vi.fn().mockResolvedValue({
    questions: ['What surprised you most about this trip?'],
    optional: true,
  }),
  generateJournal: vi.fn().mockResolvedValue(mockJournal),
  getJournal: vi.fn().mockResolvedValue({
    journal: mockJournal,
    connections: [],
  }),
  updateJournal: vi.fn().mockResolvedValue(mockJournal),
  regenerateJournal: vi.fn().mockResolvedValue(mockJournal),
  updateMediaPlacement: vi.fn().mockResolvedValue(mockJournal),
  deleteMedia: vi.fn().mockResolvedValue(undefined),
  deleteJournal: vi.fn().mockResolvedValue(undefined),
  downloadJournalPdf: vi.fn().mockResolvedValue({
    blob: new Blob(['%PDF-1.4']),
    filename: 'mumbai.pdf',
  }),
  getMediaFileUrl: (jId: string, mId: string) =>
    `/api/journals/${jId}/media/${mId}/file`,
};

const docsServiceMock = {
  list: {
    ['docs$']: {
      value: [
        {
          id: 'doc-101',
          ['meta$']: {
            value: { title: 'Travel Packing Checklist', trash: false },
          },
        },
      ],
    },
  },
  open: vi.fn(() => ({
    doc: {
      addPriorityLoad: () => () => undefined,
      waitForSyncReady: async () => undefined,
      blockSuiteDoc: {
        blocks: {
          value: {
            b1: {
              model: {
                text: { toString: () => 'Passport, camera, train ticket' },
              },
            },
          },
        },
      },
    },
    release: () => undefined,
  })),
};

vi.mock('@affine/core/modules/doc', () => ({
  DocsService: class DocsService {},
}));

vi.mock('@affine/core/modules/lifepages', () => ({
  LifePagesService: class LifePagesService {},
  JOURNAL_STYLE_OPTIONS: [
    { value: 'personal_diary', label: 'Personal Diary' },
    { value: 'travel_journal', label: 'Travel Journal' },
  ],
}));

vi.mock('@affine/core/modules/workbench', () => ({
  WorkbenchService: class WorkbenchService {},
  ViewTitle: () => null,
  ViewIcon: () => null,
  ViewBody: ({ children }: PropsWithChildren) => <div>{children}</div>,
}));

vi.mock('react-router-dom', () => ({
  useParams: () => mockRouteParams,
  useLocation: () => ({ pathname: mockPathname }),
}));

vi.mock('@blocksuite/icons/rc', () => ({
  ArrowLeftSmallIcon: () => <span>back</span>,
  DeleteIcon: () => <span>delete</span>,
  DownloadIcon: () => <span>download</span>,
  FolderIcon: () => <span>folder</span>,
  PageIcon: () => <span>page</span>,
  PlusIcon: () => <span>+</span>,
  RightSidebarIcon: () => <span>right</span>,
  SearchIcon: () => <span>search</span>,
  SidebarIcon: () => <span>left</span>,
  TodayIcon: () => <span>cal</span>,
}));

vi.mock('@toeverything/infra', () => {
  const resolveService = (token: { name?: string }) => {
    if (token?.name === 'WorkbenchService') {
      return { workbench: { open: workbenchOpen } };
    }
    if (token?.name === 'DocsService') {
      return docsServiceMock;
    }
    return lifepagesMock;
  };
  return {
    useLiveData: (v: { value: unknown } | undefined) => v?.value,
    useService: resolveService,
    useServiceOptional: resolveService,
  };
});

import { LifePagesStudioPage } from '../lifepages-studio';

describe('LifePages Writing Studio UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPathname = '/lifepages/new';
    mockRouteParams = {};
  });

  afterEach(() => {
    cleanup();
  });

  test('renders Studio layout with Journal Bin, InkWise docs picker, and Organize Journal CTA', async () => {
    render(<LifePagesStudioPage />);

    expect(screen.getByText('Journal Bin & Docs')).toBeTruthy();
    expect(screen.getByText('Put Docs, Photos & Audio Here')).toBeTruthy();
    expect(screen.getByText('Travel Packing Checklist')).toBeTruthy();

    // Attach existing InkWise workspace doc into the journal bin
    fireEvent.click(screen.getByText('Travel Packing Checklist'));
    await waitFor(() => {
      expect(screen.getByText('InkWise Doc Attached')).toBeTruthy();
    });

    const notesBox = screen.getByPlaceholderText(
      'Start writing your thoughts…'
    );
    fireEvent.change(notesBox, {
      target: { value: 'Caught the 7 AM train to Mumbai.' },
    });

    // Click the single Organize Journal button in top bar
    const organizeBtns = screen.getAllByText('Organize Journal');
    fireEvent.click(organizeBtns[0]);

    await waitFor(() => {
      expect(lifepagesMock.createDraft).toHaveBeenCalled();
      expect(lifepagesMock.generateJournal).toHaveBeenCalled();
      expect(workbenchOpen).toHaveBeenCalledWith('/lifepages/jrn-1');
    });
  });

  test('loads existing journal into Organized Journal view with section editing and suggested placement accept', async () => {
    mockPathname = '/lifepages/jrn-1';
    mockRouteParams = { journalId: 'jrn-1' };
    render(<LifePagesStudioPage />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Gateway of India Morning')).toBeTruthy();
    });

    expect(screen.getByText('Suggested (65%)')).toBeTruthy();
    fireEvent.click(screen.getByText('Accept Placement'));

    await waitFor(() => {
      expect(lifepagesMock.updateMediaPlacement).toHaveBeenCalledWith(
        'jrn-1',
        'med-1',
        { placementStatus: 'auto_placed' }
      );
    });
  });

  test('Memory Hub tab renders recent cards and overview', async () => {
    render(<LifePagesStudioPage />);

    fireEvent.click(screen.getByText('All Memories (1)'));
    await waitFor(() => {
      expect(
        screen.getByText('Your Life, Beautifully Remembered.')
      ).toBeTruthy();
      expect(
        screen.getAllByText('Mumbai Spontaneous Day Trip').length
      ).toBeGreaterThanOrEqual(2);
    });
  });
});
