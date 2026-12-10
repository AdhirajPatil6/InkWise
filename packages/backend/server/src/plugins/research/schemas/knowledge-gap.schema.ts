import { z } from 'zod';

export const AnalyzeKnowledgeGapSchema = z.object({
  scopeKey: z.string().min(1).max(200),
  scope: z.record(z.unknown()),
  sources: z
    .array(
      z.object({
        id: z.string(),
        kind: z.string(),
        title: z.string(),
        methodology: z.string().optional(),
        population: z.string().optional(),
        region: z.string().optional(),
        publicationYear: z.number().nullable().optional(),
        limitations: z.string().optional(),
        excerpt: z.string().max(4000),
      })
    )
    .max(120),
  snippets: z
    .array(
      z.object({
        id: z.string(),
        sourceId: z.string(),
        sourceTitle: z.string(),
        pageNumber: z.number().optional(),
        excerpt: z.string().max(2000),
      })
    )
    .max(250)
    .default([]),
  localThemes: z.array(z.string()).max(40).default([]),
  localContradictionCount: z.number().int().min(0).default(0),
});

export const SaveKnowledgeGapRunSchema = z.object({
  scopeKey: z.string().min(1).max(200),
  snapshot: z.record(z.unknown()),
});

export const ExternalLiteratureSearchSchema = z.object({
  query: z.string().min(2).max(300),
});

export const WritingCoachSuggestSchema = z.object({
  draftTitle: z.string().max(300).default('Untitled Page'),
  activeSectionHeading: z.string().max(300).default(''),
  surroundingParagraph: z.string().max(2000).default(''),
  materialTitle: z.string().min(1).max(400),
  materialSourceDocTitle: z.string().max(300).default('Canvas'),
  materialText: z.string().min(1).max(3000),
  citationKey: z.string().max(120).optional(),
});
