import type {
  ArchitectCompletenessStatus,
  ArchitectSuggestion,
  ArchitectSuggestionCategory,
  ArchitectVersionSnapshot,
} from '@affine/core/modules/research';
import { useState } from 'react';

import * as styles from './architect.css';
import type { ArchitectStateController } from './use-architect-state';

export type ArchitectRightTab =
  | 'suggestions'
  | 'structure'
  | 'completeness'
  | 'formatting'
  | 'history';

const COMPLETENESS_COLORS: Record<
  ArchitectCompletenessStatus,
  { bg: string; color: string }
> = {
  Detected: { bg: 'rgba(16, 185, 129, 0.14)', color: '#047857' },
  Missing: { bg: 'rgba(239, 68, 68, 0.14)', color: '#dc2626' },
  'Needs Review': { bg: 'rgba(245, 158, 11, 0.16)', color: '#b45309' },
  Incomplete: { bg: 'rgba(245, 158, 11, 0.14)', color: '#b45309' },
};

export interface ArchitectAssistantPanelProps {
  state: ArchitectStateController;
  loadingSuggestions: boolean;
  validating: boolean;
  onGenerateSuggestions: (focus?: 'all' | ArchitectSuggestionCategory) => void;
  onRevalidate: () => void;
  onApplyMissingAnswers: (
    answers: Array<{ question_id: string; section: string; answer: string }>
  ) => void;
}

export const ArchitectAssistantPanel = ({
  state,
  loadingSuggestions,
  validating,
  onGenerateSuggestions,
  onRevalidate,
  onApplyMissingAnswers,
}: ArchitectAssistantPanelProps) => {
  const [activeTab, setActiveTab] = useState<ArchitectRightTab>('suggestions');
  const [catFilter, setCatFilter] = useState<
    'all' | ArchitectSuggestionCategory
  >('all');
  const [comparingId, setComparingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});
  const [compareVersion, setCompareVersion] =
    useState<ArchitectVersionSnapshot | null>(null);

  const doc = state.document;
  const tpl = state.templateConfig;

  const filteredSuggestions = state.suggestions.filter(
    s =>
      s.status !== 'ignored' &&
      (catFilter === 'all' || s.category === catFilter)
  );

  const renderSuggestionCard = (s: ArchitectSuggestion) => {
    const isComparing = comparingId === s.suggestion_id;
    const isEditing = editingId === s.suggestion_id;

    return (
      <div key={s.suggestion_id} className={styles.card}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <span
            className={styles.badge}
            style={{
              background: 'rgba(112, 64, 200, 0.14)',
              color: '#6d28d9',
              textTransform: 'uppercase',
            }}
          >
            {s.category}
          </span>
          <span
            className={styles.badge}
            style={{
              background:
                s.status === 'accepted'
                  ? 'rgba(16, 185, 129, 0.14)'
                  : s.status === 'rejected'
                    ? 'rgba(239, 68, 68, 0.12)'
                    : 'rgba(148, 163, 184, 0.16)',
              color:
                s.status === 'accepted'
                  ? '#047857'
                  : s.status === 'rejected'
                    ? '#dc2626'
                    : '#52525b',
            }}
          >
            {s.status}
          </span>
        </div>

        <strong style={{ fontSize: 12.5 }}>{s.title}</strong>
        <div style={{ fontSize: 11.5, opacity: 0.85, lineHeight: 1.45 }}>
          {s.reason}
        </div>

        {(s.original_text || s.suggested_text) && isComparing ? (
          <div className={styles.compareGrid}>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, marginBottom: 3 }}>
                ORIGINAL
              </div>
              <div className={styles.compareBox}>{s.original_text || '—'}</div>
            </div>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, marginBottom: 3 }}>
                AI SUGGESTION
              </div>
              <div className={styles.compareBox}>
                {s.suggested_text || 'Guidance only (no rewrite).'}
              </div>
            </div>
          </div>
        ) : s.suggested_text ? (
          <div
            style={{
              fontSize: 11.5,
              padding: 8,
              borderRadius: 6,
              background: 'rgba(112, 64, 200, 0.06)',
              borderLeft: '2px solid #7c3aed',
              lineHeight: 1.45,
            }}
          >
            {s.suggested_text}
          </div>
        ) : null}

        {isEditing ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <textarea
              className={styles.inputControl}
              style={{ minHeight: 74, fontSize: 12 }}
              value={editDraft}
              onChange={e => setEditDraft(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={styles.primaryBtn}
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() => {
                  state.actOnSuggestion(s.suggestion_id, 'edit', editDraft);
                  setEditingId(null);
                }}
              >
                Apply Edited Version
              </button>
              <button
                type="button"
                className={styles.compactBtn}
                onClick={() => setEditingId(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {s.suggested_text && s.block_id && s.status !== 'accepted' ? (
            <button
              type="button"
              className={styles.primaryBtn}
              style={{ padding: '4px 9px', fontSize: 11 }}
              onClick={() => state.actOnSuggestion(s.suggestion_id, 'accept')}
            >
              Accept Suggestion
            </button>
          ) : null}
          {s.suggested_text && s.block_id ? (
            <button
              type="button"
              className={styles.compactBtn}
              onClick={() => {
                setEditingId(s.suggestion_id);
                setEditDraft(s.edited_text || s.suggested_text);
              }}
            >
              Edit Suggestion
            </button>
          ) : null}
          {s.original_text || s.suggested_text ? (
            <button
              type="button"
              className={styles.compactBtn}
              onClick={() =>
                setComparingId(isComparing ? null : s.suggestion_id)
              }
            >
              {isComparing ? 'Hide Compare' : 'Compare Versions'}
            </button>
          ) : null}
          {s.status === 'pending' ? (
            <>
              <button
                type="button"
                className={styles.dangerBtn}
                onClick={() => state.actOnSuggestion(s.suggestion_id, 'reject')}
              >
                Reject
              </button>
              <button
                type="button"
                className={styles.compactBtn}
                onClick={() => state.actOnSuggestion(s.suggestion_id, 'ignore')}
              >
                Ignore
              </button>
            </>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <aside className={styles.rightPanel} aria-label="AI Assistant Panel">
      <div className={styles.tabBar}>
        {(
          [
            ['suggestions', 'Suggestions'],
            ['structure', 'Structure'],
            ['completeness', 'Completeness'],
            ['formatting', 'Formatting'],
            ['history', 'History'],
          ] as Array<[ArchitectRightTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={styles.tabBtn}
            data-active={activeTab === key}
            onClick={() => setActiveTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className={styles.panelScroll}>
        {!doc ? (
          <div style={{ fontSize: 12.5, opacity: 0.75, lineHeight: 1.5 }}>
            Analyze your raw text or notes first. Suggestions, proposed document
            structure, completeness diagnostics, formatting specs, and version
            history will appear here for your review.
          </div>
        ) : activeTab === 'suggestions' ? (
          <>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <select
                className={styles.inputControl}
                style={{ width: 'auto', flex: 1, fontSize: 12 }}
                value={catFilter}
                onChange={e =>
                  setCatFilter(
                    e.target.value as 'all' | ArchitectSuggestionCategory
                  )
                }
              >
                <option value="all">All Categories</option>
                <option value="writing">Writing Suggestions</option>
                <option value="structural">Structural Suggestions</option>
                <option value="research">Research Suggestions</option>
                <option value="formatting">Formatting Suggestions</option>
              </select>
              <button
                type="button"
                className={styles.primaryBtn}
                disabled={loadingSuggestions}
                onClick={() => onGenerateSuggestions(catFilter)}
              >
                {loadingSuggestions ? 'Thinking...' : 'Get Suggestions'}
              </button>
            </div>
            <div style={{ fontSize: 11, opacity: 0.72 }}>
              Suggestions never apply automatically. Compare side-by-side before
              accepting or editing.
            </div>
            {filteredSuggestions.length === 0 ? (
              <div className={styles.card} style={{ fontSize: 12 }}>
                Click <strong>Get Suggestions</strong> for optional grammar,
                clarity, structural, research, and formatting feedback.
              </div>
            ) : (
              filteredSuggestions.map(renderSuggestionCard)
            )}
          </>
        ) : activeTab === 'structure' ? (
          <>
            <div className={styles.card}>
              <strong style={{ fontSize: 12.5 }}>
                Proposed Document Organization
              </strong>
              <span style={{ fontSize: 11.5, opacity: 0.8 }}>
                Sections & paragraphs preserve exact author wording. Reorder
                below or drag paragraphs in the preview.
              </span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  style={{ padding: '5px 10px', fontSize: 11 }}
                  onClick={() =>
                    state.saveSnapshot('Approved Document Organization')
                  }
                >
                  Accept Proposed Organization
                </button>
                <button
                  type="button"
                  className={styles.compactBtn}
                  onClick={state.restoreOriginalOrder}
                >
                  Restore Original Order
                </button>
              </div>
            </div>

            {doc.sections.map((sec, idx) => (
              <div key={sec.section_id} className={styles.card}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                  }}
                >
                  <strong style={{ fontSize: 12.5 }}>
                    H{sec.level}: {sec.heading}
                  </strong>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className={styles.compactBtn}
                      disabled={idx === 0}
                      onClick={() => state.moveSection(sec.section_id, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className={styles.compactBtn}
                      disabled={idx === doc.sections.length - 1}
                      onClick={() => state.moveSection(sec.section_id, 1)}
                    >
                      ↓
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: 11, opacity: 0.78 }}>
                  {sec.blocks.length} block(s) · source order #
                  {sec.source_order + 1}
                </div>
              </div>
            ))}
          </>
        ) : activeTab === 'completeness' ? (
          <>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <strong style={{ fontSize: 12.5 }}>
                Document Completeness Audit
              </strong>
              <button
                type="button"
                className={styles.compactBtn}
                disabled={validating}
                onClick={onRevalidate}
              >
                {validating ? 'Checking...' : 'Re-check'}
              </button>
            </div>

            {doc.completeness.map((c, idx) => {
              const badgeStyle = COMPLETENESS_COLORS[c.status];
              return (
                <div key={idx} className={styles.card}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <strong style={{ fontSize: 12.5 }}>{c.section}</strong>
                    <span
                      className={styles.badge}
                      style={{
                        background: badgeStyle.bg,
                        color: badgeStyle.color,
                      }}
                    >
                      {c.status}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, lineHeight: 1.45 }}>
                    {c.explanation}
                  </div>
                  {c.guidance ? (
                    <div style={{ fontSize: 11, opacity: 0.8 }}>
                      Guidance: {c.guidance}
                    </div>
                  ) : null}
                </div>
              );
            })}

            {doc.missing_questions.length > 0 ? (
              <div className={styles.card}>
                <strong style={{ fontSize: 12.5 }}>
                  Missing Details (Author-Supplied)
                </strong>
                <span style={{ fontSize: 11, opacity: 0.78 }}>
                  Answer only what applies—AI will insert your own words into
                  the corresponding section without fabricating data.
                </span>
                {doc.missing_questions.map(q => (
                  <div
                    key={q.id}
                    style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
                  >
                    <label style={{ fontSize: 11.5, fontWeight: 600 }}>
                      [{q.section}] {q.question}
                    </label>
                    <textarea
                      className={styles.inputControl}
                      style={{ minHeight: 54, fontSize: 12 }}
                      placeholder={q.hint || 'Write your details here...'}
                      value={answersMap[q.id] ?? q.answer ?? ''}
                      onChange={e =>
                        setAnswersMap(prev => ({
                          ...prev,
                          [q.id]: e.target.value,
                        }))
                      }
                    />
                  </div>
                ))}
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => {
                    const list = doc.missing_questions
                      .map(q => ({
                        question_id: q.id,
                        section: q.section,
                        answer: (answersMap[q.id] ?? '').trim(),
                      }))
                      .filter(item => item.answer.length > 0);
                    if (list.length > 0) onApplyMissingAnswers(list);
                  }}
                >
                  Add My Details to Document
                </button>
              </div>
            ) : null}
          </>
        ) : activeTab === 'formatting' ? (
          <>
            {tpl ? (
              <div className={styles.card}>
                <strong style={{ fontSize: 13 }}>{tpl.name}</strong>
                <div style={{ fontSize: 11.5, opacity: 0.85 }}>
                  {tpl.description}
                </div>
                <div style={{ fontSize: 11, lineHeight: 1.5 }}>
                  <div>
                    <strong>Page:</strong> {tpl.page.size} (
                    {tpl.page.width_inches}&quot; × {tpl.page.height_inches}
                    &quot;), {tpl.page.columns} col(s)
                  </div>
                  <div>
                    <strong>Margins:</strong> T:{tpl.page.margins.top}&quot; B:
                    {tpl.page.margins.bottom}&quot; L:{tpl.page.margins.left}
                    &quot; R:{tpl.page.margins.right}&quot;
                  </div>
                  <div>
                    <strong>Typography:</strong> {tpl.typography.body_font}{' '}
                    {tpl.typography.body_size}pt, {tpl.typography.line_spacing}×
                    line spacing, align {tpl.typography.alignment}
                  </div>
                  <div>
                    <strong>TOC:</strong>{' '}
                    {tpl.page.show_toc ? 'Enabled' : 'Disabled'} ·{' '}
                    <strong>Page Numbers:</strong>{' '}
                    {tpl.page.page_numbering ? 'Shown' : 'Hidden'}
                  </div>
                </div>
                <div
                  style={{
                    fontSize: 11,
                    padding: 8,
                    borderRadius: 6,
                    background: 'rgba(112, 64, 200, 0.06)',
                  }}
                >
                  <strong>Implemented Scope:</strong>{' '}
                  {tpl.implemented_scope_note}
                </div>
              </div>
            ) : null}

            {state.formattingWarnings.length > 0 ? (
              <div className={styles.card}>
                <strong style={{ fontSize: 12 }}>Formatting Notices</strong>
                {state.formattingWarnings.map((w, idx) => (
                  <div key={idx} style={{ fontSize: 11.5 }}>
                    • {w}
                  </div>
                ))}
              </div>
            ) : (
              <div className={styles.card} style={{ fontSize: 12 }}>
                No deterministic formatting warnings for this template.
              </div>
            )}
          </>
        ) : (
          <>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={styles.compactBtn}
                onClick={state.restoreOriginalDocument}
              >
                Restore Original Wording
              </button>
              <button
                type="button"
                className={styles.compactBtn}
                onClick={() =>
                  state.saveSnapshot(
                    `Manual Snapshot (${new Date().toLocaleTimeString()})`
                  )
                }
              >
                + New Snapshot
              </button>
            </div>

            {compareVersion ? (
              <div className={styles.card}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <strong style={{ fontSize: 12 }}>
                    Compare: {compareVersion.label} vs Current
                  </strong>
                  <button
                    type="button"
                    className={styles.compactBtn}
                    onClick={() => setCompareVersion(null)}
                  >
                    Close
                  </button>
                </div>
                <div className={styles.compareGrid}>
                  <div className={styles.compareBox}>
                    <strong>Snapshot</strong>
                    {'\n'}
                    {compareVersion.sections
                      .map(
                        s =>
                          `## ${s.heading}\n${s.blocks.map(b => b.current_text).join('\n')}`
                      )
                      .join('\n\n')}
                  </div>
                  <div className={styles.compareBox}>
                    <strong>Current</strong>
                    {'\n'}
                    {doc.sections
                      .map(
                        s =>
                          `## ${s.heading}\n${s.blocks.map(b => b.current_text).join('\n')}`
                      )
                      .join('\n\n')}
                  </div>
                </div>
              </div>
            ) : null}

            {doc.version_history.map(ver => (
              <div key={ver.version_id} className={styles.card}>
                <strong style={{ fontSize: 12 }}>{ver.label}</strong>
                <span style={{ fontSize: 11, opacity: 0.72 }}>
                  {new Date(ver.created_at).toLocaleString()} · Template:{' '}
                  {ver.template}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className={styles.compactBtn}
                    onClick={() => state.restoreSnapshot(ver.version_id)}
                  >
                    Restore This Version
                  </button>
                  <button
                    type="button"
                    className={styles.compactBtn}
                    onClick={() => setCompareVersion(ver)}
                  >
                    Compare
                  </button>
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </aside>
  );
};
