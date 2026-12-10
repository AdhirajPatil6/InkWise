import { Module } from '@nestjs/common';

import { AuthModule } from '../../core/auth';
import { DocStorageModule } from '../../core/doc';
import { PermissionModule } from '../../core/permission';
import { QuotaModule } from '../../core/quota';
import { StorageModule } from '../../core/storage';
import { WorkspaceModule } from '../../core/workspaces';
import { CopilotKernelModule } from '../copilot';
import { DeepInsightController } from './deep-insight.controller';
import { DevilAdvocateController } from './devil-advocate.controller';
import { DocumentArchitectController } from './document-architect.controller';
import { KnowledgeGapController } from './knowledge-gap.controller';
import { ResearchController } from './research.controller';
import { ResearchResolver } from './research.resolver';
import { CitationService } from './services/citation.service';
import { DeepInsightEngineService } from './services/deep-insight-engine.service';
import { DeepInsightExtractorService } from './services/deep-insight-extractor.service';
import { DeepInsightGraphService } from './services/deep-insight-graph.service';
import { DeepInsightJobsService } from './services/deep-insight-jobs.service';
import { DevilAdvocateService } from './services/devil-advocate.service';
import { DocumentArchitectService } from './services/document-architect.service';
import { DocumentArchitectExportService } from './services/document-architect-export.service';
import { IeeeFormattingService } from './services/ieee-formatting.service';
import { KnowledgeGapBackendService } from './services/knowledge-gap.service';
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
    DevilAdvocateService,
    DocumentArchitectExportService,
    DocumentArchitectService,
    DeepInsightExtractorService,
    DeepInsightGraphService,
    DeepInsightEngineService,
    DeepInsightJobsService,
    KnowledgeGapBackendService,
    ResearchResolver,
  ],
  controllers: [
    ResearchController,
    DevilAdvocateController,
    DocumentArchitectController,
    DeepInsightController,
    KnowledgeGapController,
  ],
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
    DevilAdvocateService,
    DocumentArchitectExportService,
    DocumentArchitectService,
    DeepInsightExtractorService,
    DeepInsightGraphService,
    DeepInsightEngineService,
    DeepInsightJobsService,
    KnowledgeGapBackendService,
  ],
})
export class ResearchModule {}
