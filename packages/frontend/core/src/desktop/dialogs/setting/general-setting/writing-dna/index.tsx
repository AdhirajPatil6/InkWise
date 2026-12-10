import { Switch } from '@affine/component';
import {
  SettingHeader,
  SettingRow,
  SettingWrapper,
} from '@affine/component/setting-components';
import {
  type WritingDnaProfileDto,
  WritingDnaService,
} from '@affine/core/modules/writing-dna';
import { useLiveData, useService } from '@toeverything/infra';
import { useEffect, useMemo, useState } from 'react';

import * as styles from './style.css';

const FEATURE_LABELS: Array<{ key: string; label: string }> = [
  { key: 'chatbot', label: 'AI Chatbot' },
  { key: 'inlineAi', label: 'Inline Writing & Continuation' },
  { key: 'writingAssistant', label: 'Academic Writing Assistant' },
  { key: 'rewriting', label: 'Text Rewriting' },
  { key: 'grammar', label: 'Minimal Grammar Correction' },
  { key: 'summarization', label: 'Summaries' },
  { key: 'explanation', label: 'Concept Explanations' },
  { key: 'canvasAi', label: 'Canvas-Aware AI' },
  { key: 'devilAdvocate', label: 'AI Devil’s Advocate' },
  { key: 'documentArchitect', label: 'AI Document Architect' },
];

function describeSentenceRhythm(profile: WritingDnaProfileDto): string {
  const s = profile.structureDna;
  const lenText =
    s.lengthPreference === 'short_punchy'
      ? `Crisp, short sentences (~${s.avgSentenceLength} words)`
      : s.lengthPreference === 'long_analytical'
        ? `Detailed, multi-clause sentences (~${s.avgSentenceLength} words)`
        : `Balanced sentences (~${s.avgSentenceLength} words)`;
  const orgText =
    s.organizationStyle === 'structured_headings'
      ? 'organized with headings & bullet points'
      : s.organizationStyle === 'continuous_narrative'
        ? 'written in continuous narrative paragraphs'
        : 'blending paragraphs and structured lists';
  return `${lenText}, ${orgText}.`;
}

export const WritingDnaSettings = () => {
  const dnaService = useService(WritingDnaService);
  const overview = useLiveData(dnaService.overview$);
  const loading = useLiveData(dnaService.loading$);
  const error = useLiveData(dnaService.error$);

  const [selectedContext, setSelectedContext] = useState('academic_writing');
  const [sampleText, setSampleText] = useState('');
  const [sampleSourceType, setSampleSourceType] = useState<
    'manual_sample' | 'external_opt_in'
  >('manual_sample');
  const [customKey, setCustomKey] = useState('');
  const [customLabel, setCustomLabel] = useState('');
  const [excludedDocInput, setExcludedDocInput] = useState('');
  const [avoidedInput, setAvoidedInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    void dnaService.refreshOverview().catch(() => undefined);
  }, [dnaService]);

  const contextOptions = useMemo(() => {
    const builtins = overview?.builtinContexts ?? [];
    const customProfiles = (overview?.profiles ?? []).filter(p => p.isCustom);
    return [
      ...builtins,
      ...customProfiles.map(p => ({
        contextKey: p.contextKey,
        label: p.label,
      })),
    ];
  }, [overview?.builtinContexts, overview?.profiles]);

  const activeProfile = useMemo(
    () =>
      overview?.profiles.find(p => p.contextKey === selectedContext) ?? null,
    [overview?.profiles, selectedContext]
  );

  const pref = overview?.preference;
  const readiness = overview?.readiness;
  const activeWorkspaceId = dnaService.activeWorkspaceId;

  const runAction = async (fn: () => Promise<void>, okMessage?: string) => {
    setBusy(true);
    setStatusMsg(null);
    try {
      await fn();
      if (okMessage) setStatusMsg(okMessage);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SettingHeader
        title="Personal Writing DNA"
        subtitle="Continuously adapts InkWise AI responses to match your natural voice, vocabulary, sentence rhythm, and explanation preferences across contexts."
      />

      {error ? (
        <div className={styles.card} style={{ color: '#ef4444' }}>
          {error}
        </div>
      ) : null}
      {statusMsg ? <div className={styles.card}>{statusMsg}</div> : null}

      <SettingWrapper title="Learning Status & Controls">
        <div className={styles.card}>
          <div
            className={styles.rowWrap}
            style={{ justifyContent: 'space-between' }}
          >
            <div>
              <strong style={{ fontSize: 13 }}>
                {readiness?.ready
                  ? `Active (${readiness.readyProfileCount} contextual profile${readiness.readyProfileCount === 1 ? '' : 's'} ready)`
                  : 'Gathering Your Writing Baseline'}
              </strong>
              <div style={{ fontSize: 12, opacity: 0.78 }}>
                {readiness
                  ? `${readiness.totalSamples} verified samples (${readiness.totalWords} words). Requires at least ${readiness.minSamplesRequired} samples & ${readiness.minWordsRequired} words per context before adapting.`
                  : loading
                    ? 'Loading Writing DNA status...'
                    : 'Start writing or add writing samples below.'}
              </div>
            </div>
            {activeWorkspaceId ? (
              <button
                type="button"
                className={styles.primaryBtn}
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    const res =
                      await dnaService.analyzeWorkspace(activeWorkspaceId);
                    setStatusMsg(
                      `Scanned ${res.processed} workspace notes and learned ${res.learned} new original sample(s).`
                    );
                  })
                }
              >
                Scan My Workspace Notes
              </button>
            ) : null}
          </div>
        </div>

        <SettingRow
          name="Enable Personal Writing DNA"
          desc="Apply learned voice, structure, and explanation preferences across InkWise AI features."
        >
          <Switch
            checked={pref?.personalizationEnabled ?? true}
            disabled={busy || !pref}
            onChange={checked =>
              void runAction(() =>
                dnaService.updatePreferences({
                  personalizationEnabled: checked,
                })
              )
            }
          />
        </SettingRow>

        <SettingRow
          name="Continuous Background Learning"
          desc="Automatically learn from original documents you author while excluding AI outputs, quotes, and collaborator edits."
        >
          <Switch
            checked={pref?.learningEnabled ?? true}
            disabled={busy || !pref}
            onChange={checked =>
              void runAction(() =>
                dnaService.updatePreferences({ learningEnabled: checked })
              )
            }
          />
        </SettingRow>

        <SettingRow
          name="Style Consistency Guard"
          desc="Run an extra consistency verification pass on writing and summary drafts when outputs drift significantly from your voice."
        >
          <Switch
            checked={pref?.consistencyCheckEnabled ?? false}
            disabled={busy || !pref}
            onChange={checked =>
              void runAction(() =>
                dnaService.updatePreferences({
                  consistencyCheckEnabled: checked,
                })
              )
            }
          />
        </SettingRow>

        <SettingRow
          name="Active Writing Profile Override"
          desc="Auto-select per task by default, or pin a specific writing style manually."
        >
          <select
            className={styles.inputControl}
            value={pref?.manualContextKey ?? ''}
            disabled={busy || !pref}
            onChange={e =>
              void runAction(() =>
                dnaService.updatePreferences({
                  manualContextKey: e.target.value || null,
                })
              )
            }
          >
            <option value="">Auto-detect by Context (Recommended)</option>
            {contextOptions.map(c => (
              <option key={c.contextKey} value={c.contextKey}>
                {c.label}
              </option>
            ))}
          </select>
        </SettingRow>
      </SettingWrapper>

      <SettingWrapper title="Per-Feature Personalization">
        <div className={styles.card}>
          <div className={styles.rowWrap}>
            {FEATURE_LABELS.map(f => {
              const enabled = pref?.featureConfig?.[f.key] ?? true;
              return (
                <button
                  key={f.key}
                  type="button"
                  className={styles.tabBtn}
                  data-active={enabled}
                  disabled={busy || !pref}
                  onClick={() =>
                    void runAction(() =>
                      dnaService.updatePreferences({
                        featureConfig: { [f.key]: !enabled },
                      })
                    )
                  }
                >
                  {enabled ? '✓ ' : ''}
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>
      </SettingWrapper>

      <SettingWrapper title="Contextual Writing Profiles">
        <div className={styles.rowWrap} style={{ marginBottom: 10 }}>
          {contextOptions.map(c => (
            <button
              key={c.contextKey}
              type="button"
              className={styles.tabBtn}
              data-active={selectedContext === c.contextKey}
              onClick={() => setSelectedContext(c.contextKey)}
            >
              {c.label}
            </button>
          ))}
        </div>

        {activeProfile ? (
          <div className={styles.card}>
            <div
              className={styles.rowWrap}
              style={{ justifyContent: 'space-between' }}
            >
              <div>
                <strong style={{ fontSize: 13.5 }}>
                  {activeProfile.label}
                </strong>
                <div style={{ fontSize: 12, opacity: 0.78 }}>
                  {activeProfile.sampleCount} samples ·{' '}
                  {activeProfile.wordCount} words · Confidence{' '}
                  {Math.round(activeProfile.confidence * 100)}% (v
                  {activeProfile.version})
                </div>
              </div>
              <button
                type="button"
                className={styles.secondaryBtn}
                disabled={busy}
                onClick={() =>
                  void runAction(
                    () => dnaService.resetProfile(activeProfile.contextKey),
                    `Reset "${activeProfile.label}" profile.`
                  )
                }
              >
                Reset This Profile
              </button>
            </div>

            <div style={{ fontSize: 12.5 }}>
              <strong>Sentence & Structure:</strong>{' '}
              {describeSentenceRhythm(activeProfile)}
            </div>

            <div className={styles.rowWrap}>
              <label style={{ fontSize: 12 }}>
                Tone:{' '}
                <select
                  className={styles.inputControl}
                  value={activeProfile.toneDna.formality}
                  disabled={busy}
                  onChange={e =>
                    void runAction(() =>
                      dnaService.updateProfile(activeProfile.contextKey, {
                        toneDna: { formality: e.target.value },
                      })
                    )
                  }
                >
                  <option value="casual">Casual</option>
                  <option value="conversational_professional">
                    Conversational Professional
                  </option>
                  <option value="formal">Formal</option>
                  <option value="academic">Academic</option>
                </select>
              </label>

              <label style={{ fontSize: 12 }}>
                Detail:{' '}
                <select
                  className={styles.inputControl}
                  value={activeProfile.toneDna.detailLevel}
                  disabled={busy}
                  onChange={e =>
                    void runAction(() =>
                      dnaService.updateProfile(activeProfile.contextKey, {
                        toneDna: { detailLevel: e.target.value },
                      })
                    )
                  }
                >
                  <option value="concise">Concise</option>
                  <option value="balanced">Balanced</option>
                  <option value="detailed">Detailed</option>
                </select>
              </label>

              <label style={{ fontSize: 12 }}>
                Explanation Pattern:{' '}
                <select
                  className={styles.inputControl}
                  value={activeProfile.explanationDna.primaryStructure}
                  disabled={busy}
                  onChange={e =>
                    void runAction(() =>
                      dnaService.updateProfile(activeProfile.contextKey, {
                        explanationDna: { primaryStructure: e.target.value },
                      })
                    )
                  }
                >
                  <option value="balanced">Balanced</option>
                  <option value="example_first">Example-first</option>
                  <option value="definition_first">Definition-first</option>
                  <option value="step_by_step">Step-by-step</option>
                  <option value="problem_solution">Problem → Solution</option>
                  <option value="comparison_based">Comparison-based</option>
                  <option value="practical_first">Practical Application</option>
                </select>
              </label>
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                Preferred Expressions & Connectors (click × to remove)
              </div>
              <div className={styles.rowWrap}>
                {[
                  ...(activeProfile.vocabularyDna.commonPhrases ?? []).map(
                    value => ({
                      pillar: 'vocabulary' as const,
                      field: 'commonPhrases',
                      value,
                    })
                  ),
                  ...(
                    activeProfile.vocabularyDna.connectingExpressions ?? []
                  ).map(value => ({
                    pillar: 'vocabulary' as const,
                    field: 'connectingExpressions',
                    value,
                  })),
                ].map(item => (
                  <span
                    key={`${item.field}:${item.value}`}
                    className={styles.chip}
                  >
                    {item.value}
                    <button
                      type="button"
                      className={styles.chipRemove}
                      aria-label={`Remove ${item.value}`}
                      onClick={() =>
                        void runAction(() =>
                          dnaService.updateProfile(activeProfile.contextKey, {
                            removePreferenceItem: item,
                          })
                        )
                      }
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className={styles.rowWrap}>
              <input
                className={styles.inputControl}
                placeholder="Word or phrase to avoid..."
                value={avoidedInput}
                onChange={e => setAvoidedInput(e.target.value)}
              />
              <button
                type="button"
                className={styles.secondaryBtn}
                disabled={busy || !avoidedInput.trim()}
                onClick={() =>
                  void runAction(async () => {
                    const next = Array.from(
                      new Set([
                        ...(activeProfile.vocabularyDna.avoidedWords ?? []),
                        avoidedInput.trim(),
                      ])
                    );
                    await dnaService.updateProfile(activeProfile.contextKey, {
                      vocabularyDna: { avoidedWords: next },
                    });
                    setAvoidedInput('');
                  })
                }
              >
                Add Avoided Word
              </button>
            </div>
          </div>
        ) : (
          <div className={styles.card}>
            No learned profile yet for{' '}
            <strong>
              {contextOptions.find(c => c.contextKey === selectedContext)
                ?.label ?? selectedContext}
            </strong>
            . Write in this style or add a sample below.
          </div>
        )}

        <div className={styles.rowWrap} style={{ marginTop: 10 }}>
          <input
            className={styles.inputControl}
            placeholder="Custom profile key (e.g. grant_writing)"
            value={customKey}
            onChange={e => setCustomKey(e.target.value)}
          />
          <input
            className={styles.inputControl}
            placeholder="Display label (e.g. Grant Proposals)"
            value={customLabel}
            onChange={e => setCustomLabel(e.target.value)}
          />
          <button
            type="button"
            className={styles.secondaryBtn}
            disabled={busy || !customKey.trim() || !customLabel.trim()}
            onClick={() =>
              void runAction(async () => {
                await dnaService.createCustomProfile({
                  contextKey: customKey.trim().replace(/\s+/g, '_'),
                  label: customLabel.trim(),
                });
                setSelectedContext(
                  customKey.trim().replace(/\s+/g, '_').toLowerCase()
                );
                setCustomKey('');
                setCustomLabel('');
              }, 'Created custom Writing DNA profile.')
            }
          >
            + Create Custom Profile
          </button>
        </div>
      </SettingWrapper>

      <SettingWrapper title="Writing Samples, Provenance & Evolution">
        <div className={styles.card}>
          <strong style={{ fontSize: 12.5 }}>
            Add Verified Writing Sample or Approved External Excerpt
          </strong>
          <textarea
            className={styles.textareaControl}
            placeholder="Paste at least 15 words of your own writing (or an external sample you explicitly want InkWise to learn from)..."
            value={sampleText}
            onChange={e => setSampleText(e.target.value)}
          />
          <div
            className={styles.rowWrap}
            style={{ justifyContent: 'space-between' }}
          >
            <select
              className={styles.inputControl}
              value={sampleSourceType}
              onChange={e =>
                setSampleSourceType(
                  e.target.value as 'manual_sample' | 'external_opt_in'
                )
              }
            >
              <option value="manual_sample">
                My Original Writing (Strict AI Filter)
              </option>
              <option value="external_opt_in">
                Explicitly Opt-In External Sample
              </option>
            </select>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={busy || sampleText.trim().split(/\s+/).length < 15}
              onClick={() =>
                void runAction(async () => {
                  const res = await dnaService.ingestSample({
                    text: sampleText,
                    contextKey: selectedContext,
                    sourceType: sampleSourceType,
                  });
                  setSampleText('');
                  setStatusMsg(
                    res.duplicate
                      ? 'This sample is already in your Writing DNA.'
                      : 'Writing sample analyzed and merged into your profile.'
                  );
                })
              }
            >
              Learn from Sample
            </button>
          </div>
        </div>

        <div className={styles.card} style={{ marginTop: 10 }}>
          <strong style={{ fontSize: 12.5 }}>
            Exclude Specific Document IDs from Learning
          </strong>
          <div className={styles.rowWrap}>
            <input
              className={styles.inputControl}
              placeholder="Document ID to exclude..."
              value={excludedDocInput}
              onChange={e => setExcludedDocInput(e.target.value)}
            />
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={busy || !excludedDocInput.trim()}
              onClick={() =>
                void runAction(async () => {
                  const next = Array.from(
                    new Set([
                      ...(pref?.excludedDocIds ?? []),
                      excludedDocInput.trim(),
                    ])
                  );
                  await dnaService.updatePreferences({ excludedDocIds: next });
                  setExcludedDocInput('');
                })
              }
            >
              Exclude Doc
            </button>
          </div>
          {(pref?.excludedDocIds ?? []).length > 0 ? (
            <div className={styles.rowWrap}>
              {(pref?.excludedDocIds ?? []).map(docId => (
                <span key={docId} className={styles.chip}>
                  {docId}
                  <button
                    type="button"
                    className={styles.chipRemove}
                    onClick={() =>
                      void runAction(() =>
                        dnaService.updatePreferences({
                          excludedDocIds: (pref?.excludedDocIds ?? []).filter(
                            id => id !== docId
                          ),
                        })
                      )
                    }
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          ) : null}
        </div>

        {(overview?.snapshots ?? []).length > 0 ? (
          <div className={styles.card} style={{ marginTop: 10 }}>
            <strong style={{ fontSize: 12.5 }}>Writing Style Evolution</strong>
            {(overview?.snapshots ?? []).slice(0, 8).map(snap => {
              const deltas = Object.values(snap.evolutionDelta ?? {});
              return (
                <div key={snap.id} style={{ fontSize: 12, opacity: 0.85 }}>
                  <strong>
                    [{snap.contextKey} v{snap.version}]
                  </strong>{' '}
                  {deltas.length
                    ? deltas.join(' · ')
                    : 'Baseline checkpoint captured.'}
                </div>
              );
            })}
          </div>
        ) : null}

        <div className={styles.rowWrap} style={{ marginTop: 12 }}>
          {!confirmReset ? (
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setConfirmReset(true)}
            >
              Reset All Writing DNA Data
            </button>
          ) : (
            <>
              <button
                type="button"
                className={styles.primaryBtn}
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    await dnaService.resetProfile();
                    setConfirmReset(false);
                  }, 'Cleared all Writing DNA profiles and learned samples.')
                }
              >
                Confirm Full Reset
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setConfirmReset(false)}
              >
                Cancel
              </button>
            </>
          )}
        </div>
      </SettingWrapper>
    </>
  );
};
