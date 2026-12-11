import type {
  DeepInsightChallengeResponse,
  DeepInsightDiscovery,
} from '@affine/core/modules/research';
import { CloseIcon } from '@blocksuite/icons/rc';

import * as styles from './insights.css';

export interface InsightDetailDrawerProps {
  insight: DeepInsightDiscovery | null;
  challengeResult: DeepInsightChallengeResponse | null;
  challenging: boolean;
  compact?: boolean;
  onClose: () => void;
  onOpenEvidence: (docId: string, blockId: string) => void;
  onChallenge: (action: 'challenge' | 'counter_evidence') => void;
  onSaveToCanvas: () => void;
  onInsertToDoc?: () => void;
}

export const InsightDetailDrawer = ({
  insight,
  challengeResult,
  challenging,
  compact = false,
  onClose,
  onOpenEvidence,
  onChallenge,
  onSaveToCanvas,
  onInsertToDoc,
}: InsightDetailDrawerProps) => {
  if (!insight) return null;
  const body = insight.discoveryBody;
  const ver = insight.verificationReport;

  return (
    <aside
      className={styles.detailDrawer}
      data-compact={compact}
      aria-label="Insight Reasoning Detail"
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 14px',
          background: 'var(--affine-background-secondary-color)',
          borderBottom: '1px solid var(--affine-border-color)',
        }}
      >
        <strong style={{ fontSize: 13, letterSpacing: '-0.01em' }}>
          Reasoning &amp; Verification Detail
        </strong>
        <button type="button" className={styles.compactBtn} onClick={onClose}>
          <CloseIcon /> Close
        </button>
      </div>

      <div className={styles.drawerScroll}>
        <div>
          <h3 style={{ margin: '0 0 6px', fontSize: 15 }}>{insight.title}</h3>
          <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5 }}>
            {insight.summary}
          </p>
        </div>

        <div className={styles.subCard}>
          <strong>Independent Verification Audit</strong>
          <div>
            Status: <strong>{ver.verdict}</strong> · Evidence Supported:{' '}
            {ver.evidenceSupported ? 'Yes' : 'No'} · Logically Coherent:{' '}
            {ver.reasoningCoherent ? 'Yes' : 'No'} · Novel (Non-Restatement):{' '}
            {!ver.isMereRestatement ? 'Yes' : 'No'}
          </div>
          {ver.reviewerNotes ? (
            <div style={{ opacity: 0.85 }}>{ver.reviewerNotes}</div>
          ) : null}
          {ver.contradictionNotes ? (
            <div style={{ color: '#e11d48' }}>
              Contradiction Note: {ver.contradictionNotes}
            </div>
          ) : null}
        </div>

        <div className={styles.subCard}>
          <strong>Step-by-Step Reasoning Chain</strong>
          {body.reasoningChain.map((step, i) => (
            <div key={i} style={{ lineHeight: 1.45 }}>
              <strong>
                {i + 1}. [{step.kind.toUpperCase()}]
              </strong>{' '}
              {step.step}
            </div>
          ))}
        </div>

        <div className={styles.subCard}>
          <strong>Traceable Evidence Locations</strong>
          {body.evidenceLocations.map((ev, i) => (
            <div
              key={i}
              style={{
                padding: 8,
                borderRadius: 6,
                border: '1px solid rgba(148, 163, 184, 0.25)',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <strong>
                  [{ev.unitType}] {ev.docTitle ?? ev.docId}
                </strong>
                <button
                  type="button"
                  className={styles.compactBtn}
                  onClick={() => onOpenEvidence(ev.docId, ev.blockId)}
                >
                  Open Source
                </button>
              </div>
              <div style={{ fontSize: 11.5, opacity: 0.88 }}>
                “{ev.excerpt}”
              </div>
            </div>
          ))}
        </div>

        {body.underlyingAssumptions?.length ? (
          <div className={styles.subCard}>
            <strong>Underlying Assumptions to Verify</strong>
            {body.underlyingAssumptions.map((a, i) => (
              <div key={i}>• {a}</div>
            ))}
          </div>
        ) : null}

        {body.counterEvidence?.length ? (
          <div className={styles.subCard}>
            <strong>Counter-Evidence & Tensions</strong>
            {body.counterEvidence.map((c, i) => (
              <div key={i}>• {c}</div>
            ))}
          </div>
        ) : null}

        {body.missingInformation?.length ||
        body.investigationSuggestions?.length ? (
          <div className={styles.subCard}>
            <strong>Missing Info & Investigation Steps</strong>
            {body.missingInformation.map((m, i) => (
              <div key={`m-${i}`}>Missing: {m}</div>
            ))}
            {body.investigationSuggestions.map((s, i) => (
              <div key={`s-${i}`}>Test: {s}</div>
            ))}
          </div>
        ) : null}

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={styles.compactBtn}
            disabled={challenging}
            onClick={() => onChallenge('challenge')}
          >
            {challenging ? 'Challenging...' : 'Challenge Insight'}
          </button>
          <button
            type="button"
            className={styles.compactBtn}
            disabled={challenging}
            onClick={() => onChallenge('counter_evidence')}
          >
            Find Counter-Evidence
          </button>
          {onInsertToDoc ? (
            <button
              type="button"
              className={styles.compactBtn}
              onClick={onInsertToDoc}
            >
              Insert into Document
            </button>
          ) : null}
          <button
            type="button"
            className={styles.primaryBtn}
            style={{ padding: '4px 10px', fontSize: 11 }}
            onClick={onSaveToCanvas}
          >
            Save to Canvas
          </button>
        </div>

        {challengeResult ? (
          <div className={styles.subCard}>
            <strong>
              {challengeResult.action === 'counter_evidence'
                ? 'Counter-Evidence Findings'
                : 'Insight Stress-Test Critique'}
            </strong>
            <div>{challengeResult.analysis.critique_summary}</div>
            {challengeResult.analysis.counterarguments.map((arg, i) => (
              <div key={i}>• {arg}</div>
            ))}
          </div>
        ) : null}
      </div>
    </aside>
  );
};
