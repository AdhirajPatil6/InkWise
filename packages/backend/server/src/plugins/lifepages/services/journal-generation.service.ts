import { Injectable, Logger, Optional } from '@nestjs/common';

import { Config } from '../../../base';
import {
  callGeminiStructuredJson,
  resolveGeminiApiKey,
} from '../../research/services/gemini-client';
import { WritingDnaMiddlewareService } from '../../writing-dna';
import {
  type ExtractedEventItem,
  type GeneratedJournalPayload,
  GeneratedJournalPayloadSchema,
  type JournalWritingStyle,
} from '../schemas/lifepages.schema';
import type {
  MatchedMediaDecision,
  MediaCandidateInput,
} from './media-matching.service';

const STYLE_INSTRUCTIONS: Record<JournalWritingStyle, string> = {
  personal_diary:
    'Intimate, heartfelt, and expressive literary diary writing: transform bullet fragments into warm, reflective first-person memoir prose with emotional resonance, natural cadence, and vivid grounding in observed details.',
  travel_journal:
    'Evocative travelogue storytelling: capture atmosphere, movement, sensory textures, changing light, places, meals, and unexpected encounters with lively narrative rhythm.',
  minimalist:
    'Poetic yet crystal-clear modern prose: deliberate imagery, evocative headings, tight rhythmic sentences, zero filler.',
  storytelling:
    'Rich, immersive, creative personal storytelling: weave raw notes, transcripts, and photo scenes into an expressive chronological narrative with evocative chapter titles, smooth dramatic transitions, vivid scene-setting grounded in the real moments, and resonant reflections.',
  professional_logbook:
    'Articulate, clear, engaging chronicle of milestones, insights, and outcomes that reads smoothly rather than reading like a dry checklist.',
  scrapbook:
    'Warm keepsake storytelling weaving memories directly around visual details in photographs, tickets, receipts, and spoken recordings.',
};

const JOURNAL_OUTPUT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    description: { type: 'STRING' },
    date: { type: 'STRING', nullable: true },
    location: { type: 'STRING', nullable: true },
    introduction: { type: 'STRING' },
    sections: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          id: { type: 'STRING' },
          heading: { type: 'STRING' },
          content: { type: 'STRING' },
          event_type: { type: 'STRING' },
          time_label: { type: 'STRING', nullable: true },
          location: { type: 'STRING', nullable: true },
          uncertain_timing: { type: 'BOOLEAN' },
        },
        required: ['id', 'heading', 'content', 'event_type'],
      },
    },
    reflections: { type: 'STRING' },
    closing_summary: { type: 'STRING' },
    tags: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['title', 'description', 'sections'],
};

@Injectable()
export class JournalGenerationService {
  private readonly logger = new Logger(JournalGenerationService.name);

  constructor(
    @Optional() private readonly config?: Config,
    @Optional() private readonly writingDna?: WritingDnaMiddlewareService
  ) {}

  async generateStructuredJournal(params: {
    userId: string;
    workspaceId: string;
    writingStyle: JournalWritingStyle;
    rawNotes: string;
    events: ExtractedEventItem[];
    media: MediaCandidateInput[];
    placements: MatchedMediaDecision[];
    dateHint?: string | null;
    locationHint?: string | null;
    companionNotes?: Array<{ question: string; answer: string }>;
    fetchImpl?: typeof fetch;
  }): Promise<GeneratedJournalPayload> {
    const apiKey = resolveGeminiApiKey(this.config);
    const placementBySection = new Map<number, MatchedMediaDecision[]>();
    const unassignedIds: string[] = [];

    for (const p of params.placements) {
      if (p.sectionIndex === null || p.placementStatus === 'unassigned') {
        unassignedIds.push(p.mediaId);
      } else {
        const list = placementBySection.get(p.sectionIndex) ?? [];
        list.push(p);
        placementBySection.set(p.sectionIndex, list);
      }
    }

    if (!apiKey) {
      return this.buildFallbackPayload({
        ...params,
        placementBySection,
        unassignedIds,
        reason:
          'AI generation key (GEMINI_API_KEY) is unavailable; saved chronological notes and matched attachments faithfully.',
      });
    }

    const basePrompt = [
      'You are LifePages AI Journey Journal Author inside InkWise — a gifted personal memoirist and creative non-fiction writer.',
      `STYLE: ${STYLE_INSTRUCTIONS[params.writingStyle]}`,
      'CREATIVE & EXPRESSIVE WRITING PRINCIPLES:',
      '1. DO NOT merely copyedit or shuffle the user’s rough bullets into stiff sentences. Transform scattered notes, voice transcripts, documents, and image scenes into expressive, cohesive, literary prose that flows like a published personal essay or memoir chapter.',
      '2. Craft evocative, atmospheric titles and chapter headings (e.g., "Morning Light Along the Tracks" rather than "Train Ride") that still clearly anchor the chronological moment.',
      '3. Set scenes with grounded sensory atmosphere (pace, anticipation, stillness, motion, warmth, visual composition described in attached photos/documents) and build graceful transitions between sections so each chapter flows naturally into the next.',
      '4. Write multi-sentence, emotionally resonant paragraphs for major moments, and use "introduction", "reflections", and "closing_summary" to draw out meaning, mood shifts, contrasts, and memorable takeaways.',
      'FACTUAL INTEGRITY (NON-NEGOTIABLE):',
      '5. Preserve every real fact, date, location, and named person accurately. Expand *expression, imagery, atmosphere, and narrative craft*, NEVER invent fictional events, fabricated dialogue, unmentioned companions, or false dates.',
      '6. If dates or sequence are uncertain, weave that uncertainty gracefully without guessing facts.',
      '7. Produce 1 JSON section per provided chronological event, keeping exact section ids section_1..section_N.',
    ].join('\n');

    const personalized = this.writingDna
      ? await this.writingDna.personalizeSystemPrompt(basePrompt, {
          userId: params.userId,
          workspaceId: params.workspaceId,
          taskType: 'writing_generation',
          featureKey: 'writingAssistant',
          contextHint:
            params.writingStyle === 'professional_logbook'
              ? 'professional_communication'
              : 'creative_writing',
        })
      : { systemPrompt: basePrompt };

    const mediaById = new Map(params.media.map(m => [m.id, m]));
    const eventsSummary = params.events
      .map((ev, idx) => {
        const attached = (placementBySection.get(idx) ?? [])
          .map(p => {
            const m = mediaById.get(p.mediaId);
            if (!m) return null;
            const visualDetail = m.imageDescription
              ? ` | visual scene: ${m.imageDescription.slice(0, 220)}`
              : '';
            const docDetail = m.extractedText
              ? ` | doc text: ${m.extractedText.slice(0, 220)}`
              : '';
            const voiceDetail = m.transcript
              ? ` | spoken words: ${m.transcript.slice(0, 220)}`
              : '';
            return `${m.fileType} "${m.originalFilename}" (caption: ${p.caption}${visualDetail}${docDetail}${voiceDetail})`;
          })
          .filter(Boolean)
          .join('; ');
        return `[section_${idx + 1}] ${ev.title} | time=${ev.time_label ?? ev.event_date_iso ?? 'unspecified'} | loc=${ev.location ?? 'unspecified'} | uncertain=${ev.uncertain_timing}: ${ev.description}${attached ? ` | Attached Media Context: ${attached}` : ''}`;
      })
      .join('\n');

    const userPrompt = [
      params.dateHint ? `Date: ${params.dateHint}` : '',
      params.locationHint ? `Location: ${params.locationHint}` : '',
      `Original Rough Notes:\n${params.rawNotes.slice(0, 12_000)}`,
      params.companionNotes?.length
        ? `User Companion Answers:\n${params.companionNotes.map(c => `Q: ${c.question}\nA: ${c.answer}`).join('\n')}`
        : '',
      `Chronological Events & Media Context:\n${eventsSummary}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const raw = (await callGeminiStructuredJson({
        apiKey,
        systemPrompt: personalized.systemPrompt,
        userPrompt,
        responseSchema: JOURNAL_OUTPUT_SCHEMA,
        temperature: 0.72,
        maxOutputTokens: 6144,
        timeoutMs: 35_000,
        fetchImpl: params.fetchImpl,
        logger: this.logger,
      })) as Record<string, unknown>;

      const validMediaIds = new Set(params.media.map(m => m.id));
      const rawSections = Array.isArray(raw.sections) ? raw.sections : [];
      const builtSections = rawSections.map((sec: any, idx: number) => {
        const matched = (placementBySection.get(idx) ?? []).filter(p =>
          validMediaIds.has(p.mediaId)
        );
        return {
          id:
            typeof sec.id === 'string' && sec.id
              ? sec.id
              : `section_${idx + 1}`,
          heading: String(
            sec.heading || params.events[idx]?.title || `Moment ${idx + 1}`
          ),
          content: String(sec.content || params.events[idx]?.description || ''),
          event_type: String(
            sec.event_type || params.events[idx]?.event_type || 'moment'
          ),
          time_label: sec.time_label ?? params.events[idx]?.time_label ?? null,
          location: sec.location ?? params.events[idx]?.location ?? null,
          uncertain_timing: Boolean(
            sec.uncertain_timing ??
            params.events[idx]?.uncertain_timing ??
            false
          ),
          media: matched.map((m, pos) => ({
            media_id: m.mediaId,
            placement: m.placementMode,
            position: pos + 1,
            confidence: m.confidence,
            caption: m.caption,
            status: m.placementStatus,
          })),
        };
      });

      const payload = GeneratedJournalPayloadSchema.parse({
        title: String(raw.title || 'Untitled Journey Journal'),
        description: String(raw.description || ''),
        date:
          (typeof raw.date === 'string' ? raw.date : params.dateHint) ?? null,
        location:
          (typeof raw.location === 'string'
            ? raw.location
            : params.locationHint) ?? null,
        introduction: String(raw.introduction || ''),
        sections: builtSections,
        reflections: String(raw.reflections || ''),
        closing_summary: String(raw.closing_summary || ''),
        unassigned_media: unassignedIds.filter(id => validMediaIds.has(id)),
        tags: Array.isArray(raw.tags) ? raw.tags.map(String).slice(0, 12) : [],
        ai_generated: true,
        fallback_used: false,
      });

      return payload;
    } catch (err) {
      this.logger.warn(
        `Journal generation fallback used: ${err instanceof Error ? err.message : 'unknown'}`
      );
      return this.buildFallbackPayload({
        ...params,
        placementBySection,
        unassignedIds,
        reason:
          err instanceof Error
            ? `AI synthesis unavailable (${err.message}); preserved chronological structure.`
            : 'AI synthesis unavailable; preserved chronological structure.',
      });
    }
  }

  async regenerateSingleSection(params: {
    userId: string;
    workspaceId: string;
    writingStyle: JournalWritingStyle;
    currentSection: GeneratedJournalPayload['sections'][number];
    instruction?: string;
    rawNotes: string;
    fetchImpl?: typeof fetch;
  }): Promise<{ heading: string; content: string }> {
    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey) {
      return {
        heading: params.currentSection.heading,
        content: params.currentSection.content,
      };
    }

    const basePrompt = `Rewrite ONLY this single journal section creatively and expressively in "${params.writingStyle}" style with vivid grounded phrasing and smooth narrative cadence, without inventing unmentioned events or names. Return JSON {"heading": string, "content": string}.`;
    const personalized = this.writingDna
      ? await this.writingDna.personalizeSystemPrompt(basePrompt, {
          userId: params.userId,
          workspaceId: params.workspaceId,
          taskType: 'rewrite',
          featureKey: 'rewriting',
          contextHint: 'creative_writing',
        })
      : { systemPrompt: basePrompt };

    const raw = (await callGeminiStructuredJson({
      apiKey,
      systemPrompt: personalized.systemPrompt,
      userPrompt: [
        params.instruction ? `User Instruction: ${params.instruction}` : '',
        `Current Heading: ${params.currentSection.heading}`,
        `Current Content:\n${params.currentSection.content}`,
        `Source Notes Context:\n${params.rawNotes.slice(0, 3000)}`,
      ]
        .filter(Boolean)
        .join('\n\n'),
      responseSchema: {
        type: 'OBJECT',
        properties: {
          heading: { type: 'STRING' },
          content: { type: 'STRING' },
        },
        required: ['heading', 'content'],
      },
      temperature: 0.7,
      maxOutputTokens: 2048,
      timeoutMs: 25_000,
      fetchImpl: params.fetchImpl,
      logger: this.logger,
    })) as { heading?: string; content?: string };

    return {
      heading: (raw?.heading ?? params.currentSection.heading).trim(),
      content: (raw?.content ?? params.currentSection.content).trim(),
    };
  }

  private buildFallbackPayload(params: {
    rawNotes: string;
    events: ExtractedEventItem[];
    dateHint?: string | null;
    locationHint?: string | null;
    placementBySection: Map<number, MatchedMediaDecision[]>;
    unassignedIds: string[];
    reason: string;
  }): GeneratedJournalPayload {
    const sections = params.events.map((ev, idx) => ({
      id: `section_${idx + 1}`,
      heading: ev.title,
      content: ev.description,
      event_type: ev.event_type,
      time_label: ev.time_label ?? null,
      location: ev.location ?? null,
      uncertain_timing: ev.uncertain_timing,
      media: (params.placementBySection.get(idx) ?? []).map((m, pos) => ({
        media_id: m.mediaId,
        placement: m.placementMode,
        position: pos + 1,
        confidence: m.confidence,
        caption: m.caption,
        status: m.placementStatus,
      })),
    }));

    return {
      title: params.locationHint
        ? `Journey Notes — ${params.locationHint}`
        : 'Saved Memory Notes',
      description:
        params.rawNotes.slice(0, 180) || 'Captured journal notes and media.',
      date: params.dateHint ?? null,
      location: params.locationHint ?? null,
      introduction: '',
      sections,
      reflections: '',
      closing_summary: '',
      unassigned_media: params.unassignedIds,
      tags: params.locationHint ? [params.locationHint] : [],
      ai_generated: false,
      fallback_used: true,
      fallback_reason: params.reason,
    };
  }
}
