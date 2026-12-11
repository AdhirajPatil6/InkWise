import type {
  ArchitectBlock,
  ArchitectDocument,
  ArchitectHeadingRule,
  ArchitectSection,
  ArchitectTemplateConfig,
} from '@affine/core/modules/research';
import {
  DownloadIcon,
  RedoIcon,
  ResetIcon,
  UndoIcon,
} from '@blocksuite/icons/rc';
import { type DragEvent, useState } from 'react';

import * as styles from './architect.css';
import type { ArchitectStateController } from './use-architect-state';

function toRoman(n: number): string {
  const vals = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1];
  const syms = [
    'M',
    'CM',
    'D',
    'CD',
    'C',
    'XC',
    'L',
    'XL',
    'X',
    'IX',
    'V',
    'IV',
    'I',
  ];
  let v = Math.max(1, n);
  let out = '';
  for (let i = 0; i < vals.length; i++) {
    while (v >= vals[i]) {
      out += syms[i];
      v -= vals[i];
    }
  }
  return out;
}

function formatHeadingDisplay(
  sec: ArchitectSection,
  counters: { h1: number; h2: number },
  rule: ArchitectHeadingRule
): string {
  let prefix = '';
  if (sec.level === 1) {
    counters.h1 += 1;
    counters.h2 = 0;
    if (rule.numbering === 'roman') prefix = `${toRoman(counters.h1)}. `;
    else if (rule.numbering === 'decimal') prefix = `${counters.h1}. `;
    else if (rule.numbering === 'alpha') {
      prefix = `${String.fromCharCode(64 + ((counters.h1 - 1) % 26) + 1)}. `;
    }
  } else if (sec.level === 2) {
    counters.h2 += 1;
    if (rule.numbering === 'alpha') {
      prefix = `${String.fromCharCode(64 + ((counters.h2 - 1) % 26) + 1)}. `;
    } else if (rule.numbering === 'decimal') {
      prefix = `${Math.max(1, counters.h1)}.${counters.h2} `;
    }
  }
  return prefix;
}

function originBadgeLabel(origin: ArchitectBlock['origin']) {
  switch (origin) {
    case 'author_accepted_ai':
      return {
        text: 'Accepted AI',
        bg: 'rgba(113, 113, 122, 0.10)',
        color: '#3f3f46',
      };
    case 'author_edited':
      return {
        text: 'Author Edited',
        bg: 'rgba(113, 113, 122, 0.10)',
        color: '#3f3f46',
      };
    case 'ai_suggested':
      return {
        text: 'AI Suggested',
        bg: 'rgba(113, 113, 122, 0.10)',
        color: '#52525b',
      };
    default:
      return null;
  }
}

export interface ArchitectPreviewProps {
  state: ArchitectStateController;
  exporting: 'pdf' | 'docx' | 'md' | null;
  savingToDocs: boolean;
  onExport: (format: 'pdf' | 'docx' | 'md') => void;
  onSaveToDocs: () => void;
}

export const ArchitectPreview = ({
  state,
  exporting,
  savingToDocs,
  onExport,
  onSaveToDocs,
}: ArchitectPreviewProps) => {
  const doc: ArchitectDocument | null = state.document;
  const tpl: ArchitectTemplateConfig | null = state.templateConfig;

  const [editingTitle, setEditingTitle] = useState(false);
  const [editingSecId, setEditingSecId] = useState<string | null>(null);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [dragInfo, setDragInfo] = useState<{
    sectionId: string;
    blockId: string;
  } | null>(null);

  if (!doc || !tpl) {
    return (
      <section className={styles.centerPanel}>
        <div className={styles.previewToolbar}>
          <span style={{ fontSize: 12, fontWeight: 600 }}>
            Document Preview
          </span>
          <span style={{ fontSize: 11, opacity: 0.7 }}>
            Paste text or upload a file on the left, then click Analyze
          </span>
        </div>
        <div className={styles.previewCanvas}>
          <div
            className={styles.paperSheet}
            style={{
              padding: '72px 56px',
              minHeight: 540,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              gap: 18,
              color: '#52525b',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 600,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: '#71717a',
                }}
              >
                InkWise Typesetting & Structure Engine
              </span>
              <strong
                style={{
                  fontSize: 20,
                  fontWeight: 600,
                  letterSpacing: '-0.02em',
                  color: '#18181b',
                }}
              >
                Document Architect
              </strong>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 12,
                maxWidth: 520,
                width: '100%',
                textAlign: 'left',
              }}
            >
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 6,
                  border: '1px solid #e4e4e7',
                  background: '#fafafa',
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: '#18181b',
                    marginBottom: 4,
                  }}
                >
                  Format My Content
                </div>
                <div
                  style={{ fontSize: 12, lineHeight: 1.5, color: '#52525b' }}
                >
                  Organizes raw drafts into deterministic publication layouts
                  with your original wording intact.
                </div>
              </div>
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 6,
                  border: '1px solid #e4e4e7',
                  background: '#fafafa',
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: '#18181b',
                    marginBottom: 4,
                  }}
                >
                  Build My Document
                </div>
                <div
                  style={{ fontSize: 12, lineHeight: 1.5, color: '#52525b' }}
                >
                  Structures scattered notes and surfaces missing sections
                  without fabricating data or citations.
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const pxPerIn = 84;
  const sheetWidthPx = Math.round(tpl.page.width_inches * pxPerIn);
  const padTop = Math.round(tpl.page.margins.top * pxPerIn);
  const padBottom = Math.round(tpl.page.margins.bottom * pxPerIn);
  const padLeft = Math.round(tpl.page.margins.left * pxPerIn);
  const padRight = Math.round(tpl.page.margins.right * pxPerIn);
  const colGapPx = Math.round(tpl.page.column_gap_inches * pxPerIn);

  const counters = { h1: 0, h2: 0 };
  const tocCounters = { h1: 0, h2: 0 };

  const handleDropOnBlock = (
    e: DragEvent<HTMLDivElement>,
    targetSectionId: string,
    targetIdx: number
  ) => {
    e.preventDefault();
    if (!dragInfo) return;
    if (dragInfo.blockId) {
      state.moveBlock(
        dragInfo.sectionId,
        dragInfo.blockId,
        targetSectionId,
        targetIdx
      );
    }
    setDragInfo(null);
  };

  return (
    <section className={styles.centerPanel} aria-label="Document Preview">
      <div className={styles.previewToolbar}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className={styles.compactBtn}
            disabled={state.undoStack.length === 0}
            onClick={state.undo}
            title="Undo"
          >
            <UndoIcon /> Undo
          </button>
          <button
            type="button"
            className={styles.compactBtn}
            disabled={state.redoStack.length === 0}
            onClick={state.redo}
            title="Redo"
          >
            <RedoIcon /> Redo
          </button>
          <button
            type="button"
            className={styles.compactBtn}
            onClick={state.restoreOriginalDocument}
            title="Restore exact original author wording for all blocks"
          >
            <ResetIcon /> Restore Original
          </button>
          <button
            type="button"
            className={styles.compactBtn}
            onClick={() =>
              state.saveSnapshot(
                `Snapshot (${new Date().toLocaleTimeString()})`
              )
            }
          >
            Save Snapshot
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className={styles.compactBtn}
            disabled={Boolean(exporting)}
            onClick={() => onExport('pdf')}
          >
            <DownloadIcon /> {exporting === 'pdf' ? 'PDF...' : 'Export PDF'}
          </button>
          <button
            type="button"
            className={styles.compactBtn}
            disabled={Boolean(exporting)}
            onClick={() => onExport('docx')}
          >
            <DownloadIcon /> {exporting === 'docx' ? 'DOCX...' : 'Export DOCX'}
          </button>
          <button
            type="button"
            className={styles.compactBtn}
            disabled={Boolean(exporting)}
            onClick={() => onExport('md')}
          >
            <DownloadIcon /> {exporting === 'md' ? 'MD...' : 'Markdown'}
          </button>
          <button
            type="button"
            className={styles.primaryBtn}
            style={{ padding: '5px 10px', fontSize: 11 }}
            disabled={savingToDocs}
            onClick={onSaveToDocs}
          >
            {savingToDocs ? 'Saving...' : 'Open in InkWise'}
          </button>
        </div>
      </div>

      <div className={styles.previewCanvas}>
        <div
          className={styles.paperSheet}
          style={{
            maxWidth: sheetWidthPx,
            minHeight: Math.round(tpl.page.height_inches * pxPerIn),
            padding: `${padTop}px ${padRight}px ${padBottom}px ${padLeft}px`,
            fontFamily: tpl.typography.body_font,
            fontSize: `${tpl.typography.body_size}pt`,
            lineHeight: tpl.typography.line_spacing,
          }}
        >
          {/* Running Header */}
          {tpl.page.header_text ? (
            <div
              style={{
                position: 'absolute',
                top: Math.max(12, Math.round(padTop * 0.42)),
                left: padLeft,
                right: padRight,
                fontSize: 10,
                color: '#71717a',
                display: 'flex',
                justifyContent: 'space-between',
                pointerEvents: 'none',
              }}
            >
              <span>{tpl.page.header_text}</span>
              <span>{doc.title}</span>
            </div>
          ) : null}

          {/* Full-width Title & Metadata Block */}
          <div style={{ marginBottom: 14 }}>
            {editingTitle ? (
              <input
                autoFocus
                className={styles.inputControl}
                style={{
                  fontSize: `${tpl.sections.title.size_pt}pt`,
                  fontFamily: tpl.typography.heading_font,
                  fontWeight: tpl.sections.title.bold ? 700 : 400,
                  textAlign: tpl.sections.title.alignment,
                  color: '#171717',
                  background: '#f8fafc',
                }}
                value={doc.title}
                onChange={e => state.updateMeta({ title: e.target.value })}
                onBlur={() => setEditingTitle(false)}
                onKeyDown={e => {
                  if (e.key === 'Enter') setEditingTitle(false);
                }}
              />
            ) : (
              <h1
                onClick={() => setEditingTitle(true)}
                title="Click to edit title"
                style={{
                  margin: '0 0 6px',
                  fontSize: `${tpl.sections.title.size_pt}pt`,
                  fontFamily: tpl.typography.heading_font,
                  fontWeight: tpl.sections.title.bold ? 700 : 400,
                  textAlign: tpl.sections.title.alignment,
                  lineHeight: 1.2,
                  cursor: 'text',
                }}
              >
                {doc.title || 'Untitled Document'}
              </h1>
            )}

            {doc.authors.length > 0 ? (
              <div
                style={{
                  textAlign: tpl.sections.title.alignment,
                  fontSize: `${tpl.typography.body_size}pt`,
                  color: '#3f3f46',
                  marginBottom: 4,
                }}
              >
                {doc.authors.join(', ')}
              </div>
            ) : null}
          </div>

          {/* Body Area (1 or 2 deterministic template columns) */}
          <div
            style={{
              columnCount: tpl.page.columns,
              columnGap: `${colGapPx}px`,
            }}
          >
            {tpl.sections.abstract.enabled && doc.abstract?.trim() ? (
              <div style={{ marginBottom: 10 }}>
                <span
                  style={{
                    fontWeight: 700,
                    fontStyle: tpl.sections.abstract.italic_label
                      ? 'italic'
                      : 'normal',
                    fontSize: `${tpl.sections.abstract.size_pt}pt`,
                  }}
                >
                  {tpl.sections.abstract.label}{' '}
                </span>
                <span
                  style={{ fontSize: `${tpl.sections.abstract.size_pt}pt` }}
                >
                  {doc.abstract}
                </span>
              </div>
            ) : null}

            {doc.keywords.length > 0 ? (
              <div
                style={{
                  marginBottom: 12,
                  fontSize: `${Math.max(8.5, tpl.typography.body_size - 1)}pt`,
                }}
              >
                <strong>
                  <em>Keywords—</em>
                </strong>
                {doc.keywords.join(', ')}
              </div>
            ) : null}

            {tpl.page.show_toc && doc.sections.length > 0 ? (
              <div
                style={{
                  padding: '8px 10px',
                  marginBottom: 14,
                  background: '#f8fafc',
                  border: '1px solid #e4e4e7',
                  borderRadius: 4,
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 4 }}>
                  Table of Contents
                </div>
                {doc.sections.map(sec => {
                  const rule =
                    sec.level === 1
                      ? tpl.sections.heading_1
                      : sec.level === 2
                        ? tpl.sections.heading_2
                        : tpl.sections.heading_3;
                  const pfx = formatHeadingDisplay(sec, tocCounters, rule);
                  return (
                    <div
                      key={`toc-${sec.section_id}`}
                      style={{
                        paddingLeft: (sec.level - 1) * 14,
                        fontSize: '0.9em',
                      }}
                    >
                      {pfx}
                      {sec.heading}
                    </div>
                  );
                })}
              </div>
            ) : null}

            {doc.sections.map((sec, secIdx) => {
              const rule =
                sec.level === 1
                  ? tpl.sections.heading_1
                  : sec.level === 2
                    ? tpl.sections.heading_2
                    : tpl.sections.heading_3;
              const prefix = formatHeadingDisplay(sec, counters, rule);

              return (
                <div key={sec.section_id} style={{ marginBottom: 10 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent:
                        rule.alignment === 'center'
                          ? 'center'
                          : 'space-between',
                      gap: 6,
                      marginTop: rule.spacing_before_pt,
                      marginBottom: rule.spacing_after_pt,
                    }}
                  >
                    {editingSecId === sec.section_id ? (
                      <input
                        autoFocus
                        className={styles.inputControl}
                        style={{
                          fontFamily: tpl.typography.heading_font,
                          fontSize: `${rule.size_pt}pt`,
                          fontWeight: rule.bold ? 700 : 400,
                          background: '#f8fafc',
                          color: '#171717',
                        }}
                        value={sec.heading}
                        onChange={e =>
                          state.updateSectionHeading(
                            sec.section_id,
                            e.target.value
                          )
                        }
                        onBlur={() => setEditingSecId(null)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') setEditingSecId(null);
                        }}
                      />
                    ) : (
                      <h2
                        onClick={() => setEditingSecId(sec.section_id)}
                        title="Click to edit heading"
                        style={{
                          margin: 0,
                          fontFamily: tpl.typography.heading_font,
                          fontSize: `${rule.size_pt}pt`,
                          fontWeight: rule.bold ? 700 : 400,
                          fontStyle: rule.italic ? 'italic' : 'normal',
                          textTransform: rule.uppercase ? 'uppercase' : 'none',
                          textAlign: rule.alignment,
                          cursor: 'text',
                          flex: 1,
                        }}
                      >
                        {prefix}
                        {sec.heading}
                      </h2>
                    )}

                    <span
                      style={{
                        display: 'inline-flex',
                        gap: 2,
                        opacity: 0.65,
                        fontSize: 10,
                      }}
                    >
                      <button
                        type="button"
                        disabled={secIdx === 0}
                        onClick={() => state.moveSection(sec.section_id, -1)}
                        style={{
                          border: '1px solid #d4d4d8',
                          background: '#fff',
                          borderRadius: 3,
                          cursor: secIdx === 0 ? 'not-allowed' : 'pointer',
                          padding: '0 4px',
                        }}
                        title="Move section up"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={secIdx === doc.sections.length - 1}
                        onClick={() => state.moveSection(sec.section_id, 1)}
                        style={{
                          border: '1px solid #d4d4d8',
                          background: '#fff',
                          borderRadius: 3,
                          cursor:
                            secIdx === doc.sections.length - 1
                              ? 'not-allowed'
                              : 'pointer',
                          padding: '0 4px',
                        }}
                        title="Move section down"
                      >
                        ↓
                      </button>
                    </span>
                  </div>

                  {sec.blocks.map((block, bIdx) => {
                    const obadge = originBadgeLabel(block.origin);
                    const isEditing = editingBlockId === block.block_id;
                    const changedFromOriginal =
                      block.current_text !== block.original_text;

                    return (
                      <div
                        key={block.block_id}
                        draggable={!isEditing}
                        onDragStart={() =>
                          setDragInfo({
                            sectionId: sec.section_id,
                            blockId: block.block_id,
                          })
                        }
                        onDragOver={e => e.preventDefault()}
                        onDrop={e => handleDropOnBlock(e, sec.section_id, bIdx)}
                        className={styles.blockContainer}
                        style={{
                          marginBottom: tpl.typography.paragraph_spacing_pt,
                        }}
                      >
                        {block.type === 'page_break' ? (
                          <div
                            style={{
                              borderTop: '1px dashed #a1a1aa',
                              textAlign: 'center',
                              fontSize: 10,
                              color: '#71717a',
                              padding: '4px 0',
                            }}
                          >
                            — Page Break —
                          </div>
                        ) : isEditing ? (
                          <textarea
                            autoFocus
                            className={styles.inputControl}
                            style={{
                              minHeight: 72,
                              background: '#f8fafc',
                              color: '#171717',
                              fontFamily: tpl.typography.body_font,
                              fontSize: `${tpl.typography.body_size}pt`,
                              lineHeight: tpl.typography.line_spacing,
                            }}
                            value={block.current_text}
                            onChange={e =>
                              state.updateBlockText(
                                sec.section_id,
                                block.block_id,
                                e.target.value
                              )
                            }
                            onBlur={() => setEditingBlockId(null)}
                          />
                        ) : block.type === 'table' &&
                          block.table?.headers.length ? (
                          <div style={{ overflowX: 'auto', margin: '6px 0' }}>
                            {block.table.caption ? (
                              <div
                                style={{
                                  textAlign: 'center',
                                  fontWeight: 700,
                                  fontSize: '0.9em',
                                  marginBottom: 4,
                                }}
                              >
                                {block.table.caption}
                              </div>
                            ) : null}
                            <table
                              style={{
                                width: '100%',
                                borderCollapse: 'collapse',
                                fontSize: '0.9em',
                              }}
                            >
                              <thead>
                                <tr>
                                  {block.table.headers.map((h, hi) => (
                                    <th
                                      key={hi}
                                      style={{
                                        borderTop: '1.5px solid #171717',
                                        borderBottom: '1px solid #171717',
                                        padding: '4px 6px',
                                        textAlign: 'left',
                                      }}
                                    >
                                      {h}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {block.table.rows.map((r, ri) => (
                                  <tr key={ri}>
                                    {r.map((c, ci) => (
                                      <td
                                        key={ci}
                                        style={{
                                          borderBottom: '1px solid #e4e4e7',
                                          padding: '4px 6px',
                                        }}
                                      >
                                        {c}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : block.type === 'ordered_list' ||
                          block.type === 'unordered_list' ? (
                          <div
                            onClick={() => setEditingBlockId(block.block_id)}
                            title="Drag to reorder or click to edit"
                            style={{ cursor: 'text', paddingLeft: 18 }}
                          >
                            {(block.items?.length
                              ? block.items
                              : block.current_text.split(/\n+/)
                            ).map((item, ii) => (
                              <div key={ii}>
                                {block.type === 'ordered_list'
                                  ? `${ii + 1}. `
                                  : '• '}
                                {item}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p
                            onClick={() => setEditingBlockId(block.block_id)}
                            title="Drag to reorder or click to edit"
                            style={{
                              margin: 0,
                              cursor: 'text',
                              textAlign:
                                block.type === 'equation' ||
                                block.type === 'figure'
                                  ? 'center'
                                  : tpl.typography.alignment,
                              textIndent:
                                block.type === 'paragraph' &&
                                tpl.typography.first_line_indent_inches > 0
                                  ? `${tpl.typography.first_line_indent_inches}in`
                                  : undefined,
                              fontFamily:
                                block.type === 'code'
                                  ? 'monospace'
                                  : tpl.typography.body_font,
                              fontStyle:
                                block.type === 'caption' ||
                                block.type === 'equation'
                                  ? 'italic'
                                  : 'normal',
                              background:
                                block.type === 'code' ? '#f4f4f5' : undefined,
                              padding: block.type === 'code' ? 8 : 0,
                              borderRadius: block.type === 'code' ? 4 : 0,
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {block.current_text}
                          </p>
                        )}

                        {obadge || changedFromOriginal ? (
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              marginTop: 2,
                            }}
                          >
                            {obadge ? (
                              <span
                                className={styles.badge}
                                style={{
                                  background: obadge.bg,
                                  color: obadge.color,
                                }}
                              >
                                {obadge.text}
                              </span>
                            ) : null}
                            {changedFromOriginal ? (
                              <button
                                type="button"
                                onClick={() =>
                                  state.restoreBlockOriginal(
                                    sec.section_id,
                                    block.block_id
                                  )
                                }
                                style={{
                                  border: 'none',
                                  background: 'transparent',
                                  color: '#52525b',
                                  textDecoration: 'underline',
                                  fontSize: 10,
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  padding: 0,
                                }}
                              >
                                Restore original wording
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {doc.references.length > 0 ? (
              <div style={{ marginTop: 14 }}>
                <h2
                  style={{
                    fontSize: `${tpl.sections.heading_1.size_pt}pt`,
                    fontFamily: tpl.typography.heading_font,
                    fontWeight: tpl.sections.heading_1.bold ? 700 : 400,
                    marginBottom: 6,
                  }}
                >
                  {tpl.sections.references.heading}
                </h2>
                {doc.references.map((r, ri) => (
                  <div
                    key={ri}
                    style={{
                      paddingLeft: `${tpl.sections.references.hanging_indent_inches}in`,
                      textIndent: `-${tpl.sections.references.hanging_indent_inches}in`,
                      fontSize: `${Math.max(8.5, tpl.typography.body_size - 1)}pt`,
                      marginBottom: 3,
                    }}
                  >
                    {tpl.template_id === 'ieee' ? `[${ri + 1}] ${r}` : r}
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          {/* Page Footer */}
          {tpl.page.page_numbering || tpl.page.footer_text ? (
            <div
              style={{
                position: 'absolute',
                bottom: Math.max(12, Math.round(padBottom * 0.4)),
                left: padLeft,
                right: padRight,
                textAlign: 'center',
                fontSize: 10,
                color: '#71717a',
                pointerEvents: 'none',
              }}
            >
              {[tpl.page.footer_text, tpl.page.page_numbering ? 'Page 1' : '']
                .filter(Boolean)
                .join('  •  ')}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
};
