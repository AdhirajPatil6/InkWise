import { Injectable, Logger, Optional } from '@nestjs/common';

import { Config } from '../../../base';
import {
  callGeminiStructuredJson,
  resolveGeminiApiKey,
} from '../../research/services/gemini-client';
import {
  type ExtractedEventItem,
  ExtractedEventsResponseSchema,
} from '../schemas/lifepages.schema';

const EVENT_EXTRACTION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    events: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' },
          description: { type: 'STRING' },
          time_label: { type: 'STRING', nullable: true },
          event_date_iso: { type: 'STRING', nullable: true },
          location: { type: 'STRING', nullable: true },
          people_mentioned: { type: 'ARRAY', items: { type: 'STRING' } },
          uncertain_timing: { type: 'BOOLEAN' },
          event_order: { type: 'INTEGER' },
          event_type: { type: 'STRING' },
        },
        required: ['title', 'description', 'event_order', 'event_type'],
      },
    },
  },
  required: ['events'],
};

@Injectable()
export class EventExtractionService {
  private readonly logger = new Logger(EventExtractionService.name);

  constructor(@Optional() private readonly config?: Config) {}

  async extractEvents(params: {
    rawNotes: string;
    voiceTranscripts: Array<{ filename: string; transcript: string }>;
    imageSummaries: Array<{
      filename: string;
      description: string;
      visibleText?: string;
      timestampIso?: string | null;
    }>;
    documentSummaries: Array<{
      filename: string;
      extractedText: string;
      detectedDates?: string[];
      detectedLocations?: string[];
    }>;
    userDateHint?: string | null;
    userLocationHint?: string | null;
    fetchImpl?: typeof fetch;
  }): Promise<{ events: ExtractedEventItem[]; fallbackUsed: boolean }> {
    const combinedInput = [
      params.userDateHint ? `User Date Hint: ${params.userDateHint}` : '',
      params.userLocationHint
        ? `User Location Hint: ${params.userLocationHint}`
        : '',
      params.rawNotes.trim()
        ? `User Written Notes:\n${params.rawNotes.trim()}`
        : '',
      params.voiceTranscripts.length
        ? `Voice Transcripts:\n${params.voiceTranscripts
            .map(v => `- (${v.filename}): ${v.transcript}`)
            .join('\n')}`
        : '',
      params.imageSummaries.length
        ? `Uploaded Photos:\n${params.imageSummaries
            .map(
              im =>
                `- (${im.filename}${im.timestampIso ? ` @ ${im.timestampIso}` : ''}): ${im.description}${im.visibleText ? ` | Visible Text: ${im.visibleText}` : ''}`
            )
            .join('\n')}`
        : '',
      params.documentSummaries.length
        ? `Uploaded Documents:\n${params.documentSummaries
            .map(
              d =>
                `- (${d.filename}): ${d.extractedText.slice(0, 1000)}${d.detectedDates?.length ? ` | Dates: ${d.detectedDates.join(', ')}` : ''}${d.detectedLocations?.length ? ` | Places: ${d.detectedLocations.join(', ')}` : ''}`
            )
            .join('\n')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    if (!combinedInput.trim()) {
      return { events: [], fallbackUsed: false };
    }

    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey) {
      return {
        events: this.deterministicFallbackEvents(params.rawNotes),
        fallbackUsed: true,
      };
    }

    try {
      const raw = await callGeminiStructuredJson({
        apiKey,
        systemPrompt: [
          'You extract chronological real-life events from a user’s raw notes, voice transcripts, photos, and documents.',
          'STRICT TRUTHFULNESS RULES:',
          '1. NEVER invent events, conversations, dates, or people names not present in the source inputs.',
          '2. If timing/sequence is ambiguous, set uncertain_timing=true instead of guessing.',
          '3. Group tiny adjacent fragments into 2–6 cohesive, meaningful narrative chapters/moments in chronological order rather than creating a separate stub for every short line.',
        ].join('\n'),
        userPrompt: combinedInput.slice(0, 24_000),
        responseSchema: EVENT_EXTRACTION_SCHEMA,
        temperature: 0.2,
        maxOutputTokens: 4096,
        timeoutMs: 30_000,
        fetchImpl: params.fetchImpl,
        logger: this.logger,
      });

      const parsed = ExtractedEventsResponseSchema.safeParse(raw);
      if (parsed.success && parsed.data.events.length > 0) {
        return { events: parsed.data.events, fallbackUsed: false };
      }
    } catch (err) {
      this.logger.warn(
        `Event extraction fell back cleanly: ${err instanceof Error ? err.message : 'unknown'}`
      );
    }

    return {
      events: this.deterministicFallbackEvents(params.rawNotes),
      fallbackUsed: true,
    };
  }

  private deterministicFallbackEvents(rawNotes: string): ExtractedEventItem[] {
    const lines = rawNotes
      .split(/\n+/)
      .map(l => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      return [
        {
          title: 'Recorded Memory',
          description: 'Uploaded memory items.',
          people_mentioned: [],
          uncertain_timing: true,
          event_order: 0,
          event_type: 'moment',
        },
      ];
    }
    return lines.slice(0, 8).map((line, idx) => ({
      title: line.slice(0, 72) + (line.length > 72 ? '...' : ''),
      description: line,
      people_mentioned: [],
      uncertain_timing: true,
      event_order: idx,
      event_type: 'moment',
    }));
  }
}
