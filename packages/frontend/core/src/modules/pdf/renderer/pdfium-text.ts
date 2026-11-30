import type { Document } from '@toeverything/pdf-viewer';

import type {
  NormalizedRect,
  PDFBookmarkItem,
  PDFPageTextLayout,
  PDFSearchMatch,
  PDFTextRun,
} from './types';

const DEVICE_SCALE = 10000;
const MAX_BOOKMARKS = 500;
const MAX_SEARCH_MATCHES = 500;

interface WasmPdfium {
  FPDFText_LoadPage(pagePtr: number): number;
  FPDFText_ClosePage(textPtr: number): void;
  FPDFText_CountChars(textPtr: number): number;
  FPDFText_GetUnicode(textPtr: number, index: number): number;
  FPDFText_GetText(
    textPtr: number,
    startIndex: number,
    count: number,
    resultPtr: number
  ): number;
  FPDFText_CountRects(
    textPtr: number,
    startIndex: number,
    count: number
  ): number;
  FPDFText_GetRect(
    textPtr: number,
    rectIndex: number,
    leftPtr: number,
    topPtr: number,
    rightPtr: number,
    bottomPtr: number
  ): number;
  FPDFText_FindStart(
    textPtr: number,
    findWhatPtr: number,
    flags: number,
    startIndex: number
  ): number;
  FPDFText_FindNext(handle: number): number;
  FPDFText_GetSchResultIndex(handle: number): number;
  FPDFText_GetSchCount(handle: number): number;
  FPDFText_FindClose(handle: number): void;
  FPDFBookmark_GetFirstChild(docPtr: number, bookmarkPtr: number): number;
  FPDFBookmark_GetNextSibling(docPtr: number, bookmarkPtr: number): number;
  FPDFBookmark_GetTitle(
    bookmarkPtr: number,
    bufferPtr: number,
    buflen: number
  ): number;
  FPDFBookmark_GetDest(docPtr: number, bookmarkPtr: number): number;
  FPDFDest_GetDestPageIndex(docPtr: number, destPtr: number): number;
}

function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function writeUtf16Le(
  runtime: Document['runtime'],
  str: string
): { ptr: number; free: () => void } {
  const ptr = runtime.malloc((str.length + 1) * 2);
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    runtime.HEAPU8[ptr + i * 2] = code & 0xff;
    runtime.HEAPU8[ptr + i * 2 + 1] = (code >> 8) & 0xff;
  }
  runtime.HEAPU8[ptr + str.length * 2] = 0;
  runtime.HEAPU8[ptr + str.length * 2 + 1] = 0;
  return { ptr, free: () => runtime.free(ptr) };
}

function toNormalizedRect(
  runtime: Document['runtime'],
  pagePtr: number,
  pageWidth: number,
  pageHeight: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
  dxPtr: number,
  dyPtr: number
): NormalizedRect {
  const devWidth = DEVICE_SCALE;
  const devHeight = Math.max(1, Math.round((DEVICE_SCALE * pageHeight) / Math.max(1, pageWidth)));

  runtime.pointFromPageToDevice(
    pagePtr,
    0,
    0,
    devWidth,
    devHeight,
    0,
    left,
    top,
    dxPtr,
    dyPtr
  );
  const x1 = runtime.getValue(dxPtr, 'i32');
  const y1 = runtime.getValue(dyPtr, 'i32');

  runtime.pointFromPageToDevice(
    pagePtr,
    0,
    0,
    devWidth,
    devHeight,
    0,
    right,
    bottom,
    dxPtr,
    dyPtr
  );
  const x2 = runtime.getValue(dxPtr, 'i32');
  const y2 = runtime.getValue(dyPtr, 'i32');

  const minX = clamp01(Math.min(x1, x2) / devWidth);
  const maxX = clamp01(Math.max(x1, x2) / devWidth);
  const minY = clamp01(Math.min(y1, y2) / devHeight);
  const maxY = clamp01(Math.max(y1, y2) / devHeight);

  return {
    x: minX,
    y: minY,
    width: Math.max(0.001, maxX - minX),
    height: Math.max(0.001, maxY - minY),
  };
}

function readRectsForRange(
  wasm: WasmPdfium,
  runtime: Document['runtime'],
  textPtr: number,
  pagePtr: number,
  pageWidth: number,
  pageHeight: number,
  startIndex: number,
  count: number,
  ptrs: { l: number; t: number; r: number; b: number; dx: number; dy: number }
): NormalizedRect[] {
  const rectCount = wasm.FPDFText_CountRects(textPtr, startIndex, count);
  const rects: NormalizedRect[] = [];
  for (let i = 0; i < rectCount; i++) {
    const ok = wasm.FPDFText_GetRect(
      textPtr,
      i,
      ptrs.l,
      ptrs.t,
      ptrs.r,
      ptrs.b
    );
    if (!ok) continue;
    const left = runtime.getValue(ptrs.l, 'double');
    const top = runtime.getValue(ptrs.t, 'double');
    const right = runtime.getValue(ptrs.r, 'double');
    const bottom = runtime.getValue(ptrs.b, 'double');
    rects.push(
      toNormalizedRect(
        runtime,
        pagePtr,
        pageWidth,
        pageHeight,
        left,
        top,
        right,
        bottom,
        ptrs.dx,
        ptrs.dy
      )
    );
  }
  return rects;
}

function readTextRange(
  wasm: WasmPdfium,
  runtime: Document['runtime'],
  textPtr: number,
  startIndex: number,
  count: number
): string {
  if (count <= 0) return '';
  const buf = runtime.malloc((count + 4) * 2);
  try {
    const written = wasm.FPDFText_GetText(textPtr, startIndex, count, buf);
    if (written <= 0) return '';
    return runtime.UTF16ToString(buf);
  } finally {
    runtime.free(buf);
  }
}

export function extractPageTextLayout(
  doc: Document,
  pageNum: number
): PDFPageTextLayout {
  const runtime = doc.runtime;
  const wasm = runtime.wasm as unknown as WasmPdfium;
  const page = doc.page(pageNum);
  if (!page) {
    return { pageNum, text: '', runs: [] };
  }

  const size = page.size();
  const textPtr = wasm.FPDFText_LoadPage(page.pointer);
  if (!textPtr) {
    page.close();
    return { pageNum, text: '', runs: [] };
  }

  const l = runtime.malloc(8);
  const t = runtime.malloc(8);
  const r = runtime.malloc(8);
  const b = runtime.malloc(8);
  const dx = runtime.malloc(4);
  const dy = runtime.malloc(4);

  try {
    const charCount = Math.min(wasm.FPDFText_CountChars(textPtr), 60000);
    if (charCount <= 0) {
      return { pageNum, text: '', runs: [] };
    }

    const runs: PDFTextRun[] = [];
    let wordStart = -1;
    let wordChars: string[] = [];

    const flushWord = (endIndex: number) => {
      if (wordStart < 0 || wordChars.length === 0) {
        wordStart = -1;
        wordChars = [];
        return;
      }
      const len = endIndex - wordStart;
      const rects = readRectsForRange(
        wasm,
        runtime,
        textPtr,
        page.pointer,
        size.width,
        size.height,
        wordStart,
        len,
        { l, t, r, b, dx, dy }
      );
      const wordText = wordChars.join('');
      for (const rect of rects) {
        runs.push({
          text: wordText,
          startIndex: wordStart,
          endIndex,
          rect,
        });
      }
      wordStart = -1;
      wordChars = [];
    };

    for (let i = 0; i < charCount; i++) {
      const code = wasm.FPDFText_GetUnicode(textPtr, i);
      const isWhitespace =
        code === 0 ||
        code === 9 ||
        code === 10 ||
        code === 13 ||
        code === 32 ||
        code === 160;
      if (isWhitespace) {
        flushWord(i);
      } else {
        if (wordStart < 0) {
          wordStart = i;
        }
        wordChars.push(String.fromCharCode(code));
      }
    }
    flushWord(charCount);

    const text = readTextRange(wasm, runtime, textPtr, 0, charCount);
    return { pageNum, text, runs };
  } finally {
    runtime.free(l);
    runtime.free(t);
    runtime.free(r);
    runtime.free(b);
    runtime.free(dx);
    runtime.free(dy);
    wasm.FPDFText_ClosePage(textPtr);
    page.close();
  }
}

export function searchDocumentText(
  doc: Document,
  query: string,
  caseSensitive = false
): PDFSearchMatch[] {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const runtime = doc.runtime;
  const wasm = runtime.wasm as unknown as WasmPdfium;
  const pageCount = doc.pageCount();
  const qAlloc = writeUtf16Le(runtime, trimmed);
  const l = runtime.malloc(8);
  const t = runtime.malloc(8);
  const r = runtime.malloc(8);
  const b = runtime.malloc(8);
  const dx = runtime.malloc(4);
  const dy = runtime.malloc(4);
  const matches: PDFSearchMatch[] = [];

  try {
    const flags = caseSensitive ? 1 : 0;
    for (
      let pageNum = 0;
      pageNum < pageCount && matches.length < MAX_SEARCH_MATCHES;
      pageNum++
    ) {
      const page = doc.page(pageNum);
      if (!page) continue;
      const size = page.size();
      const textPtr = wasm.FPDFText_LoadPage(page.pointer);
      if (!textPtr) {
        page.close();
        continue;
      }

      const charCount = wasm.FPDFText_CountChars(textPtr);
      const findHandle = wasm.FPDFText_FindStart(
        textPtr,
        qAlloc.ptr,
        flags,
        0
      );
      let matchIndex = 0;
      try {
        while (
          findHandle &&
          wasm.FPDFText_FindNext(findHandle) &&
          matches.length < MAX_SEARCH_MATCHES
        ) {
          const charIndex = wasm.FPDFText_GetSchResultIndex(findHandle);
          const matchLen = wasm.FPDFText_GetSchCount(findHandle);
          const rects = readRectsForRange(
            wasm,
            runtime,
            textPtr,
            page.pointer,
            size.width,
            size.height,
            charIndex,
            matchLen,
            { l, t, r, b, dx, dy }
          );
          const snippetStart = Math.max(0, charIndex - 32);
          const snippetEnd = Math.min(charCount, charIndex + matchLen + 48);
          const snippet = readTextRange(
            wasm,
            runtime,
            textPtr,
            snippetStart,
            snippetEnd - snippetStart
          ).replace(/\s+/g, ' ');
          matches.push({
            pageNum,
            matchIndex: matchIndex++,
            charIndex,
            charCount: matchLen,
            snippet,
            rects,
          });
        }
      } finally {
        if (findHandle) wasm.FPDFText_FindClose(findHandle);
        wasm.FPDFText_ClosePage(textPtr);
        page.close();
      }
    }
  } finally {
    qAlloc.free();
    runtime.free(l);
    runtime.free(t);
    runtime.free(r);
    runtime.free(b);
    runtime.free(dx);
    runtime.free(dy);
  }

  return matches;
}

export function extractDocumentBookmarks(doc: Document): PDFBookmarkItem[] {
  const runtime = doc.runtime;
  const wasm = runtime.wasm as unknown as WasmPdfium;
  let count = 0;

  const readTitle = (bmPtr: number): string => {
    const byteLen = wasm.FPDFBookmark_GetTitle(bmPtr, 0, 0);
    if (byteLen <= 2) return '';
    const buf = runtime.malloc(byteLen);
    try {
      const actual = wasm.FPDFBookmark_GetTitle(bmPtr, buf, byteLen);
      if (actual <= 2) return '';
      return runtime.UTF16ToString(buf);
    } finally {
      runtime.free(buf);
    }
  };

  const walk = (parentPtr: number, depth: number): PDFBookmarkItem[] => {
    if (depth > 8 || count >= MAX_BOOKMARKS) return [];
    const items: PDFBookmarkItem[] = [];
    let current = wasm.FPDFBookmark_GetFirstChild(doc.pointer, parentPtr);
    while (current && count < MAX_BOOKMARKS) {
      count++;
      const title = readTitle(current);
      const destPtr = wasm.FPDFBookmark_GetDest(doc.pointer, current);
      const pageIdx = destPtr
        ? wasm.FPDFDest_GetDestPageIndex(doc.pointer, destPtr)
        : -1;
      items.push({
        title: title || 'Untitled Section',
        pageNumber: pageIdx >= 0 ? pageIdx : null,
        children: walk(current, depth + 1),
      });
      current = wasm.FPDFBookmark_GetNextSibling(doc.pointer, current);
    }
    return items;
  };

  return walk(0, 0);
}
