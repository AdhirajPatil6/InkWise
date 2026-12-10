import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
} from '@nestjs/common';

import { CurrentUser } from '../../core/auth';
import { DevilAdvocateService } from './services/devil-advocate.service';

@Controller('/api/devil-advocate')
export class DevilAdvocateController {
  constructor(
    @Inject(DevilAdvocateService)
    private readonly devilAdvocateService: DevilAdvocateService
  ) {}

  @Post('/analyze')
  @HttpCode(HttpStatus.OK)
  async analyze(
    @CurrentUser() user: CurrentUser | undefined,
    @Body() body: { selected_text?: string }
  ) {
    return await this.devilAdvocateService.analyze(body, fetch, user?.id);
  }
}
