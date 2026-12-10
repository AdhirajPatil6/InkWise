import { Injectable, Logger, Optional } from '@nestjs/common';

import { Config } from '../../../base';
import {
  callGeminiStructuredJson,
  resolveGeminiApiKey,
} from '../../research/services/gemini-client';

export interface VoiceTranscriptionResult {
  transcript: string;
  provider: 'whisper' | 'gemini_audio' | 'unavailable';
  warning?: string;
}

const TRANSCRIPT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    transcript: { type: 'STRING' },
  },
  required: ['transcript'],
};

@Injectable()
export class VoiceTranscriptionService {
  private readonly logger = new Logger(VoiceTranscriptionService.name);

  constructor(@Optional() private readonly config?: Config) {}

  async transcribeAudio(params: {
    filename: string;
    mimeType: string;
    buffer: Buffer;
    fetchImpl?: typeof fetch;
  }): Promise<VoiceTranscriptionResult> {
    const fetchImpl = params.fetchImpl ?? fetch;

    // 1. Prefer Whisper if OPENAI_API_KEY is configured
    const openAiKey = process.env.OPENAI_API_KEY?.trim();
    if (openAiKey) {
      try {
        const form = new FormData();
        form.append(
          'file',
          new Blob([new Uint8Array(params.buffer)], {
            type: params.mimeType || 'audio/webm',
          }),
          params.filename || 'voice-note.webm'
        );
        form.append('model', 'whisper-1');

        const res = await fetchImpl(
          'https://api.openai.com/v1/audio/transcriptions',
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${openAiKey}` },
            body: form,
            signal: AbortSignal.timeout(30_000),
          }
        );
        if (res.ok) {
          const data = (await res.json()) as { text?: string };
          if (data?.text?.trim()) {
            return { transcript: data.text.trim(), provider: 'whisper' };
          }
        }
      } catch (err) {
        this.logger.warn(
          `Whisper fallback to Gemini audio: ${err instanceof Error ? err.message : 'unknown'}`
        );
      }
    }

    // 2. Native Gemini multimodal audio transcription
    const geminiKey = resolveGeminiApiKey(this.config);
    if (!geminiKey) {
      return {
        transcript: '',
        provider: 'unavailable',
        warning:
          'Audio saved as attachment. Configure GEMINI_API_KEY or OPENAI_API_KEY to transcribe speech.',
      };
    }

    try {
      const normalizedMime =
        params.mimeType.split(';')[0].trim() || 'audio/webm';
      const parsed = (await callGeminiStructuredJson({
        apiKey: geminiKey,
        systemPrompt:
          'Transcribe the spoken voice memo verbatim without adding fictional details or embellishments.',
        userPrompt: `Transcribe this personal voice note (${params.filename}) accurately into plain text JSON {"transcript": "..."}.`,
        parts: [
          {
            inlineData: {
              mimeType: normalizedMime,
              data: params.buffer.toString('base64'),
            },
          },
        ],
        responseSchema: TRANSCRIPT_SCHEMA,
        temperature: 0.1,
        maxOutputTokens: 2048,
        timeoutMs: 30_000,
        fetchImpl,
        logger: this.logger,
      })) as { transcript?: string };

      return {
        transcript: (parsed?.transcript ?? '').trim(),
        provider: 'gemini_audio',
      };
    } catch (err) {
      this.logger.warn(
        `Gemini audio transcription unavailable: ${err instanceof Error ? err.message : 'unknown'}`
      );
      return {
        transcript: '',
        provider: 'unavailable',
        warning: 'Audio attached; speech transcription failed cleanly.',
      };
    }
  }
}
