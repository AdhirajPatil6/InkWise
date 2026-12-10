export interface WritingDnaPreferenceState {
  id: string;
  userId: string;
  personalizationEnabled: boolean;
  learningEnabled: boolean;
  consistencyCheckEnabled: boolean;
  manualContextKey: string | null;
  minSamplesThreshold: number;
  minWordsThreshold: number;
  featureConfig: Record<string, boolean>;
  excludedDocIds: string[];
}

export interface VocabularyDna {
  preferredWords: string[];
  commonPhrases: string[];
  preferredSynonyms: Record<string, string>;
  technicalVocabulary: string[];
  vocabularyLevel: 'accessible' | 'balanced' | 'advanced';
  avoidedWords: string[];
  introductoryExpressions: string[];
  connectingExpressions: string[];
}

export interface GrammarDna {
  voicePreference: 'active' | 'balanced' | 'passive_academic';
  sentenceConstruction: 'simple_direct' | 'mixed' | 'compound_complex';
  conjunctionPreferences: string[];
  punctuationHabits: string[];
  sentenceOpenings: string[];
  paragraphConstruction: 'single_idea' | 'topic_evidence' | 'dense_analytical';
}

export interface StructureDna {
  avgSentenceLength: number;
  preferredLengthRange: [number, number];
  lengthPreference: 'short_punchy' | 'medium_balanced' | 'long_analytical';
  sentenceComplexity: 'low' | 'moderate' | 'high';
  avgParagraphSentences: number;
  listUsageFrequency: 'rare' | 'moderate' | 'frequent';
  headingUsageFrequency: 'rare' | 'moderate' | 'frequent';
  organizationStyle: 'structured_headings' | 'mixed' | 'continuous_narrative';
  introConclusionStyle: 'direct_thesis' | 'context_first' | 'summary_oriented';
}

export interface ToneDna {
  formality: 'casual' | 'conversational_professional' | 'formal' | 'academic';
  directness: 'indirect' | 'balanced' | 'direct';
  professionalism: 'relaxed' | 'professional' | 'strictly_formal';
  expressiveness: 'restrained' | 'moderate' | 'expressive';
  confidence: 'cautious_hedged' | 'measured' | 'assertive';
  conversationalStyle: boolean;
  detailLevel: 'concise' | 'balanced' | 'detailed';
  technicalDepth: 'accessible' | 'intermediate' | 'deep_technical';
}

export interface ExplanationDna {
  primaryStructure:
    | 'example_first'
    | 'definition_first'
    | 'step_by_step'
    | 'problem_solution'
    | 'comparison_based'
    | 'practical_first'
    | 'balanced';
  secondaryPatterns: string[];
  usesAnalogies: boolean;
  complexityProgression: 'simple_to_complex' | 'top_down' | 'flat';
  prefersPracticalExamples: boolean;
}

export interface ExpressionDna {
  frequentExpressions: string[];
  commonTransitions: string[];
  exampleIntroducers: string[];
  emphasisPatterns: string[];
  openingPatterns: string[];
  closingPatterns: string[];
}

export interface WritingDnaProfileDto {
  id: string;
  userId: string;
  contextKey: string;
  label: string;
  isCustom: boolean;
  version: number;
  confidence: number;
  sampleCount: number;
  wordCount: number;
  vocabularyDna: VocabularyDna;
  grammarDna: GrammarDna;
  structureDna: StructureDna;
  toneDna: ToneDna;
  explanationDna: ExplanationDna;
  expressionDna: ExpressionDna;
  manualOverrides: {
    removedItems?: string[];
    blockedWords?: string[];
    pinnedInstructions?: string[];
  };
  updatedAt: string;
}

export interface WritingDnaSampleDto {
  id: string;
  contextKey: string;
  sourceType: string;
  docId: string | null;
  wordCount: number;
  excerpt: string;
  provenanceStatus: string;
  included: boolean;
  createdAt: string;
}

export interface WritingDnaSnapshotDto {
  id: string;
  contextKey: string;
  version: number;
  evolutionDelta: Record<string, string>;
  createdAt: string;
}

export interface WritingDnaOverviewDto {
  preference: WritingDnaPreferenceState;
  readiness: {
    ready: boolean;
    minSamplesRequired: number;
    minWordsRequired: number;
    totalSamples: number;
    totalWords: number;
    readyProfileCount: number;
  };
  builtinContexts: Array<{ contextKey: string; label: string }>;
  profiles: WritingDnaProfileDto[];
  samples: WritingDnaSampleDto[];
  snapshots: WritingDnaSnapshotDto[];
}
