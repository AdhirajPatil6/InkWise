import type { Framework } from '@toeverything/infra';

import { WorkspaceServerService } from '../cloud';
import { DocsService } from '../doc';
import { WorkbenchService } from '../workbench';
import { WorkspaceScope, WorkspaceService } from '../workspace';
import { ResearchService } from './services/research';

export * from './academic-engine';
export * from './devil-advocate-events';
export { ResearchService } from './services/research';
export * from './types';
export * from './validation';

export function configureResearchModule(framework: Framework) {
  framework
    .scope(WorkspaceScope)
    .service(ResearchService, [
      WorkspaceService,
      WorkspaceServerService,
      DocsService,
      WorkbenchService,
    ]);
}
