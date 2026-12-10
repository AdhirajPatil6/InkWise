import { Injectable, Logger, Optional } from '@nestjs/common';

import { Config } from '../../../base';
import {
  callGeminiStructuredJson,
  resolveGeminiApiKey,
} from '../../research/services/gemini-client';

const COMPANION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    questions: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['questions'],
};

@Injectable()
export class JournalCompanionService {
  private readonly logger = new Logger(JournalCompanionService.name);

  constructor(@Optional() private readonly config?: Config) {}

  async suggestOptionalPrompts(params: {
    notes: string;
    location?: string;
    date?: string;
    fetchImpl?: typeof fetch;
  }): Promise<{ questions: string[]; optional: true }> {
    const fallbackQuestions = [
      'What moment stood out most to you?',
      'Was anyone with you or did something unexpected happen?',
      'How did you feel looking back on how it went?',
    ];

    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey || params.notes.trim().length < 6) {
      return { questions: fallbackQuestions, optional: true };
    }

    try {
      const raw = (await callGeminiStructuredJson({
        apiKey,
        systemPrompt:
          'You are a gentle, optional Journal Companion. Based on brief rough notes, ask 2 to 3 concise, thoughtful reflection questions to help the user remember details if they want. Never pressure or interrupt.',
        userPrompt: `Notes: ${params.notes.slice(0, 2500)}${params.location ? `\nLocation: ${params.location}` : ''}${params.date ? `\nDate: ${params.date}` : ''}`,
        responseSchema: COMPANION_SCHEMA,
        temperature: 0.4,
        maxOutputTokens: 512,
        timeoutMs: 12_000,
        fetchImpl: params.fetchImpl,
        logger: this.logger,
      })) as { questions?: string[] };

      const questions = (raw?.questions ?? [])
        .map(q => q.trim())
        .filter(Boolean)
        .slice(0, 3);
      return {
        questions: questions.length ? questions : fallbackQuestions,
        optional: true,
      };
    } catch {
      return { questions: fallbackQuestions, optional: true };
    }
  }
}
