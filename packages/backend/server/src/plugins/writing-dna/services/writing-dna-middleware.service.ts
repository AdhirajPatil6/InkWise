import { Injectable } from '@nestjs/common';

import { Models } from '../../../models';
import type { PromptMessage } from '../../copilot/providers/types';
import {
  DEFAULT_FEATURE_CONFIG,
  ExplanationDnaSchema,
  ExpressionDnaSchema,
  GrammarDnaSchema,
  StructureDnaSchema,
  ToneDnaSchema,
  VocabularyDnaSchema,
  type WritingDnaFeatureKey,
  type WritingDnaTaskType,
} from '../schemas/writing-dna.schema';
import { WritingDnaProvenanceService } from './writing-dna-provenance.service';

export interface WritingDnaRuntimeContext {
  userId?: string;
  workspaceId?: string;
  docId?: string;
  actionId?: string;
  promptName?: string;
  taskType?: WritingDnaTaskType;
  featureKey?: WritingDnaFeatureKey;
  contextHint?: string;
  hasCanvasContext?: boolean;
}

export interface ResolvedWritingDnaDirective {
  applied: boolean;
  reason?: string;
  contextKey: string;
  profileLabel?: string;
  consistencyCheckEnabled: boolean;
  directiveBlock: string;
  vocabularyDna?: unknown;
  structureDna?: unknown;
  toneDna?: unknown;
}

type CachedUserDna = {
  loadedAt: number;
  preference: Awaited<ReturnType<Models['writingDna']['getPreference']>>;
  profiles: Awaited<ReturnType<Models['writingDna']['listProfiles']>>;
};

const CACHE_TTL_MS = 60_000;
const MAX_CACHE_USERS = 250;

@Injectable()
export class WritingDnaMiddlewareService {
  private readonly cache = new Map<string, CachedUserDna>();

  constructor(
    private readonly models: Models,
    private readonly provenance: WritingDnaProvenanceService
  ) {}

  invalidateUserCache(userId: string) {
    this.cache.delete(userId);
  }

  private async loadUserDna(userId: string): Promise<CachedUserDna> {
    const hit = this.cache.get(userId);
    if (hit && Date.now() - hit.loadedAt < CACHE_TTL_MS) {
      return hit;
    }

    const [preference, profiles] = await Promise.all([
      this.models.writingDna.getPreference(userId),
      this.models.writingDna.listProfiles(userId),
    ]);

    if (this.cache.size >= MAX_CACHE_USERS) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }

    const entry: CachedUserDna = {
      loadedAt: Date.now(),
      preference,
      profiles,
    };
    this.cache.set(userId, entry);
    return entry;
  }

  classifyCopilotInvocation(params: {
    actionId?: string;
    promptName?: string;
    hasCanvasContext?: boolean;
  }): {
    taskType: WritingDnaTaskType;
    featureKey: WritingDnaFeatureKey;
    contextHint?: string;
  } {
    const id = `${params.actionId ?? ''} ${params.promptName ?? ''}`
      .trim()
      .toLowerCase();

    if (id.includes('grammar') || id.includes('spelling')) {
      return { taskType: 'grammar', featureKey: 'grammar' };
    }
    if (
      id.includes('improve writing') ||
      id.includes('change tone') ||
      id.includes('rewrite') ||
      id.includes('shorter')
    ) {
      return { taskType: 'rewrite', featureKey: 'rewriting' };
    }
    if (id.includes('summary') || id.includes('summarize')) {
      return { taskType: 'summarize', featureKey: 'summarization' };
    }
    if (id.includes('explain')) {
      return { taskType: 'explain', featureKey: 'explanation' };
    }
    if (
      id.includes('continue writing') ||
      id.includes('write ') ||
      id.includes('make it longer') ||
      id.includes('make it real') ||
      id.includes('headings') ||
      id.includes('brainstorm')
    ) {
      return {
        taskType: 'writing_generation',
        featureKey: 'inlineAi',
      };
    }

    if (params.hasCanvasContext) {
      return {
        taskType: 'canvas_grounded',
        featureKey: 'canvasAi',
      };
    }

    return {
      taskType: 'chatbot',
      featureKey: 'chatbot',
    };
  }

  private selectProfileForContext(
    profiles: CachedUserDna['profiles'],
    preferredKey: string | null | undefined,
    minSamples: number,
    minWords: number
  ) {
    const readyProfiles = profiles.filter(
      p => p.sampleCount >= minSamples && p.wordCount >= minWords
    );
    if (readyProfiles.length === 0) {
      return null;
    }

    if (preferredKey) {
      const exact = readyProfiles.find(p => p.contextKey === preferredKey);
      if (exact) return exact;
    }

    // Fallback order: general_conversation -> casual_notes -> highest sample count
    return (
      readyProfiles.find(p => p.contextKey === 'general_conversation') ??
      readyProfiles.find(p => p.contextKey === 'casual_notes') ??
      readyProfiles[0]
    );
  }

  async resolveDirective(
    ctx: WritingDnaRuntimeContext
  ): Promise<ResolvedWritingDnaDirective> {
    const inferred = this.classifyCopilotInvocation({
      actionId: ctx.actionId,
      promptName: ctx.promptName,
      hasCanvasContext: ctx.hasCanvasContext,
    });
    const taskType = ctx.taskType ?? inferred.taskType;
    const featureKey = ctx.featureKey ?? inferred.featureKey;

    if (!ctx.userId) {
      return {
        applied: false,
        reason: 'missing_user',
        contextKey: ctx.contextHint ?? 'general_conversation',
        consistencyCheckEnabled: false,
        directiveBlock: '',
      };
    }

    const { preference, profiles } = await this.loadUserDna(ctx.userId);
    if (preference && !preference.personalizationEnabled) {
      return {
        applied: false,
        reason: 'personalization_disabled',
        contextKey: ctx.contextHint ?? 'general_conversation',
        consistencyCheckEnabled: false,
        directiveBlock: '',
      };
    }

    const featureConfig = {
      ...DEFAULT_FEATURE_CONFIG,
      ...((preference?.featureConfig as Record<string, boolean> | null) ?? {}),
    };
    if (featureConfig[featureKey] === false) {
      return {
        applied: false,
        reason: 'feature_disabled',
        contextKey: ctx.contextHint ?? 'general_conversation',
        consistencyCheckEnabled: false,
        directiveBlock: '',
      };
    }

    const minSamples = preference?.minSamplesThreshold ?? 3;
    const minWords = preference?.minWordsThreshold ?? 250;
    const requestedContext =
      preference?.manualContextKey ??
      ctx.contextHint ??
      (ctx.docId ? 'casual_notes' : 'general_conversation');

    const profile = this.selectProfileForContext(
      profiles,
      requestedContext,
      minSamples,
      minWords
    );
    if (!profile) {
      return {
        applied: false,
        reason: 'insufficient_samples',
        contextKey: requestedContext,
        consistencyCheckEnabled: false,
        directiveBlock: '',
      };
    }

    const vocab = VocabularyDnaSchema.parse(profile.vocabularyDna ?? {});
    const grammar = GrammarDnaSchema.parse(profile.grammarDna ?? {});
    const struct = StructureDnaSchema.parse(profile.structureDna ?? {});
    const tone = ToneDnaSchema.parse(profile.toneDna ?? {});
    const explain = ExplanationDnaSchema.parse(profile.explanationDna ?? {});
    const expr = ExpressionDnaSchema.parse(profile.expressionDna ?? {});

    const lines: string[] = [
      `<writing_dna_personalization context="${profile.label}" task="${taskType}">`,
      'Adapt expression to this user’s natural communication preferences naturally without mechanical mimicry or forced buzzwords:',
      `- Register & Tone: formality=${tone.formality}, directness=${tone.directness}, detail=${tone.detailLevel}, depth=${tone.technicalDepth}.`,
      `- Sentence & Structure: ~${struct.avgSentenceLength} words/sentence (${struct.lengthPreference}), ~${struct.avgParagraphSentences} sentences/paragraph, format=${struct.organizationStyle}, grammar=${grammar.voicePreference}/${grammar.sentenceConstruction}.`,
    ];

    if (vocab.commonPhrases.length > 0 || expr.commonTransitions.length > 0) {
      lines.push(
        `- Natural expressions & connectors (use sparingly where fitting): ${[
          ...vocab.commonPhrases.slice(0, 5),
          ...expr.commonTransitions.slice(0, 5),
        ].join(', ')}.`
      );
    }
    if (vocab.avoidedWords.length > 0) {
      lines.push(
        `- Avoid words: ${vocab.avoidedWords.slice(0, 10).join(', ')}.`
      );
    }
    if (
      taskType === 'explain' ||
      taskType === 'chatbot' ||
      taskType === 'canvas_grounded'
    ) {
      lines.push(
        `- Explanation structure: prefer ${explain.primaryStructure}${explain.prefersPracticalExamples ? ' with concrete practical examples' : ''}${explain.usesAnalogies ? ' and clear analogies' : ''}.`
      );
    }

    if (taskType === 'grammar') {
      lines.push(
        '- GRAMMAR RULE: Fix ONLY genuine grammatical/spelling errors. Preserve the user’s exact vocabulary, tone, sentence structure, and voice; never rewrite whole sentences unnecessarily.'
      );
    } else if (taskType === 'rewrite') {
      lines.push(
        '- REWRITE RULE: Preserve the exact original meaning and facts. Improve clarity smoothly without stripping the user’s natural voice or swapping preferred terms unnecessarily.'
      );
    } else if (taskType === 'summarize') {
      lines.push(
        `- SUMMARY RULE: Match detail=${tone.detailLevel} and formatting=${struct.organizationStyle}.`
      );
    }

    if (taskType === 'canvas_grounded' || ctx.hasCanvasContext) {
      lines.push(
        '- FACT SEPARATION RULE: Keep all canvas notes, citations, paper quotes, numbers, and factual claims strictly accurate. Writing DNA influences phrasing and organization ONLY, never facts.'
      );
    }

    lines.push('</writing_dna_personalization>');

    return {
      applied: true,
      contextKey: profile.contextKey,
      profileLabel: profile.label,
      consistencyCheckEnabled: Boolean(preference?.consistencyCheckEnabled),
      directiveBlock: lines.join('\n'),
      vocabularyDna: profile.vocabularyDna,
      structureDna: profile.structureDna,
      toneDna: profile.toneDna,
    };
  }

  async personalizeSystemPrompt(
    baseSystemPrompt: string,
    ctx: WritingDnaRuntimeContext
  ): Promise<{ systemPrompt: string; directive: ResolvedWritingDnaDirective }> {
    const directive = await this.resolveDirective(ctx);
    if (!directive.applied || !directive.directiveBlock) {
      return { systemPrompt: baseSystemPrompt, directive };
    }
    return {
      systemPrompt: `${baseSystemPrompt}\n\n${directive.directiveBlock}`,
      directive,
    };
  }

  async personalizeMessages(
    messages: PromptMessage[],
    ctx: WritingDnaRuntimeContext
  ): Promise<{
    messages: PromptMessage[];
    directive: ResolvedWritingDnaDirective;
  }> {
    const directive = await this.resolveDirective(ctx);
    if (
      !directive.applied ||
      !directive.directiveBlock ||
      messages.length === 0
    ) {
      return { messages, directive };
    }

    const cloned = messages.map(m => ({ ...m }));
    const sysIndex = cloned.findIndex(m => m.role === 'system');
    if (sysIndex >= 0) {
      cloned[sysIndex] = {
        ...cloned[sysIndex],
        content: `${cloned[sysIndex].content ?? ''}\n\n${directive.directiveBlock}`,
      };
    } else {
      cloned.unshift({
        role: 'system',
        content: directive.directiveBlock,
      });
    }

    return { messages: cloned, directive };
  }

  async recordGeneratedOutput(
    userId: string | undefined,
    docId: string | null | undefined,
    sourceFeature: string,
    text: string
  ): Promise<void> {
    if (!userId || !text.trim()) return;
    await this.provenance.recordGeneratedText({
      userId,
      docId,
      sourceFeature,
      text,
    });
  }
}
