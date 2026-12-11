import { Injectable, Logger, Optional } from '@nestjs/common';

import { Config } from '../../../base';
import {
  callGeminiStructuredJson,
  resolveGeminiApiKey,
} from '../../research/services/gemini-client';
import type { ExtractedEventItem } from '../schemas/lifepages.schema';

export interface MediaCandidateInput {
  id: string;
  fileType: string;
  originalFilename: string;
  extractedText?: string | null;
  imageDescription?: string | null;
  transcript?: string | null;
  timestamp?: Date | null;
  caption?: string | null;
  isDuplicateOf?: string | null;
}

export interface MatchedMediaDecision {
  mediaId: string;
  sectionIndex: number | null;
  confidence: number;
  placementStatus: 'auto_placed' | 'suggested' | 'unassigned';
  placementMode: 'inline' | 'gallery' | 'document_card' | 'audio';
  caption: string;
}

const MATCH_SCHEMA = {
  type: 'OBJECT',
  properties: {
    placements: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          media_id: { type: 'STRING' },
          event_order: { type: 'INTEGER', nullable: true },
          confidence: { type: 'NUMBER' },
          smart_caption: { type: 'STRING' },
        },
        required: ['media_id', 'confidence'],
      },
    },
  },
  required: ['placements'],
};

@Injectable()
export class MediaMatchingService {
  private readonly logger = new Logger(MediaMatchingService.name);

  constructor(@Optional() private readonly config?: Config) {}

  classifyConfidenceStatus(
    confidence: number
  ): 'auto_placed' | 'suggested' | 'unassigned' {
    if (confidence >= 0.78) return 'auto_placed';
    if (confidence >= 0.5) return 'suggested';
    return 'unassigned';
  }

  async matchMediaToEvents(params: {
    events: ExtractedEventItem[];
    media: MediaCandidateInput[];
    fetchImpl?: typeof fetch;
  }): Promise<MatchedMediaDecision[]> {
    if (params.media.length === 0) return [];
    if (params.events.length === 0) {
      return params.media.map(m => ({
        mediaId: m.id,
        sectionIndex: null,
        confidence: 0,
        placementStatus: 'unassigned',
        placementMode: this.defaultPlacementMode(m.fileType),
        caption: m.caption || m.originalFilename,
      }));
    }

    const validIds = new Set(params.media.map(m => m.id));
    const mediaById = new Map(params.media.map(m => [m.id, m]));
    const apiKey = resolveGeminiApiKey(this.config);

    if (apiKey) {
      try {
        const eventsText = params.events
          .map(
            (e, idx) =>
              `[Event ${idx}] ${e.title} (${e.time_label ?? e.event_date_iso ?? 'time unspecified'}${e.location ? `, ${e.location}` : ''}): ${e.description}`
          )
          .join('\n');

        const mediaText = params.media
          .map(
            m =>
              `- media_id="${m.id}" | type=${m.fileType} | file="${m.originalFilename}"${m.timestamp ? ` | timestamp=${m.timestamp.toISOString()}` : ''}${m.imageDescription ? ` | visual="${m.imageDescription}"` : ''}${m.extractedText ? ` | text="${m.extractedText.slice(0, 500)}"` : ''}${m.transcript ? ` | speech="${m.transcript.slice(0, 400)}"` : ''}`
          )
          .join('\n');

        const raw = (await callGeminiStructuredJson({
          apiKey,
          systemPrompt: [
            'Match uploaded photos, documents, tickets, bills, and audio notes to chronological journal events.',
            'STRICT RULES:',
            '1. Only reference EXACT media_id values from the provided list. Never invent IDs.',
            '2. Score confidence conservatively in [0, 1]: >=0.78 clear match, 0.50-0.77 plausible match, <0.50 ambiguous/unassigned.',
            '3. Write short smart_caption grounded strictly in observed descriptions or document text.',
          ].join('\n'),
          userPrompt: `EVENTS:\n${eventsText}\n\nMEDIA ITEMS:\n${mediaText}`,
          responseSchema: MATCH_SCHEMA,
          temperature: 0.15,
          maxOutputTokens: 2048,
          timeoutMs: 25_000,
          fetchImpl: params.fetchImpl,
          logger: this.logger,
        })) as {
          placements?: Array<{
            media_id?: string;
            event_order?: number | null;
            confidence?: number;
            smart_caption?: string;
          }>;
        };

        const seen = new Set<string>();
        const decisions: MatchedMediaDecision[] = [];
        for (const p of raw?.placements ?? []) {
          if (
            !p.media_id ||
            !validIds.has(p.media_id) ||
            seen.has(p.media_id)
          ) {
            continue;
          }
          const item = mediaById.get(p.media_id);
          if (!item) continue;
          seen.add(p.media_id);
          const conf = Math.max(0, Math.min(1, Number(p.confidence ?? 0)));
          const status = this.classifyConfidenceStatus(conf);
          const validEventIdx =
            typeof p.event_order === 'number' &&
            p.event_order >= 0 &&
            p.event_order < params.events.length &&
            status !== 'unassigned'
              ? p.event_order
              : null;

          decisions.push({
            mediaId: item.id,
            sectionIndex: validEventIdx,
            confidence: conf,
            placementStatus: validEventIdx === null ? 'unassigned' : status,
            placementMode: this.defaultPlacementMode(item.fileType),
            caption: (p.smart_caption || item.caption || item.originalFilename)
              .trim()
              .slice(0, 260),
          });
        }

        // Fill any omitted media deterministically so nothing gets lost
        for (const item of params.media) {
          if (!seen.has(item.id)) {
            decisions.push(this.scoreDeterministically(item, params.events));
          }
        }
        return this.promoteGalleryMode(decisions);
      } catch (err) {
        this.logger.warn(
          `Media matching fell back deterministically: ${err instanceof Error ? err.message : 'unknown'}`
        );
      }
    }

    return this.promoteGalleryMode(
      params.media.map(m => this.scoreDeterministically(m, params.events))
    );
  }

  private scoreDeterministically(
    media: MediaCandidateInput,
    events: ExtractedEventItem[]
  ): MatchedMediaDecision {
    const mediaTokens = new Set(
      `${media.originalFilename} ${media.imageDescription ?? ''} ${media.extractedText ?? ''} ${media.transcript ?? ''}`
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length >= 3)
    );

    let bestIdx = 0;
    let bestScore = 0;
    events.forEach((ev, idx) => {
      const evWords = `${ev.title} ${ev.description} ${ev.location ?? ''}`
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length >= 3);
      const overlap = evWords.filter(w => mediaTokens.has(w)).length;
      const ratio = overlap / Math.max(1, Math.min(6, evWords.length));
      if (ratio > bestScore) {
        bestScore = ratio;
        bestIdx = idx;
      }
    });

    const conf = Number(Math.min(0.95, bestScore).toFixed(2));
    const status = this.classifyConfidenceStatus(conf);
    return {
      mediaId: media.id,
      sectionIndex: status === 'unassigned' ? null : bestIdx,
      confidence: conf,
      placementStatus: status,
      placementMode: this.defaultPlacementMode(media.fileType),
      caption: media.caption || media.originalFilename,
    };
  }

  private promoteGalleryMode(
    decisions: MatchedMediaDecision[]
  ): MatchedMediaDecision[] {
    const imageCountBySection = new Map<number, number>();
    for (const d of decisions) {
      if (d.sectionIndex !== null && d.placementMode === 'inline') {
        imageCountBySection.set(
          d.sectionIndex,
          (imageCountBySection.get(d.sectionIndex) ?? 0) + 1
        );
      }
    }
    return decisions.map(d =>
      d.sectionIndex !== null &&
      d.placementMode === 'inline' &&
      (imageCountBySection.get(d.sectionIndex) ?? 0) >= 2
        ? { ...d, placementMode: 'gallery' }
        : d
    );
  }

  private defaultPlacementMode(
    fileType: string
  ): 'inline' | 'gallery' | 'document_card' | 'audio' {
    if (fileType === 'document') return 'document_card';
    if (fileType === 'audio') return 'audio';
    return 'inline';
  }
}
