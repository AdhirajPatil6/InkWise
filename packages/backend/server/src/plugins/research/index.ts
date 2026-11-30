import { Module } from '@nestjs/common';

import { AuthModule } from '../../core/auth';
import { DocStorageModule } from '../../core/doc';
import { PermissionModule } from '../../core/permission';
import { QuotaModule } from '../../core/quota';
import { StorageModule } from '../../core/storage';
import { WorkspaceModule } from '../../core/workspaces';
import { CopilotKernelModule } from '../copilot';
import { ResearchController } from './research.controller';
import { ResearchResolver } from './research.resolver';
import { CitationService } from './services/citation.service';
import { IeeeFormattingService } from './services/ieee-formatting.service';
import { LiteratureReviewService } from './services/literature-review.service';
import { ResearchAiService } from './services/research-ai.service';
import { ResearchAnnotationService } from './services/research-annotation.service';
import { ResearchDocumentService } from './services/research-document.service';
import { ResearchExportService } from './services/research-export.service';
import { ResearchLibraryService } from './services/research-library.service';
import { ResearchProjectService } from './services/research-project.service';
import { ResearchTaskService } from './services/research-task.service';

@Module({
  imports: [
    AuthModule,
    PermissionModule,
    QuotaModule,
    StorageModule,
    DocStorageModule,
    WorkspaceModule,
    CopilotKernelModule,
  ],
  providers: [
    ResearchProjectService,
    ResearchLibraryService,
    ResearchAnnotationService,
    IeeeFormattingService,
    ResearchDocumentService,
    ResearchExportService,
    CitationService,
    LiteratureReviewService,
    ResearchAiService,
    ResearchTaskService,
    ResearchResolver,
  ],
  controllers: [ResearchController],
  exports: [
    ResearchProjectService,
    ResearchLibraryService,
    ResearchAnnotationService,
    IeeeFormattingService,
    ResearchDocumentService,
    ResearchExportService,
    CitationService,
    LiteratureReviewService,
    ResearchAiService,
    ResearchTaskService,
  ],
})
export class ResearchModule {}
