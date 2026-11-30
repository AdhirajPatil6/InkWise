import type { Framework } from '@toeverything/infra';

import { WorkspaceScope, WorkspaceService } from '../workspace';
import { PDF } from './entities/pdf';
import { PDFPage } from './entities/pdf-page';
import { PDFService } from './services/pdf';

export function configurePDFModule(framework: Framework) {
  framework
    .scope(WorkspaceScope)
    .service(PDFService)
    .entity(PDF, [WorkspaceService])
    .entity(PDFPage);
}

export { PDF, type PDFRendererState, PDFStatus } from './entities/pdf';
export { PDFPage } from './entities/pdf-page';
export {
  type NormalizedRect,
  type PDFBookmarkItem,
  type PDFMeta,
  type PDFPageTextLayout,
  PDFRenderer,
  type PDFSearchMatch,
  type PDFTextRun,
} from './renderer';
export { PDFService } from './services/pdf';
