import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

import { BaseModel } from './base';

@Injectable()
export class WritingDnaModel extends BaseModel {
  get client() {
    return this.db;
  }

  async getPreference(userId: string) {
    return await this.db.writingDnaPreference.findUnique({
      where: { userId },
    });
  }

  async upsertPreference(
    userId: string,
    data: {
      personalizationEnabled?: boolean;
      learningEnabled?: boolean;
      consistencyCheckEnabled?: boolean;
      manualContextKey?: string | null;
      minSamplesThreshold?: number;
      minWordsThreshold?: number;
      featureConfig?: Prisma.InputJsonValue;
      excludedDocIds?: Prisma.InputJsonValue;
    }
  ) {
    return await this.db.writingDnaPreference.upsert({
      where: { userId },
      create: {
        userId,
        personalizationEnabled: data.personalizationEnabled ?? true,
        learningEnabled: data.learningEnabled ?? true,
        consistencyCheckEnabled: data.consistencyCheckEnabled ?? false,
        manualContextKey: data.manualContextKey ?? null,
        minSamplesThreshold: data.minSamplesThreshold ?? 3,
        minWordsThreshold: data.minWordsThreshold ?? 250,
        featureConfig: data.featureConfig ?? {},
        excludedDocIds: data.excludedDocIds ?? [],
      },
      update: data,
    });
  }

  async listProfiles(userId: string) {
    return await this.db.writingDnaProfile.findMany({
      where: { userId },
      orderBy: [
        { isCustom: 'asc' },
        { sampleCount: 'desc' },
        { updatedAt: 'desc' },
      ],
    });
  }

  async getProfile(userId: string, contextKey: string) {
    return await this.db.writingDnaProfile.findUnique({
      where: {
        userId_contextKey: { userId, contextKey },
      },
    });
  }

  async upsertProfile(
    userId: string,
    contextKey: string,
    data: {
      label: string;
      isCustom?: boolean;
      version?: number;
      confidence?: number;
      sampleCount?: number;
      wordCount?: number;
      vocabularyDna?: Prisma.InputJsonValue;
      grammarDna?: Prisma.InputJsonValue;
      structureDna?: Prisma.InputJsonValue;
      toneDna?: Prisma.InputJsonValue;
      explanationDna?: Prisma.InputJsonValue;
      expressionDna?: Prisma.InputJsonValue;
      manualOverrides?: Prisma.InputJsonValue;
    }
  ) {
    return await this.db.writingDnaProfile.upsert({
      where: {
        userId_contextKey: { userId, contextKey },
      },
      create: {
        userId,
        contextKey,
        label: data.label,
        isCustom: data.isCustom ?? false,
        version: data.version ?? 1,
        confidence: data.confidence ?? 0,
        sampleCount: data.sampleCount ?? 0,
        wordCount: data.wordCount ?? 0,
        vocabularyDna: data.vocabularyDna ?? {},
        grammarDna: data.grammarDna ?? {},
        structureDna: data.structureDna ?? {},
        toneDna: data.toneDna ?? {},
        explanationDna: data.explanationDna ?? {},
        expressionDna: data.expressionDna ?? {},
        manualOverrides: data.manualOverrides ?? {},
      },
      update: data,
    });
  }

  async deleteProfile(userId: string, contextKey: string) {
    return await this.db.writingDnaProfile.deleteMany({
      where: { userId, contextKey },
    });
  }

  async deleteAllUserProfilesAndSamples(userId: string, contextKey?: string) {
    if (contextKey) {
      await this.db.writingDnaSample.deleteMany({
        where: { userId, contextKey },
      });
      await this.db.writingDnaSnapshot.deleteMany({
        where: { userId, contextKey },
      });
      await this.db.writingDnaProfile.deleteMany({
        where: { userId, contextKey },
      });
      return;
    }

    await this.db.writingDnaSample.deleteMany({ where: { userId } });
    await this.db.writingDnaSnapshot.deleteMany({ where: { userId } });
    await this.db.writingDnaProfile.deleteMany({ where: { userId } });
  }

  async listSamples(userId: string, contextKey?: string, limit = 50) {
    return await this.db.writingDnaSample.findMany({
      where: {
        userId,
        ...(contextKey ? { contextKey } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  async findSampleByHash(userId: string, contentHash: string) {
    return await this.db.writingDnaSample.findUnique({
      where: { userId_contentHash: { userId, contentHash } },
    });
  }

  async createSample(data: {
    userId: string;
    workspaceId?: string | null;
    docId?: string | null;
    contextKey: string;
    sourceType: string;
    contentHash: string;
    wordCount: number;
    excerpt: string;
    extractedSignals: Prisma.InputJsonValue;
    provenanceStatus: string;
    included: boolean;
  }) {
    return await this.db.writingDnaSample.upsert({
      where: {
        userId_contentHash: {
          userId: data.userId,
          contentHash: data.contentHash,
        },
      },
      create: data,
      update: {
        provenanceStatus: data.provenanceStatus,
        included: data.included,
        extractedSignals: data.extractedSignals,
      },
    });
  }

  async deleteSample(userId: string, sampleId: string) {
    return await this.db.writingDnaSample.deleteMany({
      where: { id: sampleId, userId },
    });
  }

  async createSnapshot(data: {
    userId: string;
    profileId: string;
    contextKey: string;
    version: number;
    snapshotData: Prisma.InputJsonValue;
    evolutionDelta: Prisma.InputJsonValue;
  }) {
    return await this.db.writingDnaSnapshot.create({ data });
  }

  async listSnapshots(userId: string, contextKey?: string, limit = 25) {
    return await this.db.writingDnaSnapshot.findMany({
      where: {
        userId,
        ...(contextKey ? { contextKey } : {}),
      },
      orderBy: [{ version: 'desc' }, { createdAt: 'desc' }],
      take: limit,
    });
  }

  async recordFingerprint(data: {
    userId: string;
    docId?: string | null;
    contentHash: string;
    sourceFeature: string;
    expiresAt: Date;
  }) {
    return await this.db.writingDnaGeneratedFingerprint.upsert({
      where: {
        userId_contentHash: {
          userId: data.userId,
          contentHash: data.contentHash,
        },
      },
      create: data,
      update: {
        expiresAt: data.expiresAt,
        sourceFeature: data.sourceFeature,
      },
    });
  }

  async findMatchingFingerprints(userId: string, hashes: string[]) {
    if (hashes.length === 0) return [];
    return await this.db.writingDnaGeneratedFingerprint.findMany({
      where: {
        userId,
        contentHash: { in: hashes },
        expiresAt: { gt: new Date() },
      },
    });
  }
}
