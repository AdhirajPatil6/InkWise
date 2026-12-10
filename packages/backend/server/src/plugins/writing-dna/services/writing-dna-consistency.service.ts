import { Injectable, Logger, Optional } from '@nestjs/common';

import { Config } from '../../../base';
import {
  callGeminiStructuredJson,
  resolveGeminiApiKey,
} from '../../research/services/gemini-client';
import {
  StructureDnaSchema,
  ToneDnaSchema,
  VocabularyDnaSchema,
  type WritingDnaTaskType,
} from '../schemas/writing-dna.schema';
import { WritingDnaLinguisticsService } from './writing-dna-linguistics.service';

export interface ConsistencyReport {
  score: number;
  issues: string[];
  refined: boolean;
}

@Injectable()
export class WritingDnaConsistencyService {
  private readonly logger = new Logger(WritingDnaConsistencyService.name);

  constructor(
    private readonly linguistics: WritingDnaLinguisticsService,
    @Optional() private readonly config?: Config
  ) {}

  evaluateDraft(params: {
    text: string;
    vocabularyDna: unknown;
    structureDna: unknown;
    toneDna: unknown;
    taskType: WritingDnaTaskType;
  }): { score: number; issues: string[] } {
    const text = params.text.trim();
    if (!text || text.split(/\s+/).length < 15) {
      return { score: 1, issues: [] };
    }

    const vocab = VocabularyDnaSchema.parse(params.vocabularyDna ?? {});
    const struct = StructureDnaSchema.parse(params.structureDna ?? {});
    const tone = ToneDnaSchema.parse(params.toneDna ?? {});
    const signals = this.linguistics.analyzeTextDeterministically(text);

    const issues: string[] = [];
    let penalty = 0;

    // 1. Check avoided/blocked words leaked into generated output
    const lower = text.toLowerCase();
    for (const avoided of vocab.avoidedWords) {
      const clean = avoided.trim().toLowerCase();
      if (
        clean &&
        new RegExp(
          `\\b${clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`,
          'i'
        ).test(lower)
      ) {
        issues.push(`Contains avoided term "${avoided}".`);
        penalty += 0.25;
      }
    }

    // 2. Check sentence length alignment
    const sentenceDiff = Math.abs(
      signals.avgSentenceLength - struct.avgSentenceLength
    );
    if (sentenceDiff > 11) {
      issues.push(
        `Sentence length (${signals.avgSentenceLength}w) differs notably from user baseline (${struct.avgSentenceLength}w).`
      );
      penalty += 0.2;
    }

    // 3. Formality mismatch
    if (
      (tone.formality === 'academic' || tone.formality === 'formal') &&
      signals.contractionRatio > 0.35
    ) {
      issues.push(
        'Contains casual contractions despite formal/academic preference.'
      );
      penalty += 0.2;
    }

    // 4. Organization mismatch on summaries/explanations
    if (
      (params.taskType === 'summarize' || params.taskType === 'explain') &&
      struct.organizationStyle === 'structured_headings' &&
      signals.wordCount > 70 &&
      signals.listRatio === 0 &&
      signals.headingRatio === 0
    ) {
      issues.push(
        'Narrative block output for a user who prefers structured formatting.'
      );
      penalty += 0.15;
    }

    return {
      score: Number(Math.max(0, 1 - penalty).toFixed(2)),
      issues,
    };
  }

  async checkAndOptionallyRefine(params: {
    text: string;
    taskType: WritingDnaTaskType;
    consistencyCheckEnabled: boolean;
    vocabularyDna: unknown;
    structureDna: unknown;
    toneDna: unknown;
    styleInstruction: string;
    fetchImpl?: typeof fetch;
  }): Promise<{ text: string; report: ConsistencyReport }> {
    const initial = this.evaluateDraft(params);
    if (
      !params.consistencyCheckEnabled ||
      params.taskType === 'grammar' ||
      initial.score >= 0.72 ||
      initial.issues.length === 0
    ) {
      return {
        text: params.text,
        report: { ...initial, refined: false },
      };
    }

    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey) {
      return {
        text: params.text,
        report: { ...initial, refined: false },
      };
    }

    try {
      const refinedRaw = (await callGeminiStructuredJson({
        apiKey,
        systemPrompt: [
          'Refine only the stylistic phrasing of this AI draft so it matches the user Writing DNA naturally.',
          'CRITICAL: Preserve all facts, citations, numbers, technical accuracy, and core meaning verbatim.',
          params.styleInstruction,
          'Return JSON {"refined_text": string}.',
        ].join('\n\n'),
        userPrompt: `Consistency notes:\n- ${initial.issues.join('\n- ')}\n\nDraft:\n${params.text}`,
        responseSchema: {
          type: 'OBJECT',
          properties: { refined_text: { type: 'STRING' } },
          required: ['refined_text'],
        },
        temperature: 0.15,
        maxOutputTokens: 2048,
        timeoutMs: 15_000,
        fetchImpl: params.fetchImpl,
        logger: this.logger,
      })) as { refined_text?: string };

      const nextText = refinedRaw?.refined_text?.trim();
      if (nextText && nextText.length >= 10) {
        const after = this.evaluateDraft({ ...params, text: nextText });
        return {
          text: nextText,
          report: {
            score: Math.max(initial.score, after.score),
            issues: after.issues,
            refined: true,
          },
        };
      }
    } catch (err) {
      this.logger.debug(
        `Optional DNA refinement skipped cleanly: ${err instanceof Error ? err.message : 'unknown'}`
      );
    }

    return {
      text: params.text,
      report: { ...initial, refined: false },
    };
  }
}
