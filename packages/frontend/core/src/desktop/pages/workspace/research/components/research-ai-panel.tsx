import {
  type ResearchAssistantMode,
  type ResearchAssistantResponse,
  ResearchService,
} from '@affine/core/modules/research';
import { AiOutlineIcon } from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import { useEffect, useState } from 'react';

import * as styles from '../research.css';

const MODES: Array<{
  id: ResearchAssistantMode;
  label: string;
  hint: string;
}> = [
  {
    id: 'research_assistant',
    label: '1. Research Assistant',
    hint: 'Topics, concepts, research questions, methodologies & gaps',
  },
  {
    id: 'literature_review',
    label: '2. Literature Review',
    hint: 'Compare multiple papers, conflicting findings & limitations',
  },
  {
    id: 'academic_writing',
    label: '3. Academic Writing',
    hint: 'Outlines, section structures, academic prose & logical flow',
  },
  {
    id: 'paper_analysis',
    label: '4. Paper Analysis',
    hint: 'Extract Problem, Objectives, Method, Dataset, Algorithms, Results, Limitations & Future Scope',
  },
  {
    id: 'citation_assistant',
    label: '5. Citation Assistant',
    hint: 'Suggest verified citeKeys, audit uncited references & completeness',
  },
];

export const ResearchAiAssistantModal = ({
  open,
  onClose,
  initialMode = 'research_assistant',
  projectId,
  paperId,
  documentId,
  selectedText,
}: {
  open: boolean;
  onClose: () => void;
  initialMode?: ResearchAssistantMode;
  projectId?: string;
  paperId?: string;
  documentId?: string;
  selectedText?: string;
}) => {
  const researchService = useService(ResearchService);
  const papers = useLiveData(researchService.papers$);

  const [mode, setMode] = useState<ResearchAssistantMode>(initialMode);
  const [targetPaperId, setTargetPaperId] = useState(paperId ?? '');
  const [prompt, setPrompt] = useState('');
  const [result, setResult] = useState<ResearchAssistantResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setTargetPaperId(paperId ?? '');
    if (papers.length === 0) {
      researchService.listPapers().catch(() => undefined);
    }
  }, [initialMode, open, paperId, papers.length, researchService]);

  if (!open) return null;

  const activeModeInfo = MODES.find(m => m.id === mode);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !prompt.trim() &&
      mode !== 'paper_analysis' &&
      mode !== 'citation_assistant'
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const resp = await researchService.askResearchAi({
        mode,
        prompt:
          prompt.trim() ||
          (mode === 'paper_analysis'
            ? 'Analyze paper structure'
            : 'Check citations & bibliography completeness'),
        projectId,
        paperId: targetPaperId || paperId || undefined,
        documentId,
        selectedText,
      });
      setResult(resp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Research AI query failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.modalBackdrop} onClick={onClose}>
      <div
        className={styles.modalCard}
        style={{ maxWidth: 820 }}
        onClick={e => e.stopPropagation()}
      >
        <div className={styles.panelHeader}>
          <div className={styles.headerTitleGroup}>
            <AiOutlineIcon />
            <span>InkWise Research AI Assistant (5 Contextual Modes)</span>
          </div>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={onClose}
          >
            Close
          </button>
        </div>

        <div className={styles.quickActionsRow}>
          {MODES.map(m => (
            <button
              key={m.id}
              type="button"
              className={
                mode === m.id ? styles.primaryBtn : styles.secondaryBtn
              }
              onClick={() => setMode(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>

        {activeModeInfo ? (
          <div className={styles.rowMeta}>{activeModeInfo.hint}</div>
        ) : null}

        <form onSubmit={e => void handleSubmit(e)} className={styles.listStack}>
          {mode === 'paper_analysis' || papers.length > 0 ? (
            <label className={styles.formField}>
              Focus Paper (optional for library-wide queries, required for Paper
              Analysis)
              <select
                className={styles.inputControl}
                value={targetPaperId || paperId || ''}
                onChange={e => setTargetPaperId(e.target.value)}
              >
                <option value="">All workspace / project papers</option>
                {papers.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <textarea
            className={styles.textareaControl}
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            placeholder={
              mode === 'paper_analysis'
                ? 'Click Run Assistant to extract all 9 structured dimensions from the selected paper...'
                : 'Ask grounded research questions, request literature comparisons, outline help, or citation audits...'
            }
          />

          <div className={styles.quickActionsRow}>
            <button type="submit" className={styles.primaryBtn} disabled={busy}>
              {busy ? 'Analyzing Workspace Sources...' : 'Run Assistant'}
            </button>
            <span className={styles.badge}>
              Zero citation fabrication · Provenance separated
            </span>
          </div>
        </form>

        {error ? <div className={styles.emptyBox}>{error}</div> : null}

        {result ? (
          <div className={styles.listStack}>
            <div className={styles.panelCard}>
              <div className={styles.panelHeader}>
                <strong style={{ fontSize: 13 }}>
                  Response ({result.mode})
                </strong>
                <span className={styles.badgePrimary}>{result.modelId}</span>
              </div>
              <div style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>
                {result.answer}
              </div>
            </div>

            {result.paperAnalysis ? (
              <div className={styles.panelCard}>
                <strong style={{ fontSize: 13 }}>
                  Structured Paper Analysis (Saved to Library)
                </strong>
                <div className={styles.twoColumnGrid}>
                  {Object.entries(
                    result.paperAnalysis as Record<string, unknown>
                  )
                    .filter(([k]) => !['analyzedAt', 'modelId'].includes(k))
                    .map(([k, val]) => (
                      <div key={k} style={{ fontSize: 12 }}>
                        <strong style={{ textTransform: 'capitalize' }}>
                          {k.replace(/([A-Z])/g, ' $1')}:
                        </strong>{' '}
                        {Array.isArray(val)
                          ? val.join('; ')
                          : String(val ?? '')}
                      </div>
                    ))}
                </div>
              </div>
            ) : null}

            {Array.isArray(result.citationRecommendations) &&
            result.citationRecommendations.length > 0 ? (
              <div className={styles.panelCard}>
                <strong style={{ fontSize: 13 }}>
                  Recommended Verified Citations
                </strong>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {(result.citationRecommendations as unknown as unknown[]).map(
                    (rec, idx) => (
                      <li key={idx} style={{ fontSize: 12 }}>
                        {typeof rec === 'string'
                          ? rec
                          : typeof rec === 'object' && rec !== null
                            ? JSON.stringify(rec)
                            : String(rec)}
                      </li>
                    )
                  )}
                </ul>
              </div>
            ) : null}

            <div className={styles.twoColumnGrid}>
              <div className={styles.panelCard}>
                <strong style={{ fontSize: 13 }}>
                  Verified Sources Referenced (
                  {Array.isArray(result.verifiedSources)
                    ? (result.verifiedSources as unknown as any[]).length
                    : 0}
                  )
                </strong>
                {(Array.isArray(result.verifiedSources)
                  ? (result.verifiedSources as unknown as any[])
                  : []
                ).map((src, i) => (
                  <div
                    key={i}
                    className={styles.panelCard}
                    style={{ padding: 8 }}
                  >
                    <div className={styles.rowTitle}>
                      [{src.sourceType}] {src.title}
                      {src.year ? ` (${src.year})` : ''}
                    </div>
                    {src.doi ? (
                      <div className={styles.rowMeta}>DOI: {src.doi}</div>
                    ) : null}
                    <div
                      className={styles.rowMeta}
                      style={{ whiteSpace: 'normal' }}
                    >
                      {src.excerpt}
                    </div>
                  </div>
                ))}
              </div>

              <div className={styles.panelCard}>
                <strong style={{ fontSize: 13 }}>
                  AI Suggestions (Clearly Marked)
                </strong>
                {result.aiSuggestions.length === 0 ? (
                  <div className={styles.rowMeta}>
                    No additional suggestions.
                  </div>
                ) : (
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {result.aiSuggestions.map((s, idx) => (
                      <li key={idx} style={{ fontSize: 12 }}>
                        {s}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
