import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';

import { CurrentUser } from '../../core/auth';
import { DocumentArchitectService } from './services/document-architect.service';

@Controller('/api/document-architect')
export class DocumentArchitectController {
  constructor(
    @Inject(DocumentArchitectService)
    private readonly architectService: DocumentArchitectService
  ) {}

  @Get('/templates')
  getTemplates() {
    return this.architectService.getTemplates();
  }

  @Post('/analyze')
  @HttpCode(HttpStatus.OK)
  async analyze(@Body() body: unknown) {
    return await this.architectService.analyzeContent(body);
  }

  @Post('/structure')
  @HttpCode(HttpStatus.OK)
  structure(@Body() body: unknown) {
    return this.architectService.buildStructure(body);
  }

  @Post('/suggestions')
  @HttpCode(HttpStatus.OK)
  async suggestions(
    @CurrentUser() user: CurrentUser | undefined,
    @Body() body: unknown
  ) {
    return await this.architectService.generateSuggestions(
      body,
      fetch,
      user?.id
    );
  }

  @Post('/format')
  @HttpCode(HttpStatus.OK)
  format(@Body() body: unknown) {
    return this.architectService.applyTemplateFormat(body);
  }

  @Post('/validate')
  @HttpCode(HttpStatus.OK)
  validate(@Body() body: unknown) {
    return this.architectService.validateDocument(body);
  }

  @Post('/export')
  async exportDocument(@Body() body: unknown, @Res() res: Response) {
    const file = await this.architectService.exportDocument(body);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.fileName}"`
    );
    res.send(file.buffer);
  }
}
