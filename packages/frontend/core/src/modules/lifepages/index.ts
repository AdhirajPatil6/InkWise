import type { Framework } from '@toeverything/infra';

import { WorkspaceServerService } from '../cloud';
import { WorkspaceScope, WorkspaceService } from '../workspace';
import { LifePagesService } from './services/lifepages';

export { LifePagesService } from './services/lifepages';
export * from './types';

export function configureLifePagesModule(framework: Framework) {
  framework
    .scope(WorkspaceScope)
    .service(LifePagesService, [WorkspaceService, WorkspaceServerService]);
}
