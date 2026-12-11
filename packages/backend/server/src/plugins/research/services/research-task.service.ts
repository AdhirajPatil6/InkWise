import { Injectable, Logger, Optional } from '@nestjs/common';
import type {
  ResearchTaskCategory,
  ResearchTaskPriority,
  ResearchTaskStatus,
} from '@prisma/client';
import { z } from 'zod';

import { BadRequest, NotFound, safeFetch } from '../../../base';
import { PermissionAccess } from '../../../core/permission';
import { Models } from '../../../models';
import { CapabilityRuntime } from '../../copilot/runtime/capability-runtime';
import { WritingDnaMiddlewareService } from '../../writing-dna';

const CreateTaskSchema = z.object({
  workspaceId: z.string().min(1),
  projectId: z.string().min(1),
  title: z.string().trim().min(1).max(300),
  description: z.string().max(4000).optional(),
  category: z
    .enum([
      'literature_review',
      'reading',
      'experimentation',
      'data_collection',
      'writing',
      'editing',
      'submission',
    ])
    .optional(),
  status: z.enum(['todo', 'in_progress', 'review', 'done']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  milestone: z.string().max(200).optional(),
  dueDate: z.string().datetime().optional().nullable(),
  aiSuggested: z.boolean().optional(),
});

const UpdateTaskSchema = CreateTaskSchema.partial().extend({
  workspaceId: z.string().min(1),
  id: z.string().min(1),
});

export interface PaperRecommendationItem {
  title: string;
  authors: string[];
  publicationYear: number | null;
  publication: string | null;
  doi: string | null;
  url: string | null;
  citedByCount: number;
  source: 'openalex';
}

@Injectable()
export class ResearchTaskService {
  private readonly logger = new Logger(ResearchTaskService.name);

  constructor(
    private readonly models: Models,
    private readonly ac: PermissionAccess,
    @Optional() private readonly runtime?: CapabilityRuntime,
    @Optional() private readonly writingDna?: WritingDnaMiddlewareService
  ) {}

  async listTasks(
    userId: string,
    workspaceId: string,
    projectId?: string,
    status?: ResearchTaskStatus
  ) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    return await this.models.research.listTasks(workspaceId, projectId, status);
  }

  async createTask(userId: string, input: z.input<typeof CreateTaskSchema>) {
    const parsed = CreateTaskSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequest(parsed.error.message);
    }
    const data = parsed.data;
    await this.ac
      .user(userId)
      .workspace(data.workspaceId)
      .assert('Workspace.CreateDoc');

    const project = await this.models.research.getProject(
      data.workspaceId,
      data.projectId
    );
    if (!project) {
      throw new NotFound(`Research project ${data.projectId} not found`);
    }

    return await this.models.research.createTask({
      workspaceId: data.workspaceId,
      projectId: data.projectId,
      title: data.title,
      description: data.description ?? null,
      category: (data.category ?? 'reading') as ResearchTaskCategory,
      status: (data.status ?? 'todo') as ResearchTaskStatus,
      priority: (data.priority ?? 'medium') as ResearchTaskPriority,
      milestone: data.milestone ?? null,
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      aiSuggested: data.aiSuggested ?? false,
      createdBy: userId,
    });
  }

  async updateTask(userId: string, input: z.input<typeof UpdateTaskSchema>) {
    const parsed = UpdateTaskSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequest(parsed.error.message);
    }
    const data = parsed.data;
    await this.ac
      .user(userId)
      .workspace(data.workspaceId)
      .assert('Workspace.CreateDoc');

    const updated = await this.models.research.updateTask(
      data.workspaceId,
      data.id,
      {
        title: data.title,
        description: data.description,
        category: data.category as ResearchTaskCategory | undefined,
        status: data.status as ResearchTaskStatus | undefined,
        priority: data.priority as ResearchTaskPriority | undefined,
        milestone: data.milestone,
        dueDate:
          data.dueDate === undefined
            ? undefined
            : data.dueDate
              ? new Date(data.dueDate)
              : null,
      }
    );
    if (!updated) {
      throw new NotFound(`Research task ${data.id} not found`);
    }
    return updated;
  }

  async deleteTask(userId: string, workspaceId: string, id: string) {
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .assert('Workspace.Delete');
    return await this.models.research.deleteTask(workspaceId, id);
  }

  /**
   * Generates AI-assisted research task suggestions scoped to the project's objectives and library gaps.
   */
  async suggestTasksForProject(
    userId: string,
    workspaceId: string,
    projectId: string
  ) {
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .assert('Workspace.CreateDoc');

    const project = await this.models.research.getProject(
      workspaceId,
      projectId
    );
    if (!project) {
      throw new NotFound(`Research project ${projectId} not found`);
    }

    const [papers, existingTasks, litEntries, docs] = await Promise.all([
      this.models.research.listPapers(workspaceId, { projectId }),
      this.models.research.listTasks(workspaceId, projectId),
      this.models.research.listLiteratureReviewEntries(workspaceId, projectId),
      this.models.research.listDocuments(workspaceId, projectId),
    ]);

    let suggestedSpecs: Array<{
      title: string;
      description: string;
      category: ResearchTaskCategory;
      priority: ResearchTaskPriority;
      milestone: string;
    }> = [];

    if (this.runtime) {
      try {
        const baseSystemPrompt =
          'Propose 3 concrete, actionable next research tasks for the researcher based strictly on the project state. Valid categories: literature_review, reading, experimentation, data_collection, writing, editing, submission. Valid priorities: low, medium, high, urgent. Return strict JSON array of objects with keys: title, description, category, priority, milestone.';
        const personalized = this.writingDna
          ? await this.writingDna.personalizeSystemPrompt(baseSystemPrompt, {
              userId,
              workspaceId,
              taskType: 'explain',
              featureKey: 'explanation',
              contextHint: 'academic_writing',
            })
          : { systemPrompt: baseSystemPrompt };
        const raw = await this.runtime.text(
          {},
          [
            {
              role: 'system',
              content: personalized.systemPrompt,
            },
            {
              role: 'user',
              content: JSON.stringify({
                projectTitle: project.title,
                objectives: project.objectives,
                researchQuestions: project.researchQuestions,
                paperCount: papers.length,
                unreadPapers: papers.filter(p => p.readingStatus === 'unread')
                  .length,
                literatureReviewCount: litEntries.length,
                documentCount: docs.length,
                existingTaskTitles: existingTasks.map(t => t.title),
              }),
            },
          ],
          {
            temperature: 0.25,
            user: userId,
            workspace: workspaceId,
            featureKind: 'action',
            quotaBackedRoutesAllowed: true,
          }
        );
        const cleaned = (raw ?? '')
          .trim()
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/```\s*$/, '')
          .trim();
        const arr = JSON.parse(cleaned);
        if (Array.isArray(arr)) {
          suggestedSpecs = arr.slice(0, 4).map((item: any) => ({
            title: String(item.title || 'Follow-up research task').slice(
              0,
              280
            ),
            description: String(item.description || ''),
            category: ([
              'literature_review',
              'reading',
              'experimentation',
              'data_collection',
              'writing',
              'editing',
              'submission',
            ].includes(item.category)
              ? item.category
              : 'writing') as ResearchTaskCategory,
            priority: (['low', 'medium', 'high', 'urgent'].includes(
              item.priority
            )
              ? item.priority
              : 'medium') as ResearchTaskPriority,
            milestone: String(item.milestone || 'Phase Milestone'),
          }));
        }
      } catch (err) {
        this.logger.warn(
          `Using deterministic task suggestions fallback: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    }

    if (suggestedSpecs.length === 0) {
      const existingLower = new Set(
        existingTasks.map(t => t.title.toLowerCase())
      );
      const candidates: typeof suggestedSpecs = [
        {
          title: `Complete reading & annotations for unread papers (${papers.filter(p => p.readingStatus === 'unread').length})`,
          description:
            'Review unread papers and save key methodological passages to research notes.',
          category: 'reading',
          priority: 'high',
          milestone: 'Literature Foundation',
        },
        {
          title: `Expand Literature Review comparison table (${litEntries.length} entries)`,
          description:
            'Extract objectives, methodology, findings, and limitations to synthesize research gaps.',
          category: 'literature_review',
          priority: 'high',
          milestone: 'Gap Synthesis',
        },
        {
          title: 'Run IEEE citation audit & export conference manuscript draft',
          description:
            'Cross-check all in-text [@citeKey] markers against references and validate 2-column IEEE export.',
          category: 'submission',
          priority: 'medium',
          milestone: 'Manuscript Submission',
        },
      ];
      suggestedSpecs = candidates.filter(
        c => !existingLower.has(c.title.toLowerCase())
      );
    }

    const created = [];
    for (const spec of suggestedSpecs) {
      created.push(
        await this.models.research.createTask({
          workspaceId,
          projectId,
          title: spec.title,
          description: spec.description,
          category: spec.category,
          priority: spec.priority,
          milestone: spec.milestone,
          status: 'todo',
          aiSuggested: true,
          createdBy: userId,
        })
      );
    }
    return created;
  }

  /**
   * Analyzes project gaps across papers/literature review entries and fetches real OpenAlex recommendations.
   */
  async getGapAnalysisAndRecommendations(params: {
    userId: string;
    workspaceId: string;
    projectId?: string;
    topicQuery?: string;
  }): Promise<{
    gaps: string[];
    underexploredThemes: string[];
    recommendations: PaperRecommendationItem[];
  }> {
    await this.ac
      .user(params.userId)
      .workspace(params.workspaceId)
      .assert('Workspace.Read');

    const [project, papers, entries] = await Promise.all([
      params.projectId
        ? this.models.research.getProject(params.workspaceId, params.projectId)
        : Promise.resolve(null),
      this.models.research.listPapers(
        params.workspaceId,
        params.projectId ? { projectId: params.projectId } : {}
      ),
      this.models.research.listLiteratureReviewEntries(
        params.workspaceId,
        params.projectId
      ),
    ]);

    const gaps: string[] = [];
    for (const entry of entries) {
      if (entry.limitations?.trim()) {
        const paper = papers.find(p => p.id === entry.paperId);
        gaps.push(
          `${paper?.title ?? entry.paperId}: Reported limitation — ${entry.limitations.trim()}`
        );
      }
    }
    for (const paper of papers) {
      const analysis = paper.aiAnalysis as Record<string, any> | null;
      if (
        analysis?.limitations &&
        typeof analysis.limitations === 'string' &&
        !gaps.some(g => g.includes(paper.title))
      ) {
        gaps.push(`${paper.title}: ${analysis.limitations}`);
      }
    }
    if (gaps.length === 0) {
      gaps.push(
        'No extracted paper limitations yet — run Paper Analysis or Literature Review extraction to identify methodological gaps.'
      );
    }

    const keywordCounts = new Map<string, number>();
    for (const p of papers) {
      const kws = [
        ...(Array.isArray(p.keywords) ? p.keywords : []),
        ...(Array.isArray(p.tags) ? p.tags : []),
      ];
      for (const kw of kws) {
        const clean = String(kw).trim();
        if (clean)
          keywordCounts.set(clean, (keywordCounts.get(clean) ?? 0) + 1);
      }
    }
    const underexploredThemes = Array.from(keywordCounts.entries())
      .filter(([, count]) => count <= 1)
      .map(([kw]) => kw)
      .slice(0, 8);

    const searchQuery =
      params.topicQuery?.trim() ||
      project?.title ||
      papers[0]?.title ||
      Array.from(keywordCounts.keys()).slice(0, 3).join(' ');

    const recommendations: PaperRecommendationItem[] = [];
    if (searchQuery) {
      try {
        const url = `https://api.openalex.org/works?search=${encodeURIComponent(
          searchQuery
        )}&per-page=6&sort=cited_by_count:desc`;
        const res = await safeFetch(
          url,
          {
            method: 'GET',
            headers: {
              'User-Agent': 'InkWise-Research/1.0',
              Accept: 'application/json',
            },
          },
          { timeoutMs: 10_000, maxRedirects: 2, maxBytes: 2 * 1024 * 1024 }
        );
        if (res.ok) {
          const json = (await res.json()) as any;
          const existingDois = new Set(
            papers.map(p => p.doi?.toLowerCase()).filter(Boolean)
          );
          for (const work of json?.results ?? []) {
            const rawDoi = work.doi
              ? String(work.doi).replace(/^https?:\/\/doi\.org\//i, '')
              : null;
            if (rawDoi && existingDois.has(rawDoi.toLowerCase())) continue;
            const authors = Array.isArray(work.authorships)
              ? work.authorships
                  .map((a: any) => a.author?.display_name)
                  .filter(Boolean)
              : [];
            recommendations.push({
              title: work.display_name || work.title || 'Untitled Paper',
              authors,
              publicationYear: work.publication_year ?? null,
              publication: work.primary_location?.source?.display_name ?? null,
              doi: rawDoi,
              url: work.doi || work.id || null,
              citedByCount: Number(work.cited_by_count ?? 0),
              source: 'openalex',
            });
          }
        }
      } catch (err) {
        this.logger.warn(
          `OpenAlex recommendation lookup skipped: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    }

    return {
      gaps,
      underexploredThemes,
      recommendations,
    };
  }
}
