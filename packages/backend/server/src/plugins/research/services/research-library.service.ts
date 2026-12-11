import { Injectable, Logger, Optional } from '@nestjs/common';
import { ResearchReadingStatus } from '@prisma/client';
import { nanoid } from 'nanoid';
import { z } from 'zod';

import {
  BadRequest,
  BlobQuotaExceeded,
  NotFound,
  safeFetch,
  StorageQuotaExceeded,
} from '../../../base';
import { PermissionAccess } from '../../../core/permission';
import { QuotaService } from '../../../core/quota';
import { WorkspaceBlobStorage } from '../../../core/storage';
import { Models, type ResearchPaperFilter } from '../../../models';
import { assertSafeUrl, parseDoc } from '../../../native';
import { CopilotEmbeddingClientService } from '../../copilot/embedding';

const MAX_PDF_BYTES = 50 * 1024 * 1024; // 50 MB

const CreatePaperSchema = z.object({
  workspaceId: z.string().min(1),
  projectId: z.string().optional(),
  collectionName: z.string().trim().max(120).optional(),
  title: z.string().trim().min(1).max(500),
  abstract: z.string().max(20000).optional(),
  authors: z.array(z.string().trim().min(1)).max(100).optional(),
  publicationYear: z.number().int().min(1500).max(2100).optional(),
  doi: z.string().trim().max(200).optional(),
  publication: z.string().trim().max(300).optional(),
  publicationUrl: z.string().trim().max(2000).optional(),
  keywords: z.array(z.string().trim().min(1)).max(50).optional(),
  tags: z.array(z.string().trim().min(1)).max(50).optional(),
  readingStatus: z
    .enum(['unread', 'reading', 'completed', 'important'])
    .optional(),
});

const UpdatePaperSchema = z.object({
  workspaceId: z.string().min(1),
  id: z.string().min(1),
  projectId: z.string().nullable().optional(),
  collectionName: z.string().trim().max(120).nullable().optional(),
  title: z.string().trim().min(1).max(500).optional(),
  abstract: z.string().max(20000).nullable().optional(),
  authors: z.array(z.string().trim().min(1)).max(100).optional(),
  publicationYear: z.number().int().min(1500).max(2100).nullable().optional(),
  doi: z.string().trim().max(200).nullable().optional(),
  publication: z.string().trim().max(300).nullable().optional(),
  publicationUrl: z.string().trim().max(2000).nullable().optional(),
  keywords: z.array(z.string().trim().min(1)).max(50).optional(),
  tags: z.array(z.string().trim().min(1)).max(50).optional(),
  personalNotesDocId: z.string().nullable().optional(),
  readingStatus: z
    .enum(['unread', 'reading', 'completed', 'important'])
    .optional(),
  isFavorite: z.boolean().optional(),
});

function cleanDoiString(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim();
}

function stripXmlTags(input: string): string {
  return input
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeCiteKey(
  authors: string[],
  year?: number | null,
  title?: string
): string {
  const firstAuthor = (authors[0] ?? 'ref')
    .split(/\s+/)
    .pop()
    ?.replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
  const titleWord = (title ?? 'paper')
    .split(/\s+/)
    .find(w => w.length > 3)
    ?.replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
  return `${firstAuthor || 'ref'}${year || ''}${titleWord || ''}` || nanoid(6);
}

function buildBibtex(opts: {
  citeKey: string;
  title: string;
  authors: string[];
  year?: number | null;
  publication?: string | null;
  doi?: string | null;
  url?: string | null;
}): string {
  const lines = [`@article{${opts.citeKey},`, `  title = {${opts.title}},`];
  if (opts.authors.length) {
    lines.push(`  author = {${opts.authors.join(' and ')}},`);
  }
  if (opts.year) {
    lines.push(`  year = {${opts.year}},`);
  }
  if (opts.publication) {
    lines.push(`  journal = {${opts.publication}},`);
  }
  if (opts.doi) {
    lines.push(`  doi = {${opts.doi}},`);
  }
  if (opts.url) {
    lines.push(`  url = {${opts.url}},`);
  }
  lines.push('}');
  return lines.join('\n');
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extractMetaTags(html: string): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  const metaRegex = /<meta\s+([^>]*?)>/gi;
  let match: RegExpExecArray | null;
  while ((match = metaRegex.exec(html)) !== null) {
    const attrs = match[1];
    const nameMatch = /(?:name|property)=["']([^"']+)["']/i.exec(attrs);
    const contentMatch = /content=["']([^"']*)["']/i.exec(attrs);
    if (nameMatch && contentMatch) {
      const key = nameMatch[1].toLowerCase();
      map[key] = map[key] ?? [];
      map[key].push(decodeHtmlEntities(contentMatch[1].trim()));
    }
  }
  return map;
}

@Injectable()
export class ResearchLibraryService {
  private readonly logger = new Logger(ResearchLibraryService.name);

  constructor(
    private readonly models: Models,
    private readonly ac: PermissionAccess,
    private readonly quota: QuotaService,
    private readonly blobStorage: WorkspaceBlobStorage,
    @Optional()
    private readonly embeddingClients?: CopilotEmbeddingClientService
  ) {}

  async listPapers(
    userId: string,
    workspaceId: string,
    filter: ResearchPaperFilter = {}
  ) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    return await this.models.research.listPapers(workspaceId, filter);
  }

  async getPaper(userId: string, workspaceId: string, id: string) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    const paper = await this.models.research.getPaper(workspaceId, id);
    if (!paper) {
      throw new NotFound(`Research paper ${id} not found`);
    }
    return paper;
  }

  async markPaperOpened(userId: string, workspaceId: string, id: string) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    const paper = await this.models.research.updatePaper(workspaceId, id, {
      lastOpenedAt: new Date(),
    });
    if (!paper) {
      throw new NotFound(`Research paper ${id} not found`);
    }
    return paper;
  }

  async createPaper(userId: string, input: z.input<typeof CreatePaperSchema>) {
    const parsed = CreatePaperSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequest(parsed.error.issues.map(i => i.message).join('; '));
    }
    const data = parsed.data;
    await this.ac
      .user(userId)
      .workspace(data.workspaceId)
      .assert('Workspace.CreateDoc');

    if (data.doi) {
      const cleanDoi = cleanDoiString(data.doi);
      data.doi = cleanDoi;
    }

    const paper = await this.models.research.createPaper({
      workspaceId: data.workspaceId,
      projectId: data.projectId ?? null,
      collectionName: data.collectionName ?? null,
      title: data.title,
      abstract: data.abstract ?? null,
      authors: data.authors ?? [],
      publicationYear: data.publicationYear ?? null,
      doi: data.doi ?? null,
      publication: data.publication ?? null,
      publicationUrl: data.publicationUrl ?? null,
      keywords: data.keywords ?? [],
      tags: data.tags ?? [],
      readingStatus: (data.readingStatus ?? 'unread') as ResearchReadingStatus,
      createdBy: userId,
    });

    await this.ensureReferenceForPaper(paper);
    return paper;
  }

  async updatePaper(userId: string, input: z.input<typeof UpdatePaperSchema>) {
    const parsed = UpdatePaperSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequest(parsed.error.issues.map(i => i.message).join('; '));
    }
    const { workspaceId, id, ...patch } = parsed.data;
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .assert('Workspace.CreateDoc');

    if (patch.doi) {
      patch.doi = cleanDoiString(patch.doi);
    }

    const updated = await this.models.research.updatePaper(workspaceId, id, {
      ...patch,
      readingStatus: patch.readingStatus as ResearchReadingStatus | undefined,
    });
    if (!updated) {
      throw new NotFound(`Research paper ${id} not found`);
    }
    return updated;
  }

  async deletePaper(userId: string, workspaceId: string, id: string) {
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .assert('Workspace.CreateDoc');
    const paper = await this.models.research.getPaper(workspaceId, id);
    if (!paper) {
      throw new NotFound(`Research paper ${id} not found`);
    }
    const deleted = await this.models.research.deletePaper(workspaceId, id);
    if (deleted && paper.pdfBlobKey) {
      await this.blobStorage
        .delete(workspaceId, paper.pdfBlobKey)
        .catch(err =>
          this.logger.warn(
            `Failed to delete blob ${paper.pdfBlobKey} for paper ${id}`,
            err
          )
        );
    }
    return deleted;
  }

  async uploadPaperPdf(options: {
    userId: string;
    workspaceId: string;
    fileName: string;
    buffer: Buffer;
    projectId?: string;
    title?: string;
    collectionName?: string;
    tags?: string[];
  }) {
    const {
      userId,
      workspaceId,
      fileName,
      buffer,
      projectId,
      title,
      collectionName,
      tags,
    } = options;

    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .assert('Workspace.Blobs.Write');

    if (!buffer || buffer.length === 0) {
      throw new BadRequest('Uploaded PDF file is empty.');
    }
    if (buffer.length > MAX_PDF_BYTES) {
      throw new BadRequest(
        `PDF exceeds maximum allowed size (${MAX_PDF_BYTES / (1024 * 1024)} MB).`
      );
    }

    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      throw new BadRequest('Invalid PDF file: missing %PDF- signature.');
    }

    const checkExceeded =
      await this.quota.getWorkspaceQuotaCalculator(workspaceId);
    const quotaResult = checkExceeded(buffer.length);
    if (quotaResult?.blobQuotaExceeded) {
      throw new BlobQuotaExceeded();
    } else if (quotaResult?.storageQuotaExceeded) {
      throw new StorageQuotaExceeded();
    }

    const blobKey = `research-paper-${nanoid()}.pdf`;
    await this.blobStorage.put(workspaceId, blobKey, buffer);

    let extractedText: string | null = null;
    let extractedChunks: string[] = [];
    try {
      const parsed = await parseDoc(fileName || 'paper.pdf', buffer);
      extractedChunks = parsed.chunks.map(c => c.content).filter(Boolean);
      if (extractedChunks.length > 0) {
        extractedText = extractedChunks.join('\n\n');
      }
    } catch (error) {
      this.logger.warn(
        `PDF text extraction failed for ${fileName} (continuing with binary storage)`,
        error as Error
      );
    }

    const heuristic = this.extractMetadataHeuristics(
      extractedText ?? '',
      fileName
    );
    const paperTitle = title?.trim() || heuristic.title;

    const paper = await this.models.research.createPaper({
      workspaceId,
      projectId: projectId ?? null,
      collectionName: collectionName ?? null,
      title: paperTitle,
      abstract: heuristic.abstract,
      authors: heuristic.authors,
      publicationYear: heuristic.publicationYear,
      doi: heuristic.doi,
      keywords: [],
      tags: tags ?? [],
      pdfBlobKey: blobKey,
      metadata: {
        originalFileName: fileName,
        sizeBytes: buffer.length,
        source: 'pdf_upload',
      },
      extractedText,
      readingStatus: 'unread',
      createdBy: userId,
    });

    await this.ensureReferenceForPaper(paper);

    if (extractedChunks.length > 0) {
      this.indexPdfEmbeddings(
        workspaceId,
        blobKey,
        extractedChunks,
        userId
      ).catch(() => undefined);
    }

    return paper;
  }

  async getPaperPdfStream(
    userId: string,
    workspaceId: string,
    paperId: string
  ) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    const paper = await this.models.research.getPaper(workspaceId, paperId);
    if (!paper || !paper.pdfBlobKey) {
      throw new NotFound(`PDF attachment not found for paper ${paperId}`);
    }
    const blob = await this.blobStorage.get(
      workspaceId,
      paper.pdfBlobKey,
      false
    );
    if (!blob.body) {
      throw new NotFound(`PDF blob ${paper.pdfBlobKey} missing in storage`);
    }
    return { paper, blob };
  }

  async importPaperByDoi(options: {
    userId: string;
    workspaceId: string;
    doi: string;
    projectId?: string;
    collectionName?: string;
    tags?: string[];
  }) {
    const { userId, workspaceId, projectId, collectionName, tags } = options;
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .assert('Workspace.CreateDoc');

    const doi = cleanDoiString(options.doi);
    if (!doi || !/^10\.\d{4,9}\/[-._;()/:A-Z0-9]+$/i.test(doi)) {
      throw new BadRequest(`Invalid DOI format: ${options.doi}`);
    }

    const existing = await this.models.research.findPaperByDoi(
      workspaceId,
      doi
    );
    if (existing) {
      return existing;
    }

    const meta = await this.fetchDoiMetadata(doi);

    const paper = await this.models.research.createPaper({
      workspaceId,
      projectId: projectId ?? null,
      collectionName: collectionName ?? null,
      title: meta.title,
      abstract: meta.abstract,
      authors: meta.authors,
      publicationYear: meta.publicationYear,
      doi,
      publication: meta.publication,
      publicationUrl: meta.publicationUrl ?? `https://doi.org/${doi}`,
      keywords: meta.keywords,
      tags: tags ?? [],
      metadata: {
        source: meta.source,
        csl: meta.csl,
      },
      readingStatus: 'unread',
      createdBy: userId,
    });

    await this.ensureReferenceForPaper(paper);
    return paper;
  }

  async importPaperByUrl(options: {
    userId: string;
    workspaceId: string;
    url: string;
    projectId?: string;
    collectionName?: string;
    tags?: string[];
  }) {
    const { userId, workspaceId, url, projectId, collectionName, tags } =
      options;
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .assert('Workspace.CreateDoc');

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url.trim());
    } catch {
      throw new BadRequest(`Invalid URL: ${url}`);
    }
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      throw new BadRequest('Only HTTP and HTTPS URLs are supported.');
    }

    assertSafeUrl({ url: parsedUrl.toString() });

    // 1. DOI URL
    if (/^(?:dx\.)?doi\.org$/i.test(parsedUrl.hostname)) {
      const doiPath = parsedUrl.pathname.replace(/^\/+/, '');
      return await this.importPaperByDoi({
        userId,
        workspaceId,
        doi: doiPath,
        projectId,
        collectionName,
        tags,
      });
    }

    // 2. arXiv URL (abs or pdf)
    const arxivMatch =
      /arxiv\.org\/(?:abs|pdf)\/([0-9]{4}\.[0-9]{4,5}(?:v\d+)?|[a-z-]+(?:\.[A-Z]{2})?\/\d{7}(?:v\d+)?)/i.exec(
        parsedUrl.toString()
      );
    if (arxivMatch) {
      return await this.importArxivPaper({
        userId,
        workspaceId,
        arxivId: arxivMatch[1],
        projectId,
        collectionName,
        tags,
      });
    }

    // 3. Direct fetch (PDF or HTML academic metadata)
    const res = await safeFetch(
      parsedUrl.toString(),
      {
        method: 'GET',
        headers: {
          'User-Agent': 'InkWise-Research-Workspace/1.0',
          Accept: 'application/pdf,text/html,application/xhtml+xml,*/*',
        },
      },
      {
        timeoutMs: 20_000,
        maxRedirects: 5,
        maxBytes: MAX_PDF_BYTES,
      }
    );

    if (!res.ok) {
      throw new BadRequest(
        `Failed to fetch paper URL (${res.status} ${res.statusText}).`
      );
    }

    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    const buf = Buffer.from(await res.arrayBuffer());

    if (
      contentType.includes('application/pdf') ||
      buf.subarray(0, 5).toString('ascii') === '%PDF-'
    ) {
      const fileName =
        parsedUrl.pathname.split('/').pop() || `paper-${nanoid(6)}.pdf`;
      return await this.uploadPaperPdf({
        userId,
        workspaceId,
        fileName: fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`,
        buffer: buf,
        projectId,
        collectionName,
        tags,
      });
    }

    const html = buf.toString('utf-8');
    const metaTags = extractMetaTags(html);

    const doiFromMeta =
      metaTags['citation_doi']?.[0] || metaTags['dc.identifier']?.[0];
    if (doiFromMeta && /^10\.\d{4,9}\//i.test(cleanDoiString(doiFromMeta))) {
      try {
        return await this.importPaperByDoi({
          userId,
          workspaceId,
          doi: cleanDoiString(doiFromMeta),
          projectId,
          collectionName,
          tags,
        });
      } catch {
        // Fallback to HTML meta extraction below
      }
    }

    const titleTagMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    const title =
      metaTags['citation_title']?.[0] ||
      metaTags['og:title']?.[0] ||
      metaTags['dc.title']?.[0] ||
      (titleTagMatch ? decodeHtmlEntities(titleTagMatch[1].trim()) : '') ||
      parsedUrl.hostname;

    const authors =
      metaTags['citation_author'] ||
      metaTags['dc.creator'] ||
      metaTags['author'] ||
      [];

    const abstract =
      metaTags['citation_abstract']?.[0] ||
      metaTags['description']?.[0] ||
      metaTags['og:description']?.[0] ||
      null;

    const dateStr =
      metaTags['citation_publication_date']?.[0] ||
      metaTags['citation_date']?.[0] ||
      metaTags['dc.date']?.[0];
    const yearMatch = dateStr ? /\b(19|20)\d{2}\b/.exec(dateStr) : null;
    const publicationYear = yearMatch ? Number(yearMatch[0]) : null;

    const publication =
      metaTags['citation_journal_title']?.[0] ||
      metaTags['citation_conference_title']?.[0] ||
      metaTags['og:site_name']?.[0] ||
      null;

    const keywordsRaw =
      metaTags['citation_keywords'] || metaTags['keywords'] || [];
    const keywords = keywordsRaw
      .flatMap(k => k.split(/[,;]/))
      .map(k => k.trim())
      .filter(Boolean);

    const paper = await this.models.research.createPaper({
      workspaceId,
      projectId: projectId ?? null,
      collectionName: collectionName ?? null,
      title,
      abstract,
      authors,
      publicationYear,
      doi: doiFromMeta ? cleanDoiString(doiFromMeta) : null,
      publication,
      publicationUrl: parsedUrl.toString(),
      keywords,
      tags: tags ?? [],
      metadata: { source: 'url_import' },
      readingStatus: 'unread',
      createdBy: userId,
    });

    await this.ensureReferenceForPaper(paper);
    return paper;
  }

  private async importArxivPaper(options: {
    userId: string;
    workspaceId: string;
    arxivId: string;
    projectId?: string;
    collectionName?: string;
    tags?: string[];
  }) {
    const cleanId = options.arxivId.replace(/\.pdf$/i, '');
    const apiUrl = `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(cleanId)}`;
    const res = await safeFetch(
      apiUrl,
      { method: 'GET', headers: { 'User-Agent': 'InkWise-Research/1.0' } },
      { timeoutMs: 15_000, maxRedirects: 3, maxBytes: 5 * 1024 * 1024 }
    );
    if (!res.ok) {
      throw new BadRequest(`Failed to query arXiv for ${cleanId}`);
    }
    const xml = await res.text();
    const entryMatch = /<entry>([\s\S]*?)<\/entry>/i.exec(xml);
    if (!entryMatch) {
      throw new NotFound(`arXiv entry ${cleanId} not found`);
    }
    const entry = entryMatch[1];
    const titleMatch = /<title>([\s\S]*?)<\/title>/i.exec(entry);
    const summaryMatch = /<summary>([\s\S]*?)<\/summary>/i.exec(entry);
    const publishedMatch = /<published>(\d{4})-/i.exec(entry);
    const authorMatches = [
      ...entry.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/gi),
    ];
    const categoryMatches = [
      ...entry.matchAll(/<category[^>]*term=["']([^"']+)["']/gi),
    ];

    const title = titleMatch
      ? titleMatch[1].replace(/\s+/g, ' ').trim()
      : `arXiv:${cleanId}`;
    const abstract = summaryMatch
      ? summaryMatch[1].replace(/\s+/g, ' ').trim()
      : null;
    const authors = authorMatches.map(m => m[1].trim()).filter(Boolean);
    const publicationYear = publishedMatch ? Number(publishedMatch[1]) : null;
    const keywords = categoryMatches.map(m => m[1]).filter(Boolean);
    const pdfUrl = `https://arxiv.org/pdf/${cleanId}.pdf`;
    const absUrl = `https://arxiv.org/abs/${cleanId}`;

    // Attempt to fetch PDF into workspace storage so PDF Reader works right away
    let pdfBlobKey: string | null = null;
    let extractedText: string | null = null;
    try {
      const pdfRes = await safeFetch(
        pdfUrl,
        { method: 'GET', headers: { 'User-Agent': 'InkWise-Research/1.0' } },
        { timeoutMs: 20_000, maxRedirects: 5, maxBytes: MAX_PDF_BYTES }
      );
      if (pdfRes.ok) {
        const buf = Buffer.from(await pdfRes.arrayBuffer());
        if (buf.subarray(0, 5).toString('ascii') === '%PDF-') {
          const checkExceeded = await this.quota.getWorkspaceQuotaCalculator(
            options.workspaceId
          );
          const q = checkExceeded(buf.length);
          if (!q?.blobQuotaExceeded && !q?.storageQuotaExceeded) {
            pdfBlobKey = `research-paper-${nanoid()}.pdf`;
            await this.blobStorage.put(options.workspaceId, pdfBlobKey, buf);
            try {
              const parsed = await parseDoc(`${cleanId}.pdf`, buf);
              extractedText = parsed.chunks
                .map(c => c.content)
                .filter(Boolean)
                .join('\n\n');
            } catch {
              // ignore extraction failure
            }
          }
        }
      }
    } catch (error) {
      this.logger.warn(
        `Could not download arXiv PDF ${pdfUrl}, saving metadata only`,
        error as Error
      );
    }

    const paper = await this.models.research.createPaper({
      workspaceId: options.workspaceId,
      projectId: options.projectId ?? null,
      collectionName: options.collectionName ?? null,
      title,
      abstract,
      authors,
      publicationYear,
      doi: null,
      publication: `arXiv:${cleanId}`,
      publicationUrl: absUrl,
      keywords,
      tags: Array.from(new Set(['arXiv', ...(options.tags ?? [])])),
      pdfBlobKey,
      extractedText,
      metadata: { source: 'arxiv', arxivId: cleanId, pdfUrl },
      readingStatus: 'unread',
      createdBy: options.userId,
    });

    await this.ensureReferenceForPaper(paper);
    return paper;
  }

  private async fetchDoiMetadata(doi: string) {
    // Try Crossref first
    try {
      const crUrl = `https://api.crossref.org/works/${encodeURIComponent(doi)}`;
      const res = await safeFetch(
        crUrl,
        {
          method: 'GET',
          headers: {
            'User-Agent': 'InkWise-Research/1.0 (mailto:support@inkwise.app)',
            Accept: 'application/json',
          },
        },
        { timeoutMs: 12_000, maxRedirects: 3, maxBytes: 5 * 1024 * 1024 }
      );
      if (res.ok) {
        const json = (await res.json()) as { message?: Record<string, any> };
        const m = json.message;
        if (m) {
          const title = Array.isArray(m.title) ? m.title[0] : m.title || doi;
          const authors = Array.isArray(m.author)
            ? m.author
                .map((a: any) =>
                  [a.given, a.family].filter(Boolean).join(' ').trim()
                )
                .filter(Boolean)
            : [];
          const abstract =
            typeof m.abstract === 'string' ? stripXmlTags(m.abstract) : null;
          const dateParts =
            m.published?.['date-parts']?.[0] ||
            m['published-print']?.['date-parts']?.[0] ||
            m['published-online']?.['date-parts']?.[0] ||
            m.issued?.['date-parts']?.[0];
          const publicationYear =
            Array.isArray(dateParts) && typeof dateParts[0] === 'number'
              ? dateParts[0]
              : null;
          const publication = Array.isArray(m['container-title'])
            ? m['container-title'][0] || null
            : m['container-title'] || null;
          const keywords = Array.isArray(m.subject) ? m.subject : [];

          return {
            source: 'crossref',
            title: String(title),
            authors,
            abstract,
            publicationYear,
            publication,
            publicationUrl: typeof m.URL === 'string' ? m.URL : null,
            keywords,
            csl: {
              id: doi,
              type: m.type || 'article-journal',
              title,
              author: m.author || [],
              'container-title': publication,
              DOI: doi,
              volume: m.volume,
              issue: m.issue,
              page: m.page,
              issued: publicationYear
                ? { 'date-parts': [[publicationYear]] }
                : undefined,
            },
          };
        }
      }
    } catch (error) {
      this.logger.warn(`Crossref lookup failed for ${doi}`, error as Error);
    }

    // Fallback to OpenAlex
    const oaUrl = `https://api.openalex.org/works/https://doi.org/${encodeURIComponent(doi)}`;
    const oaRes = await safeFetch(
      oaUrl,
      {
        method: 'GET',
        headers: {
          'User-Agent': 'InkWise-Research/1.0',
          Accept: 'application/json',
        },
      },
      { timeoutMs: 12_000, maxRedirects: 3, maxBytes: 5 * 1024 * 1024 }
    );
    if (!oaRes.ok) {
      throw new NotFound(`Could not resolve metadata for DOI: ${doi}`);
    }
    const oa = (await oaRes.json()) as Record<string, any>;
    const authors = Array.isArray(oa.authorships)
      ? oa.authorships.map((a: any) => a?.author?.display_name).filter(Boolean)
      : [];

    // Reconstruct abstract from OpenAlex inverted index if present
    let abstract: string | null = null;
    if (
      oa.abstract_inverted_index &&
      typeof oa.abstract_inverted_index === 'object'
    ) {
      const words: Array<[number, string]> = [];
      for (const [word, positions] of Object.entries(
        oa.abstract_inverted_index as Record<string, number[]>
      )) {
        for (const pos of positions) {
          words.push([pos, word]);
        }
      }
      words.sort((a, b) => a[0] - b[0]);
      abstract = words.map(w => w[1]).join(' ');
    }

    const publication = oa.primary_location?.source?.display_name || null;

    return {
      source: 'openalex',
      title: String(oa.title || doi),
      authors,
      abstract,
      publicationYear:
        typeof oa.publication_year === 'number' ? oa.publication_year : null,
      publication,
      publicationUrl:
        oa.primary_location?.landing_page_url || `https://doi.org/${doi}`,
      keywords: Array.isArray(oa.concepts)
        ? oa.concepts
            .slice(0, 8)
            .map((c: any) => c.display_name)
            .filter(Boolean)
        : [],
      csl: {
        id: doi,
        type: 'article-journal',
        title: oa.title || doi,
        DOI: doi,
        'container-title': publication,
        issued: oa.publication_year
          ? { 'date-parts': [[oa.publication_year]] }
          : undefined,
      },
    };
  }

  private extractMetadataHeuristics(text: string, fileName: string) {
    const cleanName = fileName
      .replace(/\.pdf$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim();

    if (!text) {
      return {
        title: cleanName || 'Untitled Paper',
        abstract: null as string | null,
        authors: [] as string[],
        publicationYear: null as number | null,
        doi: null as string | null,
      };
    }

    const lines = text
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(l => l.length > 0);

    const firstHeading =
      lines.find(
        l => l.length >= 8 && l.length <= 200 && !/^arxiv:/i.test(l)
      ) ||
      cleanName ||
      'Untitled Paper';

    const abstractMatch =
      /(?:^|\n)\s*abstract[\s:—-]*([\s\S]{40,2000}?)(?=\n\s*(?:index terms|keywords|1\.?\s+introduction|I\.\s+INTRODUCTION|introduction)\b)/i.exec(
        text
      );

    const doiMatch = /\b(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)\b/i.exec(text);
    const yearMatch = /\b(19\d{2}|20[0-2]\d)\b/.exec(text.slice(0, 2500));

    return {
      title: firstHeading.slice(0, 300),
      abstract: abstractMatch
        ? abstractMatch[1].replace(/\s+/g, ' ').trim()
        : null,
      authors: [] as string[],
      publicationYear: yearMatch ? Number(yearMatch[1]) : null,
      doi: doiMatch ? cleanDoiString(doiMatch[1]) : null,
    };
  }

  private async ensureReferenceForPaper(paper: {
    id: string;
    workspaceId: string;
    projectId: string | null;
    title: string;
    authors: unknown;
    doi: string | null;
    publicationYear: number | null;
    publication: string | null;
    publicationUrl: string | null;
    metadata: unknown;
  }) {
    const authors = Array.isArray(paper.authors)
      ? paper.authors.map(String)
      : [];
    const citeKey = makeCiteKey(authors, paper.publicationYear, paper.title);
    const bibtex = buildBibtex({
      citeKey,
      title: paper.title,
      authors,
      year: paper.publicationYear,
      publication: paper.publication,
      doi: paper.doi,
      url: paper.publicationUrl,
    });
    const meta =
      paper.metadata && typeof paper.metadata === 'object'
        ? (paper.metadata as Record<string, any>)
        : {};

    await this.models.research.createReference({
      workspaceId: paper.workspaceId,
      projectId: paper.projectId,
      paperId: paper.id,
      citeKey,
      title: paper.title,
      authors,
      doi: paper.doi,
      publicationYear: paper.publicationYear,
      publication: paper.publication,
      citationMetadata: meta.csl ?? {
        id: citeKey,
        type: 'article-journal',
        title: paper.title,
        author: authors.map(name => ({ literal: name })),
        DOI: paper.doi ?? undefined,
        'container-title': paper.publication ?? undefined,
        issued: paper.publicationYear
          ? { 'date-parts': [[paper.publicationYear]] }
          : undefined,
      },
      citationStyle: 'ieee',
      bibtex,
    });
  }

  private async indexPdfEmbeddings(
    workspaceId: string,
    blobId: string,
    chunks: string[],
    userId: string
  ) {
    const client = this.embeddingClients?.getClient();
    if (!client) return;
    try {
      const configured = await client.configured();
      if (!configured) return;

      const normalized = chunks.slice(0, 128).map((content, index) => ({
        index,
        content: content.slice(0, 4000),
      }));
      const embeddings = await client.generateEmbeddings(normalized, {
        workspaceId,
        userId,
        featureKind: 'workspace_indexing',
      });
      await this.models.copilotWorkspace.insertBlobEmbeddings(
        workspaceId,
        blobId,
        embeddings
      );
    } catch (error) {
      this.logger.warn(
        `Async embedding indexing skipped for research PDF ${blobId}`,
        error as Error
      );
    }
  }
}
