import { createHash } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import * as Y from 'yjs';

import { Models } from '../../../models';
import type { BuiltinWritingContextKey } from '../schemas/writing-dna.schema';

export interface ProvenanceExtractionResult {
  contextKey: BuiltinWritingContextKey;
  acceptedText: string;
  wordCount: number;
  contentHash: string;
  skippedReasons: {
    collaboratorDoc: boolean;
    excludedDoc: boolean;
    aiBlocksSkipped: number;
    quoteBlocksSkipped: number;
  };
}

export function normalizeForFingerprint(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^\w\s]/g, '')
    .trim();
}

export function sha256Text(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

export function extractParagraphHashes(text: string): string[] {
  const chunks = text
    .split(/\n{1,2}/)
    .map(c => normalizeForFingerprint(c))
    .filter(c => c.split(' ').length >= 5);
  return Array.from(new Set(chunks.map(c => sha256Text(c))));
}

@Injectable()
export class WritingDnaProvenanceService {
  constructor(private readonly models: Models) {}

  async recordGeneratedText(params: {
    userId: string;
    docId?: string | null;
    sourceFeature: string;
    text: string;
  }): Promise<void> {
    if (!params.userId || !params.text.trim()) return;
    const hashes = extractParagraphHashes(params.text);
    const fullNorm = normalizeForFingerprint(params.text);
    if (fullNorm.split(' ').length >= 5) {
      hashes.push(sha256Text(fullNorm));
    }
    if (hashes.length === 0) return;

    const expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    await Promise.all(
      Array.from(new Set(hashes))
        .slice(0, 20)
        .map(contentHash =>
          this.models.writingDna
            .recordFingerprint({
              userId: params.userId,
              docId: params.docId ?? null,
              contentHash,
              sourceFeature: params.sourceFeature,
              expiresAt,
            })
            .catch(() => undefined)
        )
    );
  }

  inferContextFromDocument(params: {
    title?: string;
    text: string;
    isResearchDocument?: boolean;
  }): BuiltinWritingContextKey {
    if (params.isResearchDocument) {
      return 'academic_writing';
    }
    const sample =
      `${params.title ?? ''} ${params.text.slice(0, 1200)}`.toLowerCase();
    if (
      /\b(abstract|methodology|hypothesis|et al\.|literature review|citation|ieee|theorem|empirical)\b/.test(
        sample
      )
    ) {
      return 'academic_writing';
    }
    if (
      /\b(api|endpoint|architecture|schema|database|latency|throughput|deployment|module|function|typescript|algorithm)\b/.test(
        sample
      )
    ) {
      return 'technical_writing';
    }
    if (
      /\b(dear|regards|proposal|deliverable|stakeholder|quarterly|roadmap|agenda|summary of decision)\b/.test(
        sample
      )
    ) {
      return 'professional_communication';
    }
    if (
      /\b(chapter|story|character|scene|dialogue|metaphor|poem)\b/.test(sample)
    ) {
      return 'creative_writing';
    }
    return 'casual_notes';
  }

  async filterTextAgainstAiFingerprints(
    userId: string,
    text: string
  ): Promise<{ cleanedText: string; aiBlocksSkipped: number }> {
    const paragraphs = text
      .split(/\n{1,2}/)
      .map(p => p.trim())
      .filter(Boolean);

    const candidates = paragraphs.map(p => {
      const norm = normalizeForFingerprint(p);
      return {
        raw: p,
        hash: norm.split(' ').length >= 5 ? sha256Text(norm) : null,
      };
    });

    const hashList = candidates
      .map(c => c.hash)
      .filter((h): h is string => Boolean(h));

    const matched = await this.models.writingDna.findMatchingFingerprints(
      userId,
      hashList
    );
    const blockedSet = new Set(matched.map(m => m.contentHash));

    let aiBlocksSkipped = 0;
    const kept: string[] = [];
    for (const c of candidates) {
      if (c.hash && blockedSet.has(c.hash)) {
        aiBlocksSkipped += 1;
        continue;
      }
      kept.push(c.raw);
    }

    return {
      cleanedText: kept.join('\n\n'),
      aiBlocksSkipped,
    };
  }

  async extractVerifiedUserTextFromSnapshot(params: {
    userId: string;
    blob: Uint8Array;
    docTitle?: string;
    snapshotCreatedBy?: string | null;
    snapshotUpdatedBy?: string | null;
    excludedDocIds?: string[];
    docId: string;
    isResearchDocument?: boolean;
    explicitOptIn?: boolean;
  }): Promise<ProvenanceExtractionResult> {
    const result: ProvenanceExtractionResult = {
      contextKey: 'casual_notes',
      acceptedText: '',
      wordCount: 0,
      contentHash: '',
      skippedReasons: {
        collaboratorDoc: false,
        excludedDoc: false,
        aiBlocksSkipped: 0,
        quoteBlocksSkipped: 0,
      },
    };

    if (
      !params.explicitOptIn &&
      (params.excludedDocIds ?? []).includes(params.docId)
    ) {
      result.skippedReasons.excludedDoc = true;
      return result;
    }

    // Collaborator guard: if another user created or last updated the doc and this isn't an explicit opt-in, skip
    const lastAuthor = params.snapshotUpdatedBy ?? params.snapshotCreatedBy;
    if (!params.explicitOptIn && lastAuthor && lastAuthor !== params.userId) {
      result.skippedReasons.collaboratorDoc = true;
      return result;
    }

    const doc = new Y.Doc();
    try {
      Y.applyUpdate(doc, params.blob);
    } catch {
      return result;
    }

    const blocks = doc.getMap<Y.Map<unknown>>('blocks');
    const rawLines: string[] = [];
    let inBibliographySection = false;
    let quoteBlocksSkipped = 0;

    blocks.forEach(block => {
      const flavour = String(block.get('sys:flavour') ?? '');
      const propType = String(block.get('prop:type') ?? '');

      if (
        flavour === 'affine:code' ||
        flavour === 'affine:bookmark' ||
        flavour === 'affine:attachment' ||
        flavour.startsWith('affine:embed-') ||
        flavour === 'affine:database' ||
        flavour === 'affine:table'
      ) {
        return;
      }

      if (propType === 'quote') {
        quoteBlocksSkipped += 1;
        return;
      }

      const rawText = block.get('prop:text');
      const text =
        rawText instanceof Y.Text
          ? rawText.toString().trim()
          : typeof rawText === 'string'
            ? rawText.trim()
            : '';

      if (!text) return;

      if (
        /^h[1-6]$/.test(propType) &&
        /^(references|bibliography|works cited)$/i.test(text)
      ) {
        inBibliographySection = true;
        return;
      }
      if (inBibliographySection && /^h[1-6]$/.test(propType)) {
        inBibliographySection = false;
      }
      if (inBibliographySection) return;

      if (text.startsWith('>')) {
        quoteBlocksSkipped += 1;
        return;
      }

      rawLines.push(text);
    });

    result.skippedReasons.quoteBlocksSkipped = quoteBlocksSkipped;
    const combinedRaw = rawLines.join('\n\n');
    if (!combinedRaw.trim()) return result;

    const { cleanedText, aiBlocksSkipped } =
      await this.filterTextAgainstAiFingerprints(params.userId, combinedRaw);

    result.skippedReasons.aiBlocksSkipped = aiBlocksSkipped;
    result.acceptedText = cleanedText.trim();
    result.wordCount = result.acceptedText
      ? result.acceptedText.split(/\s+/).filter(Boolean).length
      : 0;
    result.contentHash = result.acceptedText
      ? sha256Text(normalizeForFingerprint(result.acceptedText))
      : '';
    result.contextKey = this.inferContextFromDocument({
      title: params.docTitle,
      text: result.acceptedText,
      isResearchDocument: params.isResearchDocument,
    });

    return result;
  }
}
