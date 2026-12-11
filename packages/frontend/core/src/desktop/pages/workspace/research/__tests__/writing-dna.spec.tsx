/**
 * @vitest-environment happy-dom
 */
import { WritingDnaService } from '@affine/core/modules/writing-dna';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type * as InfraModule from '@toeverything/infra';
import { LiveData } from '@toeverything/infra';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockOverview = {
  preference: {
    id: 'pref-1',
    userId: 'user-1',
    personalizationEnabled: true,
    learningEnabled: true,
    consistencyCheckEnabled: false,
    manualContextKey: null,
    minSamplesThreshold: 3,
    minWordsThreshold: 250,
    featureConfig: { chatbot: true, grammar: true, rewriting: true },
    excludedDocIds: ['doc-secret'],
  },
  readiness: {
    ready: true,
    minSamplesRequired: 3,
    minWordsRequired: 250,
    totalSamples: 4,
    totalWords: 480,
    readyProfileCount: 1,
  },
  builtinContexts: [
    { contextKey: 'academic_writing', label: 'Academic Writing' },
    { contextKey: 'casual_notes', label: 'Casual Notes' },
  ],
  profiles: [
    {
      id: 'prof-1',
      userId: 'user-1',
      contextKey: 'academic_writing',
      label: 'Academic Writing',
      isCustom: false,
      version: 2,
      confidence: 0.81,
      sampleCount: 4,
      wordCount: 480,
      vocabularyDna: {
        preferredWords: ['latency'],
        commonPhrases: ['in simple terms'],
        preferredSynonyms: {},
        technicalVocabulary: [],
        vocabularyLevel: 'advanced',
        avoidedWords: ['synergy'],
        introductoryExpressions: [],
        connectingExpressions: ['moreover'],
      },
      grammarDna: {
        voicePreference: 'active',
        sentenceConstruction: 'mixed',
        conjunctionPreferences: [],
        punctuationHabits: [],
        sentenceOpenings: [],
        paragraphConstruction: 'topic_evidence',
      },
      structureDna: {
        avgSentenceLength: 16,
        preferredLengthRange: [11, 22],
        lengthPreference: 'medium_balanced',
        sentenceComplexity: 'moderate',
        avgParagraphSentences: 3.4,
        listUsageFrequency: 'moderate',
        headingUsageFrequency: 'moderate',
        organizationStyle: 'structured_headings',
        introConclusionStyle: 'direct_thesis',
      },
      toneDna: {
        formality: 'academic',
        directness: 'direct',
        professionalism: 'professional',
        expressiveness: 'restrained',
        confidence: 'measured',
        conversationalStyle: false,
        detailLevel: 'detailed',
        technicalDepth: 'deep_technical',
      },
      explanationDna: {
        primaryStructure: 'step_by_step',
        secondaryPatterns: [],
        usesAnalogies: false,
        complexityProgression: 'simple_to_complex',
        prefersPracticalExamples: true,
      },
      expressionDna: {
        frequentExpressions: [],
        commonTransitions: [],
        exampleIntroducers: [],
        emphasisPatterns: [],
        openingPatterns: [],
        closingPatterns: [],
      },
      manualOverrides: {},
      updatedAt: '2026-12-07T00:00:00Z',
    },
  ],
  samples: [],
  snapshots: [
    {
      id: 'snap-1',
      contextKey: 'academic_writing',
      version: 2,
      evolutionDelta: {
        sentenceLength: 'Shifted from 14 to 16 words/sentence',
      },
      createdAt: '2026-12-07T00:00:00Z',
    },
  ],
};

const mockDnaService = {
  overview$: new LiveData(mockOverview),
  loading$: new LiveData(false),
  error$: new LiveData<string | null>(null),
  activeWorkspaceId: 'ws-1',
  refreshOverview: vi.fn(async () => mockOverview),
  updatePreferences: vi.fn(async () => undefined),
  createCustomProfile: vi.fn(async () => undefined),
  updateProfile: vi.fn(async () => undefined),
  ingestSample: vi.fn(async () => ({ duplicate: false, aiBlocksSkipped: 0 })),
  deleteSample: vi.fn(async () => undefined),
  analyzeWorkspace: vi.fn(async () => ({ processed: 3, learned: 2 })),
  resetProfile: vi.fn(async () => undefined),
};

vi.mock('@toeverything/infra', async importOriginal => {
  const actual = await importOriginal<typeof InfraModule>();
  return {
    ...actual,
    useService: (token: unknown) => {
      if (token === WritingDnaService) return mockDnaService;
      return undefined;
    },
  };
});

import { WritingDnaSettings } from '@affine/core/desktop/dialogs/setting/general-setting/writing-dna';

describe('Personal Writing DNA Settings UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders readiness summary, expression chips, evolution history, and supports interactive updates', async () => {
    render(<WritingDnaSettings />);

    expect(screen.getByText('Personal Writing DNA')).toBeTruthy();
    expect(
      screen.getByText(/Active \(1 contextual profile ready\)/)
    ).toBeTruthy();
    expect(screen.getByText('in simple terms')).toBeTruthy();
    expect(
      screen.getByText(/Shifted from 14 to 16 words\/sentence/)
    ).toBeTruthy();
    expect(screen.getByText('doc-secret')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Remove in simple terms'));
    await waitFor(() =>
      expect(mockDnaService.updateProfile).toHaveBeenCalledWith(
        'academic_writing',
        {
          removePreferenceItem: {
            pillar: 'vocabulary',
            field: 'commonPhrases',
            value: 'in simple terms',
          },
        }
      )
    );

    const scanBtn = screen.getByText(
      'Scan My Workspace Notes'
    ) as HTMLButtonElement;
    await waitFor(() => expect(scanBtn.disabled).toBe(false));
    fireEvent.click(scanBtn);
    await waitFor(() =>
      expect(mockDnaService.analyzeWorkspace).toHaveBeenCalledWith('ws-1')
    );
  });
});
