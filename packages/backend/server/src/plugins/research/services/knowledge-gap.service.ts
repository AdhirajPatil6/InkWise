import { Inject, Injectable, Logger, Optional } from '@nestjs/common';

import { BadRequest, Config, safeFetch } from '../../../base';
import { PermissionAccess } from '../../../core/permission';
import {
  AnalyzeKnowledgeGapSchema,
  ExternalLiteratureSearchSchema,
  SaveKnowledgeGapRunSchema,
  WritingCoachSuggestSchema,
} from '../schemas/knowledge-gap.schema';
import { callGeminiStructuredJson, resolveGeminiApiKey } from './gemini-client';

export interface SavedGapRunRecord {
  scopeKey: string;
  userId: string;
  workspaceId: string;
  savedAt: string;
  snapshot: Record<string, unknown>;
}

const GAP_QUESTIONS_SCHEMA = {
  type: 'OBJECT',
  properties: {
    aiQuestions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          question: { type: 'STRING' },
          whyEmerged: { type: 'STRING' },
          missingEvidence: { type: 'STRING' },
          additionalResearchNeeded: { type: 'STRING' },
          relatedSourceIds: { type: 'ARRAY', items: { type: 'STRING' } },
          keywords: { type: 'ARRAY', items: { type: 'STRING' } },
          limitations: { type: 'STRING' },
        },
        required: [
          'question',
          'whyEmerged',
          'missingEvidence',
          'additionalResearchNeeded',
          'relatedSourceIds',
          'keywords',
          'limitations',
        ],
      },
    },
  },
  required: ['aiQuestions'],
};

@Injectable()
export class KnowledgeGapBackendService {
  private readonly logger = new Logger(KnowledgeGapBackendService.name);
  private readonly savedRuns = new Map<string, SavedGapRunRecord[]>();

  constructor(
    @Inject(PermissionAccess) private readonly ac: PermissionAccess,
    @Optional() @Inject(Config) private readonly config?: Config
  ) {}

  async analyzeGaps(userId: string, workspaceId: string, rawBody: unknown) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    const parsed = AnalyzeKnowledgeGapSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message ||
          'Invalid knowledge gap analysis request.'
      );
    }

    const input = parsed.data;
    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey || input.sources.length < 2) {
      return { aiQuestions: [], aiAvailable: Boolean(apiKey) };
    }

    const systemPrompt = `You are InkWise Research Gap Analyst.
STRICT RULES:
1. Analyze ONLY the supplied workspace sources and snippets. Never fabricate papers, DOIs, authors, or statistics.
2. Do NOT claim a topic is missing from all academic literature — frame gaps strictly as gaps within the user's collected research.
3. Propose 2-4 concrete, testable research questions grounded in actual limitations, weak coverage, or methodological tensions in the supplied sources.
4. Reference ONLY source IDs present in the input in relatedSourceIds.`;

    try {
      const result = (await callGeminiStructuredJson({
        apiKey,
        systemPrompt,
        userPrompt: JSON.stringify({
          sources: input.sources.slice(0, 30),
          snippets: input.snippets.slice(0, 40),
          localThemes: input.localThemes,
          localContradictionCount: input.localContradictionCount,
        }),
        responseSchema: GAP_QUESTIONS_SCHEMA,
        temperature: 0.25,
        maxOutputTokens: 2048,
        logger: this.logger,
      })) as { aiQuestions?: unknown[] };

      return {
        aiQuestions: Array.isArray(result?.aiQuestions)
          ? result.aiQuestions
          : [],
        aiAvailable: true,
      };
    } catch (err) {
      this.logger.warn(
        `KnowledgeGap AI fallback: ${err instanceof Error ? err.message : String(err)}`
      );
      return { aiQuestions: [], aiAvailable: true };
    }
  }

  async saveRun(userId: string, workspaceId: string, rawBody: unknown) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    const parsed = SaveKnowledgeGapRunSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid gap run payload.'
      );
    }
    const key = `${workspaceId}:${userId}:${parsed.data.scopeKey}`;
    const list = this.savedRuns.get(key) ?? [];
    const entry: SavedGapRunRecord = {
      scopeKey: parsed.data.scopeKey,
      userId,
      workspaceId,
      savedAt: new Date().toISOString(),
      snapshot: parsed.data.snapshot,
    };
    this.savedRuns.set(key, [entry, ...list].slice(0, 20));
    return { saved: true, count: Math.min(20, list.length + 1) };
  }

  async listRuns(userId: string, workspaceId: string, scopeKey: string) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    const key = `${workspaceId}:${userId}:${scopeKey}`;
    return { runs: this.savedRuns.get(key) ?? [] };
  }

  async searchExternalLiterature(
    userId: string,
    workspaceId: string,
    rawBody: unknown
  ) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    const parsed = ExternalLiteratureSearchSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid search query.'
      );
    }

    try {
      const url = `https://api.openalex.org/works?search=${encodeURIComponent(
        parsed.data.query.trim()
      )}&per-page=6&sort=cited_by_count:desc`;
      const res = await safeFetch(
        url,
        {
          method: 'GET',
          headers: {
            'User-Agent': 'InkWise-Research/1.0',
            Accept: 'application/json',
          },
        },
        { timeoutMs: 10_000, maxRedirects: 2, maxBytes: 2 * 1024 * 1024 }
      );
      if (!res.ok) return { items: [] };
      const json = (await res.json()) as any;
      const items = (json?.results ?? []).map((work: any) => ({
        title: work.display_name || work.title || 'Untitled Paper',
        authors: Array.isArray(work.authorships)
          ? work.authorships
              .map((a: any) => a.author?.display_name)
              .filter(Boolean)
          : [],
        publicationYear: work.publication_year ?? null,
        publication: work.primary_location?.source?.display_name ?? null,
        doi: work.doi
          ? String(work.doi).replace(/^https?:\/\/doi\.org\//i, '')
          : null,
        url: work.doi || work.id || null,
        citedByCount: Number(work.cited_by_count ?? 0),
        source: 'openalex' as const,
        isExternalToWorkspace: true as const,
      }));
      return { items };
    } catch {
      return { items: [] };
    }
  }

  async synthesizeWritingAddition(
    userId: string,
    workspaceId: string,
    rawBody: unknown
  ) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    const parsed = WritingCoachSuggestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid writing coach request.'
      );
    }

    const input = parsed.data;
    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey) {
      return { suggestedParagraph: null, aiAvailable: false };
    }

    const schema = {
      type: 'OBJECT',
      properties: {
        suggestedParagraph: { type: 'STRING' },
      },
      required: ['suggestedParagraph'],
    };

    const citeHint = input.citationKey
      ? `Include [@${input.citationKey}].`
      : '';
    const systemPrompt = `You are InkWise Academic Writing Coach.
STRICT RULES:
1. Write ONE concise academic sentence or short 2-sentence bridge integrating the provided Canvas material into the user's Page section.
2. Rely ONLY on the supplied Canvas material text. Never invent papers, DOIs, authors, statistics, or external claims.
3. Match the academic register of the surrounding paragraph. ${citeHint}`;

    try {
      const result = (await callGeminiStructuredJson({
        apiKey,
        systemPrompt,
        userPrompt: JSON.stringify(input),
        responseSchema: schema,
        temperature: 0.2,
        maxOutputTokens: 512,
        logger: this.logger,
      })) as { suggestedParagraph?: string };

      return {
        suggestedParagraph: result?.suggestedParagraph?.trim() || null,
        aiAvailable: true,
      };
    } catch (err) {
      this.logger.warn(
        `WritingCoach AI fallback: ${err instanceof Error ? err.message : String(err)}`
      );
      return { suggestedParagraph: null, aiAvailable: true };
    }
  }
}
