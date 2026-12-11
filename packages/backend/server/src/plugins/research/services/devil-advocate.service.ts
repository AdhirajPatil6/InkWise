import { createHash } from 'node:crypto';

import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';

import { BadRequest, Config } from '../../../base';
import { WritingDnaMiddlewareService } from '../../writing-dna';
import {
  DEVIL_ADVOCATE_MAX_WORDS,
  DevilAdvocateAnalyzeRequestSchema,
  type DevilAdvocateResponse,
  DevilAdvocateResponseSchema,
} from '../schemas/devil-advocate.schema';
import {
  callGeminiStructuredJson,
  resolveGeminiApiKey,
  stripMarkdownCodeFence,
} from './gemini-client';

const REQUEST_TIMEOUT_MS = 25_000;
const MAX_OUTPUT_TOKENS = 1400;
const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX_ENTRIES = 200;

export const DEVIL_ADVOCATE_SYSTEM_PROMPT = `You are AI Devil's Advocate, an intelligent critical-thinking assistant integrated into InkWise.
Your purpose is to critically evaluate user-selected text.
You must not automatically agree with the user's statements.

Analyze the selected text and:
1. Identify the main claims.
2. Identify logical weaknesses and unsupported statements (up to 3).
3. Identify hidden assumptions.
4. Generate meaningful counterarguments (up to 3).
5. Identify missing evidence.
6. Suggest research directions (up to 3).
7. Rewrite the argument in a stronger and more defensible form.

Important rules:
- Challenge the reasoning, not the person.
- Do not disagree merely for the sake of disagreeing.
- Do not invent facts, statistics, studies, or citations.
- Distinguish factual claims from opinions and predictions.
- Explain why an argument is weak.
- Acknowledge strong reasoning where appropriate.
- If the selected text is not an argument, set strength to "Not an Argument", explain that clearly in overall_assessment.summary, and still give constructive analytical suggestions.
- Preserve the original intended meaning when suggesting improved_argument.
- Keep responses concise, specific, and useful.

Respond strictly with valid JSON matching the schema.`;

const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    overall_assessment: {
      type: 'OBJECT',
      properties: {
        strength: {
          type: 'STRING',
          enum: ['Strong', 'Moderate', 'Weak', 'Not an Argument'],
        },
        summary: { type: 'STRING' },
      },
      required: ['strength', 'summary'],
    },
    weaknesses: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          type: { type: 'STRING' },
          severity: { type: 'STRING', enum: ['High', 'Medium', 'Low'] },
          description: { type: 'STRING' },
        },
        required: ['type', 'severity', 'description'],
      },
    },
    hidden_assumptions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          assumption: { type: 'STRING' },
          explanation: { type: 'STRING' },
        },
        required: ['assumption', 'explanation'],
      },
    },
    counterarguments: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          argument: { type: 'STRING' },
          reasoning: { type: 'STRING' },
        },
        required: ['argument', 'reasoning'],
      },
    },
    missing_evidence: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          evidence_needed: { type: 'STRING' },
          reason: { type: 'STRING' },
        },
        required: ['evidence_needed', 'reason'],
      },
    },
    research_directions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          question: { type: 'STRING' },
          keywords: { type: 'ARRAY', items: { type: 'STRING' } },
        },
        required: ['question', 'keywords'],
      },
    },
    improved_argument: { type: 'STRING' },
  },
  required: [
    'overall_assessment',
    'weaknesses',
    'hidden_assumptions',
    'counterarguments',
    'missing_evidence',
    'research_directions',
    'improved_argument',
  ],
};

interface CacheEntry {
  result: DevilAdvocateResponse;
  expiresAt: number;
}

@Injectable()
export class DevilAdvocateService {
  private readonly logger = new Logger(DevilAdvocateService.name);
  private readonly cache = new Map<string, CacheEntry>();

  constructor(
    @Optional() @Inject(Config) private readonly config?: Config,
    @Optional() private readonly writingDna?: WritingDnaMiddlewareService
  ) {}

  private resolveApiKey(): string | null {
    return resolveGeminiApiKey(this.config);
  }

  private hashSelection(normalizedText: string): string {
    return createHash('sha256').update(normalizedText).digest('hex');
  }

  private getCached(hash: string): DevilAdvocateResponse | null {
    const entry = this.cache.get(hash);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(hash);
      return null;
    }
    // Refresh LRU order
    this.cache.delete(hash);
    this.cache.set(hash, entry);
    return entry.result;
  }

  private setCached(hash: string, result: DevilAdvocateResponse): void {
    if (this.cache.size >= CACHE_MAX_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }
    this.cache.set(hash, {
      result,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
  }

  /**
   * Parses Gemini text output into a validated DevilAdvocateResponse,
   * handling markdown code fences and list limits gracefully.
   */
  parseAndValidateModelJson(rawText: string): DevilAdvocateResponse {
    const cleaned = stripMarkdownCodeFence(rawText);

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      throw new HttpException(
        'AI Devil’s Advocate returned malformed JSON. Please retry.',
        HttpStatus.BAD_GATEWAY
      );
    }

    return this.validateParsedModelPayload(parsed);
  }

  private validateParsedModelPayload(parsed: unknown): DevilAdvocateResponse {
    if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      // Cap arrays before strict max(3) schema validation so slightly verbose replies still succeed
      if (Array.isArray(obj.weaknesses))
        obj.weaknesses = obj.weaknesses.slice(0, 3);
      if (Array.isArray(obj.counterarguments)) {
        obj.counterarguments = obj.counterarguments.slice(0, 3);
      }
      if (Array.isArray(obj.research_directions)) {
        obj.research_directions = obj.research_directions.slice(0, 3);
      }
      if (Array.isArray(obj.hidden_assumptions)) {
        obj.hidden_assumptions = obj.hidden_assumptions.slice(0, 5);
      }
      if (Array.isArray(obj.missing_evidence)) {
        obj.missing_evidence = obj.missing_evidence.slice(0, 5);
      }
    }

    const validated = DevilAdvocateResponseSchema.safeParse(parsed);
    if (!validated.success) {
      this.logger.warn(
        `Invalid Devil's Advocate schema from Gemini: ${validated.error.issues[0]?.message ?? 'unknown'}`
      );
      throw new HttpException(
        'AI response did not match the expected analytical structure. Please retry.',
        HttpStatus.BAD_GATEWAY
      );
    }
    return validated.data;
  }

  async analyze(
    rawBody: unknown,
    fetchImpl: typeof fetch = fetch,
    userId?: string
  ): Promise<DevilAdvocateResponse> {
    const parsedReq = DevilAdvocateAnalyzeRequestSchema.safeParse(rawBody);
    if (!parsedReq.success) {
      throw new BadRequest(
        parsedReq.error.issues[0]?.message ||
          `Invalid request. Select 1 to ${DEVIL_ADVOCATE_MAX_WORDS} words.`
      );
    }

    const selectedText = parsedReq.data.selected_text;
    const personalized =
      this.writingDna && userId
        ? await this.writingDna.personalizeSystemPrompt(
            DEVIL_ADVOCATE_SYSTEM_PROMPT,
            {
              userId,
              taskType: 'explain',
              featureKey: 'devilAdvocate',
              contextHint: 'academic_writing',
            }
          )
        : { systemPrompt: DEVIL_ADVOCATE_SYSTEM_PROMPT, directive: null };

    const cacheKey = this.hashSelection(
      `${selectedText}::${personalized.directive?.applied ? userId : 'anon'}`
    );
    const cached = this.getCached(cacheKey);
    if (cached) {
      return cached;
    }

    const apiKey = this.resolveApiKey();
    if (!apiKey) {
      throw new HttpException(
        'Gemini API key is not configured on the server. Set GEMINI_API_KEY.',
        HttpStatus.SERVICE_UNAVAILABLE
      );
    }

    const parsed = await callGeminiStructuredJson({
      apiKey,
      systemPrompt: personalized.systemPrompt,
      userPrompt: `Selected text to critically evaluate:\n"""\n${selectedText}\n"""`,
      responseSchema: GEMINI_RESPONSE_SCHEMA,
      temperature: 0.3,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      timeoutMs: REQUEST_TIMEOUT_MS,
      fetchImpl,
      logger: this.logger,
    });

    const result = this.validateParsedModelPayload(parsed);
    if (userId && result.improved_argument) {
      this.writingDna
        ?.recordGeneratedOutput(
          userId,
          null,
          'devil_advocate',
          result.improved_argument
        )
        .catch(() => undefined);
    }
    this.setCached(cacheKey, result);
    return result;
  }
}
