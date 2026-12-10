import ava from 'ava';
import * as Y from 'yjs';

import { DeepInsightEngineService } from '../../plugins/research/services/deep-insight-engine.service';
import {
  decodeYjsSnapshotBlocks,
  DeepInsightExtractorService,
} from '../../plugins/research/services/deep-insight-extractor.service';
import { DeepInsightGraphService } from '../../plugins/research/services/deep-insight-graph.service';
import {
  callGeminiStructuredJson,
  parseStructuredJsonText,
} from '../../plugins/research/services/gemini-client';

function makeYjsCanvasSnapshot(
  blocks: Array<{ id: string; flavour: string; text: string }>,
  surfaceElements?: Array<{ id: string; type: string; text: string }>
): Uint8Array {
  const doc = new Y.Doc();
  const blocksMap = doc.getMap<Y.Map<unknown>>('blocks');

  for (const b of blocks) {
    const bm = new Y.Map<unknown>();
    bm.set('sys:id', b.id);
    bm.set('sys:flavour', b.flavour);
    const ytext = new Y.Text();
    ytext.insert(0, b.text);
    bm.set('prop:text', ytext);
    blocksMap.set(b.id, bm);
  }

  if (surfaceElements?.length) {
    const surf = new Y.Map<unknown>();
    surf.set('sys:id', 'surface-1');
    surf.set('sys:flavour', 'affine:surface');
    const elements = new Y.Map<unknown>();
    const inner = new Y.Map<unknown>();
    for (const el of surfaceElements) {
      const em = new Y.Map<unknown>();
      em.set('type', el.type);
      const t = new Y.Text();
      t.insert(0, el.text);
      em.set('text', t);
      inner.set(el.id, em);
    }
    elements.set('value', inner);
    surf.set('prop:elements', elements);
    blocksMap.set('surface-1', surf);
  }

  return Y.encodeStateAsUpdate(doc);
}

ava(
  'decodeYjsSnapshotBlocks extracts text blocks and edgeless surface shapes with exact IDs & content',
  t => {
    const bin = makeYjsCanvasSnapshot(
      [
        {
          id: 'blk-1',
          flavour: 'affine:paragraph',
          text: 'Spaced repetition boosts long-term recall by exploiting the forgetting curve.',
        },
      ],
      [
        {
          id: 'shape-9',
          type: 'shape',
          text: 'Daily streak notifications increase session return rate by 28% in onboarding.',
        },
      ]
    );

    const decoded = decodeYjsSnapshotBlocks(
      'canvas-a',
      'Learning & Retention Notes',
      bin,
      new Date('2026-11-01T10:00:00Z')
    );

    t.is(decoded.length, 2);
    t.is(decoded[0].blockId, 'blk-1');
    t.is(decoded[0].flavour, 'affine:paragraph');
    t.is(decoded[1].blockId, 'surface-1:shape-9');
    t.is(decoded[1].flavour, 'affine:surface:shape');
    t.true(decoded[1].text.includes('Daily streak notifications'));
  }
);

ava(
  'Extractor enforces per-doc Doc.Read permissions so private docs never leak',
  async t => {
    const prismaStub = {
      workspaceDoc: {
        findMany: async () => [
          { workspaceId: 'ws-1', docId: 'ws-1', blocked: false, title: 'root' },
          {
            workspaceId: 'ws-1',
            docId: 'public-doc',
            blocked: false,
            title: 'Shared',
          },
          {
            workspaceId: 'ws-1',
            docId: 'private-doc',
            blocked: false,
            title: 'Private',
          },
        ],
      },
    };
    const modelsStub = { research: { client: prismaStub } } as any;
    const acStub = {
      user: () => ({
        workspace: () => ({
          assert: async () => undefined,
          doc: (docId: string) => ({
            can: async () => docId === 'public-doc',
          }),
        }),
      }),
    } as any;

    const extractor = new DeepInsightExtractorService(
      modelsStub,
      acStub,
      {} as any,
      {} as any
    );

    const docs = await extractor.getAccessibleDocs('user-1', 'ws-1');
    t.deepEqual(
      docs.map((d: any) => d.docId),
      ['public-doc']
    );
  }
);

ava(
  'Two-stage Verification rejects fabricated unit IDs & mere restatements while retaining valid & hypothesis insights ranked by cross-domain novelty',
  async t => {
    const createdRows: any[] = [];
    const prismaStub = {
      deepInsightDiscovery: {
        findMany: async () => [],
        create: async ({ data }: any) => {
          const row = { id: `ins-${createdRows.length + 1}`, ...data };
          createdRows.push(row);
          return row;
        },
      },
    };
    const modelsStub = { research: { client: prismaStub } } as any;
    const engine = new DeepInsightEngineService(
      modelsStub,
      {} as any,
      {} as any,
      new DeepInsightGraphService(modelsStub),
      {} as any,
      { copilot: { providers: { gemini: { apiKey: 'test-key' } } } } as any
    );

    const units = [
      {
        id: 'unit-1',
        canvasId: 'doc-edu',
        sourceDocId: 'doc-edu',
        blockId: 'b1',
        flavour: 'affine:paragraph',
        unitType: 'observation',
        originalText:
          'Retrieval friction slows initial progress but strengthens long-term retention.',
        entities: ['retrieval friction', 'retention'],
        metadata: { docTitle: 'Education Notes', domainTag: 'education' },
        sourceCreatedAt: new Date('2026-11-01T00:00:00Z'),
      },
      {
        id: 'unit-2',
        canvasId: 'doc-prod',
        sourceDocId: 'doc-prod',
        blockId: 'b2',
        flavour: 'affine:paragraph',
        unitType: 'observation',
        originalText:
          'Users abandon onboarding flows that feel effortless too early without investment milestones.',
        entities: ['onboarding', 'retention'],
        metadata: { docTitle: 'Product Retention', domainTag: 'product' },
        sourceCreatedAt: new Date('2026-11-10T00:00:00Z'),
      },
    ];

    const candidates = [
      {
        category: 'hidden_variable',
        title: 'Effort-Induced Encoding as Shared Retention Driver',
        summary:
          'Combining education retrieval friction with onboarding investment suggests moderate cognitive commitment drives long-term engagement.',
        connected_concepts: ['cognitive investment', 'retention'],
        supporting_unit_ids: ['unit-1', 'unit-2'],
        reasoning_chain: [
          {
            step: 'Education unit observes retrieval friction improves retention.',
            kind: 'evidence' as const,
            unit_id: 'unit-1',
          },
          {
            step: 'Product unit observes effortless flows suffer abandonment.',
            kind: 'evidence' as const,
            unit_id: 'unit-2',
          },
          {
            step: 'Effortful micro-milestones may serve as the latent causal variable.',
            kind: 'inference' as const,
          },
        ],
        counter_evidence: [
          'Excessive friction can trigger drop-off before habit formation.',
        ],
        underlying_assumptions: [
          'Motivation exceeds initial friction threshold.',
        ],
        missing_information: [
          'Threshold where productive friction turns into churn.',
        ],
        investigation_suggestions: [
          'A/B test progressive onboarding checkpoints.',
        ],
        speculation_level: 'hypothesis' as const,
        non_obviousness_score: 0.85,
        novelty_score: 0.88,
        confidence_score: 0.76,
      },
      {
        category: 'restatement',
        title: 'Education uses retrieval friction',
        summary: 'Merely restates unit-1.',
        connected_concepts: ['retrieval'],
        supporting_unit_ids: ['unit-1'],
        reasoning_chain: [
          {
            step: 'Unit 1 says so',
            kind: 'evidence' as const,
            unit_id: 'unit-1',
          },
        ],
        counter_evidence: [],
        underlying_assumptions: [],
        missing_information: [],
        investigation_suggestions: [],
        speculation_level: 'supported' as const,
        non_obviousness_score: 0.1,
        novelty_score: 0.1,
        confidence_score: 0.9,
      },
      {
        category: 'fabricated',
        title: 'Hallucinated ref insight',
        summary: 'Points to nonexistent unit.',
        connected_concepts: [],
        supporting_unit_ids: ['nonexistent-unit-999'],
        reasoning_chain: [],
        counter_evidence: [],
        underlying_assumptions: [],
        missing_information: [],
        investigation_suggestions: [],
        speculation_level: 'supported' as const,
        non_obviousness_score: 0.9,
        novelty_score: 0.9,
        confidence_score: 0.9,
      },
    ];

    // Independent Verification mock sees ONLY candidates 0 & 1 (candidate 2 already rejected deterministically)
    const verifierFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      verdicts: [
                        {
                          candidate_index: 0,
                          verdict: 'hypothesis_retained',
                          evidence_supported: true,
                          reasoning_coherent: true,
                          is_mere_restatement: false,
                          contradiction_notes: '',
                          unverified_assumptions: [
                            'Baseline user motivation holds.',
                          ],
                          adjusted_confidence: 0.72,
                          adjusted_speculation_level: 'hypothesis',
                          reviewer_notes:
                            'Strong cross-domain bridge retained as testable hypothesis.',
                        },
                        {
                          candidate_index: 1,
                          verdict: 'rejected',
                          evidence_supported: true,
                          reasoning_coherent: true,
                          is_mere_restatement: true,
                          contradiction_notes: '',
                          unverified_assumptions: [],
                          adjusted_confidence: 0.2,
                          adjusted_speculation_level: 'supported',
                          reviewer_notes: 'Restates unit-1 verbatim.',
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    const res = await engine.runVerificationAndRank({
      workspaceId: 'ws-1',
      userId: 'user-1',
      jobId: 'job-1',
      mode: 'deep_discovery',
      candidates,
      units,
      edges: [],
      fetchImpl: verifierFetch,
    });

    t.is(res.accepted.length, 1);
    t.is(res.rejectedCount, 2); // 1 fabricated unit_id + 1 restatement rejected
    t.is(res.accepted[0].verificationStatus, 'hypothesis_retained');
    t.is(res.accepted[0].speculationLevel, 'hypothesis');
    t.true(res.accepted[0].noveltyScore > 0.8);
  }
);

ava(
  'callGeminiStructuredJson recovers trailing commas and retries once with boosted tokens on truncation',
  async t => {
    const withComma = parseStructuredJsonText(
      '```json\n{"ok": true, "arr": [1, 2,],}\n```'
    ) as {
      ok: boolean;
      arr: number[];
    };
    t.is(withComma.ok, true);
    t.deepEqual(withComma.arr, [1, 2]);

    const seenBodies: Array<{
      generationConfig?: { maxOutputTokens?: number };
    }> = [];
    let calls = 0;
    const retryFetch: typeof fetch = async (_url, init) => {
      calls += 1;
      seenBodies.push(JSON.parse(String(init?.body ?? '{}')));
      const text =
        calls === 1
          ? '{"discoveries":[{"title":"cut off mid-string'
          : '{"discoveries":[{"title":"Recovered Insight"}]}';
      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: calls === 1 ? 'MAX_TOKENS' : 'STOP',
              content: { parts: [{ text }] },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const result = (await callGeminiStructuredJson({
      apiKey: 'test-key',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      maxOutputTokens: 2048,
      fetchImpl: retryFetch,
    })) as { discoveries: Array<{ title: string }> };

    t.is(calls, 2);
    t.is(seenBodies[0].generationConfig?.maxOutputTokens, 2048);
    t.is(seenBodies[1].generationConfig?.maxOutputTokens, 8192);
    t.is(result.discoveries[0].title, 'Recovered Insight');
  }
);
