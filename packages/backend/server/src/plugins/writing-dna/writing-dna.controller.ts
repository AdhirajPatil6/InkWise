import {
  Body,
  Controller,
  Delete,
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
import { WritingDnaLearningService } from './services/writing-dna-learning.service';

function requireUserId(user: CurrentUser | undefined): string {
  if (!user?.id) {
    throw new UnauthorizedException('Authentication required.');
  }
  return user.id;
}

@Controller('/api/writing-dna')
export class WritingDnaController {
  constructor(
    @Inject(WritingDnaLearningService)
    private readonly learning: WritingDnaLearningService
  ) {}

  @Get('/overview')
  async getOverview(@CurrentUser() user: CurrentUser) {
    return await this.learning.getOverview(requireUserId(user));
  }

  @Put('/preferences')
  async updatePreferences(
    @CurrentUser() user: CurrentUser,
    @Body() body: unknown
  ) {
    return await this.learning.updatePreferences(requireUserId(user), body);
  }

  @Post('/profiles')
  async createProfile(@CurrentUser() user: CurrentUser, @Body() body: unknown) {
    return await this.learning.createCustomProfile(requireUserId(user), body);
  }

  @Put('/profiles/:contextKey')
  async updateProfile(
    @CurrentUser() user: CurrentUser,
    @Param('contextKey') contextKey: string,
    @Body() body: unknown
  ) {
    return await this.learning.updateProfile(
      requireUserId(user),
      contextKey,
      body
    );
  }

  @Post('/samples')
  @HttpCode(HttpStatus.OK)
  async ingestSample(@CurrentUser() user: CurrentUser, @Body() body: unknown) {
    return await this.learning.ingestExplicitSample(requireUserId(user), body);
  }

  @Delete('/samples/:sampleId')
  async deleteSample(
    @CurrentUser() user: CurrentUser,
    @Param('sampleId') sampleId: string
  ) {
    return await this.learning.deleteSample(requireUserId(user), sampleId);
  }

  @Post('/workspaces/:workspaceId/analyze')
  @HttpCode(HttpStatus.OK)
  async analyzeWorkspace(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string
  ) {
    return await this.learning.analyzeWorkspaceForUser(
      requireUserId(user),
      workspaceId
    );
  }

  @Post('/reset')
  @HttpCode(HttpStatus.OK)
  async reset(@CurrentUser() user: CurrentUser, @Body() body: unknown) {
    return await this.learning.resetProfiles(requireUserId(user), body);
  }
}
