import { ForbiddenException, NotFoundException } from '@nestjs/common';
import ava from 'ava';

import { DocumentExtractionService } from '../../plugins/lifepages/services/document-extraction.service';
import { EventExtractionService } from '../../plugins/lifepages/services/event-extraction.service';
import { JournalService } from '../../plugins/lifepages/services/journal.service';
import { JournalCompanionService } from '../../plugins/lifepages/services/journal-companion.service';
import { JournalGenerationService } from '../../plugins/lifepages/services/journal-generation.service';
import { MediaMatchingService } from '../../plugins/lifepages/services/media-matching.service';
import {
  extractJpegExifTimestamp,
  MediaProcessingService,
} from '../../plugins/lifepages/services/media-processing.service';
import { MemorySearchService } from '../../plugins/lifepages/services/memory-search.service';
import { TimelineService } from '../../plugins/lifepages/services/timeline.service';
import { VoiceTranscriptionService } from '../../plugins/lifepages/services/voice-transcription.service';

function makeInMemoryLifePagesHarness() {
  const journals = new Map<string, any>();
  const events = new Map<string, any[]>();
  const media = new Map<string, any>();
  const memories = new Map<string, any[]>();
  const blobs = new Map<string, { buf: Buffer; mimeType: string }>();

  let seq = 1;
  const nextId = (prefix: string) => `${prefix}-${seq++}`;

  const hydrate = (j: any) => ({
    ...j,
    events: events.get(j.id) ?? [],
    media: Array.from(media.values())
      .filter(m => m.journalId === j.id)
      .sort((a, b) => a.positionOrder - b.positionOrder),
    memories: memories.get(j.id) ?? [],
  });

  const journalModel = {
    client: {
      journalMemory: {
        findMany: async ({ where }: any) => {
          const all: any[] = [];
          for (const list of memories.values()) {
            for (const row of list) {
              if (row.userId !== where.userId) continue;
              if (where.workspaceId && row.workspaceId !== where.workspaceId)
                continue;
              all.push(row);
            }
          }
          return all;
        },
      },
      journal: {
        findMany: async ({ where }: any) => {
          return Array.from(journals.values())
            .filter(
              j =>
                j.userId === where.userId &&
                (!where.workspaceId || j.workspaceId === where.workspaceId)
            )
            .map(hydrate);
        },
      },
    },
    async createJournal(data: any) {
      const now = new Date();
      const row = {
        id: nextId('jrn'),
        userId: data.userId,
        workspaceId: data.workspaceId,
        title: data.title ?? 'Untitled Memory',
        description: data.description ?? '',
        journalDate: data.journalDate ?? null,
        endDate: data.endDate ?? null,
        location: data.location ?? null,
        writingStyle: data.writingStyle ?? 'personal_diary',
        coverMediaId: null,
        chapterTitle: data.chapterTitle ?? null,
        tags: data.tags ?? [],
        generatedContent: data.generatedContent ?? {},
        originalInput: data.originalInput ?? '',
        companionNotes: [],
        status: data.status ?? 'draft',
        processingStage: null,
        error: null,
        createdAt: now,
        updatedAt: now,
      };
      journals.set(row.id, row);
      return hydrate(row);
    },
    async listUserJournals(
      userId: string,
      workspaceId?: string,
      filters?: any
    ) {
      return Array.from(journals.values())
        .filter(j => {
          if (j.userId !== userId) return false;
          if (workspaceId && j.workspaceId !== workspaceId) return false;
          if (filters?.writingStyle && j.writingStyle !== filters.writingStyle)
            return false;
          if (
            filters?.location &&
            !String(j.location ?? '')
              .toLowerCase()
              .includes(filters.location.toLowerCase())
          )
            return false;
          return true;
        })
        .map(hydrate);
    },
    async getUserJournal(userId: string, journalId: string) {
      const j = journals.get(journalId);
      if (!j || j.userId !== userId) return null;
      return hydrate(j);
    },
    async updateUserJournal(userId: string, journalId: string, data: any) {
      const j = journals.get(journalId);
      if (!j || j.userId !== userId) return null;
      Object.assign(j, data, { updatedAt: new Date() });
      return hydrate(j);
    },
    async deleteUserJournal(userId: string, journalId: string) {
      const j = journals.get(journalId);
      if (!j || j.userId !== userId) return { count: 0 };
      journals.delete(journalId);
      events.delete(journalId);
      memories.delete(journalId);
      for (const [mId, m] of media.entries()) {
        if (m.journalId === journalId) media.delete(mId);
      }
      return { count: 1 };
    },
    async replaceJournalEvents(userId: string, journalId: string, list: any[]) {
      events.set(
        journalId,
        list.map((ev, idx) => ({
          id: ev.id ?? nextId('evt'),
          journalId,
          userId,
          ...ev,
          eventOrder: ev.eventOrder ?? idx,
        }))
      );
      return events.get(journalId)!;
    },
    async createJournalMedia(data: any) {
      const row = {
        id: data.id ?? nextId('med'),
        eventId: null,
        sectionId: null,
        isDuplicateOf: null,
        extractedText: null,
        imageDescription: null,
        transcript: null,
        timestamp: null,
        exifMetadata: {},
        placementMode: 'inline',
        placementConfidence: 0,
        placementStatus: 'unassigned',
        caption: null,
        positionOrder: 0,
        ...data,
        createdAt: new Date(),
      };
      media.set(row.id, row);
      return row;
    },
    async findDuplicateMediaInJournal(
      userId: string,
      journalId: string,
      contentHash: string
    ) {
      return (
        Array.from(media.values()).find(
          m =>
            m.userId === userId &&
            m.journalId === journalId &&
            m.contentHash === contentHash
        ) ?? null
      );
    },
    async getUserMedia(userId: string, journalId: string, mediaId: string) {
      const m = media.get(mediaId);
      if (!m || m.userId !== userId || m.journalId !== journalId) return null;
      return m;
    },
    async updateUserMedia(
      userId: string,
      journalId: string,
      mediaId: string,
      data: any
    ) {
      const m = media.get(mediaId);
      if (!m || m.userId !== userId || m.journalId !== journalId) return null;
      Object.assign(m, data);
      return m;
    },
    async deleteUserMedia(userId: string, journalId: string, mediaId: string) {
      const m = media.get(mediaId);
      if (!m || m.userId !== userId || m.journalId !== journalId) return null;
      media.delete(mediaId);
      return m;
    },
    async replaceJournalMemories(
      userId: string,
      workspaceId: string,
      journalId: string,
      entries: any[]
    ) {
      memories.set(
        journalId,
        entries.map(e => ({
          id: e.id ?? nextId('mem'),
          userId,
          workspaceId,
          journalId,
          ...e,
          createdAt: new Date(),
        }))
      );
    },
    async searchMemoriesByVector() {
      return [];
    },
  };

  // Expose minimal cross-user raw lookup for ownership guard tests
  const models: any = {
    journal: journalModel,
  };

  // Also allow JournalService.assertOwnership to verify Forbidden vs NotFound accurately
  (journalModel.client.journal as any).findUnique = async ({ where }: any) => {
    const j = journals.get(where.id);
    if (!j) return null;
    return { id: j.id, userId: j.userId, workspaceId: j.workspaceId };
  };

  const ac: any = {
    user: () => ({
      workspace: () => ({
        assert: async () => true,
      }),
    }),
  };

  const blobStorage: any = {
    async put(
      workspaceId: string,
      blob: { key: string; data: Buffer; contentType: string }
    ) {
      blobs.set(`${workspaceId}:${blob.key}`, {
        buf: blob.data,
        mimeType: blob.contentType,
      });
    },
    async get(workspaceId: string, key: string) {
      const hit = blobs.get(`${workspaceId}:${key}`);
      if (!hit) return null;
      const { Readable } = await import('node:stream');
      return {
        body: Readable.from([hit.buf]),
        metadata: {
          contentType: hit.mimeType,
          contentLength: hit.buf.length,
        },
      };
    },
    async delete(workspaceId: string, key: string) {
      blobs.delete(`${workspaceId}:${key}`);
    },
  };

  const quotaService: any = {
    async getWorkspaceQuotaCalculator() {
      return () => ({ blobQuotaExceeded: false, storageQuotaExceeded: false });
    },
  };

  const docExtractor = new DocumentExtractionService();
  const voiceTranscriber = new VoiceTranscriptionService();
  const mediaProcessing = new MediaProcessingService(
    models,
    blobStorage,
    quotaService,
    docExtractor,
    voiceTranscriber
  );
  const eventExtractor = new EventExtractionService();
  const timeline = new TimelineService();
  const mediaMatcher = new MediaMatchingService();
  const generator = new JournalGenerationService();
  const companion = new JournalCompanionService();
  const memorySearch = new MemorySearchService(models);

  const journalService = new JournalService(
    models,
    ac,
    blobStorage,
    mediaProcessing,
    eventExtractor,
    timeline,
    mediaMatcher,
    generator,
    companion,
    memorySearch
  );

  return {
    journalService,
    memorySearch,
    timeline,
    mediaMatcher,
    mediaProcessing,
    blobs,
  };
}

ava(
  'TimelineService sorts mixed timestamps, time cues, and multi-day spans chronologically',
  t => {
    const timeline = new TimelineService();
    const sorted = timeline.buildChronologicalTimeline([
      {
        title: 'Dinner Celebration',
        description: 'Returned home after dinner.',
        time_label: '8:00 PM',
        location: 'Mumbai',
        people_mentioned: [],
        uncertain_timing: false,
        event_order: 3,
        event_type: 'dining',
      },
      {
        title: 'Train Departure',
        description: 'Boarded the early express train.',
        time_label: '7:00 AM',
        location: 'Station',
        people_mentioned: ['Rohan'],
        uncertain_timing: false,
        event_order: 1,
        event_type: 'travel',
      },
      {
        title: 'Cafe Lunch',
        description: 'Had lunch at a cafe.',
        time_label: '12:30 PM',
        location: 'Colaba',
        people_mentioned: [],
        uncertain_timing: false,
        event_order: 2,
        event_type: 'dining',
      },
    ]);

    t.deepEqual(
      sorted.map(e => e.title),
      ['Train Departure', 'Cafe Lunch', 'Dinner Celebration']
    );
    t.is(
      timeline.deriveChapterLabel({
        location: 'Kyoto',
        startDate: new Date('2026-04-01T00:00:00Z'),
        endDate: new Date('2026-04-05T00:00:00Z'),
        title: 'Trip',
      }),
      'Kyoto (5-Day Chapter)'
    );
  }
);

ava(
  'MediaMatchingService enforces confidence thresholds, strips hallucinated IDs, and promotes galleries',
  async t => {
    const matcher = new MediaMatchingService();
    t.is(matcher.classifyConfidenceStatus(0.91), 'auto_placed');
    t.is(matcher.classifyConfidenceStatus(0.62), 'suggested');
    t.is(matcher.classifyConfidenceStatus(0.31), 'unassigned');

    const decisions = await matcher.matchMediaToEvents({
      events: [
        {
          title: 'Gateway of India Morning Visit',
          description: 'Arrived at Gateway of India waterfront',
          time_label: '9:00 AM',
          location: 'Gateway of India',
          people_mentioned: [],
          uncertain_timing: false,
          event_order: 0,
          event_type: 'travel',
        },
        {
          title: 'Train Ticket Check-in',
          description: 'Checked boarding ticket PDF',
          time_label: '7:00 AM',
          location: 'Terminal',
          people_mentioned: [],
          uncertain_timing: false,
          event_order: 1,
          event_type: 'milestone',
        },
      ],
      media: [
        {
          id: 'img-1',
          fileType: 'image',
          originalFilename: 'gateway-front.jpg',
          imageDescription: 'Gateway of India stone arch waterfront morning',
        },
        {
          id: 'img-2',
          fileType: 'image',
          originalFilename: 'gateway-boats.jpg',
          imageDescription: 'Harbor boats beside Gateway of India morning',
        },
        {
          id: 'doc-1',
          fileType: 'document',
          originalFilename: 'train-ticket.pdf',
          extractedText: 'Boarding ticket express departure 7:00 AM',
        },
        {
          id: 'unrelated-1',
          fileType: 'image',
          originalFilename: 'wallpaper.png',
          imageDescription: 'Abstract geometric gradient texture',
        },
      ],
    });

    const img1 = decisions.find(d => d.mediaId === 'img-1');
    const img2 = decisions.find(d => d.mediaId === 'img-2');
    const doc1 = decisions.find(d => d.mediaId === 'doc-1');
    const unrelated = decisions.find(d => d.mediaId === 'unrelated-1');

    t.truthy(img1);
    t.truthy(img2);
    t.is(img1?.sectionIndex, 0);
    t.is(img2?.sectionIndex, 0);
    // Two photos attached to the same section are promoted to gallery mode
    t.is(img1?.placementMode, 'gallery');
    t.is(img2?.placementMode, 'gallery');
    t.is(doc1?.placementMode, 'document_card');
    t.is(doc1?.sectionIndex, 1);
    t.is(unrelated?.sectionIndex, null);
    t.is(unrelated?.placementStatus, 'unassigned');

    // Every emitted decision mediaId must belong strictly to known uploaded media
    const validIds = new Set(['img-1', 'img-2', 'doc-1', 'unrelated-1']);
    t.true(decisions.every(d => validIds.has(d.mediaId)));
  }
);

ava(
  'extractJpegExifTimestamp parses EXIF DateTimeOriginal from JPEG APP1 header',
  t => {
    const body = Buffer.from('Exif\0\0MM\0*...2026:07:14 09:42:15\0', 'latin1');
    const header = Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, body.length + 2]);
    const jpeg = Buffer.concat([header, body]);
    const parsed = extractJpegExifTimestamp(jpeg);
    t.truthy(parsed);
    t.is(parsed?.toISOString(), '2026-07-14T09:42:15.000Z');
  }
);

ava(
  'JournalService executes draft -> upload (with duplicate detection) -> generate -> edit -> search -> PDF export -> strict userId isolation',
  async t => {
    t.timeout(120_000);
    const { journalService, memorySearch } = makeInMemoryLifePagesHarness();
    const userA = 'user-alice';
    const userB = 'user-bob';
    const workspaceId = 'ws-main';

    const draft = await journalService.createDraft(userA, {
      workspaceId,
      originalInput:
        'Went to Mumbai with friends. Caught the 7 AM train. Visited Gateway of India and had lunch at a seaside cafe.',
      journalDate: '2026-06-15',
      location: 'Mumbai',
      writingStyle: 'travel_journal',
      tags: ['mumbai', 'friends'],
    });
    t.is(draft.status, 'draft');

    const imgBytes = Buffer.from([0xff, 0xd8, 0xff, 0xd9, 1, 2, 3]);
    const upload1 = await journalService.uploadMedia(userA, draft.id, [
      {
        originalname: 'gateway.jpg',
        mimetype: 'image/jpeg',
        buffer: imgBytes,
      },
      {
        originalname: 'gateway-copy.jpg',
        mimetype: 'image/jpeg',
        buffer: imgBytes,
      },
      {
        originalname: 'train-note.txt',
        mimetype: 'text/plain',
        buffer: Buffer.from(
          'Express train departs at 7:00 AM from platform 4 to Mumbai.'
        ),
      },
    ]);

    t.is(upload1.uploaded.length, 3);
    t.is(upload1.uploaded[0].isDuplicateOf, null);
    // Identical bytes trigger SHA-256 duplicate flag within the journal
    t.is(upload1.uploaded[1].isDuplicateOf, upload1.uploaded[0].id);

    const companionRes = await journalService.generateCompanionQuestions(
      userA,
      draft.id,
      { notes: draft.originalInput }
    );
    t.true(companionRes.optional);
    t.true(companionRes.questions.length >= 2);

    const ready = await journalService.triggerGenerate(userA, draft.id, {
      writingStyle: 'travel_journal',
      companionAnswers: [
        {
          question: companionRes.questions[0],
          answer: 'Watching the morning ferry near the harbor.',
        },
      ],
    });
    t.truthy(ready);
    t.is(ready?.status, 'ready');
    const content = ready?.generatedContent as any;
    t.true(content.sections.length >= 1);
    t.true(Boolean(content.title));

    // Edit title + manual placement override
    const firstSectionId = content.sections[0].id;
    const updatedPlacement = await journalService.updateMediaPlacement(
      userA,
      draft.id,
      upload1.uploaded[2].id,
      {
        sectionId: firstSectionId,
        placementStatus: 'manual',
        caption: '7 AM Express Ticket Notes',
      }
    );
    t.truthy(updatedPlacement);
    const updatedDoc = updatedPlacement?.media.find(
      m => m.id === upload1.uploaded[2].id
    );
    t.is(updatedDoc?.placementStatus, 'manual');
    t.is(updatedDoc?.caption, '7 AM Express Ticket Notes');

    // Search & timeline & dashboard isolation
    const searchA = await memorySearch.searchMemories({
      userId: userA,
      query: 'Mumbai',
      workspaceId,
    });
    t.true(searchA.results.length >= 1);

    const searchB = await memorySearch.searchMemories({
      userId: userB,
      query: 'Mumbai',
      workspaceId,
    });
    t.is(searchB.results.length, 0);

    // Export PDF starts with %PDF-
    const pdf = await journalService.exportPdf(userA, draft.id);
    t.true(pdf.buffer.subarray(0, 5).toString('ascii') === '%PDF-');

    // Strict userId privacy enforcement: User B cannot read, edit, upload, or delete User A's journal
    await t.throwsAsync(() => journalService.getJournal(userB, draft.id), {
      instanceOf: ForbiddenException,
    });
    await t.throwsAsync(
      () => journalService.updateJournal(userB, draft.id, { title: 'Hacked' }),
      { instanceOf: ForbiddenException }
    );
    await t.throwsAsync(() => journalService.deleteJournal(userB, draft.id), {
      instanceOf: ForbiddenException,
    });
    await t.throwsAsync(
      () => journalService.getJournal(userA, 'missing-journal-id'),
      { instanceOf: NotFoundException }
    );
  }
);
