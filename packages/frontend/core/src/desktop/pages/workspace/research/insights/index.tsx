import {
  type DeepInsightChallengeResponse,
  type DeepInsightDiscovery,
  type DeepInsightJobStatus,
  type DeepInsightMode,
  type DeepInsightWorkspaceOverview,
  ResearchService,
} from '@affine/core/modules/research';
import {
  ViewBody,
  ViewIcon,
  ViewTitle,
  WorkbenchService,
} from '@affine/core/modules/workbench';
import { AiOutlineIcon } from '@blocksuite/icons/rc';
import { useService } from '@toeverything/infra';
import { useCallback, useEffect, useRef, useState } from 'react';

import { InsightCard } from './insight-card';
import { InsightDetailDrawer } from './insight-detail-drawer';
import { InsightGraphView } from './insight-graph-view';
import * as styles from './insights.css';

const DISCOVERY_MODES: Array<{
  mode: DeepInsightMode;
  label: string;
  description: string;
}> = [
  {
    mode: 'deep_discovery',
    label: 'Deep Discovery',
    description:
      'Cross-domain patterns, hidden variables, multi-hop chains, and subtle contradictions.',
  },
  {
    mode: 'hidden_assumptions',
    label: 'Hidden Assumptions',
    description:
      'Missing premises, unverified causal assumptions, and weak reasoning steps.',
  },
  {
    mode: 'consequence_explorer',
    label: 'Consequence Explorer',
    description:
      'Second-order and third-order implications derived from your notes.',
  },
  {
    mode: 'thought_evolution',
    label: 'Thought Evolution',
    description:
      'How ideas, conclusions, and unresolved questions evolved across timestamps.',
  },
  {
    mode: 'hypothesis_generator',
    label: 'Hypothesis Generator',
    description:
      'Testable hypotheses combining multiple independent units without fabricating facts.',
  },
];

const ACTIVE_JOB_STATUSES = new Set([
  'queued',
  'extracting',
  'building_graph',
  'discovering',
  'verifying',
]);

export interface DeepInsightsPanelProps {
  compact?: boolean;
  defaultCanvasId?: string;
  onInsertToActiveDoc?: (heading: string, body: string) => void;
}

function formatInsightForDocument(insight: DeepInsightDiscovery): string {
  const parts = [insight.summary];
  if (insight.discoveryBody.reasoningChain?.length) {
    parts.push(
      'Reasoning Chain:\n' +
        insight.discoveryBody.reasoningChain
          .map((s, idx) => `${idx + 1}. [${s.kind.toUpperCase()}] ${s.step}`)
          .join('\n')
    );
  }
  if (insight.discoveryBody.evidenceLocations?.length) {
    parts.push(
      'Supporting Notes: ' +
        Array.from(
          new Set(
            insight.discoveryBody.evidenceLocations.map(
              e => e.docTitle || e.docId
            )
          )
        ).join(', ')
    );
  }
  return parts.join('\n\n');
}

export const DeepInsightsPanel = ({
  compact = false,
  defaultCanvasId,
  onInsertToActiveDoc,
}: DeepInsightsPanelProps) => {
  const researchService = useService(ResearchService);
  const workbench = useService(WorkbenchService).workbench;

  const [mode, setMode] = useState<DeepInsightMode>('deep_discovery');
  const [canvasFilter, setCanvasFilter] = useState<string>('');
  const [viewKind, setViewKind] = useState<'insights' | 'graph'>('insights');

  const [overview, setOverview] = useState<DeepInsightWorkspaceOverview | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [activeJob, setActiveJob] = useState<DeepInsightJobStatus | null>(null);
  const [selectedInsight, setSelectedInsight] =
    useState<DeepInsightDiscovery | null>(null);
  const [challengeRes, setChallengeRes] =
    useState<DeepInsightChallengeResponse | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const pollTimerRef = useRef<number | null>(null);

  const loadOverview = useCallback(
    async (signal?: AbortSignal) => {
      try {
        setErrorMsg(null);
        const res = await researchService.listDeepInsights(
          {
            mode,
            canvasId: canvasFilter || undefined,
          },
          signal
        );
        if (signal?.aborted) return;
        setOverview(res);
        if (res.latestJob && ACTIVE_JOB_STATUSES.has(res.latestJob.status)) {
          setActiveJob(res.latestJob);
        }
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Failed to load insights.'
          );
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [canvasFilter, mode, researchService]
  );

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    loadOverview(ctrl.signal).catch(() => undefined);
    return () => ctrl.abort();
  }, [loadOverview]);

  useEffect(() => {
    if (!activeJob || !ACTIVE_JOB_STATUSES.has(activeJob.status)) {
      return;
    }
    const poll = async () => {
      try {
        const next = await researchService.getDeepInsightJobStatus(
          activeJob.id
        );
        setActiveJob(next);
        if (!ACTIVE_JOB_STATUSES.has(next.status)) {
          if (next.status === 'failed') {
            setErrorMsg(next.error || 'Deep Insight job failed.');
          } else {
            setStatusMsg(next.stageMessage);
            await loadOverview();
          }
          return;
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Job polling error.');
        return;
      }
      pollTimerRef.current = window.setTimeout(() => void poll(), 1600);
    };

    pollTimerRef.current = window.setTimeout(() => void poll(), 1200);
    return () => {
      if (pollTimerRef.current !== null) {
        window.clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [activeJob, loadOverview, researchService]);

  const handleRunAnalysis = async (forceReindex = false) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const job = await researchService.startDeepInsightJob({
        mode,
        canvasId: canvasFilter || undefined,
        forceReindex,
      });
      setActiveJob(job);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not start analysis job.'
      );
    }
  };

  const handleOpenEvidence = (docId: string, blockId: string) => {
    const cleanBlockId = blockId.split(':')[0];
    workbench.openDoc({
      docId,
      blockIds: cleanBlockId ? [cleanBlockId] : undefined,
    });
  };

  const handleChallenge = async (
    insight: DeepInsightDiscovery,
    action: 'challenge' | 'counter_evidence'
  ) => {
    setBusyAction(true);
    setErrorMsg(null);
    setSelectedInsight(insight);
    setChallengeRes(null);
    try {
      const res = await researchService.challengeDeepInsight(
        insight.id,
        action
      );
      setChallengeRes(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to analyze challenge.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveToCanvas = async (insight: DeepInsightDiscovery) => {
    setBusyAction(true);
    setErrorMsg(null);
    try {
      const res = await researchService.saveDeepInsightToCanvas(
        insight.id,
        canvasFilter || undefined
      );
      setStatusMsg('Saved insight card to canvas.');
      await loadOverview();
      workbench.openDoc(res.docId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not save insight to canvas.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleDismiss = async (insight: DeepInsightDiscovery) => {
    setBusyAction(true);
    try {
      await researchService.dismissDeepInsight(insight.id, true);
      if (selectedInsight?.id === insight.id) setSelectedInsight(null);
      await loadOverview();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not dismiss insight.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const activeModeMeta =
    DISCOVERY_MODES.find(m => m.mode === mode) ?? DISCOVERY_MODES[0];
  const isJobRunning = Boolean(
    activeJob && ACTIVE_JOB_STATUSES.has(activeJob.status)
  );
  const insights = overview?.insights ?? [];
  const hasCurrentCanvasInList = Boolean(
    defaultCanvasId &&
    (overview?.canvases ?? []).some(c => c.docId === defaultCanvasId)
  );

  return (
    <div className={styles.pageRoot}>
      <header className={styles.headerBar} data-compact={compact}>
        <div className={styles.headerTopRow}>
          <div className={styles.headerLeft}>
            <span className={styles.headerIconWrap}>
              <AiOutlineIcon style={{ fontSize: compact ? 14 : 16 }} />
            </span>
            <div style={{ minWidth: 0 }}>
              <h1
                className={styles.titleHeading}
                style={compact ? { fontSize: 13 } : undefined}
              >
                Deep Insight Engine
              </h1>
              {!compact ? (
                <div
                  style={{
                    fontSize: 11,
                    color: 'var(--affine-text-secondary-color)',
                  }}
                >
                  {activeModeMeta.description}
                </div>
              ) : null}
            </div>
          </div>

          <div className={styles.headerControlsRow}>
            <button
              type="button"
              className={styles.compactBtn}
              disabled={isJobRunning}
              onClick={() => void handleRunAnalysis(true)}
              title="Re-extract unchanged blocks as well"
            >
              Re-index All
            </button>

            <button
              type="button"
              className={styles.primaryBtn}
              disabled={isJobRunning}
              onClick={() => void handleRunAnalysis(false)}
            >
              {isJobRunning ? 'Reasoning...' : 'Run Deep Analysis'}
            </button>
          </div>
        </div>

        <div className={styles.headerControlsRow}>
          <select
            className={styles.selectControl}
            aria-label="Scope filter"
            value={canvasFilter}
            onChange={e => setCanvasFilter(e.target.value)}
            style={compact ? { fontSize: 11 } : undefined}
          >
            <option value="">All Accessible Canvases &amp; Notes</option>
            {defaultCanvasId && !hasCurrentCanvasInList ? (
              <option value={defaultCanvasId}>Current Document Only</option>
            ) : null}
            {(overview?.canvases ?? []).map(c => (
              <option key={c.docId} value={c.docId}>
                {c.docId === defaultCanvasId ? `${c.title} (Current)` : c.title}
              </option>
            ))}
          </select>

          <div className={styles.segmentedGroup} role="tablist">
            <button
              type="button"
              className={styles.segmentedItem}
              data-active={viewKind === 'insights'}
              onClick={() => setViewKind('insights')}
            >
              Insights ({insights.length})
            </button>
            <button
              type="button"
              className={styles.segmentedItem}
              data-active={viewKind === 'graph'}
              onClick={() => setViewKind('graph')}
            >
              Graph ({overview?.graph.units.length ?? 0})
            </button>
          </div>
        </div>
      </header>

      <nav
        className={styles.modeBar}
        data-compact={compact}
        aria-label="Discovery Modes"
      >
        {DISCOVERY_MODES.map(m => (
          <button
            key={m.mode}
            type="button"
            className={styles.modeTab}
            data-active={mode === m.mode}
            onClick={() => setMode(m.mode)}
          >
            {m.label}
          </button>
        ))}
      </nav>

      <div className={styles.contentBody}>
        <div className={styles.mainScroll} data-compact={compact}>
          {errorMsg ? (
            <div className={styles.errorBanner}>{errorMsg}</div>
          ) : null}

          {isJobRunning && activeJob ? (
            <div className={styles.progressCard}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 12,
                }}
              >
                <strong>
                  Background Job ({activeJob.status.replace(/_/g, ' ')})
                </strong>
                <span>{activeJob.progressPct}%</span>
              </div>
              <div className={styles.progressTrack}>
                <div
                  className={styles.progressFill}
                  style={{ width: `${activeJob.progressPct}%` }}
                />
              </div>
              <div style={{ fontSize: 11.5, opacity: 0.8 }}>
                {activeJob.stageMessage}
              </div>
            </div>
          ) : statusMsg ? (
            <div className={styles.progressCard} style={{ fontSize: 12 }}>
              {statusMsg}
            </div>
          ) : null}

          {viewKind === 'graph' && overview ? (
            <InsightGraphView
              units={overview.graph.units}
              edges={overview.graph.edges}
              onOpenUnitDoc={handleOpenEvidence}
            />
          ) : loading ? (
            <div className={styles.progressCard} style={{ fontSize: 13 }}>
              Loading extracted units, knowledge graph, and verified insights...
            </div>
          ) : insights.length === 0 ? (
            <div className={styles.progressCard} style={{ padding: 24 }}>
              <strong style={{ fontSize: 14 }}>
                No discoveries yet for {activeModeMeta.label}
              </strong>
              <p style={{ margin: '4px 0 0', fontSize: 12.5, opacity: 0.82 }}>
                Click <strong>Run Deep Analysis</strong> to extract atomic
                knowledge units across your accessible canvases, build logical
                relationships, run multi-hop reasoning, and verify candidate
                discoveries independently.
              </p>
            </div>
          ) : (
            <div className={styles.insightsGrid} data-compact={compact}>
              {insights.map(insight => (
                <InsightCard
                  key={insight.id}
                  insight={insight}
                  busyAction={busyAction}
                  onExplore={item => {
                    setSelectedInsight(item);
                    setChallengeRes(null);
                  }}
                  onViewEvidence={handleOpenEvidence}
                  onChallenge={item => void handleChallenge(item, 'challenge')}
                  onFindCounterEvidence={item =>
                    void handleChallenge(item, 'counter_evidence')
                  }
                  onSaveToCanvas={item => void handleSaveToCanvas(item)}
                  onInsertToDoc={
                    onInsertToActiveDoc
                      ? item =>
                          onInsertToActiveDoc(
                            item.title,
                            formatInsightForDocument(item)
                          )
                      : undefined
                  }
                  onDismiss={item => void handleDismiss(item)}
                />
              ))}
            </div>
          )}
        </div>

        <InsightDetailDrawer
          insight={selectedInsight}
          challengeResult={challengeRes}
          challenging={busyAction}
          compact={compact}
          onClose={() => setSelectedInsight(null)}
          onOpenEvidence={handleOpenEvidence}
          onChallenge={action => {
            if (selectedInsight) {
              handleChallenge(selectedInsight, action).catch(() => undefined);
            }
          }}
          onSaveToCanvas={() => {
            if (selectedInsight) {
              handleSaveToCanvas(selectedInsight).catch(() => undefined);
            }
          }}
          onInsertToDoc={
            onInsertToActiveDoc && selectedInsight
              ? () =>
                  onInsertToActiveDoc(
                    selectedInsight.title,
                    formatInsightForDocument(selectedInsight)
                  )
              : undefined
          }
        />
      </div>
    </div>
  );
};

export const DeepInsightsPage = () => (
  <>
    <ViewTitle title="Deep Insight Engine" />
    <ViewIcon icon="ai" />
    <ViewBody>
      <DeepInsightsPanel />
    </ViewBody>
  </>
);

export const Component = DeepInsightsPage;
