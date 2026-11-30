import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { ResearchProjectStatus } from '@prisma/client';
import { GraphQLJSON } from 'graphql-scalars';

import { CurrentUser } from '../../core/auth';
import { CitationService } from './services/citation.service';
import { LiteratureReviewService } from './services/literature-review.service';
import { ResearchAiService } from './services/research-ai.service';
import { ResearchAnnotationService } from './services/research-annotation.service';
import { ResearchDocumentService } from './services/research-document.service';
import { ResearchLibraryService } from './services/research-library.service';
import { ResearchProjectService } from './services/research-project.service';
import { ResearchTaskService } from './services/research-task.service';
import {
  ApplyFormatAsIeeeInput,
  AskResearchAiInput,
  CitationStyleType,
  CreateResearchDocumentInput,
  CreateResearchPaperAnnotationInput,
  CreateResearchPaperInput,
  CreateResearchProjectInput,
  CreateResearchReferenceInput,
  CreateResearchTaskInput,
  FormatAsIeeePreviewObjectType,
  FormattedDocumentCitationsObjectType,
  GapAnalysisRecommendationsObjectType,
  LiteratureReviewEntryObjectType,
  LiteratureReviewSynthesisObjectType,
  PaperAnalysisResultObjectType,
  ReferenceAuditObjectType,
  ResearchAiAssistantResponseObjectType,
  ResearchDashboardSummaryObjectType,
  ResearchDocumentObjectType,
  ResearchPaperAnnotationObjectType,
  ResearchPaperFilterInput,
  ResearchPaperObjectType,
  ResearchProjectObjectType,
  ResearchReferenceObjectType,
  ResearchTaskObjectType,
  ResearchTaskStatus,
  ResearchTemplateType,
  ResearchWorkspaceProfileObjectType,
  UpdateResearchDocumentInput,
  UpdateResearchPaperAnnotationInput,
  UpdateResearchPaperInput,
  UpdateResearchProjectInput,
  UpdateResearchReferenceInput,
  UpdateResearchTaskInput,
  UpsertLiteratureReviewEntryInput,
} from './types';

@Resolver()
export class ResearchResolver {
  constructor(
    private readonly projectService: ResearchProjectService,
    private readonly libraryService: ResearchLibraryService,
    private readonly annotationService: ResearchAnnotationService,
    private readonly documentService: ResearchDocumentService,
    private readonly citationService: CitationService,
    private readonly literatureService: LiteratureReviewService,
    private readonly aiService: ResearchAiService,
    private readonly taskService: ResearchTaskService
  ) {}

  @Query(() => ResearchWorkspaceProfileObjectType, { nullable: true })
  async researchWorkspaceProfile(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string
  ) {
    return await this.projectService.getWorkspaceProfile(user.id, workspaceId);
  }

  @Mutation(() => ResearchWorkspaceProfileObjectType)
  async enableResearchWorkspace(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('kind', { nullable: true }) kind?: string,
    @Args('settings', { type: () => GraphQLJSON, nullable: true })
    settings?: Record<string, any>
  ) {
    return await this.projectService.enableResearchWorkspace(
      user.id,
      workspaceId,
      kind ?? 'research_lab',
      settings ?? {}
    );
  }

  @Query(() => ResearchDashboardSummaryObjectType)
  async researchDashboard(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string
  ) {
    return await this.projectService.getDashboardSummary(user.id, workspaceId);
  }

  @Query(() => [ResearchProjectObjectType])
  async researchProjects(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('status', { type: () => ResearchProjectStatus, nullable: true })
    status?: ResearchProjectStatus
  ) {
    return await this.projectService.listProjects(user.id, workspaceId, status);
  }

  @Query(() => ResearchProjectObjectType)
  async researchProject(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('id') id: string
  ) {
    return await this.projectService.getProject(user.id, workspaceId, id);
  }

  @Mutation(() => ResearchProjectObjectType)
  async createResearchProject(
    @CurrentUser() user: CurrentUser,
    @Args('input') input: CreateResearchProjectInput
  ) {
    return await this.projectService.createProject(user.id, input);
  }

  @Mutation(() => ResearchProjectObjectType)
  async updateResearchProject(
    @CurrentUser() user: CurrentUser,
    @Args('input') input: UpdateResearchProjectInput
  ) {
    return await this.projectService.updateProject(user.id, input);
  }

  @Mutation(() => Boolean)
  async deleteResearchProject(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('id') id: string
  ) {
    return await this.projectService.deleteProject(user.id, workspaceId, id);
  }

  @Query(() => [ResearchPaperObjectType])
  async researchPapers(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('filter', { nullable: true }) filter?: ResearchPaperFilterInput
  ) {
    return await this.libraryService.listPapers(
      user.id,
      workspaceId,
      filter ?? {}
    );
  }

  @Query(() => ResearchPaperObjectType)
  async researchPaper(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('id') id: string
  ) {
    return await this.libraryService.getPaper(user.id, workspaceId, id);
  }

  @Mutation(() => ResearchPaperObjectType)
  async createResearchPaper(
    @CurrentUser() user: CurrentUser,
    @Args('input') input: CreateResearchPaperInput
  ) {
    return await this.libraryService.createPaper(user.id, input);
  }

  @Mutation(() => ResearchPaperObjectType)
  async updateResearchPaper(
    @CurrentUser() user: CurrentUser,
    @Args('input') input: UpdateResearchPaperInput
  ) {
    return await this.libraryService.updatePaper(user.id, input);
  }

  @Mutation(() => ResearchPaperObjectType)
  async markResearchPaperOpened(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('id') id: string
  ) {
    return await this.libraryService.markPaperOpened(user.id, workspaceId, id);
  }

  @Mutation(() => Boolean)
  async deleteResearchPaper(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('id') id: string
  ) {
    return await this.libraryService.deletePaper(user.id, workspaceId, id);
  }

  @Mutation(() => ResearchPaperObjectType)
  async importResearchPaperByDoi(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('doi') doi: string,
    @Args('projectId', { nullable: true }) projectId?: string,
    @Args('collectionName', { nullable: true }) collectionName?: string,
    @Args('tags', { type: () => [String], nullable: true }) tags?: string[]
  ) {
    return await this.libraryService.importPaperByDoi({
      userId: user.id,
      workspaceId,
      doi,
      projectId,
      collectionName,
      tags,
    });
  }

  @Mutation(() => ResearchPaperObjectType)
  async importResearchPaperByUrl(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('url') url: string,
    @Args('projectId', { nullable: true }) projectId?: string,
    @Args('collectionName', { nullable: true }) collectionName?: string,
    @Args('tags', { type: () => [String], nullable: true }) tags?: string[]
  ) {
    return await this.libraryService.importPaperByUrl({
      userId: user.id,
      workspaceId,
      url,
      projectId,
      collectionName,
      tags,
    });
  }

  @Query(() => [ResearchPaperAnnotationObjectType])
  async researchPaperAnnotations(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('paperId') paperId: string
  ) {
    return await this.annotationService.listAnnotations(
      user.id,
      workspaceId,
      paperId
    );
  }

  @Mutation(() => ResearchPaperAnnotationObjectType)
  async createResearchPaperAnnotation(
    @CurrentUser() user: CurrentUser,
    @Args('input') input: CreateResearchPaperAnnotationInput
  ) {
    return await this.annotationService.createAnnotation(user.id, input);
  }

  @Mutation(() => ResearchPaperAnnotationObjectType)
  async updateResearchPaperAnnotation(
    @CurrentUser() user: CurrentUser,
    @Args('input') input: UpdateResearchPaperAnnotationInput
  ) {
    return await this.annotationService.updateAnnotation(user.id, input);
  }

  @Mutation(() => Boolean)
  async deleteResearchPaperAnnotation(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('id') id: string
  ) {
    return await this.annotationService.deleteAnnotation(
      user.id,
      workspaceId,
      id
    );
  }

  // ================== Academic Writing Studio & IEEE Formatting ==================

  @Query(() => [ResearchDocumentObjectType])
  async researchDocuments(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('projectId', { nullable: true }) projectId?: string
  ) {
    return await this.documentService.listDocuments(
      user.id,
      workspaceId,
      projectId
    );
  }

  @Query(() => ResearchDocumentObjectType)
  async researchDocument(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('id') id: string
  ) {
    return await this.documentService.getDocument(user.id, workspaceId, id);
  }

  @Mutation(() => ResearchDocumentObjectType)
  async createResearchDocument(
    @CurrentUser() user: CurrentUser,
    @Args('input') input: CreateResearchDocumentInput
  ) {
    return await this.documentService.createDocument(user.id, input);
  }

  @Mutation(() => ResearchDocumentObjectType)
  async updateResearchDocument(
    @CurrentUser() user: CurrentUser,
    @Args('input') input: UpdateResearchDocumentInput
  ) {
    return await this.documentService.updateDocument(user.id, input);
  }

  @Mutation(() => Boolean)
  async deleteResearchDocument(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('id') id: string
  ) {
    return await this.documentService.deleteDocument(user.id, workspaceId, id);
  }

  @Mutation(() => FormatAsIeeePreviewObjectType)
  async previewFormatAsIeee(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('rawText') rawText: string,
    @Args('templateType', {
      type: () => ResearchTemplateType,
      nullable: true,
    })
    templateType?: ResearchTemplateType
  ) {
    return await this.documentService.previewFormatAsIeee(
      user.id,
      workspaceId,
      rawText,
      templateType ?? ResearchTemplateType.ieee_conference
    );
  }

  @Mutation(() => ResearchDocumentObjectType)
  async applyFormatAsIeee(
    @CurrentUser() user: CurrentUser,
    @Args('input') input: ApplyFormatAsIeeeInput
  ) {
    return await this.documentService.applyFormatAsIeee({
      userId: user.id,
      workspaceId: input.workspaceId,
      documentId: input.documentId,
      structuredContent: input.structuredContent as any,
      templateType: input.templateType,
    });
  }

  @Mutation(() => ResearchDocumentObjectType)
  async undoResearchDocumentFormatting(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('documentId') documentId: string
  ) {
    return await this.documentService.undoFormatting(
      user.id,
      workspaceId,
      documentId
    );
  }

  // ================== Citations & Reference Manager ==================

  @Query(() => [ResearchReferenceObjectType])
  async researchReferences(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('projectId', { nullable: true }) projectId?: string,
    @Args('query', { nullable: true }) query?: string
  ) {
    return await this.citationService.listReferences(
      user.id,
      workspaceId,
      projectId,
      query
    );
  }

  @Mutation(() => ResearchReferenceObjectType)
  async createResearchReference(
    @CurrentUser() user: CurrentUser,
    @Args('input') input: CreateResearchReferenceInput
  ) {
    return await this.citationService.createReference(user.id, input);
  }

  @Mutation(() => ResearchReferenceObjectType)
  async updateResearchReference(
    @CurrentUser() user: CurrentUser,
    @Args('input') input: UpdateResearchReferenceInput
  ) {
    return await this.citationService.updateReference(user.id, input);
  }

  @Mutation(() => Boolean)
  async deleteResearchReference(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('id') id: string
  ) {
    return await this.citationService.deleteReference(user.id, workspaceId, id);
  }

  @Mutation(() => ResearchReferenceObjectType)
  async importResearchReferenceByDoi(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('doi') doi: string,
    @Args('projectId', { nullable: true }) projectId?: string,
    @Args('citationStyle', { type: () => CitationStyleType, nullable: true })
    citationStyle?: CitationStyleType
  ) {
    return await this.citationService.importReferenceByDoi({
      userId: user.id,
      workspaceId,
      doi,
      projectId,
      citationStyle,
    });
  }

  @Mutation(() => [ResearchReferenceObjectType])
  async importResearchReferencesBibtex(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('bibtex') bibtex: string,
    @Args('projectId', { nullable: true }) projectId?: string
  ) {
    return await this.citationService.importBibtex({
      userId: user.id,
      workspaceId,
      bibtex,
      projectId,
    });
  }

  @Mutation(() => [ResearchReferenceObjectType])
  async importResearchReferencesRis(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('ris') ris: string,
    @Args('projectId', { nullable: true }) projectId?: string
  ) {
    return await this.citationService.importRis({
      userId: user.id,
      workspaceId,
      ris,
      projectId,
    });
  }

  @Query(() => ReferenceAuditObjectType)
  async auditResearchReferences(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('projectId', { nullable: true }) projectId?: string
  ) {
    return await this.citationService.auditWorkspaceReferences(
      user.id,
      workspaceId,
      projectId
    );
  }

  @Mutation(() => FormattedDocumentCitationsObjectType)
  async formatDocumentCitations(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('text') text: string,
    @Args('style', { type: () => CitationStyleType, nullable: true })
    style?: CitationStyleType,
    @Args('projectId', { nullable: true }) projectId?: string
  ) {
    return await this.citationService.formatDocumentCitations({
      userId: user.id,
      workspaceId,
      text,
      style,
      projectId,
    });
  }

  // ================== Literature Review Manager ==================

  @Query(() => [LiteratureReviewEntryObjectType])
  async literatureReviewEntries(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('projectId', { nullable: true }) projectId?: string
  ) {
    return await this.literatureService.listEntries(
      user.id,
      workspaceId,
      projectId
    );
  }

  @Mutation(() => LiteratureReviewEntryObjectType)
  async upsertLiteratureReviewEntry(
    @CurrentUser() user: CurrentUser,
    @Args('input') input: UpsertLiteratureReviewEntryInput
  ) {
    return await this.literatureService.upsertEntry(user.id, input);
  }

  @Mutation(() => Boolean)
  async deleteLiteratureReviewEntry(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('id') id: string
  ) {
    return await this.literatureService.deleteEntry(user.id, workspaceId, id);
  }

  @Mutation(() => LiteratureReviewEntryObjectType)
  async extractPaperToLiteratureReview(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('projectId') projectId: string,
    @Args('paperId') paperId: string
  ) {
    return await this.literatureService.extractPaperToEntry({
      userId: user.id,
      workspaceId,
      projectId,
      paperId,
    });
  }

  @Mutation(() => LiteratureReviewSynthesisObjectType)
  async synthesizeLiteratureReview(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('projectId') projectId: string,
    @Args('entryIds', { type: () => [String], nullable: true })
    entryIds?: string[],
    @Args('topic', { nullable: true }) topic?: string
  ) {
    return await this.literatureService.synthesizeLiteratureReview({
      userId: user.id,
      workspaceId,
      projectId,
      entryIds,
      topic,
    });
  }

  // ================== 5-Mode Grounded AI Research Assistant ==================

  @Mutation(() => PaperAnalysisResultObjectType)
  async analyzeResearchPaper(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('paperId') paperId: string
  ) {
    return await this.aiService.analyzePaper({
      userId: user.id,
      workspaceId,
      paperId,
    });
  }

  @Mutation(() => ResearchAiAssistantResponseObjectType)
  async askResearchAi(
    @CurrentUser() user: CurrentUser,
    @Args('input') input: AskResearchAiInput
  ) {
    return await this.aiService.askResearchAssistant({
      userId: user.id,
      workspaceId: input.workspaceId,
      mode: input.mode,
      prompt: input.prompt,
      projectId: input.projectId,
      paperId: input.paperId,
      paperIds: input.paperIds,
      documentId: input.documentId,
      selectedText: input.selectedText,
    });
  }

  // ================== Research Task Manager, Gap Analysis & Recommendations ==================

  @Query(() => [ResearchTaskObjectType])
  async researchTasks(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('projectId', { nullable: true }) projectId?: string,
    @Args('status', { type: () => ResearchTaskStatus, nullable: true })
    status?: ResearchTaskStatus
  ) {
    return await this.taskService.listTasks(
      user.id,
      workspaceId,
      projectId,
      status
    );
  }

  @Mutation(() => ResearchTaskObjectType)
  async createResearchTask(
    @CurrentUser() user: CurrentUser,
    @Args('input') input: CreateResearchTaskInput
  ) {
    return await this.taskService.createTask(user.id, {
      ...input,
      dueDate: input.dueDate ? input.dueDate.toISOString() : undefined,
    });
  }

  @Mutation(() => ResearchTaskObjectType)
  async updateResearchTask(
    @CurrentUser() user: CurrentUser,
    @Args('input') input: UpdateResearchTaskInput
  ) {
    return await this.taskService.updateTask(user.id, {
      ...input,
      dueDate:
        input.dueDate === undefined
          ? undefined
          : input.dueDate
            ? input.dueDate.toISOString()
            : null,
    });
  }

  @Mutation(() => Boolean)
  async deleteResearchTask(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('id') id: string
  ) {
    return await this.taskService.deleteTask(user.id, workspaceId, id);
  }

  @Mutation(() => [ResearchTaskObjectType])
  async suggestResearchTasks(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('projectId') projectId: string
  ) {
    return await this.taskService.suggestTasksForProject(
      user.id,
      workspaceId,
      projectId
    );
  }

  @Query(() => GapAnalysisRecommendationsObjectType)
  async researchGapAnalysisAndRecommendations(
    @CurrentUser() user: CurrentUser,
    @Args('workspaceId') workspaceId: string,
    @Args('projectId', { nullable: true }) projectId?: string,
    @Args('topicQuery', { nullable: true }) topicQuery?: string
  ) {
    return await this.taskService.getGapAnalysisAndRecommendations({
      userId: user.id,
      workspaceId,
      projectId,
      topicQuery,
    });
  }
}
