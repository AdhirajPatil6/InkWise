import type { AcademicSection } from '../../types';
import type {
  AcademicFigureExtended,
  AcademicFormatProfile,
  FigurePositionOption,
} from './types';

export function getAllowedFigurePositions(
  profile: AcademicFormatProfile
): FigurePositionOption[] {
  return profile.captions.allowedFigurePositions;
}

/**
 * Re-numbers figures sequentially (1..N) and updates in-text figure cross-references
 * (`Fig. 1`, `Figure 1`) across all sections and abstract whenever figures are added,
 * reordered, or deleted.
 */
export function renumberFiguresAndReferences(
  figures: AcademicFigureExtended[],
  sections: AcademicSection[],
  abstractText = ''
): {
  figures: AcademicFigureExtended[];
  sections: AcademicSection[];
  abstract: string;
  mapping: Map<number, number>;
} {
  const mapping = new Map<number, number>();
  const nextFigures = figures.map((fig, idx) => {
    const nextNum = idx + 1;
    if (fig.number !== nextNum) {
      mapping.set(fig.number, nextNum);
    }
    return { ...fig, number: nextNum };
  });

  if (mapping.size === 0) {
    return {
      figures: nextFigures,
      sections,
      abstract: abstractText,
      mapping,
    };
  }

  const replaceRefs = (text: string): string =>
    text.replace(/\b(Fig\.|Figure)\s+(\d+)\b/g, (full, prefix: string, numStr: string) => {
      const oldNum = Number(numStr);
      const updated = mapping.get(oldNum);
      return updated !== undefined ? `${prefix} ${updated}` : full;
    });

  return {
    figures: nextFigures,
    sections: sections.map(s => ({ ...s, body: replaceRefs(s.body) })),
    abstract: replaceRefs(abstractText),
    mapping,
  };
}

export function isFigureReferencedInText(
  figureNumber: number,
  sections: AcademicSection[],
  abstractText = ''
): boolean {
  const combined = `${abstractText}\n${sections.map(s => s.body).join('\n')}`;
  const rx = new RegExp(`\\b(?:Fig\\.|Figure|Figs?\\.)\\s*${figureNumber}\\b`, 'i');
  return rx.test(combined);
}

export function formatFigureReferencePhrase(
  figureNumber: number,
  profile: AcademicFormatProfile
): string {
  return profile.family === 'ieee' || profile.family === 'springer'
    ? `Fig. ${figureNumber}`
    : `Figure ${figureNumber}`;
}
