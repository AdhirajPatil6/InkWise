import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
// @ts-expect-error multer has no @types/multer installed in workspace
// eslint-disable-next-line import-x/no-extraneous-dependencies
import multer from 'multer';

import { BadRequest } from '../../base';
import { CurrentUser } from '../../core/auth';
import { ResearchAiService } from './services/research-ai.service';
import {
  type ExportFormat,
  ResearchExportService,
} from './services/research-export.service';
import { ResearchLibraryService } from './services/research-library.service';

interface UploadedPdfFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

const pdfUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024,
    files: 1,
  },
}).single('file');

function runMulter(
  req: Request,
  res: Response
): Promise<UploadedPdfFile | undefined> {
  return new Promise((resolve, reject) => {
    pdfUploadMiddleware(req as any, res as any, (err: unknown) => {
      if (err) {
        reject(
          new BadRequest(err instanceof Error ? err.message : 'Upload failed')
        );
        return;
      }
      resolve((req as Request & { file?: UploadedPdfFile }).file);
    });
  });
}

function readRequestBuffer(req: Request, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > maxBytes) {
        req.destroy();
        fail(new BadRequest('PDF file exceeds 50 MB upload limit.'));
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    req.on('error', err => fail(new BadRequest(err.message)));
  });
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

@Controller('/api/research')
export class ResearchController {
  constructor(
    private readonly libraryService: ResearchLibraryService,
    private readonly aiService: ResearchAiService,
    private readonly exportService: ResearchExportService
  ) {}

  @Post('/:workspaceId/papers/upload')
  @HttpCode(HttpStatus.CREATED)
  async uploadPaperPdf(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Query('fileName') queryFileName: string | undefined,
    @Query('projectId') queryProjectId: string | undefined,
    @Query('title') queryTitle: string | undefined,
    @Query('collectionName') queryCollectionName: string | undefined,
    @Query('tags') queryTags: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
    @Body() body?: Record<string, any>
  ) {
    const contentType = (req.headers['content-type'] ?? '').toLowerCase();
    let buffer: Buffer;
    let fileName =
      queryFileName ||
      (req.headers['x-file-name'] as string | undefined) ||
      'paper.pdf';
    let projectId =
      queryProjectId || (req.headers['x-project-id'] as string | undefined);
    let title =
      queryTitle || (req.headers['x-paper-title'] as string | undefined);
    let collectionName =
      queryCollectionName ||
      (req.headers['x-collection-name'] as string | undefined);
    let tags: string[] | undefined = queryTags
      ? queryTags
          .split(',')
          .map(t => t.trim())
          .filter(Boolean)
      : undefined;

    if (contentType.includes('multipart/form-data')) {
      const file = await runMulter(req, res);
      if (!file) {
        throw new BadRequest('Missing PDF file field (`file`).');
      }
      buffer = file.buffer;
      fileName = file.originalname || fileName;
      const formBody = (req.body ?? {}) as Record<string, any>;
      projectId = formBody.projectId || projectId;
      title = formBody.title || title;
      collectionName = formBody.collectionName || collectionName;
      if (typeof formBody.tags === 'string' && formBody.tags.trim()) {
        tags = formBody.tags
          .split(',')
          .map(t => t.trim())
          .filter(Boolean);
      }
    } else if (Buffer.isBuffer(req.body)) {
      buffer = req.body;
    } else if (
      contentType.includes('application/pdf') ||
      contentType.includes('application/octet-stream')
    ) {
      buffer = await readRequestBuffer(req, 50 * 1024 * 1024);
    } else if (body && typeof body.base64 === 'string') {
      buffer = Buffer.from(body.base64, 'base64');
      fileName = body.fileName || fileName;
      projectId = body.projectId || projectId;
      title = body.title || title;
      collectionName = body.collectionName || collectionName;
      if (Array.isArray(body.tags)) {
        tags = body.tags.map(String);
      }
    } else {
      throw new BadRequest(
        'Expected multipart/form-data (`file`) or raw PDF binary upload.'
      );
    }

    const paper = await this.libraryService.uploadPaperPdf({
      userId: user.id,
      workspaceId,
      fileName: safeDecode(fileName),
      buffer,
      projectId: projectId || undefined,
      title: title ? safeDecode(title) : undefined,
      collectionName: collectionName ? safeDecode(collectionName) : undefined,
      tags,
    });

    return res.status(HttpStatus.CREATED).json(paper);
  }

  @Get('/:workspaceId/papers/:paperId/pdf')
  async downloadPaperPdf(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Param('paperId') paperId: string,
    @Query('download') download: string | undefined,
    @Res() res: Response
  ) {
    const { paper, blob } = await this.libraryService.getPaperPdfStream(
      user.id,
      workspaceId,
      paperId
    );
    const safeTitle = (paper.title || 'paper')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .slice(0, 80);
    const disposition = download === '1' ? 'attachment' : 'inline';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${safeTitle}.pdf"`
    );
    if (blob.metadata?.contentLength) {
      res.setHeader('Content-Length', blob.metadata.contentLength);
    }
    blob.body?.pipe(res);
  }

  @Post('/:workspaceId/papers/:paperId/reader-ai')
  @HttpCode(HttpStatus.OK)
  async runReaderAiAction(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Param('paperId') paperId: string,
    @Body()
    body: {
      action: string;
      selectedText?: string;
      pageNumber?: number;
    }
  ) {
    return await this.aiService.runReaderAction({
      userId: user.id,
      workspaceId,
      paperId,
      action: body?.action,
      selectedText: body?.selectedText,
      pageNumber: body?.pageNumber,
    });
  }

  @Get('/:workspaceId/documents/:documentId/export')
  async exportResearchDocument(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Param('documentId') documentId: string,
    @Query('format') format: string | undefined,
    @Res() res: Response
  ) {
    const allowedFormats: ExportFormat[] = ['docx', 'tex', 'bib', 'md', 'typ'];
    const targetFormat = (
      allowedFormats.includes(format as ExportFormat) ? format : 'docx'
    ) as ExportFormat;

    const result = await this.exportService.exportDocument({
      userId: user.id,
      workspaceId,
      documentId,
      format: targetFormat,
    });

    res.setHeader('Content-Type', result.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.fileName}"`
    );
    res.setHeader('Content-Length', result.buffer.length);
    return res.send(result.buffer);
  }

  @Post('/:workspaceId/writing-ai')
  @HttpCode(HttpStatus.OK)
  async runWritingAssistance(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Body()
    body: {
      action: string;
      text: string;
      context?: string;
    }
  ) {
    return await this.aiService.runWritingAssistance({
      userId: user.id,
      workspaceId,
      action: body?.action,
      text: body?.text ?? '',
      context: body?.context,
    });
  }

  @Post('/:workspaceId/papers/:paperId/analyze')
  @HttpCode(HttpStatus.OK)
  async analyzePaperStructured(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Param('paperId') paperId: string
  ) {
    return await this.aiService.analyzePaper({
      userId: user.id,
      workspaceId,
      paperId,
    });
  }

  @Post('/:workspaceId/ai/assistant')
  @HttpCode(HttpStatus.OK)
  async askAiAssistant(
    @CurrentUser() user: CurrentUser,
    @Param('workspaceId') workspaceId: string,
    @Body()
    body: {
      mode: string;
      prompt: string;
      projectId?: string;
      paperId?: string;
      paperIds?: string[];
      documentId?: string;
      selectedText?: string;
    }
  ) {
    return await this.aiService.askResearchAssistant({
      userId: user.id,
      workspaceId,
      mode: body?.mode ?? 'research_assistant',
      prompt: body?.prompt ?? '',
      projectId: body?.projectId,
      paperId: body?.paperId,
      paperIds: body?.paperIds,
      documentId: body?.documentId,
      selectedText: body?.selectedText,
    });
  }
}
