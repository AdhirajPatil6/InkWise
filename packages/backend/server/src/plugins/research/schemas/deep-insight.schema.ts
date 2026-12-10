import { z } from 'zod';

export const DEEP_INSIGHT_UNIT_TYPES = [
  'claim',
  'observation',
  'fact',
  'hypothesis',
  'argument',
  'definition',
  'question',
  'decision',
  'conclusion',
  'example',
  'assumption',
  'prediction',
] as const;

export const DeepInsightUnitTypeSchema = z.enum(DEEP_INSIGHT_UNIT_TYPES);
export type DeepInsightUnitType = z.infer<typeof DeepInsightUnitTypeSchema>;

export const DEEP_INSIGHT_RELATIONS = [
  'supports',
  'contradicts',
  'explains',
  'causes',
  'depends_on',
  'extends',
  'generalizes',
  'specializes',
  'provides_evidence_for',
  'is_example_of',
  'shares_mechanism_with',
] as const;

export const DeepInsightRelationSchema = z.enum(DEEP_INSIGHT_RELATIONS);
export type DeepInsightRelationType = z.infer<typeof DeepInsightRelationSchema>;

export const DEEP_INSIGHT_MODES = [
  'deep_discovery',
  'hidden_assumptions',
  'consequence_explorer',
  'thought_evolution',
  'hypothesis_generator',
] as const;

export const DeepInsightModeSchema = z.enum(DEEP_INSIGHT_MODES);
export type DeepInsightMode = z.infer<typeof DeepInsightModeSchema>;

export const SPECULATION_LEVELS = [
  'supported',
  'reasoned_deduction',
  'hypothesis',
  'speculative',
] as const;

export const SpeculationLevelSchema = z.enum(SPECULATION_LEVELS);
export type SpeculationLevel = z.infer<typeof SpeculationLevelSchema>;

export const VerificationStatusSchema = z.enum([
  'verified',
  'hypothesis_retained',
  'rejected',
]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const StartDeepInsightJobSchema = z.object({
  mode: DeepInsightModeSchema.default('deep_discovery'),
  canvasId: z.string().trim().min(1).optional(),
  forceReindex: z.boolean().optional().default(false),
});
export type StartDeepInsightJobInput = z.infer<
  typeof StartDeepInsightJobSchema
>;

export const ChallengeInsightRequestSchema = z.object({
  action: z.enum(['challenge', 'counter_evidence']).default('challenge'),
});

export const DismissInsightSchema = z.object({
  dismissed: z.boolean().default(true),
});

export const SaveToCanvasSchema = z.object({
  targetDocId: z.string().trim().min(1).optional(),
});

export const ExtractedUnitsResponseSchema = z.object({
  units: z
    .array(
      z.object({
        source_block_index: z.number().int().nonnegative(),
        unit_type: DeepInsightUnitTypeSchema.catch('observation'),
        excerpt: z.string().min(1),
        entities: z.array(z.string().min(1)).max(12).default([]),
        domain_tag: z.string().default('general'),
      })
    )
    .default([]),
});

export const ClassifiedEdgeResponseSchema = z.object({
  relationships: z
    .array(
      z.object({
        pair_index: z.number().int().nonnegative(),
        relationship_type: z
          .union([DeepInsightRelationSchema, z.literal('none')])
          .catch('none'),
        explanation: z.string().default(''),
        evidence_excerpt: z.string().default(''),
        confidence: z.number().min(0).max(1).catch(0.5),
      })
    )
    .default([]),
});

export const CandidateDiscoverySchema = z.object({
  category: z.string().min(1).default('cross_domain_pattern'),
  title: z.string().min(1),
  summary: z.string().min(1),
  connected_concepts: z.array(z.string()).default([]),
  supporting_unit_ids: z.array(z.string()).default([]),
  reasoning_chain: z
    .array(
      z.object({
        step: z.string().min(1),
        kind: z.enum(['evidence', 'inference']).catch('inference'),
        unit_id: z.string().optional(),
      })
    )
    .default([]),
  counter_evidence: z.array(z.string()).default([]),
  underlying_assumptions: z.array(z.string()).default([]),
  missing_information: z.array(z.string()).default([]),
  investigation_suggestions: z.array(z.string()).default([]),
  speculation_level: SpeculationLevelSchema.catch('reasoned_deduction'),
  non_obviousness_score: z.number().min(0).max(1).catch(0.6),
  novelty_score: z.number().min(0).max(1).catch(0.6),
  confidence_score: z.number().min(0).max(1).catch(0.6),
});

export const DiscoveryBatchResponseSchema = z.object({
  discoveries: z.array(CandidateDiscoverySchema).max(12).default([]),
});

export const VerificationVerdictSchema = z.object({
  verdicts: z
    .array(
      z.object({
        candidate_index: z.number().int().nonnegative(),
        verdict: VerificationStatusSchema.catch('rejected'),
        evidence_supported: z.boolean().catch(false),
        reasoning_coherent: z.boolean().catch(false),
        is_mere_restatement: z.boolean().catch(false),
        contradiction_notes: z.string().default(''),
        unverified_assumptions: z.array(z.string()).default([]),
        adjusted_confidence: z.number().min(0).max(1).catch(0.5),
        adjusted_speculation_level: SpeculationLevelSchema.catch('hypothesis'),
        reviewer_notes: z.string().default(''),
      })
    )
    .default([]),
});

export type DiscoveryCandidate = z.infer<typeof CandidateDiscoverySchema>;
