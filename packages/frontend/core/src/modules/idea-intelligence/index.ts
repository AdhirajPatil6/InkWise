import type { Framework } from '@toeverything/infra';

import { WorkspaceServerService } from '../cloud';
import { CacheStorage } from '../storage';
import { WorkspaceScope, WorkspaceService } from '../workspace';
import { IdeaClusteringService } from './services/clustering';
import { IdeaCollisionService } from './services/collision';
import { IdeaContextTrackerService } from './services/context';
import { IdeaEmbeddingService } from './services/embedding';
import { IdeaEvolutionService } from './services/evolution';
import { IdeaExtractorService } from './services/extractor';
import { IdeaIntelligenceService } from './services/intelligence';
import { IdeaLayoutService } from './services/layout';
import { IdeaDiscoveryService } from './services/serendipity';

export { IdeaClusteringService } from './services/clustering';
export { IdeaCollisionService } from './services/collision';
export { IdeaContextTrackerService } from './services/context';
export { IdeaEmbeddingService } from './services/embedding';
export { IdeaEvolutionService } from './services/evolution';
export { IdeaExtractorService } from './services/extractor';
export { IdeaIntelligenceService } from './services/intelligence';
export { IdeaLayoutService } from './services/layout';
export { IdeaDiscoveryService } from './services/serendipity';
export * from './types';

export function configureIdeaIntelligenceModule(framework: Framework) {
  framework
    .scope(WorkspaceScope)
    .service(IdeaExtractorService)
    .service(IdeaCollisionService)
    .service(IdeaEmbeddingService, [CacheStorage])
    .service(IdeaClusteringService, [IdeaEmbeddingService])
    .service(IdeaLayoutService, [IdeaEmbeddingService, IdeaCollisionService])
    .service(IdeaDiscoveryService, [IdeaEmbeddingService])
    .service(IdeaEvolutionService, [IdeaEmbeddingService])
    .service(IdeaContextTrackerService)
    .service(IdeaIntelligenceService, [
      WorkspaceService,
      WorkspaceServerService,
      CacheStorage,
      IdeaExtractorService,
      IdeaEmbeddingService,
      IdeaClusteringService,
      IdeaLayoutService,
      IdeaDiscoveryService,
      IdeaEvolutionService,
      IdeaCollisionService,
    ]);
}
