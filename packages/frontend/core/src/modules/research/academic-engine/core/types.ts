import type { CitationStyleType, ResearchTemplateType } from '../../types';

export type AcademicFormatId =
  | 'ieee_conference'
  | 'ieee_journal'
  | 'apa_7_student'
  | 'apa_7_professional'
  | 'mla_9'
  | 'chicago_notes'
  | 'chicago_author_date'
  | 'acm_sigconf'
  | 'springer_lncs'
  | 'generic_academic';

export type AcademicFormatFamily =
  | 'ieee'
  | 'apa'
  | 'mla'
  | 'chicago'
  | 'acm'
  | 'springer'
  | 'generic';

export type AcademicFontWeight =
  | 'light'
  | 'regular'
  | 'medium'
  | 'semibold'
  | 'bold'
  | 'extrabold';

export type TextAlignment = 'left' | 'center' | 'right' | 'justify';

export type HeadingCapitalization =
  | 'none'
  | 'uppercase'
  | 'titlecase'
  | 'smallcaps';

export type HeadingNumberingScheme =
  | 'roman'
  | 'alpha_upper'
  | 'numeric_paren'
  | 'alpha_paren'
  | 'decimal'
  | 'none';

export type FigurePositionOption =
  | 'inline'
  | 'top-column'
  | 'bottom-column'
  | 'full-width'
  | 'page-top'
  | 'side-by-side'
  | 'subfigure';

export type TableBorderStyle =
  | 'ieee_horizontal'
  | 'apa_booktabs'
  | 'grid'
  | 'minimal';

export type PagePaperSize = 'us-letter' | 'a4' | 'custom';
export type PageOrientation = 'portrait' | 'landscape';

export interface AcademicHeadingLevelRule {
  level: 1 | 2 | 3 | 4 | 5;
  label: string;
  fontFamily: string;
  fontSizePt: number;
  fontWeight: AcademicFontWeight;
  italic: boolean;
  alignment: TextAlignment;
  capitalization: HeadingCapitalization;
  numbering: HeadingNumberingScheme;
  spacingBeforePt: number;
  spacingAfterPt: number;
  indentInches: number;
  keepWithNext: boolean;
  inlineRunIn?: boolean;
}

export interface AcademicTypographyProfile {
  approvedFonts: string[];
  defaultFontFamily: string;
  bodyFontSizePt: number;
  bodyFontWeight: AcademicFontWeight;
  lineSpacing: number;
  characterSpacingEm: number;
  paragraphAlignment: TextAlignment;
  firstLineIndentInches: number;
  hangingIndentInches: number;
  leftIndentInches: number;
  rightIndentInches: number;
  paragraphSpacingBeforePt: number;
  paragraphSpacingAfterPt: number;
  keepWithNext: boolean;
  keepLinesTogether: boolean;
  widowOrphanControl: boolean;
  supportsSmallCaps: boolean;
}

export interface AcademicPageLayoutProfile {
  paperSize: PagePaperSize;
  widthInches: number;
  heightInches: number;
  orientation: PageOrientation;
  marginTopInches: number;
  marginBottomInches: number;
  marginLeftInches: number;
  marginRightInches: number;
  gutterInches: number;
  columnCount: 1 | 2 | 3;
  columnGapInches: number;
  headerDistanceInches: number;
  footerDistanceInches: number;
  showRunningHeader: boolean;
  runningHeaderTemplate: string;
  showPageNumbers: boolean;
  pageNumberPosition: 'top-right' | 'top-center' | 'bottom-center' | 'bottom-right';
  firstPageDifferentHeader: boolean;
}

export interface AcademicTitlePageProfile {
  hasSeparateTitlePage: boolean;
  variantLabel: string;
  titleFontSizePt: number;
  titleFontWeight: AcademicFontWeight;
  titleAlignment: TextAlignment;
  titleCapitalization: HeadingCapitalization;
  titleLineSpacing: number;
  titleSpacingBeforePt: number;
  titleSpacingAfterPt: number;
  authorFontSizePt: number;
  affiliationFontSizePt: number;
  authorLayout: 'centered-columns' | 'stacked-centered' | 'first-page-header';
  supportsOrcid: boolean;
  supportsCorrespondingAuthor: boolean;
  supportsEqualContribution: boolean;
  supportsCourseMetadata: boolean;
  abstractHeadingStyle: 'ieee-run-in' | 'centered-bold' | 'left-bold' | 'none';
  keywordsLabel: 'Index Terms' | 'Keywords' | 'CCS Concepts & Keywords';
}

export interface AcademicCaptionProfile {
  figureCaptionPlacement: 'below' | 'above';
  figureLabelPattern: string; // e.g. "Fig. {n}." or "Figure {n}"
  figureCaptionItalicTitle: boolean;
  figureCaptionFontSizePt: number;
  tableCaptionPlacement: 'above' | 'below';
  tableLabelPattern: string; // e.g. "TABLE {R}" or "Table {n}"
  tableCaptionUppercase: boolean;
  tableCaptionItalicTitle: boolean;
  tableCaptionFontSizePt: number;
  tableBorderStyle: TableBorderStyle;
  algorithmLabelPattern: string;
  allowedFigurePositions: FigurePositionOption[];
}

export interface AcademicCitationProfile {
  style: CitationStyleType;
  inTextPattern: 'numeric-bracket' | 'author-date' | 'author-page' | 'note-superscript';
  bibliographyHeading: 'REFERENCES' | 'References' | 'Works Cited' | 'Bibliography';
  bibliographyHangingIndentInches: number;
  bibliographyFontSizePt: number;
  supportsFootnotes: boolean;
  supportsEndnotes: boolean;
}

export interface AcademicExportProfile {
  latexDocumentClass: string;
  latexClassOptions: string[];
  latexPackages: string[];
  typstPaper: 'us-letter' | 'a4';
  requiresTableOfContents: boolean;
}

export interface AcademicFormatProfile {
  id: AcademicFormatId;
  family: AcademicFormatFamily;
  displayName: string;
  shortName: string;
  templateType: ResearchTemplateType;
  description: string;
  lockedStandard: boolean;
  typography: AcademicTypographyProfile;
  pageLayout: AcademicPageLayoutProfile;
  titlePage: AcademicTitlePageProfile;
  headings: AcademicHeadingLevelRule[];
  captions: AcademicCaptionProfile;
  citations: AcademicCitationProfile;
  exportSpec: AcademicExportProfile;
  requiredSections: string[];
}

export interface AcademicAuthorExtended {
  id?: string;
  name: string;
  department?: string;
  institution?: string;
  affiliation?: string;
  city?: string;
  country?: string;
  email?: string;
  orcid?: string;
  affiliationIds?: string[];
  isCorresponding?: boolean;
  equalContribution?: boolean;
}

export interface AcademicFigureExtended {
  id: string;
  number: number;
  caption: string;
  description?: string;
  source?: string;
  attribution?: string;
  notes?: string;
  altText?: string;
  imageUrl?: string;
  format?: 'png' | 'jpg' | 'jpeg' | 'svg' | 'tiff' | 'pdf';
  position?: FigurePositionOption;
  alignment?: 'left' | 'center' | 'right';
  widthPercent?: number;
  heightPx?: number;
  maintainAspectRatio?: boolean;
  rotationDeg?: number;
  cropSpec?: { top: number; right: number; bottom: number; left: number };
  dpi?: number;
  borderEnabled?: boolean;
}

export interface AcademicTableCellSpan {
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
}

export interface AcademicTableExtended {
  id: string;
  number: number;
  caption: string;
  description?: string;
  source?: string;
  notes?: string;
  footnotes?: string[];
  headers: string[];
  rows: string[][];
  hasHeaderRow?: boolean;
  hasHeaderColumn?: boolean;
  alignment?: TextAlignment;
  verticalAlignment?: 'top' | 'middle' | 'bottom';
  widthPercent?: number;
  fontSizePt?: number;
  cellPaddingPx?: number;
  borderStyle?: TableBorderStyle;
  mergedCells?: AcademicTableCellSpan[];
  spanMultiplePages?: boolean;
}

export interface AcademicEquationExtended {
  id: string;
  number: number;
  latex: string;
  label?: string;
  displayMode?: 'display' | 'inline';
  alignment?: TextAlignment;
  description?: string;
}

export interface AcademicAlgorithm {
  id: string;
  number: number;
  title: string;
  language:
    | 'python'
    | 'java'
    | 'c'
    | 'cpp'
    | 'javascript'
    | 'sql'
    | 'matlab'
    | 'pseudocode';
  inputs: string[];
  outputs: string[];
  steps: string[];
  code?: string;
  showLineNumbers?: boolean;
}

export interface AcademicFootnote {
  id: string;
  number: number;
  text: string;
  kind: 'footnote' | 'endnote' | 'copyright';
  targetSectionId?: string;
}

export interface AcademicTitlePageMetadata {
  runningHead?: string;
  courseName?: string;
  instructorName?: string;
  dueDate?: string;
  authorNote?: string;
  ccsConcepts?: string[];
  conferenceName?: string;
  copyrightNotice?: string;
}

export interface AcademicStyleCustomization {
  formatId: AcademicFormatId;
  fontFamily: string;
  fontSizePt: number;
  fontWeight: AcademicFontWeight;
  lineSpacing: number;
  characterSpacingEm: number;
  paragraphAlignment: TextAlignment;
  firstLineIndentInches: number;
  hangingIndentInches: number;
  leftIndentInches: number;
  rightIndentInches: number;
  paragraphSpacingBeforePt: number;
  paragraphSpacingAfterPt: number;
  keepWithNext: boolean;
  keepLinesTogether: boolean;
  widowOrphanControl: boolean;
  paperSize: PagePaperSize;
  pageWidthInches: number;
  pageHeightInches: number;
  orientation: PageOrientation;
  marginTopInches: number;
  marginBottomInches: number;
  marginLeftInches: number;
  marginRightInches: number;
  gutterInches: number;
  columnCount: 1 | 2 | 3;
  columnGapInches: number;
  showRunningHeader: boolean;
  runningHeaderText: string;
  showPageNumbers: boolean;
  textTransform?: 'none' | 'small-caps' | 'uppercase';
  textColor?: string;
  highlightColor?: string;
  includeTableOfContents?: boolean;
}

export interface AcademicEngineValidationIssue {
  id: string;
  severity: 'error' | 'warning' | 'suggestion';
  category:
    | 'Typography'
    | 'Document'
    | 'Headings'
    | 'Figures'
    | 'Tables'
    | 'Equations'
    | 'Citations'
    | 'References'
    | 'Export';
  message: string;
  targetArea:
    | 'typography'
    | 'title'
    | 'authors'
    | 'abstract'
    | 'indexTerms'
    | 'layout'
    | 'section'
    | 'figure'
    | 'table'
    | 'equation'
    | 'references'
    | 'export';
  targetId?: string;
  autoFixAvailable?: boolean;
}

export interface FormatConversionResult {
  sourceFormatId: AcademicFormatId;
  targetFormatId: AcademicFormatId;
  warnings: string[];
  preservedElements: {
    sections: number;
    figures: number;
    tables: number;
    equations: number;
    citations: number;
    references: number;
  };
}
