import type { AcademicStyleCustomization } from './types';

/** Generate CSS custom properties for paragraph indentation, spacing, alignment, and pagination control. */
export function computeParagraphCssVars(
  style: AcademicStyleCustomization
): Record<string, string> {
  const textIndentValue =
    style.hangingIndentInches > 0
      ? `-${style.hangingIndentInches}in`
      : `${style.firstLineIndentInches}in`;

  const paddingLeftValue =
    style.hangingIndentInches > 0
      ? `${style.leftIndentInches + style.hangingIndentInches}in`
      : `${style.leftIndentInches}in`;

  return {
    '--inkwise-para-align': style.paragraphAlignment,
    '--inkwise-para-indent': textIndentValue,
    '--inkwise-para-pad-left': paddingLeftValue,
    '--inkwise-para-pad-right': `${style.rightIndentInches}in`,
    '--inkwise-para-space-before': `${style.paragraphSpacingBeforePt}pt`,
    '--inkwise-para-space-after': `${style.paragraphSpacingAfterPt}pt`,
    '--inkwise-break-after-heading': style.keepWithNext ? 'avoid' : 'auto',
    '--inkwise-para-break-inside': style.keepLinesTogether ? 'avoid' : 'auto',
    '--inkwise-orphans': style.widowOrphanControl ? '3' : '1',
    '--inkwise-widows': style.widowOrphanControl ? '3' : '1',
  };
}
