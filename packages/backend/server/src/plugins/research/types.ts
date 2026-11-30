import {
  Field,
  GraphQLISODateTime,
  ID,
  InputType,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import {
  CitationStyleType,
  ResearchAnnotationType,
  ResearchProjectStatus,
  ResearchReadingStatus,
  ResearchTaskCategory,
  ResearchTaskPriority,
  ResearchTaskStatus,
  ResearchTemplateType,
} from '@prisma/client';
import { GraphQLJSON } from 'graphql-scalars';

registerEnumType(ResearchProjectStatus, { name: 'ResearchProjectStatus' });
registerEnumType(ResearchReadingStatus, { name: 'ResearchReadingStatus' });
registerEnumType(ResearchAnnotationType, { name: 'ResearchAnnotationType' });
registerEnumType(ResearchTemplateType, { name: 'ResearchTemplateType' });
registerEnumType(CitationStyleType, { name: 'CitationStyleType' });
registerEnumType(ResearchTaskCategory, { name: 'ResearchTaskCategory' });
registerEnumType(ResearchTaskStatus, { name: 'ResearchTaskStatus' });
registerEnumType(ResearchTaskPriority, { name: 'ResearchTaskPriority' });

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

@ObjectType()
export class ResearchWorkspaceProfileObjectType {
  @Field(() => ID)
  workspaceId!: string;

  @Field()
  kind!: string;

  @Field(() => GraphQLJSON)
  settings!: Record<string, any>;

  @Field(() => GraphQLISODateTime)
  createdAt!: Date;

  @Field(() => GraphQLISODateTime)
  updatedAt!: Date;
}

@ObjectType()
export class ResearchProjectObjectType {
  @Field(() => ID)
  id!: string;

  @Field()
  workspaceId!: string;

  @Field()
  title!: string;

  @Field(() => String, { nullable: true })
  description?: string | null;

  @Field(() => GraphQLJSON)
  objectives!: string[];

  @Field(() => GraphQLJSON)
  researchQuestions!: string[];

  @Field(() => GraphQLJSON)
  timeline!: any[];

  @Field(() => ResearchProjectStatus)
  status!: ResearchProjectStatus;

  @Field(() => String, { nullable: true })
  createdBy?: string | null;

  @Field(() => GraphQLISODateTime)
  createdAt!: Date;

  @Field(() => GraphQLISODateTime)
  updatedAt!: Date;
}

@ObjectType()
export class ResearchPaperObjectType {
  @Field(() => ID)
  id!: string;

  @Field()
  workspaceId!: string;

  @Field(() => String, { nullable: true })
  projectId?: string | null;

  @Field(() => String, { nullable: true })
  collectionName?: string | null;

  @Field()
  title!: string;

  @Field(() => String, { nullable: true })
  abstract?: string | null;

  @Field(() => GraphQLJSON)
  authors!: string[];

  @Field(() => Int, { nullable: true })
  publicationYear?: number | null;

  @Field(() => String, { nullable: true })
  doi?: string | null;

  @Field(() => String, { nullable: true })
  publication?: string | null;

  @Field(() => String, { nullable: true })
  publicationUrl?: string | null;

  @Field(() => GraphQLJSON)
  keywords!: string[];

  @Field(() => GraphQLJSON)
  tags!: string[];

  @Field(() => String, { nullable: true })
  pdfBlobKey?: string | null;

  @Field(() => GraphQLJSON)
  metadata!: Record<string, any>;

  @Field(() => String, { nullable: true })
  personalNotesDocId?: string | null;

  @Field(() => ResearchReadingStatus)
  readingStatus!: ResearchReadingStatus;

  @Field()
  isFavorite!: boolean;

  @Field(() => String, { nullable: true })
  extractedText?: string | null;

  @Field(() => GraphQLJSON, { nullable: true })
  aiAnalysis?: Record<string, any> | null;

  @Field(() => GraphQLISODateTime, { nullable: true })
  lastOpenedAt?: Date | null;

  @Field(() => GraphQLISODateTime)
  createdAt!: Date;

  @Field(() => GraphQLISODateTime)
  updatedAt!: Date;
}

@ObjectType()
export class ResearchPaperAnnotationObjectType {
  @Field(() => ID)
  id!: string;

  @Field()
  paperId!: string;

  @Field()
  workspaceId!: string;

  @Field()
  userId!: string;

  @Field(() => ResearchAnnotationType)
  type!: ResearchAnnotationType;

  @Field(() => Int)
  pageNumber!: number;

  @Field(() => GraphQLJSON)
  rects!: any[];

  @Field(() => String, { nullable: true })
  selectedText?: string | null;

  @Field()
  color!: string;

  @Field(() => String, { nullable: true })
  commentText?: string | null;

  @Field(() => String, { nullable: true })
  linkedNoteDocId?: string | null;

  @Field(() => GraphQLISODateTime)
  createdAt!: Date;

  @Field(() => GraphQLISODateTime)
  updatedAt!: Date;
}

@ObjectType()
export class ResearchReferenceObjectType {
  @Field(() => ID)
  id!: string;

  @Field()
  workspaceId!: string;

  @Field(() => String, { nullable: true })
  projectId?: string | null;

  @Field(() => String, { nullable: true })
  paperId?: string | null;

  @Field()
  citeKey!: string;

  @Field()
  title!: string;

  @Field(() => GraphQLJSON)
  authors!: string[];

  @Field(() => String, { nullable: true })
  doi?: string | null;

  @Field(() => Int, { nullable: true })
  publicationYear?: number | null;

  @Field(() => String, { nullable: true })
  publication?: string | null;

  @Field(() => GraphQLJSON)
  citationMetadata!: Record<string, any>;

  @Field(() => CitationStyleType)
  citationStyle!: CitationStyleType;

  @Field(() => String, { nullable: true })
  bibtex?: string | null;

  @Field(() => GraphQLISODateTime)
  createdAt!: Date;

  @Field(() => GraphQLISODateTime)
  updatedAt!: Date;
}

@ObjectType()
export class ResearchDocumentObjectType {
  @Field(() => ID)
  id!: string;

  @Field()
  workspaceId!: string;

  @Field(() => String, { nullable: true })
  projectId?: string | null;

  @Field()
  docId!: string;

  @Field()
  title!: string;

  @Field(() => ResearchTemplateType)
  templateType!: ResearchTemplateType;

  @Field(() => CitationStyleType)
  citationStyle!: CitationStyleType;

  @Field(() => GraphQLJSON)
  structuredContent!: Record<string, any>;

  @Field(() => GraphQLISODateTime)
  createdAt!: Date;

  @Field(() => GraphQLISODateTime)
  updatedAt!: Date;
}

@ObjectType()
export class ResearchTaskObjectType {
  @Field(() => ID)
  id!: string;

  @Field()
  workspaceId!: string;

  @Field()
  projectId!: string;

  @Field()
  title!: string;

  @Field(() => String, { nullable: true })
  description?: string | null;

  @Field(() => ResearchTaskCategory)
  category!: ResearchTaskCategory;

  @Field(() => ResearchTaskStatus)
  status!: ResearchTaskStatus;

  @Field(() => ResearchTaskPriority)
  priority!: ResearchTaskPriority;

  @Field(() => String, { nullable: true })
  milestone?: string | null;

  @Field(() => GraphQLISODateTime, { nullable: true })
  dueDate?: Date | null;

  @Field()
  aiSuggested!: boolean;

  @Field(() => GraphQLISODateTime)
  createdAt!: Date;

  @Field(() => GraphQLISODateTime)
  updatedAt!: Date;
}

@ObjectType()
export class ResearchRecentNoteObjectType {
  @Field()
  docId!: string;

  @Field(() => String, { nullable: true })
  title?: string | null;

  @Field(() => String, { nullable: true })
  summary?: string | null;

  @Field(() => GraphQLISODateTime)
  updatedAt!: Date;
}

@ObjectType()
export class ResearchDashboardSummaryObjectType {
  @Field(() => ResearchWorkspaceProfileObjectType, { nullable: true })
  profile?: ResearchWorkspaceProfileObjectType | null;

  @Field(() => [ResearchProjectObjectType])
  activeProjects!: ResearchProjectObjectType[];

  @Field(() => [ResearchPaperObjectType])
  recentPapers!: ResearchPaperObjectType[];

  @Field(() => Int)
  totalPapers!: number;

  @Field(() => Int)
  completedPapers!: number;

  @Field(() => Int)
  litReviewEntriesCount!: number;

  @Field(() => [ResearchTaskObjectType])
  pendingTasks!: ResearchTaskObjectType[];

  @Field(() => Int)
  totalTasks!: number;

  @Field(() => Int)
  completedTasks!: number;

  @Field(() => [ResearchReferenceObjectType])
  recentReferences!: ResearchReferenceObjectType[];

  @Field(() => [ResearchDocumentObjectType])
  recentDocuments!: ResearchDocumentObjectType[];

  @Field(() => [ResearchRecentNoteObjectType])
  recentNotes!: ResearchRecentNoteObjectType[];
}

// ================== Inputs ==================

@InputType()
export class CreateResearchProjectInput {
  @Field()
  workspaceId!: string;

  @Field()
  title!: string;

  @Field(() => String, { nullable: true })
  description?: string;

  @Field(() => [String], { nullable: true })
  objectives?: string[];

  @Field(() => [String], { nullable: true })
  researchQuestions?: string[];

  @Field(() => GraphQLJSON, { nullable: true })
  timeline?: any[];
}

@InputType()
export class UpdateResearchProjectInput {
  @Field()
  workspaceId!: string;

  @Field()
  id!: string;

  @Field(() => String, { nullable: true })
  title?: string;

  @Field(() => String, { nullable: true })
  description?: string;

  @Field(() => [String], { nullable: true })
  objectives?: string[];

  @Field(() => [String], { nullable: true })
  researchQuestions?: string[];

  @Field(() => GraphQLJSON, { nullable: true })
  timeline?: any[];

  @Field(() => ResearchProjectStatus, { nullable: true })
  status?: ResearchProjectStatus;
}

@InputType()
export class ResearchPaperFilterInput {
  @Field(() => String, { nullable: true })
  projectId?: string;

  @Field(() => String, { nullable: true })
  query?: string;

  @Field(() => String, { nullable: true })
  author?: string;

  @Field(() => Int, { nullable: true })
  publicationYear?: number;

  @Field(() => String, { nullable: true })
  publication?: string;

  @Field(() => String, { nullable: true })
  topic?: string;

  @Field(() => String, { nullable: true })
  collectionName?: string;

  @Field(() => ResearchReadingStatus, { nullable: true })
  readingStatus?: ResearchReadingStatus;

  @Field(() => Boolean, { nullable: true })
  isFavorite?: boolean;
}

@InputType()
export class CreateResearchPaperInput {
  @Field()
  workspaceId!: string;

  @Field(() => String, { nullable: true })
  projectId?: string;

  @Field(() => String, { nullable: true })
  collectionName?: string;

  @Field()
  title!: string;

  @Field(() => String, { nullable: true })
  abstract?: string;

  @Field(() => [String], { nullable: true })
  authors?: string[];

  @Field(() => Int, { nullable: true })
  publicationYear?: number;

  @Field(() => String, { nullable: true })
  doi?: string;

  @Field(() => String, { nullable: true })
  publication?: string;

  @Field(() => String, { nullable: true })
  publicationUrl?: string;

  @Field(() => [String], { nullable: true })
  keywords?: string[];

  @Field(() => [String], { nullable: true })
  tags?: string[];

  @Field(() => ResearchReadingStatus, { nullable: true })
  readingStatus?: ResearchReadingStatus;
}

@InputType()
export class UpdateResearchPaperInput {
  @Field()
  workspaceId!: string;

  @Field()
  id!: string;

  @Field(() => String, { nullable: true })
  projectId?: string;

  @Field(() => String, { nullable: true })
  collectionName?: string;

  @Field(() => String, { nullable: true })
  title?: string;

  @Field(() => String, { nullable: true })
  abstract?: string;

  @Field(() => [String], { nullable: true })
  authors?: string[];

  @Field(() => Int, { nullable: true })
  publicationYear?: number;

  @Field(() => String, { nullable: true })
  doi?: string;

  @Field(() => String, { nullable: true })
  publication?: string;

  @Field(() => String, { nullable: true })
  publicationUrl?: string;

  @Field(() => [String], { nullable: true })
  keywords?: string[];

  @Field(() => [String], { nullable: true })
  tags?: string[];

  @Field(() => String, { nullable: true })
  personalNotesDocId?: string;

  @Field(() => ResearchReadingStatus, { nullable: true })
  readingStatus?: ResearchReadingStatus;

  @Field(() => Boolean, { nullable: true })
  isFavorite?: boolean;
}

@InputType()
export class CreateResearchPaperAnnotationInput {
  @Field()
  workspaceId!: string;

  @Field()
  paperId!: string;

  @Field(() => ResearchAnnotationType)
  type!: ResearchAnnotationType;

  @Field(() => Int)
  pageNumber!: number;

  @Field(() => GraphQLJSON, { nullable: true })
  rects?: any[];

  @Field(() => String, { nullable: true })
  selectedText?: string;

  @Field(() => String, { nullable: true })
  color?: string;

  @Field(() => String, { nullable: true })
  commentText?: string;

  @Field(() => String, { nullable: true })
  linkedNoteDocId?: string;
}

@InputType()
export class UpdateResearchPaperAnnotationInput {
  @Field()
  workspaceId!: string;

  @Field()
  id!: string;

  @Field(() => String, { nullable: true })
  color?: string;

  @Field(() => String, { nullable: true })
  commentText?: string;

  @Field(() => String, { nullable: true })
  linkedNoteDocId?: string;
}

@ObjectType()
export class FormatAsIeeePreviewObjectType {
  @Field()
  requiresConfirmation!: boolean;

  @Field(() => GraphQLJSON)
  structuredContent!: Record<string, any>;

  @Field(() => [String])
  missingSections!: string[];

  @Field(() => [String])
  missingFields!: string[];

  @Field(() => GraphQLJSON)
  ambiguousSegments!: any[];

  @Field(() => [String])
  warnings!: string[];

  @Field()
  typstSource!: string;

  @Field()
  latexPreview!: string;
}

@InputType()
export class CreateResearchDocumentInput {
  @Field()
  workspaceId!: string;

  @Field(() => String, { nullable: true })
  projectId?: string;

  @Field(() => String, { nullable: true })
  docId?: string;

  @Field(() => String, { nullable: true })
  title?: string;

  @Field(() => ResearchTemplateType, { nullable: true })
  templateType?: ResearchTemplateType;

  @Field(() => CitationStyleType, { nullable: true })
  citationStyle?: CitationStyleType;

  @Field(() => GraphQLJSON, { nullable: true })
  structuredContent?: Record<string, any>;
}

@InputType()
export class UpdateResearchDocumentInput {
  @Field()
  workspaceId!: string;

  @Field()
  id!: string;

  @Field(() => String, { nullable: true })
  projectId?: string;

  @Field(() => String, { nullable: true })
  title?: string;

  @Field(() => ResearchTemplateType, { nullable: true })
  templateType?: ResearchTemplateType;

  @Field(() => CitationStyleType, { nullable: true })
  citationStyle?: CitationStyleType;

  @Field(() => GraphQLJSON, { nullable: true })
  structuredContent?: Record<string, any>;
}

@InputType()
export class ApplyFormatAsIeeeInput {
  @Field()
  workspaceId!: string;

  @Field()
  documentId!: string;

  @Field(() => GraphQLJSON)
  structuredContent!: Record<string, any>;

  @Field(() => ResearchTemplateType, { nullable: true })
  templateType?: ResearchTemplateType;
}

@ObjectType()
export class ReferenceAuditObjectType {
  @Field(() => GraphQLJSON)
  duplicateGroups!: any[];

  @Field(() => GraphQLJSON)
  missingMetadata!: any[];

  @Field(() => Int)
  totalReferences!: number;
}

@ObjectType()
export class FormattedDocumentCitationsObjectType {
  @Field(() => CitationStyleType)
  style!: CitationStyleType;

  @Field()
  renumberedText!: string;

  @Field(() => GraphQLJSON)
  citedOrder!: any[];

  @Field(() => [String])
  formattedBibliography!: string[];

  @Field()
  bibliographyText!: string;

  @Field(() => [String])
  missingCitationKeys!: string[];

  @Field(() => GraphQLJSON)
  uncitedReferences!: any[];
}

@ObjectType()
export class LiteratureReviewEntryObjectType {
  @Field(() => ID)
  id!: string;

  @Field()
  workspaceId!: string;

  @Field()
  projectId!: string;

  @Field()
  paperId!: string;

  @Field(() => String, { nullable: true })
  objective?: string | null;

  @Field(() => String, { nullable: true })
  methodology?: string | null;

  @Field(() => String, { nullable: true })
  findings?: string | null;

  @Field(() => String, { nullable: true })
  limitations?: string | null;

  @Field(() => String, { nullable: true })
  futureScope?: string | null;

  @Field(() => String, { nullable: true })
  userNotes?: string | null;

  @Field()
  aiExtracted!: boolean;

  @Field(() => String, { nullable: true })
  paperTitle?: string | null;

  @Field(() => Int, { nullable: true })
  paperYear?: number | null;

  @Field(() => GraphQLJSON, { nullable: true })
  paperAuthors?: string[];

  @Field(() => String, { nullable: true })
  paperVenue?: string | null;

  @Field(() => String, { nullable: true })
  paperDoi?: string | null;

  @Field(() => GraphQLISODateTime)
  createdAt!: Date;

  @Field(() => GraphQLISODateTime)
  updatedAt!: Date;
}

@ObjectType()
export class LiteratureReviewSynthesisObjectType {
  @Field(() => [String])
  similarities!: string[];

  @Field(() => [String])
  differences!: string[];

  @Field(() => [String])
  researchGaps!: string[];

  @Field(() => [String])
  outline!: string[];

  @Field()
  draftMarkdown!: string;

  @Field(() => Int)
  sourceCount!: number;
}

@InputType()
export class CreateResearchReferenceInput {
  @Field()
  workspaceId!: string;

  @Field(() => String, { nullable: true })
  projectId?: string;

  @Field(() => String, { nullable: true })
  paperId?: string;

  @Field(() => String, { nullable: true })
  citeKey?: string;

  @Field()
  title!: string;

  @Field(() => [String], { nullable: true })
  authors?: string[];

  @Field(() => String, { nullable: true })
  doi?: string;

  @Field(() => Int, { nullable: true })
  publicationYear?: number;

  @Field(() => String, { nullable: true })
  publication?: string;

  @Field(() => GraphQLJSON, { nullable: true })
  citationMetadata?: Record<string, any>;

  @Field(() => CitationStyleType, { nullable: true })
  citationStyle?: CitationStyleType;

  @Field(() => String, { nullable: true })
  bibtex?: string;
}

@InputType()
export class UpdateResearchReferenceInput {
  @Field()
  workspaceId!: string;

  @Field()
  id!: string;

  @Field(() => String, { nullable: true })
  projectId?: string;

  @Field(() => String, { nullable: true })
  citeKey?: string;

  @Field(() => String, { nullable: true })
  title?: string;

  @Field(() => [String], { nullable: true })
  authors?: string[];

  @Field(() => String, { nullable: true })
  doi?: string;

  @Field(() => Int, { nullable: true })
  publicationYear?: number;

  @Field(() => String, { nullable: true })
  publication?: string;

  @Field(() => GraphQLJSON, { nullable: true })
  citationMetadata?: Record<string, any>;

  @Field(() => CitationStyleType, { nullable: true })
  citationStyle?: CitationStyleType;

  @Field(() => String, { nullable: true })
  bibtex?: string;
}

@InputType()
export class UpsertLiteratureReviewEntryInput {
  @Field()
  workspaceId!: string;

  @Field()
  projectId!: string;

  @Field()
  paperId!: string;

  @Field(() => String, { nullable: true })
  objective?: string;

  @Field(() => String, { nullable: true })
  methodology?: string;

  @Field(() => String, { nullable: true })
  findings?: string;

  @Field(() => String, { nullable: true })
  limitations?: string;

  @Field(() => String, { nullable: true })
  futureScope?: string;

  @Field(() => String, { nullable: true })
  userNotes?: string;
}

@ObjectType()
export class PaperAnalysisResultObjectType {
  @Field()
  paperId!: string;

  @Field()
  title!: string;

  @Field(() => GraphQLJSON)
  analysis!: Record<string, any>;

  @Field(() => GraphQLJSON)
  verifiedSources!: any[];

  @Field(() => [String])
  aiSuggestions!: string[];

  @Field()
  modelId!: string;
}

@ObjectType()
export class ResearchAiAssistantResponseObjectType {
  @Field()
  mode!: string;

  @Field()
  answer!: string;

  @Field(() => GraphQLJSON)
  verifiedSources!: any[];

  @Field(() => [String])
  aiSuggestions!: string[];

  @Field(() => GraphQLJSON, { nullable: true })
  paperAnalysis?: Record<string, any> | null;

  @Field(() => GraphQLJSON, { nullable: true })
  citationRecommendations?: any[] | null;

  @Field()
  modelId!: string;
}

@InputType()
export class AskResearchAiInput {
  @Field()
  workspaceId!: string;

  @Field()
  mode!: string;

  @Field()
  prompt!: string;

  @Field(() => String, { nullable: true })
  projectId?: string;

  @Field(() => String, { nullable: true })
  paperId?: string;

  @Field(() => [String], { nullable: true })
  paperIds?: string[];

  @Field(() => String, { nullable: true })
  documentId?: string;

  @Field(() => String, { nullable: true })
  selectedText?: string;
}

@ObjectType()
export class GapAnalysisRecommendationsObjectType {
  @Field(() => [String])
  gaps!: string[];

  @Field(() => [String])
  underexploredThemes!: string[];

  @Field(() => GraphQLJSON)
  recommendations!: any[];
}

@InputType()
export class CreateResearchTaskInput {
  @Field()
  workspaceId!: string;

  @Field()
  projectId!: string;

  @Field()
  title!: string;

  @Field(() => String, { nullable: true })
  description?: string;

  @Field(() => ResearchTaskCategory, { nullable: true })
  category?: ResearchTaskCategory;

  @Field(() => ResearchTaskStatus, { nullable: true })
  status?: ResearchTaskStatus;

  @Field(() => ResearchTaskPriority, { nullable: true })
  priority?: ResearchTaskPriority;

  @Field(() => String, { nullable: true })
  milestone?: string;

  @Field(() => GraphQLISODateTime, { nullable: true })
  dueDate?: Date;
}

@InputType()
export class UpdateResearchTaskInput {
  @Field()
  workspaceId!: string;

  @Field()
  id!: string;

  @Field(() => String, { nullable: true })
  title?: string;

  @Field(() => String, { nullable: true })
  description?: string;

  @Field(() => ResearchTaskCategory, { nullable: true })
  category?: ResearchTaskCategory;

  @Field(() => ResearchTaskStatus, { nullable: true })
  status?: ResearchTaskStatus;

  @Field(() => ResearchTaskPriority, { nullable: true })
  priority?: ResearchTaskPriority;

  @Field(() => String, { nullable: true })
  milestone?: string;

  @Field(() => GraphQLISODateTime, { nullable: true })
  dueDate?: Date | null;
}
