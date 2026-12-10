import { z } from 'zod';

export const JOURNAL_WRITING_STYLES = [
  'personal_diary',
  'travel_journal',
  'minimalist',
  'storytelling',
  'professional_logbook',
  'scrapbook',
] as const;

export type JournalWritingStyle = (typeof JOURNAL_WRITING_STYLES)[number];

export const WRITING_STYLE_LABELS: Record<JournalWritingStyle, string> = {
  personal_diary: 'Personal Diary',
  travel_journal: 'Travel Journal',
  minimalist: 'Minimalist',
  storytelling: 'Storytelling',
  professional_logbook: 'Professional Logbook',
  scrapbook: 'Scrapbook',
};

export const FlexibleDateSchema = z
  .string()
  .refine(
    s => /^\d{4}-\d{2}-\d{2}/.test(s) && !Number.isNaN(Date.parse(s)),
    'Invalid date or datetime'
  );

export const CreateJournalSchema = z.object({
  workspaceId: z.string().min(1),
  title: z.string().trim().max(240).optional(),
  originalInput: z.string().max(100_000).optional().default(''),
  journalDate: FlexibleDateSchema.nullable().optional(),
  endDate: FlexibleDateSchema.nullable().optional(),
  location: z.string().trim().max(240).nullable().optional(),
  writingStyle: z.enum(JOURNAL_WRITING_STYLES).default('personal_diary'),
  chapterTitle: z.string().trim().max(240).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(60)).max(25).optional(),
});

export const GenerateJournalSchema = z.object({
  writingStyle: z.enum(JOURNAL_WRITING_STYLES).optional(),
  additionalNotes: z.string().max(40_000).optional(),
  companionAnswers: z
    .array(
      z.object({
        question: z.string(),
        answer: z.string().max(4000),
      })
    )
    .max(10)
    .optional(),
  async: z.boolean().optional().default(false),
});

export const RegenerateJournalSchema = z.object({
  sectionId: z.string().trim().min(1).optional(),
  writingStyle: z.enum(JOURNAL_WRITING_STYLES).optional(),
  additionalNotes: z.string().max(40_000).optional(),
  instruction: z.string().trim().max(1000).optional(),
});

export const SectionMediaRefSchema = z.object({
  media_id: z.string().min(1),
  placement: z
    .enum(['inline', 'gallery', 'document_card', 'audio'])
    .default('inline'),
  position: z.number().int().min(0).default(0),
  confidence: z.number().min(0).max(1).default(0.5),
  caption: z.string().max(300).optional(),
  status: z
    .enum(['auto_placed', 'suggested', 'unassigned', 'manual'])
    .optional(),
});

export const GeneratedSectionSchema = z.object({
  id: z.string().min(1),
  heading: z.string().min(1).max(200),
  content: z.string().min(1),
  event_type: z.string().default('moment'),
  time_label: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  uncertain_timing: z.boolean().optional().default(false),
  media: z.array(SectionMediaRefSchema).default([]),
});

export const GeneratedJournalPayloadSchema = z.object({
  title: z.string().min(1).max(240),
  description: z.string().max(600).default(''),
  date: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  introduction: z.string().default(''),
  sections: z.array(GeneratedSectionSchema).default([]),
  reflections: z.string().default(''),
  closing_summary: z.string().default(''),
  unassigned_media: z.array(z.string()).default([]),
  tags: z.array(z.string()).max(20).default([]),
  chapter_title: z.string().nullable().optional(),
  ai_generated: z.boolean().default(true),
  fallback_used: z.boolean().optional(),
  fallback_reason: z.string().optional(),
});

export type GeneratedJournalPayload = z.infer<
  typeof GeneratedJournalPayloadSchema
>;

export const UpdateJournalSchema = z.object({
  title: z.string().trim().min(1).max(240).optional(),
  description: z.string().max(2000).optional(),
  journalDate: FlexibleDateSchema.nullable().optional(),
  endDate: FlexibleDateSchema.nullable().optional(),
  location: z.string().trim().max(240).nullable().optional(),
  writingStyle: z.enum(JOURNAL_WRITING_STYLES).optional(),
  coverMediaId: z.string().nullable().optional(),
  chapterTitle: z.string().trim().max(240).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(60)).max(25).optional(),
  originalInput: z.string().max(100_000).optional(),
  generatedContent: GeneratedJournalPayloadSchema.partial().optional(),
});

export const UpdateMediaPlacementSchema = z.object({
  sectionId: z.string().nullable().optional(),
  placementMode: z
    .enum(['inline', 'gallery', 'document_card', 'audio'])
    .optional(),
  placementStatus: z
    .enum(['auto_placed', 'suggested', 'unassigned', 'manual'])
    .optional(),
  caption: z.string().max(300).nullable().optional(),
  positionOrder: z.number().int().min(0).optional(),
});

export const CompanionPromptRequestSchema = z.object({
  notes: z.string().max(20_000).optional(),
  location: z.string().max(200).optional(),
  date: z.string().max(100).optional(),
});

export const ExtractedEventItemSchema = z.object({
  title: z.string().min(1).max(180),
  description: z.string().default(''),
  time_label: z.string().nullable().optional(),
  event_date_iso: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  people_mentioned: z.array(z.string()).default([]),
  uncertain_timing: z.boolean().default(false),
  event_order: z.number().int().min(0).default(0),
  event_type: z.string().default('moment'),
});

export const ExtractedEventsResponseSchema = z.object({
  events: z.array(ExtractedEventItemSchema).default([]),
});

export type ExtractedEventItem = z.infer<typeof ExtractedEventItemSchema>;

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 30 * 1024 * 1024;

export function classifyUploadedMime(
  mimeType: string,
  filename: string
): 'image' | 'audio' | 'document' | null {
  const mime = mimeType.toLowerCase();
  const ext = filename.toLowerCase().split('.').pop() ?? '';
  if (
    mime.startsWith('image/') ||
    ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic'].includes(ext)
  ) {
    return 'image';
  }
  if (
    mime.startsWith('audio/') ||
    ['webm', 'mp3', 'wav', 'm4a', 'ogg', 'aac'].includes(ext)
  ) {
    return 'audio';
  }
  if (
    mime === 'application/pdf' ||
    mime.includes('wordprocessingml') ||
    mime.startsWith('text/') ||
    ['pdf', 'docx', 'txt', 'md', 'csv', 'rtf'].includes(ext)
  ) {
    return 'document';
  }
  return null;
}
