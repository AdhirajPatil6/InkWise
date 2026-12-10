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
import { KnowledgeGapBackendService } from './services/knowledge-gap.service';

@Controller('/api/research/workspaces/:workspaceId/knowledge-gaps')
export class KnowledgeGapController {
  constructor(
    @Inject(KnowledgeGapBackendService)
    private readonly gapService: KnowledgeGapBackendService
  ) {}

  @Post('/analyze')
  @HttpCode(HttpStatus.OK)
  async analyzeGaps(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Body() body: unknown
  ) {
    return await this.gapService.analyzeGaps(user.id, workspaceId, body);
  }

  @Post('/save')
  @HttpCode(HttpStatus.OK)
  async saveRun(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Body() body: unknown
  ) {
    return await this.gapService.saveRun(user.id, workspaceId, body);
  }

  @Get('/runs')
  async listRuns(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Query('scopeKey') scopeKey = ''
  ) {
    return await this.gapService.listRuns(user.id, workspaceId, scopeKey);
  }

  @Post('/external-search')
  @HttpCode(HttpStatus.OK)
  async searchExternal(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Body() body: unknown
  ) {
    return await this.gapService.searchExternalLiterature(
      user.id,
      workspaceId,
      body
    );
  }

  @Post('/writing-coach')
  @HttpCode(HttpStatus.OK)
  async synthesizeWritingAddition(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Body() body: unknown
  ) {
    return await this.gapService.synthesizeWritingAddition(
      user.id,
      workspaceId,
      body
    );
  }
}
