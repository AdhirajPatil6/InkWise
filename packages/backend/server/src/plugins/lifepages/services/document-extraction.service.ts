import { Injectable, Logger, Optional } from '@nestjs/common';

import { Config } from '../../../base';
import { parseDoc } from '../../../native';
import {
  callGeminiStructuredJson,
  resolveGeminiApiKey,
} from '../../research/services/gemini-client';

export interface DocumentExtractionResult {
  extractedText: string;
  detectedDates: string[];
  detectedLocations: string[];
  summary: string;
  ocrUsed: boolean;
}

const DOC_OCR_SCHEMA = {
  type: 'OBJECT',
  properties: {
    extracted_text: { type: 'STRING' },
    detected_dates: { type: 'ARRAY', items: { type: 'STRING' } },
    detected_locations: { type: 'ARRAY', items: { type: 'STRING' } },
    summary: { type: 'STRING' },
  },
  required: ['extracted_text', 'summary'],
};

@Injectable()
export class DocumentExtractionService {
  private readonly logger = new Logger(DocumentExtractionService.name);

  constructor(@Optional() private readonly config?: Config) {}

  async extractFromDocument(params: {
    filename: string;
    mimeType: string;
    buffer: Buffer;
    fetchImpl?: typeof fetch;
  }): Promise<DocumentExtractionResult> {
    let rawText = '';
    const lowerMime = params.mimeType.toLowerCase();
    const isPlainText =
      lowerMime.startsWith('text/') || /\.(txt|md|csv)$/i.test(params.filename);

    if (isPlainText) {
      rawText = params.buffer.toString('utf8').trim();
    } else {
      try {
        const parsed = await parseDoc(
          params.filename || 'document.pdf',
          params.buffer
        );
        rawText = parsed.chunks
          .map(c => c.content)
          .filter(Boolean)
          .join('\n\n')
          .trim();
      } catch (err) {
        this.logger.debug(
          `Native parseDoc fell back for ${params.filename}: ${err instanceof Error ? err.message : 'unknown'}`
        );
      }
    }

    const detectedDates = this.extractDateHints(rawText);
    const detectedLocations = this.extractLocationHints(rawText);

    // If native PDF/doc text succeeded meaningfully, return cleanly without redundant OCR
    if (rawText.length >= 40) {
      return {
        extractedText: rawText.slice(0, 20_000),
        detectedDates,
        detectedLocations,
        summary: rawText.slice(0, 280),
        ocrUsed: false,
      };
    }

    // Scanned PDF or receipt/ticket with no embedded text -> Gemini multimodal OCR fallback
    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey || params.buffer.length > 10 * 1024 * 1024) {
      return {
        extractedText: rawText,
        detectedDates,
        detectedLocations,
        summary: rawText
          ? rawText.slice(0, 240)
          : `Uploaded file: ${params.filename}`,
        ocrUsed: false,
      };
    }

    try {
      const ocrRaw = (await callGeminiStructuredJson({
        apiKey,
        systemPrompt:
          'Perform accurate OCR on this uploaded ticket, receipt, PDF, or document. Extract visible text, dates, and locations strictly without inventing missing values.',
        userPrompt: `Extract visible text, dates, locations, and a 1-sentence factual summary from "${params.filename}".`,
        parts: [
          {
            inlineData: {
              mimeType: lowerMime || 'application/pdf',
              data: params.buffer.toString('base64'),
            },
          },
        ],
        responseSchema: DOC_OCR_SCHEMA,
        temperature: 0.1,
        maxOutputTokens: 2048,
        timeoutMs: 25_000,
        fetchImpl: params.fetchImpl,
        logger: this.logger,
      })) as {
        extracted_text?: string;
        detected_dates?: string[];
        detected_locations?: string[];
        summary?: string;
      };

      const ocrText = (ocrRaw.extracted_text ?? '').trim();
      return {
        extractedText: ocrText || rawText,
        detectedDates: ocrRaw.detected_dates?.length
          ? ocrRaw.detected_dates
          : this.extractDateHints(ocrText),
        detectedLocations: ocrRaw.detected_locations?.length
          ? ocrRaw.detected_locations
          : this.extractLocationHints(ocrText),
        summary: (ocrRaw.summary ?? ocrText.slice(0, 240)).trim(),
        ocrUsed: Boolean(ocrText),
      };
    } catch (err) {
      this.logger.warn(
        `Document OCR failed cleanly for ${params.filename}: ${err instanceof Error ? err.message : 'unknown'}`
      );
      return {
        extractedText: rawText,
        detectedDates,
        detectedLocations,
        summary: `Uploaded file: ${params.filename}`,
        ocrUsed: false,
      };
    }
  }

  private extractDateHints(text: string): string[] {
    if (!text) return [];
    const matches =
      text.match(
        /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}(?:,?\s+\d{4})?)\b/gi
      ) ?? [];
    return Array.from(new Set(matches)).slice(0, 6);
  }

  private extractLocationHints(text: string): string[] {
    if (!text) return [];
    const matches =
      text.match(
        /\b(?:Station|Airport|Hotel|Cafe|Restaurant|Terminal|Platform|Campus|Mumbai|Delhi|Bangalore|Pune|Chennai|Hyderabad|London|New York|Tokyo|Paris)\b[^,\n]{0,30}/gi
      ) ?? [];
    return Array.from(new Set(matches.map(m => m.trim()))).slice(0, 6);
  }
}
