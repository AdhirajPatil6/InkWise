import type { AcademicSection } from '../../types';
import type {
  AcademicFormatProfile,
  AcademicHeadingLevelRule,
  HeadingCapitalization,
} from './types';

const ROMAN = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
  'XIII',
  'XIV',
  'XV',
];

export function toRomanNumeral(n: number): string {
  return ROMAN[n - 1] ?? String(n);
}

const MINOR_TITLE_WORDS = new Set([
  'a',
  'an',
  'and',
  'as',
  'at',
  'but',
  'by',
  'for',
  'if',
  'in',
  'nor',
  'of',
  'on',
  'or',
  'per',
  'so',
  'the',
  'to',
  'up',
  'via',
  'yet',
]);

export function applyCapitalization(
  text: string,
  mode: HeadingCapitalization
): string {
  if (mode === 'uppercase') return text.toUpperCase();
  if (mode === 'titlecase') {
    const words = text.trim().split(/\s+/);
    return words
      .map((w, idx) => {
        if (!w) return w;
        const lower = w.toLowerCase();
        if (idx > 0 && idx < words.length - 1 && MINOR_TITLE_WORDS.has(lower)) {
          return lower;
        }
        return w[0].toUpperCase() + w.slice(1);
      })
      .join(' ');
  }
  return text;
}

export interface FormattedHeadingEntry {
  id: string;
  level: 1 | 2 | 3 | 4 | 5;
  rawHeading: string;
  prefix: string;
  formattedText: string;
  rule: AcademicHeadingLevelRule;
}

export interface TableOfContentsItem {
  id: string;
  level: number;
  title: string;
  numberedTitle: string;
}

/**
 * Formats every section heading according to the active academic format's
 * 5-level heading rules (IEEE Roman/Alpha, APA 5 levels, ACM/LNCS decimal, etc.).
 */
export function formatDocumentHeadings(
  sections: AcademicSection[],
  profile: AcademicFormatProfile
): FormattedHeadingEntry[] {
  const counters = [0, 0, 0, 0, 0];

  return sections.map(sec => {
    const lvl = Math.min(5, Math.max(1, sec.level)) as 1 | 2 | 3 | 4 | 5;
    counters[lvl - 1] += 1;
    for (let i = lvl; i < 5; i++) counters[i] = 0;

    const rule =
      profile.headings.find(h => h.level === lvl) ?? profile.headings[0];

    let prefix = '';
    switch (rule.numbering) {
      case 'roman':
        prefix = `${toRomanNumeral(counters[0])}. `;
        break;
      case 'alpha_upper': {
        const letter = String.fromCharCode(64 + Math.max(1, counters[1]));
        prefix = `${letter}. `;
        break;
      }
      case 'numeric_paren':
        prefix = `${counters[2]}) `;
        break;
      case 'alpha_paren': {
        const lower = String.fromCharCode(96 + Math.max(1, counters[3]));
        prefix = `(${lower}) `;
        break;
      }
      case 'decimal': {
        const parts = counters.slice(0, lvl).map(n => Math.max(1, n));
        prefix = `${parts.join('.')} `;
        break;
      }
      case 'none':
      default:
        prefix = '';
        break;
    }

    const bodyText = applyCapitalization(sec.heading.trim(), rule.capitalization);
    const suffix = rule.inlineRunIn && !bodyText.endsWith(':') && !bodyText.endsWith('.')
      ? profile.family === 'ieee'
        ? ': '
        : '. '
      : '';

    return {
      id: sec.id,
      level: lvl,
      rawHeading: sec.heading,
      prefix,
      formattedText: `${prefix}${bodyText}${suffix}`,
      rule,
    };
  });
}

export function buildTableOfContents(
  sections: AcademicSection[],
  profile: AcademicFormatProfile
): TableOfContentsItem[] {
  return formatDocumentHeadings(sections, profile).map(entry => ({
    id: entry.id,
    level: entry.level,
    title: entry.rawHeading,
    numberedTitle: entry.formattedText.trim(),
  }));
}
