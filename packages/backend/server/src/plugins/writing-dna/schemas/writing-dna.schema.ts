import { z } from 'zod';

export const BUILTIN_WRITING_CONTEXTS = [
  'academic_writing',
  'casual_notes',
  'technical_writing',
  'professional_communication',
  'creative_writing',
  'general_conversation',
] as const;

export type BuiltinWritingContextKey =
  (typeof BUILTIN_WRITING_CONTEXTS)[number];

export const CONTEXT_LABELS: Record<string, string> = {
  academic_writing: 'Academic Writing',
  casual_notes: 'Casual Notes',
  technical_writing: 'Technical Writing',
  professional_communication: 'Professional Communication',
  creative_writing: 'Creative Writing',
  general_conversation: 'General Conversation',
};

export const WRITING_DNA_FEATURES = [
  'chatbot',
  'inlineAi',
  'writingAssistant',
  'rewriting',
  'grammar',
  'summarization',
  'explanation',
  'canvasAi',
  'devilAdvocate',
  'documentArchitect',
] as const;

export type WritingDnaFeatureKey = (typeof WRITING_DNA_FEATURES)[number];

export type WritingDnaTaskType =
  | 'chatbot'
  | 'writing_generation'
  | 'rewrite'
  | 'grammar'
  | 'summarize'
  | 'explain'
  | 'canvas_grounded';

export const DEFAULT_FEATURE_CONFIG: Record<WritingDnaFeatureKey, boolean> = {
  chatbot: true,
  inlineAi: true,
  writingAssistant: true,
  rewriting: true,
  grammar: true,
  summarization: true,
  explanation: true,
  canvasAi: true,
  devilAdvocate: true,
  documentArchitect: true,
};

export const VocabularyDnaSchema = z.object({
  preferredWords: z.array(z.string()).default([]),
  commonPhrases: z.array(z.string()).default([]),
  preferredSynonyms: z.record(z.string()).default({}),
  technicalVocabulary: z.array(z.string()).default([]),
  vocabularyLevel: z
    .enum(['accessible', 'balanced', 'advanced'])
    .default('balanced'),
  avoidedWords: z.array(z.string()).default([]),
  introductoryExpressions: z.array(z.string()).default([]),
  connectingExpressions: z.array(z.string()).default([]),
});

export type VocabularyDna = z.infer<typeof VocabularyDnaSchema>;

export const GrammarDnaSchema = z.object({
  voicePreference: z
    .enum(['active', 'balanced', 'passive_academic'])
    .default('balanced'),
  sentenceConstruction: z
    .enum(['simple_direct', 'mixed', 'compound_complex'])
    .default('mixed'),
  conjunctionPreferences: z.array(z.string()).default([]),
  punctuationHabits: z.array(z.string()).default([]),
  sentenceOpenings: z.array(z.string()).default([]),
  paragraphConstruction: z
    .enum(['single_idea', 'topic_evidence', 'dense_analytical'])
    .default('topic_evidence'),
});

export type GrammarDna = z.infer<typeof GrammarDnaSchema>;

export const StructureDnaSchema = z.object({
  avgSentenceLength: z
    .number()
    .transform(v => Number(Math.max(3, Math.min(80, v)).toFixed(1)))
    .default(16),
  preferredLengthRange: z.tuple([z.number(), z.number()]).default([10, 22]),
  lengthPreference: z
    .enum(['short_punchy', 'medium_balanced', 'long_analytical'])
    .default('medium_balanced'),
  sentenceComplexity: z.enum(['low', 'moderate', 'high']).default('moderate'),
  avgParagraphSentences: z
    .number()
    .transform(v => Number(Math.max(1, Math.min(20, v)).toFixed(1)))
    .default(3.5),
  listUsageFrequency: z
    .enum(['rare', 'moderate', 'frequent'])
    .default('moderate'),
  headingUsageFrequency: z
    .enum(['rare', 'moderate', 'frequent'])
    .default('moderate'),
  organizationStyle: z
    .enum(['structured_headings', 'mixed', 'continuous_narrative'])
    .default('mixed'),
  introConclusionStyle: z
    .enum(['direct_thesis', 'context_first', 'summary_oriented'])
    .default('direct_thesis'),
});

export type StructureDna = z.infer<typeof StructureDnaSchema>;

export const ToneDnaSchema = z.object({
  formality: z
    .enum(['casual', 'conversational_professional', 'formal', 'academic'])
    .default('conversational_professional'),
  directness: z.enum(['indirect', 'balanced', 'direct']).default('balanced'),
  professionalism: z
    .enum(['relaxed', 'professional', 'strictly_formal'])
    .default('professional'),
  expressiveness: z
    .enum(['restrained', 'moderate', 'expressive'])
    .default('moderate'),
  confidence: z
    .enum(['cautious_hedged', 'measured', 'assertive'])
    .default('measured'),
  conversationalStyle: z.boolean().default(false),
  detailLevel: z.enum(['concise', 'balanced', 'detailed']).default('balanced'),
  technicalDepth: z
    .enum(['accessible', 'intermediate', 'deep_technical'])
    .default('intermediate'),
});

export type ToneDna = z.infer<typeof ToneDnaSchema>;

export const ExplanationDnaSchema = z.object({
  primaryStructure: z
    .enum([
      'example_first',
      'definition_first',
      'step_by_step',
      'problem_solution',
      'comparison_based',
      'practical_first',
      'balanced',
    ])
    .default('balanced'),
  secondaryPatterns: z.array(z.string()).default([]),
  usesAnalogies: z.boolean().default(false),
  complexityProgression: z
    .enum(['simple_to_complex', 'top_down', 'flat'])
    .default('simple_to_complex'),
  prefersPracticalExamples: z.boolean().default(true),
});

export type ExplanationDna = z.infer<typeof ExplanationDnaSchema>;

export const ExpressionDnaSchema = z.object({
  frequentExpressions: z.array(z.string()).default([]),
  commonTransitions: z.array(z.string()).default([]),
  exampleIntroducers: z.array(z.string()).default([]),
  emphasisPatterns: z.array(z.string()).default([]),
  openingPatterns: z.array(z.string()).default([]),
  closingPatterns: z.array(z.string()).default([]),
});

export type ExpressionDna = z.infer<typeof ExpressionDnaSchema>;

export const ManualOverridesSchema = z.object({
  removedItems: z.array(z.string()).default([]),
  blockedWords: z.array(z.string()).default([]),
  pinnedInstructions: z.array(z.string()).default([]),
});

export type ManualOverrides = z.infer<typeof ManualOverridesSchema>;

export const UpdatePreferencesSchema = z.object({
  personalizationEnabled: z.boolean().optional(),
  learningEnabled: z.boolean().optional(),
  consistencyCheckEnabled: z.boolean().optional(),
  manualContextKey: z.string().max(64).nullable().optional(),
  featureConfig: z.record(z.boolean()).optional(),
  excludedDocIds: z.array(z.string().min(1)).max(500).optional(),
});

export const CreateCustomProfileSchema = z.object({
  contextKey: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[a-z0-9_]+$/i, 'Use letters, numbers, or underscores'),
  label: z.string().trim().min(2).max(80),
  toneDna: ToneDnaSchema.partial().optional(),
  explanationDna: ExplanationDnaSchema.partial().optional(),
  structureDna: StructureDnaSchema.partial().optional(),
});

export const UpdateProfileSchema = z.object({
  label: z.string().trim().min(2).max(80).optional(),
  vocabularyDna: VocabularyDnaSchema.partial().optional(),
  grammarDna: GrammarDnaSchema.partial().optional(),
  structureDna: StructureDnaSchema.partial().optional(),
  toneDna: ToneDnaSchema.partial().optional(),
  explanationDna: ExplanationDnaSchema.partial().optional(),
  expressionDna: ExpressionDnaSchema.partial().optional(),
  manualOverrides: ManualOverridesSchema.partial().optional(),
  removePreferenceItem: z
    .object({
      pillar: z.enum(['vocabulary', 'grammar', 'expression', 'explanation']),
      field: z.string().min(1),
      value: z.string().min(1),
    })
    .optional(),
});

export const IngestSampleSchema = z.object({
  text: z.string().trim().min(20).max(40000),
  contextKey: z.string().trim().min(2).max(64).optional(),
  sourceType: z
    .enum(['manual_sample', 'external_opt_in'])
    .default('manual_sample'),
  docId: z.string().optional(),
  workspaceId: z.string().optional(),
});

export const ResetProfileSchema = z.object({
  contextKey: z.string().trim().min(1).max(64).optional(),
});

export const DeepLinguisticLlmSchema = z.object({
  vocabulary_level: z.enum(['accessible', 'balanced', 'advanced']).optional(),
  preferred_phrases: z.array(z.string()).max(12).optional(),
  introductory_expressions: z.array(z.string()).max(8).optional(),
  connecting_expressions: z.array(z.string()).max(10).optional(),
  example_introducers: z.array(z.string()).max(6).optional(),
  emphasis_patterns: z.array(z.string()).max(6).optional(),
  sentence_openings: z.array(z.string()).max(6).optional(),
  primary_explanation_style: z
    .enum([
      'example_first',
      'definition_first',
      'step_by_step',
      'problem_solution',
      'comparison_based',
      'practical_first',
      'balanced',
    ])
    .optional(),
  uses_analogies: z.boolean().optional(),
  formality: z
    .enum(['casual', 'conversational_professional', 'formal', 'academic'])
    .optional(),
  directness: z.enum(['indirect', 'balanced', 'direct']).optional(),
  detail_level: z.enum(['concise', 'balanced', 'detailed']).optional(),
});

export interface DeterministicTextSignals {
  wordCount: number;
  sentenceCount: number;
  paragraphCount: number;
  avgSentenceLength: number;
  avgParagraphSentences: number;
  passiveRatio: number;
  contractionRatio: number;
  listRatio: number;
  headingRatio: number;
  advancedWordRatio: number;
  usesExamplesEarly: boolean;
  usesDefinitionsEarly: boolean;
  usesStepMarkers: boolean;
  usesProblemSolution: boolean;
  usesComparisonMarkers: boolean;
  usesAnalogies: boolean;
  frequentWords: string[];
  matchedExpressions: string[];
  matchedConnectors: string[];
  matchedIntroducers: string[];
  matchedOpenings: string[];
  punctuationTraits: string[];
}
