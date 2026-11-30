import type { ResearchReferenceObjectType } from '../../types';
import { extractCiteKeysFromText, formatInTextCitation } from './citation-engine';
import type { AcademicFormatProfile } from './types';

function formatAuthorIeee(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return fullName.trim();
  const last = parts[parts.length - 1];
  const initials = parts
    .slice(0, -1)
    .map(p => `${p[0].toUpperCase()}.`)
    .join(' ');
  return `${initials} ${last}`;
}

function formatAuthorLastFirstInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return fullName.trim();
  const last = parts[parts.length - 1];
  const initials = parts
    .slice(0, -1)
    .map(p => `${p[0].toUpperCase()}.`)
    .join(' ');
  return `${last}, ${initials}`;
}

function formatAuthorLastFirstFull(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return fullName.trim();
  const last = parts[parts.length - 1];
  const rest = parts.slice(0, -1).join(' ');
  return `${last}, ${rest}`;
}

/**
 * Render a single formatted bibliography entry matching IEEE, APA 7, MLA 9,
 * Chicago, ACM, or Springer conventions.
 */
export function formatBibliographyEntry(
  ref: ResearchReferenceObjectType,
  orderIndex: number,
  profile: AcademicFormatProfile
): string {
  const authors = Array.isArray(ref.authors) ? ref.authors : [];
  const meta = (ref.citationMetadata ?? {}) as Record<string, string | undefined>;
  const year = ref.publicationYear ? String(ref.publicationYear) : 'n.d.';
  const venue = ref.publication?.trim() || meta.venue || '';
  const vol = meta.volume ? `, vol. ${meta.volume}` : '';
  const issue = meta.issue ? `, no. ${meta.issue}` : '';
  const pages = meta.pages ? `, pp. ${meta.pages}` : '';
  const doiStr = ref.doi ? ` doi: ${ref.doi}.` : '';

  switch (profile.family) {
    case 'ieee':
    case 'acm':
    case 'springer':
    case 'generic': {
      const authStr =
        authors.length > 0
          ? authors.map(formatAuthorIeee).join(', ')
          : 'Anonymous';
      return `[${orderIndex}] ${authStr}, "${ref.title}," ${venue || 'Unpublished'}${vol}${issue}${pages}, ${year}.${doiStr}`;
    }
    case 'apa': {
      const authStr =
        authors.length === 0
          ? 'Anonymous.'
          : authors.length === 1
            ? formatAuthorLastFirstInitials(authors[0])
            : authors
                .slice(0, -1)
                .map(formatAuthorLastFirstInitials)
                .join(', ') +
              `, & ${formatAuthorLastFirstInitials(authors[authors.length - 1])}`;
      return `${authStr} (${year}). ${ref.title}. ${venue || ''}${meta.volume ? `, ${meta.volume}` : ''}${meta.issue ? `(${meta.issue})` : ''}${meta.pages ? `, ${meta.pages}` : ''}.${ref.doi ? ` https://doi.org/${ref.doi}` : ''}`.trim();
    }
    case 'mla': {
      const authStr =
        authors.length === 0
          ? 'Anonymous.'
          : authors.length === 1
            ? `${formatAuthorLastFirstFull(authors[0])}.`
            : `${formatAuthorLastFirstFull(authors[0])}, et al.`;
      return `${authStr} "${ref.title}." ${venue ? `${venue}, ` : ''}${meta.volume ? `vol. ${meta.volume}, ` : ''}${meta.issue ? `no. ${meta.issue}, ` : ''}${year}${meta.pages ? `, pp. ${meta.pages}` : ''}.${ref.doi ? ` https://doi.org/${ref.doi}.` : ''}`;
    }
    case 'chicago': {
      const authStr =
        authors.length > 0 ? formatAuthorLastFirstFull(authors[0]) : 'Anonymous';
      const prefix =
        profile.citations.inTextPattern === 'note-superscript'
          ? `${orderIndex}. `
          : '';
      return `${prefix}${authStr}. ${year}. "${ref.title}." ${venue || ''}${meta.volume ? ` ${meta.volume}` : ''}${meta.issue ? `, no. ${meta.issue}` : ''}${meta.pages ? `: ${meta.pages}` : ''}.${ref.doi ? ` https://doi.org/${ref.doi}.` : ''}`;
    }
  }
}

/**
 * Synchronize `[@citeKey]` tokens in text against workspace references and build the
 * ordered/alphabetized formatted reference list + resolved inline display text.
 */
export function synchronizeCitationsAndBibliography(
  text: string,
  workspaceReferences: ResearchReferenceObjectType[],
  profile: AcademicFormatProfile
): {
  renderedText: string;
  formattedReferences: string[];
  citedKeys: string[];
  missingKeys: string[];
} {
  const keys = extractCiteKeysFromText(text);
  const byKey = new Map(workspaceReferences.map(r => [r.citeKey, r]));
  const missingKeys: string[] = [];
  const orderedRefs: ResearchReferenceObjectType[] = [];

  for (const key of keys) {
    const found = byKey.get(key);
    if (!found) {
      missingKeys.push(key);
    } else if (!orderedRefs.some(r => r.id === found.id)) {
      orderedRefs.push(found);
    }
  }

  // Author-date / Works Cited / Chicago bibliography sort alphabetically by first author's surname
  const getSortSurname = (r: ResearchReferenceObjectType): string => {
    const rawAuthor = Array.isArray(r.authors) ? r.authors[0] : undefined;
    if (!rawAuthor) return r.title.toLowerCase();
    if (rawAuthor.includes(',')) {
      return rawAuthor.split(',')[0].trim().toLowerCase();
    }
    const parts = rawAuthor.trim().split(/\s+/).filter(Boolean);
    return (parts[parts.length - 1] ?? rawAuthor).toLowerCase();
  };

  const sortedRefs =
    profile.citations.inTextPattern === 'numeric-bracket' ||
    profile.citations.inTextPattern === 'note-superscript'
      ? orderedRefs
      : [...orderedRefs].sort((a, b) =>
          getSortSurname(a).localeCompare(getSortSurname(b))
        );

  const orderMap = new Map<string, number>();
  sortedRefs.forEach((r, idx) => orderMap.set(r.citeKey, idx + 1));

  const renderedText = text.replace(/\[@([a-zA-Z0-9_.:-]+)\]/g, (full, key: string) => {
    const ref = byKey.get(key);
    if (!ref) return full;
    return formatInTextCitation(ref, orderMap.get(key) ?? 1, profile);
  });

  const formattedReferences = sortedRefs.map((r, idx) =>
    formatBibliographyEntry(r, idx + 1, profile)
  );

  return {
    renderedText,
    formattedReferences,
    citedKeys: keys,
    missingKeys,
  };
}
