import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

import { BadRequest } from '../../../base';
import { PermissionAccess } from '../../../core/permission';
import { Models } from '../../../models';
import {
  AnalyzeIdeaGardenSchema,
  DiscoverIdeaGardenSchema,
  RespondSuggestionSchema,
  SaveOrganizationRunSchema,
  UpdateIdeaGardenStateSchema,
} from '../schemas/idea-garden.schema';
import { IdeaGardenAiService } from './idea-garden-ai.service';

@Injectable()
export class IdeaGardenService {
  constructor(
    private readonly models: Models,
    private readonly ac: PermissionAccess,
    private readonly aiService: IdeaGardenAiService
  ) {}

  private async assertDocRead(
    userId: string,
    workspaceId: string,
    docId: string
  ) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .doc(docId)
      .assert('Doc.Read');
  }

  private async assertDocUpdate(
    userId: string,
    workspaceId: string,
    docId: string
  ) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .doc(docId)
      .assert('Doc.Update');
  }

  async getCanvasState(userId: string, workspaceId: string, docId: string) {
    await this.assertDocRead(userId, workspaceId, docId);

    const [state, suggestions, latestUndoRun, embeddings] = await Promise.all([
      this.models.ideaGarden.getState(workspaceId, userId, docId),
      this.models.ideaGarden.listSuggestions(workspaceId, userId, docId),
      this.models.ideaGarden.getLatestUndoableRun(workspaceId, userId, docId),
      this.models.ideaGarden.getNodeEmbeddings(workspaceId, docId),
    ]);

    return {
      state: state ?? {
        workspaceId,
        userId,
        docId,
        organizationMode: 'manual',
        discoveryEnabled: false,
        evolutionOverlayEnabled: false,
        clusters: [],
        evolutionChains: [],
        excludedNodeIds: [],
        lockedNodeIds: [],
        rejectedConnectionKeys: [],
        manualClusterOverrides: {},
      },
      suggestions,
      canUndo: Boolean(latestUndoRun),
      cachedEmbeddingHashes: Object.fromEntries(
        embeddings.map(e => [e.nodeId, e.contentHash])
      ),
      aiAvailable: this.aiService.hasApiKey(),
    };
  }

  async updateCanvasState(
    userId: string,
    workspaceId: string,
    docId: string,
    rawBody: unknown
  ) {
    await this.assertDocUpdate(userId, workspaceId, docId);
    const parsed = UpdateIdeaGardenStateSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid Idea Garden state payload.'
      );
    }

    const d = parsed.data;
    return await this.models.ideaGarden.upsertState({
      workspaceId,
      userId,
      docId,
      ...(d.organizationMode !== undefined
        ? { organizationMode: d.organizationMode }
        : {}),
      ...(d.discoveryEnabled !== undefined
        ? { discoveryEnabled: d.discoveryEnabled }
        : {}),
      ...(d.evolutionOverlayEnabled !== undefined
        ? { evolutionOverlayEnabled: d.evolutionOverlayEnabled }
        : {}),
      ...(d.clusters !== undefined
        ? { clusters: d.clusters as Prisma.InputJsonValue }
        : {}),
      ...(d.evolutionChains !== undefined
        ? { evolutionChains: d.evolutionChains as Prisma.InputJsonValue }
        : {}),
      ...(d.excludedNodeIds !== undefined
        ? { excludedNodeIds: d.excludedNodeIds as Prisma.InputJsonValue }
        : {}),
      ...(d.lockedNodeIds !== undefined
        ? { lockedNodeIds: d.lockedNodeIds as Prisma.InputJsonValue }
        : {}),
      ...(d.rejectedConnectionKeys !== undefined
        ? {
            rejectedConnectionKeys:
              d.rejectedConnectionKeys as Prisma.InputJsonValue,
          }
        : {}),
      ...(d.manualClusterOverrides !== undefined
        ? {
            manualClusterOverrides:
              d.manualClusterOverrides as Prisma.InputJsonValue,
          }
        : {}),
    });
  }

  async analyzeCanvas(
    userId: string,
    workspaceId: string,
    docId: string,
    rawBody: unknown
  ) {
    await this.assertDocRead(userId, workspaceId, docId);
    const parsed = AnalyzeIdeaGardenSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid analyze request.'
      );
    }

    const input = parsed.data;
    const existingEmbeddings = await this.models.ideaGarden.getNodeEmbeddings(
      workspaceId,
      docId
    );
    const byNodeId = new Map(existingEmbeddings.map(e => [e.nodeId, e]));

    const embeddingsOut: Record<string, number[]> = {};
    let cacheHits = 0;
    let newlyEmbedded = 0;

    if (input.includeEmbeddings) {
      for (const node of input.nodes) {
        const cached = byNodeId.get(node.id);
        const cachedVec = Array.isArray(cached?.embeddingJson)
          ? (cached.embeddingJson as number[])
          : [];
        if (
          cached &&
          cached.contentHash === node.contentHash &&
          cachedVec.length > 0
        ) {
          embeddingsOut[node.id] = cachedVec;
          cacheHits++;
          continue;
        }

        const vec = await this.aiService.embedNodeText(node.fullText);
        if (vec && vec.length > 0) {
          embeddingsOut[node.id] = vec;
          newlyEmbedded++;
          await this.models.ideaGarden.upsertNodeEmbedding({
            workspaceId,
            docId,
            nodeId: node.id,
            nodeKind: node.kind,
            contentHash: node.contentHash,
            textPreview: node.title || node.fullText.slice(0, 240),
            tags: node.tags as Prisma.InputJsonValue,
            sourceCreatedAt: node.createdAt ? new Date(node.createdAt) : null,
            embeddingJson: vec as Prisma.InputJsonValue,
          });
        }
      }
    }

    const synthesis = await this.aiService.synthesizeCanvasIntelligence(input);

    return {
      embeddings: embeddingsOut,
      cacheHits,
      newlyEmbedded,
      aiAvailable: this.aiService.hasApiKey(),
      clusters: synthesis.clusters,
      connections: synthesis.connections,
      evolutions: synthesis.evolutions,
    };
  }

  async discoverPossibilities(
    userId: string,
    workspaceId: string,
    docId: string,
    rawBody: unknown
  ) {
    await this.assertDocRead(userId, workspaceId, docId);
    const parsed = DiscoverIdeaGardenSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid discovery request.'
      );
    }

    const aiItems = await this.aiService.generateDiscoverySuggestions(
      parsed.data
    );
    const saved = [];
    for (const item of aiItems) {
      const created = await this.models.ideaGarden.createSuggestion({
        workspaceId,
        userId,
        docId,
        category: 'discovery',
        suggestionKind: item.kind,
        sourceNodeId: item.relatedNodeIds[0] ?? null,
        targetNodeId: item.relatedNodeIds[1] ?? null,
        relatedNodeIds: item.relatedNodeIds as Prisma.InputJsonValue,
        title: item.title.slice(0, 240),
        explanation: item.description,
        whySuggested: item.whySuggested,
        strength: item.strength,
        tier: item.strength >= 0.65 ? 'strong' : 'exploratory',
        relationshipType: 'synergy',
        isCrossCluster: true,
        status: 'pending',
      });
      saved.push(created);
    }

    return {
      suggestions: saved,
      aiAvailable: this.aiService.hasApiKey(),
    };
  }

  async respondToSuggestion(
    userId: string,
    workspaceId: string,
    docId: string,
    suggestionId: string,
    rawBody: unknown
  ) {
    await this.assertDocUpdate(userId, workspaceId, docId);
    const parsed = RespondSuggestionSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid suggestion action.'
      );
    }

    const statusMap = {
      accept: 'accepted',
      reject: 'rejected',
      dismiss: 'dismissed',
    } as const;

    const updated = await this.models.ideaGarden.respondSuggestion(
      suggestionId,
      workspaceId,
      userId,
      statusMap[parsed.data.action],
      parsed.data.connectorElementId
    );
    if (updated.count === 0) {
      throw new NotFoundException(`Suggestion ${suggestionId} not found.`);
    }

    return { ok: true, status: statusMap[parsed.data.action] };
  }

  async saveOrganizationRun(
    userId: string,
    workspaceId: string,
    docId: string,
    rawBody: unknown
  ) {
    await this.assertDocUpdate(userId, workspaceId, docId);
    const parsed = SaveOrganizationRunSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid organization run snapshot.'
      );
    }

    return await this.models.ideaGarden.saveOrganizationRun({
      workspaceId,
      userId,
      docId,
      trigger: parsed.data.trigger,
      positionsBefore: parsed.data.positionsBefore as Prisma.InputJsonValue,
      clustersBefore: parsed.data.clustersBefore as Prisma.InputJsonValue,
    });
  }

  async undoLatestOrganizationRun(
    userId: string,
    workspaceId: string,
    docId: string
  ) {
    await this.assertDocUpdate(userId, workspaceId, docId);
    const run = await this.models.ideaGarden.getLatestUndoableRun(
      workspaceId,
      userId,
      docId
    );
    if (!run) {
      return { undone: false, run: null };
    }
    await this.models.ideaGarden.markRunUndone(run.id);
    return { undone: true, run };
  }
}
