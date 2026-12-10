export type ResearchScopeType =
  | 'entire_canvas'
  | 'selected_canvas_objects'
  | 'research_bin_snippets'
  | 'paper_collection'
  | 'literature_matrix';

export interface ResearchScopeSelection {
  scopeType: ResearchScopeType;
  canvasDocId?: string;
  selectedCanvasNodeIds?: string[];
  selectedSnippetIds?: string[];
  paperIds?: string[];
  projectId?: string;
  collectionName?: string;
  literatureEntryIds?: string[];
}

export type EvidenceSourceKind =
  | 'canvas_node'
  | 'research_bin_snippet'
  | 'research_paper'
  | 'literature_entry';

export interface ScopedEvidenceSource {
  id: string;
  kind: EvidenceSourceKind;
  title: string;
  docId?: string;
  paperId?: string;
  blockId?: string;
  collectionName?: string;
  projectId?: string;
  authors?: string[];
  publicationYear?: number | null;
  venue?: string | null;
  doi?: string | null;
  methodology?: string;
  population?: string;
  region?: string;
  timePeriod?: string;
  limitations?: string;
  fullText: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ResearchSnippet {
  id: string;
  sourceId: string;
  sourceKind: EvidenceSourceKind;
  sourceTitle: string;
  docId?: string;
  paperId?: string;
  blockId?: string;
  annotationId?: string;
  pageNumber?: number;
  excerpt: string;
  comment?: string;
  methodology?: string;
  population?: string;
  context?: string;
  tags: string[];
  createdAt: string;
}

export type ThemeSupportLevel =
  | 'well_supported'
  | 'weakly_supported'
  | 'unexplored';

export interface ThemeCoverageItem {
  id: string;
  theme: string;
  supportLevel: ThemeSupportLevel;
  sourceIds: string[];
  snippetIds: string[];
  excerpts: Array<{
    snippetId: string;
    sourceId: string;
    sourceTitle: string;
    excerpt: string;
    pageNumber?: number;
  }>;
  coverageLabel: string;
  isGapInCollectedResearch: boolean;
}

export type FacetGapCategory =
  | 'missing_topic'
  | 'underrepresented_population'
  | 'underrepresented_region'
  | 'underrepresented_methodology'
  | 'missing_time_period'
  | 'repeated_limitation'
  | 'unanswered_question';

export type GapFeedbackStatus =
  | 'relevant'
  | 'irrelevant'
  | 'addressed'
  | 'under_investigation';

export interface FacetGapItem {
  id: string;
  category: FacetGapCategory;
  title: string;
  description: string;
  scopeDisclaimer: string;
  observedValues: string[];
  missingOrUnderrepresented: string[];
  supportingSourceIds: string[];
  supportingSnippetIds: string[];
  supportingExcerpts: Array<{
    snippetId: string;
    sourceId: string;
    sourceTitle: string;
    excerpt: string;
    pageNumber?: number;
  }>;
  status: GapFeedbackStatus;
  linkedCanvasNodeIds: string[];
  canvasNoteId?: string | null;
}

export interface ConflictingClaimSide {
  sourceId: string;
  sourceTitle: string;
  snippetId: string;
  claimText: string;
  excerpt: string;
  pageNumber?: number;
  docId?: string;
  paperId?: string;
  methodology?: string;
  population?: string;
  context?: string;
}

export type ContradictionReviewStatus =
  | 'pending'
  | 'confirmed_contradiction'
  | 'methodology_difference'
  | 'context_difference'
  | 'dismissed';

export interface ContradictionRecord {
  id: string;
  pairKey: string;
  topic: string;
  claims: ConflictingClaimSide[];
  methodologyDifferences: string[];
  populationContextDifferences: string[];
  possibleExplanations: string[];
  reviewStatus: ContradictionReviewStatus;
  reviewerNote?: string;
  requiresResearcherReview: true;
}

export interface NextResearchActions {
  suggestedKeywords: string[];
  sourceTypesToSearch: string[];
  questionsToInvestigate: string[];
  populationsOrContexts: string[];
  methodologiesToExplore: string[];
}

export interface SuggestedResearchQuestion {
  id: string;
  question: string;
  editedQuestion?: string;
  whyEmerged: string;
  supportingEvidenceIds: string[];
  relatedSourceIds: string[];
  missingEvidence: string;
  additionalResearchNeeded: string;
  nextActions: NextResearchActions;
  confidenceLevel: 'preliminary' | 'moderate' | 'strong_signal';
  limitations: string;
  isAiGenerated: true;
  status: GapFeedbackStatus;
  linkedCanvasNodeIds: string[];
  canvasNoteId?: string | null;
}

export interface ExternalLiteratureItem {
  title: string;
  authors: string[];
  publicationYear: number | null;
  publication: string | null;
  doi: string | null;
  url: string | null;
  citedByCount: number;
  source: 'openalex';
  isExternalToWorkspace: true;
}

export interface AnalysisTransparencyMetrics {
  scopeType: ResearchScopeType;
  scopeDescription: string;
  documentsAnalyzed: number;
  snippetsAnalyzed: number;
  contradictionsDetected: number;
  isInsufficient: boolean;
  insufficiencyReason?: string;
  limitationsNote: string;
  confidenceDisclaimer: string;
}

export interface AnalysisVersionDiff {
  previousVersion: number;
  newThemes: string[];
  resolvedGaps: string[];
  newContradictions: string[];
  addedSourceIds: string[];
  preservedFeedbackCount: number;
}

export interface GapFeedbackEntry {
  gapStatus?: GapFeedbackStatus;
  editedQuestion?: string;
  contradictionReviewStatus?: ContradictionReviewStatus;
  reviewerNote?: string;
  linkedCanvasNodeIds?: string[];
  canvasNoteId?: string | null;
}

export interface LinkedCanvasGapEdge {
  id: string;
  gapId: string;
  gapTitle: string;
  canvasNodeId: string;
  connectorElementId?: string | null;
  createdAt: string;
}

export interface KnowledgeGapAnalysisSnapshot {
  analysisId: string;
  version: number;
  timestamp: string;
  collectionFingerprint: string;
  hasCollectionChanged: boolean;
  pendingSourceDeltaCount: number;
  scope: ResearchScopeSelection;
  sources: ScopedEvidenceSource[];
  snippets: ResearchSnippet[];
  metrics: AnalysisTransparencyMetrics;
  themes: ThemeCoverageItem[];
  facetGaps: FacetGapItem[];
  contradictions: ContradictionRecord[];
  researchQuestions: SuggestedResearchQuestion[];
  versionDiff: AnalysisVersionDiff | null;
  externalRecommendations: ExternalLiteratureItem[];
  feedbackByKey: Record<string, GapFeedbackEntry>;
  linkedCanvasEdges: LinkedCanvasGapEdge[];
  gapMapEnabled: boolean;
  isAnalyzing: boolean;
  lastError: string | null;
}

// ---------------------------------------------------------------------------
// Page View Live Writing Gap Assistant ("Canvas Writing Coach")
// ---------------------------------------------------------------------------

export type PageCanvasSourceMode =
  | 'all_workspace_canvas'
  | 'current_doc_canvas'
  | 'specific_canvas_doc';

export type CanvasMaterialKind =
  | 'canvas_note'
  | 'shape'
  | 'frame'
  | 'mindmap'
  | 'edgeless_text'
  | 'linked_doc'
  | 'image'
  | 'bookmark'
  | 'bin_snippet';

export interface CanvasMaterialItem {
  id: string;
  kind: CanvasMaterialKind;
  title: string;
  excerpt: string;
  fullText: string;
  sourceDocId: string;
  sourceDocTitle: string;
  isFromCurrentDoc: boolean;
  blockId?: string;
  surfaceRefFlavour?: string;
  methodology?: string;
  population?: string;
  limitations?: string;
  citationKey?: string;
  tags: string[];
}

export interface PageDraftSection {
  blockId: string;
  heading: string;
  body: string;
}

export interface PageDraftExtract {
  docId: string;
  title: string;
  fullText: string;
  wordCount: number;
  headings: string[];
  sections: PageDraftSection[];
  activeSectionHeading: string;
  activeParagraph: string;
  citationKeysPresent: string[];
  fingerprint: string;
}

export type CanvasCoverageStatus =
  | 'missing'
  | 'partial'
  | 'covered'
  | 'dismissed';

export interface PageMissingMaterialSuggestion {
  id: string;
  material: CanvasMaterialItem;
  status: CanvasCoverageStatus;
  /** 0..1 fraction of key concepts/terms present in current draft */
  coverageRatio: number;
  /** True when highly relevant to the heading / paragraph currently being edited */
  matchesActiveSection: boolean;
  relevanceScore: number;
  reasonMissing: string;
  recommendedAction: string;
  /** Concrete draft text grounded strictly in this Canvas material */
  readyToInsertText: string;
  /** Optional AI-refined bridging text if generated by backend Gemini */
  aiSynthesizedText?: string;
  matchedTerms: string[];
  missingTerms: string[];
  canEmbedVisual: boolean;
  canEmbedCanvasDoc: boolean;
}

export interface PageFacetReminder {
  id: string;
  category:
    | 'methodology'
    | 'population'
    | 'limitation'
    | 'conflict'
    | 'unanswered_question';
  title: string;
  detail: string;
  sourceMaterialIds: string[];
  sourceTitles: string[];
  suggestedAdditionText: string;
}

export interface PageWritingGapSnapshot {
  docId: string;
  timestamp: string;
  sourceMode: PageCanvasSourceMode;
  targetCanvasDocId?: string;
  availableCanvasDocs: Array<{ id: string; title: string; isCurrent: boolean }>;
  draft: PageDraftExtract;
  totalCanvasMaterials: number;
  coveredCount: number;
  partialCount: number;
  missingCount: number;
  coveragePercent: number;
  suggestions: PageMissingMaterialSuggestion[];
  facetReminders: PageFacetReminder[];
  dismissedIds: string[];
  isUpdating: boolean;
  lastError: string | null;
}
