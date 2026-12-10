import { z } from 'zod';

export const DEVIL_ADVOCATE_MAX_WORDS = 1500;

export const DevilAdvocateAnalyzeRequestSchema = z.object({
  selected_text: z
    .string({ required_error: 'selected_text is required' })
    .transform(val => val.trim())
    .refine(val => val.length > 0, {
      message: 'Selected text cannot be empty.',
    })
    .refine(
      val => countWords(val) <= DEVIL_ADVOCATE_MAX_WORDS,
      val => ({
        message: `Selected text (${countWords(val)} words) exceeds the maximum of ${DEVIL_ADVOCATE_MAX_WORDS} words. Please select a shorter passage.`,
      })
    ),
});

export type DevilAdvocateAnalyzeRequest = z.infer<
  typeof DevilAdvocateAnalyzeRequestSchema
>;

export const DevilAdvocateWeaknessSchema = z.object({
  type: z.string().min(1).default('Logical Gap'),
  severity: z.enum(['High', 'Medium', 'Low']).catch('Medium'),
  description: z.string().min(1),
});

export const DevilAdvocateAssumptionSchema = z.object({
  assumption: z.string().min(1),
  explanation: z.string().min(1),
});

export const DevilAdvocateCounterargumentSchema = z.object({
  argument: z.string().min(1),
  reasoning: z.string().min(1),
});

export const DevilAdvocateMissingEvidenceSchema = z.object({
  evidence_needed: z.string().min(1),
  reason: z.string().min(1),
});

export const DevilAdvocateResearchDirectionSchema = z.object({
  question: z.string().min(1),
  keywords: z.array(z.string().min(1)).max(6).default([]),
});

export const DevilAdvocateResponseSchema = z.object({
  overall_assessment: z.object({
    strength: z
      .enum(['Strong', 'Moderate', 'Weak', 'Not an Argument'])
      .catch('Moderate'),
    summary: z.string().min(1),
  }),
  weaknesses: z.array(DevilAdvocateWeaknessSchema).max(3).default([]),
  hidden_assumptions: z.array(DevilAdvocateAssumptionSchema).max(5).default([]),
  counterarguments: z
    .array(DevilAdvocateCounterargumentSchema)
    .max(3)
    .default([]),
  missing_evidence: z
    .array(DevilAdvocateMissingEvidenceSchema)
    .max(5)
    .default([]),
  research_directions: z
    .array(DevilAdvocateResearchDirectionSchema)
    .max(3)
    .default([]),
  improved_argument: z.string().default(''),
});

export type DevilAdvocateResponse = z.infer<typeof DevilAdvocateResponseSchema>;

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}
