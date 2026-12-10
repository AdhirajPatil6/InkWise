import type { Framework } from '@toeverything/infra';

import { DefaultServerService, ServersService } from '../cloud';
import { GlobalContextService } from '../global-context';
import { WritingDnaService } from './services/writing-dna';

export { WritingDnaService } from './services/writing-dna';
export * from './types';

export function configureWritingDnaModule(framework: Framework) {
  framework.service(WritingDnaService, [
    ServersService,
    DefaultServerService,
    GlobalContextService,
  ]);
}
