import { type Framework } from '@toeverything/infra';
import { IdeaEmbeddingService } from './services/embedding';
import { IdeaLayoutService } from './services/layout';
import { IdeaIntelligenceService } from './services/intelligence';
import { IdeaContextTrackerService } from './services/context';
import { IdeaSerendipityService } from './services/serendipity';
import { IdeaEvolutionService } from './services/evolution';

export { IdeaEmbeddingService } from './services/embedding';
export { IdeaLayoutService } from './services/layout';
export { IdeaIntelligenceService } from './services/intelligence';
export { IdeaContextTrackerService } from './services/context';
export { IdeaSerendipityService } from './services/serendipity';
export { IdeaEvolutionService } from './services/evolution';

export function configureIdeaIntelligenceModule(framework: Framework) {
  framework.service(IdeaEmbeddingService);
  framework.service(IdeaLayoutService);
  framework.service(IdeaIntelligenceService);
  framework.service(IdeaContextTrackerService);
  framework.service(IdeaSerendipityService);
  framework.service(IdeaEvolutionService);
}

