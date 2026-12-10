import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

import { BaseModel } from './base';

@Injectable()
export class IdeaGardenModel extends BaseModel {
  get client() {
    return this.db;
  }

  async getState(workspaceId: string, userId: string, docId: string) {
    return await this.db.ideaGardenState.findUnique({
      where: {
        workspaceId_userId_docId: {
          workspaceId,
          userId,
          docId,
        },
      },
    });
  }

  async upsertState(data: {
    workspaceId: string;
    userId: string;
    docId: string;
    organizationMode?: string;
    discoveryEnabled?: boolean;
    evolutionOverlayEnabled?: boolean;
    clusters?: Prisma.InputJsonValue;
    evolutionChains?: Prisma.InputJsonValue;
    excludedNodeIds?: Prisma.InputJsonValue;
    lockedNodeIds?: Prisma.InputJsonValue;
    rejectedConnectionKeys?: Prisma.InputJsonValue;
    manualClusterOverrides?: Prisma.InputJsonValue;
  }) {
    const { workspaceId, userId, docId, ...rest } = data;
    return await this.db.ideaGardenState.upsert({
      where: {
        workspaceId_userId_docId: {
          workspaceId,
          userId,
          docId,
        },
      },
      create: {
        workspaceId,
        userId,
        docId,
        ...rest,
      },
      update: rest,
    });
  }

  async getNodeEmbeddings(workspaceId: string, docId: string) {
    return await this.db.ideaGardenNodeEmbedding.findMany({
      where: { workspaceId, docId },
    });
  }

  async upsertNodeEmbedding(data: {
    workspaceId: string;
    docId: string;
    nodeId: string;
    nodeKind: string;
    contentHash: string;
    textPreview: string;
    tags: Prisma.InputJsonValue;
    sourceCreatedAt?: Date | null;
    embeddingJson: Prisma.InputJsonValue;
  }) {
    const { workspaceId, docId, nodeId, ...rest } = data;
    return await this.db.ideaGardenNodeEmbedding.upsert({
      where: {
        workspaceId_docId_nodeId: {
          workspaceId,
          docId,
          nodeId,
        },
      },
      create: {
        workspaceId,
        docId,
        nodeId,
        ...rest,
      },
      update: rest,
    });
  }

  async listSuggestions(workspaceId: string, userId: string, docId: string) {
    return await this.db.ideaGardenSuggestion.findMany({
      where: { workspaceId, userId, docId },
      orderBy: [{ strength: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async createSuggestion(data: {
    workspaceId: string;
    userId: string;
    docId: string;
    category: string;
    suggestionKind: string;
    sourceNodeId?: string | null;
    targetNodeId?: string | null;
    relatedNodeIds: Prisma.InputJsonValue;
    title: string;
    explanation: string;
    whySuggested: string;
    strength: number;
    tier: string;
    relationshipType: string;
    isCrossCluster: boolean;
    status?: string;
  }) {
    return await this.db.ideaGardenSuggestion.create({ data });
  }

  async respondSuggestion(
    id: string,
    workspaceId: string,
    userId: string,
    status: string,
    connectorElementId?: string | null
  ) {
    return await this.db.ideaGardenSuggestion.updateMany({
      where: { id, workspaceId, userId },
      data: {
        status,
        ...(connectorElementId !== undefined ? { connectorElementId } : {}),
      },
    });
  }

  async saveOrganizationRun(data: {
    workspaceId: string;
    userId: string;
    docId: string;
    trigger: string;
    positionsBefore: Prisma.InputJsonValue;
    clustersBefore: Prisma.InputJsonValue;
  }) {
    return await this.db.ideaGardenOrganizationRun.create({ data });
  }

  async getLatestUndoableRun(
    workspaceId: string,
    userId: string,
    docId: string
  ) {
    return await this.db.ideaGardenOrganizationRun.findFirst({
      where: { workspaceId, userId, docId, undone: false },
      orderBy: { createdAt: 'desc' },
    });
  }

  async markRunUndone(id: string) {
    return await this.db.ideaGardenOrganizationRun.update({
      where: { id },
      data: { undone: true },
    });
  }
}
