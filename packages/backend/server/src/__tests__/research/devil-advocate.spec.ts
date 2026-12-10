import ava from 'ava';

import { DEVIL_ADVOCATE_MAX_WORDS } from '../../plugins/research/schemas/devil-advocate.schema';
import { DevilAdvocateService } from '../../plugins/research/services/devil-advocate.service';

const VALID_GEMINI_PAYLOAD = {
  overall_assessment: {
    strength: 'Moderate',
    summary:
      'The claim has intuition but lacks comparative empirical evidence.',
  },
  weaknesses: [
    {
      type: 'Overgeneralization',
      severity: 'Medium',
      description: 'Assumes uniform gains across all workloads.',
    },
    {
      type: 'Missing Control',
      severity: 'High',
      description: 'No baseline ablation is cited.',
    },
    {
      type: 'Ambiguity',
      severity: 'Low',
      description: 'Performance metric is unspecified.',
    },
    {
      type: 'ExtraItemToCap',
      severity: 'Low',
      description: 'Should be capped at 3.',
    },
  ],
  hidden_assumptions: [
    {
      assumption: 'Data distributions stay stationary.',
      explanation: 'Real-world streams often experience covariate shift.',
    },
  ],
  counterarguments: [
    {
      argument:
        'Simpler linear baselines can outperform complex models under data scarcity.',
      reasoning:
        'High variance degrades generalization when labeled samples are limited.',
    },
    {
      argument: 'Inference latency overhead may negate accuracy gains.',
      reasoning: 'Edge deployments impose strict compute budgets.',
    },
    {
      argument: 'Hyperparameter sensitivity skews benchmark comparisons.',
      reasoning: 'Unequal tuning budgets bias results.',
    },
    {
      argument: 'Fourth counterargument should be capped.',
      reasoning: 'Cap limit 3.',
    },
  ],
  missing_evidence: [
    {
      evidence_needed: 'Cross-dataset statistical significance tests',
      reason: 'Verifies improvements are not due to random seed variance.',
    },
  ],
  research_directions: [
    {
      question: 'How does accuracy scale under domain shift?',
      keywords: ['domain shift', 'robustness'],
    },
    {
      question: 'What is the Pareto frontier between latency and F1?',
      keywords: ['latency', 'efficiency'],
    },
    {
      question: 'Do regularization techniques eliminate the gap?',
      keywords: ['regularization', 'ablation'],
    },
    {
      question: 'Fourth direction capped',
      keywords: ['cap'],
    },
  ],
  improved_argument:
    'On standard in-domain benchmarks, the proposed neural model improves macro-F1 over unregularized baselines, though cross-domain generalization requires further ablation.',
};

function makeMockResponse(status: number, body: unknown): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeServiceWithKey(key: string): DevilAdvocateService {
  return new DevilAdvocateService({
    copilot: { providers: { gemini: { apiKey: key } } },
  } as any);
}

ava(
  'DevilAdvocateService rejects empty selection and passages over 1500 words',
  async t => {
    const svc = makeServiceWithKey('test-key');

    await t.throwsAsync(() => svc.analyze({ selected_text: '   ' }), {
      message: /empty/i,
    });

    const longPassage = Array.from(
      { length: DEVIL_ADVOCATE_MAX_WORDS + 5 },
      (_, i) => `word${i}`
    ).join(' ');
    await t.throwsAsync(() => svc.analyze({ selected_text: longPassage }), {
      message: /1500 words/i,
    });
  }
);

ava(
  'DevilAdvocateService handles single sentence, paragraph, non-argument, strong/unsupported claims & caps lists at 3 + caches by SHA-256',
  async t => {
    const svc = makeServiceWithKey('test-key');
    let callCount = 0;

    const mockFetch: typeof fetch = async () => {
      callCount++;
      return makeMockResponse(200, {
        candidates: [
          {
            content: {
              parts: [{ text: JSON.stringify(VALID_GEMINI_PAYLOAD) }],
            },
          },
        ],
      });
    };

    // Single sentence
    const res1 = await svc.analyze(
      {
        selected_text:
          'Transformers always outperform CNNs on every medical task.',
      },
      mockFetch
    );
    t.is(res1.overall_assessment.strength, 'Moderate');
    t.is(res1.weaknesses.length, 3);
    t.is(res1.counterarguments.length, 3);
    t.is(res1.research_directions.length, 3);
    t.is(callCount, 1);

    // Exact same text hits SHA-256 cache (no duplicate Gemini call)
    const resCached = await svc.analyze(
      {
        selected_text:
          '  Transformers always outperform CNNs on every medical task.  ',
      },
      mockFetch
    );
    t.is(callCount, 1);
    t.deepEqual(resCached, res1);

    // Paragraph analysis + non-argument strength check
    const nonArgFetch: typeof fetch = async () =>
      makeMockResponse(200, {
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    ...VALID_GEMINI_PAYLOAD,
                    overall_assessment: {
                      strength: 'Not an Argument',
                      summary:
                        'The selected text is descriptive background rather than a normative or causal claim.',
                    },
                  }),
                },
              ],
            },
          },
        ],
      });
    const resNonArg = await svc.analyze(
      {
        selected_text:
          'The dataset contains 500 anonymized chest X-ray images collected in 2021.',
      },
      nonArgFetch
    );
    t.is(resNonArg.overall_assessment.strength, 'Not an Argument');
  }
);

ava(
  'DevilAdvocateService handles 429 rate-limit, 503 outage, malformed JSON, and Markdown fences cleanly',
  async t => {
    const svc = makeServiceWithKey('test-key');

    await t.throwsAsync(
      () =>
        svc.analyze({ selected_text: 'Unsupported claim test A.' }, async () =>
          makeMockResponse(429, { error: { message: 'Quota exceeded' } })
        ),
      { message: /429|rate limit/i }
    );

    await t.throwsAsync(
      () =>
        svc.analyze({ selected_text: 'Service outage test B.' }, async () =>
          makeMockResponse(503, { error: { message: 'Overloaded' } })
        ),
      { message: /503|temporarily unavailable/i }
    );

    await t.throwsAsync(
      () =>
        svc.analyze({ selected_text: 'Malformed JSON test C.' }, async () =>
          makeMockResponse(200, {
            candidates: [
              { content: { parts: [{ text: 'not valid json {' }] } },
            ],
          })
        ),
      { message: /malformed json/i }
    );

    // Markdown-fenced JSON should be recovered cleanly
    const fencedRes = await svc.analyze(
      { selected_text: 'Strong claim with markdown fenced JSON reply.' },
      async () =>
        makeMockResponse(200, {
          candidates: [
            {
              content: {
                parts: [
                  {
                    text:
                      '```json\n' +
                      JSON.stringify({
                        ...VALID_GEMINI_PAYLOAD,
                        overall_assessment: {
                          strength: 'Strong',
                          summary:
                            'Well-grounded reasoning with explicit caveats.',
                        },
                      }) +
                      '\n```',
                  },
                ],
              },
            },
          ],
        })
    );
    t.is(fencedRes.overall_assessment.strength, 'Strong');
  }
);
