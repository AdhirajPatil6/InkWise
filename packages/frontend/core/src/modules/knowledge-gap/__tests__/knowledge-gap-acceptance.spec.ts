/**
 * @vitest-environment happy-dom
 */
import { NoteDisplayMode } from '@blocksuite/affine/model';
import { Framework, LiveData } from '@toeverything/infra';
import { describe, expect, it, vi } from 'vitest';

import { WorkspaceServerService } from '../../cloud';
import { IdeaEmbeddingService } from '../../idea-intelligence/services/embedding';
import { IdeaExtractorService } from '../../idea-intelligence/services/extractor';
import { CacheStorage } from '../../storage';
import { WorkspaceService } from '../../workspace';
import { KnowledgeGapAnalyzerService } from '../services/gap-analyzer';
import { KnowledgeGapService } from '../services/knowledge-gap';
import { ScopeCollectorService } from '../services/scope-collector';

function makeMockCanvasStore(
  initialNotes: Array<{ id: string; xywh: string; text: string }>
) {
  const blocksValue: Record<string, any> = {};
  for (const n of initialNotes) {
    blocksValue[n.id] = {
      model: {
        id: n.id,
        flavour: 'affine:note',
        props: {
          xywh: n.xywh,
          displayMode: NoteDisplayMode.DocAndEdgeless,
          createdAt: 1733000000000,
        },
        children: [
          {
            id: `${n.id}-p1`,
            flavour: 'affine:paragraph',
            text: { toString: () => n.text },
            children: [],
          },
        ],
      },
    };
  }

  const connectors: any[] = [];
  const surfaceModel = {
    id: 'surface-1',
    flavour: 'affine:surface',
    props: {},
    getElementsByType: (type: string) =>
      type === 'connector' ? connectors : [],
    getElementById: () => undefined,
    updateElement: vi.fn(),
    addElement: vi.fn((props: any) => {
      const id = `conn-${connectors.length + 1}`;
      connectors.push({ ...props, id });
      return id;
    }),
  };
  blocksValue['surface-1'] = { model: surfaceModel };

  return {
    root: { id: 'root-1' },
    readonly: false,
    blocks: { value: blocksValue },
    getBlocksByFlavour: (flavour: string) =>
      Object.values(blocksValue).filter(
        (b: any) => b.model.flavour === flavour
      ),
    getBlock: (id: string) => blocksValue[id],
    updateBlock: vi.fn(),
    addBlock: vi.fn((flavour: string, props: any) => {
      const id = `new-note-${Object.keys(blocksValue).length}`;
      blocksValue[id] = {
        model: {
          id,
          flavour,
          props,
          children: [],
        },
      };
      return id;
    }),
    transact: (fn: () => void) => fn(),
  } as any;
}

function createHarness() {
  const cacheMap = new Map<string, any>();
  const framework = new Framework();
  framework
    .service(
      WorkspaceService,
      () => ({ workspace: { id: 'ws-gap', flavour: 'local' } }) as any
    )
    .service(WorkspaceServerService, () => ({ server: null }) as any)
    .impl(CacheStorage, {
      get: vi.fn(async (k: string) => cacheMap.get(k) ?? null),
      set: vi.fn(async (k: string, v: any) => {
        cacheMap.set(k, v);
      }),
      keys: vi.fn(async () => Array.from(cacheMap.keys())),
      del: vi.fn(async (k: string) => {
        cacheMap.delete(k);
      }),
      clear: vi.fn(async () => {
        cacheMap.clear();
      }),
      watch: vi.fn(() => () => undefined),
    } as any)
    .service(IdeaExtractorService)
    .service(IdeaEmbeddingService, [])
    .service(ScopeCollectorService, [IdeaExtractorService])
    .service(KnowledgeGapAnalyzerService, [IdeaEmbeddingService])
    .service(KnowledgeGapService, [
      WorkspaceService,
      WorkspaceServerService,
      CacheStorage,
      ScopeCollectorService,
      KnowledgeGapAnalyzerService,
      IdeaExtractorService,
    ]);

  const provider = framework.provider();
  return {
    gapService: provider.get(KnowledgeGapService),
    collector: provider.get(ScopeCollectorService),
    cacheMap,
  };
}

describe('InkWise Knowledge Gap Detector & Research Intelligence — End-to-End Acceptance Suite', () => {
  it('covers research canvas + bin snippets, grounds themes & gaps, detects conflicts safely, generates AI questions, preserves feedback on refresh, and leaves unrelated canvas objects untouched', async () => {
    const { gapService } = createHarness();

    // 1. Create research canvas with multiple papers + an unrelated canvas card
    const store = makeMockCanvasStore([
      {
        id: 'paper-note-1',
        xywh: '[40,40,280,150]',
        text: 'Tutoring RCT Evaluation 2022\nRandomized controlled trial with undergraduate students in North America showed adaptive tutoring feedback significantly improves retention accuracy. Limitation: short duration bias.',
      },
      {
        id: 'paper-note-2',
        xywh: '[400,40,280,150]',
        text: 'Adaptive Tutoring Classroom Trial 2023\nQualitative case study in Europe found adaptive tutoring retention showed no significant improvement for novice students in unstructured classrooms. What long-term longitudinal effects occur after 12 months?',
      },
      {
        id: 'paper-note-3',
        xywh: '[760,40,280,150]',
        text: 'Retrieval Practice Benchmark 2022\nQuantitative benchmark confirmed spaced adaptive tutoring practice reduces student error rates. Rare mention: blockchain credentialing pilot.',
      },
      {
        id: 'unrelated-note-99',
        xywh: '[1200,900,240,120]',
        text: 'Personal Grocery Reminder\nBuy coffee beans and oats on Friday.',
      },
    ]);

    const doc: any = {
      id: 'canvas-doc-1',
      blockSuiteDoc: store,
      meta$: new LiveData({ title: 'EdTech Systematic Research Canvas' }),
    };

    // 2. Collect Research Bin snippets & verify explicit scope isolation
    const snip1 = await gapService.addSnippetToBin({
      sourceId: 'paper:p1',
      sourceKind: 'research_paper',
      sourceTitle: 'Smith et al. (2022) — Tutoring RCT',
      paperId: 'p1',
      pageNumber: 4,
      excerpt:
        'Adaptive tutoring feedback significantly improves undergraduate retention accuracy in randomized controlled trial cohorts.',
      methodology: 'Randomized controlled trial',
      population: 'undergraduate students',
      tags: ['adaptive', 'tutoring'],
    });
    const snip2 = await gapService.addSnippetToBin({
      sourceId: 'paper:p2',
      sourceKind: 'research_paper',
      sourceTitle: 'Muller (2023) — Classroom Study',
      paperId: 'p2',
      pageNumber: 11,
      excerpt:
        'Adaptive tutoring feedback showed no significant improvement in novice retention accuracy in qualitative case studies. Small sample limitation prevents generalizability.',
      methodology: 'Qualitative case study',
      population: 'novices',
      tags: ['adaptive', 'tutoring'],
    });

    // Scoped to ONLY selected canvas objects (excluding unrelated-note-99!)
    const scopedCanvasSnap = await gapService.runAnalysis(
      doc.id,
      {
        scopeType: 'selected_canvas_objects',
        canvasDocId: doc.id,
        selectedCanvasNodeIds: ['paper-note-1', 'paper-note-2', 'paper-note-3'],
      },
      doc
    );

    expect(scopedCanvasSnap.lastError).toBeNull();
    // 3 & 4. Themes grounded in collected sources; unrelated note excluded silently
    expect(scopedCanvasSnap.sources.map(s => s.id)).toEqual([
      'paper-note-1',
      'paper-note-2',
      'paper-note-3',
    ]);
    expect(
      scopedCanvasSnap.sources.some(s => s.id === 'unrelated-note-99')
    ).toBe(false);
    expect(scopedCanvasSnap.metrics.documentsAnalyzed).toBe(3);
    expect(scopedCanvasSnap.metrics.isInsufficient).toBe(false);

    const wellSupported = scopedCanvasSnap.themes.filter(
      t => t.supportLevel === 'well_supported'
    );
    expect(wellSupported.length).toBeGreaterThan(0);
    for (const wt of wellSupported) {
      expect(wt.sourceIds.length).toBeGreaterThanOrEqual(2);
      expect(wt.excerpts.length).toBeGreaterThan(0);
    }

    // 5. Underrepresented themes, methodologies, populations, regions, limitations, unanswered questions
    expect(
      scopedCanvasSnap.facetGaps.some(
        g =>
          g.scopeDisclaimer.includes('Gap in your collected research') &&
          g.category === 'underrepresented_methodology'
      )
    ).toBe(true);
    expect(
      scopedCanvasSnap.facetGaps.some(
        g => g.category === 'underrepresented_population'
      )
    ).toBe(true);
    expect(
      scopedCanvasSnap.facetGaps.some(g => g.category === 'repeated_limitation')
    ).toBe(true);
    expect(
      scopedCanvasSnap.facetGaps.some(g => g.category === 'unanswered_question')
    ).toBe(true);

    // 6. Conflicting findings across Research Bin snippets with page numbers & methodology diff
    const binSnap = await gapService.runAnalysis(
      'bin-scope',
      {
        scopeType: 'research_bin_snippets',
        selectedSnippetIds: [snip1.id, snip2.id],
      },
      doc
    );
    expect(binSnap.contradictions.length).toBeGreaterThanOrEqual(1);
    const conflict = binSnap.contradictions[0];
    expect(conflict.reviewStatus).toBe('pending');
    expect(conflict.requiresResearcherReview).toBe(true);
    expect(
      conflict.claims.map(c => c.pageNumber).sort((a, b) => (a ?? 0) - (b ?? 0))
    ).toEqual([4, 11]);
    expect(conflict.methodologyDifferences.length).toBeGreaterThan(0);
    expect(conflict.possibleExplanations.length).toBeGreaterThan(0);

    // Confirm researcher review on contradiction and verify persistence
    await gapService.reviewContradiction(
      'bin-scope',
      conflict.id,
      'confirmed_contradiction',
      'Confirmed conflict on adaptive tutoring retention across novice vs undergraduate cohorts.'
    );
    expect(
      gapService.getSnapshot$('bin-scope').value.contradictions[0].reviewStatus
    ).toBe('confirmed_contradiction');

    // 7 & 8. Potential AI-suggested research questions grounded in sources & source navigation IDs
    expect(scopedCanvasSnap.researchQuestions.length).toBeGreaterThan(0);
    const firstQ = scopedCanvasSnap.researchQuestions[0];
    expect(firstQ.isAiGenerated).toBe(true);
    expect(firstQ.relatedSourceIds.length).toBeGreaterThan(0);
    expect(firstQ.nextActions.suggestedKeywords.length).toBeGreaterThan(0);

    // Researcher provides feedback & edits research question before refresh
    await gapService.setGapStatus(doc.id, firstQ.id, 'under_investigation');
    await gapService.editResearchQuestion(
      doc.id,
      firstQ.id,
      'Custom Edited Question: How does tutoring duration moderate retention in novice vs undergraduate cohorts?'
    );

    // 12. Convert research question to canvas note + connect without moving unrelated objects
    const unrelatedBefore =
      store.blocks.value['unrelated-note-99'].model.props.xywh;
    const noteId = await gapService.convertGapOrQuestionToCanvasNote(doc, {
      id: firstQ.id,
      title: 'Gap Question Note',
      body: firstQ.whyEmerged,
    });
    expect(noteId).toBeTruthy();
    const connId = await gapService.connectGapToCanvasObject(doc, {
      gapId: firstQ.id,
      gapTitle: firstQ.question,
      gapBody: firstQ.whyEmerged,
      targetCanvasNodeId: 'paper-note-1',
    });
    expect(connId).toBeTruthy();
    // Unrelated note position and updateBlock never mutated!
    expect(store.blocks.value['unrelated-note-99'].model.props.xywh).toBe(
      unrelatedBefore
    );
    expect(store.updateBlock).not.toHaveBeenCalled();

    // 9 & 10. Add a new paper card, detect collection change, refresh & verify feedback preserved!
    store.blocks.value['paper-note-4'] = {
      model: {
        id: 'paper-note-4',
        flavour: 'affine:note',
        props: {
          xywh: '[40,260,280,150]',
          displayMode: NoteDisplayMode.DocAndEdgeless,
          createdAt: 1734000000000,
        },
        children: [
          {
            id: 'paper-note-4-p1',
            flavour: 'affine:paragraph',
            text: {
              toString: () =>
                'Longitudinal Blockchain Credentialing Study 2024\nMulti-year South Asia study replicating blockchain credentialing and adaptive tutoring outcomes across 12 months.',
            },
            children: [],
          },
        ],
      },
    };

    const changed = await gapService.checkForCollectionChanges(
      doc.id,
      {
        scopeType: 'selected_canvas_objects',
        canvasDocId: doc.id,
        selectedCanvasNodeIds: [
          'paper-note-1',
          'paper-note-2',
          'paper-note-3',
          'paper-note-4',
        ],
      },
      doc
    );
    expect(changed).toBe(true);

    const v2Snap = await gapService.runAnalysis(
      doc.id,
      {
        scopeType: 'selected_canvas_objects',
        canvasDocId: doc.id,
        selectedCanvasNodeIds: [
          'paper-note-1',
          'paper-note-2',
          'paper-note-3',
          'paper-note-4',
        ],
      },
      doc
    );

    expect(v2Snap.version).toBe(2);
    expect(v2Snap.versionDiff).not.toBeNull();
    expect(v2Snap.versionDiff?.addedSourceIds).toContain('paper-note-4');
    expect(v2Snap.versionDiff?.preservedFeedbackCount).toBeGreaterThan(0);

    const preservedQ = v2Snap.researchQuestions.find(q => q.id === firstQ.id);
    expect(preservedQ?.status).toBe('under_investigation');
    expect(preservedQ?.editedQuestion).toContain('Custom Edited Question');
  });

  it('11. gracefully reports limitations when research collection is empty or insufficient', async () => {
    const { gapService } = createHarness();
    const emptyDoc: any = {
      id: 'empty-doc',
      blockSuiteDoc: makeMockCanvasStore([]),
      meta$: new LiveData({ title: 'Empty Canvas' }),
    };

    const snapEmpty = await gapService.runAnalysis(
      'empty-doc',
      { scopeType: 'entire_canvas', canvasDocId: 'empty-doc' },
      emptyDoc
    );
    expect(snapEmpty.lastError).toBeNull();
    expect(snapEmpty.metrics.isInsufficient).toBe(true);
    expect(snapEmpty.metrics.insufficiencyReason).toContain('No documents');
    expect(snapEmpty.facetGaps).toEqual([]);
    expect(snapEmpty.contradictions).toEqual([]);
  });

  it('supports paper_collection and literature_matrix scopes with explicit scope isolation', async () => {
    const mockPapers = [
      {
        id: 'paper-a',
        projectId: 'proj-1',
        title: 'Spaced Retrieval RCT 2021',
        abstract:
          'Randomized controlled trial with undergraduate students in North America demonstrating significant learning retention improvement.',
        methodology: 'Randomized controlled trial',
        findingsSummary: 'Improves delayed recall accuracy significantly.',
        limitations: 'Single university semester cohort.',
        year: 2021,
        authors: ['Alice Doe'],
        tags: ['retrieval', 'retention'],
      },
      {
        id: 'paper-b',
        projectId: 'proj-1',
        title: 'Field Deployment Evaluation 2023',
        abstract:
          'Observational cohort in South Asia where unstructured spaced retrieval showed no significant retention gain for novice learners.',
        methodology: 'Observational cohort',
        findingsSummary: 'Did not improve recall without guided scaffolding.',
        limitations: 'Small rural clinic sample size.',
        year: 2023,
        authors: ['Raj Patel'],
        tags: ['retrieval', 'retention'],
      },
    ];
    const mockAnnotations: Record<string, any[]> = {
      'paper-a': [
        {
          id: 'ann-1',
          paperId: 'paper-a',
          pageNumber: 7,
          selectedText:
            'Spaced retrieval significantly improves retention accuracy in randomized controlled cohorts.',
          tags: ['retention'],
          createdAt: '2026-01-01T00:00:00Z',
        },
      ],
      'paper-b': [
        {
          id: 'ann-2',
          paperId: 'paper-b',
          pageNumber: 14,
          selectedText:
            'Spaced retrieval showed no significant retention improvement in observational novice cohorts.',
          tags: ['retention'],
          createdAt: '2026-01-02T00:00:00Z',
        },
      ],
    };
    const mockMatrixEntries = [
      {
        id: 'mat-1',
        projectId: 'proj-1',
        paperId: 'paper-a',
        paperTitle: 'Spaced Retrieval RCT 2021',
        authors: ['Alice Doe'],
        year: 2021,
        methodology: 'Randomized controlled trial',
        dataset: 'Undergraduates (N=120)',
        keyFindings: 'Improves retrieval retention significantly.',
        limitations: 'Short 6-week duration bias.',
      },
      {
        id: 'mat-2',
        projectId: 'proj-1',
        paperId: 'paper-b',
        paperTitle: 'Field Deployment Evaluation 2023',
        authors: ['Raj Patel'],
        year: 2023,
        methodology: 'Observational cohort',
        dataset: 'Novices (N=28)',
        keyFindings: 'Did not improve retrieval retention without scaffolding.',
        limitations: 'Small sample size limits generalizability.',
      },
    ];

    const cacheMap = new Map<string, any>();
    // Register via factory so mockResearchService sits explicitly in constructor slot 7
    const f2 = new Framework();
    const mockResearchService = {
      papers$: new LiveData(mockPapers),
      literatureEntries$: new LiveData(mockMatrixEntries),
      listPapers: vi.fn(async () => mockPapers),
      listLiteratureReviewEntries: vi.fn(async () => mockMatrixEntries),
      listAnnotations: vi.fn(async (pid: string) => mockAnnotations[pid] ?? []),
    } as any;
    f2.service(
      WorkspaceService,
      () => ({ workspace: { id: 'ws-res', flavour: 'local' } }) as any
    )
      .service(WorkspaceServerService, () => ({ server: null }) as any)
      .impl(CacheStorage, {
        get: vi.fn(async (k: string) => cacheMap.get(k) ?? null),
        set: vi.fn(async (k: string, v: any) => {
          cacheMap.set(k, v);
        }),
        keys: vi.fn(async () => Array.from(cacheMap.keys())),
        del: vi.fn(async (k: string) => {
          cacheMap.delete(k);
        }),
        clear: vi.fn(async () => {
          cacheMap.clear();
        }),
        watch: vi.fn(() => () => undefined),
      } as any)
      .service(IdeaExtractorService)
      .service(IdeaEmbeddingService, [])
      .service(ScopeCollectorService, [IdeaExtractorService])
      .service(KnowledgeGapAnalyzerService, [IdeaEmbeddingService])
      .service(
        KnowledgeGapService,
        ((provider: any) =>
          new KnowledgeGapService(
            provider.get(WorkspaceService),
            provider.get(WorkspaceServerService),
            provider.get(CacheStorage),
            provider.get(ScopeCollectorService),
            provider.get(KnowledgeGapAnalyzerService),
            provider.get(IdeaExtractorService),
            mockResearchService
          )) as any
      );

    const gapService = f2.provider().get(KnowledgeGapService);

    const paperSnap = await gapService.runAnalysis('paper-scope', {
      scopeType: 'paper_collection',
      paperIds: ['paper-a', 'paper-b'],
    });
    expect(paperSnap.lastError).toBeNull();
    expect(paperSnap.metrics.documentsAnalyzed).toBe(2);
    expect(
      paperSnap.contradictions.some(c =>
        c.claims.some(cl => cl.pageNumber === 7 || cl.pageNumber === 14)
      )
    ).toBe(true);

    const matrixSnap = await gapService.runAnalysis('matrix-scope', {
      scopeType: 'literature_matrix',
      projectId: 'proj-1',
    });
    expect(matrixSnap.lastError).toBeNull();
    expect(matrixSnap.metrics.documentsAnalyzed).toBe(2);
    expect(matrixSnap.metrics.scopeDescription).toContain(
      'Literature Review Matrix'
    );
    expect(matrixSnap.facetGaps.length).toBeGreaterThan(0);
  });
});
