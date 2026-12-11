import {
  type DevilAdvocateAnalysis,
  devilAdvocateEvents,
  type DevilAdvocateSelectionAnchor,
  ResearchService,
} from '@affine/core/modules/research';
import type { Store } from '@blocksuite/affine/store';
import { useService } from '@toeverything/infra';
import { useCallback, useEffect, useRef, useState } from 'react';

interface UseDevilAdvocateOptions {
  docId: string;
  isActive: boolean;
  getBlockSuiteDoc: () => Store | null;
}

/**
 * Shared state, single-flight request controller, and undoable replacement
 * handler for AI Devil's Advocate across Page Mode and Research Studio.
 */
export function useDevilAdvocateController({
  docId,
  isActive,
  getBlockSuiteDoc,
}: UseDevilAdvocateOptions) {
  const researchService = useService(ResearchService);

  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<DevilAdvocateSelectionAnchor | null>(
    null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<DevilAdvocateAnalysis | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inFlightTextRef = useRef<string | null>(null);

  const runAnalysis = useCallback(
    async (nextAnchor: DevilAdvocateSelectionAnchor) => {
      const normalized = nextAnchor.selectedText.trim();
      if (!normalized) {
        setAnchor(nextAnchor);
        setAnalysis(null);
        setError('Selected text is empty. Select a sentence or paragraph.');
        setOpen(true);
        return;
      }
      if (inFlightTextRef.current === normalized && abortRef.current) {
        setOpen(true);
        return;
      }

      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      inFlightTextRef.current = normalized;

      setAnchor(nextAnchor);
      setOpen(true);
      setLoading(true);
      setError(null);
      setAnalysis(null);

      try {
        const res = await researchService.analyzeDevilAdvocate(
          normalized,
          ctrl.signal
        );
        if (!ctrl.signal.aborted) {
          setAnalysis(res);
        }
      } catch (err) {
        if (
          !ctrl.signal.aborted &&
          !(err instanceof DOMException && err.name === 'AbortError')
        ) {
          setError(
            err instanceof Error
              ? err.message
              : 'Failed to analyze selected text.'
          );
        }
      } finally {
        if (abortRef.current === ctrl) {
          abortRef.current = null;
          inFlightTextRef.current = null;
          setLoading(false);
        }
      }
    },
    [researchService]
  );

  useEffect(() => {
    const sub = devilAdvocateEvents.requestAnalyze.subscribe(nextAnchor => {
      if (isActive && (!nextAnchor.docId || nextAnchor.docId === docId)) {
        runAnalysis(nextAnchor).catch(() => undefined);
      }
    });
    return () => {
      sub.unsubscribe();
      abortRef.current?.abort();
    };
  }, [docId, isActive, runAnalysis]);

  const close = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightTextRef.current = null;
    setLoading(false);
    setOpen(false);
  }, []);

  const retry = useCallback(() => {
    if (anchor) runAnalysis(anchor).catch(() => undefined);
  }, [anchor, runAnalysis]);

  const replaceSelection = useCallback(
    (improvedText: string) => {
      if (!anchor || !improvedText.trim()) return;
      const bsDoc = getBlockSuiteDoc();
      if (!bsDoc) return;

      bsDoc.captureSync();

      const fromBlock = bsDoc.getBlock(anchor.from.blockId)?.model;
      if (!fromBlock?.text) return;

      if (!anchor.to || anchor.to.blockId === anchor.from.blockId) {
        const start = anchor.to
          ? Math.min(anchor.from.index, anchor.to.index)
          : anchor.from.index;
        const end = anchor.to
          ? Math.max(
              anchor.from.index + anchor.from.length,
              anchor.to.index + anchor.to.length
            )
          : anchor.from.index + anchor.from.length;
        const safeStart = Math.max(0, Math.min(start, fromBlock.text.length));
        const delLen = Math.max(
          0,
          Math.min(end - safeStart, fromBlock.text.length - safeStart)
        );
        if (delLen > 0) fromBlock.text.delete(safeStart, delLen);
        fromBlock.text.insert(improvedText, safeStart);
      } else {
        const firstLen = Math.max(0, fromBlock.text.length - anchor.from.index);
        if (firstLen > 0) {
          fromBlock.text.delete(anchor.from.index, firstLen);
        }
        fromBlock.text.insert(improvedText, anchor.from.index);

        const middleIds = anchor.blockIds.slice(1, -1);
        for (const midId of middleIds) {
          const midModel = bsDoc.getBlock(midId)?.model;
          if (midModel) bsDoc.deleteBlock(midModel);
        }

        const toBlock = bsDoc.getBlock(anchor.to.blockId)?.model;
        if (toBlock?.text) {
          const toEnd = Math.min(
            anchor.to.index + anchor.to.length,
            toBlock.text.length
          );
          if (toEnd > 0) toBlock.text.delete(0, toEnd);
          if (toBlock.text.length === 0) bsDoc.deleteBlock(toBlock);
        }
      }

      setAnchor(prev =>
        prev ? { ...prev, selectedText: improvedText } : prev
      );
      setOpen(false);
    },
    [anchor, getBlockSuiteDoc]
  );

  return {
    open,
    anchor,
    loading,
    error,
    analysis,
    runAnalysis,
    close,
    retry,
    replaceSelection,
  };
}
