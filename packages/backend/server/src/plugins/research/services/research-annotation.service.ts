import { Injectable } from '@nestjs/common';
import type { ResearchAnnotationType } from '@prisma/client';
import { z } from 'zod';

import { BadRequest, NotFound } from '../../../base';
import { PermissionAccess } from '../../../core/permission';
import { Models } from '../../../models';

const RectSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});

const CreateAnnotationSchema = z.object({
  workspaceId: z.string().min(1),
  paperId: z.string().min(1),
  type: z.enum(['highlight', 'comment', 'bookmark']),
  pageNumber: z.number().int().min(1),
  rects: z.array(RectSchema).optional(),
  selectedText: z.string().max(10000).optional(),
  color: z.string().trim().max(32).optional(),
  commentText: z.string().max(10000).optional(),
  linkedNoteDocId: z.string().optional(),
});

const UpdateAnnotationSchema = z.object({
  workspaceId: z.string().min(1),
  id: z.string().min(1),
  color: z.string().trim().max(32).optional(),
  commentText: z.string().max(10000).optional(),
  linkedNoteDocId: z.string().optional(),
});

@Injectable()
export class ResearchAnnotationService {
  constructor(
    private readonly models: Models,
    private readonly ac: PermissionAccess
  ) {}

  async listAnnotations(userId: string, workspaceId: string, paperId: string) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    return await this.models.research.listAnnotations(workspaceId, paperId);
  }

  async createAnnotation(
    userId: string,
    input: z.input<typeof CreateAnnotationSchema>
  ) {
    const parsed = CreateAnnotationSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequest(parsed.error.issues.map(i => i.message).join('; '));
    }
    const data = parsed.data;
    await this.ac
      .user(userId)
      .workspace(data.workspaceId)
      .assert('Workspace.CreateDoc');

    const paper = await this.models.research.getPaper(
      data.workspaceId,
      data.paperId
    );
    if (!paper) {
      throw new NotFound(`Research paper ${data.paperId} not found`);
    }

    return await this.models.research.createAnnotation({
      workspaceId: data.workspaceId,
      paperId: data.paperId,
      userId,
      type: data.type as ResearchAnnotationType,
      pageNumber: data.pageNumber,
      rects: data.rects ?? [],
      selectedText: data.selectedText ?? null,
      color: data.color ?? '#FDE68A',
      commentText: data.commentText ?? null,
      linkedNoteDocId: data.linkedNoteDocId ?? null,
    });
  }

  async updateAnnotation(
    userId: string,
    input: z.input<typeof UpdateAnnotationSchema>
  ) {
    const parsed = UpdateAnnotationSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequest(parsed.error.issues.map(i => i.message).join('; '));
    }
    const { workspaceId, id, ...patch } = parsed.data;
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .assert('Workspace.CreateDoc');

    const updated = await this.models.research.updateAnnotation(
      workspaceId,
      id,
      patch
    );
    if (!updated) {
      throw new NotFound(`Annotation ${id} not found`);
    }
    return updated;
  }

  async deleteAnnotation(userId: string, workspaceId: string, id: string) {
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .assert('Workspace.CreateDoc');
    const deleted = await this.models.research.deleteAnnotation(
      workspaceId,
      id,
      userId
    );
    if (!deleted) {
      throw new NotFound(`Annotation ${id} not found`);
    }
    return true;
  }
}
