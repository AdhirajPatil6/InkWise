import { Module } from '@nestjs/common';

import { AuthModule } from '../../core/auth';
import { PermissionModule } from '../../core/permission';
import { WorkspaceModule } from '../../core/workspaces';
import { IdeaGardenController } from './idea-garden.controller';
import { IdeaGardenService } from './services/idea-garden.service';
import { IdeaGardenAiService } from './services/idea-garden-ai.service';

@Module({
  imports: [AuthModule, PermissionModule, WorkspaceModule],
  providers: [IdeaGardenAiService, IdeaGardenService],
  controllers: [IdeaGardenController],
  exports: [IdeaGardenAiService, IdeaGardenService],
})
export class IdeaGardenModule {}
