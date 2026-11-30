import { Injectable } from '@nestjs/common';
import type { CitationStyleType } from '@prisma/client';
import { z } from 'zod';

import { BadRequest, NotFound, safeFetch } from '../../../base';
import { PermissionAccess } from '../../../core/permission';
import { Models } from '../../../models';

const CreateReferenceSchema = z.object({
  workspaceId: z.string().min(1),
  projectId: z.string().optional(),
  paperId: z.string().optional(),
  citeKey: z.string().trim().min(1).max(120).optional(),
  title: z.string().trim().min(1).max(600),
  authors: z.array(z.string().trim().min(1)).max(100).optional(),
  doi: z.string().trim().max(200).optional(),
  publicationYear: z.number().int().min(1400).max(2100).optional(),
  publication: z.string().trim().max(400).optional(),
  citationMetadata: z.record(z.any()).optional(),
  citationStyle: z.enum(['ieee', 'apa', 'mla', 'chicago']).optional(),
  bibtex: z.string().max(10000).optional(),
});

const UpdateReferenceSchema = CreateReferenceSchema.partial().extend({
  workspaceId: z.string().min(1),
  id: z.string().min(1),
});

export interface ParsedBibEntry {
  entryType: string;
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
  bibtex: string;
}

function cleanDoi(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim();
}

function normalizeTitleForCompare(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatSingleAuthorInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return fullName.trim();
  const last = parts[parts.length - 1];
  const initials = parts
    .slice(0, -1)
    .map(p => `${p[0].toUpperCase()}.`)
    .join(' ');
  return `${initials} ${last}`;
}

export function formatAuthorLastFirst(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return fullName.trim();
  const last = parts[parts.length - 1];
  const initials = parts
    .slice(0, -1)
    .map(p => `${p[0].toUpperCase()}.`)
    .join(' ');
  return `${last}, ${initials}`;
}

function generateCiteKey(
  authors: string[],
  year?: number | null,
  title?: string
): string {
  const surname =
    (authors[0] ?? 'ref')
      .trim()
      .split(/\s+/)
      .pop()
      ?.replace(/[^a-zA-Z0-9]/g, '')
      .toLowerCase() || 'ref';
  const yr = year ? String(year) : 'nd';
  const kw =
    (title ?? 'paper')
      .split(/\s+/)
      .find(w => w.length > 3)
      ?.replace(/[^a-zA-Z0-9]/g, '')
      .toLowerCase() || 'work';
  return `${surname}${yr}${kw}`;
}

export function buildBibtexString(input: {
  citeKey: string;
  title: string;
  authors: string[];
  publication?: string | null;
  publicationYear?: number | null;
  doi?: string | null;
  volume?: string;
  issue?: string;
  pages?: string;
  entryType?: string;
}): string {
  const kind = input.entryType || 'article';
  const lines = [
    `@${kind}{${input.citeKey},`,
    `  title = {${input.title}},`,
    input.authors.length
      ? `  author = {${input.authors.join(' and ')}},`
      : '',
    input.publication ? `  journal = {${input.publication}},` : '',
    input.publicationYear ? `  year = {${input.publicationYear}},` : '',
    input.volume ? `  volume = {${input.volume}},` : '',
    input.issue ? `  number = {${input.issue}},` : '',
    input.pages ? `  pages = {${input.pages}},` : '',
    input.doi ? `  doi = {${input.doi}},` : '',
    '}',
  ].filter(Boolean);
  return lines.join('\n');
}

export function formatReferenceEntry(
  ref: {
    citeKey: string;
    title: string;
    authors: any;
    publicationYear?: number | null;
    publication?: string | null;
    doi?: string | null;
    citationMetadata?: any;
  },
  style: CitationStyleType,
  indexNumber: number
): string {
  const authors = Array.isArray(ref.authors)
    ? ref.authors.map(String).filter(Boolean)
    : [];
  const meta = (ref.citationMetadata ?? {}) as Record<string, any>;
  const venue = ref.publication || '';
  const year = ref.publicationYear ? String(ref.publicationYear) : 'n.d.';
  const vol = meta.volume ? `vol. ${meta.volume}` : '';
  const no = meta.issue ? `no. ${meta.issue}` : '';
  const pp = meta.pages ? `pp. ${meta.pages}` : '';
  const doiSuffix = ref.doi ? `doi: ${ref.doi}.` : '';

  if (style === 'apa') {
    const authorText =
      authors.length === 0
        ? 'Anonymous'
        : authors.length === 1
          ? formatAuthorLastFirst(authors[0])
          : authors
              .slice(0, -1)
              .map(formatAuthorLastFirst)
              .join(', ') +
            `, & ${formatAuthorLastFirst(authors[authors.length - 1])}`;
    return [
      `${authorText} (${year}).`,
      `${ref.title}.`,
      venue ? `${venue}${meta.volume ? `, ${meta.volume}` : ''}${meta.issue ? `(${meta.issue})` : ''}${meta.pages ? `, ${meta.pages}` : ''}.` : '',
      ref.doi ? `https://doi.org/${ref.doi}` : '',
    ]
      .filter(Boolean)
      .join(' ');
  }

  if (style === 'mla') {
    const firstAuthor = authors[0] ?? 'Anonymous';
    const mlaAuthors =
      authors.length <= 1
        ? firstAuthor
        : authors.length === 2
          ? `${firstAuthor}, and ${authors[1]}`
          : `${firstAuthor}, et al.`;
    return [
      `${mlaAuthors}.`,
      `"${ref.title}."`,
      venue ? `${venue},` : '',
      `${year}${meta.pages ? `, pp. ${meta.pages}` : ''}.`,
      ref.doi ? `https://doi.org/${ref.doi}.` : '',
    ]
      .filter(Boolean)
      .join(' ');
  }

  if (style === 'chicago') {
    const chiAuthors = authors.length ? authors.join(', ') : 'Anonymous';
    return [
      `${chiAuthors}.`,
      `"${ref.title}."`,
      venue ? `${venue}` : '',
      `(${year})${meta.pages ? `: ${meta.pages}` : ''}.`,
      ref.doi ? `https://doi.org/${ref.doi}.` : '',
    ]
      .filter(Boolean)
      .join(' ');
  }

  // Official IEEE style (prioritized)
  const ieeeAuthors =
    authors.length === 0
      ? ''
      : authors.length <= 6
        ? authors.map(formatSingleAuthorInitials).join(', ')
        : `${formatSingleAuthorInitials(authors[0])} et al.`;
  const segments = [
    ieeeAuthors,
    `"${ref.title},"`,
    venue,
    vol,
    no,
    pp,
    `${year}.`,
    doiSuffix,
  ]
    .map(s => s?.trim())
    .filter(Boolean);

  return `[${indexNumber}] ${segments.join(', ').replace(',.', '.')}`;
}

export function parseBibtexRecords(bibtexInput: string): ParsedBibEntry[] {
  const records: ParsedBibEntry[] = [];
  const text = bibtexInput.trim();
  const entryStartRegex = /@([a-zA-Z]+)\s*\{\s*([^,\s]+)\s*,/g;
  let match: RegExpExecArray | null;

  while ((match = entryStartRegex.exec(text)) !== null) {
    const entryType = match[1].toLowerCase();
    const citeKey = match[2].trim();
    const bodyStart = match.index + match[0].length;
    let depth = 1;
    let cursor = bodyStart;
    while (cursor < text.length && depth > 0) {
      if (text[cursor] === '{') depth++;
      else if (text[cursor] === '}') depth--;
      cursor++;
    }
    const rawEntry = text.slice(match.index, cursor);
    const body = text.slice(bodyStart, Math.max(bodyStart, cursor - 1));

    const fields: Record<string, string> = {};
    let idx = 0;
    while (idx < body.length) {
      while (idx < body.length && /[\s,]/.test(body[idx])) idx++;
      const eqPos = body.indexOf('=', idx);
      if (eqPos < 0) break;
      const key = body.slice(idx, eqPos).trim().toLowerCase();
      idx = eqPos + 1;
      while (idx < body.length && /\s/.test(body[idx])) idx++;
      let value = '';
      if (body[idx] === '{') {
        let braceDepth = 1;
        idx++;
        const startVal = idx;
        while (idx < body.length && braceDepth > 0) {
          if (body[idx] === '{') braceDepth++;
          else if (body[idx] === '}') braceDepth--;
          idx++;
        }
        value = body.slice(startVal, Math.max(startVal, idx - 1));
      } else if (body[idx] === '"') {
        idx++;
        const startVal = idx;
        while (idx < body.length && body[idx] !== '"') idx++;
        value = body.slice(startVal, idx);
        idx++;
      } else {
        const startVal = idx;
        while (idx < body.length && body[idx] !== ',' && body[idx] !== '\n') {
          idx++;
        }
        value = body.slice(startVal, idx);
      }
      if (key) {
        fields[key] = value.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
      }
    }

    const authors = (fields.author ?? '')
      .split(/\s+and\s+/i)
      .map(s => s.trim())
      .filter(Boolean);
    const yearMatch = fields.year ? /\d{4}/.exec(fields.year) : null;
    const publicationYear = yearMatch ? Number(yearMatch[0]) : undefined;

    records.push({
      entryType,
      citeKey,
      title: fields.title || citeKey,
      authors,
      publicationYear,
      publication:
        fields.journal || fields.booktitle || fields.publisher || undefined,
      doi: fields.doi ? cleanDoi(fields.doi) : undefined,
      volume: fields.volume,
      issue: fields.number,
      pages: fields.pages,
      url: fields.url,
      bibtex: rawEntry,
    });
  }

  return records;
}

export function parseRisRecords(risInput: string): ParsedBibEntry[] {
  const lines = risInput.replace(/\r\n/g, '\n').split('\n');
  const records: ParsedBibEntry[] = [];

  let current: {
    title?: string;
    authors: string[];
    year?: number;
    publication?: string;
    doi?: string;
    volume?: string;
    issue?: string;
    sp?: string;
    ep?: string;
    url?: string;
    entryType?: string;
  } | null = null;

  const ensureCurrent = () => {
    if (!current) {
      current = { authors: [] };
    }
    return current;
  };

  const flush = () => {
    if (!current || (!current.title && current.authors.length === 0)) {
      current = null;
      return;
    }
    const pages =
      current.sp && current.ep
        ? `${current.sp}-${current.ep}`
        : current.sp || undefined;
    const title = current.title || 'Untitled RIS Reference';
    const citeKey = generateCiteKey(current.authors, current.year, title);
    const bibtex = buildBibtexString({
      citeKey,
      title,
      authors: current.authors,
      publication: current.publication,
      publicationYear: current.year,
      doi: current.doi,
      volume: current.volume,
      issue: current.issue,
      pages,
      entryType: current.entryType,
    });
    records.push({
      entryType: current.entryType || 'article',
      citeKey,
      title,
      authors: current.authors,
      publicationYear: current.year,
      publication: current.publication,
      doi: current.doi,
      volume: current.volume,
      issue: current.issue,
      pages,
      url: current.url,
      bibtex,
    });
    current = null;
  };

  for (const line of lines) {
    const tagMatch = /^([A-Z0-9]{2})\s*-\s*(.*)$/.exec(line.trim());
    if (!tagMatch) continue;
    const [, tag, rawVal] = tagMatch;
    const val = rawVal.trim();

    if (tag === 'ER') {
      flush();
      continue;
    }
    const rec = ensureCurrent();
    if (tag === 'TY') {
      rec.entryType = val === 'CONF' ? 'inproceedings' : 'article';
    } else if (tag === 'TI' || tag === 'T1') {
      rec.title = val;
    } else if (tag === 'AU' || tag === 'A1') {
      rec.authors.push(val);
    } else if (tag === 'PY' || tag === 'Y1') {
      const ym = /\d{4}/.exec(val);
      if (ym) rec.year = Number(ym[0]);
    } else if (tag === 'JO' || tag === 'JF' || tag === 'T2' || tag === 'BT') {
      if (!rec.publication) rec.publication = val;
    } else if (tag === 'DO') {
      rec.doi = cleanDoi(val);
    } else if (tag === 'VL') {
      rec.volume = val;
    } else if (tag === 'IS') {
      rec.issue = val;
    } else if (tag === 'SP') {
      rec.sp = val;
    } else if (tag === 'EP') {
      rec.ep = val;
    } else if (tag === 'UR') {
      rec.url = val;
    }
  }
  flush();

  return records;
}

@Injectable()
export class CitationService {
  constructor(
    private readonly models: Models,
    private readonly ac: PermissionAccess
  ) {}

  async listReferences(
    userId: string,
    workspaceId: string,
    projectId?: string,
    query?: string
  ) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    const all = await this.models.research.listReferences(
      workspaceId,
      projectId
    );
    const q = query?.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      r =>
        r.title.toLowerCase().includes(q) ||
        r.citeKey.toLowerCase().includes(q) ||
        (r.doi?.toLowerCase().includes(q) ?? false) ||
        (r.publication?.toLowerCase().includes(q) ?? false) ||
        (Array.isArray(r.authors) &&
          r.authors.some(a => String(a).toLowerCase().includes(q)))
    );
  }

  async createReference(
    userId: string,
    input: z.input<typeof CreateReferenceSchema>
  ) {
    const parsed = CreateReferenceSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequest(parsed.error.message);
    }
    const data = parsed.data;
    await this.ac
      .user(userId)
      .workspace(data.workspaceId)
      .assert('Workspace.CreateDoc');

    const authors = data.authors ?? [];
    const citeKey =
      data.citeKey ||
      generateCiteKey(authors, data.publicationYear, data.title);
    const doi = data.doi ? cleanDoi(data.doi) : null;
    const bibtex =
      data.bibtex ||
      buildBibtexString({
        citeKey,
        title: data.title,
        authors,
        publication: data.publication,
        publicationYear: data.publicationYear,
        doi,
      });

    return await this.models.research.createReference({
      workspaceId: data.workspaceId,
      projectId: data.projectId ?? null,
      paperId: data.paperId ?? null,
      citeKey,
      title: data.title,
      authors,
      doi,
      publicationYear: data.publicationYear ?? null,
      publication: data.publication ?? null,
      citationMetadata: data.citationMetadata ?? {},
      citationStyle: (data.citationStyle ?? 'ieee') as CitationStyleType,
      bibtex,
    });
  }

  async updateReference(
    userId: string,
    input: z.input<typeof UpdateReferenceSchema>
  ) {
    const parsed = UpdateReferenceSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequest(parsed.error.message);
    }
    const data = parsed.data;
    await this.ac
      .user(userId)
      .workspace(data.workspaceId)
      .assert('Workspace.CreateDoc');

    const updated = await this.models.research.updateReference(
      data.workspaceId,
      data.id,
      {
        projectId: data.projectId,
        paperId: data.paperId,
        citeKey: data.citeKey,
        title: data.title,
        authors: data.authors,
        doi: data.doi ? cleanDoi(data.doi) : data.doi,
        publicationYear: data.publicationYear,
        publication: data.publication,
        citationMetadata: data.citationMetadata,
        citationStyle: data.citationStyle as CitationStyleType | undefined,
        bibtex: data.bibtex,
      }
    );
    if (!updated) {
      throw new NotFound(`Reference ${data.id} not found`);
    }
    return updated;
  }

  async deleteReference(userId: string, workspaceId: string, id: string) {
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .assert('Workspace.Delete');
    return await this.models.research.deleteReference(workspaceId, id);
  }

  async importReferenceByDoi(params: {
    userId: string;
    workspaceId: string;
    doi: string;
    projectId?: string;
    citationStyle?: CitationStyleType;
  }) {
    await this.ac
      .user(params.userId)
      .workspace(params.workspaceId)
      .assert('Workspace.CreateDoc');

    const doi = cleanDoi(params.doi);
    if (!doi || !/^10\.\d{4,9}\//i.test(doi)) {
      throw new BadRequest(`Invalid DOI: ${params.doi}`);
    }

    const res = await safeFetch(
      `https://api.crossref.org/works/${encodeURIComponent(doi)}`,
      {
        method: 'GET',
        headers: {
          'User-Agent': 'InkWise-Research/1.0 (mailto:support@inkwise.app)',
          Accept: 'application/json',
        },
      },
      { timeoutMs: 12_000, maxRedirects: 3, maxBytes: 2 * 1024 * 1024 }
    );
    if (!res.ok) {
      throw new BadRequest(
        `Unable to retrieve DOI metadata (${res.status}) for ${doi}`
      );
    }
    const json = (await res.json()) as any;
    const msg = json?.message;
    if (!msg) {
      throw new NotFound(`No Crossref metadata found for DOI ${doi}`);
    }

    const title =
      (Array.isArray(msg.title) ? msg.title[0] : msg.title) || doi;
    const authors = Array.isArray(msg.author)
      ? msg.author
          .map((a: any) => `${a.given ?? ''} ${a.family ?? ''}`.trim())
          .filter(Boolean)
      : [];
    const yearParts =
      msg.published?.['date-parts']?.[0] ??
      msg['published-print']?.['date-parts']?.[0] ??
      msg['published-online']?.['date-parts']?.[0];
    const publicationYear =
      Array.isArray(yearParts) && typeof yearParts[0] === 'number'
        ? yearParts[0]
        : undefined;
    const publication = Array.isArray(msg['container-title'])
      ? msg['container-title'][0]
      : msg['container-title'];

    return await this.createReference(params.userId, {
      workspaceId: params.workspaceId,
      projectId: params.projectId,
      title,
      authors,
      doi,
      publicationYear,
      publication,
      citationStyle: params.citationStyle ?? 'ieee',
      citationMetadata: {
        volume: msg.volume,
        issue: msg.issue,
        pages: msg.page,
        publisher: msg.publisher,
      },
    });
  }

  async importBibtex(params: {
    userId: string;
    workspaceId: string;
    bibtex: string;
    projectId?: string;
  }) {
    await this.ac
      .user(params.userId)
      .workspace(params.workspaceId)
      .assert('Workspace.CreateDoc');

    const parsed = parseBibtexRecords(params.bibtex);
    if (parsed.length === 0) {
      throw new BadRequest('No valid BibTeX entries found.');
    }

    const created = [];
    for (const entry of parsed) {
      created.push(
        await this.createReference(params.userId, {
          workspaceId: params.workspaceId,
          projectId: params.projectId,
          citeKey: entry.citeKey,
          title: entry.title,
          authors: entry.authors,
          doi: entry.doi,
          publicationYear: entry.publicationYear,
          publication: entry.publication,
          bibtex: entry.bibtex,
          citationMetadata: {
            volume: entry.volume,
            issue: entry.issue,
            pages: entry.pages,
            url: entry.url,
          },
        })
      );
    }
    return created;
  }

  async importRis(params: {
    userId: string;
    workspaceId: string;
    ris: string;
    projectId?: string;
  }) {
    await this.ac
      .user(params.userId)
      .workspace(params.workspaceId)
      .assert('Workspace.CreateDoc');

    const parsed = parseRisRecords(params.ris);
    if (parsed.length === 0) {
      throw new BadRequest('No valid RIS entries found.');
    }

    const created = [];
    for (const entry of parsed) {
      created.push(
        await this.createReference(params.userId, {
          workspaceId: params.workspaceId,
          projectId: params.projectId,
          citeKey: entry.citeKey,
          title: entry.title,
          authors: entry.authors,
          doi: entry.doi,
          publicationYear: entry.publicationYear,
          publication: entry.publication,
          bibtex: entry.bibtex,
          citationMetadata: {
            volume: entry.volume,
            issue: entry.issue,
            pages: entry.pages,
            url: entry.url,
          },
        })
      );
    }
    return created;
  }

  /**
   * Detects duplicate references (by DOI or normalized title) and missing metadata fields.
   */
  async auditWorkspaceReferences(
    userId: string,
    workspaceId: string,
    projectId?: string
  ) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    const refs = await this.models.research.listReferences(
      workspaceId,
      projectId
    );

    const byDoi = new Map<string, typeof refs>();
    const byTitle = new Map<string, typeof refs>();
    const missingMetadata: Array<{
      referenceId: string;
      citeKey: string;
      title: string;
      missingFields: string[];
    }> = [];

    for (const r of refs) {
      if (r.doi) {
        const key = cleanDoi(r.doi).toLowerCase();
        byDoi.set(key, [...(byDoi.get(key) ?? []), r]);
      }
      const normTitle = normalizeTitleForCompare(r.title);
      if (normTitle) {
        byTitle.set(normTitle, [...(byTitle.get(normTitle) ?? []), r]);
      }

      const missing: string[] = [];
      const authors = Array.isArray(r.authors) ? r.authors : [];
      if (authors.length === 0) missing.push('authors');
      if (!r.publicationYear) missing.push('publicationYear');
      if (!r.publication) missing.push('publication');
      if (!r.doi) missing.push('doi');
      if (missing.length > 0) {
        missingMetadata.push({
          referenceId: r.id,
          citeKey: r.citeKey,
          title: r.title,
          missingFields: missing,
        });
      }
    }

    const duplicateGroups: Array<{
      reason: string;
      referenceIds: string[];
      titles: string[];
    }> = [];
    const seenPairs = new Set<string>();

    for (const [doi, group] of byDoi.entries()) {
      if (group.length > 1) {
        const sig = group.map(g => g.id).sort().join('|');
        seenPairs.add(sig);
        duplicateGroups.push({
          reason: `Duplicate DOI: ${doi}`,
          referenceIds: group.map(g => g.id),
          titles: group.map(g => g.title),
        });
      }
    }
    for (const [, group] of byTitle.entries()) {
      if (group.length > 1) {
        const sig = group.map(g => g.id).sort().join('|');
        if (!seenPairs.has(sig)) {
          duplicateGroups.push({
            reason: `Duplicate Title: "${group[0].title}"`,
            referenceIds: group.map(g => g.id),
            titles: group.map(g => g.title),
          });
        }
      }
    }

    return { duplicateGroups, missingMetadata, totalReferences: refs.length };
  }

  /**
   * Scans document text for `[@citeKey]` or `\cite{citeKey}` markers,
   * numbers IEEE citations sequentially in exact order of first appearance,
   * renumbers automatically if document section order changes,
   * and cross-checks in-text citations against the Reference Manager.
   */
  async formatDocumentCitations(params: {
    userId: string;
    workspaceId: string;
    text: string;
    style?: CitationStyleType;
    projectId?: string;
  }) {
    await this.ac
      .user(params.userId)
      .workspace(params.workspaceId)
      .assert('Workspace.Read');

    const style = (params.style ?? 'ieee') as CitationStyleType;
    const refs = await this.models.research.listReferences(
      params.workspaceId,
      params.projectId
    );
    const byCiteKey = new Map(refs.map(r => [r.citeKey.toLowerCase(), r]));

    // Match [@key] or [@key1; @key2] or \cite{key1, key2}
    const tokenRegex = /\[@([a-zA-Z0-9_.:-]+(?:\s*;\s*@[a-zA-Z0-9_.:-]+)*)\]|\\cite\{([^}]+)\}/g;

    const assignedOrder: typeof refs = [];
    const assignedNumberById = new Map<string, number>();
    const missingCitationKeys = new Set<string>();

    const getNumberForKey = (rawKey: string): { num?: number; ref?: (typeof refs)[number] } => {
      const ref = byCiteKey.get(rawKey.trim().toLowerCase());
      if (!ref) {
        missingCitationKeys.add(rawKey.trim());
        return {};
      }
      let num = assignedNumberById.get(ref.id);
      if (!num) {
        assignedOrder.push(ref);
        num = assignedOrder.length;
        assignedNumberById.set(ref.id, num);
      }
      return { num, ref };
    };

    const renumberedText = params.text.replace(
      tokenRegex,
      (full, bracketGroup, latexGroup) => {
        const rawKeys = bracketGroup
          ? String(bracketGroup)
              .split(';')
              .map(s => s.replace(/^@/, '').trim())
          : String(latexGroup)
              .split(',')
              .map(s => s.trim());

        const mapped = rawKeys.map(k => ({ key: k, ...getNumberForKey(k) }));
        if (style === 'ieee') {
          const validNums = mapped
            .map(m => (m.num ? `[${m.num}]` : `[${m.key}?]`))
            .join('');
          return validNums || full;
        }
        // Author-year inline for APA / MLA / Chicago
        const labels = mapped.map(m => {
          if (!m.ref) return `${m.key}?`;
          const authors = Array.isArray(m.ref.authors)
            ? m.ref.authors.map(String)
            : [];
          const surname =
            authors[0]?.split(/\s+/).pop() || m.ref.citeKey;
          const yr = m.ref.publicationYear ?? 'n.d.';
          return style === 'mla' ? `${surname}` : `${surname}, ${yr}`;
        });
        return `(${labels.join('; ')})`;
      }
    );

    const formattedBibliography = assignedOrder.map((ref, idx) =>
      formatReferenceEntry(ref, style, idx + 1)
    );
    const uncitedReferences = refs
      .filter(r => !assignedNumberById.has(r.id))
      .map(r => ({ id: r.id, citeKey: r.citeKey, title: r.title }));

    return {
      style,
      renumberedText,
      citedOrder: assignedOrder.map((ref, idx) => ({
        index: idx + 1,
        referenceId: ref.id,
        citeKey: ref.citeKey,
        title: ref.title,
        formatted: formattedBibliography[idx],
      })),
      formattedBibliography,
      bibliographyText: formattedBibliography.join('\n'),
      missingCitationKeys: Array.from(missingCitationKeys),
      uncitedReferences,
    };
  }
}
