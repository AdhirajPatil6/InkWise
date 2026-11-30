import type { ResearchReferenceObjectType } from '../../types';
import type { AcademicFormatProfile } from './types';

export interface ParsedRisRecord {
  citeKey: string;
  title: string;
  authors: string[];
  publicationYear?: number;
  publication?: string;
  doi?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  url?: string;
  entryType: string;
}

/** Parse standard RIS bibliographic records (EndNote / Zotero / ScienceDirect / IEEE Xplore). */
export function parseRisText(raw: string): ParsedRisRecord[] {
  const blocks = raw
    .split(/\bER\s*-\s*/i)
    .map(b => b.trim())
    .filter(b => /\b(TI|T1)\s*-/i.test(b));

  const records: ParsedRisRecord[] = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    const authors: string[] = [];
    let title = '';
    let publication = '';
    let year: number | undefined;
    let doi = '';
    let volume = '';
    let issue = '';
    let sp = '';
    let ep = '';
    let url = '';
    let entryType = 'article';

    for (const line of lines) {
      const m = /^([A-Z0-9]{2})\s*-\s*(.*)$/i.exec(line.trim());
      if (!m) continue;
      const tag = m[1].toUpperCase();
      const val = m[2].trim();
      if (!val) continue;

      if (tag === 'TY') {
        entryType = val.toUpperCase() === 'CONF' ? 'inproceedings' : 'article';
      } else if ((tag === 'TI' || tag === 'T1') && !title) {
        title = val;
      } else if (tag === 'AU' || tag === 'A1') {
        authors.push(val);
      } else if (tag === 'JO' || tag === 'JF' || tag === 'T2') {
        if (!publication) publication = val;
      } else if (tag === 'PY' || tag === 'Y1') {
        const y = Number(val.slice(0, 4));
        if (y >= 1400 && y <= 2100) year = y;
      } else if (tag === 'DO') {
        doi = val.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
      } else if (tag === 'VL') {
        volume = val;
      } else if (tag === 'IS') {
        issue = val;
      } else if (tag === 'SP') {
        sp = val;
      } else if (tag === 'EP') {
        ep = val;
      } else if (tag === 'UR') {
        url = val;
      }
    }

    if (!title) continue;
    const surname =
      (authors[0] ?? 'ref').split(',')[0].split(/\s+/).pop()?.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() ||
      'ref';
    const citeKey = `${surname}${year ?? 'nd'}${title.split(/\s+/)[0]?.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'work'}`;
    records.push({
      citeKey,
      title,
      authors,
      publicationYear: year,
      publication: publication || undefined,
      doi: doi || undefined,
      volume: volume || undefined,
      issue: issue || undefined,
      pages: sp && ep ? `${sp}-${ep}` : sp || undefined,
      url: url || undefined,
      entryType,
    });
  }
  return records;
}

export function extractCiteKeysFromText(text: string): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  const rx = /\[@([a-zA-Z0-9_.:-]+)\]/g;
  let m = rx.exec(text);
  while (m !== null) {
    if (!seen.has(m[1])) {
      seen.add(m[1]);
      keys.push(m[1]);
    }
    m = rx.exec(text);
  }
  return keys;
}

/** Format an inline citation according to the active academic profile's citation rule. */
export function formatInTextCitation(
  ref: ResearchReferenceObjectType,
  orderIndex: number,
  profile: AcademicFormatProfile,
  pageNumber?: string
): string {
  const authors = Array.isArray(ref.authors) ? ref.authors : [];
  const firstAuthor = authors[0] ?? 'Unknown';
  const lastName =
    firstAuthor.includes(',')
      ? firstAuthor.split(',')[0].trim()
      : firstAuthor.trim().split(/\s+/).pop() || firstAuthor;
  const year = ref.publicationYear ? String(ref.publicationYear) : 'n.d.';

  switch (profile.citations.inTextPattern) {
    case 'numeric-bracket':
      return `[${orderIndex}]`;
    case 'author-date':
      if (authors.length === 2) {
        const second = authors[1].includes(',')
          ? authors[1].split(',')[0].trim()
          : authors[1].trim().split(/\s+/).pop() || authors[1];
        const conj = profile.family === 'apa' ? '&' : 'and';
        return profile.family === 'chicago'
          ? `(${lastName} ${conj} ${second} ${year})`
          : `(${lastName} ${conj} ${second}, ${year})`;
      }
      if (authors.length > 2) {
        return profile.family === 'chicago'
          ? `(${lastName} et al. ${year})`
          : `(${lastName} et al., ${year})`;
      }
      return profile.family === 'chicago'
        ? `(${lastName} ${year})`
        : `(${lastName}, ${year})`;
    case 'author-page':
      return pageNumber ? `(${lastName} ${pageNumber})` : `(${lastName})`;
    case 'note-superscript':
      return `^${orderIndex}`;
  }
}

export function detectDuplicateReferences(
  references: ResearchReferenceObjectType[]
): Array<{ idA: string; idB: string; reason: string }> {
  const duplicates: Array<{ idA: string; idB: string; reason: string }> = [];
  for (let i = 0; i < references.length; i++) {
    for (let j = i + 1; j < references.length; j++) {
      const a = references[i];
      const b = references[j];
      if (a.doi && b.doi && a.doi.toLowerCase() === b.doi.toLowerCase()) {
        duplicates.push({ idA: a.id, idB: b.id, reason: `Duplicate DOI: ${a.doi}` });
      } else if (
        a.title.trim().toLowerCase() === b.title.trim().toLowerCase()
      ) {
        duplicates.push({
          idA: a.id,
          idB: b.id,
          reason: `Duplicate title: "${a.title}"`,
        });
      }
    }
  }
  return duplicates;
}
