import {
  type AnalyzeResearchPaperMutation,
  type AskResearchAiMutation,
  type AuditResearchReferencesQuery,
  CitationStyleType,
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
  ResearchAnnotationType,
  type ResearchGapAnalysisAndRecommendationsQuery,
  ResearchProjectStatus,
  ResearchReadingStatus,
  ResearchTaskCategory,
  type ResearchTaskObjectType,
  ResearchTaskPriority,
  ResearchTaskStatus,
  ResearchTemplateType,
  type SynthesizeLiteratureReviewMutation,
} from '@affine/graphql';

import type { NormalizedRect } from '../pdf';
import type {
  AcademicAlgorithm,
  AcademicAuthorExtended,
  AcademicFootnote,
  AcademicStyleCustomization,
  AcademicTitlePageMetadata,
} from './academic-engine/core/types';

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

export type ResearchAssistantResponse = AskResearchAiMutation['askResearchAi'];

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

export const DEVIL_ADVOCATE_MAX_WORDS = 1500;

export type DevilAdvocateStrength =
  | 'Strong'
  | 'Moderate'
  | 'Weak'
  | 'Not an Argument';

export interface DevilAdvocateWeakness {
  type: string;
  severity: 'High' | 'Medium' | 'Low';
  description: string;
}

export interface DevilAdvocateAssumption {
  assumption: string;
  explanation: string;
}

export interface DevilAdvocateCounterargument {
  argument: string;
  reasoning: string;
}

export interface DevilAdvocateMissingEvidence {
  evidence_needed: string;
  reason: string;
}

export interface DevilAdvocateResearchDirection {
  question: string;
  keywords: string[];
}

export interface DevilAdvocateAnalysis {
  overall_assessment: {
    strength: DevilAdvocateStrength;
    summary: string;
  };
  weaknesses: DevilAdvocateWeakness[];
  hidden_assumptions: DevilAdvocateAssumption[];
  counterarguments: DevilAdvocateCounterargument[];
  missing_evidence: DevilAdvocateMissingEvidence[];
  research_directions: DevilAdvocateResearchDirection[];
  improved_argument: string;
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

export const ARCHITECT_MAX_RAW_CHARS = 150_000;

export type ArchitectCategory =
  | 'academic'
  | 'professional'
  | 'educational'
  | 'technical'
  | 'creative';

export type ArchitectDocumentType =
  | 'research_paper'
  | 'literature_review'
  | 'thesis'
  | 'dissertation'
  | 'academic_assignment'
  | 'research_proposal'
  | 'project_report'
  | 'technical_report'
  | 'business_proposal'
  | 'project_documentation'
  | 'case_study'
  | 'business_report'
  | 'study_notes'
  | 'learning_guide'
  | 'qa_document'
  | 'summary_notes'
  | 'technical_documentation'
  | 'api_documentation'
  | 'readme'
  | 'software_project_report'
  | 'blog_article'
  | 'essay'
  | 'newsletter';

export type ArchitectTemplateId =
  | 'ieee'
  | 'apa_7'
  | 'mla_9'
  | 'chicago'
  | 'generic_academic'
  | 'project_report_standard'
  | 'technical_spec'
  | 'business_proposal_clean'
  | 'study_guide_structured'
  | 'editorial_clean'
  | 'readme_markdown';

export type ArchitectMode = 'format' | 'build';

export type ArchitectBlockOrigin =
  | 'author'
  | 'ai_suggested'
  | 'author_accepted_ai'
  | 'author_edited';

export type ArchitectBlockType =
  | 'paragraph'
  | 'ordered_list'
  | 'unordered_list'
  | 'table'
  | 'figure'
  | 'caption'
  | 'equation'
  | 'reference'
  | 'page_break'
  | 'code'
  | 'callout';

export type ArchitectSuggestionCategory =
  | 'writing'
  | 'structural'
  | 'research'
  | 'formatting';

export type ArchitectSuggestionStatus =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'ignored';

export type ArchitectCompletenessStatus =
  | 'Detected'
  | 'Missing'
  | 'Needs Review'
  | 'Incomplete';

export interface ArchitectSuggestion {
  suggestion_id: string;
  block_id?: string;
  section_id?: string;
  category: ArchitectSuggestionCategory;
  title: string;
  reason: string;
  original_text: string;
  suggested_text: string;
  status: ArchitectSuggestionStatus;
  edited_text?: string;
}

export interface ArchitectBlock {
  block_id: string;
  type: ArchitectBlockType;
  original_text: string;
  current_text: string;
  origin: ArchitectBlockOrigin;
  ai_modified: boolean;
  source_index: number;
  role?: string;
  items?: string[];
  table?: { caption?: string; headers: string[]; rows: string[][] };
  figure?: { caption: string; description?: string; url?: string };
  caption?: string;
  equation_latex?: string;
  suggestions: ArchitectSuggestion[];
}

export interface ArchitectSection {
  section_id: string;
  heading: string;
  level: 1 | 2 | 3;
  status: ArchitectCompletenessStatus;
  source_order: number;
  blocks: ArchitectBlock[];
}

export interface ArchitectCompletenessItem {
  section: string;
  status: ArchitectCompletenessStatus;
  explanation: string;
  guidance: string;
}

export interface ArchitectMissingQuestion {
  id: string;
  section: string;
  question: string;
  hint: string;
  answer?: string;
}

export interface ArchitectVersionSnapshot {
  version_id: string;
  created_at: string;
  label: string;
  title: string;
  template: ArchitectTemplateId;
  sections: ArchitectSection[];
  references: string[];
}

export interface ArchitectDocument {
  title: string;
  subtitle?: string;
  authors: string[];
  abstract?: string;
  keywords: string[];
  document_type: ArchitectDocumentType;
  template: ArchitectTemplateId;
  mode: ArchitectMode;
  metadata: Record<string, string>;
  sections: ArchitectSection[];
  references: string[];
  completeness: ArchitectCompletenessItem[];
  missing_questions: ArchitectMissingQuestion[];
  version_history: ArchitectVersionSnapshot[];
}

export interface ArchitectDocumentTypeCatalogItem {
  type: ArchitectDocumentType;
  label: string;
  category: ArchitectCategory;
  categoryLabel: string;
  defaultTemplate: ArchitectTemplateId;
  expectedSections: string[];
  description: string;
}

export interface ArchitectHeadingRule {
  size_pt: number;
  bold: boolean;
  italic: boolean;
  uppercase: boolean;
  alignment: 'left' | 'center' | 'right';
  numbering: 'roman' | 'alpha' | 'decimal' | 'none';
  spacing_before_pt: number;
  spacing_after_pt: number;
}

export interface ArchitectTemplateConfig {
  template_id: ArchitectTemplateId;
  name: string;
  description: string;
  implemented_scope_note: string;
  page: {
    size: 'A4' | 'Letter';
    width_inches: number;
    height_inches: number;
    columns: 1 | 2;
    column_gap_inches: number;
    margins: {
      top: number;
      bottom: number;
      left: number;
      right: number;
    };
    page_numbering: boolean;
    header_text: string;
    footer_text: string;
    show_toc: boolean;
  };
  typography: {
    body_font: string;
    body_size: number;
    heading_font: string;
    line_spacing: number;
    paragraph_spacing_pt: number;
    alignment: 'left' | 'justify' | 'center';
    first_line_indent_inches: number;
  };
  sections: {
    title: {
      size_pt: number;
      bold: boolean;
      alignment: 'left' | 'center';
    };
    abstract: {
      enabled: boolean;
      label: string;
      size_pt: number;
      italic_label: boolean;
    };
    heading_1: ArchitectHeadingRule;
    heading_2: ArchitectHeadingRule;
    heading_3: ArchitectHeadingRule;
    references: {
      heading: string;
      style_label: string;
      hanging_indent_inches: number;
    };
  };
}

export interface ArchitectTemplatesCatalogResponse {
  document_types: ArchitectDocumentTypeCatalogItem[];
  templates: ArchitectTemplateConfig[];
}

export interface ArchitectValidationResult {
  completeness: ArchitectCompletenessItem[];
  formatting_warnings: string[];
  template_config: ArchitectTemplateConfig;
}

export interface ArchitectAnalyzeResponse {
  requires_type_approval: boolean;
  recommendation: {
    document_type: ArchitectDocumentType;
    label: string;
    confidence: 'high' | 'medium' | 'low';
    reason: string;
    suggested_template: ArchitectTemplateId;
  };
  understanding: {
    topic: string;
    central_objective: string;
    unit_count: number;
    repetitive_unit_indices: number[];
  };
  document: ArchitectDocument;
  validation: ArchitectValidationResult;
}

export type DeepInsightMode =
  | 'deep_discovery'
  | 'hidden_assumptions'
  | 'consequence_explorer'
  | 'thought_evolution'
  | 'hypothesis_generator';

export type DeepInsightSpeculationLevel =
  | 'supported'
  | 'reasoned_deduction'
  | 'hypothesis'
  | 'speculative';

export interface DeepInsightEvidenceLocation {
  unitId: string;
  docId: string;
  canvasId: string;
  blockId: string;
  docTitle?: string;
  unitType: string;
  excerpt: string;
}

export interface DeepInsightReasoningStep {
  step: string;
  kind: 'evidence' | 'inference';
  unit_id?: string;
}

export interface DeepInsightDiscovery {
  id: string;
  workspaceId: string;
  userId: string;
  jobId: string;
  canvasId: string | null;
  mode: DeepInsightMode;
  category: string;
  title: string;
  summary: string;
  noveltyScore: number;
  confidenceScore: number;
  speculationLevel: DeepInsightSpeculationLevel;
  verificationStatus: 'verified' | 'hypothesis_retained' | 'rejected';
  dismissed: boolean;
  savedToDocId: string | null;
  createdAt: string;
  discoveryBody: {
    connectedConcepts: string[];
    supportingUnitIds: string[];
    evidenceLocations: DeepInsightEvidenceLocation[];
    reasoningChain: DeepInsightReasoningStep[];
    counterEvidence: string[];
    underlyingAssumptions: string[];
    missingInformation: string[];
    investigationSuggestions: string[];
  };
  verificationReport: {
    verdict: string;
    evidenceSupported: boolean;
    reasoningCoherent: boolean;
    isMereRestatement: boolean;
    contradictionNotes?: string;
    reviewerNotes?: string;
  };
}

export interface DeepInsightGraphUnit {
  id: string;
  canvasId: string;
  sourceDocId: string;
  blockId: string;
  flavour: string;
  unitType: string;
  originalText: string;
  entities: string[];
  metadata: {
    docTitle?: string;
    excerpt?: string;
    domainTag?: string;
  };
}

export interface DeepInsightGraphEdge {
  id: string;
  sourceUnitId: string;
  targetUnitId: string;
  relationshipType: string;
  explanation: string;
  evidenceExcerpt: string;
  confidence: number;
  crossDomain: boolean;
}

export interface DeepInsightJobStatus {
  id: string;
  workspaceId: string;
  userId: string;
  canvasId: string | null;
  mode: DeepInsightMode;
  status:
    | 'queued'
    | 'extracting'
    | 'building_graph'
    | 'discovering'
    | 'verifying'
    | 'completed'
    | 'failed'
    | 'canceled';
  progressPct: number;
  stageMessage: string;
  error: string | null;
}

export interface DeepInsightWorkspaceOverview {
  insights: DeepInsightDiscovery[];
  graph: {
    units: DeepInsightGraphUnit[];
    edges: DeepInsightGraphEdge[];
    entities: Array<{
      id: string;
      normalizedName: string;
      displayName: string;
      unitIds: string[];
      docIds: string[];
    }>;
  };
  canvases: Array<{
    docId: string;
    title: string;
    mode: number;
  }>;
  latestJob: DeepInsightJobStatus | null;
}

export interface DeepInsightChallengeResponse {
  insightId: string;
  action: 'challenge' | 'counter_evidence';
  analysis: {
    critique_summary: string;
    counterarguments: string[];
    weakest_assumptions?: string[];
    evidence_gaps?: string[];
  };
  matchedCounterUnits: Array<{
    id: string;
    source_doc_id: string;
    block_id: string;
    unit_type: string;
    original_text: string;
    distance: number;
  }>;
}
