import { Injectable, Logger, Optional } from '@nestjs/common';

import { Config } from '../../../base';
import { Models } from '../../../models';
import {
  callGeminiEmbedding,
  callGeminiStructuredJson,
  resolveGeminiApiKey,
} from '../../research/services/gemini-client';
import type { GeneratedJournalPayload } from '../schemas/lifepages.schema';

@Injectable()
export class MemorySearchService {
  private readonly logger = new Logger(MemorySearchService.name);

  constructor(
    private readonly models: Models,
    @Optional() private readonly config?: Config
  ) {}

  async indexJournalMemories(params: {
    userId: string;
    workspaceId: string;
    journalId: string;
    title: string;
    date?: Date | null;
    location?: string | null;
    tags: string[];
    content: GeneratedJournalPayload;
    fetchImpl?: typeof fetch;
  }): Promise<void> {
    const apiKey = resolveGeminiApiKey(this.config);
    const entries: Array<{
      memoryType: string;
      eventDate?: Date | null;
      location?: string | null;
      content: string;
      metadata: Record<string, unknown>;
      embedding?: number[] | null;
    }> = [];

    const summaryText = [
      params.title,
      params.location ? `Location: ${params.location}` : '',
      params.content.description,
      params.content.introduction,
      params.content.reflections,
      params.tags.length ? `Tags: ${params.tags.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    const safeEmbed = async (text: string): Promise<number[] | null> => {
      if (!apiKey || !text.trim()) return null;
      try {
        return await callGeminiEmbedding({
          apiKey,
          text,
          fetchImpl: params.fetchImpl,
          logger: this.logger,
        });
      } catch {
        return null;
      }
    };

    const [summaryVec, ...sectionVecs] = await Promise.all([
      safeEmbed(summaryText.slice(0, 4000)),
      ...params.content.sections.map(sec => {
        const secText = `${sec.heading}${sec.location ? ` (${sec.location})` : ''}: ${sec.content}`;
        return secText.trim().length >= 20
          ? safeEmbed(secText.slice(0, 3000))
          : Promise.resolve(null);
      }),
    ]);

    entries.push({
      memoryType: 'summary',
      eventDate: params.date ?? null,
      location: params.location ?? null,
      content: summaryText,
      metadata: {
        title: params.title,
        tags: params.tags,
        dateLabel: params.content.date ?? null,
      },
      embedding: summaryVec,
    });

    params.content.sections.forEach((sec, idx) => {
      const secText = `${sec.heading}${sec.location ? ` (${sec.location})` : ''}: ${sec.content}`;
      entries.push({
        memoryType: sec.event_type || 'milestone',
        eventDate: params.date ?? null,
        location: sec.location ?? params.location ?? null,
        content: secText,
        metadata: {
          sectionId: sec.id,
          heading: sec.heading,
          timeLabel: sec.time_label ?? null,
          mediaIds: sec.media.map(m => m.media_id),
        },
        embedding: sectionVecs[idx] ?? null,
      });
    });

    await this.models.journal.replaceJournalMemories(
      params.userId,
      params.workspaceId,
      params.journalId,
      entries.map(e => ({
        ...e,
        metadata: e.metadata as any,
      }))
    );
  }

  async searchMemories(params: {
    userId: string;
    workspaceId?: string;
    query: string;
    fetchImpl?: typeof fetch;
  }) {
    const q = params.query.trim();
    const allJournals = await this.models.journal.listUserJournals(
      params.userId,
      params.workspaceId
    );
    if (!q) {
      return {
        query: q,
        results: allJournals.slice(0, 20).map(j => ({
          journal: j,
          score: 1,
          matchedReason: 'Recent memory',
        })),
      };
    }

    const scoreMap = new Map<string, { score: number; reason: string }>();

    // 1. Hybrid pgvector semantic search
    const apiKey = resolveGeminiApiKey(this.config);
    if (apiKey) {
      try {
        const qVec = await callGeminiEmbedding({
          apiKey,
          text: q,
          fetchImpl: params.fetchImpl,
          logger: this.logger,
        });
        const vectorHits = await this.models.journal.searchMemoriesByVector(
          params.userId,
          params.workspaceId,
          qVec,
          25
        );
        for (const hit of vectorHits) {
          const prev = scoreMap.get(hit.journalId)?.score ?? 0;
          if (hit.similarity > prev) {
            scoreMap.set(hit.journalId, {
              score: Number(hit.similarity.toFixed(3)),
              reason: 'Semantic memory match',
            });
          }
        }
      } catch {
        // Keyword fallback remains complete
      }
    }

    // 2. Exact keyword, location, date & media metadata matching
    const terms = q
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(
        w =>
          w.length >= 2 &&
          ![
            'show',
            'all',
            'find',
            'when',
            'did',
            'the',
            'where',
            'with',
            'from',
            'this',
          ].includes(w)
      );

    for (const j of allJournals) {
      const content = (j.generatedContent ??
        {}) as Partial<GeneratedJournalPayload>;
      const corpus = [
        j.title,
        j.description,
        j.location ?? '',
        j.chapterTitle ?? '',
        j.originalInput,
        Array.isArray(j.tags) ? (j.tags as string[]).join(' ') : '',
        j.journalDate ? j.journalDate.toISOString().slice(0, 10) : '',
        ...(content.sections ?? []).map(s => `${s.heading} ${s.content}`),
        ...j.media.map(
          m =>
            `${m.originalFilename} ${m.caption ?? ''} ${m.imageDescription ?? ''} ${m.extractedText ?? ''} ${m.transcript ?? ''}`
        ),
      ]
        .join(' ')
        .toLowerCase();

      const matchedTerms = terms.filter(t => corpus.includes(t));
      if (matchedTerms.length > 0) {
        const kwScore = matchedTerms.length / Math.max(1, terms.length);
        const existing = scoreMap.get(j.id);
        const combined =
          Math.max(existing?.score ?? 0, 0) * 0.45 + kwScore * 0.75;
        scoreMap.set(j.id, {
          score: Number(combined.toFixed(3)),
          reason: `Matched: ${matchedTerms.join(', ')}`,
        });
      }
    }

    const results = allJournals
      .flatMap(j => {
        const entry = scoreMap.get(j.id);
        return entry
          ? [{ journal: j, score: entry.score, matchedReason: entry.reason }]
          : [];
      })
      .filter(r => r.score >= 0.25)
      .sort((a, b) => b.score - a.score);

    return { query: q, results };
  }

  async getChronologicalTimeline(userId: string, workspaceId?: string) {
    const journals = await this.models.journal.listUserJournals(
      userId,
      workspaceId
    );
    const items = journals.map(j => {
      const d = j.journalDate ?? j.createdAt;
      return {
        journalId: j.id,
        title: j.title,
        dateIso: d.toISOString(),
        dateLabel: d.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        location: j.location,
        description: j.description,
        tags: Array.isArray(j.tags) ? (j.tags as string[]) : [],
        photoCount: j.media.filter(m => m.fileType === 'image').length,
        docCount: j.media.filter(m => m.fileType === 'document').length,
        audioCount: j.media.filter(m => m.fileType === 'audio').length,
        coverMediaId:
          j.coverMediaId ??
          j.media.find(m => m.fileType === 'image')?.id ??
          null,
        chapterTitle: j.chapterTitle,
        events: j.events,
      };
    });

    const connections = this.findMemoryConnections(journals);
    return { timeline: items, connections };
  }

  findMemoryConnections(
    journals: Awaited<ReturnType<Models['journal']['listUserJournals']>>
  ) {
    const connections: Array<{
      label: string;
      reason: string;
      journalIds: string[];
    }> = [];

    // Group by shared location or tag without merging unrelated events
    const byLocation = new Map<string, string[]>();
    const byTag = new Map<string, string[]>();

    for (const j of journals) {
      if (j.location?.trim()) {
        const key = j.location.trim().toLowerCase();
        const arr = byLocation.get(key) ?? [];
        arr.push(j.id);
        byLocation.set(key, arr);
      }
      const tags = Array.isArray(j.tags) ? (j.tags as string[]) : [];
      for (const t of tags) {
        const key = String(t).trim().toLowerCase();
        if (!key) continue;
        const arr = byTag.get(key) ?? [];
        arr.push(j.id);
        byTag.set(key, arr);
      }
    }

    for (const [loc, ids] of byLocation.entries()) {
      if (ids.length >= 2) {
        connections.push({
          label: `Memories in ${loc.replace(/\b\w/g, c => c.toUpperCase())}`,
          reason: `${ids.length} separate journeys share this location`,
          journalIds: ids,
        });
      }
    }

    for (const [tag, ids] of byTag.entries()) {
      if (ids.length >= 2) {
        connections.push({
          label: `Recurring Theme: ${tag}`,
          reason: `${ids.length} entries share the "${tag}" tag`,
          journalIds: ids,
        });
      }
    }

    return connections.slice(0, 10);
  }

  async generatePeriodSummary(params: {
    userId: string;
    workspaceId?: string;
    period: 'monthly' | 'yearly';
    year?: number;
    month?: number;
    fetchImpl?: typeof fetch;
  }) {
    const journals = await this.models.journal.listUserJournals(
      params.userId,
      params.workspaceId
    );
    const now = new Date();
    const targetYear = params.year ?? now.getUTCFullYear();
    const targetMonth = params.month ?? now.getUTCMonth() + 1;

    const matching = journals.filter(j => {
      const d = j.journalDate ?? j.createdAt;
      if (d.getUTCFullYear() !== targetYear) return false;
      if (params.period === 'monthly') {
        return d.getUTCMonth() + 1 === targetMonth;
      }
      return true;
    });

    if (matching.length === 0) {
      return {
        period: params.period,
        year: targetYear,
        month: params.period === 'monthly' ? targetMonth : null,
        entryCount: 0,
        summary: 'No recorded memories for this period yet.',
        highlights: [],
      };
    }

    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey) {
      return {
        period: params.period,
        year: targetYear,
        month: params.period === 'monthly' ? targetMonth : null,
        entryCount: matching.length,
        summary: `Captured ${matching.length} journal entries across ${matching.map(m => m.title).join(', ')}.`,
        highlights: matching.slice(0, 5).map(m => m.title),
      };
    }

    try {
      const raw = (await callGeminiStructuredJson({
        apiKey,
        systemPrompt:
          'Summarize the user’s recorded memories across this time period faithfully without inventing events. Return JSON {"summary": string, "highlights": string[]}.',
        userPrompt: matching
          .slice(0, 20)
          .map(
            j =>
              `- ${(j.journalDate ?? j.createdAt).toISOString().slice(0, 10)} | ${j.title}${j.location ? ` (${j.location})` : ''}: ${j.description}`
          )
          .join('\n'),
        responseSchema: {
          type: 'OBJECT',
          properties: {
            summary: { type: 'STRING' },
            highlights: { type: 'ARRAY', items: { type: 'STRING' } },
          },
          required: ['summary', 'highlights'],
        },
        temperature: 0.25,
        maxOutputTokens: 1024,
        timeoutMs: 20_000,
        fetchImpl: params.fetchImpl,
        logger: this.logger,
      })) as { summary?: string; highlights?: string[] };

      return {
        period: params.period,
        year: targetYear,
        month: params.period === 'monthly' ? targetMonth : null,
        entryCount: matching.length,
        summary: raw.summary ?? '',
        highlights: Array.isArray(raw.highlights) ? raw.highlights : [],
      };
    } catch {
      return {
        period: params.period,
        year: targetYear,
        month: params.period === 'monthly' ? targetMonth : null,
        entryCount: matching.length,
        summary: `Recorded ${matching.length} memories in this period.`,
        highlights: matching.slice(0, 5).map(m => m.title),
      };
    }
  }
}
