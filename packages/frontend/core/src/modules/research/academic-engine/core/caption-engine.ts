import { toRomanNumeral } from './heading-engine';
import type {
  AcademicAlgorithm,
  AcademicFigureExtended,
  AcademicFormatProfile,
  AcademicTableExtended,
} from './types';

export interface RenderedCaptionBlock {
  label: string;
  title: string;
  fullText: string;
  placement: 'above' | 'below';
  italicTitle: boolean;
  uppercaseTitle: boolean;
  fontSizePt: number;
  notes?: string;
  source?: string;
}

export function formatFigureCaption(
  figure: AcademicFigureExtended,
  profile: AcademicFormatProfile
): RenderedCaptionBlock {
  const label = profile.captions.figureLabelPattern.replace(
    '{n}',
    String(figure.number)
  );
  const title = figure.caption?.trim() || 'Untitled figure';
  return {
    label,
    title,
    fullText: `${label} ${title}`,
    placement: profile.captions.figureCaptionPlacement,
    italicTitle: profile.captions.figureCaptionItalicTitle,
    uppercaseTitle: false,
    fontSizePt: profile.captions.figureCaptionFontSizePt,
    notes: figure.notes,
    source: figure.source || figure.attribution,
  };
}

export function formatTableCaption(
  table: AcademicTableExtended,
  profile: AcademicFormatProfile
): RenderedCaptionBlock {
  const label = profile.captions.tableLabelPattern
    .replace('{n}', String(table.number))
    .replace('{R}', toRomanNumeral(table.number));
  const rawTitle = table.caption?.trim() || 'Untitled table';
  const title = profile.captions.tableCaptionUppercase
    ? rawTitle.toUpperCase()
    : rawTitle;
  return {
    label,
    title,
    fullText:
      profile.family === 'ieee' ? `${label}\n${title}` : `${label}. ${title}`,
    placement: profile.captions.tableCaptionPlacement,
    italicTitle: profile.captions.tableCaptionItalicTitle,
    uppercaseTitle: profile.captions.tableCaptionUppercase,
    fontSizePt: profile.captions.tableCaptionFontSizePt,
    notes: table.notes,
    source: table.source,
  };
}

export function formatAlgorithmCaption(
  algo: AcademicAlgorithm,
  profile: AcademicFormatProfile
): string {
  const label = profile.captions.algorithmLabelPattern.replace(
    '{n}',
    String(algo.number)
  );
  return `${label}: ${algo.title}`;
}
