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
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
// @ts-expect-error multer has no @types/multer installed in workspace
// eslint-disable-next-line import-x/no-extraneous-dependencies
import multer from 'multer';

import { BadRequest } from '../../base';
import { CurrentUser } from '../../core/auth';
import { JournalService } from './services/journal.service';
import { MemorySearchService } from './services/memory-search.service';

interface UploadedFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

const multiUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 30 * 1024 * 1024,
    files: 20,
  },
}).array('files', 20);

function runMultiMulter(req: Request, res: Response): Promise<UploadedFile[]> {
  return new Promise((resolve, reject) => {
    multiUploadMiddleware(req as any, res as any, (err: unknown) => {
      if (err) {
        reject(
          new BadRequest(err instanceof Error ? err.message : 'Upload failed')
        );
        return;
      }
      resolve(
        ((req as Request & { files?: UploadedFile[] }).files ??
          []) as UploadedFile[]
      );
    });
  });
}

function requireUserId(user: CurrentUser | undefined): string {
  if (!user?.id) {
    throw new UnauthorizedException('Authentication required.');
  }
  return user.id;
}

@Controller('/api')
export class LifePagesController {
  constructor(
    @Inject(JournalService)
    private readonly journalService: JournalService,
    @Inject(MemorySearchService)
    private readonly memorySearch: MemorySearchService
  ) {}

  @Post('/journals/create')
  async createDraft(@CurrentUser() user: CurrentUser, @Body() body: unknown) {
    return await this.journalService.createDraft(requireUserId(user), body);
  }

  @Post('/journals/:journalId/upload')
  async uploadFiles(
    @CurrentUser() user: CurrentUser,
    @Param('journalId') journalId: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    const uid = requireUserId(user);
    const files = await runMultiMulter(req, res);
    const clientTimestamp =
      typeof req.body?.clientTimestamp === 'string'
        ? req.body.clientTimestamp
        : undefined;
    return await this.journalService.uploadMedia(
      uid,
      journalId,
      files,
      clientTimestamp
    );
  }

  @Post('/journals/:journalId/companion')
  @HttpCode(HttpStatus.OK)
  async getCompanionPrompts(
    @CurrentUser() user: CurrentUser,
    @Param('journalId') journalId: string,
    @Body() body: unknown
  ) {
    return await this.journalService.generateCompanionQuestions(
      requireUserId(user),
      journalId,
      body
    );
  }

  @Post('/journals/:journalId/generate')
  @HttpCode(HttpStatus.OK)
  async generateJournal(
    @CurrentUser() user: CurrentUser,
    @Param('journalId') journalId: string,
    @Body() body: unknown
  ) {
    return await this.journalService.triggerGenerate(
      requireUserId(user),
      journalId,
      body
    );
  }

  @Get('/journals')
  async listJournals(
    @CurrentUser() user: CurrentUser,
    @Query('workspaceId') workspaceId?: string,
    @Query('location') location?: string,
    @Query('style') style?: string
  ) {
    return await this.journalService.listDashboard(
      requireUserId(user),
      workspaceId || undefined,
      { location: location || undefined, style: style || undefined }
    );
  }

  @Get('/journals/:journalId')
  async getJournal(
    @CurrentUser() user: CurrentUser,
    @Param('journalId') journalId: string
  ) {
    return await this.journalService.getJournal(requireUserId(user), journalId);
  }

  @Put('/journals/:journalId')
  async updateJournal(
    @CurrentUser() user: CurrentUser,
    @Param('journalId') journalId: string,
    @Body() body: unknown
  ) {
    return await this.journalService.updateJournal(
      requireUserId(user),
      journalId,
      body
    );
  }

  @Post('/journals/:journalId/regenerate')
  @HttpCode(HttpStatus.OK)
  async regenerateJournal(
    @CurrentUser() user: CurrentUser,
    @Param('journalId') journalId: string,
    @Body() body: unknown
  ) {
    return await this.journalService.regenerate(
      requireUserId(user),
      journalId,
      body
    );
  }

  @Delete('/journals/:journalId')
  async deleteJournal(
    @CurrentUser() user: CurrentUser,
    @Param('journalId') journalId: string
  ) {
    return await this.journalService.deleteJournal(
      requireUserId(user),
      journalId
    );
  }

  @Put('/journals/:journalId/media/:mediaId/placement')
  async updateMediaPlacement(
    @CurrentUser() user: CurrentUser,
    @Param('journalId') journalId: string,
    @Param('mediaId') mediaId: string,
    @Body() body: unknown
  ) {
    return await this.journalService.updateMediaPlacement(
      requireUserId(user),
      journalId,
      mediaId,
      body
    );
  }

  @Delete('/journals/:journalId/media/:mediaId')
  async deleteMedia(
    @CurrentUser() user: CurrentUser,
    @Param('journalId') journalId: string,
    @Param('mediaId') mediaId: string
  ) {
    return await this.journalService.deleteMedia(
      requireUserId(user),
      journalId,
      mediaId
    );
  }

  @Get('/journals/:journalId/media/:mediaId/file')
  async downloadMediaFile(
    @CurrentUser() user: CurrentUser,
    @Param('journalId') journalId: string,
    @Param('mediaId') mediaId: string,
    @Res() res: Response
  ) {
    const file = await this.journalService.getMediaFileStreamData(
      requireUserId(user),
      journalId,
      mediaId
    );
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${file.filename.replace(/[^a-zA-Z0-9._-]/g, '_')}"`
    );
    if (file.contentLength) {
      res.setHeader('Content-Length', file.contentLength);
    }
    res.setHeader('Cache-Control', 'private, max-age=3600');
    file.body.pipe(res);
  }

  @Get('/journals/:journalId/export')
  async exportJournalPdf(
    @CurrentUser() user: CurrentUser,
    @Param('journalId') journalId: string,
    @Res() res: Response
  ) {
    const file = await this.journalService.exportPdf(
      requireUserId(user),
      journalId
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.filename}"`
    );
    res.send(file.buffer);
  }

  @Get('/memories/search')
  async searchMemories(
    @CurrentUser() user: CurrentUser,
    @Query('q') q = '',
    @Query('workspaceId') workspaceId?: string
  ) {
    return await this.memorySearch.searchMemories({
      userId: requireUserId(user),
      workspaceId: workspaceId || undefined,
      query: q,
    });
  }

  @Get('/memories/timeline')
  async getMemoryTimeline(
    @CurrentUser() user: CurrentUser,
    @Query('workspaceId') workspaceId?: string
  ) {
    return await this.memorySearch.getChronologicalTimeline(
      requireUserId(user),
      workspaceId || undefined
    );
  }

  @Get('/memories/summary')
  async getMemorySummary(
    @CurrentUser() user: CurrentUser,
    @Query('workspaceId') workspaceId?: string,
    @Query('period') period: 'monthly' | 'yearly' = 'monthly',
    @Query('year') yearStr?: string,
    @Query('month') monthStr?: string
  ) {
    return await this.memorySearch.generatePeriodSummary({
      userId: requireUserId(user),
      workspaceId: workspaceId || undefined,
      period: period === 'yearly' ? 'yearly' : 'monthly',
      year: yearStr ? Number.parseInt(yearStr, 10) : undefined,
      month: monthStr ? Number.parseInt(monthStr, 10) : undefined,
    });
  }
}
