import { HttpException, HttpStatus, Logger } from '@nestjs/common';

import type { Config } from '../../../base';

export const INKWISE_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
] as const;

export function resolveGeminiApiKey(config?: Config): string | null {
  const envKey = process.env.GEMINI_API_KEY?.trim();
  if (envKey) return envKey;
  const cfgKey = (
    config as
      | { copilot?: { providers?: { gemini?: { apiKey?: string } } } }
      | undefined
  )?.copilot?.providers?.gemini?.apiKey?.trim();
  return cfgKey || null;
}

export function buildGeminiGenerateEndpoint(model: string): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
}

export function stripMarkdownCodeFence(rawText: string): string {
  let cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  if (!cleaned.startsWith('{')) {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      cleaned = cleaned.slice(firstBrace, lastBrace + 1);
    }
  }
  return cleaned;
}

export type GeminiContentPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

export interface GeminiJsonRequestOptions {
  apiKey: string;
  systemPrompt: string;
  userPrompt: string;
  parts?: GeminiContentPart[];
  responseSchema?: Record<string, unknown>;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  logger?: Logger;
}

export function parseStructuredJsonText(rawText: string): unknown {
  const cleaned = stripMarkdownCodeFence(rawText);
  try {
    return JSON.parse(cleaned);
  } catch {
    const withoutTrailingCommas = cleaned.replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(withoutTrailingCommas);
  }
}

async function fetchGeminiJsonPayload(
  opts: GeminiJsonRequestOptions,
  maxOutputTokens: number,
  temperature: number
): Promise<{ modelText: string; finishReason?: string }> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 30_000;
  const requestBody = JSON.stringify({
    systemInstruction: {
      parts: [{ text: opts.systemPrompt }],
    },
    contents: [
      {
        role: 'user',
        parts: opts.parts?.length
          ? [
              ...opts.parts,
              ...(opts.userPrompt ? [{ text: opts.userPrompt }] : []),
            ]
          : [{ text: opts.userPrompt }],
      },
    ],
    generationConfig: {
      temperature,
      maxOutputTokens,
      responseMimeType: 'application/json',
      ...(opts.responseSchema ? { responseSchema: opts.responseSchema } : {}),
    },
  });

  let response!: Response;
  for (let i = 0; i < INKWISE_GEMINI_MODELS.length; i++) {
    const endpoint = buildGeminiGenerateEndpoint(INKWISE_GEMINI_MODELS[i]);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        response = await fetchImpl(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': opts.apiKey,
          },
          body: requestBody,
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        if (err instanceof Error && err.name === 'TimeoutError') {
          throw new HttpException(
            'Gemini analysis timed out. Please retry with a shorter selection or smaller chunk.',
            HttpStatus.GATEWAY_TIMEOUT
          );
        }
        throw new HttpException(
          'Unable to reach Gemini API. Please check server connectivity and retry.',
          HttpStatus.SERVICE_UNAVAILABLE
        );
      }
      if (response.status === 503 && attempt === 0) {
        await new Promise(resolve => setTimeout(resolve, 700));
        continue;
      }
      break;
    }
    if (response.status !== 404) {
      break;
    }
  }

  if (response.status === 429) {
    throw new HttpException(
      'Gemini API rate limit reached (HTTP 429). Please wait a moment and retry.',
      HttpStatus.TOO_MANY_REQUESTS
    );
  }

  if (response.status === 503) {
    throw new HttpException(
      'Gemini service is temporarily unavailable (HTTP 503). Please retry shortly.',
      HttpStatus.SERVICE_UNAVAILABLE
    );
  }

  if (!response.ok) {
    opts.logger?.warn(`Gemini API error status=${response.status}`);
    throw new HttpException(
      `Gemini API request failed (HTTP ${response.status}). Please retry.`,
      HttpStatus.BAD_GATEWAY
    );
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      finishReason?: string;
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const candidate = payload?.candidates?.[0];
  const modelText =
    candidate?.content?.parts?.map(p => p.text ?? '').join('') ?? '';

  if (!modelText.trim()) {
    throw new HttpException(
      'Gemini returned an empty response. Please retry.',
      HttpStatus.BAD_GATEWAY
    );
  }

  return { modelText, finishReason: candidate?.finishReason };
}

/**
 * Shared Gemini structured JSON client for InkWise plugins.
 * Keeps credentials strictly server-side, falls back on 404 model availability,
 * retries transient 503 / malformed or truncated JSON once with boosted token limits,
 * and maps timeout / 429 / 503 responses consistently.
 */
export async function callGeminiStructuredJson(
  opts: GeminiJsonRequestOptions
): Promise<unknown> {
  const initialTokens = opts.maxOutputTokens ?? 4096;
  const initialTemp = opts.temperature ?? 0.25;

  for (let jsonAttempt = 0; jsonAttempt < 2; jsonAttempt++) {
    const maxOutputTokens =
      jsonAttempt === 0 ? initialTokens : Math.max(initialTokens, 8192);
    const temperature =
      jsonAttempt === 0 ? initialTemp : Math.min(initialTemp, 0.15);

    const { modelText, finishReason } = await fetchGeminiJsonPayload(
      opts,
      maxOutputTokens,
      temperature
    );

    try {
      return parseStructuredJsonText(modelText);
    } catch {
      opts.logger?.warn(
        `Gemini returned malformed JSON (attempt=${jsonAttempt + 1}, finishReason=${finishReason ?? 'unknown'}, chars=${modelText.length}): ${modelText.slice(0, 180)}`
      );
      if (jsonAttempt === 0) {
        continue;
      }
      throw new HttpException(
        'AI returned malformed JSON output. Please retry.',
        HttpStatus.BAD_GATEWAY
      );
    }
  }

  throw new HttpException(
    'AI returned malformed JSON output. Please retry.',
    HttpStatus.BAD_GATEWAY
  );
}

export const INKWISE_GEMINI_EMBEDDING_MODEL = 'gemini-embedding-001';

export interface GeminiEmbeddingOptions {
  apiKey: string;
  text: string;
  dimensions?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  logger?: Logger;
}

/**
 * Generates a normalized semantic embedding vector via Gemini `gemini-embedding-001`
 * (defaults to 1024 dimensions matching PostgreSQL pgvector schema).
 */
export async function callGeminiEmbedding(
  opts: GeminiEmbeddingOptions
): Promise<number[]> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${INKWISE_GEMINI_EMBEDDING_MODEL}:embedContent`;
  const dims = opts.dimensions ?? 1024;

  let response: Response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': opts.apiKey,
      },
      body: JSON.stringify({
        content: {
          parts: [{ text: opts.text.slice(0, 8000) }],
        },
        outputDimensionality: dims,
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000),
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'TimeoutError') {
      throw new HttpException(
        'Gemini embedding request timed out.',
        HttpStatus.GATEWAY_TIMEOUT
      );
    }
    throw new HttpException(
      'Unable to reach Gemini embedding endpoint.',
      HttpStatus.SERVICE_UNAVAILABLE
    );
  }

  if (response.status === 429) {
    throw new HttpException(
      'Gemini embedding rate limit reached (HTTP 429).',
      HttpStatus.TOO_MANY_REQUESTS
    );
  }

  if (!response.ok) {
    opts.logger?.warn(`Gemini embedding error status=${response.status}`);
    throw new HttpException(
      `Gemini embedding failed (HTTP ${response.status}).`,
      HttpStatus.BAD_GATEWAY
    );
  }

  const payload = (await response.json()) as {
    embedding?: { values?: number[] };
  };
  const values = payload?.embedding?.values;
  if (!Array.isArray(values) || values.length === 0) {
    throw new HttpException(
      'Gemini embedding response returned empty values.',
      HttpStatus.BAD_GATEWAY
    );
  }
  return values;
}
