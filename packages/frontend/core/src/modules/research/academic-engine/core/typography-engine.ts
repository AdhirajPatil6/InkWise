import type {
  AcademicFontWeight,
  AcademicFormatProfile,
  AcademicStyleCustomization,
} from './types';

export const PRESET_FONT_SIZES_PT = [
  8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24,
] as const;

export const FONT_WEIGHT_TO_CSS: Record<AcademicFontWeight, number> = {
  light: 300,
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
  extrabold: 800,
};

export const FONT_FAMILY_CSS_STACKS: Record<string, string> = {
  'Times New Roman': '"Times New Roman", "Liberation Serif", Times, Georgia, serif',
  Arial: 'Arial, Helvetica, "Liberation Sans", sans-serif',
  Calibri: 'Calibri, "Carlito", "Segoe UI", Arial, sans-serif',
  Helvetica: 'Helvetica, Arial, "Liberation Sans", sans-serif',
  Georgia: 'Georgia, Cambria, "Times New Roman", serif',
  Cambria: 'Cambria, Georgia, "Times New Roman", serif',
  'Computer Modern': '"Computer Modern Serif", "Latin Modern Roman", "Lora", Georgia, serif',
  Libertine: '"Linux Libertine O", "Libertinus Serif", "Lora", Georgia, serif',
  Lora: '"Lora", Georgia, "Times New Roman", serif',
  Inter: '"Inter", system-ui, -apple-system, sans-serif',
  Garamond: 'Garamond, "EB Garamond", Georgia, serif',
  'Lucida Sans Unicode': '"Lucida Sans Unicode", "Lucida Grande", sans-serif',
};

export function resolveFontFamilyCss(fontName: string): string {
  return (
    FONT_FAMILY_CSS_STACKS[fontName] ??
    `"${fontName}", "Times New Roman", Georgia, serif`
  );
}

export function buildDefaultStyleCustomization(
  profile: AcademicFormatProfile
): AcademicStyleCustomization {
  return {
    formatId: profile.id,
    fontFamily: profile.typography.defaultFontFamily,
    fontSizePt: profile.typography.bodyFontSizePt,
    fontWeight: profile.typography.bodyFontWeight,
    lineSpacing: profile.typography.lineSpacing,
    characterSpacingEm: profile.typography.characterSpacingEm,
    paragraphAlignment: profile.typography.paragraphAlignment,
    firstLineIndentInches: profile.typography.firstLineIndentInches,
    hangingIndentInches: profile.typography.hangingIndentInches,
    leftIndentInches: profile.typography.leftIndentInches,
    rightIndentInches: profile.typography.rightIndentInches,
    paragraphSpacingBeforePt: profile.typography.paragraphSpacingBeforePt,
    paragraphSpacingAfterPt: profile.typography.paragraphSpacingAfterPt,
    keepWithNext: profile.typography.keepWithNext,
    keepLinesTogether: profile.typography.keepLinesTogether,
    widowOrphanControl: profile.typography.widowOrphanControl,
    paperSize: profile.pageLayout.paperSize,
    pageWidthInches: profile.pageLayout.widthInches,
    pageHeightInches: profile.pageLayout.heightInches,
    orientation: profile.pageLayout.orientation,
    marginTopInches: profile.pageLayout.marginTopInches,
    marginBottomInches: profile.pageLayout.marginBottomInches,
    marginLeftInches: profile.pageLayout.marginLeftInches,
    marginRightInches: profile.pageLayout.marginRightInches,
    gutterInches: profile.pageLayout.gutterInches,
    columnCount: profile.pageLayout.columnCount,
    columnGapInches: profile.pageLayout.columnGapInches,
    showRunningHeader: profile.pageLayout.showRunningHeader,
    runningHeaderText: profile.pageLayout.runningHeaderTemplate,
    showPageNumbers: profile.pageLayout.showPageNumbers,
    textTransform: 'none',
    includeTableOfContents: profile.exportSpec.requiresTableOfContents,
  };
}

export function getApprovedFontsForProfile(
  profile: AcademicFormatProfile
): string[] {
  return profile.typography.approvedFonts;
}

export function isApprovedFont(
  profile: AcademicFormatProfile,
  fontFamily: string
): boolean {
  if (profile.family === 'generic') return true;
  const clean = fontFamily.toLowerCase();
  return profile.typography.approvedFonts.some(
    f => f.toLowerCase() === clean || clean.includes(f.toLowerCase())
  );
}

/** Generate CSS custom properties applied live to Page Mode & Studio canvases. */
export function computeTypographyCssVars(
  style: AcademicStyleCustomization
): Record<string, string> {
  return {
    '--inkwise-font-family': resolveFontFamilyCss(style.fontFamily),
    '--inkwise-font-size': `${style.fontSizePt}pt`,
    '--inkwise-font-weight': String(FONT_WEIGHT_TO_CSS[style.fontWeight] ?? 400),
    '--inkwise-line-height': String(style.lineSpacing),
    '--inkwise-letter-spacing': `${style.characterSpacingEm}em`,
  };
}
