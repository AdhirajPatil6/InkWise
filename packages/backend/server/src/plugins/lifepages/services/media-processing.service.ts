import { createHash } from 'node:crypto';

import { Injectable, Logger, Optional } from '@nestjs/common';
import { nanoid } from 'nanoid';

import {
  BadRequest,
  BlobQuotaExceeded,
  Config,
  StorageQuotaExceeded,
} from '../../../base';
import { QuotaService } from '../../../core/quota';
import { WorkspaceBlobStorage } from '../../../core/storage';
import { Models } from '../../../models';
import {
  callGeminiStructuredJson,
  resolveGeminiApiKey,
} from '../../research/services/gemini-client';
import {
  classifyUploadedMime,
  MAX_AUDIO_BYTES,
  MAX_DOCUMENT_BYTES,
  MAX_IMAGE_BYTES,
} from '../schemas/lifepages.schema';
import { DocumentExtractionService } from './document-extraction.service';
import { VoiceTranscriptionService } from './voice-transcription.service';

const VISION_DESC_SCHEMA = {
  type: 'OBJECT',
  properties: {
    description: { type: 'STRING' },
    visible_text: { type: 'STRING' },
    suggested_caption: { type: 'STRING' },
    scene_tags: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['description', 'suggested_caption'],
};

/**
 * Lightweight pure-TS parser extracting DateTimeOriginal (tag 0x9003 / 0x0132)
 * from JPEG EXIF headers without native C++ binary dependencies.
 */
export function extractJpegExifTimestamp(buffer: Buffer): Date | null {
  try {
    if (buffer.length < 24 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
      return null;
    }
    let offset = 2;
    while (offset + 4 < buffer.length) {
      if (buffer[offset] !== 0xff) break;
      const marker = buffer[offset + 1];
      const segLen = buffer.readUInt16BE(offset + 2);
      if (marker === 0xe1 && offset + 10 < buffer.length) {
        const exifHeader = buffer.toString('ascii', offset + 4, offset + 10);
        if (exifHeader === 'Exif\0\0') {
          const slice = buffer
            .subarray(offset + 10, offset + 2 + segLen)
            .toString('latin1');
          const match = slice.match(
            /\b(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})\b/
          );
          if (match) {
            const iso = `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}Z`;
            const parsed = new Date(iso);
            if (!Number.isNaN(parsed.getTime())) {
              return parsed;
            }
          }
        }
      }
      if (segLen < 2) break;
      offset += 2 + segLen;
    }
  } catch {
    return null;
  }
  return null;
}

@Injectable()
export class MediaProcessingService {
  private readonly logger = new Logger(MediaProcessingService.name);

  constructor(
    private readonly models: Models,
    private readonly blobStorage: WorkspaceBlobStorage,
    private readonly quotaService: QuotaService,
    private readonly docExtractor: DocumentExtractionService,
    private readonly voiceTranscriber: VoiceTranscriptionService,
    @Optional() private readonly config?: Config
  ) {}

  async processAndStoreUpload(params: {
    userId: string;
    workspaceId: string;
    journalId: string;
    filename: string;
    mimeType: string;
    buffer: Buffer;
    clientTimestamp?: string;
    fetchImpl?: typeof fetch;
  }) {
    const fileType = classifyUploadedMime(params.mimeType, params.filename);
    if (!fileType) {
      throw new BadRequest(
        `Unsupported file type for "${params.filename}". Upload images, audio, PDFs, or text/DOCX documents.`
      );
    }

    const maxBytes =
      fileType === 'image'
        ? MAX_IMAGE_BYTES
        : fileType === 'audio'
          ? MAX_AUDIO_BYTES
          : MAX_DOCUMENT_BYTES;
    if (params.buffer.length === 0 || params.buffer.length > maxBytes) {
      throw new BadRequest(
        `File "${params.filename}" exceeds the ${Math.round(maxBytes / (1024 * 1024))}MB limit.`
      );
    }

    const checkExceeded = await this.quotaService.getWorkspaceQuotaCalculator(
      params.workspaceId
    );
    const quota = checkExceeded(params.buffer.length);
    if (quota?.blobQuotaExceeded) throw new BlobQuotaExceeded();
    if (quota?.storageQuotaExceeded) throw new StorageQuotaExceeded();

    const contentHash = createHash('sha256')
      .update(params.buffer)
      .digest('hex');
    const duplicate = await this.models.journal.findDuplicateMediaInJournal(
      params.userId,
      params.journalId,
      contentHash
    );

    const mediaId = nanoid(12);
    const safeExt = (params.filename.split('.').pop() ?? 'bin')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 8);
    const blobKey = `lifepages-${params.journalId}-${mediaId}.${safeExt || 'bin'}`;
    await this.blobStorage.put(params.workspaceId, blobKey, params.buffer);

    const fileUrl = `/api/journals/${encodeURIComponent(params.journalId)}/media/${encodeURIComponent(mediaId)}/file`;

    let imageDescription: string | null = null;
    let extractedText: string | null = null;
    let transcript: string | null = null;
    let caption: string | null = null;
    let timestamp: Date | null = null;
    const exifMetadata: Record<string, unknown> = {};

    if (params.clientTimestamp) {
      const dt = new Date(params.clientTimestamp);
      if (!Number.isNaN(dt.getTime())) timestamp = dt;
    }

    if (fileType === 'image') {
      const exifDate = extractJpegExifTimestamp(params.buffer);
      if (exifDate) {
        timestamp = exifDate;
        exifMetadata.exifCapturedAt = exifDate.toISOString();
      }
      const vision = await this.analyzeImageWithVision({
        filename: params.filename,
        mimeType: params.mimeType,
        buffer: params.buffer,
        fetchImpl: params.fetchImpl,
      });
      imageDescription = vision.description;
      extractedText = vision.visibleText || null;
      caption = vision.caption || null;
      if (vision.sceneTags.length) exifMetadata.sceneTags = vision.sceneTags;
    } else if (fileType === 'document') {
      const docRes = await this.docExtractor.extractFromDocument({
        filename: params.filename,
        mimeType: params.mimeType,
        buffer: params.buffer,
        fetchImpl: params.fetchImpl,
      });
      extractedText = docRes.extractedText || null;
      caption = docRes.summary.slice(0, 220) || params.filename;
      exifMetadata.detectedDates = docRes.detectedDates;
      exifMetadata.detectedLocations = docRes.detectedLocations;
      exifMetadata.ocrUsed = docRes.ocrUsed;
    } else if (fileType === 'audio') {
      const stt = await this.voiceTranscriber.transcribeAudio({
        filename: params.filename,
        mimeType: params.mimeType,
        buffer: params.buffer,
        fetchImpl: params.fetchImpl,
      });
      transcript = stt.transcript || null;
      caption = stt.transcript
        ? `Voice note: "${stt.transcript.slice(0, 120)}${stt.transcript.length > 120 ? '...' : ''}"`
        : params.filename;
      exifMetadata.transcriptionProvider = stt.provider;
      if (stt.warning) exifMetadata.warning = stt.warning;
    }

    const media = await this.models.journal.createJournalMedia({
      id: mediaId,
      journalId: params.journalId,
      userId: params.userId,
      blobKey,
      fileUrl,
      mimeType: params.mimeType || 'application/octet-stream',
      fileType,
      fileSize: params.buffer.length,
      originalFilename: params.filename.slice(0, 200),
      contentHash,
      isDuplicateOf: duplicate ? duplicate.id : null,
      extractedText,
      imageDescription,
      transcript,
      timestamp,
      exifMetadata: exifMetadata as any,
      placementMode:
        fileType === 'document'
          ? 'document_card'
          : fileType === 'audio'
            ? 'audio'
            : 'inline',
      placementConfidence: 0,
      placementStatus: 'unassigned',
      caption,
      positionOrder: 0,
    });

    return media;
  }

  private async analyzeImageWithVision(params: {
    filename: string;
    mimeType: string;
    buffer: Buffer;
    fetchImpl?: typeof fetch;
  }): Promise<{
    description: string;
    visibleText: string;
    caption: string;
    sceneTags: string[];
  }> {
    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey || params.buffer.length > 10 * 1024 * 1024) {
      return {
        description: `Uploaded photograph: ${params.filename}`,
        visibleText: '',
        caption: params.filename.replace(/\.[^.]+$/, ''),
        sceneTags: [],
      };
    }

    try {
      const raw = (await callGeminiStructuredJson({
        apiKey,
        systemPrompt:
          'Describe ONLY what is literally visible in this photograph or screenshot (setting, landmarks, signs, visible receipts/tickets OCR text, objects, lighting/time-of-day cues). NEVER invent names of people, unverified events, or false locations.',
        userPrompt: `Inspect image "${params.filename}" and return factual visual description, any visible text/OCR, a concise grounded caption, and scene tags.`,
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType.split(';')[0].trim() || 'image/jpeg',
              data: params.buffer.toString('base64'),
            },
          },
        ],
        responseSchema: VISION_DESC_SCHEMA,
        temperature: 0.15,
        maxOutputTokens: 1024,
        timeoutMs: 25_000,
        fetchImpl: params.fetchImpl,
        logger: this.logger,
      })) as {
        description?: string;
        visible_text?: string;
        suggested_caption?: string;
        scene_tags?: string[];
      };

      return {
        description: (
          raw.description ?? `Photograph: ${params.filename}`
        ).trim(),
        visibleText: (raw.visible_text ?? '').trim(),
        caption: (
          raw.suggested_caption ?? params.filename.replace(/\.[^.]+$/, '')
        )
          .trim()
          .slice(0, 260),
        sceneTags: Array.isArray(raw.scene_tags)
          ? raw.scene_tags.slice(0, 8)
          : [],
      };
    } catch (err) {
      this.logger.warn(
        `Image vision fallback for ${params.filename}: ${err instanceof Error ? err.message : 'unknown'}`
      );
      return {
        description: `Uploaded photograph: ${params.filename}`,
        visibleText: '',
        caption: params.filename.replace(/\.[^.]+$/, ''),
        sceneTags: [],
      };
    }
  }
}
