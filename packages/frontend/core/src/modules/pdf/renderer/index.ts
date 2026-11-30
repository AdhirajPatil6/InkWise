import { WorkerOpRenderer } from '../../shared/worker-op-renderer';
import type { PDFOps } from './types';

export class PDFRenderer extends WorkerOpRenderer<PDFOps> {
  constructor() {
    super('pdf');
  }
}

export type {
  NormalizedRect,
  PageSize,
  PDFBookmarkItem,
  PDFMeta,
  PDFOps,
  PDFPageTextLayout,
  PDFSearchMatch,
  PDFTextRun,
  RenderedPage,
  RenderPageOpts,
} from './types';
