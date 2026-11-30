import { Injectable } from '@nestjs/common';
import type { ResearchProjectStatus } from '@prisma/client';
import { z } from 'zod';

import { BadRequest, NotFound } from '../../../base';
import { Models } from '../../../models';
import { PermissionAccess } from '../../../core/permission';

const CreateProjectSchema = z.object({
  workspaceId: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000).optional(),
  objectives: z.array(z.string().trim().min(1)).max(50).optional(),
  researchQuestions: z.array(z.string().trim().min(1)).max(50).optional(),
  timeline: z.array(z.any()).max(100).optional(),
});

const UpdateProjectSchema = z.object({
  workspaceId: z.string().min(1),
  id: z.string().min(1),
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(5000).optional(),
  objectives: z.array(z.string().trim().min(1)).max(50).optional(),
  researchQuestions: z.array(z.string().trim().min(1)).max(50).optional(),
  timeline: z.array(z.any()).max(100).optional(),
  status: z.enum(['active', 'archived', 'completed']).optional(),
});

@Injectable()
export class ResearchProjectService {
  constructor(
    private readonly models: Models,
    private readonly ac: PermissionAccess
  ) {}

  async getWorkspaceProfile(userId: string, workspaceId: string) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    return await this.models.research.getWorkspaceProfile(workspaceId);
  }

  async enableResearchWorkspace(
    userId: string,
    workspaceId: string,
    kind = 'research_lab',
    settings: Record<string, any> = {}
  ) {
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .assert('Workspace.Settings.Update');
    return await this.models.research.upsertWorkspaceProfile(
      workspaceId,
      kind,
      settings
    );
  }

  async getDashboardSummary(userId: string, workspaceId: string) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    const data = await this.models.research.getDashboardData(workspaceId);
    return {
      profile: data.profile,
      activeProjects: data.activeProjects,
      recentPapers: data.recentPapers,
      totalPapers: data.totalPapers,
      completedPapers: data.completedPapers,
      litReviewEntriesCount: data.litReviewEntriesCount,
      pendingTasks: data.pendingTasks,
      totalTasks: data.totalTasks,
      completedTasks: data.completedTasks,
      recentReferences: data.recentReferences,
      recentDocuments: data.recentDocuments,
      recentNotes: data.recentWorkspaceDocs,
    };
  }

  async listProjects(
    userId: string,
    workspaceId: string,
    status?: ResearchProjectStatus
  ) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    return await this.models.research.listProjects(workspaceId, status);
  }

  async getProject(userId: string, workspaceId: string, id: string) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    const project = await this.models.research.getProject(workspaceId, id);
    if (!project) {
      throw new NotFound(`Research project ${id} not found`);
    }
    return project;
  }

  async createProject(
    userId: string,
    input: z.input<typeof CreateProjectSchema>
  ) {
    const parsed = CreateProjectSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequest(parsed.error.issues.map(i => i.message).join('; '));
    }
    const { workspaceId, title, description, objectives, researchQuestions, timeline } =
      parsed.data;
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .assert('Workspace.CreateDoc');

    // Ensure workspace profile exists once a project is created
    const existingProfile =
      await this.models.research.getWorkspaceProfile(workspaceId);
    if (!existingProfile) {
      await this.models.research.upsertWorkspaceProfile(
        workspaceId,
        'research_lab',
        {}
      );
    }

    return await this.models.research.createProject({
      workspaceId,
      title,
      description: description ?? null,
      objectives: objectives ?? [],
      researchQuestions: researchQuestions ?? [],
      timeline: timeline ?? [],
      createdBy: userId,
    });
  }

  async updateProject(
    userId: string,
    input: z.input<typeof UpdateProjectSchema>
  ) {
    const parsed = UpdateProjectSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequest(parsed.error.issues.map(i => i.message).join('; '));
    }
    const { workspaceId, id, ...patch } = parsed.data;
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .assert('Workspace.CreateDoc');

    const updated = await this.models.research.updateProject(
      workspaceId,
      id,
      patch
    );
    if (!updated) {
      throw new NotFound(`Research project ${id} not found`);
    }
    return updated;
  }

  async deleteProject(userId: string, workspaceId: string, id: string) {
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .assert('Workspace.CreateDoc');
    const deleted = await this.models.research.deleteProject(workspaceId, id);
    if (!deleted) {
      throw new NotFound(`Research project ${id} not found`);
    }
    return true;
  }
}
