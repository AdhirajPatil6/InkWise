import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Put,
  UnauthorizedException,
} from '@nestjs/common';

import { CurrentUser } from '../../core/auth';
import { IdeaGardenService } from './services/idea-garden.service';

function requireUserId(user: CurrentUser | undefined): string {
  if (!user?.id) {
    throw new UnauthorizedException('Authentication required.');
  }
  return user.id;
}

@Controller('/api/idea-garden')
export class IdeaGardenController {
  constructor(
    @Inject(IdeaGardenService)
    private readonly ideaGarden: IdeaGardenService
  ) {}

  @Get('/workspaces/:workspaceId/docs/:docId/state')
  async getState(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Param('docId') docId: string
  ) {
    return await this.ideaGarden.getCanvasState(
      requireUserId(user),
      workspaceId,
      docId
    );
  }

  @Put('/workspaces/:workspaceId/docs/:docId/state')
  async updateState(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Param('docId') docId: string,
    @Body() body: unknown
  ) {
    return await this.ideaGarden.updateCanvasState(
      requireUserId(user),
      workspaceId,
      docId,
      body
    );
  }

  @Post('/workspaces/:workspaceId/docs/:docId/analyze')
  @HttpCode(HttpStatus.OK)
  async analyze(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Param('docId') docId: string,
    @Body() body: unknown
  ) {
    return await this.ideaGarden.analyzeCanvas(
      requireUserId(user),
      workspaceId,
      docId,
      body
    );
  }

  @Post('/workspaces/:workspaceId/docs/:docId/discover')
  @HttpCode(HttpStatus.OK)
  async discover(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Param('docId') docId: string,
    @Body() body: unknown
  ) {
    return await this.ideaGarden.discoverPossibilities(
      requireUserId(user),
      workspaceId,
      docId,
      body
    );
  }

  @Post(
    '/workspaces/:workspaceId/docs/:docId/suggestions/:suggestionId/respond'
  )
  @HttpCode(HttpStatus.OK)
  async respondSuggestion(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Param('docId') docId: string,
    @Param('suggestionId') suggestionId: string,
    @Body() body: unknown
  ) {
    return await this.ideaGarden.respondToSuggestion(
      requireUserId(user),
      workspaceId,
      docId,
      suggestionId,
      body
    );
  }

  @Post('/workspaces/:workspaceId/docs/:docId/runs')
  @HttpCode(HttpStatus.CREATED)
  async saveRun(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Param('docId') docId: string,
    @Body() body: unknown
  ) {
    return await this.ideaGarden.saveOrganizationRun(
      requireUserId(user),
      workspaceId,
      docId,
      body
    );
  }

  @Post('/workspaces/:workspaceId/docs/:docId/runs/undo')
  @HttpCode(HttpStatus.OK)
  async undoRun(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Param('docId') docId: string
  ) {
    return await this.ideaGarden.undoLatestOrganizationRun(
      requireUserId(user),
      workspaceId,
      docId
    );
  }
}
