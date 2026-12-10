import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

import { BaseModel } from './base';

@Injectable()
export class JournalModel extends BaseModel {
  get client() {
    return this.db;
  }

  async createJournal(data: {
    userId: string;
    workspaceId: string;
    title?: string;
    description?: string;
    journalDate?: Date | null;
    endDate?: Date | null;
    location?: string | null;
    writingStyle?: string;
    chapterTitle?: string | null;
    originalInput?: string;
    tags?: Prisma.InputJsonValue;
    generatedContent?: Prisma.InputJsonValue;
    status?: string;
  }) {
    return await this.db.journal.create({
      data,
      include: {
        events: { orderBy: { eventOrder: 'asc' } },
        media: { orderBy: { positionOrder: 'asc' } },
      },
    });
  }

  async listUserJournals(
    userId: string,
    workspaceId?: string,
    filters?: {
      status?: string;
      location?: string;
      writingStyle?: string;
      fromDate?: Date;
      toDate?: Date;
    }
  ) {
    return await this.db.journal.findMany({
      where: {
        userId,
        ...(workspaceId ? { workspaceId } : {}),
        ...(filters?.status ? { status: filters.status } : {}),
        ...(filters?.writingStyle
          ? { writingStyle: filters.writingStyle }
          : {}),
        ...(filters?.location
          ? { location: { contains: filters.location, mode: 'insensitive' } }
          : {}),
        ...(filters?.fromDate || filters?.toDate
          ? {
              journalDate: {
                ...(filters.fromDate ? { gte: filters.fromDate } : {}),
                ...(filters.toDate ? { lte: filters.toDate } : {}),
              },
            }
          : {}),
      },
      include: {
        media: { orderBy: { positionOrder: 'asc' } },
        events: { orderBy: { eventOrder: 'asc' } },
      },
      orderBy: [{ journalDate: 'desc' }, { updatedAt: 'desc' }],
    });
  }

  async getUserJournal(userId: string, journalId: string) {
    return await this.db.journal.findFirst({
      where: { id: journalId, userId },
      include: {
        events: { orderBy: { eventOrder: 'asc' } },
        media: { orderBy: { positionOrder: 'asc' } },
        memories: { orderBy: { createdAt: 'desc' } },
      },
    });
  }

  async updateUserJournal(
    userId: string,
    journalId: string,
    data: {
      title?: string;
      description?: string;
      journalDate?: Date | null;
      endDate?: Date | null;
      location?: string | null;
      writingStyle?: string;
      coverMediaId?: string | null;
      chapterTitle?: string | null;
      tags?: Prisma.InputJsonValue;
      generatedContent?: Prisma.InputJsonValue;
      originalInput?: string;
      companionNotes?: Prisma.InputJsonValue;
      status?: string;
      processingStage?: string | null;
      error?: string | null;
    }
  ) {
    const existing = await this.db.journal.findFirst({
      where: { id: journalId, userId },
      select: { id: true },
    });
    if (!existing) return null;

    return await this.db.journal.update({
      where: { id: existing.id },
      data,
      include: {
        events: { orderBy: { eventOrder: 'asc' } },
        media: { orderBy: { positionOrder: 'asc' } },
        memories: { orderBy: { createdAt: 'desc' } },
      },
    });
  }

  async deleteUserJournal(userId: string, journalId: string) {
    return await this.db.journal.deleteMany({
      where: { id: journalId, userId },
    });
  }

  async replaceJournalEvents(
    userId: string,
    journalId: string,
    events: Array<{
      id?: string;
      title: string;
      description: string;
      eventDate?: Date | null;
      timeLabel?: string | null;
      location?: string | null;
      peopleMentioned?: Prisma.InputJsonValue;
      uncertainTiming?: boolean;
      eventOrder: number;
      eventType: string;
    }>
  ) {
    await this.db.journalEvent.deleteMany({
      where: { journalId, userId },
    });
    if (events.length === 0) return [];
    const created = [];
    for (const ev of events) {
      created.push(
        await this.db.journalEvent.create({
          data: {
            ...ev,
            journalId,
            userId,
          },
        })
      );
    }
    return created;
  }

  async createJournalMedia(data: {
    id?: string;
    journalId: string;
    userId: string;
    blobKey: string;
    fileUrl: string;
    mimeType: string;
    fileType: string;
    fileSize: number;
    originalFilename: string;
    contentHash: string;
    isDuplicateOf?: string | null;
    extractedText?: string | null;
    imageDescription?: string | null;
    transcript?: string | null;
    timestamp?: Date | null;
    exifMetadata?: Prisma.InputJsonValue;
    placementMode?: string;
    placementConfidence?: number;
    placementStatus?: string;
    caption?: string | null;
    positionOrder?: number;
  }) {
    return await this.db.journalMedia.create({ data });
  }

  async findDuplicateMediaInJournal(
    userId: string,
    journalId: string,
    contentHash: string
  ) {
    return await this.db.journalMedia.findFirst({
      where: { userId, journalId, contentHash },
      orderBy: { createdAt: 'asc' },
    });
  }

  async getUserMedia(userId: string, journalId: string, mediaId: string) {
    return await this.db.journalMedia.findFirst({
      where: { id: mediaId, journalId, userId },
    });
  }

  async updateUserMedia(
    userId: string,
    journalId: string,
    mediaId: string,
    data: {
      eventId?: string | null;
      sectionId?: string | null;
      placementMode?: string;
      placementConfidence?: number;
      placementStatus?: string;
      caption?: string | null;
      positionOrder?: number;
      extractedText?: string | null;
      imageDescription?: string | null;
      transcript?: string | null;
    }
  ) {
    const existing = await this.db.journalMedia.findFirst({
      where: { id: mediaId, journalId, userId },
      select: { id: true },
    });
    if (!existing) return null;

    return await this.db.journalMedia.update({
      where: { id: existing.id },
      data,
    });
  }

  async deleteUserMedia(userId: string, journalId: string, mediaId: string) {
    const existing = await this.db.journalMedia.findFirst({
      where: { id: mediaId, journalId, userId },
    });
    if (!existing) return null;
    await this.db.journalMedia.delete({ where: { id: existing.id } });
    return existing;
  }

  async replaceJournalMemories(
    userId: string,
    workspaceId: string,
    journalId: string,
    entries: Array<{
      id?: string;
      memoryType: string;
      eventDate?: Date | null;
      location?: string | null;
      content: string;
      metadata: Prisma.InputJsonValue;
      embedding?: number[] | null;
    }>
  ) {
    await this.db.journalMemory.deleteMany({
      where: { journalId, userId },
    });
    for (const item of entries) {
      const row = await this.db.journalMemory.create({
        data: {
          ...(item.id ? { id: item.id } : {}),
          userId,
          workspaceId,
          journalId,
          memoryType: item.memoryType,
          eventDate: item.eventDate ?? null,
          location: item.location ?? null,
          content: item.content,
          metadata: item.metadata,
        },
      });
      if (item.embedding && item.embedding.length === 1024) {
        const vectorLiteral = `[${item.embedding.map(n => (Number.isFinite(n) ? n : 0)).join(',')}]`;
        await this.db.$executeRaw`
          UPDATE "journal_memories"
          SET "embedding" = ${vectorLiteral}::vector(1024)
          WHERE "id" = ${row.id} AND "user_id" = ${userId}
        `;
      }
    }
  }

  async searchMemoriesByVector(
    userId: string,
    workspaceId: string | undefined,
    queryVec: number[],
    limit = 20
  ): Promise<Array<{ id: string; journalId: string; similarity: number }>> {
    if (queryVec.length !== 1024) return [];
    const vectorLiteral = `[${queryVec.map(n => (Number.isFinite(n) ? n : 0)).join(',')}]`;
    if (workspaceId) {
      return await this.db.$queryRaw<
        Array<{ id: string; journalId: string; similarity: number }>
      >`
        SELECT
          "id",
          "journal_id" AS "journalId",
          1 - ("embedding" <=> ${vectorLiteral}::vector(1024)) AS "similarity"
        FROM "journal_memories"
        WHERE "user_id" = ${userId}
          AND "workspace_id" = ${workspaceId}
          AND "embedding" IS NOT NULL
        ORDER BY "embedding" <=> ${vectorLiteral}::vector(1024)
        LIMIT ${limit}
      `;
    }
    return await this.db.$queryRaw<
      Array<{ id: string; journalId: string; similarity: number }>
    >`
      SELECT
        "id",
        "journal_id" AS "journalId",
        1 - ("embedding" <=> ${vectorLiteral}::vector(1024)) AS "similarity"
      FROM "journal_memories"
      WHERE "user_id" = ${userId}
        AND "embedding" IS NOT NULL
      ORDER BY "embedding" <=> ${vectorLiteral}::vector(1024)
      LIMIT ${limit}
    `;
  }
}
