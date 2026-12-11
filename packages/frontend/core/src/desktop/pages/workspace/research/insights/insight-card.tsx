import type { DeepInsightDiscovery } from '@affine/core/modules/research';
import { useState } from 'react';

import * as styles from './insights.css';

export interface InsightCardProps {
  insight: DeepInsightDiscovery;
  busyAction?: boolean;
  onExplore: (insight: DeepInsightDiscovery) => void;
  onViewEvidence: (docId: string, blockId: string) => void;
  onChallenge: (insight: DeepInsightDiscovery) => void;
  onFindCounterEvidence: (insight: DeepInsightDiscovery) => void;
  onSaveToCanvas: (insight: DeepInsightDiscovery) => void;
  onInsertToDoc?: (insight: DeepInsightDiscovery) => void;
  onDismiss: (insight: DeepInsightDiscovery) => void;
}

export const InsightCard = ({
  insight,
  busyAction,
  onExplore,
  onViewEvidence,
  onChallenge,
  onFindCounterEvidence,
  onSaveToCanvas,
  onInsertToDoc,
  onDismiss,
}: InsightCardProps) => {
  const [showReasoning, setShowReasoning] = useState(false);

  const body = insight.discoveryBody;
  const firstEvidence = body.evidenceLocations?.[0];
  const uniqueDocTitles = Array.from(
    new Set((body.evidenceLocations ?? []).map(e => e.docTitle || e.docId))
  );

  const speculationMeta =
    insight.speculationLevel === 'supported'
      ? {
          bg: 'rgba(16, 185, 129, 0.14)',
          color: '#10b981',
          accent: '#10b981',
          label: 'Supported',
        }
      : insight.speculationLevel === 'reasoned_deduction'
        ? {
            bg: 'rgba(30, 150, 235, 0.14)',
            color: '#38bdf8',
            accent: '#1e96eb',
            label: 'Deduction',
          }
        : insight.speculationLevel === 'hypothesis'
          ? {
              bg: 'rgba(245, 158, 11, 0.15)',
              color: '#f59e0b',
              accent: '#f59e0b',
              label: 'Hypothesis',
            }
          : {
              bg: 'rgba(239, 68, 68, 0.15)',
              color: '#f87171',
              accent: '#ef4444',
              label: 'Speculative',
            };

  const confPct = Math.round(insight.confidenceScore * 100);
  const novPct = Math.round(insight.noveltyScore * 100);

  return (
    <article
      className={styles.insightCard}
      style={{ borderLeftColor: speculationMeta.accent }}
    >
      <div className={styles.badgeRow}>
        <span className={styles.categoryEyebrow}>
          {insight.category.replace(/_/g, ' ')}
        </span>
        <span
          className={styles.badge}
          style={{
            background: speculationMeta.bg,
            color: speculationMeta.color,
          }}
        >
          {speculationMeta.label}
        </span>
      </div>

      <h3
        style={{ margin: 0, fontSize: 13.5, lineHeight: 1.35, fontWeight: 700 }}
      >
        {insight.title}
      </h3>
      <p
        style={{
          margin: 0,
          fontSize: 12,
          lineHeight: 1.5,
          color: 'var(--affine-text-secondary-color)',
        }}
      >
        {insight.summary}
      </p>

      <div className={styles.meterRow}>
        <div
          className={styles.meterItem}
          title="Heuristic confidence estimate, not an objective probability"
        >
          <div className={styles.meterLabelRow}>
            <span>Confidence</span>
            <span>~{confPct}%</span>
          </div>
          <div className={styles.meterTrack}>
            <div
              style={{
                width: `${confPct}%`,
                height: '100%',
                background: speculationMeta.accent,
                borderRadius: 999,
              }}
            />
          </div>
        </div>
        <div
          className={styles.meterItem}
          title="Heuristic novelty & cross-domain synthesis score"
        >
          <div className={styles.meterLabelRow}>
            <span>Novelty</span>
            <span>~{novPct}%</span>
          </div>
          <div className={styles.meterTrack}>
            <div
              style={{
                width: `${novPct}%`,
                height: '100%',
                background: '#38bdf8',
                borderRadius: 999,
              }}
            />
          </div>
        </div>
      </div>

      {body.connectedConcepts?.length > 0 ? (
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {body.connectedConcepts.slice(0, 6).map((c, idx) => (
            <span key={idx} className={styles.chip}>
              {c}
            </span>
          ))}
        </div>
      ) : null}

      <div
        style={{
          fontSize: 11,
          color: 'var(--affine-text-secondary-color)',
        }}
      >
        <strong>Sources:</strong>{' '}
        {uniqueDocTitles.join(', ') || 'Workspace units'} ·{' '}
        <strong>Anchors:</strong> {body.evidenceLocations?.length ?? 0}
        {body.counterEvidence?.length
          ? ` · Counter-evidence: ${body.counterEvidence.length}`
          : ''}
      </div>

      {showReasoning && body.reasoningChain?.length > 0 ? (
        <div className={styles.reasoningTimeline}>
          <strong style={{ fontSize: 11 }}>Reasoning Chain</strong>
          {body.reasoningChain.map((step, i) => (
            <div key={i}>
              <strong>
                {i + 1}. [{step.kind.toUpperCase()}]
              </strong>{' '}
              {step.step}
            </div>
          ))}
        </div>
      ) : null}

      <div className={styles.cardFooter}>
        <button
          type="button"
          className={styles.primaryBtn}
          onClick={() => onExplore(insight)}
        >
          Explore Insight
        </button>
        {firstEvidence ? (
          <button
            type="button"
            className={styles.compactBtn}
            onClick={() =>
              onViewEvidence(firstEvidence.docId, firstEvidence.blockId)
            }
          >
            View Evidence
          </button>
        ) : null}
        <button
          type="button"
          className={styles.compactBtn}
          onClick={() => setShowReasoning(v => !v)}
        >
          {showReasoning ? 'Hide Reasoning' : 'Show Reasoning'}
        </button>
        <button
          type="button"
          className={styles.compactBtn}
          disabled={busyAction}
          onClick={() => onChallenge(insight)}
        >
          Challenge Insight
        </button>
        <button
          type="button"
          className={styles.compactBtn}
          disabled={busyAction}
          onClick={() => onFindCounterEvidence(insight)}
        >
          Find Counter-Evidence
        </button>
        {onInsertToDoc ? (
          <button
            type="button"
            className={styles.compactBtn}
            disabled={busyAction}
            onClick={() => onInsertToDoc(insight)}
          >
            Insert to Doc
          </button>
        ) : null}
        <button
          type="button"
          className={styles.compactBtn}
          disabled={busyAction}
          onClick={() => onSaveToCanvas(insight)}
        >
          {insight.savedToDocId ? 'Saved ✓' : 'Save to Canvas'}
        </button>
        <button
          type="button"
          className={styles.compactBtn}
          onClick={() => onDismiss(insight)}
        >
          Dismiss
        </button>
      </div>
    </article>
  );
};
