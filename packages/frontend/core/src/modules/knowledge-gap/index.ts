import type { Framework } from '@toeverything/infra';

import { WorkspaceServerService } from '../cloud';
import { DocsService } from '../doc';
import { IdeaEmbeddingService } from '../idea-intelligence/services/embedding';
import { IdeaExtractorService } from '../idea-intelligence/services/extractor';
import { ResearchService } from '../research/services/research';
import { CacheStorage } from '../storage';
import { WorkspaceScope, WorkspaceService } from '../workspace';
import { KnowledgeGapAnalyzerService } from './services/gap-analyzer';
import { KnowledgeGapService } from './services/knowledge-gap';
import { PageWritingGapService } from './services/page-writing-gap';
import { ScopeCollectorService } from './services/scope-collector';

export { KnowledgeGapAnalyzerService } from './services/gap-analyzer';
export { KnowledgeGapService } from './services/knowledge-gap';
export { PageWritingGapService } from './services/page-writing-gap';
export { ScopeCollectorService } from './services/scope-collector';
export * from './types';

export function configureKnowledgeGapModule(framework: Framework) {
  framework
    .scope(WorkspaceScope)
    .service(ScopeCollectorService, [IdeaExtractorService])
    .service(KnowledgeGapAnalyzerService, [IdeaEmbeddingService])
    .service(KnowledgeGapService, [
      WorkspaceService,
      WorkspaceServerService,
      CacheStorage,
      ScopeCollectorService,
      KnowledgeGapAnalyzerService,
      IdeaExtractorService,
      ResearchService,
    ])
    .service(PageWritingGapService, [
      WorkspaceService,
      WorkspaceServerService,
      IdeaExtractorService,
      IdeaEmbeddingService,
      KnowledgeGapService,
      DocsService,
    ]);
}
