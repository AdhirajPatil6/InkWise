import { Injectable } from '@nestjs/common';
import type {
  CitationStyleType,
  LiteratureReviewEntry,
  Prisma,
  ResearchAnnotationType,
  ResearchDocument,
  ResearchPaper,
  ResearchPaperAnnotation,
  ResearchProject,
  ResearchProjectStatus,
  ResearchReadingStatus,
  ResearchReference,
  ResearchTask,
  ResearchTaskCategory,
  ResearchTaskPriority,
  ResearchTaskStatus,
  ResearchTemplateType,
  ResearchWorkspaceProfile,
} from '@prisma/client';

import { BaseModel } from './base';

export type ResearchPaperFilter = {
  projectId?: string;
  query?: string;
  author?: string;
  publicationYear?: number;
  publication?: string;
  topic?: string;
  collectionName?: string;
  readingStatus?: ResearchReadingStatus;
  isFavorite?: boolean;
};

@Injectable()
export class ResearchModel extends BaseModel {
  // #region Workspace Profile

  async getWorkspaceProfile(
    workspaceId: string
  ): Promise<ResearchWorkspaceProfile | null> {
    return await this.db.researchWorkspaceProfile.findUnique({
      where: { workspaceId },
    });
  }

  async upsertWorkspaceProfile(
    workspaceId: string,
    kind = 'research_lab',
    settings: Prisma.InputJsonValue = {}
  ): Promise<ResearchWorkspaceProfile> {
    return await this.db.researchWorkspaceProfile.upsert({
      where: { workspaceId },
      create: { workspaceId, kind, settings },
      update: { kind, settings },
    });
  }

  // #endregion

  // #region Projects

  async listProjects(
    workspaceId: string,
    status?: ResearchProjectStatus
  ): Promise<ResearchProject[]> {
    return await this.db.researchProject.findMany({
      where: {
        workspaceId,
        ...(status ? { status } : {}),
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async getProject(
    workspaceId: string,
    id: string
  ): Promise<ResearchProject | null> {
    return await this.db.researchProject.findFirst({
      where: { id, workspaceId },
    });
  }

  async createProject(data: {
    workspaceId: string;
    title: string;
    description?: string | null;
    objectives?: Prisma.InputJsonValue;
    researchQuestions?: Prisma.InputJsonValue;
    timeline?: Prisma.InputJsonValue;
    status?: ResearchProjectStatus;
    createdBy?: string | null;
  }): Promise<ResearchProject> {
    return await this.db.researchProject.create({ data });
  }

  async updateProject(
    workspaceId: string,
    id: string,
    data: Partial<{
      title: string;
      description: string | null;
      objectives: Prisma.InputJsonValue;
      researchQuestions: Prisma.InputJsonValue;
      timeline: Prisma.InputJsonValue;
      status: ResearchProjectStatus;
    }>
  ): Promise<ResearchProject | null> {
    const existing = await this.getProject(workspaceId, id);
    if (!existing) {
      return null;
    }
    return await this.db.researchProject.update({
      where: { id },
      data,
    });
  }

  async deleteProject(workspaceId: string, id: string): Promise<boolean> {
    const res = await this.db.researchProject.deleteMany({
      where: { id, workspaceId },
    });
    return res.count > 0;
  }

  // #endregion

  // #region Papers

  async listPapers(
    workspaceId: string,
    filter: ResearchPaperFilter = {}
  ): Promise<ResearchPaper[]> {
    const q = filter.query?.trim();
    const papers = await this.db.researchPaper.findMany({
      where: {
        workspaceId,
        ...(filter.projectId ? { projectId: filter.projectId } : {}),
        ...(filter.publicationYear
          ? { publicationYear: filter.publicationYear }
          : {}),
        ...(filter.readingStatus
          ? { readingStatus: filter.readingStatus }
          : {}),
        ...(filter.isFavorite !== undefined
          ? { isFavorite: filter.isFavorite }
          : {}),
        ...(filter.collectionName
          ? {
              collectionName: {
                equals: filter.collectionName,
                mode: 'insensitive',
              },
            }
          : {}),
        ...(filter.publication
          ? {
              publication: {
                contains: filter.publication,
                mode: 'insensitive',
              },
            }
          : {}),
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { abstract: { contains: q, mode: 'insensitive' } },
                { doi: { contains: q, mode: 'insensitive' } },
                { publication: { contains: q, mode: 'insensitive' } },
                { extractedText: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ updatedAt: 'desc' }],
    });

    // Apply JSON-array filters (authors, keywords, tags) safely in application code
    return papers.filter(paper => {
      if (filter.author) {
        const needle = filter.author.trim().toLowerCase();
        const authors = Array.isArray(paper.authors)
          ? (paper.authors as unknown[])
          : [];
        const matchedAuthor = authors.some(a =>
          String(a).toLowerCase().includes(needle)
        );
        if (!matchedAuthor) return false;
      }
      if (filter.topic) {
        const needle = filter.topic.trim().toLowerCase();
        const keywords = Array.isArray(paper.keywords)
          ? (paper.keywords as unknown[])
          : [];
        const tags = Array.isArray(paper.tags) ? (paper.tags as unknown[]) : [];
        const matchedTopic =
          keywords.some(k => String(k).toLowerCase().includes(needle)) ||
          tags.some(t => String(t).toLowerCase().includes(needle)) ||
          paper.title.toLowerCase().includes(needle) ||
          (paper.abstract?.toLowerCase().includes(needle) ?? false);
        if (!matchedTopic) return false;
      }
      return true;
    });
  }

  async getPaper(
    workspaceId: string,
    id: string
  ): Promise<ResearchPaper | null> {
    return await this.db.researchPaper.findFirst({
      where: { id, workspaceId },
    });
  }

  async findPaperByDoi(
    workspaceId: string,
    doi: string
  ): Promise<ResearchPaper | null> {
    return await this.db.researchPaper.findFirst({
      where: {
        workspaceId,
        doi: { equals: doi, mode: 'insensitive' },
      },
    });
  }

  async createPaper(data: {
    workspaceId: string;
    projectId?: string | null;
    collectionName?: string | null;
    title: string;
    abstract?: string | null;
    authors?: Prisma.InputJsonValue;
    publicationYear?: number | null;
    doi?: string | null;
    publication?: string | null;
    publicationUrl?: string | null;
    keywords?: Prisma.InputJsonValue;
    tags?: Prisma.InputJsonValue;
    pdfBlobKey?: string | null;
    metadata?: Prisma.InputJsonValue;
    personalNotesDocId?: string | null;
    readingStatus?: ResearchReadingStatus;
    isFavorite?: boolean;
    extractedText?: string | null;
    aiAnalysis?: Prisma.InputJsonValue;
    createdBy?: string | null;
  }): Promise<ResearchPaper> {
    return await this.db.researchPaper.create({ data });
  }

  async updatePaper(
    workspaceId: string,
    id: string,
    data: Partial<{
      projectId: string | null;
      collectionName: string | null;
      title: string;
      abstract: string | null;
      authors: Prisma.InputJsonValue;
      publicationYear: number | null;
      doi: string | null;
      publication: string | null;
      publicationUrl: string | null;
      keywords: Prisma.InputJsonValue;
      tags: Prisma.InputJsonValue;
      pdfBlobKey: string | null;
      metadata: Prisma.InputJsonValue;
      personalNotesDocId: string | null;
      readingStatus: ResearchReadingStatus;
      isFavorite: boolean;
      extractedText: string | null;
      aiAnalysis: Prisma.InputJsonValue;
      lastOpenedAt: Date | null;
    }>
  ): Promise<ResearchPaper | null> {
    const existing = await this.getPaper(workspaceId, id);
    if (!existing) {
      return null;
    }
    return await this.db.researchPaper.update({
      where: { id },
      data,
    });
  }

  async deletePaper(workspaceId: string, id: string): Promise<boolean> {
    const res = await this.db.researchPaper.deleteMany({
      where: { id, workspaceId },
    });
    return res.count > 0;
  }

  // #endregion

  // #region Annotations

  async listAnnotations(
    workspaceId: string,
    paperId: string
  ): Promise<ResearchPaperAnnotation[]> {
    return await this.db.researchPaperAnnotation.findMany({
      where: { workspaceId, paperId },
      orderBy: [{ pageNumber: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async createAnnotation(data: {
    workspaceId: string;
    paperId: string;
    userId: string;
    type: ResearchAnnotationType;
    pageNumber: number;
    rects?: Prisma.InputJsonValue;
    selectedText?: string | null;
    color?: string;
    commentText?: string | null;
    linkedNoteDocId?: string | null;
  }): Promise<ResearchPaperAnnotation> {
    return await this.db.researchPaperAnnotation.create({ data });
  }

  async updateAnnotation(
    workspaceId: string,
    id: string,
    data: Partial<{
      color: string;
      commentText: string | null;
      linkedNoteDocId: string | null;
    }>
  ): Promise<ResearchPaperAnnotation | null> {
    const existing = await this.db.researchPaperAnnotation.findFirst({
      where: { id, workspaceId },
    });
    if (!existing) return null;
    return await this.db.researchPaperAnnotation.update({
      where: { id },
      data,
    });
  }

  async deleteAnnotation(
    workspaceId: string,
    id: string,
    userId: string
  ): Promise<boolean> {
    const res = await this.db.researchPaperAnnotation.deleteMany({
      where: { id, workspaceId, userId },
    });
    return res.count > 0;
  }

  // #endregion

  // #region References

  async listReferences(
    workspaceId: string,
    projectId?: string
  ): Promise<ResearchReference[]> {
    return await this.db.researchReference.findMany({
      where: {
        workspaceId,
        ...(projectId ? { projectId } : {}),
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async getReference(
    workspaceId: string,
    id: string
  ): Promise<ResearchReference | null> {
    return await this.db.researchReference.findFirst({
      where: { id, workspaceId },
    });
  }

  async createReference(data: {
    workspaceId: string;
    projectId?: string | null;
    paperId?: string | null;
    citeKey: string;
    title: string;
    authors?: Prisma.InputJsonValue;
    doi?: string | null;
    publicationYear?: number | null;
    publication?: string | null;
    citationMetadata?: Prisma.InputJsonValue;
    citationStyle?: CitationStyleType;
    bibtex?: string | null;
  }): Promise<ResearchReference> {
    return await this.db.researchReference.create({ data });
  }

  async updateReference(
    workspaceId: string,
    id: string,
    data: Partial<{
      projectId: string | null;
      paperId: string | null;
      citeKey: string;
      title: string;
      authors: Prisma.InputJsonValue;
      doi: string | null;
      publicationYear: number | null;
      publication: string | null;
      citationMetadata: Prisma.InputJsonValue;
      citationStyle: CitationStyleType;
      bibtex: string | null;
    }>
  ): Promise<ResearchReference | null> {
    const existing = await this.getReference(workspaceId, id);
    if (!existing) return null;
    return await this.db.researchReference.update({
      where: { id },
      data,
    });
  }

  async deleteReference(workspaceId: string, id: string): Promise<boolean> {
    const res = await this.db.researchReference.deleteMany({
      where: { id, workspaceId },
    });
    return res.count > 0;
  }

  // #endregion

  // #region Literature Review

  async listLiteratureReviewEntries(
    workspaceId: string,
    projectId?: string
  ): Promise<LiteratureReviewEntry[]> {
    return await this.db.literatureReviewEntry.findMany({
      where: {
        workspaceId,
        ...(projectId ? { projectId } : {}),
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async upsertLiteratureReviewEntry(data: {
    workspaceId: string;
    projectId: string;
    paperId: string;
    objective?: string | null;
    methodology?: string | null;
    findings?: string | null;
    limitations?: string | null;
    futureScope?: string | null;
    userNotes?: string | null;
    aiExtracted?: boolean;
  }): Promise<LiteratureReviewEntry> {
    return await this.db.literatureReviewEntry.upsert({
      where: {
        projectId_paperId: {
          projectId: data.projectId,
          paperId: data.paperId,
        },
      },
      create: data,
      update: {
        objective: data.objective,
        methodology: data.methodology,
        findings: data.findings,
        limitations: data.limitations,
        futureScope: data.futureScope,
        userNotes: data.userNotes,
        aiExtracted: data.aiExtracted,
      },
    });
  }

  async deleteLiteratureReviewEntry(
    workspaceId: string,
    id: string
  ): Promise<boolean> {
    const res = await this.db.literatureReviewEntry.deleteMany({
      where: { id, workspaceId },
    });
    return res.count > 0;
  }

  // #endregion

  // #region Research Documents

  async listDocuments(
    workspaceId: string,
    projectId?: string
  ): Promise<ResearchDocument[]> {
    return await this.db.researchDocument.findMany({
      where: {
        workspaceId,
        ...(projectId ? { projectId } : {}),
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async getDocumentByDocId(
    workspaceId: string,
    docId: string
  ): Promise<ResearchDocument | null> {
    return await this.db.researchDocument.findUnique({
      where: { workspaceId_docId: { workspaceId, docId } },
    });
  }

  async getDocument(
    workspaceId: string,
    idOrDocId: string
  ): Promise<ResearchDocument | null> {
    return await this.db.researchDocument.findFirst({
      where: {
        workspaceId,
        OR: [{ id: idOrDocId }, { docId: idOrDocId }],
      },
    });
  }

  async upsertDocument(data: {
    workspaceId: string;
    projectId?: string | null;
    docId: string;
    title: string;
    templateType?: ResearchTemplateType;
    citationStyle?: CitationStyleType;
    structuredContent?: Prisma.InputJsonValue;
    createdBy?: string | null;
  }): Promise<ResearchDocument> {
    return await this.db.researchDocument.upsert({
      where: {
        workspaceId_docId: {
          workspaceId: data.workspaceId,
          docId: data.docId,
        },
      },
      create: data,
      update: {
        projectId: data.projectId,
        title: data.title,
        templateType: data.templateType,
        citationStyle: data.citationStyle,
        structuredContent: data.structuredContent,
      },
    });
  }

  async deleteDocument(workspaceId: string, id: string): Promise<boolean> {
    const res = await this.db.researchDocument.deleteMany({
      where: { id, workspaceId },
    });
    return res.count > 0;
  }

  // #endregion

  // #region Research Tasks

  async listTasks(
    workspaceId: string,
    projectId?: string,
    status?: ResearchTaskStatus
  ): Promise<ResearchTask[]> {
    return await this.db.researchTask.findMany({
      where: {
        workspaceId,
        ...(projectId ? { projectId } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: [{ dueDate: 'asc' }, { updatedAt: 'desc' }],
    });
  }

  async createTask(data: {
    workspaceId: string;
    projectId: string;
    title: string;
    description?: string | null;
    category?: ResearchTaskCategory;
    status?: ResearchTaskStatus;
    priority?: ResearchTaskPriority;
    milestone?: string | null;
    dueDate?: Date | null;
    aiSuggested?: boolean;
    createdBy?: string | null;
  }): Promise<ResearchTask> {
    return await this.db.researchTask.create({ data });
  }

  async updateTask(
    workspaceId: string,
    id: string,
    data: Partial<{
      title: string;
      description: string | null;
      category: ResearchTaskCategory;
      status: ResearchTaskStatus;
      priority: ResearchTaskPriority;
      milestone: string | null;
      dueDate: Date | null;
    }>
  ): Promise<ResearchTask | null> {
    const existing = await this.db.researchTask.findFirst({
      where: { id, workspaceId },
    });
    if (!existing) return null;
    return await this.db.researchTask.update({
      where: { id },
      data,
    });
  }

  async deleteTask(workspaceId: string, id: string): Promise<boolean> {
    const res = await this.db.researchTask.deleteMany({
      where: { id, workspaceId },
    });
    return res.count > 0;
  }

  // #endregion

  // #region Dashboard Aggregation

  async getDashboardData(workspaceId: string) {
    const [
      profile,
      activeProjects,
      recentPapers,
      totalPapers,
      completedPapers,
      litReviewEntriesCount,
      pendingTasks,
      totalTasks,
      completedTasks,
      recentReferences,
      recentDocuments,
      recentSnapshots,
    ] = await Promise.all([
      this.getWorkspaceProfile(workspaceId),
      this.db.researchProject.findMany({
        where: { workspaceId, status: 'active' },
        orderBy: { updatedAt: 'desc' },
        take: 10,
      }),
      this.db.researchPaper.findMany({
        where: { workspaceId },
        orderBy: [{ lastOpenedAt: 'desc' }, { updatedAt: 'desc' }],
        take: 8,
      }),
      this.db.researchPaper.count({ where: { workspaceId } }),
      this.db.researchPaper.count({
        where: { workspaceId, readingStatus: 'completed' },
      }),
      this.db.literatureReviewEntry.count({ where: { workspaceId } }),
      this.db.researchTask.findMany({
        where: { workspaceId, status: { not: 'done' } },
        orderBy: [{ dueDate: 'asc' }, { updatedAt: 'desc' }],
        take: 10,
      }),
      this.db.researchTask.count({ where: { workspaceId } }),
      this.db.researchTask.count({ where: { workspaceId, status: 'done' } }),
      this.db.researchReference.findMany({
        where: { workspaceId },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
      this.db.researchDocument.findMany({
        where: { workspaceId },
        orderBy: { updatedAt: 'desc' },
        take: 8,
      }),
      this.db.snapshot.findMany({
        where: { workspaceId, id: { not: workspaceId } },
        orderBy: { updatedAt: 'desc' },
        take: 8,
        select: {
          id: true,
          updatedAt: true,
        },
      }),
    ]);

    const snapshotIds = recentSnapshots.map(s => s.id);
    const docMetas = snapshotIds.length
      ? await this.db.workspaceDoc.findMany({
          where: {
            workspaceId,
            docId: { in: snapshotIds },
            blocked: false,
          },
          select: {
            docId: true,
            title: true,
            summary: true,
          },
        })
      : [];
    const docMetaMap = new Map(docMetas.map(d => [d.docId, d]));
    const recentWorkspaceDocs = recentSnapshots.map(s => {
      const meta = docMetaMap.get(s.id);
      return {
        docId: s.id,
        title: meta?.title ?? null,
        summary: meta?.summary ?? null,
        updatedAt: s.updatedAt,
      };
    });

    return {
      profile,
      activeProjects,
      recentPapers,
      totalPapers,
      completedPapers,
      litReviewEntriesCount,
      pendingTasks,
      totalTasks,
      completedTasks,
      recentReferences,
      recentDocuments,
      recentWorkspaceDocs,
    };
  }

  // #endregion

  get client() {
    return this.db;
  }
}
