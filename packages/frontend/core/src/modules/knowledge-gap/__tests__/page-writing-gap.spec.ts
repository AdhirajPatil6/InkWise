/**
 * @vitest-environment happy-dom
 */
import { NoteDisplayMode } from '@blocksuite/affine/model';
import { Framework, LiveData } from '@toeverything/infra';
import { describe, expect, it, vi } from 'vitest';

import { WorkspaceServerService } from '../../cloud';
import { DocsService } from '../../doc';
import { IdeaEmbeddingService } from '../../idea-intelligence/services/embedding';
import { IdeaExtractorService } from '../../idea-intelligence/services/extractor';
import { CacheStorage } from '../../storage';
import { WorkspaceService } from '../../workspace';
import { KnowledgeGapAnalyzerService } from '../services/gap-analyzer';
import { KnowledgeGapService } from '../services/knowledge-gap';
import { PageWritingGapService } from '../services/page-writing-gap';
import { ScopeCollectorService } from '../services/scope-collector';

function makeStore(opts: {
  notes?: Array<{
    id: string;
    xywh?: string;
    displayMode?: NoteDisplayMode;
    paragraphs: Array<{ id: string; type?: string; text: string }>;
  }>;
  shapes?: Array<{ id: string; text: string; xywh: string }>;
  mindmaps?: Array<{ id: string; children: any }>;
  frames?: Array<{ id: string; title: string; xywh: string }>;
}) {
  const blocksValue: Record<string, any> = {};

  for (const note of opts.notes ?? []) {
    const children = note.paragraphs.map(p => ({
      id: p.id,
      flavour: 'affine:paragraph',
      type: p.type ?? 'text',
      props: { type: p.type ?? 'text' },
      text: { toString: () => p.text },
      children: [],
    }));
    blocksValue[note.id] = {
      model: {
        id: note.id,
        flavour: 'affine:note',
        props: {
          xywh: note.xywh ?? '[0,0,480,260]',
          displayMode: note.displayMode ?? NoteDisplayMode.DocOnly,
          createdAt: 1733000000000,
        },
        children,
      },
    };
    for (const c of children) {
      blocksValue[c.id] = { model: c };
    }
  }

  for (const frame of opts.frames ?? []) {
    blocksValue[frame.id] = {
      model: {
        id: frame.id,
        flavour: 'affine:frame',
        props: {
          xywh: frame.xywh,
          title: { toString: () => frame.title },
        },
        children: [],
      },
    };
  }

  const shapes = opts.shapes ?? [];
  const mindmaps = opts.mindmaps ?? [];

  const surfaceModel = {
    id: 'surface-1',
    flavour: 'affine:surface',
    props: {},
    getElementsByType: (type: string) => {
      if (type === 'shape') return shapes;
      if (type === 'mindmap') return mindmaps;
      return [];
    },
    getElementById: (id: string) =>
      shapes.find(s => s.id === id) ?? mindmaps.find(m => m.id === id),
  };
  blocksValue['surface-1'] = { model: surfaceModel };

  return {
    root: { id: 'root-1' },
    blocks: { value: blocksValue },
    slots: {
      blockUpdated: {
        subscribe: vi.fn(() => ({ unsubscribe: vi.fn() })),
      },
    },
    getBlocksByFlavour: (flavour: string) =>
      Object.values(blocksValue).filter(
        (b: any) => b.model.flavour === flavour
      ),
    getBlock: (id: string) => blocksValue[id],
  } as any;
}

describe('PageWritingGapService (Page View Live Canvas Writing Coach)', () => {
  it('identifies missing canvas materials & facet gaps while writing, ranks active-section matches first, and updates live as draft expands', async () => {
    const activePageStore = makeStore({
      notes: [
        {
          id: 'page-body-note',
          displayMode: NoteDisplayMode.DocOnly,
          paragraphs: [
            { id: 'h-intro', type: 'h1', text: 'Introduction' },
            {
              id: 'p-intro',
              type: 'text',
              text: 'Adaptive tutoring systems dynamically personalize feedback for university learners.',
            },
            { id: 'h-method', type: 'h1', text: 'Methodology & Evaluation' },
            {
              id: 'p-method',
              type: 'text',
              text: 'In this section we evaluate randomized controlled trial retention outcomes.',
            },
          ],
        },
        {
          id: 'same-doc-edgeless-note',
          displayMode: NoteDisplayMode.EdgelessOnly,
          xywh: '[500,80,280,150]',
          paragraphs: [
            {
              id: 'edgeless-p1',
              text: 'Spaced Repetition Decay Formula\nInterleaved spaced repetition reduces student decay error rates over four weeks.',
            },
          ],
        },
      ],
      mindmaps: [
        {
          id: 'mm-1',
          children: {
            text: 'Tutoring Architecture Mindmap',
            children: [
              { text: 'Bayesian Knowledge Tracing' },
              { text: 'Real-Time Hint Calibration' },
            ],
          },
        },
      ],
    });

    const boardDocStore = makeStore({
      notes: [
        {
          id: 'board-card-1',
          displayMode: NoteDisplayMode.DocAndEdgeless,
          paragraphs: [
            {
              id: 'bc-1',
              text: 'Muller (2023) Qualitative Classroom Case Study\nQualitative case study with novices failed to improve adaptive tutoring retention in unstructured classrooms. Small sample size limitation restricts generalizability. [@muller2023]',
            },
          ],
        },
        {
          id: 'board-card-2',
          displayMode: NoteDisplayMode.DocAndEdgeless,
          paragraphs: [
            {
              id: 'bc-2',
              text: 'Smith (2022) Tutoring RCT\nRandomized controlled trial significantly improves retention accuracy for undergraduate students. [@smith2022]',
            },
          ],
        },
      ],
    });

    const activeDoc: any = {
      id: 'page-doc-1',
      blockSuiteDoc: activePageStore,
      meta$: new LiveData({ title: 'Adaptive Tutoring Paper Draft' }),
      primaryMode$: new LiveData('page'),
      getPrimaryMode: () => 'page',
    };

    const boardDoc: any = {
      id: 'canvas-board-1',
      blockSuiteDoc: boardDocStore,
      meta$: new LiveData({ title: 'Tutoring Literature Canvas' }),
      primaryMode$: new LiveData('edgeless'),
      getPrimaryMode: () => 'edgeless',
    };

    const cacheMap = new Map<string, any>();
    const framework = new Framework();
    framework
      .service(
        WorkspaceService,
        () => ({ workspace: { id: 'ws-page', flavour: 'local' } }) as any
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
      ])
      .service(DocsService, (() => ({
        list: {
          docs$: new LiveData([activeDoc, boardDoc]),
        },
        loaded: (id: string) =>
          id === boardDoc.id ? { doc: boardDoc, release: vi.fn() } : null,
        open: vi.fn((id: string) => ({
          doc: id === boardDoc.id ? boardDoc : activeDoc,
          release: vi.fn(),
        })),
      })) as any)
      .service(PageWritingGapService, [
        WorkspaceService,
        WorkspaceServerService,
        IdeaExtractorService,
        IdeaEmbeddingService,
        KnowledgeGapService,
        DocsService,
      ]);

    const provider = framework.provider();
    const gapService = provider.get(KnowledgeGapService);
    await gapService.addSnippetToBin({
      sourceId: 'paper-k12',
      sourceKind: 'research_paper',
      sourceTitle: 'Lee (2024) Rural K-12 Trial',
      excerpt:
        'Cross-sectional observational study with k-12 learners in rural schools found offline caching essential.',
      methodology: 'Observational cohort',
      population: 'k-12 learners',
      tags: ['k12', 'offline'],
    });

    const coach = provider.get(PageWritingGapService);
    coach.setActiveBlock(activeDoc.id, 'p-method');

    const snap1 = coach.analyzePageWriting(activeDoc);

    // Collects same-doc EdgelessOnly + surface mindmap + workspace canvas board + Research Bin
    expect(snap1.totalCanvasMaterials).toBeGreaterThanOrEqual(4);
    expect(snap1.missingCount).toBeGreaterThanOrEqual(2);

    // Mind map should be marked visually embeddable
    const mmSuggestion = snap1.suggestions.find(
      s => s.material.kind === 'mindmap'
    );
    expect(mmSuggestion).toBeDefined();
    expect(mmSuggestion?.canEmbedVisual).toBe(true);

    // Muller qualitative conflict & limitation reminder should be detected
    expect(
      snap1.suggestions.some(
        s =>
          s.material.title.includes('Muller') &&
          (s.status === 'missing' || s.status === 'partial')
      )
    ).toBe(true);
    expect(
      snap1.facetReminders.some(
        r => r.category === 'conflict' || r.category === 'limitation'
      )
    ).toBe(true);

    // Simulate user writing / inserting Muller qualitative findings & citation into draft
    activePageStore.blocks.value['p-added'] = {
      model: {
        id: 'p-added',
        flavour: 'affine:paragraph',
        type: 'text',
        props: { type: 'text' },
        text: {
          toString: () =>
            'However, Muller (2023) qualitative classroom case study with novices failed to improve adaptive tutoring retention in unstructured classrooms due to small sample size limitation [@muller2023].',
        },
        children: [],
      },
    };
    activePageStore.blocks.value['page-body-note'].model.children.push(
      activePageStore.blocks.value['p-added'].model
    );

    const snap2 = coach.analyzePageWriting(activeDoc);
    const mullerAfter = snap2.suggestions.find(s =>
      s.material.title.includes('Muller')
    );
    expect(mullerAfter?.status).toBe('covered');
    expect(snap2.coveredCount).toBeGreaterThan(snap1.coveredCount);
    expect(snap2.coveragePercent).toBeGreaterThan(snap1.coveragePercent);

    // Test Dismiss & Restore
    const targetToDismiss = snap2.suggestions.find(
      s => s.status === 'missing'
    )!;
    coach.dismissSuggestion(activeDoc, targetToDismiss.id);
    expect(
      coach
        .getSnapshot$(activeDoc.id)
        .value.suggestions.find(s => s.id === targetToDismiss.id)?.status
    ).toBe('dismissed');

    coach.restoreSuggestion(activeDoc, targetToDismiss.id);
    expect(
      coach
        .getSnapshot$(activeDoc.id)
        .value.suggestions.find(s => s.id === targetToDismiss.id)?.status
    ).not.toBe('dismissed');
  });
});
