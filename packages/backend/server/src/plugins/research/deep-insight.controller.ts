import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';

import { CurrentUser } from '../../core/auth';
import type { DeepInsightMode } from './schemas/deep-insight.schema';
import { DeepInsightEngineService } from './services/deep-insight-engine.service';
import { DeepInsightJobsService } from './services/deep-insight-jobs.service';

@Controller('/api/deep-insight')
export class DeepInsightController {
  constructor(
    @Inject(DeepInsightJobsService)
    private readonly jobsService: DeepInsightJobsService,
    @Inject(DeepInsightEngineService)
    private readonly engineService: DeepInsightEngineService
  ) {}

  @Post('/workspaces/:workspaceId/jobs')
  @HttpCode(HttpStatus.ACCEPTED)
  async startJob(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Body() body: unknown
  ) {
    return await this.jobsService.startJob(user.id, workspaceId, body);
  }

  @Get('/workspaces/:workspaceId/jobs/:jobId')
  async getJobStatus(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Param('jobId') jobId: string
  ) {
    return await this.jobsService.getJobStatus(user.id, workspaceId, jobId);
  }

  @Get('/workspaces/:workspaceId/insights')
  async listInsightsAndGraph(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Query('mode') mode?: DeepInsightMode,
    @Query('canvasId') canvasId?: string,
    @Query('includeDismissed') includeDismissed?: string
  ) {
    return await this.engineService.listInsightsAndGraph({
      userId: user.id,
      workspaceId,
      mode: mode || undefined,
      canvasId: canvasId || undefined,
      includeDismissed: includeDismissed === 'true',
    });
  }

  @Get('/workspaces/:workspaceId/insights/:insightId')
  async getInsightDetail(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Param('insightId') insightId: string
  ) {
    return await this.engineService.getInsightDetail(
      user.id,
      workspaceId,
      insightId
    );
  }

  @Post('/workspaces/:workspaceId/insights/:insightId/challenge')
  @HttpCode(HttpStatus.OK)
  async challengeInsight(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Param('insightId') insightId: string,
    @Body() body: unknown
  ) {
    return await this.engineService.challengeOrFindCounterEvidence(
      user.id,
      workspaceId,
      insightId,
      body
    );
  }

  @Post('/workspaces/:workspaceId/insights/:insightId/dismiss')
  @HttpCode(HttpStatus.OK)
  async dismissInsight(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Param('insightId') insightId: string,
    @Body() body: unknown
  ) {
    return await this.engineService.dismissInsight(
      user.id,
      workspaceId,
      insightId,
      body
    );
  }

  @Post('/workspaces/:workspaceId/insights/:insightId/save-to-canvas')
  @HttpCode(HttpStatus.OK)
  async saveToCanvas(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Param('insightId') insightId: string,
    @Body() body: unknown
  ) {
    return await this.engineService.saveInsightToCanvas(
      user.id,
      workspaceId,
      insightId,
      body
    );
  }
}
