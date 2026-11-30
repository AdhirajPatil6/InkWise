import { Injectable } from '@nestjs/common';
import type { CitationStyleType, ResearchTemplateType } from '@prisma/client';
import { nanoid } from 'nanoid';
import { z } from 'zod';

import { BadRequest, NotFound } from '../../../base';
import { PermissionAccess } from '../../../core/permission';
import { Models } from '../../../models';
import {
  type AcademicDocumentContent,
  computeAcademicWordCount,
  IeeeFormattingService,
} from './ieee-formatting.service';

const CreateDocumentSchema = z.object({
  workspaceId: z.string().min(1),
  projectId: z.string().optional(),
  docId: z.string().optional(),
  title: z.string().trim().min(1).max(400).optional(),
  templateType: z
    .enum([
      'ieee_conference',
      'ieee_journal',
      'generic_academic',
      'literature_review',
      'research_proposal',
      'thesis_chapter',
    ])
    .optional(),
  citationStyle: z.enum(['ieee', 'apa', 'mla', 'chicago']).optional(),
  structuredContent: z.any().optional(),
});

const UpdateDocumentSchema = z.object({
  workspaceId: z.string().min(1),
  id: z.string().min(1),
  projectId: z.string().nullable().optional(),
  title: z.string().trim().min(1).max(400).optional(),
  templateType: z
    .enum([
      'ieee_conference',
      'ieee_journal',
      'generic_academic',
      'literature_review',
      'research_proposal',
      'thesis_chapter',
    ])
    .optional(),
  citationStyle: z.enum(['ieee', 'apa', 'mla', 'chicago']).optional(),
  structuredContent: z.any().optional(),
});

@Injectable()
export class ResearchDocumentService {
  constructor(
    private readonly models: Models,
    private readonly ac: PermissionAccess,
    private readonly ieee: IeeeFormattingService
  ) {}

  async listDocuments(
    userId: string,
    workspaceId: string,
    projectId?: string
  ) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    return await this.models.research.listDocuments(workspaceId, projectId);
  }

  async getDocument(userId: string, workspaceId: string, idOrDocId: string) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    const doc = await this.models.research.getDocument(workspaceId, idOrDocId);
    if (!doc) {
      throw new NotFound(`Research document ${idOrDocId} not found`);
    }
    return doc;
  }

  async createDocument(
    userId: string,
    input: z.input<typeof CreateDocumentSchema>
  ) {
    const parsed = CreateDocumentSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequest(parsed.error.message);
    }
    const data = parsed.data;
    await this.ac
      .user(userId)
      .workspace(data.workspaceId)
      .assert('Workspace.CreateDoc');

    const templateType = (data.templateType ??
      'ieee_conference') as ResearchTemplateType;
    const defaultContent = this.ieee.getTemplateDefinition(
      templateType,
      data.title
    );
    const structuredContent: AcademicDocumentContent = data.structuredContent
      ? {
          ...defaultContent,
          ...data.structuredContent,
          wordCount: computeAcademicWordCount({
            ...defaultContent,
            ...data.structuredContent,
          }),
        }
      : defaultContent;

    const docId = data.docId?.trim() || `research-doc-${nanoid(12)}`;

    return await this.models.research.upsertDocument({
      workspaceId: data.workspaceId,
      projectId: data.projectId ?? null,
      docId,
      title: structuredContent.title,
      templateType,
      citationStyle: (data.citationStyle ?? 'ieee') as CitationStyleType,
      structuredContent: structuredContent as any,
      createdBy: userId,
    });
  }

  async updateDocument(
    userId: string,
    input: z.input<typeof UpdateDocumentSchema>
  ) {
    const parsed = UpdateDocumentSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequest(parsed.error.message);
    }
    const data = parsed.data;
    await this.ac
      .user(userId)
      .workspace(data.workspaceId)
      .assert('Workspace.CreateDoc');

    const existing = await this.models.research.getDocument(
      data.workspaceId,
      data.id
    );
    if (!existing) {
      throw new NotFound(`Research document ${data.id} not found`);
    }

    const nextStructured: AcademicDocumentContent = data.structuredContent
      ? {
          ...(existing.structuredContent as Record<string, any>),
          ...data.structuredContent,
        }
      : ({
          ...(existing.structuredContent as Record<string, any>),
          ...(data.title ? { title: data.title } : {}),
        } as AcademicDocumentContent);
    nextStructured.wordCount = computeAcademicWordCount(nextStructured);

    return await this.models.research.upsertDocument({
      workspaceId: data.workspaceId,
      projectId:
        data.projectId === undefined ? existing.projectId : data.projectId,
      docId: existing.docId,
      title: data.title ?? nextStructured.title ?? existing.title,
      templateType: (data.templateType ??
        existing.templateType) as ResearchTemplateType,
      citationStyle: (data.citationStyle ??
        existing.citationStyle) as CitationStyleType,
      structuredContent: nextStructured as any,
      createdBy: existing.createdBy,
    });
  }

  async deleteDocument(userId: string, workspaceId: string, id: string) {
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .assert('Workspace.Delete');
    return await this.models.research.deleteDocument(workspaceId, id);
  }

  async previewFormatAsIeee(
    userId: string,
    workspaceId: string,
    rawText: string,
    templateType: ResearchTemplateType = 'ieee_conference'
  ) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    return this.ieee.formatAsIeee(rawText, templateType);
  }

  async applyFormatAsIeee(params: {
    userId: string;
    workspaceId: string;
    documentId: string;
    structuredContent: AcademicDocumentContent;
    templateType?: ResearchTemplateType;
  }) {
    await this.ac
      .user(params.userId)
      .workspace(params.workspaceId)
      .assert('Workspace.CreateDoc');

    const existing = await this.models.research.getDocument(
      params.workspaceId,
      params.documentId
    );
    if (!existing) {
      throw new NotFound(`Research document ${params.documentId} not found`);
    }

    const prevContent = (existing.structuredContent ??
      {}) as unknown as AcademicDocumentContent;
    const { undoHistory: prevUndo, ...snapshotContent } = prevContent;
    const nextHistory = [
      ...(Array.isArray(prevUndo) ? prevUndo.slice(-9) : []),
      {
        savedAt: new Date().toISOString(),
        title: existing.title,
        templateType: existing.templateType,
        structuredContent: snapshotContent,
      },
    ];

    const updatedContent: AcademicDocumentContent = {
      ...params.structuredContent,
      wordCount: computeAcademicWordCount(params.structuredContent),
      undoHistory: nextHistory,
    };

    const nextTemplate = params.templateType ?? existing.templateType;
    return await this.models.research.upsertDocument({
      workspaceId: params.workspaceId,
      projectId: existing.projectId,
      docId: existing.docId,
      title: updatedContent.title || existing.title,
      templateType: nextTemplate,
      citationStyle: existing.citationStyle,
      structuredContent: updatedContent as any,
      createdBy: existing.createdBy,
    });
  }

  async undoFormatting(
    userId: string,
    workspaceId: string,
    documentId: string
  ) {
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .assert('Workspace.CreateDoc');

    const existing = await this.models.research.getDocument(
      workspaceId,
      documentId
    );
    if (!existing) {
      throw new NotFound(`Research document ${documentId} not found`);
    }

    const current = (existing.structuredContent ??
      {}) as unknown as AcademicDocumentContent;
    const history = Array.isArray(current.undoHistory) ? current.undoHistory : [];
    if (history.length === 0) {
      throw new BadRequest('No previous formatting snapshot available to undo.');
    }

    const lastSnapshot = history[history.length - 1];
    const remainingHistory = history.slice(0, -1);
    const restored: AcademicDocumentContent = {
      ...lastSnapshot.structuredContent,
      wordCount: computeAcademicWordCount(lastSnapshot.structuredContent),
      undoHistory: remainingHistory,
    };

    return await this.models.research.upsertDocument({
      workspaceId,
      projectId: existing.projectId,
      docId: existing.docId,
      title: lastSnapshot.title,
      templateType: lastSnapshot.templateType,
      citationStyle: existing.citationStyle,
      structuredContent: restored as any,
      createdBy: existing.createdBy,
    });
  }

  generateTypst(content: AcademicDocumentContent, templateType: ResearchTemplateType) {
    return this.ieee.generateTypstSource(content, templateType);
  }
}
