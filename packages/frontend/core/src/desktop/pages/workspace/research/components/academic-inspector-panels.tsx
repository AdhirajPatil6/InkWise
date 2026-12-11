import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import {
  ACADEMIC_FORMAT_LIST,
  type AcademicAlgorithm,
  type AcademicAuthorExtended,
  type AcademicDocumentContent,
  type AcademicEngineValidationIssue,
  type AcademicEquationExtended,
  type AcademicFigureExtended,
  type AcademicFontWeight,
  type AcademicFootnote,
  type AcademicFormatId,
  type AcademicFormatProfile,
  type AcademicStyleCustomization,
  type AcademicTableExtended,
  addTableColumn,
  addTableRow,
  buildTableOfContents,
  convertDocumentFormat,
  EQUATION_TEMPLATE_PRESETS,
  formatFigureCaption,
  formatFigureReferencePhrase,
  formatTableCaption,
  formatTableReferencePhrase,
  getAllowedFigurePositions,
  parseCsvOrTsvToTable,
  PRESET_FONT_SIZES_PT,
  removeTableColumn,
  removeTableRow,
  renumberEquationsAndReferences,
  renumberFiguresAndReferences,
  renumberTablesAndReferences,
  type ResearchReferenceObjectType,
  resolveEffectivePageDimensions,
  type TextAlignment,
} from '@affine/core/modules/research';
import {
  AiOutlineIcon,
  ArrowDownSmallIcon,
  ArrowRightSmallIcon,
  BoldIcon,
  CodeIcon,
  ItalicIcon,
  PlusIcon,
  StrikeThroughIcon,
  UnderLineIcon,
  WarningIcon,
} from '@blocksuite/icons/rc';
import { type ReactNode, useState } from 'react';

import {
  type EditorSelectionSnapshot,
  insertAcademicBlock,
  insertBlocksAtCursor,
  insertTextAtCursor,
  runInlineFormatting,
} from './page-mode-editor-helpers';
import * as styles from './page-mode-research.css';

export type ContextGroupId =
  | 'document'
  | 'typography'
  | 'paragraph'
  | 'headings'
  | 'layout'
  | 'figures'
  | 'tables'
  | 'equations'
  | 'algorithms'
  | 'captions'
  | 'citations'
  | 'validation';

export interface CollapsibleGroupProps {
  id: ContextGroupId;
  title: string;
  badge?: string;
  open: boolean;
  onToggle: (id: ContextGroupId) => void;
  children: ReactNode;
}

export const CollapsibleInspectorGroup = ({
  id,
  title,
  badge,
  open,
  onToggle,
  children,
}: CollapsibleGroupProps) => (
  <div
    className={styles.cardBox}
    style={{ gap: open ? 8 : 0, padding: '8px 10px' }}
  >
    <button
      type="button"
      onMouseDown={e => e.preventDefault()}
      onClick={() => onToggle(id)}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        border: 'none',
        background: 'transparent',
        color: 'inherit',
        padding: '2px 0',
        fontSize: 12.5,
        fontWeight: 600,
        cursor: 'pointer',
      }}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
        {open ? (
          <ArrowDownSmallIcon style={{ fontSize: 14 }} />
        ) : (
          <ArrowRightSmallIcon style={{ fontSize: 14 }} />
        )}
        <span>{title}</span>
      </span>
      {badge ? (
        <span className={styles.mutedText} style={{ fontSize: 11 }}>
          {badge}
        </span>
      ) : null}
    </button>
    {open ? (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {children}
      </div>
    ) : null}
  </div>
);

export interface AcademicInspectorProps {
  content: AcademicDocumentContent;
  profile: AcademicFormatProfile;
  style: AcademicStyleCustomization;
  references: ResearchReferenceObjectType[];
  issues: AcademicEngineValidationIssue[];
  editorContainer: AffineEditorContainer | null;
  getSnapshot: () => EditorSelectionSnapshot | null;
  onCursorMoved: (pos: { blockId: string; index: number }) => void;
  onUpdateStyle: (patch: Partial<AcademicStyleCustomization>) => void;
  onUpdateContent: (next: AcademicDocumentContent, statusMsg?: string) => void;
  onConvertFormat: (targetFormatId: AcademicFormatId) => void;
  onFocusIssueTarget: (issue: AcademicEngineValidationIssue) => void;
  onRunAiOnSelection: (promptText: string) => void;
}

export const DocumentProfilePanel = ({
  content,
  profile,
  onUpdateContent,
  onConvertFormat,
}: Pick<
  AcademicInspectorProps,
  'content' | 'profile' | 'onUpdateContent' | 'onConvertFormat'
>) => {
  const [targetConv, setTargetConv] = useState<AcademicFormatId>(profile.id);
  const [showTitlePreview, setShowTitlePreview] = useState(false);
  const [authorName, setAuthorName] = useState('');
  const [authorInst, setAuthorInst] = useState('');
  const [authorDept, setAuthorDept] = useState('');
  const [authorEmail, setAuthorEmail] = useState('');
  const [authorOrcid, setAuthorOrcid] = useState('');
  const [convReport, setConvReport] = useState<string | null>(null);

  const authors = (content.authors ?? []) as AcademicAuthorExtended[];

  return (
    <>
      <label className={styles.formField}>
        Publication Standard / Profile
        <select
          className={styles.inputControl}
          value={profile.id}
          onChange={e => {
            const nextId = e.target.value as AcademicFormatId;
            setTargetConv(nextId);
            onConvertFormat(nextId);
          }}
        >
          {ACADEMIC_FORMAT_LIST.map(p => (
            <option key={p.id} value={p.id}>
              {p.displayName}
            </option>
          ))}
        </select>
      </label>

      <div className={styles.mutedText}>{profile.description}</div>

      <div style={{ display: 'flex', gap: 6 }}>
        <select
          className={styles.inputControl}
          style={{ flex: 1 }}
          value={targetConv}
          onChange={e => setTargetConv(e.target.value as AcademicFormatId)}
        >
          {ACADEMIC_FORMAT_LIST.map(p => (
            <option key={p.id} value={p.id}>
              Convert → {p.shortName}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={styles.secondaryBtn}
          onClick={() => {
            const targetP = ACADEMIC_FORMAT_LIST.find(p => p.id === targetConv);
            if (!targetP) return;
            const res = convertDocumentFormat(content, profile.id, targetP);
            onConvertFormat(targetConv);
            setConvReport(
              res.report.warnings.length > 0
                ? res.report.warnings.join(' ')
                : `Converted to ${targetP.shortName} (${res.report.preservedElements.sections} sections preserved).`
            );
          }}
        >
          Convert
        </button>
      </div>

      {convReport ? (
        <div className={styles.badgeSuccess}>{convReport}</div>
      ) : null}

      <button
        type="button"
        className={styles.secondaryBtn}
        onClick={() => setShowTitlePreview(prev => !prev)}
      >
        {showTitlePreview ? 'Hide Title Page Preview' : 'Preview Title Page'}
      </button>

      {showTitlePreview ? (
        <div
          className={styles.itemRowCard}
          style={{
            textAlign: profile.titlePage.titleAlignment,
            padding: 12,
          }}
        >
          <div style={{ fontSize: 10, opacity: 0.7, marginBottom: 4 }}>
            {profile.titlePage.variantLabel}
          </div>
          <div
            style={{
              fontWeight: 700,
              fontSize: Math.min(
                16,
                Math.max(12, profile.titlePage.titleFontSizePt * 0.7)
              ),
            }}
          >
            {content.title || 'Untitled Manuscript'}
          </div>
          {authors.map((a, idx) => (
            <div key={idx} style={{ fontSize: 11.5, marginTop: 4 }}>
              <strong>{a.name}</strong>
              {a.isCorresponding ? ' *' : ''}
              <div style={{ fontSize: 10.5, opacity: 0.8 }}>
                {[a.department, a.institution, a.affiliation, a.city, a.country]
                  .filter(Boolean)
                  .join(', ')}
              </div>
              {a.orcid ? (
                <div style={{ fontSize: 10, opacity: 0.7 }}>
                  ORCID: {a.orcid}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      <label className={styles.formField}>
        Manuscript Title
        <input
          className={styles.inputControl}
          value={content.title ?? ''}
          onChange={e => onUpdateContent({ ...content, title: e.target.value })}
        />
      </label>

      <label className={styles.formField}>
        Abstract
        <textarea
          className={styles.textareaControl}
          placeholder="Concise 150–250 word summary..."
          value={content.abstract ?? ''}
          onChange={e =>
            onUpdateContent({ ...content, abstract: e.target.value })
          }
        />
      </label>

      <label className={styles.formField}>
        {profile.titlePage.keywordsLabel} (comma-separated)
        <input
          className={styles.inputControl}
          placeholder="machine learning, transformers, medical imaging"
          value={(content.indexTerms ?? []).join(', ')}
          onChange={e =>
            onUpdateContent({
              ...content,
              indexTerms: e.target.value
                .split(',')
                .map(s => s.trim())
                .filter(Boolean),
            })
          }
        />
      </label>

      <div className={styles.sectionLabel}>
        Authors & Affiliations ({authors.length})
      </div>
      {authors.map((a, idx) => (
        <div key={idx} className={styles.itemRowCard}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <strong style={{ fontSize: 12 }}>
              {a.name} {a.isCorresponding ? '(Corresponding)' : ''}
            </strong>
            <button
              type="button"
              className={styles.secondaryBtn}
              style={{ padding: '2px 7px', fontSize: 11 }}
              onClick={() =>
                onUpdateContent(
                  {
                    ...content,
                    authors: authors.filter((_, i) => i !== idx),
                  },
                  'Removed author'
                )
              }
            >
              Remove
            </button>
          </div>
          <div className={styles.mutedText}>
            {[a.department, a.institution, a.affiliation, a.email, a.orcid]
              .filter(Boolean)
              .join(' · ')}
          </div>
        </div>
      ))}

      <div className={styles.itemRowCard}>
        <input
          className={styles.inputControl}
          placeholder="Author full name"
          value={authorName}
          onChange={e => setAuthorName(e.target.value)}
        />
        <div className={styles.btnGrid2}>
          <input
            className={styles.inputControl}
            placeholder="Department"
            value={authorDept}
            onChange={e => setAuthorDept(e.target.value)}
          />
          <input
            className={styles.inputControl}
            placeholder="Institution"
            value={authorInst}
            onChange={e => setAuthorInst(e.target.value)}
          />
        </div>
        <div className={styles.btnGrid2}>
          <input
            className={styles.inputControl}
            placeholder="Email"
            value={authorEmail}
            onChange={e => setAuthorEmail(e.target.value)}
          />
          <input
            className={styles.inputControl}
            placeholder="ORCID (optional)"
            value={authorOrcid}
            onChange={e => setAuthorOrcid(e.target.value)}
          />
        </div>
        <button
          type="button"
          className={styles.primaryBtn}
          disabled={!authorName.trim()}
          onClick={() => {
            const nextAuthor: AcademicAuthorExtended = {
              name: authorName.trim(),
              department: authorDept.trim() || undefined,
              institution: authorInst.trim() || undefined,
              affiliation: [authorDept.trim(), authorInst.trim()]
                .filter(Boolean)
                .join(', '),
              email: authorEmail.trim() || undefined,
              orcid: authorOrcid.trim() || undefined,
              isCorresponding: authors.length === 0,
            };
            onUpdateContent(
              { ...content, authors: [...authors, nextAuthor] },
              `Added author ${nextAuthor.name}`
            );
            setAuthorName('');
            setAuthorDept('');
            setAuthorInst('');
            setAuthorEmail('');
            setAuthorOrcid('');
          }}
        >
          <PlusIcon /> Add Author
        </button>
      </div>
    </>
  );
};

export const TypographyAndParagraphPanel = ({
  profile,
  style,
  editorContainer,
  getSnapshot,
  onUpdateStyle,
}: Pick<
  AcademicInspectorProps,
  'profile' | 'style' | 'editorContainer' | 'getSnapshot' | 'onUpdateStyle'
>) => {
  const [customPt, setCustomPt] = useState(String(style.fontSizePt));

  return (
    <>
      <label className={styles.formField}>
        Font Family ({profile.shortName} Approved)
        <select
          className={styles.inputControl}
          value={style.fontFamily}
          onChange={e => onUpdateStyle({ fontFamily: e.target.value })}
        >
          {profile.typography.approvedFonts.map(f => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </label>

      <div className={styles.btnGrid2}>
        <label className={styles.formField}>
          Font Size (pt)
          <select
            className={styles.inputControl}
            value={
              PRESET_FONT_SIZES_PT.includes(style.fontSizePt as any)
                ? String(style.fontSizePt)
                : 'custom'
            }
            onChange={e => {
              if (e.target.value !== 'custom') {
                const pt = Number(e.target.value);
                setCustomPt(String(pt));
                onUpdateStyle({ fontSizePt: pt });
              }
            }}
          >
            {PRESET_FONT_SIZES_PT.map(sz => (
              <option key={sz} value={sz}>
                {sz} pt
              </option>
            ))}
            <option value="custom">Custom ({style.fontSizePt} pt)</option>
          </select>
        </label>

        <label className={styles.formField}>
          Font Weight
          <select
            className={styles.inputControl}
            value={style.fontWeight}
            onChange={e =>
              onUpdateStyle({
                fontWeight: e.target.value as AcademicFontWeight,
              })
            }
          >
            <option value="light">Light (300)</option>
            <option value="regular">Regular (400)</option>
            <option value="medium">Medium (500)</option>
            <option value="semibold">Semibold (600)</option>
            <option value="bold">Bold (700)</option>
            <option value="extrabold">Extra Bold (800)</option>
          </select>
        </label>
      </div>

      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <input
          className={styles.inputControl}
          type="number"
          min={6}
          max={72}
          step={0.5}
          style={{ width: 90 }}
          value={customPt}
          onChange={e => {
            setCustomPt(e.target.value);
            const val = Number(e.target.value);
            if (val >= 6 && val <= 72) onUpdateStyle({ fontSizePt: val });
          }}
        />
        <span className={styles.mutedText}>Custom pt</span>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {(
          [
            ['bold', 'B', <BoldIcon key="b" />],
            ['italic', 'I', <ItalicIcon key="i" />],
            ['underline', 'U', <UnderLineIcon key="u" />],
            ['strike', 'S', <StrikeThroughIcon key="s" />],
            ['code', 'Code', <CodeIcon key="c" />],
          ] as const
        ).map(([kind, label, icon]) => (
          <button
            key={kind}
            type="button"
            className={styles.secondaryBtn}
            style={{ padding: '4px 8px', fontSize: 12 }}
            onMouseDown={e => e.preventDefault()}
            onClick={() =>
              runInlineFormatting(editorContainer, kind, getSnapshot())
            }
          >
            {icon} {label}
          </button>
        ))}
      </div>

      <div className={styles.btnGrid2}>
        <label className={styles.formField}>
          Alignment
          <select
            className={styles.inputControl}
            value={style.paragraphAlignment}
            onChange={e =>
              onUpdateStyle({
                paragraphAlignment: e.target.value as TextAlignment,
              })
            }
          >
            <option value="left">Left</option>
            <option value="center">Center</option>
            <option value="right">Right</option>
            <option value="justify">Justified</option>
          </select>
        </label>

        <label className={styles.formField}>
          Line Spacing
          <select
            className={styles.inputControl}
            value={String(style.lineSpacing)}
            onChange={e =>
              onUpdateStyle({ lineSpacing: Number(e.target.value) })
            }
          >
            <option value="1">1.0 (Single)</option>
            <option value="1.15">1.15 (IEEE)</option>
            <option value="1.5">1.5</option>
            <option value="2">2.0 (APA / MLA)</option>
          </select>
        </label>
      </div>

      <div className={styles.btnGrid2}>
        <label className={styles.formField}>
          First-Line Indent (in)
          <input
            className={styles.inputControl}
            type="number"
            min={0}
            max={2}
            step={0.05}
            value={style.firstLineIndentInches}
            onChange={e =>
              onUpdateStyle({
                firstLineIndentInches: Math.max(0, Number(e.target.value)),
              })
            }
          />
        </label>
        <label className={styles.formField}>
          Hanging Indent (in)
          <input
            className={styles.inputControl}
            type="number"
            min={0}
            max={2}
            step={0.05}
            value={style.hangingIndentInches}
            onChange={e =>
              onUpdateStyle({
                hangingIndentInches: Math.max(0, Number(e.target.value)),
              })
            }
          />
        </label>
      </div>

      <div className={styles.btnGrid2}>
        <label className={styles.formField}>
          Space Before (pt)
          <input
            className={styles.inputControl}
            type="number"
            min={0}
            max={48}
            step={1}
            value={style.paragraphSpacingBeforePt}
            onChange={e =>
              onUpdateStyle({
                paragraphSpacingBeforePt: Math.max(0, Number(e.target.value)),
              })
            }
          />
        </label>
        <label className={styles.formField}>
          Space After (pt)
          <input
            className={styles.inputControl}
            type="number"
            min={0}
            max={48}
            step={1}
            value={style.paragraphSpacingAfterPt}
            onChange={e =>
              onUpdateStyle({
                paragraphSpacingAfterPt: Math.max(0, Number(e.target.value)),
              })
            }
          />
        </label>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
          }}
        >
          <input
            type="checkbox"
            checked={style.keepWithNext}
            onChange={e => onUpdateStyle({ keepWithNext: e.target.checked })}
          />
          Keep heading with next paragraph
        </label>
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
          }}
        >
          <input
            type="checkbox"
            checked={style.widowOrphanControl}
            onChange={e =>
              onUpdateStyle({ widowOrphanControl: e.target.checked })
            }
          />
          Widow & orphan line control
        </label>
      </div>
    </>
  );
};

export const PageLayoutAndColumnsPanel = ({
  style,
  editorContainer,
  getSnapshot,
  onCursorMoved,
  onUpdateStyle,
}: Pick<
  AcademicInspectorProps,
  | 'style'
  | 'editorContainer'
  | 'getSnapshot'
  | 'onCursorMoved'
  | 'onUpdateStyle'
>) => (
  <>
    <div className={styles.btnGrid2}>
      <label className={styles.formField}>
        Paper Size
        <select
          className={styles.inputControl}
          value={style.paperSize}
          onChange={e => {
            const size = e.target.value as 'us-letter' | 'a4' | 'custom';
            const dims = resolveEffectivePageDimensions(
              size,
              style.orientation
            );
            onUpdateStyle({
              paperSize: size,
              pageWidthInches: dims.widthInches,
              pageHeightInches: dims.heightInches,
            });
          }}
        >
          <option value="us-letter">US Letter (8.5×11 in)</option>
          <option value="a4">A4 (8.27×11.69 in)</option>
          <option value="custom">Custom</option>
        </select>
      </label>

      <label className={styles.formField}>
        Orientation
        <select
          className={styles.inputControl}
          value={style.orientation}
          onChange={e => {
            const orientation = e.target.value as 'portrait' | 'landscape';
            const dims = resolveEffectivePageDimensions(
              style.paperSize,
              orientation,
              style.pageWidthInches,
              style.pageHeightInches
            );
            onUpdateStyle({
              orientation,
              pageWidthInches: dims.widthInches,
              pageHeightInches: dims.heightInches,
            });
          }}
        >
          <option value="portrait">Portrait</option>
          <option value="landscape">Landscape</option>
        </select>
      </label>
    </div>

    <div className={styles.btnGrid2}>
      <label className={styles.formField}>
        Columns
        <select
          className={styles.inputControl}
          value={String(style.columnCount)}
          onChange={e =>
            onUpdateStyle({ columnCount: Number(e.target.value) as 1 | 2 | 3 })
          }
        >
          <option value="1">1 Column</option>
          <option value="2">2 Columns (IEEE / ACM)</option>
          <option value="3">3 Columns</option>
        </select>
      </label>

      <label className={styles.formField}>
        Column Gap (in)
        <input
          className={styles.inputControl}
          type="number"
          min={0}
          max={1.5}
          step={0.05}
          value={style.columnGapInches}
          onChange={e =>
            onUpdateStyle({
              columnGapInches: Math.max(0, Number(e.target.value)),
            })
          }
        />
      </label>
    </div>

    <div className={styles.btnGrid2}>
      <label className={styles.formField}>
        Top Margin (in)
        <input
          className={styles.inputControl}
          type="number"
          min={0.25}
          max={3}
          step={0.05}
          value={style.marginTopInches}
          onChange={e =>
            onUpdateStyle({
              marginTopInches: Math.max(0.25, Number(e.target.value)),
            })
          }
        />
      </label>
      <label className={styles.formField}>
        Bottom Margin (in)
        <input
          className={styles.inputControl}
          type="number"
          min={0.25}
          max={3}
          step={0.05}
          value={style.marginBottomInches}
          onChange={e =>
            onUpdateStyle({
              marginBottomInches: Math.max(0.25, Number(e.target.value)),
            })
          }
        />
      </label>
      <label className={styles.formField}>
        Left Margin (in)
        <input
          className={styles.inputControl}
          type="number"
          min={0.25}
          max={3}
          step={0.05}
          value={style.marginLeftInches}
          onChange={e =>
            onUpdateStyle({
              marginLeftInches: Math.max(0.25, Number(e.target.value)),
            })
          }
        />
      </label>
      <label className={styles.formField}>
        Right Margin (in)
        <input
          className={styles.inputControl}
          type="number"
          min={0.25}
          max={3}
          step={0.05}
          value={style.marginRightInches}
          onChange={e =>
            onUpdateStyle({
              marginRightInches: Math.max(0.25, Number(e.target.value)),
            })
          }
        />
      </label>
    </div>

    <label className={styles.formField}>
      Running Header Text
      <input
        className={styles.inputControl}
        placeholder="RUNNING TITLE OR {LastName}"
        value={style.runningHeaderText ?? ''}
        onChange={e =>
          onUpdateStyle({
            runningHeaderText: e.target.value,
            showRunningHeader: Boolean(e.target.value.trim()),
          })
        }
      />
    </label>

    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      <label
        style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
      >
        <input
          type="checkbox"
          checked={style.showPageNumbers}
          onChange={e => onUpdateStyle({ showPageNumbers: e.target.checked })}
        />
        Show Page Numbers
      </label>
      <button
        type="button"
        className={styles.secondaryBtn}
        style={{ padding: '4px 9px', fontSize: 11.5 }}
        onMouseDown={e => e.preventDefault()}
        onClick={() =>
          insertAcademicBlock(
            editorContainer,
            'divider',
            getSnapshot(),
            onCursorMoved
          )
        }
      >
        + Page / Section Break
      </button>
    </div>
  </>
);

export const HeadingsAndTocPanel = ({
  content,
  profile,
}: Pick<AcademicInspectorProps, 'content' | 'profile'>) => {
  const toc = buildTableOfContents(content.sections ?? [], profile);
  return (
    <>
      <div className={styles.sectionLabel}>
        Heading Hierarchy ({profile.shortName})
      </div>
      {profile.headings.map(h => (
        <div
          key={h.level}
          className={styles.itemRowCard}
          style={{ padding: '5px 8px' }}
        >
          <div style={{ fontSize: 12, fontWeight: 600 }}>
            H{h.level}: {h.label}
          </div>
          <div className={styles.mutedText}>
            {h.fontSizePt}pt · {h.alignment} ·{' '}
            {h.italic ? 'italic' : h.fontWeight}
          </div>
        </div>
      ))}
      <div className={styles.sectionLabel}>
        Automatic Table of Contents ({toc.length})
      </div>
      {toc.length === 0 ? (
        <div className={styles.mutedText}>No headings detected yet.</div>
      ) : (
        toc.map(item => (
          <div
            key={item.id}
            style={{
              fontSize: 12,
              paddingLeft: (item.level - 1) * 10,
              lineHeight: 1.4,
            }}
          >
            {item.numberedTitle}
          </div>
        ))
      )}
    </>
  );
};

export const FiguresManagerPanel = ({
  content,
  profile,
  editorContainer,
  getSnapshot,
  onCursorMoved,
  onUpdateContent,
  onRunAiOnSelection,
}: Pick<
  AcademicInspectorProps,
  | 'content'
  | 'profile'
  | 'editorContainer'
  | 'getSnapshot'
  | 'onCursorMoved'
  | 'onUpdateContent'
  | 'onRunAiOnSelection'
>) => {
  const [caption, setCaption] = useState('');
  const [altText, setAltText] = useState('');
  const [source, setSource] = useState('');
  const [position, setPosition] = useState(
    getAllowedFigurePositions(profile)[0] ?? 'top-column'
  );
  const [widthPct, setWidthPct] = useState(100);
  const figures = (content.figures ?? []) as AcademicFigureExtended[];
  const allowedPositions = getAllowedFigurePositions(profile);

  return (
    <>
      <div className={styles.btnGrid2}>
        <button
          type="button"
          className={styles.primaryBtn}
          onMouseDown={e => e.preventDefault()}
          onClick={() =>
            insertAcademicBlock(
              editorContainer,
              'figure',
              getSnapshot(),
              onCursorMoved
            )
          }
        >
          <PlusIcon /> Upload Image
        </button>
        <button
          type="button"
          className={styles.secondaryBtn}
          onMouseDown={e => e.preventDefault()}
          onClick={() => {
            const nextNum = figures.length + 1;
            const fig: AcademicFigureExtended = {
              id: `fig-${Date.now()}`,
              number: nextNum,
              caption: caption.trim() || `Experimental Architecture ${nextNum}`,
              altText: altText.trim() || undefined,
              source: source.trim() || undefined,
              position,
              widthPercent: widthPct,
              alignment: 'center',
              maintainAspectRatio: true,
              dpi: 300,
            };
            const rendered = formatFigureCaption(fig, profile);
            onUpdateContent(
              { ...content, figures: [...figures, fig] },
              `Registered ${rendered.label}`
            );
            insertTextAtCursor(
              editorContainer,
              ` (${formatFigureReferencePhrase(nextNum, profile)})`,
              getSnapshot(),
              onCursorMoved
            );
            setCaption('');
            setAltText('');
            setSource('');
          }}
        >
          Register & Cite Fig.
        </button>
      </div>

      <input
        className={styles.inputControl}
        placeholder="Figure caption title..."
        value={caption}
        onChange={e => setCaption(e.target.value)}
      />
      <div className={styles.btnGrid2}>
        <select
          className={styles.inputControl}
          value={position}
          onChange={e => setPosition(e.target.value as any)}
        >
          {allowedPositions.map(pos => (
            <option key={pos} value={pos}>
              {pos}
            </option>
          ))}
        </select>
        <input
          className={styles.inputControl}
          type="number"
          min={20}
          max={100}
          value={widthPct}
          onChange={e => setWidthPct(Number(e.target.value))}
          title="Width %"
        />
      </div>
      <div className={styles.btnGrid2}>
        <input
          className={styles.inputControl}
          placeholder="Alt text (accessibility)"
          value={altText}
          onChange={e => setAltText(e.target.value)}
        />
        <input
          className={styles.inputControl}
          placeholder="Source / Attribution"
          value={source}
          onChange={e => setSource(e.target.value)}
        />
      </div>

      {figures.map((fig, idx) => {
        const cap = formatFigureCaption(fig, profile);
        return (
          <div key={fig.id} className={styles.itemRowCard}>
            <div style={{ fontSize: 12, fontWeight: 600 }}>{cap.fullText}</div>
            <div className={styles.mutedText}>
              Position: {fig.position || 'top-column'} · Width:{' '}
              {fig.widthPercent ?? 100}% · {fig.dpi ?? 300} DPI
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={styles.secondaryBtn}
                style={{ padding: '2px 7px', fontSize: 11 }}
                onMouseDown={e => e.preventDefault()}
                onClick={() =>
                  insertTextAtCursor(
                    editorContainer,
                    ` ${formatFigureReferencePhrase(fig.number, profile)}`,
                    getSnapshot(),
                    onCursorMoved
                  )
                }
              >
                Cite {formatFigureReferencePhrase(fig.number, profile)}
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                style={{ padding: '2px 7px', fontSize: 11 }}
                onClick={() => {
                  const remaining = figures.filter((_, i) => i !== idx);
                  const renum = renumberFiguresAndReferences(
                    remaining,
                    content.sections ?? [],
                    content.abstract
                  );
                  onUpdateContent(
                    {
                      ...content,
                      figures: renum.figures,
                      sections: renum.sections,
                      abstract: renum.abstract,
                    },
                    'Removed figure & updated figure numbers'
                  );
                }}
              >
                Delete & Renumber
              </button>
            </div>
          </div>
        );
      })}

      <button
        type="button"
        className={styles.secondaryBtn}
        onClick={() =>
          onRunAiOnSelection(
            'Suggest a clear academic caption and alt text based strictly on this figure description.'
          )
        }
      >
        <AiOutlineIcon /> AI Figure Caption Assistant
      </button>
    </>
  );
};

export const TablesManagerPanel = ({
  content,
  profile,
  editorContainer,
  getSnapshot,
  onCursorMoved,
  onUpdateContent,
}: Pick<
  AcademicInspectorProps,
  | 'content'
  | 'profile'
  | 'editorContainer'
  | 'getSnapshot'
  | 'onCursorMoved'
  | 'onUpdateContent'
>) => {
  const [title, setTitle] = useState('');
  const [csvRaw, setCsvRaw] = useState('');
  const tables = (content.tables ?? []) as AcademicTableExtended[];

  return (
    <>
      <button
        type="button"
        className={styles.primaryBtn}
        onMouseDown={e => e.preventDefault()}
        onClick={() =>
          insertAcademicBlock(
            editorContainer,
            'table',
            getSnapshot(),
            onCursorMoved
          )
        }
      >
        <PlusIcon /> Insert Editable Table Block
      </button>

      <input
        className={styles.inputControl}
        placeholder="Table title / caption..."
        value={title}
        onChange={e => setTitle(e.target.value)}
      />
      <textarea
        className={styles.textareaControl}
        placeholder="Paste CSV or Excel TSV rows (Model, Accuracy, F1)..."
        value={csvRaw}
        onChange={e => setCsvRaw(e.target.value)}
      />
      <button
        type="button"
        className={styles.secondaryBtn}
        onClick={() => {
          const parsed = parseCsvOrTsvToTable(
            csvRaw.trim() ||
              'Model,Accuracy,F1\nBaseline,84.2%,0.83\nProposed,92.6%,0.92'
          );
          const nextNum = tables.length + 1;
          const tbl: AcademicTableExtended = {
            id: `tbl-${Date.now()}`,
            number: nextNum,
            caption: title.trim() || `Experimental Comparison ${nextNum}`,
            headers: parsed.headers,
            rows: parsed.rows,
            borderStyle: profile.captions.tableBorderStyle,
          };
          onUpdateContent(
            { ...content, tables: [...tables, tbl] },
            `Imported ${formatTableReferencePhrase(nextNum, profile)}`
          );
          setTitle('');
          setCsvRaw('');
        }}
      >
        Import CSV / Excel into Structured Table
      </button>

      {tables.map((tbl, idx) => {
        const cap = formatTableCaption(tbl, profile);
        return (
          <div key={tbl.id} className={styles.itemRowCard}>
            <div style={{ fontSize: 12, fontWeight: 600 }}>
              {cap.label}: {cap.title}
            </div>
            <div className={styles.mutedText}>
              {tbl.rows.length} rows × {tbl.headers.length} cols (
              {tbl.borderStyle || profile.captions.tableBorderStyle})
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              <button
                type="button"
                className={styles.secondaryBtn}
                style={{ padding: '2px 7px', fontSize: 11 }}
                onClick={() => {
                  const next = tables.map((t, i) =>
                    i === idx ? addTableRow(t) : t
                  );
                  onUpdateContent({ ...content, tables: next });
                }}
              >
                +Row
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                style={{ padding: '2px 7px', fontSize: 11 }}
                onClick={() => {
                  const next = tables.map((t, i) =>
                    i === idx ? removeTableRow(t, t.rows.length - 1) : t
                  );
                  onUpdateContent({ ...content, tables: next });
                }}
              >
                -Row
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                style={{ padding: '2px 7px', fontSize: 11 }}
                onClick={() => {
                  const next = tables.map((t, i) =>
                    i === idx ? addTableColumn(t) : t
                  );
                  onUpdateContent({ ...content, tables: next });
                }}
              >
                +Col
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                style={{ padding: '2px 7px', fontSize: 11 }}
                onClick={() => {
                  const next = tables.map((t, i) =>
                    i === idx ? removeTableColumn(t, t.headers.length - 1) : t
                  );
                  onUpdateContent({ ...content, tables: next });
                }}
              >
                -Col
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                style={{ padding: '2px 7px', fontSize: 11 }}
                onMouseDown={e => e.preventDefault()}
                onClick={() =>
                  insertTextAtCursor(
                    editorContainer,
                    ` ${formatTableReferencePhrase(tbl.number, profile)}`,
                    getSnapshot(),
                    onCursorMoved
                  )
                }
              >
                Cite
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                style={{ padding: '2px 7px', fontSize: 11 }}
                onClick={() => {
                  const remaining = tables.filter((_, i) => i !== idx);
                  const renum = renumberTablesAndReferences(
                    remaining,
                    content.sections ?? [],
                    content.abstract
                  );
                  onUpdateContent({
                    ...content,
                    tables: renum.tables,
                    sections: renum.sections,
                    abstract: renum.abstract,
                  });
                }}
              >
                Del
              </button>
            </div>
          </div>
        );
      })}
    </>
  );
};

export const EquationsAndAlgorithmsPanel = ({
  content,
  editorContainer,
  getSnapshot,
  onCursorMoved,
  onUpdateContent,
}: Pick<
  AcademicInspectorProps,
  | 'content'
  | 'editorContainer'
  | 'getSnapshot'
  | 'onCursorMoved'
  | 'onUpdateContent'
>) => {
  const [latexInput, setLatexInput] = useState('y = \\sigma(W x + b)');
  const [algoTitle, setAlgoTitle] = useState('Training Procedure');
  const [algoLang, setAlgoLang] =
    useState<AcademicAlgorithm['language']>('python');
  const equations = (content.equations ?? []) as AcademicEquationExtended[];
  const algorithms = (content.algorithms ?? []) as AcademicAlgorithm[];

  return (
    <>
      <div className={styles.sectionLabel}>Visual Equation Templates</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {EQUATION_TEMPLATE_PRESETS.slice(0, 12).map(preset => (
          <button
            key={preset.id}
            type="button"
            className={styles.secondaryBtn}
            style={{ padding: '3px 7px', fontSize: 11.5 }}
            title={preset.label}
            onClick={() =>
              setLatexInput(prev =>
                prev ? `${prev} ${preset.latex}` : preset.latex
              )
            }
          >
            {preset.symbol}
          </button>
        ))}
      </div>

      <input
        className={styles.inputControl}
        placeholder="LaTeX formula..."
        value={latexInput}
        onChange={e => setLatexInput(e.target.value)}
      />

      <div className={styles.btnGrid2}>
        <button
          type="button"
          className={styles.primaryBtn}
          onMouseDown={e => e.preventDefault()}
          onClick={() => {
            const nextNum = equations.length + 1;
            const eq: AcademicEquationExtended = {
              id: `eq-${Date.now()}`,
              number: nextNum,
              latex: latexInput.trim() || 'E = mc^2',
              displayMode: 'display',
            };
            insertBlocksAtCursor(
              editorContainer,
              [{ flavour: 'affine:latex', props: { latex: eq.latex } }],
              getSnapshot(),
              onCursorMoved
            );
            onUpdateContent(
              { ...content, equations: [...equations, eq] },
              `Inserted Equation (${nextNum})`
            );
          }}
        >
          Insert Display ({equations.length + 1})
        </button>
        <button
          type="button"
          className={styles.secondaryBtn}
          onMouseDown={e => e.preventDefault()}
          onClick={() =>
            insertAcademicBlock(
              editorContainer,
              'equation',
              getSnapshot(),
              onCursorMoved
            )
          }
        >
          Interactive Editor
        </button>
      </div>

      {equations.map((eq, idx) => (
        <div key={eq.id} className={styles.itemRowCard}>
          <div style={{ fontSize: 12, fontFamily: 'monospace' }}>
            ({eq.number}) {eq.latex}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={styles.secondaryBtn}
              style={{ padding: '2px 7px', fontSize: 11 }}
              onMouseDown={e => e.preventDefault()}
              onClick={() =>
                insertTextAtCursor(
                  editorContainer,
                  ` Equation (${eq.number})`,
                  getSnapshot(),
                  onCursorMoved
                )
              }
            >
              Cite ({eq.number})
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              style={{ padding: '2px 7px', fontSize: 11 }}
              onClick={() => {
                const remaining = equations.filter((_, i) => i !== idx);
                const renum = renumberEquationsAndReferences(
                  remaining,
                  content.sections ?? [],
                  content.abstract
                );
                onUpdateContent({
                  ...content,
                  equations: renum.equations,
                  sections: renum.sections,
                  abstract: renum.abstract,
                });
              }}
            >
              Delete
            </button>
          </div>
        </div>
      ))}

      <div className={styles.sectionLabel}>Algorithms & Code</div>
      <div className={styles.btnGrid2}>
        <input
          className={styles.inputControl}
          placeholder="Algorithm title"
          value={algoTitle}
          onChange={e => setAlgoTitle(e.target.value)}
        />
        <select
          className={styles.inputControl}
          value={algoLang}
          onChange={e =>
            setAlgoLang(e.target.value as AcademicAlgorithm['language'])
          }
        >
          <option value="python">Python</option>
          <option value="java">Java</option>
          <option value="c">C</option>
          <option value="cpp">C++</option>
          <option value="javascript">JavaScript</option>
          <option value="sql">SQL</option>
          <option value="matlab">MATLAB</option>
          <option value="pseudocode">Pseudocode</option>
        </select>
      </div>
      <button
        type="button"
        className={styles.secondaryBtn}
        onMouseDown={e => e.preventDefault()}
        onClick={() => {
          const nextNum = algorithms.length + 1;
          const algo: AcademicAlgorithm = {
            id: `algo-${Date.now()}`,
            number: nextNum,
            title: algoTitle.trim() || `Algorithm ${nextNum}`,
            language: algoLang,
            inputs: ['Dataset D'],
            outputs: ['Model parameters theta*'],
            steps: [
              'Initialize parameters',
              'Iterate until convergence',
              'Return theta*',
            ],
            showLineNumbers: true,
          };
          insertAcademicBlock(
            editorContainer,
            'algorithm',
            getSnapshot(),
            onCursorMoved
          );
          onUpdateContent(
            { ...content, algorithms: [...algorithms, algo] },
            `Added Algorithm ${nextNum}`
          );
        }}
      >
        + Insert Algorithm / Code Block
      </button>
    </>
  );
};

export const CaptionsAndNotesPanel = ({
  content,
  editorContainer,
  getSnapshot,
  onCursorMoved,
  onUpdateContent,
}: Pick<
  AcademicInspectorProps,
  | 'content'
  | 'editorContainer'
  | 'getSnapshot'
  | 'onCursorMoved'
  | 'onUpdateContent'
>) => {
  const [noteText, setNoteText] = useState('');
  const [noteKind, setNoteKind] =
    useState<AcademicFootnote['kind']>('footnote');
  const footnotes = (content.footnotes ?? []) as AcademicFootnote[];

  return (
    <>
      <select
        className={styles.inputControl}
        value={noteKind}
        onChange={e => setNoteKind(e.target.value as AcademicFootnote['kind'])}
      >
        <option value="footnote">Footnote</option>
        <option value="endnote">Endnote</option>
        <option value="copyright">Copyright / Attribution Note</option>
      </select>
      <textarea
        className={styles.textareaControl}
        placeholder="Footnote, source note, or copyright notice..."
        value={noteText}
        onChange={e => setNoteText(e.target.value)}
      />
      <button
        type="button"
        className={styles.primaryBtn}
        disabled={!noteText.trim()}
        onMouseDown={e => e.preventDefault()}
        onClick={() => {
          const nextNum = footnotes.length + 1;
          const fn: AcademicFootnote = {
            id: `fn-${Date.now()}`,
            number: nextNum,
            text: noteText.trim(),
            kind: noteKind,
          };
          onUpdateContent(
            { ...content, footnotes: [...footnotes, fn] },
            `Added ${noteKind} ${nextNum}`
          );
          insertTextAtCursor(
            editorContainer,
            ` [${noteKind === 'footnote' ? `fn:${nextNum}` : noteKind}:${fn.text}]`,
            getSnapshot(),
            onCursorMoved
          );
          setNoteText('');
        }}
      >
        Insert Note at Cursor
      </button>

      {footnotes.map(fn => (
        <div key={fn.id} className={styles.itemRowCard}>
          <div style={{ fontSize: 12 }}>
            <strong>
              {fn.kind.toUpperCase()} {fn.number}:
            </strong>{' '}
            {fn.text}
          </div>
        </div>
      ))}
    </>
  );
};

export const ValidationInspectorPanel = ({
  issues,
  onFocusIssueTarget,
}: Pick<AcademicInspectorProps, 'issues' | 'onFocusIssueTarget'>) =>
  issues.length === 0 ? (
    <div className={styles.badgeSuccess}>
      No typography, structural, figure, table, equation, or citation issues
      found.
    </div>
  ) : (
    issues.map(issue => (
      <button
        key={issue.id}
        type="button"
        className={styles.edgelessListItem}
        style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 3 }}
        onClick={() => onFocusIssueTarget(issue)}
      >
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            fontWeight: 600,
          }}
        >
          <WarningIcon style={{ fontSize: 13 }} />
          <span>
            [{issue.severity.toUpperCase()}] {issue.category}
          </span>
        </span>
        <span className={styles.mutedText} style={{ textAlign: 'left' }}>
          {issue.message}
        </span>
      </button>
    ))
  );
