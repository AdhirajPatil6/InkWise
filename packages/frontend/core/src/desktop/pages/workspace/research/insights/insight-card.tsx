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

  const speculationBadge =
    insight.speculationLevel === 'supported'
      ? { bg: 'rgba(16, 185, 129, 0.14)', color: '#047857', label: 'Supported' }
      : insight.speculationLevel === 'reasoned_deduction'
        ? {
            bg: 'rgba(59, 130, 246, 0.14)',
            color: '#1d4ed8',
            label: 'Deduction',
          }
        : insight.speculationLevel === 'hypothesis'
          ? {
              bg: 'rgba(245, 158, 11, 0.16)',
              color: '#b45309',
              label: 'Hypothesis',
            }
          : {
              bg: 'rgba(239, 68, 68, 0.14)',
              color: '#dc2626',
              label: 'Speculative',
            };

  return (
    <article className={styles.insightCard}>
      <div className={styles.badgeRow}>
        <span
          className={styles.badge}
          style={{
            background: 'rgba(124, 58, 237, 0.14)',
            color: '#6d28d9',
            textTransform: 'uppercase',
          }}
        >
          {insight.category.replace(/_/g, ' ')}
        </span>
        <span
          className={styles.badge}
          style={{
            background: speculationBadge.bg,
            color: speculationBadge.color,
          }}
        >
          {speculationBadge.label}
        </span>
        <span
          className={styles.badge}
          style={{ background: 'rgba(15, 23, 42, 0.08)', color: 'inherit' }}
          title="Heuristic estimate, not an objective probability"
        >
          Confidence ~{Math.round(insight.confidenceScore * 100)}%
        </span>
        <span
          className={styles.badge}
          style={{ background: 'rgba(14, 165, 233, 0.14)', color: '#0369a1' }}
          title="Heuristic novelty & cross-domain score"
        >
          Novelty ~{Math.round(insight.noveltyScore * 100)}%
        </span>
      </div>

      <h3 style={{ margin: 0, fontSize: 15, lineHeight: 1.35 }}>
        {insight.title}
      </h3>
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, opacity: 0.9 }}>
        {insight.summary}
      </p>

      {body.connectedConcepts?.length > 0 ? (
        <div className={styles.badgeRow}>
          {body.connectedConcepts.slice(0, 6).map((c, idx) => (
            <span key={idx} className={styles.chip}>
              {c}
            </span>
          ))}
        </div>
      ) : null}

      <div style={{ fontSize: 11.5, opacity: 0.8 }}>
        <strong>Supporting Notes:</strong>{' '}
        {uniqueDocTitles.join(', ') || 'Workspace units'} ·{' '}
        <strong>Evidence Anchors:</strong> {body.evidenceLocations?.length ?? 0}
        {body.counterEvidence?.length
          ? ` · Counter-evidence: ${body.counterEvidence.length}`
          : ''}
      </div>

      {showReasoning && body.reasoningChain?.length > 0 ? (
        <div className={styles.subCard}>
          <strong>Reasoning Chain</strong>
          {body.reasoningChain.map((step, i) => (
            <div key={i} style={{ lineHeight: 1.4 }}>
              <strong>
                {i + 1}. [{step.kind.toUpperCase()}]
              </strong>{' '}
              {step.step}
            </div>
          ))}
        </div>
      ) : null}

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
        <button
          type="button"
          className={styles.primaryBtn}
          style={{ padding: '4px 10px', fontSize: 11 }}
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
