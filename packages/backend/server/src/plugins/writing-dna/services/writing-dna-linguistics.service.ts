import { Injectable, Logger, Optional } from '@nestjs/common';

import { Config } from '../../../base';
import {
  callGeminiStructuredJson,
  resolveGeminiApiKey,
} from '../../research/services/gemini-client';
import {
  DeepLinguisticLlmSchema,
  type DeterministicTextSignals,
  type ExplanationDna,
  ExplanationDnaSchema,
  type ExpressionDna,
  ExpressionDnaSchema,
  type GrammarDna,
  GrammarDnaSchema,
  ManualOverridesSchema,
  type StructureDna,
  StructureDnaSchema,
  type ToneDna,
  ToneDnaSchema,
  type VocabularyDna,
  VocabularyDnaSchema,
} from '../schemas/writing-dna.schema';

const KNOWN_DISCOURSE_EXPRESSIONS = [
  'basically',
  'in simple terms',
  'this means that',
  'the main reason is',
  'that said',
  'in practice',
  'at its core',
  'as a result',
  'on the other hand',
  'in particular',
  'to put it simply',
  'put differently',
  'it turns out',
  'in short',
];

const KNOWN_CONNECTORS = [
  'moreover',
  'however',
  'therefore',
  'furthermore',
  'meanwhile',
  'consequently',
  'specifically',
  'additionally',
  'nonetheless',
  'instead',
  'similarly',
  'because',
  'although',
];

const KNOWN_EXAMPLE_INTRODUCERS = [
  'for example',
  'for instance',
  'consider',
  'suppose',
  'imagine',
  'to illustrate',
  'such as',
  'say we',
];

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'that',
  'this',
  'with',
  'from',
  'have',
  'has',
  'had',
  'are',
  'was',
  'were',
  'will',
  'would',
  'could',
  'should',
  'can',
  'not',
  'but',
  'you',
  'your',
  'our',
  'they',
  'their',
  'them',
  'into',
  'onto',
  'about',
  'when',
  'where',
  'which',
  'what',
  'while',
  'then',
  'than',
  'also',
  'very',
  'more',
  'most',
  'some',
  'such',
  'only',
  'just',
  'like',
  'there',
  'here',
  'been',
  'being',
  'does',
  'did',
  'done',
  'make',
  'made',
  'each',
  'these',
  'those',
  'over',
  'under',
  'between',
  'through',
  'using',
  'used',
]);

const DEEP_LINGUISTIC_JSON_SCHEMA = {
  type: 'OBJECT',
  properties: {
    vocabulary_level: {
      type: 'STRING',
      enum: ['accessible', 'balanced', 'advanced'],
    },
    preferred_phrases: { type: 'ARRAY', items: { type: 'STRING' } },
    introductory_expressions: { type: 'ARRAY', items: { type: 'STRING' } },
    connecting_expressions: { type: 'ARRAY', items: { type: 'STRING' } },
    example_introducers: { type: 'ARRAY', items: { type: 'STRING' } },
    emphasis_patterns: { type: 'ARRAY', items: { type: 'STRING' } },
    sentence_openings: { type: 'ARRAY', items: { type: 'STRING' } },
    primary_explanation_style: {
      type: 'STRING',
      enum: [
        'example_first',
        'definition_first',
        'step_by_step',
        'problem_solution',
        'comparison_based',
        'practical_first',
        'balanced',
      ],
    },
    uses_analogies: { type: 'BOOLEAN' },
    formality: {
      type: 'STRING',
      enum: ['casual', 'conversational_professional', 'formal', 'academic'],
    },
    directness: { type: 'STRING', enum: ['indirect', 'balanced', 'direct'] },
    detail_level: { type: 'STRING', enum: ['concise', 'balanced', 'detailed'] },
  },
};

function dedupeCapped(
  items: string[],
  blocked: Set<string>,
  limit = 14
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (blocked.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= limit) break;
  }
  return out;
}

@Injectable()
export class WritingDnaLinguisticsService {
  private readonly logger = new Logger(WritingDnaLinguisticsService.name);

  constructor(@Optional() private readonly config?: Config) {}

  analyzeTextDeterministically(text: string): DeterministicTextSignals {
    const trimmed = text.trim();
    const lines = trimmed
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);
    const paragraphs = trimmed
      .split(/\n{2,}/)
      .map(p => p.trim())
      .filter(Boolean);

    const sentences = trimmed
      .split(/(?<=[.!?])\s+|\n+/)
      .map(s => s.trim())
      .filter(s => s.split(/\s+/).length >= 3);

    const words = trimmed
      .toLowerCase()
      .replace(/[^a-z0-9'\s-]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

    const wordCount = words.length;
    const sentenceCount = Math.max(1, sentences.length);
    const paragraphCount = Math.max(1, paragraphs.length);

    const avgSentenceLength = Number(
      Math.max(3, Math.min(80, wordCount / sentenceCount)).toFixed(1)
    );
    const avgParagraphSentences = Number(
      Math.max(1, Math.min(20, sentenceCount / paragraphCount)).toFixed(1)
    );

    const passiveMatches =
      trimmed.match(
        /\b(?:is|are|was|were|be|been|being)\s+[a-z]{3,}(?:ed|en)\b/gi
      ) ?? [];
    const passiveRatio = Number(
      Math.min(1, passiveMatches.length / sentenceCount).toFixed(2)
    );

    const contractions =
      trimmed.match(/\b[a-z]+(?:'t|'re|'ve|'ll|'m|'d|'s)\b/gi) ?? [];
    const contractionRatio = Number(
      Math.min(1, contractions.length / Math.max(1, wordCount / 15)).toFixed(2)
    );

    const listLines = lines.filter(l => /^([-*•]|\d+[.)])\s+/.test(l));
    const headingLines = lines.filter(
      l =>
        /^#{1,4}\s+/.test(l) ||
        (/^[A-Z0-9][A-Za-z0-9\s-]{2,55}$/.test(l) && !/[.!?]$/.test(l))
    );

    const listRatio = Number(
      Math.min(1, listLines.length / Math.max(1, lines.length)).toFixed(2)
    );
    const headingRatio = Number(
      Math.min(1, headingLines.length / Math.max(1, lines.length)).toFixed(2)
    );

    const longWords = words.filter(w => w.length >= 8 && !STOP_WORDS.has(w));
    const advancedWordRatio = Number(
      (longWords.length / Math.max(1, wordCount)).toFixed(2)
    );

    const lower = trimmed.toLowerCase();
    const wordFreq = new Map<string, number>();
    for (const w of words) {
      if (w.length < 4 || STOP_WORDS.has(w) || /^\d+$/.test(w)) continue;
      wordFreq.set(w, (wordFreq.get(w) ?? 0) + 1);
    }
    const frequentWords = Array.from(wordFreq.entries())
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([w]) => w);

    const matchedExpressions = KNOWN_DISCOURSE_EXPRESSIONS.filter(expr =>
      lower.includes(expr)
    );
    const matchedConnectors = KNOWN_CONNECTORS.filter(c =>
      new RegExp(`\\b${c}\\b`, 'i').test(lower)
    );
    const matchedIntroducers = KNOWN_EXAMPLE_INTRODUCERS.filter(e =>
      lower.includes(e)
    );

    const openingMap = new Map<string, number>();
    for (const s of sentences) {
      const firstTwo = s
        .split(/\s+/)
        .slice(0, 2)
        .join(' ')
        .replace(/[^a-zA-Z'\s]/g, '')
        .trim();
      if (firstTwo.length >= 3) {
        openingMap.set(firstTwo, (openingMap.get(firstTwo) ?? 0) + 1);
      }
    }
    const matchedOpenings = Array.from(openingMap.entries())
      .filter(([, c]) => c >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([o]) => o);

    const punctuationTraits: string[] = [];
    if ((trimmed.match(/;/g) ?? []).length >= 1)
      punctuationTraits.push('uses semicolons');
    if ((trimmed.match(/—|--/g) ?? []).length >= 1)
      punctuationTraits.push('uses em-dashes');
    if ((trimmed.match(/:/g) ?? []).length >= 2)
      punctuationTraits.push('uses structured colons');
    if ((trimmed.match(/\([^)]{4,}\)/g) ?? []).length >= 2) {
      punctuationTraits.push('uses parenthetical clarifications');
    }

    const firstHalf = lower.slice(
      0,
      Math.max(120, Math.floor(lower.length * 0.45))
    );
    const usesExamplesEarly = KNOWN_EXAMPLE_INTRODUCERS.some(e =>
      firstHalf.includes(e)
    );
    const usesDefinitionsEarly =
      /\b(?:is defined as|refers to|means that|by definition|denotes)\b/i.test(
        firstHalf
      );
    const usesStepMarkers =
      /\b(?:firstly|secondly|step 1|step 2|first,|then,|finally,)\b/i.test(
        lower
      ) || listLines.length >= 3;
    const usesProblemSolution =
      /\b(?:problem|challenge|bottleneck|issue)\b/i.test(firstHalf) &&
      /\b(?:solution|approach|solve|resolve|fix)\b/i.test(lower);
    const usesComparisonMarkers =
      /\b(?:unlike|whereas|compared to|in contrast|versus|vs\.)\b/i.test(lower);
    const usesAnalogies =
      /\b(?:like a|similar to|just as|think of it as|analogy)\b/i.test(lower);

    return {
      wordCount,
      sentenceCount,
      paragraphCount,
      avgSentenceLength,
      avgParagraphSentences,
      passiveRatio,
      contractionRatio,
      listRatio,
      headingRatio,
      advancedWordRatio,
      usesExamplesEarly,
      usesDefinitionsEarly,
      usesStepMarkers,
      usesProblemSolution,
      usesComparisonMarkers,
      usesAnalogies,
      frequentWords,
      matchedExpressions,
      matchedConnectors,
      matchedIntroducers,
      matchedOpenings,
      punctuationTraits,
    };
  }

  async extractDeepSignalsWithLlm(
    text: string,
    fetchImpl?: typeof fetch
  ): Promise<Record<string, unknown> | null> {
    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey || text.trim().split(/\s+/).length < 80) {
      return null;
    }

    try {
      const raw = await callGeminiStructuredJson({
        apiKey,
        systemPrompt:
          'Analyze ONLY observable writing style, vocabulary habits, transitions, and explanation organization from the user passage. Never speculate about intelligence or personality.',
        userPrompt: `Extract linguistic style traits from this original user writing:\n\n${text.slice(0, 6000)}`,
        responseSchema: DEEP_LINGUISTIC_JSON_SCHEMA,
        temperature: 0.15,
        maxOutputTokens: 1200,
        timeoutMs: 18_000,
        fetchImpl,
        logger: this.logger,
      });
      const parsed = DeepLinguisticLlmSchema.safeParse(raw);
      return parsed.success ? parsed.data : null;
    } catch (err) {
      this.logger.debug(
        `Background LLM linguistic extraction skipped: ${err instanceof Error ? err.message : 'unknown'}`
      );
      return null;
    }
  }

  mergeSignalsIntoProfile(params: {
    contextKey: string;
    existingSampleCount: number;
    existingWordCount: number;
    existingVocabulary: unknown;
    existingGrammar: unknown;
    existingStructure: unknown;
    existingTone: unknown;
    existingExplanation: unknown;
    existingExpression: unknown;
    manualOverrides: unknown;
    signals: DeterministicTextSignals;
    deepLlm?: Record<string, unknown> | null;
  }): {
    sampleCount: number;
    wordCount: number;
    confidence: number;
    vocabularyDna: VocabularyDna;
    grammarDna: GrammarDna;
    structureDna: StructureDna;
    toneDna: ToneDna;
    explanationDna: ExplanationDna;
    expressionDna: ExpressionDna;
    evolutionDelta: Record<string, string>;
  } {
    const overrides = ManualOverridesSchema.parse(params.manualOverrides ?? {});
    const blocked = new Set([
      ...overrides.removedItems.map(s => s.toLowerCase()),
      ...overrides.blockedWords.map(s => s.toLowerCase()),
    ]);

    const prevVocab = VocabularyDnaSchema.parse(
      params.existingVocabulary ?? {}
    );
    const prevGrammar = GrammarDnaSchema.parse(params.existingGrammar ?? {});
    const prevStruct = StructureDnaSchema.parse(params.existingStructure ?? {});
    const prevTone = ToneDnaSchema.parse(params.existingTone ?? {});
    const prevExplain = ExplanationDnaSchema.parse(
      params.existingExplanation ?? {}
    );
    const prevExpr = ExpressionDnaSchema.parse(params.existingExpression ?? {});

    const s = params.signals;
    const llm = DeepLinguisticLlmSchema.safeParse(params.deepLlm ?? {}).success
      ? DeepLinguisticLlmSchema.parse(params.deepLlm ?? {})
      : undefined;

    const newSampleCount = params.existingSampleCount + 1;
    const newWordCount = params.existingWordCount + s.wordCount;
    // Damped learning rate so established profiles don't whiplash from one note
    const alpha = Math.max(
      0.15,
      Math.min(0.45, 1 / Math.max(2, newSampleCount))
    );

    const blendedSentenceLen = Number(
      Math.max(
        3,
        Math.min(
          80,
          params.existingSampleCount === 0
            ? s.avgSentenceLength
            : prevStruct.avgSentenceLength * (1 - alpha) +
                s.avgSentenceLength * alpha
        )
      ).toFixed(1)
    );

    const blendedParagraphLen = Number(
      Math.max(
        1,
        Math.min(
          20,
          params.existingSampleCount === 0
            ? s.avgParagraphSentences
            : prevStruct.avgParagraphSentences * (1 - alpha) +
                s.avgParagraphSentences * alpha
        )
      ).toFixed(1)
    );

    const lengthPreference: StructureDna['lengthPreference'] =
      blendedSentenceLen < 12
        ? 'short_punchy'
        : blendedSentenceLen > 21
          ? 'long_analytical'
          : 'medium_balanced';

    const vocabularyLevel: VocabularyDna['vocabularyLevel'] =
      llm?.vocabulary_level ??
      (s.advancedWordRatio >= 0.22
        ? 'advanced'
        : s.advancedWordRatio <= 0.1
          ? 'accessible'
          : prevVocab.vocabularyLevel);

    const nextVocab: VocabularyDna = {
      ...prevVocab,
      preferredWords: dedupeCapped(
        [...s.frequentWords, ...prevVocab.preferredWords],
        blocked,
        16
      ),
      commonPhrases: dedupeCapped(
        [
          ...(llm?.preferred_phrases ?? []),
          ...s.matchedExpressions,
          ...prevVocab.commonPhrases,
        ],
        blocked,
        14
      ),
      introductoryExpressions: dedupeCapped(
        [
          ...(llm?.introductory_expressions ?? []),
          ...s.matchedOpenings,
          ...prevVocab.introductoryExpressions,
        ],
        blocked,
        10
      ),
      connectingExpressions: dedupeCapped(
        [
          ...(llm?.connecting_expressions ?? []),
          ...s.matchedConnectors,
          ...prevVocab.connectingExpressions,
        ],
        blocked,
        12
      ),
      avoidedWords: dedupeCapped(
        [...overrides.blockedWords, ...prevVocab.avoidedWords],
        new Set(),
        16
      ),
      vocabularyLevel,
    };

    const nextVoice: GrammarDna['voicePreference'] =
      s.passiveRatio >= 0.38
        ? 'passive_academic'
        : s.passiveRatio <= 0.14
          ? 'active'
          : 'balanced';

    const nextGrammar: GrammarDna = {
      ...prevGrammar,
      voicePreference:
        newSampleCount >= 3 || params.existingSampleCount === 0
          ? nextVoice
          : prevGrammar.voicePreference,
      sentenceConstruction:
        blendedSentenceLen >= 21
          ? 'compound_complex'
          : blendedSentenceLen <= 12
            ? 'simple_direct'
            : 'mixed',
      conjunctionPreferences: dedupeCapped(
        [...s.matchedConnectors, ...prevGrammar.conjunctionPreferences],
        blocked,
        10
      ),
      punctuationHabits: dedupeCapped(
        [...s.punctuationTraits, ...prevGrammar.punctuationHabits],
        blocked,
        8
      ),
      sentenceOpenings: dedupeCapped(
        [
          ...(llm?.sentence_openings ?? []),
          ...s.matchedOpenings,
          ...prevGrammar.sentenceOpenings,
        ],
        blocked,
        10
      ),
    };

    const organizationStyle: StructureDna['organizationStyle'] =
      s.listRatio >= 0.25 || s.headingRatio >= 0.12
        ? 'structured_headings'
        : s.listRatio === 0 && blendedParagraphLen >= 3.5
          ? 'continuous_narrative'
          : 'mixed';

    const nextStruct: StructureDna = {
      ...prevStruct,
      avgSentenceLength: blendedSentenceLen,
      preferredLengthRange: [
        Math.max(5, Math.round(blendedSentenceLen - 5)),
        Math.min(45, Math.round(blendedSentenceLen + 6)),
      ],
      lengthPreference,
      sentenceComplexity:
        blendedSentenceLen >= 21
          ? 'high'
          : blendedSentenceLen <= 12
            ? 'low'
            : 'moderate',
      avgParagraphSentences: blendedParagraphLen,
      listUsageFrequency:
        s.listRatio >= 0.25
          ? 'frequent'
          : s.listRatio >= 0.08
            ? 'moderate'
            : 'rare',
      headingUsageFrequency:
        s.headingRatio >= 0.12
          ? 'frequent'
          : s.headingRatio >= 0.04
            ? 'moderate'
            : 'rare',
      organizationStyle,
    };

    const inferredFormality: ToneDna['formality'] =
      llm?.formality ??
      (params.contextKey === 'academic_writing' && s.contractionRatio < 0.2
        ? 'academic'
        : s.contractionRatio >= 0.45
          ? 'casual'
          : s.contractionRatio <= 0.15 && s.advancedWordRatio >= 0.18
            ? 'formal'
            : 'conversational_professional');

    const nextTone: ToneDna = {
      ...prevTone,
      formality: inferredFormality,
      directness:
        llm?.directness ??
        (blendedSentenceLen <= 14 ? 'direct' : prevTone.directness),
      conversationalStyle:
        inferredFormality === 'casual' || s.contractionRatio >= 0.35,
      detailLevel:
        llm?.detail_level ??
        (blendedParagraphLen >= 4
          ? 'detailed'
          : blendedParagraphLen <= 2.2
            ? 'concise'
            : 'balanced'),
      technicalDepth:
        params.contextKey === 'technical_writing' ||
        params.contextKey === 'academic_writing'
          ? 'deep_technical'
          : vocabularyLevel === 'accessible'
            ? 'accessible'
            : 'intermediate',
    };

    let inferredExplain: ExplanationDna['primaryStructure'] =
      llm?.primary_explanation_style ?? prevExplain.primaryStructure;
    if (!llm?.primary_explanation_style) {
      if (s.usesStepMarkers) inferredExplain = 'step_by_step';
      else if (s.usesExamplesEarly) inferredExplain = 'example_first';
      else if (s.usesDefinitionsEarly) inferredExplain = 'definition_first';
      else if (s.usesProblemSolution) inferredExplain = 'problem_solution';
      else if (s.usesComparisonMarkers) inferredExplain = 'comparison_based';
    }

    const nextExplain: ExplanationDna = {
      ...prevExplain,
      primaryStructure:
        newSampleCount >= 2 || params.existingSampleCount === 0
          ? inferredExplain
          : prevExplain.primaryStructure,
      secondaryPatterns: dedupeCapped(
        [
          ...(s.usesStepMarkers ? ['step-by-step sequence'] : []),
          ...(s.usesExamplesEarly ? ['concrete examples early'] : []),
          ...(s.usesDefinitionsEarly ? ['explicit definitions first'] : []),
          ...(s.usesProblemSolution ? ['problem-before-solution'] : []),
          ...(s.usesComparisonMarkers ? ['comparative contrasts'] : []),
          ...prevExplain.secondaryPatterns,
        ],
        blocked,
        6
      ),
      usesAnalogies: Boolean(
        llm?.uses_analogies ?? (prevExplain.usesAnalogies || s.usesAnalogies)
      ),
      prefersPracticalExamples:
        s.usesExamplesEarly ||
        s.matchedIntroducers.length > 0 ||
        prevExplain.prefersPracticalExamples,
    };

    const nextExpr: ExpressionDna = {
      ...prevExpr,
      frequentExpressions: dedupeCapped(
        [
          ...(llm?.preferred_phrases ?? []),
          ...s.matchedExpressions,
          ...prevExpr.frequentExpressions,
        ],
        blocked,
        12
      ),
      commonTransitions: dedupeCapped(
        [
          ...(llm?.connecting_expressions ?? []),
          ...s.matchedConnectors,
          ...prevExpr.commonTransitions,
        ],
        blocked,
        12
      ),
      exampleIntroducers: dedupeCapped(
        [
          ...(llm?.example_introducers ?? []),
          ...s.matchedIntroducers,
          ...prevExpr.exampleIntroducers,
        ],
        blocked,
        8
      ),
      emphasisPatterns: dedupeCapped(
        [...(llm?.emphasis_patterns ?? []), ...prevExpr.emphasisPatterns],
        blocked,
        8
      ),
      openingPatterns: dedupeCapped(
        [
          ...(llm?.sentence_openings ?? []),
          ...s.matchedOpenings,
          ...prevExpr.openingPatterns,
        ],
        blocked,
        8
      ),
    };

    const evolutionDelta: Record<string, string> = {};
    if (params.existingSampleCount > 0) {
      if (Math.abs(blendedSentenceLen - prevStruct.avgSentenceLength) >= 2) {
        evolutionDelta.sentenceLength = `Shifted from ${prevStruct.avgSentenceLength} to ${blendedSentenceLen} words/sentence`;
      }
      if (nextTone.formality !== prevTone.formality) {
        evolutionDelta.formality = `Formality moved from ${prevTone.formality} to ${nextTone.formality}`;
      }
      if (nextExplain.primaryStructure !== prevExplain.primaryStructure) {
        evolutionDelta.explanationStyle = `Explanation style evolved to ${nextExplain.primaryStructure}`;
      }
      if (nextVocab.vocabularyLevel !== prevVocab.vocabularyLevel) {
        evolutionDelta.vocabulary = `Vocabulary register shifted to ${nextVocab.vocabularyLevel}`;
      }
    }

    const confidence = Number(
      Math.min(
        0.96,
        0.22 * Math.min(3, newSampleCount) + Math.min(0.3, newWordCount / 3000)
      ).toFixed(2)
    );

    return {
      sampleCount: newSampleCount,
      wordCount: newWordCount,
      confidence,
      vocabularyDna: nextVocab,
      grammarDna: nextGrammar,
      structureDna: nextStruct,
      toneDna: nextTone,
      explanationDna: nextExplain,
      expressionDna: nextExpr,
      evolutionDelta,
    };
  }
}
