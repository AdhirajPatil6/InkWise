/**
 * @vitest-environment happy-dom
 */
import {
  type IdeaGardenDocSnapshot,
  IdeaIntelligenceService,
} from '@affine/core/modules/idea-intelligence';
import {
  type KnowledgeGapAnalysisSnapshot,
  KnowledgeGapService,
} from '@affine/core/modules/knowledge-gap';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Framework, FrameworkRoot, LiveData } from '@toeverything/infra';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ClusterInsightsPanel } from '../cluster-insights-panel';
import { DiscoveryModeDrawer } from '../discovery-mode-drawer';
import { FocusView } from '../focus-view';
import { IdeaGardenToolbar } from '../idea-garden-toolbar';
import { KnowledgeGapMapLayer } from '../knowledge-gap-map-layer';
import { KnowledgeGapPanel } from '../knowledge-gap-panel';
import { LibraryView } from '../library-view';

afterEach(cleanup);

function makeSnapshot(
  overrides: Partial<IdeaGardenDocSnapshot> = {}
): IdeaGardenDocSnapshot {
  return {
    docId: 'doc-1',
    mode: 'manual',
    activeView: 'galaxy',
    organizeStrategy: 'balanced',
    focusedClusterId: 'c1',
    collapsedFocusBranchIds: [],
    favoriteNodeIds: ['n1'],
    searchQuery: '',
    discoveryEnabled: true,
    evolutionOverlayEnabled: false,
    showConnectionWires: true,
    isAnalyzing: false,
    aiAvailable: true,
    lastError: null,
    nodes: [
      {
        id: 'n1',
        kind: 'note',
        title: 'Gamification in Education',
        description: 'Reward learners for study milestones.',
        tags: ['edu'],
        fullText: 'Gamification in Education',
        contentHash: 'h1',
        xywh: { x: 0, y: 0, w: 260, h: 140 },
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
        permanentNeighborIds: ['n2'],
        isLocked: false,
        isExcluded: false,
        isFavorite: true,
      },
      {
        id: 'n2',
        kind: 'linked-doc',
        linkedDocId: 'orig-doc-2',
        title: 'Productivity Tracking',
        description: 'Daily focus streaks.',
        tags: ['prod'],
        fullText: 'Productivity Tracking',
        contentHash: 'h2',
        xywh: { x: 340, y: 0, w: 260, h: 140 },
        createdAt: '2026-12-02T10:00:00Z',
        updatedAt: '2026-12-02T10:00:00Z',
        permanentNeighborIds: ['n1'],
        isLocked: false,
        isExcluded: false,
        isFavorite: false,
      },
      {
        id: 'n3',
        kind: 'note',
        title: 'Unconnected Standalone Note',
        description: 'Independent observation preserved in library view.',
        tags: ['solo'],
        fullText: 'Unconnected Standalone Note',
        contentHash: 'h3',
        xywh: { x: 0, y: 340, w: 260, h: 140 },
        createdAt: '2026-12-03T10:00:00Z',
        updatedAt: '2026-12-03T10:00:00Z',
        permanentNeighborIds: [],
        isLocked: false,
        isExcluded: false,
        isFavorite: false,
      },
    ],
    clusters: [
      {
        id: 'c1',
        name: 'Adaptive Learning Systems',
        isCustomName: false,
        description:
          'Combines motivation loops with personalized study tracking.',
        colorIndex: 0,
        nodeIds: ['n1', 'n2'],
        secondaryNodeIds: [],
        centroid: { x: 200, y: 70 },
        bounds: { x: -40, y: -40, w: 680, h: 240 },
        isCollapsed: false,
        subtopics: [
          {
            id: 'c1:sub:0',
            name: 'Engagement Mechanics',
            nodeIds: ['n2'],
          },
        ],
        insights: {
          mostConnectedNodeId: 'n1',
          strongestRelationships: [
            {
              sourceNodeId: 'n1',
              targetNodeId: 'n2',
              sourceTitle: 'Gamification in Education',
              targetTitle: 'Productivity Tracking',
              strength: 0.78,
              isCrossCluster: true,
            },
          ],
          recentNodeIds: ['n2', 'n1'],
          unexploredDirections: ['Explore adaptive streak recovery mechanics.'],
        },
      },
    ],
    unclusteredNodeIds: ['n3'],
    connections: [
      {
        id: 'conn-1',
        pairKey: 'n1::n2',
        sourceNodeId: 'n1',
        targetNodeId: 'n2',
        strength: 0.78,
        tier: 'strong',
        relationshipType: 'synergy',
        explanation:
          'Combine learning rewards with daily productivity streaks.',
        isCrossCluster: true,
        status: 'pending',
      },
    ],
    evolutionChains: [],
    discoverySuggestions: [
      {
        id: 'sugg-1',
        kind: 'combination',
        title: 'Rewarded Study Tracker',
        description: 'A productivity companion rewarding student milestones.',
        whySuggested:
          'Cross-cluster resonance between education and productivity.',
        relatedNodeIds: ['n1', 'n2'],
        strength: 0.82,
        status: 'pending',
      },
    ],
    excludedNodeIds: [],
    lockedNodeIds: [],
    rejectedConnectionKeys: [],
    manualClusterOverrides: {},
    canUndo: true,
    selectedClusterId: 'c1',
    selectedNodeId: null,
    ...overrides,
  };
}

describe('Idea Garden Multi-View Edgeless UI Components', () => {
  it('renders toolbar view switcher, auto organize strategies, insights, and discovery drawer actions', () => {
    const setMode = vi.fn().mockResolvedValue(undefined);
    const setViewMode = vi.fn().mockResolvedValue(undefined);
    const reorganizeAll = vi.fn().mockResolvedValue(undefined);
    const reorganizeWithStrategy = vi.fn().mockResolvedValue(undefined);
    const undoOrganization = vi.fn().mockResolvedValue(true);
    const toggleDiscoveryMode = vi.fn().mockResolvedValue(undefined);
    const createIdeaFromSuggestion = vi.fn();
    const dismissSuggestion = vi.fn().mockResolvedValue(undefined);
    const setFocusedCluster = vi.fn().mockResolvedValue(undefined);
    const setSearchQuery = vi.fn();
    const toggleConnectionWires = vi.fn().mockResolvedValue(undefined);

    const mockService = {
      setMode,
      setViewMode,
      reorganizeAll,
      reorganizeWithStrategy,
      undoOrganization,
      toggleDiscoveryMode,
      toggleEvolutionOverlay: vi.fn(),
      toggleConnectionWires,
      selectCluster: vi.fn(),
      selectNode: vi.fn(),
      renameCluster: vi.fn(),
      toggleCollapseCluster: vi.fn(),
      toggleExcludeNode: vi.fn(),
      createIdeaFromSuggestion,
      connectSuggestionIdeas: vi.fn(),
      dismissSuggestion,
      runDiscoveryMode: vi.fn(),
      acceptConnection: vi.fn(),
      rejectConnection: vi.fn(),
      setFocusedCluster,
      setSearchQuery,
    } as unknown as IdeaIntelligenceService;

    const framework = new Framework();
    framework.service(IdeaIntelligenceService, () => mockService);
    const provider = framework.provider();

    const doc = { id: 'doc-1' } as any;
    const editorContainer = { std: undefined } as any;
    const snapshot = makeSnapshot();

    render(
      <FrameworkRoot framework={provider}>
        <IdeaGardenToolbar
          doc={doc}
          editorContainer={editorContainer}
          snapshot={snapshot}
        />
        <ClusterInsightsPanel
          doc={doc}
          editorContainer={editorContainer}
          snapshot={snapshot}
          cluster={snapshot.clusters[0]}
        />
        <DiscoveryModeDrawer doc={doc} snapshot={snapshot} />
      </FrameworkRoot>
    );

    fireEvent.click(screen.getByText('Library'));
    expect(setViewMode).toHaveBeenCalledWith(doc, 'library');

    fireEvent.click(screen.getByText('Auto'));
    expect(setMode).toHaveBeenCalledWith(doc, 'auto');

    fireEvent.click(screen.getByText('Reorganize All'));
    expect(reorganizeAll).toHaveBeenCalled();

    // Open Auto Organize strategy dropdown and pick By Topic
    fireEvent.click(screen.getByText(/Auto Organize/));
    fireEvent.click(screen.getByText('By Topic'));
    expect(reorganizeWithStrategy).toHaveBeenCalledWith(
      doc,
      'topic',
      undefined
    );

    fireEvent.click(screen.getByText('Undo'));
    expect(undoOrganization).toHaveBeenCalledWith(doc);

    expect(screen.getByDisplayValue('Adaptive Learning Systems')).toBeTruthy();
    expect(screen.getByText('Rewarded Study Tracker')).toBeTruthy();

    fireEvent.click(screen.getAllByText('Create as New Idea')[0]);
    expect(createIdeaFromSuggestion).toHaveBeenCalled();

    fireEvent.click(screen.getByText('Hide Wires'));
    expect(toggleConnectionWires).toHaveBeenCalledWith(doc);

    fireEvent.click(screen.getByText('Dismiss'));
    expect(dismissSuggestion).toHaveBeenCalledWith(doc, 'sugg-1');
  });

  it('displays ALL clustered and independent documents in LibraryView with search, filters, favorites, and Grid/List toggle', () => {
    const toggleFavoriteNode = vi.fn().mockResolvedValue(undefined);
    const setSearchQuery = vi.fn();
    const setFocusedCluster = vi.fn().mockResolvedValue(undefined);

    const mockService = {
      toggleFavoriteNode,
      setSearchQuery,
      setFocusedCluster,
      setViewMode: vi.fn().mockResolvedValue(undefined),
      selectNode: vi.fn(),
    } as unknown as IdeaIntelligenceService;

    const framework = new Framework();
    framework.service(IdeaIntelligenceService, () => mockService);
    const provider = framework.provider();
    const doc = { id: 'doc-1' } as any;
    const snapshot = makeSnapshot({ activeView: 'library' });

    render(
      <FrameworkRoot framework={provider}>
        <LibraryView doc={doc} snapshot={snapshot} />
      </FrameworkRoot>
    );

    // All 3 items (including unclustered n3) must be visible
    expect(screen.getByTestId('library-item-n1')).toBeTruthy();
    expect(screen.getByTestId('library-item-n2')).toBeTruthy();
    expect(screen.getByTestId('library-item-n3')).toBeTruthy();

    // Favorites filter
    fireEvent.click(screen.getByText('★ Favorites'));
    expect(screen.getByTestId('library-item-n1')).toBeTruthy();
    expect(screen.queryByTestId('library-item-n3')).toBeNull();
    fireEvent.click(screen.getByText('★ Favorites'));

    // Grid -> List layout toggle
    fireEvent.click(screen.getByText('List'));
    expect(screen.getAllByText('Locate').length).toBe(3);

    // Toggle favorite on n2
    fireEvent.click(screen.getAllByLabelText('Mark favorite')[0]);
    expect(toggleFavoriteNode).toHaveBeenCalled();
  });

  it('renders FocusView with expandable branches and Back to Galaxy navigation', () => {
    const setViewMode = vi.fn().mockResolvedValue(undefined);
    const toggleFocusBranch = vi.fn().mockResolvedValue(undefined);

    const mockService = {
      setViewMode,
      toggleFocusBranch,
      setFocusedCluster: vi.fn().mockResolvedValue(undefined),
      selectNode: vi.fn(),
    } as unknown as IdeaIntelligenceService;

    const framework = new Framework();
    framework.service(IdeaIntelligenceService, () => mockService);
    const provider = framework.provider();
    const doc = { id: 'doc-1' } as any;
    const snapshot = makeSnapshot({ activeView: 'focus' });

    render(
      <FrameworkRoot framework={provider}>
        <FocusView doc={doc} snapshot={snapshot} />
      </FrameworkRoot>
    );

    expect(screen.getByText('Adaptive Learning Systems')).toBeTruthy();
    expect(screen.getByText('Engagement Mechanics')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Collapse Engagement Mechanics'));
    expect(toggleFocusBranch).toHaveBeenCalledWith(doc, 'c1:sub:0');

    fireEvent.click(screen.getByText('← Back to Galaxy View'));
    expect(setViewMode).toHaveBeenCalledWith(doc, 'galaxy');
  });

  it('renders KnowledgeGapPanel & KnowledgeGapMapLayer for scope selection, conflicts review, and canvas note creation', () => {
    const runAnalysis = vi.fn().mockResolvedValue(undefined);
    const reviewContradiction = vi.fn().mockResolvedValue(undefined);
    const convertGapOrQuestionToCanvasNote = vi
      .fn()
      .mockResolvedValue('gap-note-1');

    const gapSnapshot: KnowledgeGapAnalysisSnapshot = {
      analysisId: 'gap-v1',
      version: 1,
      timestamp: '2026-12-10T20:00:00Z',
      collectionFingerprint: 'fp-1',
      hasCollectionChanged: false,
      pendingSourceDeltaCount: 0,
      scope: { scopeType: 'entire_canvas', canvasDocId: 'doc-1' },
      sources: [],
      snippets: [],
      metrics: {
        scopeType: 'entire_canvas',
        scopeDescription: 'Entire Research Canvas (doc-1)',
        documentsAnalyzed: 2,
        snippetsAnalyzed: 4,
        contradictionsDetected: 1,
        isInsufficient: false,
        limitationsNote: 'Selected collection only.',
        confidenceDisclaimer: 'Not proof of literature gap.',
      },
      themes: [
        {
          id: 'theme:adaptive',
          theme: 'Adaptive',
          supportLevel: 'well_supported',
          sourceIds: ['n1', 'n2'],
          snippetIds: ['s1'],
          excerpts: [],
          coverageLabel: 'Well-supported (2 of 2 collected sources)',
          isGapInCollectedResearch: false,
        },
      ],
      facetGaps: [
        {
          id: 'gap:facet:methodology',
          category: 'underrepresented_methodology',
          title: 'Underrepresented Research Methodologies',
          description: 'No longitudinal trials in collection.',
          scopeDisclaimer: 'Gap in your collected research.',
          observedValues: ['RCT'],
          missingOrUnderrepresented: ['Longitudinal study'],
          supportingSourceIds: ['n1'],
          supportingSnippetIds: [],
          supportingExcerpts: [],
          status: 'relevant',
          linkedCanvasNodeIds: [],
          canvasNoteId: null,
        },
      ],
      contradictions: [
        {
          id: 'contradiction:n1::n2',
          pairKey: 'n1::n2',
          topic: 'Adaptive Retention',
          claims: [
            {
              sourceId: 'n1',
              sourceTitle: 'Paper A',
              snippetId: 's1',
              claimText: 'Improves retention',
              excerpt: 'Adaptive feedback improves retention.',
              pageNumber: 3,
              methodology: 'RCT',
            },
            {
              sourceId: 'n2',
              sourceTitle: 'Paper B',
              snippetId: 's2',
              claimText: 'No significant improvement',
              excerpt: 'No significant improvement in novices.',
              pageNumber: 7,
              methodology: 'Qualitative',
            },
          ],
          methodologyDifferences: ['Paper A: RCT vs Paper B: Qualitative'],
          populationContextDifferences: [],
          possibleExplanations: [
            'Methodology difference may explain variance.',
          ],
          reviewStatus: 'pending',
          requiresResearcherReview: true,
        },
      ],
      researchQuestions: [
        {
          id: 'rq:1',
          question: 'How does tutoring duration affect novice retention?',
          whyEmerged: 'Opposing findings across RCT and qualitative cohorts.',
          supportingEvidenceIds: ['s1', 's2'],
          relatedSourceIds: ['n1', 'n2'],
          missingEvidence: 'Longitudinal cohort trial',
          additionalResearchNeeded: 'Controlled study',
          nextActions: {
            suggestedKeywords: ['adaptive', 'longitudinal'],
            sourceTypesToSearch: ['RCT'],
            questionsToInvestigate: ['Duration moderator'],
            populationsOrContexts: ['Novices'],
            methodologiesToExplore: ['Longitudinal study'],
          },
          confidenceLevel: 'preliminary',
          limitations: 'AI-generated question.',
          isAiGenerated: true,
          status: 'relevant',
          linkedCanvasNodeIds: [],
          canvasNoteId: null,
        },
      ],
      versionDiff: null,
      externalRecommendations: [],
      feedbackByKey: {},
      linkedCanvasEdges: [],
      gapMapEnabled: true,
      isAnalyzing: false,
      lastError: null,
    };

    const mockGapService = {
      // eslint-disable-next-line rxjs/finnish
      getSnapshot$() {
        return new LiveData(gapSnapshot);
      },
      binSnippets$: new LiveData([]),
      initialize: vi.fn().mockResolvedValue(undefined),
      checkForCollectionChanges: vi.fn().mockResolvedValue(false),
      runAnalysis,
      reviewContradiction,
      setGapStatus: vi.fn().mockResolvedValue(undefined),
      editResearchQuestion: vi.fn().mockResolvedValue(undefined),
      convertGapOrQuestionToCanvasNote,
      connectGapToCanvasObject: vi.fn().mockResolvedValue('conn-g1'),
      toggleGapMap: vi.fn(),
      searchExternalLiterature: vi.fn().mockResolvedValue([]),
      removeSnippetFromBin: vi.fn().mockResolvedValue(undefined),
    } as unknown as KnowledgeGapService;

    const framework = new Framework();
    framework.service(KnowledgeGapService, () => mockGapService);
    const provider = framework.provider();
    const doc = { id: 'doc-1' } as any;
    const gardenSnap = makeSnapshot();

    render(
      <FrameworkRoot framework={provider}>
        <KnowledgeGapMapLayer
          gardenSnapshot={gardenSnap}
          gapSnapshot={gapSnapshot}
        />
        <KnowledgeGapPanel
          scopeKey="doc-1"
          doc={doc}
          gardenSnapshot={gardenSnap}
        />
      </FrameworkRoot>
    );

    expect(screen.getByTestId('knowledge-gap-map-layer')).toBeTruthy();
    expect(screen.getByTestId('knowledge-gap-panel')).toBeTruthy();

    fireEvent.click(screen.getByText('Refresh Analysis'));
    expect(runAnalysis).toHaveBeenCalled();

    fireEvent.click(screen.getByText('Conflicts (1)'));
    fireEvent.click(screen.getByText('Confirm Conflict'));
    expect(reviewContradiction).toHaveBeenCalledWith(
      'doc-1',
      'contradiction:n1::n2',
      'confirmed_contradiction'
    );

    fireEvent.click(screen.getByText('Questions (1)'));
    fireEvent.click(screen.getByText('Convert to Canvas Note'));
    expect(convertGapOrQuestionToCanvasNote).toHaveBeenCalled();
  });
});
