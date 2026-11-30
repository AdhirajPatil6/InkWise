import type { OpSchema } from '@toeverything/infra/op';

export type PageSize = {
  width: number;
  height: number;
};

export type PDFMeta = {
  pageCount: number;
  maxSize: PageSize;
  pageSizes: PageSize[];
};

export type PageSizeOpts = {
  pageNum: number;
};

export type RenderPageOpts = {
  pageNum: number;
  scale?: number;
} & PageSize;

export type RenderedPage = {
  bitmap: ImageBitmap;
};

/**
 * Coordinates normalized to [0..1] in top-left page visual space.
 */
export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PDFTextRun {
  text: string;
  startIndex: number;
  endIndex: number;
  rect: NormalizedRect;
}

export interface PDFPageTextLayout {
  pageNum: number;
  text: string;
  runs: PDFTextRun[];
}

export interface PDFSearchMatch {
  pageNum: number;
  matchIndex: number;
  charIndex: number;
  charCount: number;
  snippet: string;
  rects: NormalizedRect[];
}

export interface PDFBookmarkItem {
  title: string;
  pageNumber: number | null;
  children: PDFBookmarkItem[];
}

export interface PDFOps extends OpSchema {
  open: [{ data: ArrayBuffer }, PDFMeta];
  render: [RenderPageOpts, RenderedPage];
  extractPageText: [{ pageNum: number }, PDFPageTextLayout];
  search: [{ query: string; caseSensitive?: boolean }, PDFSearchMatch[]];
  bookmarks: [Record<string, never>, PDFBookmarkItem[]];
}
