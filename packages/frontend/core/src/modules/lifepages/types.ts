export type JournalWritingStyle =
  | 'personal_diary'
  | 'travel_journal'
  | 'minimalist'
  | 'storytelling'
  | 'professional_logbook'
  | 'scrapbook';

export const JOURNAL_STYLE_OPTIONS: Array<{
  value: JournalWritingStyle;
  label: string;
}> = [
  { value: 'personal_diary', label: 'Personal Diary' },
  { value: 'travel_journal', label: 'Travel Journal' },
  { value: 'minimalist', label: 'Minimalist' },
  { value: 'storytelling', label: 'Storytelling' },
  { value: 'professional_logbook', label: 'Professional Logbook' },
  { value: 'scrapbook', label: 'Scrapbook' },
];

export interface JournalMediaItemDto {
  id: string;
  journalId: string;
  eventId: string | null;
  sectionId: string | null;
  fileUrl: string;
  mimeType: string;
  fileType: 'image' | 'document' | 'audio';
  fileSize: number;
  originalFilename: string;
  isDuplicateOf: string | null;
  extractedText: string | null;
  imageDescription: string | null;
  transcript: string | null;
  timestamp: string | null;
  exifMetadata: Record<string, unknown>;
  placementMode: 'inline' | 'gallery' | 'document_card' | 'audio';
  placementConfidence: number;
  placementStatus: 'auto_placed' | 'suggested' | 'unassigned' | 'manual';
  caption: string | null;
  positionOrder: number;
}

export interface GeneratedSectionMediaRef {
  media_id: string;
  placement: 'inline' | 'gallery' | 'document_card' | 'audio';
  position: number;
  confidence: number;
  caption?: string;
  status?: 'auto_placed' | 'suggested' | 'unassigned' | 'manual';
}

export interface GeneratedJournalSection {
  id: string;
  heading: string;
  content: string;
  event_type: string;
  time_label?: string | null;
  location?: string | null;
  uncertain_timing?: boolean;
  media: GeneratedSectionMediaRef[];
}

export interface GeneratedJournalPayload {
  title: string;
  description: string;
  date?: string | null;
  location?: string | null;
  introduction: string;
  sections: GeneratedJournalSection[];
  reflections: string;
  closing_summary: string;
  unassigned_media: string[];
  tags: string[];
  chapter_title?: string | null;
  ai_generated: boolean;
  fallback_used?: boolean;
  fallback_reason?: string;
}

export interface JournalRecordDto {
  id: string;
  userId: string;
  workspaceId: string;
  title: string;
  description: string;
  journalDate: string | null;
  endDate: string | null;
  location: string | null;
  writingStyle: JournalWritingStyle;
  coverMediaId: string | null;
  chapterTitle: string | null;
  tags: string[];
  generatedContent: GeneratedJournalPayload | Record<string, never>;
  originalInput: string;
  companionNotes: Array<{ question: string; answer: string }>;
  status: 'draft' | 'processing' | 'ready' | 'failed';
  processingStage: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
  media: JournalMediaItemDto[];
}

export interface MemoryConnectionDto {
  label: string;
  reason: string;
  journalIds: string[];
}

export interface LifePagesDashboardDto {
  journals: JournalRecordDto[];
  stats: {
    totalJournals: number;
    totalPhotos: number;
    totalDocuments: number;
    totalAudioNotes: number;
    uniqueLocations: number;
  };
  collections: Array<{
    name: string;
    count: number;
    journalIds: string[];
  }>;
  calendarDates: Record<string, number>;
  connections: MemoryConnectionDto[];
}

export interface MemoryTimelineItemDto {
  journalId: string;
  title: string;
  dateIso: string;
  dateLabel: string;
  location: string | null;
  description: string;
  tags: string[];
  photoCount: number;
  docCount: number;
  audioCount: number;
  coverMediaId: string | null;
  chapterTitle: string | null;
}

export interface MemorySearchResultDto {
  journal: JournalRecordDto;
  score: number;
  matchedReason: string;
}
