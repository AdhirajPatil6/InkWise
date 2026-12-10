import ava from 'ava';

import { IdeaGardenService } from '../../plugins/idea-garden/services/idea-garden.service';
import { IdeaGardenAiService } from '../../plugins/idea-garden/services/idea-garden-ai.service';

ava(
  'IdeaGardenAiService degrades gracefully when Gemini API key is absent',
  async t => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
      const aiService = new IdeaGardenAiService(undefined);
      t.false(aiService.hasApiKey());

      const emb = await aiService.embedNodeText('Gamification in education');
      t.is(emb, null);

      const synth = await aiService.synthesizeCanvasIntelligence({
        nodes: [],
        clusters: [],
        candidatePairs: [],
        evolutionPairs: [],
        includeEmbeddings: true,
        includeAiSynthesis: true,
      });
      t.deepEqual(synth, { clusters: [], connections: [], evolutions: [] });
    } finally {
      if (prevKey !== undefined) {
        process.env.GEMINI_API_KEY = prevKey;
      }
    }
  }
);

ava(
  'IdeaGardenService reuses cached embeddings by contentHash and persists undo runs',
  async t => {
    const storedEmbeddings = [
      {
        nodeId: 'n1',
        contentHash: 'hash-1',
        embeddingJson: [0.6, 0.8],
      },
    ];
    const savedRuns: any[] = [];
    let embedCalls = 0;

    const mockModels: any = {
      ideaGarden: {
        getNodeEmbeddings: async () => storedEmbeddings,
        upsertNodeEmbedding: async (data: any) => {
          storedEmbeddings.push(data);
          return data;
        },
        saveOrganizationRun: async (data: any) => {
          const run = { id: 'run-1', undone: false, ...data };
          savedRuns.push(run);
          return run;
        },
        getLatestUndoableRun: async () =>
          savedRuns.find(r => !r.undone) ?? null,
        markRunUndone: async (id: string) => {
          const r = savedRuns.find(x => x.id === id);
          if (r) r.undone = true;
          return r;
        },
      },
    };

    const mockAc: any = {
      user: () => ({
        workspace: () => ({
          assert: async () => undefined,
          doc: () => ({ assert: async () => undefined }),
        }),
      }),
    };

    const mockAi: any = {
      hasApiKey: () => true,
      embedNodeText: async () => {
        embedCalls++;
        return [0.1, 0.9];
      },
      synthesizeCanvasIntelligence: async () => ({
        clusters: [],
        connections: [],
        evolutions: [],
      }),
    };

    const service = new IdeaGardenService(mockModels, mockAc, mockAi);
    const res = await service.analyzeCanvas('u1', 'ws1', 'doc1', {
      nodes: [
        {
          id: 'n1',
          kind: 'note',
          title: 'Cached note',
          description: '',
          tags: [],
          fullText: 'Cached note',
          contentHash: 'hash-1',
        },
        {
          id: 'n2',
          kind: 'note',
          title: 'Fresh note',
          description: '',
          tags: [],
          fullText: 'Fresh note',
          contentHash: 'hash-2',
        },
      ],
      includeEmbeddings: true,
      includeAiSynthesis: false,
    });

    t.is(res.cacheHits, 1);
    t.is(res.newlyEmbedded, 1);
    t.is(embedCalls, 1);
    t.deepEqual(res.embeddings['n1'], [0.6, 0.8]);
    t.deepEqual(res.embeddings['n2'], [0.1, 0.9]);

    await service.saveOrganizationRun('u1', 'ws1', 'doc1', {
      trigger: 'reorganize_all',
      positionsBefore: { n1: '[10,20,260,140]' },
      clustersBefore: [],
    });
    const undoRes = await service.undoLatestOrganizationRun(
      'u1',
      'ws1',
      'doc1'
    );
    t.true(undoRes.undone);
    t.deepEqual(undoRes.run?.positionsBefore, { n1: '[10,20,260,140]' });
  }
);
