import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  PDFDocument,
  type PDFFont,
  type PDFPage,
  rgb,
  StandardFonts,
} from 'pdf-lib';

import { BadRequest, JobQueue, OnJob } from '../../../base';
import { PermissionAccess } from '../../../core/permission';
import { WorkspaceBlobStorage } from '../../../core/storage';
import { Models } from '../../../models';
import {
  CompanionPromptRequestSchema,
  CreateJournalSchema,
  type GeneratedJournalPayload,
  GeneratedJournalPayloadSchema,
  GenerateJournalSchema,
  type JournalWritingStyle,
  RegenerateJournalSchema,
  UpdateJournalSchema,
  UpdateMediaPlacementSchema,
} from '../schemas/lifepages.schema';
import { EventExtractionService } from './event-extraction.service';
import { JournalCompanionService } from './journal-companion.service';
import { JournalGenerationService } from './journal-generation.service';
import { MediaMatchingService } from './media-matching.service';
import { MediaProcessingService } from './media-processing.service';
import { MemorySearchService } from './memory-search.service';
import { TimelineService } from './timeline.service';

declare global {
  interface Jobs {
    'research.lifepages.generate': {
      userId: string;
      workspaceId: string;
      journalId: string;
      writingStyle?: JournalWritingStyle;
      additionalNotes?: string;
      companionAnswers?: Array<{ question: string; answer: string }>;
    };
  }
}

function toSafeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

function wrapLines(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number
): string[] {
  const safe = toSafeWinAnsi(text).replace(/\r/g, '');
  const out: string[] = [];
  for (const para of safe.split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push('');
      continue;
    }
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${line} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        line = candidate;
      } else {
        out.push(line);
        line = words[i];
      }
    }
    out.push(line);
  }
  return out;
}

async function readableToBuffer(
  stream: NodeJS.ReadableStream
): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

@Injectable()
export class JournalService {
  constructor(
    private readonly models: Models,
    private readonly ac: PermissionAccess,
    private readonly blobStorage: WorkspaceBlobStorage,
    private readonly mediaProcessing: MediaProcessingService,
    private readonly eventExtractor: EventExtractionService,
    private readonly timeline: TimelineService,
    private readonly mediaMatcher: MediaMatchingService,
    private readonly generator: JournalGenerationService,
    private readonly companion: JournalCompanionService,
    private readonly memorySearch: MemorySearchService,
    @Optional() private readonly queue?: JobQueue
  ) {}

  async createDraft(userId: string, rawBody: unknown) {
    const parsed = CreateJournalSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid journal create input.'
      );
    }

    const d = parsed.data;
    await this.ac
      .user(userId)
      .workspace(d.workspaceId)
      .assert('Workspace.Read');

    const jDate = d.journalDate ? new Date(d.journalDate) : null;
    const eDate = d.endDate ? new Date(d.endDate) : null;
    const chapter =
      d.chapterTitle ??
      this.timeline.deriveChapterLabel({
        startDate: jDate,
        endDate: eDate,
        location: d.location,
        title: d.title,
      });

    return await this.models.journal.createJournal({
      userId,
      workspaceId: d.workspaceId,
      title: d.title?.trim() || 'Untitled Memory',
      description: d.originalInput.slice(0, 180),
      journalDate: jDate,
      endDate: eDate,
      location: d.location ?? null,
      writingStyle: d.writingStyle,
      chapterTitle: chapter,
      originalInput: d.originalInput,
      tags: (d.tags ?? []) as any,
      status: 'draft',
    });
  }

  async uploadMedia(
    userId: string,
    journalId: string,
    files: Array<{ originalname: string; mimetype: string; buffer: Buffer }>,
    clientTimestamp?: string
  ) {
    const journal = await this.requireOwnedJournal(userId, journalId);
    if (!files || files.length === 0) {
      throw new BadRequest('Please select at least one file to upload.');
    }

    const uploaded = [];
    for (const f of files) {
      uploaded.push(
        await this.mediaProcessing.processAndStoreUpload({
          userId,
          workspaceId: journal.workspaceId,
          journalId: journal.id,
          filename: f.originalname || 'attachment',
          mimeType: f.mimetype || 'application/octet-stream',
          buffer: f.buffer,
          clientTimestamp,
        })
      );
    }

    // Set first non-duplicate image as cover automatically if no cover chosen yet
    if (!journal.coverMediaId) {
      const firstImage = uploaded.find(m => m.fileType === 'image');
      if (firstImage) {
        await this.models.journal.updateUserJournal(userId, journal.id, {
          coverMediaId: firstImage.id,
        });
      }
    }

    return { uploaded };
  }

  async generateCompanionQuestions(
    userId: string,
    journalId: string,
    rawBody: unknown
  ) {
    const journal = await this.requireOwnedJournal(userId, journalId);
    const parsed = CompanionPromptRequestSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequest('Invalid companion request.');
    }

    return await this.companion.suggestOptionalPrompts({
      notes: parsed.data.notes ?? journal.originalInput,
      location: parsed.data.location ?? journal.location ?? undefined,
      date:
        parsed.data.date ??
        journal.journalDate?.toISOString().slice(0, 10) ??
        undefined,
    });
  }

  async triggerGenerate(userId: string, journalId: string, rawBody: unknown) {
    const journal = await this.requireOwnedJournal(userId, journalId);
    const parsed = GenerateJournalSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid generation payload.'
      );
    }

    if (parsed.data.async && this.queue) {
      await this.models.journal.updateUserJournal(userId, journal.id, {
        status: 'processing',
        processingStage: 'Queued for multimodal memory reconstruction...',
        error: null,
      });
      await this.queue.add(
        'research.lifepages.generate',
        {
          userId,
          workspaceId: journal.workspaceId,
          journalId: journal.id,
          writingStyle: parsed.data.writingStyle,
          additionalNotes: parsed.data.additionalNotes,
          companionAnswers: parsed.data.companionAnswers,
        },
        {
          jobId: `lifepages-gen-${journal.id}`,
          attempts: 1,
        }
      );
      return await this.models.journal.getUserJournal(userId, journal.id);
    }

    return await this.executeJournalPipeline({
      userId,
      journalId: journal.id,
      writingStyle: parsed.data.writingStyle,
      additionalNotes: parsed.data.additionalNotes,
      companionAnswers: parsed.data.companionAnswers,
    });
  }

  @OnJob('research.lifepages.generate')
  async handleBackgroundGenerate(payload: Jobs['research.lifepages.generate']) {
    await this.executeJournalPipeline({
      userId: payload.userId,
      journalId: payload.journalId,
      writingStyle: payload.writingStyle,
      additionalNotes: payload.additionalNotes,
      companionAnswers: payload.companionAnswers,
    });
  }

  async executeJournalPipeline(params: {
    userId: string;
    journalId: string;
    writingStyle?: JournalWritingStyle;
    additionalNotes?: string;
    companionAnswers?: Array<{ question: string; answer: string }>;
    fetchImpl?: typeof fetch;
  }) {
    const journal = await this.requireOwnedJournal(
      params.userId,
      params.journalId
    );
    const mergedRawNotes = [
      journal.originalInput.trim(),
      params.additionalNotes?.trim() ?? '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const style = (params.writingStyle ??
      journal.writingStyle ??
      'personal_diary') as JournalWritingStyle;

    await this.models.journal.updateUserJournal(params.userId, journal.id, {
      status: 'processing',
      writingStyle: style,
      originalInput: mergedRawNotes,
      ...(params.companionAnswers
        ? { companionNotes: params.companionAnswers as any }
        : {}),
      processingStage: 'Extracting chronological events...',
      error: null,
    });

    try {
      // 1. Gather multimodal processed inputs
      const voiceTranscripts = journal.media
        .filter(m => m.fileType === 'audio' && m.transcript)
        .map(m => ({
          filename: m.originalFilename,
          transcript: m.transcript!,
        }));
      const imageSummaries = journal.media
        .filter(m => m.fileType === 'image')
        .map(m => ({
          filename: m.originalFilename,
          description: m.imageDescription ?? m.originalFilename,
          visibleText: m.extractedText ?? undefined,
          timestampIso: m.timestamp?.toISOString() ?? null,
        }));
      const documentSummaries = journal.media
        .filter(m => m.fileType === 'document')
        .map(m => ({
          filename: m.originalFilename,
          extractedText: m.extractedText ?? m.originalFilename,
          detectedDates: Array.isArray((m.exifMetadata as any)?.detectedDates)
            ? (m.exifMetadata as any).detectedDates
            : [],
          detectedLocations: Array.isArray(
            (m.exifMetadata as any)?.detectedLocations
          )
            ? (m.exifMetadata as any).detectedLocations
            : [],
        }));

      const companionList = (params.companionAnswers ??
        (Array.isArray(journal.companionNotes)
          ? journal.companionNotes
          : [])) as Array<{ question: string; answer: string }>;

      const notesWithCompanion = [
        mergedRawNotes,
        companionList
          .filter(c => c.answer?.trim())
          .map(c => `${c.question}: ${c.answer}`)
          .join('\n'),
      ]
        .filter(Boolean)
        .join('\n\n');

      // 2. Event extraction + timeline construction
      const extracted = await this.eventExtractor.extractEvents({
        rawNotes: notesWithCompanion,
        voiceTranscripts,
        imageSummaries,
        documentSummaries,
        userDateHint: journal.journalDate?.toISOString().slice(0, 10) ?? null,
        userLocationHint: journal.location,
        fetchImpl: params.fetchImpl,
      });

      const orderedEvents = this.timeline.buildChronologicalTimeline(
        extracted.events
      );

      // 3. Confidence-based contextual media placement
      await this.models.journal.updateUserJournal(params.userId, journal.id, {
        processingStage: 'Matching photos and documents to moments...',
      });

      const placements = await this.mediaMatcher.matchMediaToEvents({
        events: orderedEvents,
        media: journal.media,
        fetchImpl: params.fetchImpl,
      });

      // 4. Structured journal generation
      await this.models.journal.updateUserJournal(params.userId, journal.id, {
        processingStage: 'Composing structured journal...',
      });

      const generated = await this.generator.generateStructuredJournal({
        userId: params.userId,
        workspaceId: journal.workspaceId,
        writingStyle: style,
        rawNotes: mergedRawNotes,
        events: orderedEvents,
        media: journal.media,
        placements,
        dateHint: journal.journalDate?.toISOString().slice(0, 10) ?? null,
        locationHint: journal.location,
        companionNotes: companionList,
        fetchImpl: params.fetchImpl,
      });

      // Persist JournalEvent rows
      const savedEvents = await this.models.journal.replaceJournalEvents(
        params.userId,
        journal.id,
        orderedEvents.map((ev, idx) => ({
          title: ev.title,
          description: ev.description,
          eventDate: ev.event_date_iso
            ? new Date(ev.event_date_iso)
            : journal.journalDate,
          timeLabel: ev.time_label ?? null,
          location: ev.location ?? journal.location ?? null,
          peopleMentioned: ev.people_mentioned as any,
          uncertainTiming: ev.uncertain_timing,
          eventOrder: idx,
          eventType: ev.event_type,
        }))
      );

      // Persist placement metadata onto each JournalMedia row
      for (const p of placements) {
        const secId =
          p.sectionIndex !== null
            ? (generated.sections[p.sectionIndex]?.id ?? null)
            : null;
        const evId =
          p.sectionIndex !== null
            ? (savedEvents[p.sectionIndex]?.id ?? null)
            : null;
        await this.models.journal.updateUserMedia(
          params.userId,
          journal.id,
          p.mediaId,
          {
            sectionId: secId,
            eventId: evId,
            placementMode: p.placementMode,
            placementConfidence: p.confidence,
            placementStatus: secId ? p.placementStatus : 'unassigned',
            caption: p.caption,
          }
        );
      }

      const resolvedDate =
        journal.journalDate ??
        (generated.date && !Number.isNaN(Date.parse(generated.date))
          ? new Date(generated.date)
          : null);

      const finalJournal = await this.models.journal.updateUserJournal(
        params.userId,
        journal.id,
        {
          title: generated.title,
          description: generated.description,
          journalDate: resolvedDate,
          location: generated.location ?? journal.location,
          chapterTitle:
            journal.chapterTitle ??
            this.timeline.deriveChapterLabel({
              startDate: resolvedDate,
              endDate: journal.endDate,
              location: generated.location ?? journal.location,
              title: generated.title,
            }),
          tags: generated.tags as any,
          generatedContent: generated as any,
          status: 'ready',
          processingStage: null,
          error: null,
        }
      );

      // 5. Index memories & embeddings cleanly
      await this.memorySearch.indexJournalMemories({
        userId: params.userId,
        workspaceId: journal.workspaceId,
        journalId: journal.id,
        title: generated.title,
        date: resolvedDate,
        location: generated.location ?? journal.location,
        tags: generated.tags,
        content: generated,
        fetchImpl: params.fetchImpl,
      });

      return finalJournal;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Journal generation failed.';
      await this.models.journal.updateUserJournal(params.userId, journal.id, {
        status: 'failed',
        processingStage: null,
        error: msg,
      });
      throw err;
    }
  }

  async regenerate(userId: string, journalId: string, rawBody: unknown) {
    const journal = await this.requireOwnedJournal(userId, journalId);
    const parsed = RegenerateJournalSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequest('Invalid regenerate request.');
    }

    // Regenerate individual section cleanly without disturbing other edits or placements
    if (parsed.data.sectionId) {
      const current = GeneratedJournalPayloadSchema.safeParse(
        journal.generatedContent
      );
      if (!current.success) {
        throw new BadRequest(
          'Generate the journal first before regenerating a section.'
        );
      }
      const target = current.data.sections.find(
        s => s.id === parsed.data.sectionId
      );
      if (!target) {
        throw new NotFoundException('Journal section not found.');
      }

      const style = (parsed.data.writingStyle ??
        journal.writingStyle ??
        'personal_diary') as JournalWritingStyle;
      const rewritten = await this.generator.regenerateSingleSection({
        userId,
        workspaceId: journal.workspaceId,
        writingStyle: style,
        currentSection: target,
        instruction: parsed.data.instruction,
        rawNotes: journal.originalInput,
      });

      const nextContent: GeneratedJournalPayload = {
        ...current.data,
        sections: current.data.sections.map(s =>
          s.id === target.id
            ? { ...s, heading: rewritten.heading, content: rewritten.content }
            : s
        ),
      };

      return await this.models.journal.updateUserJournal(userId, journal.id, {
        generatedContent: nextContent as any,
      });
    }

    return await this.executeJournalPipeline({
      userId,
      journalId: journal.id,
      writingStyle: parsed.data.writingStyle,
      additionalNotes: parsed.data.additionalNotes,
    });
  }

  async listDashboard(
    userId: string,
    workspaceId?: string,
    filters?: { location?: string; style?: string }
  ) {
    if (workspaceId) {
      await this.ac
        .user(userId)
        .workspace(workspaceId)
        .assert('Workspace.Read');
    }
    const journals = await this.models.journal.listUserJournals(
      userId,
      workspaceId,
      {
        location: filters?.location,
        writingStyle: filters?.style,
      }
    );

    const totalPhotos = journals.reduce(
      (sum, j) => sum + j.media.filter(m => m.fileType === 'image').length,
      0
    );
    const totalDocs = journals.reduce(
      (sum, j) => sum + j.media.filter(m => m.fileType === 'document').length,
      0
    );
    const totalAudio = journals.reduce(
      (sum, j) => sum + j.media.filter(m => m.fileType === 'audio').length,
      0
    );

    const uniqueLocations = Array.from(
      new Set(
        journals
          .map(j => j.location?.trim())
          .filter((l): l is string => Boolean(l))
      )
    );

    const chaptersMap = new Map<string, typeof journals>();
    for (const j of journals) {
      const key =
        j.chapterTitle?.trim() ||
        j.location?.trim() ||
        (j.journalDate
          ? j.journalDate.toLocaleDateString('en-US', {
              month: 'long',
              year: 'numeric',
            })
          : 'Recent Memories');
      const arr = chaptersMap.get(key) ?? [];
      arr.push(j);
      chaptersMap.set(key, arr);
    }

    const calendarDates = journals
      .map(j => (j.journalDate ?? j.createdAt).toISOString().slice(0, 10))
      .reduce<Record<string, number>>((acc, d) => {
        acc[d] = (acc[d] ?? 0) + 1;
        return acc;
      }, {});

    return {
      journals,
      stats: {
        totalJournals: journals.length,
        totalPhotos,
        totalDocuments: totalDocs,
        totalAudioNotes: totalAudio,
        uniqueLocations: uniqueLocations.length,
      },
      collections: Array.from(chaptersMap.entries()).map(([name, entries]) => ({
        name,
        count: entries.length,
        journalIds: entries.map(e => e.id),
      })),
      calendarDates,
      connections: this.memorySearch.findMemoryConnections(journals),
    };
  }

  async getJournal(userId: string, journalId: string) {
    const journal = await this.requireOwnedJournal(userId, journalId);
    const all = await this.models.journal.listUserJournals(
      userId,
      journal.workspaceId
    );
    const connections = this.memorySearch
      .findMemoryConnections(all)
      .filter(c => c.journalIds.includes(journal.id));
    return { journal, connections };
  }

  async updateJournal(userId: string, journalId: string, rawBody: unknown) {
    const journal = await this.requireOwnedJournal(userId, journalId);
    const parsed = UpdateJournalSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid journal update.'
      );
    }

    const existingContent = GeneratedJournalPayloadSchema.safeParse(
      journal.generatedContent
    ).success
      ? GeneratedJournalPayloadSchema.parse(journal.generatedContent)
      : null;

    const mergedContent =
      parsed.data.generatedContent && existingContent
        ? { ...existingContent, ...parsed.data.generatedContent }
        : (parsed.data.generatedContent ?? journal.generatedContent);

    const updated = await this.models.journal.updateUserJournal(
      userId,
      journal.id,
      {
        title: parsed.data.title,
        description: parsed.data.description,
        journalDate:
          parsed.data.journalDate !== undefined
            ? parsed.data.journalDate
              ? new Date(parsed.data.journalDate)
              : null
            : undefined,
        endDate:
          parsed.data.endDate !== undefined
            ? parsed.data.endDate
              ? new Date(parsed.data.endDate)
              : null
            : undefined,
        location: parsed.data.location,
        writingStyle: parsed.data.writingStyle,
        coverMediaId: parsed.data.coverMediaId,
        chapterTitle: parsed.data.chapterTitle,
        tags: parsed.data.tags as any,
        originalInput: parsed.data.originalInput,
        generatedContent: mergedContent as any,
      }
    );

    if (
      updated &&
      GeneratedJournalPayloadSchema.safeParse(mergedContent).success
    ) {
      await this.memorySearch.indexJournalMemories({
        userId,
        workspaceId: updated.workspaceId,
        journalId: updated.id,
        title: updated.title,
        date: updated.journalDate,
        location: updated.location,
        tags: Array.isArray(updated.tags) ? (updated.tags as string[]) : [],
        content: GeneratedJournalPayloadSchema.parse(mergedContent),
      });
    }

    return updated;
  }

  async updateMediaPlacement(
    userId: string,
    journalId: string,
    mediaId: string,
    rawBody: unknown
  ) {
    const journal = await this.requireOwnedJournal(userId, journalId);
    const parsed = UpdateMediaPlacementSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest('Invalid placement update.');
    }

    const updatedMedia = await this.models.journal.updateUserMedia(
      userId,
      journal.id,
      mediaId,
      {
        sectionId: parsed.data.sectionId,
        placementMode: parsed.data.placementMode,
        placementStatus:
          parsed.data.placementStatus ??
          (parsed.data.sectionId === null ? 'unassigned' : 'manual'),
        caption: parsed.data.caption,
        positionOrder: parsed.data.positionOrder,
      }
    );
    if (!updatedMedia) {
      throw new NotFoundException('Journal attachment not found.');
    }

    // Keep JSON generatedContent synchronized with manual placement
    const parsedContent = GeneratedJournalPayloadSchema.safeParse(
      journal.generatedContent
    );
    if (parsedContent.success) {
      const next = { ...parsedContent.data };
      next.sections = next.sections.map(sec => ({
        ...sec,
        media: sec.media.filter(m => m.media_id !== mediaId),
      }));
      next.unassigned_media = next.unassigned_media.filter(
        id => id !== mediaId
      );

      if (updatedMedia.sectionId) {
        next.sections = next.sections.map(sec =>
          sec.id === updatedMedia.sectionId
            ? {
                ...sec,
                media: [
                  ...sec.media,
                  {
                    media_id: updatedMedia.id,
                    placement: updatedMedia.placementMode as any,
                    position:
                      updatedMedia.positionOrder || sec.media.length + 1,
                    confidence: updatedMedia.placementConfidence || 1,
                    caption: updatedMedia.caption ?? undefined,
                    status: updatedMedia.placementStatus as any,
                  },
                ],
              }
            : sec
        );
      } else {
        next.unassigned_media.push(updatedMedia.id);
      }

      await this.models.journal.updateUserJournal(userId, journal.id, {
        generatedContent: next as any,
      });
    }

    return await this.models.journal.getUserJournal(userId, journal.id);
  }

  async deleteMedia(userId: string, journalId: string, mediaId: string) {
    const journal = await this.requireOwnedJournal(userId, journalId);
    const removed = await this.models.journal.deleteUserMedia(
      userId,
      journal.id,
      mediaId
    );
    if (!removed) {
      throw new NotFoundException('Journal attachment not found.');
    }

    await this.blobStorage
      .delete(journal.workspaceId, removed.blobKey)
      .catch(() => undefined);

    const parsedContent = GeneratedJournalPayloadSchema.safeParse(
      journal.generatedContent
    );
    if (parsedContent.success) {
      const next: GeneratedJournalPayload = {
        ...parsedContent.data,
        sections: parsedContent.data.sections.map(sec => ({
          ...sec,
          media: sec.media.filter(m => m.media_id !== mediaId),
        })),
        unassigned_media: parsedContent.data.unassigned_media.filter(
          id => id !== mediaId
        ),
      };
      await this.models.journal.updateUserJournal(userId, journal.id, {
        generatedContent: next as any,
        ...(journal.coverMediaId === mediaId ? { coverMediaId: null } : {}),
      });
    }

    return { deleted: true };
  }

  async deleteJournal(userId: string, journalId: string) {
    const journal = await this.requireOwnedJournal(userId, journalId);
    for (const m of journal.media) {
      await this.blobStorage
        .delete(journal.workspaceId, m.blobKey)
        .catch(() => undefined);
    }
    await this.models.journal.deleteUserJournal(userId, journal.id);
    return { deleted: true };
  }

  async getMediaFileStreamData(
    userId: string,
    journalId: string,
    mediaId: string
  ) {
    const journal = await this.requireOwnedJournal(userId, journalId);
    const media = await this.models.journal.getUserMedia(
      userId,
      journal.id,
      mediaId
    );
    if (!media) {
      throw new NotFoundException('Media file not found.');
    }
    const blob = await this.blobStorage.get(
      journal.workspaceId,
      media.blobKey,
      false
    );
    if (!blob?.body) {
      throw new NotFoundException('Stored media blob not found.');
    }
    return {
      mimeType:
        media.mimeType ||
        blob.metadata?.contentType ||
        'application/octet-stream',
      contentLength: blob.metadata?.contentLength,
      filename: media.originalFilename,
      body: blob.body,
    };
  }

  async exportPdf(userId: string, journalId: string) {
    const journal = await this.requireOwnedJournal(userId, journalId);
    const content = GeneratedJournalPayloadSchema.safeParse(
      journal.generatedContent
    ).success
      ? GeneratedJournalPayloadSchema.parse(journal.generatedContent)
      : null;

    const pdf = await PDFDocument.create();
    const regular = await pdf.embedFont(StandardFonts.TimesRoman);
    const bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
    const italic = await pdf.embedFont(StandardFonts.TimesRomanItalic);

    const pageWidth = 612;
    const pageHeight = 792;
    const margin = 56;
    const usableWidth = pageWidth - margin * 2;
    let page: PDFPage = pdf.addPage([pageWidth, pageHeight]);
    let y = pageHeight - margin;

    const ensureSpace = (needed: number) => {
      if (y - needed < margin) {
        page = pdf.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
      }
    };

    const drawLines = (
      text: string,
      font: PDFFont,
      size: number,
      color = rgb(0.12, 0.12, 0.14),
      gap = 5
    ) => {
      for (const line of wrapLines(text, font, size, usableWidth)) {
        ensureSpace(size + gap);
        if (line) {
          page.drawText(line, { x: margin, y, font, size, color });
        }
        y -= size + gap;
      }
    };

    drawLines(journal.title, bold, 20, rgb(0.08, 0.09, 0.14), 8);
    const meta = [
      journal.journalDate
        ? journal.journalDate.toISOString().slice(0, 10)
        : content?.date,
      journal.location ?? content?.location,
    ]
      .filter(Boolean)
      .join('  |  ');
    if (meta) {
      drawLines(meta, italic, 11, rgb(0.4, 0.42, 0.48), 10);
    }

    if (content?.introduction) {
      y -= 4;
      drawLines(content.introduction, regular, 11.5);
    }

    const mediaById = new Map(journal.media.map(m => [m.id, m]));
    const sections = content?.sections ?? [];
    for (const sec of sections) {
      y -= 10;
      drawLines(sec.heading, bold, 14, rgb(0.14, 0.16, 0.25), 6);
      drawLines(sec.content, regular, 11.5);

      for (const ref of sec.media) {
        const m = mediaById.get(ref.media_id);
        if (!m) continue;
        if (m.fileType === 'image') {
          try {
            const blob = await this.blobStorage.get(
              journal.workspaceId,
              m.blobKey,
              false
            );
            if (blob?.body) {
              const imgBytes = await readableToBuffer(blob.body);
              const img = m.mimeType.includes('png')
                ? await pdf.embedPng(imgBytes)
                : m.mimeType.includes('jpeg') || m.mimeType.includes('jpg')
                  ? await pdf.embedJpg(imgBytes)
                  : null;
              if (img) {
                const maxImgW = Math.min(340, usableWidth);
                const scale = Math.min(
                  maxImgW / img.width,
                  200 / img.height,
                  1
                );
                const drawW = img.width * scale;
                const drawH = img.height * scale;
                ensureSpace(drawH + 24);
                page.drawImage(img, {
                  x: margin,
                  y: y - drawH,
                  width: drawW,
                  height: drawH,
                });
                y -= drawH + 12;
              }
            }
          } catch {
            // Non-JPEG/PNG image skipped gracefully
          }
        }
        drawLines(
          `[${m.fileType.toUpperCase()}: ${m.originalFilename}] ${ref.caption ?? m.caption ?? ''}`,
          italic,
          9.5,
          rgb(0.38, 0.4, 0.46),
          5
        );
      }
    }

    if (content?.reflections) {
      y -= 10;
      drawLines('Personal Reflections', bold, 13, rgb(0.14, 0.16, 0.25), 6);
      drawLines(content.reflections, regular, 11);
    }

    if (content?.closing_summary) {
      y -= 6;
      drawLines(content.closing_summary, italic, 11, rgb(0.25, 0.27, 0.32), 6);
    }

    const bytes = await pdf.save();
    return {
      filename: `${journal.title.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'lifepages_journal'}.pdf`,
      buffer: Buffer.from(bytes),
    };
  }

  private async requireOwnedJournal(userId: string, journalId: string) {
    const j = await this.models.journal.getUserJournal(userId, journalId);
    if (!j) {
      // Check if it exists under another user so unauthorized access returns explicit Forbidden
      const exists = await this.models.journal.client.journal.findUnique({
        where: { id: journalId },
        select: { userId: true },
      });
      if (exists && exists.userId !== userId) {
        throw new ForbiddenException(
          'You do not have access to this private journal.'
        );
      }
      throw new NotFoundException('Journal not found.');
    }
    return j;
  }
}
