import {
  type DevilAdvocateAnalysis,
  type DevilAdvocateSelectionAnchor,
  type DevilAdvocateStrength,
} from '@affine/core/modules/research';
import {
  ArrowDownSmallIcon,
  ArrowRightSmallIcon,
  CloseIcon,
  CopyIcon,
  DoneIcon,
  ExplainIcon,
  WarningIcon,
} from '@blocksuite/icons/rc';
import { useState } from 'react';

import * as styles from './page-mode-research.css';

export interface DevilAdvocateDrawerProps {
  open: boolean;
  anchor: DevilAdvocateSelectionAnchor | null;
  loading: boolean;
  error: string | null;
  analysis: DevilAdvocateAnalysis | null;
  onClose: () => void;
  onRetry: () => void;
  onReplaceSelection: (improvedText: string) => void;
}

type SectionKey =
  | 'assessment'
  | 'weaknesses'
  | 'assumptions'
  | 'counterarguments'
  | 'evidence'
  | 'directions'
  | 'stronger';

const STRENGTH_COLOR: Record<
  DevilAdvocateStrength,
  { bg: string; border: string }
> = {
  Strong: {
    bg: 'rgba(16, 185, 129, 0.16)',
    border: 'rgba(16, 185, 129, 0.45)',
  },
  Moderate: {
    bg: 'rgba(245, 158, 11, 0.16)',
    border: 'rgba(245, 158, 11, 0.45)',
  },
  Weak: {
    bg: 'rgba(239, 68, 68, 0.16)',
    border: 'rgba(239, 68, 68, 0.45)',
  },
  'Not an Argument': {
    bg: 'rgba(148, 163, 184, 0.16)',
    border: 'rgba(148, 163, 184, 0.4)',
  },
};

export const DevilAdvocateDrawer = ({
  open,
  anchor,
  loading,
  error,
  analysis,
  onClose,
  onRetry,
  onReplaceSelection,
}: DevilAdvocateDrawerProps) => {
  const [collapsed, setCollapsed] = useState<Set<SectionKey>>(() => new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);

  if (!open) return null;

  const toggleSection = (key: SectionKey) => {
    setCollapsed(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId(cur => (cur === id ? null : cur));
      }, 1600);
    } catch {
      // Clipboard write unavailable
    }
  };

  const wordCount = anchor?.selectedText
    ? anchor.selectedText.trim().split(/\s+/).filter(Boolean).length
    : 0;

  return (
    <aside
      className={styles.daDrawer}
      role="dialog"
      aria-label="AI Devil's Advocate Analysis"
    >
      <div className={styles.daHeader}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <ExplainIcon style={{ fontSize: 17 }} />
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 700 }}>
              AI Devil’s Advocate
            </div>
            <div className={styles.mutedText} style={{ fontSize: 11 }}>
              Critical Reasoning Analysis ({wordCount} words)
            </div>
          </div>
        </div>
        <button
          type="button"
          className={styles.ribbonCollapseBtn}
          aria-label="Close Devil's Advocate panel"
          onClick={onClose}
        >
          <CloseIcon style={{ fontSize: 16 }} />
        </button>
      </div>

      <div className={styles.daBody}>
        {/* Selected Passage */}
        {anchor?.selectedText ? (
          <div className={styles.daQuoteCard}>{anchor.selectedText}</div>
        ) : (
          <div className={styles.badgeWarning}>
            Select a sentence, paragraph, or passage inside the editor first.
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className={styles.daSectionCard} aria-busy="true">
            <div style={{ fontSize: 12.5, fontWeight: 600 }}>
              Evaluating claims, assumptions, and counterarguments...
            </div>
            <div className={styles.daSkeletonLine} style={{ width: '92%' }} />
            <div className={styles.daSkeletonLine} style={{ width: '78%' }} />
            <div className={styles.daSkeletonLine} style={{ width: '85%' }} />
            <div className={styles.daSkeletonLine} style={{ width: '64%' }} />
          </div>
        ) : null}

        {/* Error State */}
        {!loading && error ? (
          <div className={styles.daSectionCard}>
            <div className={styles.badgeWarning}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontWeight: 600,
                  marginBottom: 4,
                }}
              >
                <WarningIcon style={{ fontSize: 14 }} /> Analysis Error
              </div>
              <div>{error}</div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={styles.primaryBtn}
                onClick={onRetry}
              >
                Retry Analysis
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={onClose}
              >
                Close
              </button>
            </div>
          </div>
        ) : null}

        {/* Structured Analysis Results */}
        {!loading && !error && analysis ? (
          <>
            {/* 1. Overall Assessment */}
            <div className={styles.daSectionCard}>
              <button
                type="button"
                className={styles.daSectionHeader}
                onClick={() => toggleSection('assessment')}
              >
                <span>
                  {collapsed.has('assessment') ? (
                    <ArrowRightSmallIcon />
                  ) : (
                    <ArrowDownSmallIcon />
                  )}{' '}
                  1. Overall Assessment
                </span>
                <span
                  style={{
                    fontSize: 11,
                    padding: '2px 8px',
                    borderRadius: 999,
                    backgroundColor:
                      STRENGTH_COLOR[analysis.overall_assessment.strength].bg,
                    border: `1px solid ${STRENGTH_COLOR[analysis.overall_assessment.strength].border}`,
                  }}
                >
                  {analysis.overall_assessment.strength}
                </span>
              </button>
              {!collapsed.has('assessment') ? (
                <div style={{ fontSize: 12.5, lineHeight: 1.5 }}>
                  {analysis.overall_assessment.summary}
                </div>
              ) : null}
            </div>

            {/* 2. Weaknesses */}
            <div className={styles.daSectionCard}>
              <button
                type="button"
                className={styles.daSectionHeader}
                onClick={() => toggleSection('weaknesses')}
              >
                <span>
                  {collapsed.has('weaknesses') ? (
                    <ArrowRightSmallIcon />
                  ) : (
                    <ArrowDownSmallIcon />
                  )}{' '}
                  2. Weaknesses ({analysis.weaknesses.length})
                </span>
              </button>
              {!collapsed.has('weaknesses') ? (
                analysis.weaknesses.length === 0 ? (
                  <div className={styles.mutedText}>
                    No significant logical weaknesses flagged.
                  </div>
                ) : (
                  analysis.weaknesses.map((w, i) => (
                    <div key={i} className={styles.daItemCard}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontWeight: 600,
                        }}
                      >
                        <span>{w.type}</span>
                        <span className={styles.mutedText}>
                          Severity: {w.severity}
                        </span>
                      </div>
                      <div>{w.description}</div>
                    </div>
                  ))
                )
              ) : null}
            </div>

            {/* 3. Hidden Assumptions */}
            <div className={styles.daSectionCard}>
              <button
                type="button"
                className={styles.daSectionHeader}
                onClick={() => toggleSection('assumptions')}
              >
                <span>
                  {collapsed.has('assumptions') ? (
                    <ArrowRightSmallIcon />
                  ) : (
                    <ArrowDownSmallIcon />
                  )}{' '}
                  3. Hidden Assumptions ({analysis.hidden_assumptions.length})
                </span>
              </button>
              {!collapsed.has('assumptions') ? (
                analysis.hidden_assumptions.length === 0 ? (
                  <div className={styles.mutedText}>
                    No implicit assumptions identified.
                  </div>
                ) : (
                  analysis.hidden_assumptions.map((a, i) => (
                    <div key={i} className={styles.daItemCard}>
                      <div style={{ fontWeight: 600 }}>{a.assumption}</div>
                      <div className={styles.mutedText}>{a.explanation}</div>
                    </div>
                  ))
                )
              ) : null}
            </div>

            {/* 4. Counterarguments */}
            <div className={styles.daSectionCard}>
              <button
                type="button"
                className={styles.daSectionHeader}
                onClick={() => toggleSection('counterarguments')}
              >
                <span>
                  {collapsed.has('counterarguments') ? (
                    <ArrowRightSmallIcon />
                  ) : (
                    <ArrowDownSmallIcon />
                  )}{' '}
                  4. Counterarguments ({analysis.counterarguments.length})
                </span>
              </button>
              {!collapsed.has('counterarguments') ? (
                analysis.counterarguments.length === 0 ? (
                  <div className={styles.mutedText}>
                    No opposing perspectives generated.
                  </div>
                ) : (
                  analysis.counterarguments.map((c, i) => {
                    const copyKey = `counter-${i}`;
                    const copyText = `${c.argument}\n${c.reasoning}`;
                    return (
                      <div key={i} className={styles.daItemCard}>
                        <div style={{ fontWeight: 600 }}>{c.argument}</div>
                        <div className={styles.mutedText}>{c.reasoning}</div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'flex-end',
                          }}
                        >
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            style={{ padding: '3px 8px', fontSize: 11.5 }}
                            onClick={() => void handleCopy(copyKey, copyText)}
                          >
                            {copiedId === copyKey ? (
                              <>
                                <DoneIcon /> Copied
                              </>
                            ) : (
                              <>
                                <CopyIcon /> Copy
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )
              ) : null}
            </div>

            {/* 5. Missing Evidence */}
            <div className={styles.daSectionCard}>
              <button
                type="button"
                className={styles.daSectionHeader}
                onClick={() => toggleSection('evidence')}
              >
                <span>
                  {collapsed.has('evidence') ? (
                    <ArrowRightSmallIcon />
                  ) : (
                    <ArrowDownSmallIcon />
                  )}{' '}
                  5. Missing Evidence ({analysis.missing_evidence.length})
                </span>
              </button>
              {!collapsed.has('evidence') ? (
                analysis.missing_evidence.length === 0 ? (
                  <div className={styles.mutedText}>
                    No missing evidence noted.
                  </div>
                ) : (
                  analysis.missing_evidence.map((e, i) => (
                    <div key={i} className={styles.daItemCard}>
                      <div style={{ fontWeight: 600 }}>{e.evidence_needed}</div>
                      <div className={styles.mutedText}>{e.reason}</div>
                    </div>
                  ))
                )
              ) : null}
            </div>

            {/* 6. Research Directions */}
            <div className={styles.daSectionCard}>
              <button
                type="button"
                className={styles.daSectionHeader}
                onClick={() => toggleSection('directions')}
              >
                <span>
                  {collapsed.has('directions') ? (
                    <ArrowRightSmallIcon />
                  ) : (
                    <ArrowDownSmallIcon />
                  )}{' '}
                  6. Research Directions ({analysis.research_directions.length})
                </span>
              </button>
              {!collapsed.has('directions') ? (
                analysis.research_directions.length === 0 ? (
                  <div className={styles.mutedText}>
                    No follow-up directions suggested.
                  </div>
                ) : (
                  analysis.research_directions.map((d, i) => (
                    <div key={i} className={styles.daItemCard}>
                      <div style={{ fontWeight: 600 }}>{d.question}</div>
                      {d.keywords.length > 0 ? (
                        <div className={styles.daChipRow}>
                          {d.keywords.map((kw, kIdx) => (
                            <span key={kIdx} className={styles.daKeywordChip}>
                              {kw}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))
                )
              ) : null}
            </div>

            {/* 7. Stronger Version */}
            <div className={styles.daSectionCard}>
              <button
                type="button"
                className={styles.daSectionHeader}
                onClick={() => toggleSection('stronger')}
              >
                <span>
                  {collapsed.has('stronger') ? (
                    <ArrowRightSmallIcon />
                  ) : (
                    <ArrowDownSmallIcon />
                  )}{' '}
                  7. Stronger Version
                </span>
              </button>
              {!collapsed.has('stronger') && analysis.improved_argument ? (
                <>
                  <div className={styles.daItemCard}>
                    {analysis.improved_argument}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() =>
                        void handleCopy('improved', analysis.improved_argument)
                      }
                    >
                      {copiedId === 'improved' ? (
                        <>
                          <DoneIcon /> Copied
                        </>
                      ) : (
                        <>
                          <CopyIcon /> Copy Stronger Version
                        </>
                      )}
                    </button>
                    {!confirmReplace ? (
                      <button
                        type="button"
                        className={styles.primaryBtn}
                        onClick={() => setConfirmReplace(true)}
                      >
                        Replace Selected Text
                      </button>
                    ) : null}
                  </div>
                  {confirmReplace ? (
                    <div className={styles.badgeWarning}>
                      <div style={{ marginBottom: 6 }}>
                        Replace your originally selected text in the document
                        with this stronger version? (Undoable with Cmd/Ctrl+Z)
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className={styles.primaryBtn}
                          onClick={() => {
                            onReplaceSelection(analysis.improved_argument);
                            setConfirmReplace(false);
                          }}
                        >
                          Confirm Replace
                        </button>
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => setConfirmReplace(false)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
    </aside>
  );
};
