import { z } from 'zod';

export const ARCHITECT_MAX_RAW_CHARS = 150_000;

export const DocumentCategorySchema = z.enum([
  'academic',
  'professional',
  'educational',
  'technical',
  'creative',
]);
export type DocumentCategory = z.infer<typeof DocumentCategorySchema>;

export const ArchitectDocumentTypeSchema = z.enum([
  // Academic
  'research_paper',
  'literature_review',
  'thesis',
  'dissertation',
  'academic_assignment',
  'research_proposal',
  // Professional
  'project_report',
  'technical_report',
  'business_proposal',
  'project_documentation',
  'case_study',
  'business_report',
  // Educational
  'study_notes',
  'learning_guide',
  'qa_document',
  'summary_notes',
  // Technical
  'technical_documentation',
  'api_documentation',
  'readme',
  'software_project_report',
  // Creative
  'blog_article',
  'essay',
  'newsletter',
]);
export type ArchitectDocumentType = z.infer<typeof ArchitectDocumentTypeSchema>;

export const ArchitectTemplateIdSchema = z.enum([
  'ieee',
  'apa_7',
  'mla_9',
  'chicago',
  'generic_academic',
  'project_report_standard',
  'technical_spec',
  'business_proposal_clean',
  'study_guide_structured',
  'editorial_clean',
  'readme_markdown',
]);
export type ArchitectTemplateId = z.infer<typeof ArchitectTemplateIdSchema>;

export const ArchitectModeSchema = z.enum(['format', 'build']);
export type ArchitectMode = z.infer<typeof ArchitectModeSchema>;

export const BlockOriginSchema = z.enum([
  'author',
  'ai_suggested',
  'author_accepted_ai',
  'author_edited',
]);
export type BlockOrigin = z.infer<typeof BlockOriginSchema>;

export const ArchitectBlockTypeSchema = z.enum([
  'paragraph',
  'ordered_list',
  'unordered_list',
  'table',
  'figure',
  'caption',
  'equation',
  'reference',
  'page_break',
  'code',
  'callout',
]);
export type ArchitectBlockType = z.infer<typeof ArchitectBlockTypeSchema>;

export const SuggestionCategorySchema = z.enum([
  'writing',
  'structural',
  'research',
  'formatting',
]);
export type SuggestionCategory = z.infer<typeof SuggestionCategorySchema>;

export const SuggestionStatusSchema = z.enum([
  'pending',
  'accepted',
  'rejected',
  'ignored',
]);
export type SuggestionStatus = z.infer<typeof SuggestionStatusSchema>;

export const CompletenessStatusSchema = z.enum([
  'Detected',
  'Missing',
  'Needs Review',
  'Incomplete',
]);
export type CompletenessStatus = z.infer<typeof CompletenessStatusSchema>;

export const ArchitectSuggestionSchema = z.object({
  suggestion_id: z.string().min(1),
  block_id: z.string().optional(),
  section_id: z.string().optional(),
  category: SuggestionCategorySchema,
  title: z.string().min(1),
  reason: z.string().min(1),
  original_text: z.string().default(''),
  suggested_text: z.string().default(''),
  status: SuggestionStatusSchema.default('pending'),
  edited_text: z.string().optional(),
});
export type ArchitectSuggestion = z.infer<typeof ArchitectSuggestionSchema>;

export const ArchitectTableDataSchema = z.object({
  caption: z.string().optional(),
  headers: z.array(z.string()).default([]),
  rows: z.array(z.array(z.string())).default([]),
});

export const ArchitectFigureDataSchema = z.object({
  caption: z.string().default(''),
  description: z.string().optional(),
  url: z.string().optional(),
});

export const ArchitectBlockSchema = z.object({
  block_id: z.string().min(1),
  type: ArchitectBlockTypeSchema.default('paragraph'),
  original_text: z.string(),
  current_text: z.string(),
  origin: BlockOriginSchema.default('author'),
  ai_modified: z.boolean().default(false),
  source_index: z.number().int().nonnegative().default(0),
  role: z.string().optional(),
  items: z.array(z.string()).optional(),
  table: ArchitectTableDataSchema.optional(),
  figure: ArchitectFigureDataSchema.optional(),
  caption: z.string().optional(),
  equation_latex: z.string().optional(),
  suggestions: z.array(ArchitectSuggestionSchema).default([]),
});
export type ArchitectBlock = z.infer<typeof ArchitectBlockSchema>;

export const ArchitectSectionSchema = z.object({
  section_id: z.string().min(1),
  heading: z.string().min(1),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(1),
  status: CompletenessStatusSchema.default('Detected'),
  source_order: z.number().int().nonnegative().default(0),
  blocks: z.array(ArchitectBlockSchema).default([]),
});
export type ArchitectSection = z.infer<typeof ArchitectSectionSchema>;

export const CompletenessItemSchema = z.object({
  section: z.string().min(1),
  status: CompletenessStatusSchema,
  explanation: z.string().min(1),
  guidance: z.string().default(''),
});
export type CompletenessItem = z.infer<typeof CompletenessItemSchema>;

export const MissingInfoQuestionSchema = z.object({
  id: z.string().min(1),
  section: z.string().min(1),
  question: z.string().min(1),
  hint: z.string().default(''),
  answer: z.string().optional(),
});
export type MissingInfoQuestion = z.infer<typeof MissingInfoQuestionSchema>;

export const ArchitectVersionSnapshotSchema = z.object({
  version_id: z.string().min(1),
  created_at: z.string().min(1),
  label: z.string().min(1),
  title: z.string(),
  template: ArchitectTemplateIdSchema,
  sections: z.array(ArchitectSectionSchema),
  references: z.array(z.string()).default([]),
});
export type ArchitectVersionSnapshot = z.infer<
  typeof ArchitectVersionSnapshotSchema
>;

export const ArchitectDocumentSchema = z.object({
  title: z.string().default('Untitled Document'),
  subtitle: z.string().optional(),
  authors: z.array(z.string()).default([]),
  abstract: z.string().optional(),
  keywords: z.array(z.string()).default([]),
  document_type: ArchitectDocumentTypeSchema,
  template: ArchitectTemplateIdSchema,
  mode: ArchitectModeSchema.default('format'),
  metadata: z.record(z.string()).default({}),
  sections: z.array(ArchitectSectionSchema).default([]),
  references: z.array(z.string()).default([]),
  completeness: z.array(CompletenessItemSchema).default([]),
  missing_questions: z.array(MissingInfoQuestionSchema).default([]),
  version_history: z.array(ArchitectVersionSnapshotSchema).default([]),
});
export type ArchitectDocument = z.infer<typeof ArchitectDocumentSchema>;

export const AnalyzeArchitectRequestSchema = z.object({
  raw_text: z
    .string({ required_error: 'raw_text is required' })
    .transform(v => v.trim())
    .refine(v => v.length > 0, {
      message: 'Please provide raw text, notes, or upload a document first.',
    })
    .refine(v => v.length <= ARCHITECT_MAX_RAW_CHARS, {
      message: `Input exceeds maximum limit of ${ARCHITECT_MAX_RAW_CHARS.toLocaleString()} characters.`,
    }),
  mode: ArchitectModeSchema.default('format'),
  selection_mode: z.enum(['manual', 'auto_detect']).default('manual'),
  document_type: ArchitectDocumentTypeSchema.optional(),
  template: ArchitectTemplateIdSchema.optional(),
  title_hint: z.string().max(400).optional(),
});
export type AnalyzeArchitectRequest = z.infer<
  typeof AnalyzeArchitectRequestSchema
>;

export const StructureArchitectRequestSchema = z.object({
  raw_text: z.string().optional(),
  document: ArchitectDocumentSchema.optional(),
  document_type: ArchitectDocumentTypeSchema.optional(),
  template: ArchitectTemplateIdSchema.optional(),
  mode: ArchitectModeSchema.default('format'),
  user_answers: z
    .array(
      z.object({
        question_id: z.string(),
        section: z.string(),
        answer: z.string(),
      })
    )
    .optional(),
  proposed_order: z.array(z.string()).optional(),
});

export const SuggestionsArchitectRequestSchema = z.object({
  document: ArchitectDocumentSchema,
  focus: z
    .enum(['all', 'writing', 'structural', 'research', 'formatting'])
    .default('all'),
});

export const FormatArchitectRequestSchema = z.object({
  document: ArchitectDocumentSchema,
  template: ArchitectTemplateIdSchema,
});

export const ValidateArchitectRequestSchema = z.object({
  document: ArchitectDocumentSchema,
});

export const ExportArchitectRequestSchema = z.object({
  document: ArchitectDocumentSchema,
  format: z.enum(['pdf', 'docx', 'md']),
});
