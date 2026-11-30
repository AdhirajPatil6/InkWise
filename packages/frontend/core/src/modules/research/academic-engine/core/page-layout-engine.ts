import type {
  AcademicFormatProfile,
  AcademicStyleCustomization,
  PageOrientation,
  PagePaperSize,
} from './types';

export const PAPER_DIMENSIONS_INCHES: Record<
  Exclude<PagePaperSize, 'custom'>,
  { width: number; height: number; label: string }
> = {
  'us-letter': { width: 8.5, height: 11.0, label: 'US Letter (8.5 × 11 in)' },
  a4: { width: 8.27, height: 11.69, label: 'A4 (210 × 297 mm)' },
};

export function resolveEffectivePageDimensions(
  paperSize: PagePaperSize,
  orientation: PageOrientation,
  customWidthInches?: number,
  customHeightInches?: number
): { widthInches: number; heightInches: number } {
  const base =
    paperSize === 'custom'
      ? {
          width: Math.max(4, customWidthInches ?? 8.5),
          height: Math.max(4, customHeightInches ?? 11.0),
        }
      : PAPER_DIMENSIONS_INCHES[paperSize];

  return orientation === 'landscape'
    ? { widthInches: base.height, heightInches: base.width }
    : { widthInches: base.width, heightInches: base.height };
}

export function resolveRunningHeaderText(
  profile: AcademicFormatProfile,
  style: AcademicStyleCustomization,
  paperTitle: string,
  firstAuthorName?: string
): string {
  const raw =
    style.runningHeaderText?.trim() ||
    profile.pageLayout.runningHeaderTemplate ||
    '';
  if (!raw) return '';
  const lastName =
    (firstAuthorName ?? 'Author').trim().split(/\s+/).pop() || 'Author';
  return raw
    .replace(/\{LastName\}/g, lastName)
    .replace(/\{Title\}/g, paperTitle.slice(0, 48));
}

/** Generate CSS layout custom properties for Page Mode and Studio page geometry. */
export function computePageLayoutCssVars(
  style: AcademicStyleCustomization
): Record<string, string> {
  const { widthInches, heightInches } = resolveEffectivePageDimensions(
    style.paperSize,
    style.orientation,
    style.pageWidthInches,
    style.pageHeightInches
  );
  const widthPx = Math.round(widthInches * 96);
  const leftPx = Math.round((style.marginLeftInches + style.gutterInches) * 96);
  const rightPx = Math.round(style.marginRightInches * 96);
  const topPx = Math.round(style.marginTopInches * 96);
  const bottomPx = Math.round(style.marginBottomInches * 96);
  const gapPx = Math.round(style.columnGapInches * 96);

  return {
    '--inkwise-page-width': `${widthPx}px`,
    '--inkwise-page-height': `${Math.round(heightInches * 96)}px`,
    '--inkwise-margin-top': `${topPx}px`,
    '--inkwise-margin-bottom': `${bottomPx}px`,
    '--inkwise-margin-left': `${leftPx}px`,
    '--inkwise-margin-right': `${rightPx}px`,
    '--inkwise-columns': String(style.columnCount),
    '--inkwise-column-gap': `${gapPx}px`,
    '--affine-editor-width':
      style.columnCount >= 2 ? `${Math.max(widthPx, 980)}px` : `${widthPx}px`,
    '--affine-editor-side-padding': `${Math.max(24, Math.min(leftPx, 72))}px`,
  };
}
