import { Injectable, Logger, NotFoundException } from '@nestjs/common';

import { BadRequest, JobQueue, OnJob } from '../../../base';
import { PermissionAccess } from '../../../core/permission';
import { Models } from '../../../models';
import {
  type DeepInsightMode,
  StartDeepInsightJobSchema,
} from '../schemas/deep-insight.schema';
import { DeepInsightEngineService } from './deep-insight-engine.service';

declare global {
  interface Jobs {
    'research.deepInsight.run': {
      jobId: string;
      userId: string;
      workspaceId: string;
      mode: DeepInsightMode;
      canvasId?: string;
      forceReindex?: boolean;
    };
  }
}

@Injectable()
export class DeepInsightJobsService {
  private readonly logger = new Logger(DeepInsightJobsService.name);

  constructor(
    private readonly models: Models,
    private readonly ac: PermissionAccess,
    private readonly queue: JobQueue,
    private readonly engine: DeepInsightEngineService
  ) {}

  private get prisma() {
    return this.models.research.client;
  }

  async startJob(userId: string, workspaceId: string, rawBody: unknown) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');

    const parsed = StartDeepInsightJobSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid job input.'
      );
    }

    const { mode, canvasId, forceReindex } = parsed.data;
    if (canvasId) {
      await this.ac
        .user(userId)
        .workspace(workspaceId)
        .doc(canvasId)
        .assert('Doc.Read');
    }

    // Deduplicate concurrent active runs for the same user/workspace/mode/canvas
    const active = await this.prisma.deepInsightJob.findFirst({
      where: {
        workspaceId,
        userId,
        mode,
        canvasId: canvasId ?? null,
        status: {
          in: [
            'queued',
            'extracting',
            'building_graph',
            'discovering',
            'verifying',
          ],
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (active) {
      return active;
    }

    const job = await this.prisma.deepInsightJob.create({
      data: {
        workspaceId,
        userId,
        canvasId: canvasId ?? null,
        mode,
        status: 'queued',
        progressPct: 5,
        stageMessage: 'Queued for Deep Insight extraction and reasoning...',
      },
    });

    await this.queue.add(
      'research.deepInsight.run',
      {
        jobId: job.id,
        userId,
        workspaceId,
        mode,
        canvasId,
        forceReindex,
      },
      {
        jobId: `deep-insight-${job.id}`,
        attempts: 1,
      }
    );

    return job;
  }

  async getJobStatus(userId: string, workspaceId: string, jobId: string) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    const job = await this.prisma.deepInsightJob.findFirst({
      where: { id: jobId, workspaceId, userId },
    });
    if (!job) {
      throw new NotFoundException(`Deep Insight job ${jobId} not found.`);
    }
    return job;
  }

  @OnJob('research.deepInsight.run')
  async handleDeepInsightJob(payload: Jobs['research.deepInsight.run']) {
    this.logger.log(
      `Running Deep Insight job=${payload.jobId} workspace=${payload.workspaceId} mode=${payload.mode}`
    );
    await this.engine.executePipelineJob({
      jobId: payload.jobId,
      userId: payload.userId,
      workspaceId: payload.workspaceId,
      mode: payload.mode,
      canvasId: payload.canvasId,
      forceReindex: payload.forceReindex,
    });
  }
}
