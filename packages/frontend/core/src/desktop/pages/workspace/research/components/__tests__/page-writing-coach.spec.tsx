/**
 * @vitest-environment happy-dom
 */
import {
  PageWritingGapService,
  type PageWritingGapSnapshot,
} from '@affine/core/modules/knowledge-gap';
import { WorkbenchService } from '@affine/core/modules/workbench';
import { fireEvent, render, screen } from '@testing-library/react';
import { Framework, FrameworkRoot, LiveData } from '@toeverything/infra';
import { describe, expect, it, vi } from 'vitest';

import { PageWritingCoachOverlay } from '../page-writing-coach-overlay';

describe('PageWritingCoachOverlay (Page View Writing Mode)', () => {
  it('displays live missing count pill, expands to show missing canvas items + what should be added, inserts at cursor, and opens full sidebar', () => {
    const dismissSuggestion = vi.fn();
    const analyzePageWriting = vi.fn();
    const attachPageWritingWatcher = vi.fn(() => () => undefined);
    const onOpenSidebarCoach = vi.fn();
    const workbenchOpen = vi.fn();

    const snap: PageWritingGapSnapshot = {
      docId: 'page-1',
      timestamp: '2026-12-10T21:00:00Z',
      sourceMode: 'all_workspace_canvas',
      availableCanvasDocs: [
        { id: 'page-1', title: 'Draft (This Doc Canvas)', isCurrent: true },
        {
          id: 'board-1',
          title: 'Literature Canvas (Canvas)',
          isCurrent: false,
        },
      ],
      draft: {
        docId: 'page-1',
        title: 'Adaptive Tutoring Paper',
        fullText: 'Adaptive tutoring improves student practice.',
        wordCount: 5,
        headings: ['Methodology'],
        sections: [
          {
            blockId: 'h1',
            heading: 'Methodology',
            body: 'Adaptive tutoring improves student practice.',
          },
        ],
        activeSectionHeading: 'Methodology',
        activeParagraph: 'Adaptive tutoring improves student practice.',
        citationKeysPresent: [],
        fingerprint: 'fp1',
      },
      totalCanvasMaterials: 2,
      coveredCount: 0,
      partialCount: 0,
      missingCount: 2,
      coveragePercent: 0,
      suggestions: [
        {
          id: 'sugg-muller',
          material: {
            id: 'sugg-muller',
            kind: 'canvas_note',
            title: 'Muller (2023) Qualitative Trial',
            excerpt:
              'Qualitative case study with novices failed to improve retention in unstructured rooms.',
            fullText:
              'Qualitative case study with novices failed to improve retention in unstructured rooms. [@muller2023]',
            sourceDocId: 'board-1',
            sourceDocTitle: 'Literature Canvas',
            isFromCurrentDoc: false,
            citationKey: 'muller2023',
            tags: ['qualitative'],
          },
          status: 'missing',
          coverageRatio: 0.1,
          matchesActiveSection: true,
          relevanceScore: 0.85,
          reasonMissing:
            'Canvas material covers qualitative, novices — not yet mentioned in your draft (relevant to "Methodology").',
          recommendedAction: 'Add point & cite [@muller2023]',
          readyToInsertText:
            'Muller (2023) Qualitative Trial: Qualitative case study with novices failed to improve retention in unstructured rooms. [@muller2023]',
          matchedTerms: ['retention'],
          missingTerms: ['qualitative', 'novices'],
          canEmbedVisual: false,
          canEmbedCanvasDoc: true,
        },
      ],
      facetReminders: [],
      dismissedIds: [],
      isUpdating: false,
      lastError: null,
    };

    const liveSnap$ = new LiveData(snap);
    const mockService = {
      // eslint-disable-next-line rxjs/finnish
      getSnapshot$() {
        return liveSnap$;
      },
      attachPageWritingWatcher,
      analyzePageWriting,
      setActiveBlock: vi.fn(),
      setSourceMode: vi.fn(),
      dismissSuggestion,
      restoreSuggestion: vi.fn(),
      synthesizeSuggestion: vi.fn(),
    } as unknown as PageWritingGapService;

    const framework = new Framework();
    framework.service(PageWritingGapService, () => mockService);
    framework.service(
      WorkbenchService,
      () =>
        ({
          workbench: { open: workbenchOpen },
        }) as any
    );

    const addBlock = vi.fn(() => 'inserted-block-id');
    const mockNoteModel = {
      id: 'note-1',
      flavour: 'affine:note',
      props: {},
      children: [],
    };
    const mockEditor: any = {
      page: {
        getBlocksByFlavour: () => [{ model: mockNoteModel }],
        getBlock: () => undefined,
        addBlock,
        addSiblingBlocks: vi.fn(() => ['inserted-sib']),
      },
      std: null,
    };
    const doc = { id: 'page-1' } as any;

    render(
      <FrameworkRoot framework={framework.provider()}>
        <PageWritingCoachOverlay
          doc={doc}
          editorContainer={mockEditor}
          onOpenSidebarCoach={onOpenSidebarCoach}
        />
      </FrameworkRoot>
    );

    const pill = screen.getByTestId('page-writing-coach-pill');
    expect(pill.textContent).toContain('Canvas Coach');
    expect(pill.textContent).toContain('2 missing');

    fireEvent.click(pill);
    expect(screen.getByText('Muller (2023) Qualitative Trial')).toBeTruthy();
    expect(screen.getByText('Fits current section')).toBeTruthy();

    fireEvent.click(screen.getByText('Insert at Cursor'));
    expect(addBlock).toHaveBeenCalled();

    fireEvent.click(screen.getByText('Dismiss'));
    expect(dismissSuggestion).toHaveBeenCalledWith(doc, 'sugg-muller');

    fireEvent.click(screen.getByText('Full Panel'));
    expect(onOpenSidebarCoach).toHaveBeenCalled();
  });
});
