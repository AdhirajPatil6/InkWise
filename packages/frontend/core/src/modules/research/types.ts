import {
  CitationStyleType,
  ResearchAnnotationType,
  ResearchProjectStatus,
  ResearchReadingStatus,
  ResearchTaskCategory,
  ResearchTaskPriority,
  ResearchTaskStatus,
  ResearchTemplateType,
  type AnalyzeResearchPaperMutation,
  type AskResearchAiMutation,
  type AuditResearchReferencesQuery,
  type FormatDocumentCitationsMutation,
  type GetResearchDashboardQuery,
  type GetResearchPaperQuery,
  type GetResearchWorkspaceProfileQuery,
  type ListLiteratureReviewEntriesQuery,
  type ListResearchDocumentsQuery,
  type ListResearchPaperAnnotationsQuery,
  type ListResearchPapersQuery,
  type ListResearchProjectsQuery,
  type ListResearchReferencesQuery,
  type PreviewFormatAsIeeeMutation,
  type ResearchGapAnalysisAndRecommendationsQuery,
  type ResearchTaskObjectType,
  type SynthesizeLiteratureReviewMutation,
} from '@affine/graphql';

import type {
  AcademicAlgorithm,
  AcademicAuthorExtended,
  AcademicFootnote,
  AcademicStyleCustomization,
  AcademicTitlePageMetadata,
} from './academic-engine/core/types';
import type { NormalizedRect } from '../pdf';

export {
  CitationStyleType,
  ResearchAnnotationType,
  ResearchProjectStatus,
  ResearchReadingStatus,
  ResearchTaskCategory,
  ResearchTaskPriority,
  ResearchTaskStatus,
  ResearchTemplateType,
};

export type { ResearchTaskObjectType };

export type ResearchReferenceObjectType =
  ListResearchReferencesQuery['researchReferences'][number];

export type ReferenceAuditSummary =
  AuditResearchReferencesQuery['auditResearchReferences'];

export type FormattedDocumentCitationsResult =
  FormatDocumentCitationsMutation['formatDocumentCitations'];

export type LiteratureReviewEntryObjectType =
  ListLiteratureReviewEntriesQuery['literatureReviewEntries'][number];

export type LiteratureReviewSynthesisResult =
  SynthesizeLiteratureReviewMutation['synthesizeLiteratureReview'];

export type PaperAnalysisResult =
  AnalyzeResearchPaperMutation['analyzeResearchPaper'];

export type ResearchAssistantResponse =
  AskResearchAiMutation['askResearchAi'];

export type ResearchAssistantMode =
  | 'research_assistant'
  | 'literature_review'
  | 'academic_writing'
  | 'paper_analysis'
  | 'citation_assistant';

export type ResearchWorkspaceProfileObjectType = NonNullable<
  GetResearchWorkspaceProfileQuery['researchWorkspaceProfile']
>;

export type ResearchDashboardSummaryObjectType =
  GetResearchDashboardQuery['researchDashboard'];

export type ResearchProjectObjectType =
  ListResearchProjectsQuery['researchProjects'][number];

export type ResearchPaperObjectType =
  ListResearchPapersQuery['researchPapers'][number] & {
    extractedText?: string | null;
  };

export type ResearchPaperDetailObjectType =
  GetResearchPaperQuery['researchPaper'];

export type ResearchPaperAnnotationObjectType =
  ListResearchPaperAnnotationsQuery['researchPaperAnnotations'][number];

export type ResearchDocumentObjectType =
  ListResearchDocumentsQuery['researchDocuments'][number];

export type FormatAsIeeePreview =
  PreviewFormatAsIeeeMutation['previewFormatAsIeee'];

export interface AcademicAuthor {
  name: string;
  affiliation?: string;
  email?: string;
}

export interface AcademicSection {
  id: string;
  heading: string;
  level: 1 | 2 | 3;
  body: string;
}

export interface AcademicFigure {
  id: string;
  number: number;
  caption: string;
  description?: string;
}

export interface AcademicTable {
  id: string;
  number: number;
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface AcademicEquation {
  id: string;
  number: number;
  latex: string;
  label?: string;
}

export interface AcademicFormattingConfig {
  columnMode: 'single' | 'two';
  fontFamily: string;
  fontSizePt: number;
  lineSpacing: number;
  paragraphSpacingPt: number;
  headingStyle: 'ieee_roman' | 'numeric' | 'plain';
  pageSize: 'us-letter' | 'a4';
  marginTopInches: number;
  marginBottomInches: number;
  marginLeftInches: number;
  marginRightInches: number;
  figurePlacement: 'top' | 'here' | 'bottom';
  tablePlacement: 'top' | 'here' | 'bottom';
}

export interface ResearchExplorerItemRef {
  kind: 'doc' | 'paper' | 'note';
  id: string;
}

export interface ResearchExplorerFolder {
  id: string;
  name: string;
  parentId: string | null;
  projectId?: string | null;
  itemRefs: ResearchExplorerItemRef[];
}

export type StudioContextSelectionType =
  | 'document'
  | 'paragraph'
  | 'heading'
  | 'figure'
  | 'table'
  | 'equation'
  | 'citation';

export interface StudioContextSelection {
  type: StudioContextSelectionType;
  label?: string;
  sectionId?: string;
  sectionIndex?: number;
  figureId?: string;
  tableId?: string;
  equationId?: string;
  citeKey?: string;
  selectedText?: string;
}

export interface DocumentValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  category: string;
  message: string;
  targetArea:
    | 'abstract'
    | 'indexTerms'
    | 'section'
    | 'figure'
    | 'table'
    | 'references'
    | 'formatting';
  targetSectionId?: string;
}

export interface AcademicDocumentContent {
  title: string;
  authors: Array<AcademicAuthor & Partial<AcademicAuthorExtended>>;
  abstract: string;
  indexTerms: string[];
  sections: AcademicSection[];
  figures: AcademicFigure[];
  tables: AcademicTable[];
  equations: AcademicEquation[];
  algorithms?: AcademicAlgorithm[];
  footnotes?: AcademicFootnote[];
  acknowledgment: string;
  references: string[];
  wordCount: number;
  formatting?: AcademicFormattingConfig;
  academicStyle?: AcademicStyleCustomization;
  titlePageMeta?: AcademicTitlePageMetadata;
  undoHistory?: Array<{
    savedAt: string;
    title: string;
    templateType: ResearchTemplateType;
    structuredContent: AcademicDocumentContent;
  }>;
}

export type ReaderAiAction =
  | 'explain_paragraph'
  | 'simplify_terminology'
  | 'summarize_section'
  | 'extract_findings'
  | 'identify_methodology'
  | 'explain_equations'
  | 'generate_questions'
  | 'extract_limitations'
  | 'future_directions';

export interface ReaderAiResponse {
  action: ReaderAiAction;
  paperId: string;
  pageNumber?: number;
  verifiedFromSource: string[];
  aiAnalysis: string;
  keyPoints: string[];
  modelId: string;
}

export type WritingAssistanceAction =
  | 'improve_tone'
  | 'rewrite_professional'
  | 'simplify_writing'
  | 'expand'
  | 'shorten'
  | 'improve_clarity'
  | 'check_grammar'
  | 'find_repetition'
  | 'find_unsupported_claims'
  | 'suggest_transitions';

export interface WritingAssistanceResponse {
  action: WritingAssistanceAction;
  originalText: string;
  suggestedText: string;
  findings: string[];
  disclaimer: string;
  modelId: string;
}

export type PdfHighlightRect = NormalizedRect & {
  pageNumber?: number;
};

export type GapAnalysisRecommendationsSummary =
  ResearchGapAnalysisAndRecommendationsQuery['researchGapAnalysisAndRecommendations'];

export interface PaperRecommendationItem {
  title: string;
  authors: string[];
  publicationYear: number | null;
  publication: string | null;
  doi: string | null;
  url: string | null;
  citedByCount: number;
  source: string;
}

export interface PaperAnalysisFields {
  researchProblem?: string;
  objectives?: string[];
  proposedMethodology?: string;
  dataset?: string;
  algorithms?: string[];
  experimentalResults?: string;
  advantages?: string[];
  limitations?: string[];
  futureScope?: string;
}
