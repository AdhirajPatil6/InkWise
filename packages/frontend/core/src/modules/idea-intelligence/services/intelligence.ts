import {
  getSurfaceBlock,
  type SurfaceBlockModel,
} from '@blocksuite/affine/blocks/surface';
import { LiveData, Service } from '@toeverything/infra';

import type { WorkspaceServerService } from '../../cloud';
import type { Doc } from '../../doc';
import type { CacheStorage } from '../../storage';
import type { WorkspaceService } from '../../workspace';
import type {
  AutoOrganizeStrategy,
  DiscoveredConnection,
  DiscoverySuggestion,
  ExtractedIdeaNode,
  IdeaBounds,
  IdeaCluster,
  IdeaGardenDocSnapshot,
  IdeaGardenViewMode,
  OrganizationMode,
} from '../types';
import type { IdeaClusteringService } from './clustering';
import { computeClusterGeometry } from './clustering';
import type { IdeaCollisionService } from './collision';
import type { IdeaEmbeddingService } from './embedding';
import type { IdeaEvolutionService } from './evolution';
import {
  type ExternalDocMetaEntry,
  type IdeaExtractorService,
} from './extractor';
import type { IdeaLayoutService } from './layout';
import type { IdeaDiscoveryService } from './serendipity';
import { makeConnectionPairKey } from './serendipity';

function createEmptySnapshot(docId: string): IdeaGardenDocSnapshot {
  return {
    docId,
    mode: 'manual',
    activeView: 'galaxy',
    organizeStrategy: 'balanced',
    focusedClusterId: null,
    collapsedFocusBranchIds: [],
    favoriteNodeIds: [],
    searchQuery: '',
    discoveryEnabled: false,
    evolutionOverlayEnabled: false,
    showConnectionWires: true,
    isAnalyzing: false,
    aiAvailable: false,
    lastError: null,
    nodes: [],
    clusters: [],
    unclusteredNodeIds: [],
    connections: [],
    evolutionChains: [],
    discoverySuggestions: [],
    excludedNodeIds: [],
    lockedNodeIds: [],
    rejectedConnectionKeys: [],
    manualClusterOverrides: {},
    canUndo: false,
    selectedClusterId: null,
    selectedNodeId: null,
  };
}

interface PersistedLocalState {
  mode: OrganizationMode;
  activeView?: IdeaGardenViewMode;
  organizeStrategy?: AutoOrganizeStrategy;
  focusedClusterId?: string | null;
  collapsedFocusBranchIds?: string[];
  favoriteNodeIds?: string[];
  discoveryEnabled: boolean;
  evolutionOverlayEnabled: boolean;
  showConnectionWires?: boolean;
  clusters: IdeaCluster[];
  evolutionChains: IdeaGardenDocSnapshot['evolutionChains'];
  connections: DiscoveredConnection[];
  discoverySuggestions: DiscoverySuggestion[];
  excludedNodeIds: string[];
  lockedNodeIds: string[];
  rejectedConnectionKeys: string[];
  manualClusterOverrides: Record<string, string>;
  collapsedOffsets?: Record<string, Record<string, { dx: number; dy: number }>>;
}

export class IdeaIntelligenceService extends Service {
  private readonly docSnapshots = new Map<
    string,
    LiveData<IdeaGardenDocSnapshot>
  >();
  private readonly collapsedMemberOffsets = new Map<
    string,
    Map<string, { dx: number; dy: number }>
  >();
  private readonly animatingDocs = new Set<string>();
  private readonly debounceTimers = new Map<
    string,
    ReturnType<typeof setTimeout>
  >();
  private readonly lastAnalyzedHashes = new Map<string, string>();

  constructor(
    private readonly workspaceService: WorkspaceService,
    private readonly workspaceServerService: WorkspaceServerService,
    private readonly cacheStorage: CacheStorage,
    private readonly extractor: IdeaExtractorService,
    private readonly embeddingService: IdeaEmbeddingService,
    private readonly clusteringService: IdeaClusteringService,
    private readonly layoutService: IdeaLayoutService,
    private readonly discoveryService: IdeaDiscoveryService,
    private readonly evolutionService: IdeaEvolutionService,
    private readonly collisionService?: IdeaCollisionService
  ) {
    super();
    void this.collisionService;
  }

  private get workspaceId() {
    return this.workspaceService.workspace.id;
  }

  private get server() {
    return this.workspaceServerService.server;
  }

  private get isCloudWorkspace() {
    return (
      this.workspaceService.workspace.flavour !== 'local' &&
      Boolean(this.server)
    );
  }

  getSnapshot$(docId: string): LiveData<IdeaGardenDocSnapshot> {
    let live$ = this.docSnapshots.get(docId);
    if (!live$) {
      live$ = new LiveData<IdeaGardenDocSnapshot>(createEmptySnapshot(docId));
      this.docSnapshots.set(docId, live$);
    }
    return live$;
  }

  private updateSnapshot(
    docId: string,
    updater: (prev: IdeaGardenDocSnapshot) => IdeaGardenDocSnapshot
  ): IdeaGardenDocSnapshot {
    const live$ = this.getSnapshot$(docId);
    const next = updater(live$.value);
    live$.next(next);
    return next;
  }

  private localCacheKey(docId: string) {
    return `idea-garden:state:${this.workspaceId}:${docId}`;
  }

  async initializeDoc(doc: Doc): Promise<void> {
    const docId = doc.id;
    // Load local cache immediately for instant rendering
    const cached = await this.cacheStorage
      .get<PersistedLocalState>(this.localCacheKey(docId))
      .catch(() => null);

    if (cached) {
      if (cached.collapsedOffsets) {
        const map = new Map<string, { dx: number; dy: number }>();
        for (const offsets of Object.values(cached.collapsedOffsets)) {
          for (const [nid, delta] of Object.entries(offsets)) {
            map.set(nid, delta);
          }
        }
        this.collapsedMemberOffsets.set(docId, map);
      }
      this.updateSnapshot(docId, prev => ({
        ...prev,
        mode: cached.mode ?? 'manual',
        activeView: cached.activeView ?? 'galaxy',
        organizeStrategy: cached.organizeStrategy ?? 'balanced',
        focusedClusterId: cached.focusedClusterId ?? null,
        collapsedFocusBranchIds: cached.collapsedFocusBranchIds ?? [],
        favoriteNodeIds: cached.favoriteNodeIds ?? [],
        discoveryEnabled: cached.discoveryEnabled ?? false,
        evolutionOverlayEnabled: cached.evolutionOverlayEnabled ?? false,
        showConnectionWires: cached.showConnectionWires ?? true,
        clusters: cached.clusters ?? [],
        evolutionChains: cached.evolutionChains ?? [],
        connections: cached.connections ?? [],
        discoverySuggestions: cached.discoverySuggestions ?? [],
        excludedNodeIds: cached.excludedNodeIds ?? [],
        lockedNodeIds: cached.lockedNodeIds ?? [],
        rejectedConnectionKeys: cached.rejectedConnectionKeys ?? [],
        manualClusterOverrides: cached.manualClusterOverrides ?? {},
        canUndo: this.layoutService.hasUndoSnapshot(docId),
      }));
    }

    // Hydrate from server if cloud workspace
    if (this.isCloudWorkspace && this.server) {
      try {
        const res = await this.server.fetch(
          `/api/idea-garden/workspaces/${encodeURIComponent(this.workspaceId)}/docs/${encodeURIComponent(docId)}/state`
        );
        if (res.ok) {
          const payload = (await res.json()) as {
            state?: {
              organizationMode?: OrganizationMode;
              discoveryEnabled?: boolean;
              evolutionOverlayEnabled?: boolean;
              clusters?: IdeaCluster[];
              evolutionChains?: IdeaGardenDocSnapshot['evolutionChains'];
              excludedNodeIds?: string[];
              lockedNodeIds?: string[];
              rejectedConnectionKeys?: string[];
              manualClusterOverrides?: Record<string, string>;
            };
            suggestions?: Array<{
              id: string;
              category: string;
              suggestionKind: DiscoverySuggestion['kind'];
              sourceNodeId?: string | null;
              targetNodeId?: string | null;
              relatedNodeIds?: string[];
              title: string;
              explanation: string;
              whySuggested: string;
              strength: number;
              tier: 'strong' | 'exploratory';
              relationshipType: DiscoveredConnection['relationshipType'];
              isCrossCluster: boolean;
              status: 'pending' | 'accepted' | 'rejected' | 'dismissed';
              connectorElementId?: string | null;
            }>;
            canUndo?: boolean;
            aiAvailable?: boolean;
          };

          const st = payload.state;
          const discoverySuggs: DiscoverySuggestion[] = (
            payload.suggestions ?? []
          )
            .filter(s => s.category === 'discovery' && s.status !== 'dismissed')
            .map(s => ({
              id: s.id,
              kind: s.suggestionKind,
              title: s.title,
              description: s.explanation,
              whySuggested: s.whySuggested,
              relatedNodeIds: s.relatedNodeIds ?? [],
              strength: s.strength,
              status:
                s.status === 'accepted'
                  ? 'accepted'
                  : s.status === 'rejected'
                    ? 'dismissed'
                    : 'pending',
            }));

          this.updateSnapshot(docId, prev => ({
            ...prev,
            mode: st?.organizationMode ?? prev.mode,
            discoveryEnabled: st?.discoveryEnabled ?? prev.discoveryEnabled,
            evolutionOverlayEnabled:
              st?.evolutionOverlayEnabled ?? prev.evolutionOverlayEnabled,
            clusters:
              Array.isArray(st?.clusters) && st.clusters.length > 0
                ? st.clusters
                : prev.clusters,
            evolutionChains:
              Array.isArray(st?.evolutionChains) &&
              st.evolutionChains.length > 0
                ? st.evolutionChains
                : prev.evolutionChains,
            excludedNodeIds: st?.excludedNodeIds ?? prev.excludedNodeIds,
            lockedNodeIds: st?.lockedNodeIds ?? prev.lockedNodeIds,
            rejectedConnectionKeys:
              st?.rejectedConnectionKeys ?? prev.rejectedConnectionKeys,
            manualClusterOverrides:
              st?.manualClusterOverrides ?? prev.manualClusterOverrides,
            discoverySuggestions:
              discoverySuggs.length > 0
                ? discoverySuggs
                : prev.discoverySuggestions,
            canUndo: Boolean(payload.canUndo) || prev.canUndo,
            aiAvailable: Boolean(payload.aiAvailable),
          }));
        }
      } catch {
        // Offline / local fallback remains active seamlessly
      }
    }

    this.refreshNodesFromDoc(doc);
    this.applyConnectorWireVisibility(
      doc,
      this.getSnapshot$(docId).value.showConnectionWires
    );
  }

  applyConnectorWireVisibility(doc: Doc, showWires: boolean): void {
    try {
      const surface = getSurfaceBlock(
        doc.blockSuiteDoc
      ) as SurfaceBlockModel | null;
      if (!surface) return;
      const connectors = surface.getElementsByType('connector') as Array<{
        display?: boolean;
      }>;
      for (const conn of connectors) {
        if (conn && conn.display !== showWires) {
          conn.display = showWires;
        }
      }
    } catch {
      // Safe guard if surface is detached or unmounted
    }
  }

  refreshNodesFromDoc(doc: Doc): ExtractedIdeaNode[] {
    const snap = this.getSnapshot$(doc.id).value;
    const docTags = Array.isArray(doc.meta$.value?.tags)
      ? doc.meta$.value.tags.map(String)
      : [];
    const externalDocMeta: Record<string, ExternalDocMetaEntry> = {};
    try {
      const workspaceMeta = doc.blockSuiteDoc.workspace?.meta;
      const docMetas = workspaceMeta?.docMetas ?? [];
      for (const m of docMetas) {
        if (!m?.id) continue;
        externalDocMeta[m.id] = {
          title: m.title,
          tags: Array.isArray(m.tags) ? m.tags.map(String) : undefined,
          createdAt: m.createDate,
          updatedAt: m.updatedDate,
        };
      }
    } catch {
      // Optional workspace metadata enrichment
    }

    const nodes = this.extractor.extractNodes(doc.blockSuiteDoc, {
      docTags,
      excludedNodeIds: new Set(snap.excludedNodeIds),
      lockedNodeIds: new Set(snap.lockedNodeIds),
      favoriteNodeIds: new Set(snap.favoriteNodeIds),
      externalDocMeta,
    });

    const nodeById = new Map(nodes.map(n => [n.id, n]));
    const updatedClusters = snap.clusters
      .map(cluster => {
        const survivingIds = cluster.nodeIds.filter(id => nodeById.has(id));
        const members = survivingIds
          .map(id => nodeById.get(id))
          .filter((n): n is ExtractedIdeaNode => Boolean(n));
        if (members.length === 0) return null;
        const geo = computeClusterGeometry(members, cluster.centroid);
        return {
          ...cluster,
          nodeIds: survivingIds,
          secondaryNodeIds: cluster.secondaryNodeIds.filter(id =>
            nodeById.has(id)
          ),
          centroid: geo.centroid,
          bounds: geo.bounds,
        };
      })
      .filter((c): c is IdeaCluster => Boolean(c));

    const clusteredSet = new Set(updatedClusters.flatMap(c => c.nodeIds));
    const unclusteredNodeIds = nodes
      .filter(n => !clusteredSet.has(n.id) && !n.isExcluded)
      .map(n => n.id);

    this.updateSnapshot(doc.id, prev => ({
      ...prev,
      nodes,
      clusters: updatedClusters,
      unclusteredNodeIds,
    }));

    if (!this.getSnapshot$(doc.id).value.showConnectionWires) {
      this.applyConnectorWireVisibility(doc, false);
    }

    return nodes;
  }

  attachAutoWatcher(doc: Doc): () => void {
    const docId = doc.id;
    const store = doc.blockSuiteDoc;
    const surface = getSurfaceBlock(store) as SurfaceBlockModel | null;

    const scheduleCheck = (changedId?: string) => {
      if (this.animatingDocs.has(docId)) return;
      const current = this.getSnapshot$(docId).value;
      this.refreshNodesFromDoc(doc);
      if (current.mode !== 'auto') return;

      const existing = this.debounceTimers.get(docId);
      if (existing) clearTimeout(existing);

      this.debounceTimers.set(
        docId,
        setTimeout(() => {
          this.debounceTimers.delete(docId);
          this.runOrganization(doc, {
            incremental: true,
            trigger: 'auto',
            changedIds: changedId ? new Set([changedId]) : undefined,
          }).catch(() => undefined);
        }, 900)
      );
    };

    const subBlock = store.slots.blockUpdated.subscribe(evt => {
      if (this.animatingDocs.has(docId)) return;
      if (
        evt.type === 'add' ||
        evt.type === 'delete' ||
        evt.type === 'update'
      ) {
        scheduleCheck(evt.id);
      }
    });

    const subAdd = surface?.elementAdded.subscribe(evt => {
      scheduleCheck(evt.id);
    });
    const subUpdate = surface?.elementUpdated.subscribe(evt => {
      if (evt.props && ('text' in evt.props || 'xywh' in evt.props)) {
        scheduleCheck(evt.id);
      }
    });
    const subRemove = surface?.elementRemoved.subscribe(() => {
      scheduleCheck();
    });

    return () => {
      const timer = this.debounceTimers.get(docId);
      if (timer) {
        clearTimeout(timer);
        this.debounceTimers.delete(docId);
      }
      subBlock.unsubscribe();
      subAdd?.unsubscribe();
      subUpdate?.unsubscribe();
      subRemove?.unsubscribe();
      this.layoutService.cancelAnimation(docId);
    };
  }

  private async persistState(doc: Doc): Promise<void> {
    const snap = this.getSnapshot$(doc.id).value;
    const docOffsets = this.collapsedMemberOffsets.get(doc.id);
    const collapsedOffsetsObj: Record<
      string,
      Record<string, { dx: number; dy: number }>
    > = {};
    if (docOffsets && docOffsets.size > 0) {
      collapsedOffsetsObj['all'] = Object.fromEntries(docOffsets.entries());
    }

    const localPayload: PersistedLocalState = {
      mode: snap.mode,
      activeView: snap.activeView,
      organizeStrategy: snap.organizeStrategy,
      focusedClusterId: snap.focusedClusterId,
      collapsedFocusBranchIds: snap.collapsedFocusBranchIds,
      favoriteNodeIds: snap.favoriteNodeIds,
      discoveryEnabled: snap.discoveryEnabled,
      evolutionOverlayEnabled: snap.evolutionOverlayEnabled,
      showConnectionWires: snap.showConnectionWires,
      clusters: snap.clusters,
      evolutionChains: snap.evolutionChains,
      connections: snap.connections,
      discoverySuggestions: snap.discoverySuggestions,
      excludedNodeIds: snap.excludedNodeIds,
      lockedNodeIds: snap.lockedNodeIds,
      rejectedConnectionKeys: snap.rejectedConnectionKeys,
      manualClusterOverrides: snap.manualClusterOverrides,
      collapsedOffsets: collapsedOffsetsObj,
    };

    await this.cacheStorage
      .set(this.localCacheKey(doc.id), localPayload)
      .catch(() => undefined);

    if (this.isCloudWorkspace && this.server) {
      try {
        await this.server.fetch(
          `/api/idea-garden/workspaces/${encodeURIComponent(this.workspaceId)}/docs/${encodeURIComponent(doc.id)}/state`,
          {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              organizationMode: snap.mode,
              discoveryEnabled: snap.discoveryEnabled,
              evolutionOverlayEnabled: snap.evolutionOverlayEnabled,
              clusters: snap.clusters,
              evolutionChains: snap.evolutionChains,
              excludedNodeIds: snap.excludedNodeIds,
              lockedNodeIds: snap.lockedNodeIds,
              rejectedConnectionKeys: snap.rejectedConnectionKeys,
              manualClusterOverrides: snap.manualClusterOverrides,
            }),
          }
        );
      } catch {
        // Silent offline resilience
      }
    }
  }

  async setMode(doc: Doc, mode: OrganizationMode): Promise<void> {
    this.updateSnapshot(doc.id, prev => ({ ...prev, mode }));
    await this.persistState(doc);
    if (mode === 'auto') {
      await this.runOrganization(doc, { incremental: true, trigger: 'auto' });
    }
  }

  async reorganizeAll(
    doc: Doc,
    viewportCenter?: { x: number; y: number }
  ): Promise<void> {
    const strategy = this.getSnapshot$(doc.id).value.organizeStrategy;
    await this.runOrganization(doc, {
      incremental: false,
      trigger: 'reorganize_all',
      viewportCenter,
      strategy,
      force: true,
    });
  }

  async reorganizeWithStrategy(
    doc: Doc,
    strategy: AutoOrganizeStrategy,
    viewportCenter?: { x: number; y: number }
  ): Promise<void> {
    this.updateSnapshot(doc.id, prev => ({
      ...prev,
      organizeStrategy: strategy,
    }));
    await this.runOrganization(doc, {
      incremental: false,
      trigger: 'reorganize_all',
      viewportCenter,
      strategy,
      force: true,
    });
  }

  async runOrganization(
    doc: Doc,
    opts: {
      incremental: boolean;
      trigger: 'auto' | 'reorganize_all';
      changedIds?: Set<string>;
      viewportCenter?: { x: number; y: number };
      strategy?: AutoOrganizeStrategy;
      force?: boolean;
    }
  ): Promise<void> {
    const docId = doc.id;
    const nodes = this.refreshNodesFromDoc(doc);
    if (nodes.length === 0) return;

    const corpusHash = nodes
      .map(
        n =>
          `${n.id}:${n.contentHash}:${n.isExcluded ? 1 : 0}:${n.isLocked ? 1 : 0}`
      )
      .sort()
      .join('|');
    if (
      !opts.force &&
      opts.incremental &&
      this.lastAnalyzedHashes.get(docId) === corpusHash
    ) {
      return;
    }
    this.lastAnalyzedHashes.set(docId, corpusHash);

    const prevSnap = this.getSnapshot$(docId).value;
    this.updateSnapshot(docId, prev => ({
      ...prev,
      isAnalyzing: true,
      lastError: null,
    }));

    try {
      // Save undo snapshot before moving nodes
      const positionsBefore = this.extractor.capturePositionSnapshot(
        doc.blockSuiteDoc,
        nodes.map(n => n.id)
      );
      this.layoutService.pushUndoSnapshot(docId, {
        id: `run-${Date.now()}`,
        timestamp: Date.now(),
        trigger: opts.trigger,
        positions: positionsBefore,
        clusters: prevSnap.clusters,
      });

      if (this.isCloudWorkspace && this.server) {
        void this.server
          .fetch(
            `/api/idea-garden/workspaces/${encodeURIComponent(this.workspaceId)}/docs/${encodeURIComponent(docId)}/runs`,
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                trigger: opts.trigger,
                positionsBefore,
                clustersBefore: prevSnap.clusters,
              }),
            }
          )
          .catch(() => undefined);
      }

      // 1. Embeddings (cloud if connected + uncached, plus local TF-IDF fallback)
      let cloudEmbeddings: Record<string, number[]> | undefined;
      let aiAvailable = false;

      if (this.isCloudWorkspace && this.server) {
        try {
          const embRes = await this.server.fetch(
            `/api/idea-garden/workspaces/${encodeURIComponent(this.workspaceId)}/docs/${encodeURIComponent(docId)}/analyze`,
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                nodes: nodes.map(n => ({
                  id: n.id,
                  kind: n.kind,
                  title: n.title,
                  description: n.description,
                  tags: n.tags,
                  fullText: n.fullText,
                  contentHash: n.contentHash,
                  createdAt: n.createdAt,
                  updatedAt: n.updatedAt,
                })),
                includeEmbeddings: true,
                includeAiSynthesis: false,
              }),
            }
          );
          if (embRes.ok) {
            const data = (await embRes.json()) as {
              embeddings?: Record<string, number[]>;
              aiAvailable?: boolean;
            };
            cloudEmbeddings = data.embeddings;
            aiAvailable = Boolean(data.aiAvailable);
          }
        } catch {
          // Proceed cleanly with local semantic vectors
        }
      }

      const embeddings = await this.embeddingService.resolveEmbeddings(
        docId,
        nodes,
        cloudEmbeddings
      );
      const similarityMatrix = this.embeddingService.buildSimilarityMatrix(
        nodes,
        embeddings
      );

      // 2. Dynamic Clustering
      const { clusters: initialClusters, unclusteredNodeIds } =
        this.clusteringService.clusterIdeas(
          nodes,
          embeddings,
          similarityMatrix,
          {
            previousClusters: prevSnap.clusters,
            manualClusterOverrides: prevSnap.manualClusterOverrides,
            incremental: opts.incremental,
          }
        );

      // 3. Hidden Connection Discovery & Evolution Candidates
      const rejectedSet = new Set(prevSnap.rejectedConnectionKeys);
      let connections = this.discoveryService.detectHiddenConnections(
        nodes,
        initialClusters,
        similarityMatrix,
        rejectedSet,
        prevSnap.connections
      );

      const evoPairs = this.evolutionService.detectEvolutionCandidates(
        nodes,
        similarityMatrix
      );

      // 4. AI Synthesis pass for cluster names/descriptions/insights & link explanations
      let enrichedClusters = initialClusters;
      let evolutionVerdicts: Array<{
        olderNodeId: string;
        newerNodeId: string;
        isEvolution: boolean;
        role?: 'seed' | 'specialization' | 'extension' | 'pivot';
        summary?: string;
      }> = [];

      if (this.isCloudWorkspace && this.server && aiAvailable) {
        try {
          const nodeById = new Map(nodes.map(n => [n.id, n]));
          const synthRes = await this.server.fetch(
            `/api/idea-garden/workspaces/${encodeURIComponent(this.workspaceId)}/docs/${encodeURIComponent(docId)}/analyze`,
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                nodes: nodes.slice(0, 120).map(n => ({
                  id: n.id,
                  kind: n.kind,
                  title: n.title,
                  description: n.description,
                  tags: n.tags,
                  fullText: n.fullText,
                  contentHash: n.contentHash,
                })),
                clusters: initialClusters.map(c => ({
                  id: c.id,
                  nodeIds: c.nodeIds,
                  existingName: c.name,
                  isCustomName: c.isCustomName,
                  nodeTitles: c.nodeIds
                    .map(id => nodeById.get(id)?.title ?? '')
                    .filter(Boolean),
                  nodeExcerpts: c.nodeIds.map(id =>
                    (
                      nodeById.get(id)?.description ||
                      nodeById.get(id)?.fullText ||
                      ''
                    ).slice(0, 220)
                  ),
                })),
                candidatePairs: connections
                  .filter(c => c.status === 'pending')
                  .slice(0, 10)
                  .map(c => ({
                    sourceNodeId: c.sourceNodeId,
                    targetNodeId: c.targetNodeId,
                    sourceTitle: nodeById.get(c.sourceNodeId)?.title ?? '',
                    sourceExcerpt: nodeById.get(c.sourceNodeId)?.fullText ?? '',
                    targetTitle: nodeById.get(c.targetNodeId)?.title ?? '',
                    targetExcerpt: nodeById.get(c.targetNodeId)?.fullText ?? '',
                    similarity: c.strength,
                    isCrossCluster: c.isCrossCluster,
                  })),
                evolutionPairs: evoPairs.slice(0, 10),
                includeEmbeddings: false,
                includeAiSynthesis: true,
              }),
            }
          );

          if (synthRes.ok) {
            const aiData = (await synthRes.json()) as {
              clusters?: Array<{
                clusterId: string;
                name: string;
                description: string;
                unexploredDirections: string[];
              }>;
              connections?: Array<{
                sourceNodeId: string;
                targetNodeId: string;
                strength: number;
                tier: 'strong' | 'exploratory';
                relationshipType: DiscoveredConnection['relationshipType'];
                explanation: string;
              }>;
              evolutions?: typeof evolutionVerdicts;
            };

            const aiClusterMap = new Map(
              (aiData.clusters ?? []).map(c => [c.clusterId, c])
            );
            enrichedClusters = initialClusters.map(c => {
              const aiC = aiClusterMap.get(c.id);
              if (!aiC) return c;
              return {
                ...c,
                name: c.isCustomName ? c.name : aiC.name || c.name,
                description: aiC.description || c.description,
                insights: {
                  ...c.insights,
                  unexploredDirections:
                    aiC.unexploredDirections?.length > 0
                      ? aiC.unexploredDirections
                      : c.insights.unexploredDirections,
                },
              };
            });

            const aiConnMap = new Map(
              (aiData.connections ?? []).map(c => [
                makeConnectionPairKey(c.sourceNodeId, c.targetNodeId),
                c,
              ])
            );
            connections = connections
              .map(conn => {
                const aiConn = aiConnMap.get(conn.pairKey);
                if (!aiConn) return conn;
                return {
                  ...conn,
                  strength: Number(aiConn.strength.toFixed(2)),
                  tier: aiConn.tier,
                  relationshipType: aiConn.relationshipType,
                  explanation: aiConn.explanation,
                };
              })
              .filter(c => c.strength >= 0.3);

            evolutionVerdicts = aiData.evolutions ?? [];
          }
        } catch {
          // Keep offline heuristic synthesis
        }
      }

      const evolutionChains = this.evolutionService.buildEvolutionChains(
        nodes,
        similarityMatrix,
        evolutionVerdicts
      );

      // 5. Deterministic Multi-Strategy Layout, Collision Detection & Smooth Animation
      const activeStrategy =
        opts.strategy ?? prevSnap.organizeStrategy ?? 'balanced';
      const obstacles = this.extractor.extractObstacleBounds(
        doc.blockSuiteDoc,
        new Set(nodes.map(n => n.id))
      );
      const targetPositions = this.layoutService.computeOrganicLayout(
        nodes,
        enrichedClusters,
        similarityMatrix,
        {
          incremental: opts.incremental,
          movedOrAddedIds: opts.changedIds,
          viewportCenter: opts.viewportCenter,
          strategy: activeStrategy,
          obstacles,
        }
      );

      const fromPositions: Record<string, IdeaBounds> = {};
      for (const n of nodes) {
        fromPositions[n.id] = { ...n.xywh };
      }

      // Update cluster geometry for target positions
      const positionedNodes = nodes.map(n => ({
        ...n,
        xywh: targetPositions[n.id] ?? n.xywh,
      }));
      const posNodeMap = new Map(positionedNodes.map(n => [n.id, n]));
      const finalClusters = enrichedClusters.map(c => {
        const members = c.nodeIds
          .map(id => posNodeMap.get(id))
          .filter((n): n is ExtractedIdeaNode => Boolean(n));
        const geo = computeClusterGeometry(members, c.centroid);
        return {
          ...c,
          centroid: geo.centroid,
          bounds: geo.bounds,
        };
      });

      this.animatingDocs.add(docId);
      this.layoutService.animatePositions(
        docId,
        fromPositions,
        targetPositions,
        framePositions => {
          this.extractor.applyNodePositions(doc.blockSuiteDoc, framePositions);
        },
        () => {
          this.animatingDocs.delete(docId);
          this.refreshNodesFromDoc(doc);
        }
      );

      this.updateSnapshot(docId, prev => ({
        ...prev,
        isAnalyzing: false,
        aiAvailable,
        clusters: finalClusters,
        unclusteredNodeIds,
        connections,
        evolutionChains,
        canUndo: this.layoutService.hasUndoSnapshot(docId),
      }));

      await this.persistState(doc);
    } catch (err) {
      this.animatingDocs.delete(docId);
      this.updateSnapshot(docId, prev => ({
        ...prev,
        isAnalyzing: false,
        lastError:
          err instanceof Error
            ? err.message
            : 'Organization failed unexpectedly.',
      }));
    }
  }

  async undoOrganization(doc: Doc): Promise<boolean> {
    const docId = doc.id;
    let snapshot = this.layoutService.popUndoSnapshot(docId);

    if (!snapshot && this.isCloudWorkspace && this.server) {
      try {
        const res = await this.server.fetch(
          `/api/idea-garden/workspaces/${encodeURIComponent(this.workspaceId)}/docs/${encodeURIComponent(docId)}/runs/undo`,
          { method: 'POST' }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            undone: boolean;
            run?: {
              id: string;
              trigger: 'auto' | 'reorganize_all' | 'cluster_move';
              positionsBefore: Record<string, string>;
              clustersBefore: IdeaCluster[];
            } | null;
          };
          if (data.undone && data.run) {
            snapshot = {
              id: data.run.id,
              timestamp: Date.now(),
              trigger: data.run.trigger,
              positions: data.run.positionsBefore,
              clusters: data.run.clustersBefore,
            };
          }
        }
      } catch {
        // ignore
      }
    }

    if (!snapshot) return false;

    const restored = snapshot;
    this.animatingDocs.add(docId);
    this.extractor.applyNodePositions(doc.blockSuiteDoc, restored.positions);
    this.animatingDocs.delete(docId);

    this.updateSnapshot(docId, prev => ({
      ...prev,
      clusters: restored.clusters,
      canUndo: this.layoutService.hasUndoSnapshot(docId),
    }));
    this.refreshNodesFromDoc(doc);
    await this.persistState(doc);
    return true;
  }

  async renameCluster(
    doc: Doc,
    clusterId: string,
    nextName: string
  ): Promise<void> {
    const trimmed = nextName.trim();
    if (!trimmed) return;
    this.updateSnapshot(doc.id, prev => ({
      ...prev,
      clusters: prev.clusters.map(c =>
        c.id === clusterId ? { ...c, name: trimmed, isCustomName: true } : c
      ),
    }));
    await this.persistState(doc);
  }

  async toggleCollapseCluster(doc: Doc, clusterId: string): Promise<void> {
    const docId = doc.id;
    const snap = this.getSnapshot$(docId).value;
    const cluster = snap.clusters.find(c => c.id === clusterId);
    if (!cluster) return;

    const nodes = this.refreshNodesFromDoc(doc);
    const nodeById = new Map(nodes.map(n => [n.id, n]));
    let offsetMap = this.collapsedMemberOffsets.get(docId);
    if (!offsetMap) {
      offsetMap = new Map();
      this.collapsedMemberOffsets.set(docId, offsetMap);
    }

    const fromMap: Record<string, IdeaBounds> = {};
    const toMap: Record<string, IdeaBounds> = {};

    const memberOffsetMap = offsetMap;
    if (!cluster.isCollapsed) {
      // Collapse: save relative offsets from cluster centroid and pack non-overlapping compact deck near anchor
      const anchor = { ...cluster.centroid };
      const cols = Math.min(
        3,
        Math.max(1, Math.ceil(Math.sqrt(cluster.nodeIds.length)))
      );
      cluster.nodeIds.forEach((nid, idx) => {
        const node = nodeById.get(nid);
        if (!node) return;
        memberOffsetMap.set(nid, {
          dx: node.xywh.x - anchor.x,
          dy: node.xywh.y - anchor.y,
        });
        fromMap[nid] = { ...node.xywh };
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        toMap[nid] = {
          x: Math.round(
            anchor.x +
              (col - (cols - 1) / 2) * (node.xywh.w + 18) -
              node.xywh.w / 2
          ),
          y: Math.round(anchor.y + row * (node.xywh.h + 18) - node.xywh.h / 2),
          w: node.xywh.w,
          h: node.xywh.h,
        };
      });

      this.animatingDocs.add(docId);
      this.layoutService.animatePositions(
        docId,
        fromMap,
        toMap,
        frame => this.extractor.applyNodePositions(doc.blockSuiteDoc, frame),
        () => {
          this.animatingDocs.delete(docId);
          this.refreshNodesFromDoc(doc);
        },
        280
      );

      this.updateSnapshot(docId, prev => ({
        ...prev,
        clusters: prev.clusters.map(c =>
          c.id === clusterId
            ? { ...c, isCollapsed: true, collapsedAnchor: anchor }
            : c
        ),
      }));
    } else {
      // Expand: restore saved relative offsets around anchor
      const anchor = cluster.collapsedAnchor ?? cluster.centroid;
      cluster.nodeIds.forEach((nid, idx) => {
        const node = nodeById.get(nid);
        if (!node) return;
        const savedOffset = memberOffsetMap.get(nid);
        fromMap[nid] = { ...node.xywh };
        toMap[nid] = savedOffset
          ? {
              x: anchor.x + savedOffset.dx,
              y: anchor.y + savedOffset.dy,
              w: node.xywh.w,
              h: node.xywh.h,
            }
          : {
              x: anchor.x + (idx % 3) * (node.xywh.w + 28) - 240,
              y: anchor.y + Math.floor(idx / 3) * (node.xywh.h + 28) - 120,
              w: node.xywh.w,
              h: node.xywh.h,
            };
      });

      this.animatingDocs.add(docId);
      this.layoutService.animatePositions(
        docId,
        fromMap,
        toMap,
        frame => this.extractor.applyNodePositions(doc.blockSuiteDoc, frame),
        () => {
          this.animatingDocs.delete(docId);
          this.refreshNodesFromDoc(doc);
        },
        280
      );

      this.updateSnapshot(docId, prev => ({
        ...prev,
        clusters: prev.clusters.map(c =>
          c.id === clusterId ? { ...c, isCollapsed: false } : c
        ),
      }));
    }

    await this.persistState(doc);
  }

  moveClusterByDelta(
    doc: Doc,
    clusterId: string,
    dx: number,
    dy: number,
    recordUndo = false
  ): void {
    const snap = this.getSnapshot$(doc.id).value;
    const cluster = snap.clusters.find(c => c.id === clusterId);
    if (!cluster) return;

    const nodes = this.extractor.extractNodes(doc.blockSuiteDoc, {
      excludedNodeIds: new Set(snap.excludedNodeIds),
      lockedNodeIds: new Set(snap.lockedNodeIds),
    });
    const nodeById = new Map(nodes.map(n => [n.id, n]));

    if (recordUndo) {
      const positionsBefore = this.extractor.capturePositionSnapshot(
        doc.blockSuiteDoc,
        cluster.nodeIds
      );
      this.layoutService.pushUndoSnapshot(doc.id, {
        id: `move-${Date.now()}`,
        timestamp: Date.now(),
        trigger: 'cluster_move',
        positions: positionsBefore,
        clusters: snap.clusters,
      });
    }

    const updates: Record<string, IdeaBounds> = {};
    for (const nid of cluster.nodeIds) {
      const node = nodeById.get(nid);
      if (!node || node.isExcluded) continue;
      updates[nid] = {
        ...node.xywh,
        x: node.xywh.x + dx,
        y: node.xywh.y + dy,
      };
    }

    this.animatingDocs.add(doc.id);
    this.extractor.applyNodePositions(doc.blockSuiteDoc, updates);
    this.animatingDocs.delete(doc.id);
    this.refreshNodesFromDoc(doc);
  }

  async assignNodeToCluster(
    doc: Doc,
    nodeId: string,
    targetClusterId: string | null
  ): Promise<void> {
    const snap = this.getSnapshot$(doc.id).value;
    const overrides = { ...snap.manualClusterOverrides };
    if (targetClusterId) {
      overrides[nodeId] = targetClusterId;
    } else {
      delete overrides[nodeId];
    }

    const nextClusters = snap.clusters.map(c => {
      const filtered = c.nodeIds.filter(id => id !== nodeId);
      if (targetClusterId === c.id) {
        filtered.push(nodeId);
      }
      return { ...c, nodeIds: filtered };
    });

    this.updateSnapshot(doc.id, prev => ({
      ...prev,
      manualClusterOverrides: overrides,
      clusters: nextClusters,
    }));
    this.refreshNodesFromDoc(doc);
    await this.persistState(doc);
  }

  async toggleExcludeNode(doc: Doc, nodeId: string): Promise<void> {
    const snap = this.getSnapshot$(doc.id).value;
    const set = new Set(snap.excludedNodeIds);
    if (set.has(nodeId)) set.delete(nodeId);
    else set.add(nodeId);

    this.updateSnapshot(doc.id, prev => ({
      ...prev,
      excludedNodeIds: Array.from(set),
    }));
    this.refreshNodesFromDoc(doc);
    await this.persistState(doc);
  }

  async toggleLockNode(doc: Doc, nodeId: string): Promise<void> {
    const snap = this.getSnapshot$(doc.id).value;
    const set = new Set(snap.lockedNodeIds);
    if (set.has(nodeId)) set.delete(nodeId);
    else set.add(nodeId);

    this.updateSnapshot(doc.id, prev => ({
      ...prev,
      lockedNodeIds: Array.from(set),
    }));
    this.refreshNodesFromDoc(doc);
    await this.persistState(doc);
  }

  async acceptConnection(
    doc: Doc,
    connectionId: string
  ): Promise<string | null> {
    const snap = this.getSnapshot$(doc.id).value;
    const conn = snap.connections.find(c => c.id === connectionId);
    if (!conn) return null;

    const connectorId = this.extractor.createPermanentConnector(
      doc.blockSuiteDoc,
      conn.sourceNodeId,
      conn.targetNodeId,
      conn.relationshipType
    );

    this.updateSnapshot(doc.id, prev => ({
      ...prev,
      connections: prev.connections.map(c =>
        c.id === connectionId
          ? { ...c, status: 'accepted', connectorElementId: connectorId }
          : c
      ),
    }));

    this.refreshNodesFromDoc(doc);
    await this.persistState(doc);
    return connectorId;
  }

  async rejectConnection(doc: Doc, connectionId: string): Promise<void> {
    const snap = this.getSnapshot$(doc.id).value;
    const conn = snap.connections.find(c => c.id === connectionId);
    if (!conn) return;

    const rejected = Array.from(
      new Set([...snap.rejectedConnectionKeys, conn.pairKey])
    );

    this.updateSnapshot(doc.id, prev => ({
      ...prev,
      rejectedConnectionKeys: rejected,
      connections: prev.connections.filter(c => c.id !== connectionId),
    }));

    await this.persistState(doc);
  }

  async toggleDiscoveryMode(doc: Doc): Promise<void> {
    const next = !this.getSnapshot$(doc.id).value.discoveryEnabled;
    this.updateSnapshot(doc.id, prev => ({
      ...prev,
      discoveryEnabled: next,
    }));
    await this.persistState(doc);
    if (
      next &&
      this.getSnapshot$(doc.id).value.discoverySuggestions.length === 0
    ) {
      await this.runDiscoveryMode(doc);
    }
  }

  async runDiscoveryMode(doc: Doc): Promise<void> {
    const docId = doc.id;
    const nodes = this.refreshNodesFromDoc(doc);
    if (nodes.length < 2) return;

    this.updateSnapshot(docId, prev => ({ ...prev, isAnalyzing: true }));

    try {
      const snap = this.getSnapshot$(docId).value;
      let suggestions: DiscoverySuggestion[] = [];

      if (this.isCloudWorkspace && this.server) {
        try {
          const nodeById = new Map(nodes.map(n => [n.id, n]));
          const res = await this.server.fetch(
            `/api/idea-garden/workspaces/${encodeURIComponent(this.workspaceId)}/docs/${encodeURIComponent(docId)}/discover`,
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                nodes: nodes.slice(0, 80).map(n => ({
                  id: n.id,
                  kind: n.kind,
                  title: n.title,
                  description: n.description,
                  tags: n.tags,
                  fullText: n.fullText,
                  contentHash: n.contentHash,
                })),
                clusters: snap.clusters.map(c => ({
                  id: c.id,
                  nodeIds: c.nodeIds,
                  existingName: c.name,
                  nodeTitles: c.nodeIds.map(
                    id => nodeById.get(id)?.title ?? ''
                  ),
                  nodeExcerpts: c.nodeIds.map(id =>
                    (nodeById.get(id)?.description ?? '').slice(0, 180)
                  ),
                })),
              }),
            }
          );
          if (res.ok) {
            const payload = (await res.json()) as {
              suggestions?: Array<{
                id: string;
                suggestionKind: DiscoverySuggestion['kind'];
                title: string;
                explanation: string;
                whySuggested: string;
                relatedNodeIds?: string[];
                strength: number;
                status: 'pending' | 'accepted' | 'dismissed';
              }>;
            };
            suggestions = (payload.suggestions ?? []).map(s => ({
              id: s.id,
              kind: s.suggestionKind,
              title: s.title,
              description: s.explanation,
              whySuggested: s.whySuggested,
              relatedNodeIds: s.relatedNodeIds ?? [],
              strength: s.strength,
              status: 'pending',
            }));
          }
        } catch {
          // Fall back to local grounded heuristics
        }
      }

      if (suggestions.length === 0) {
        suggestions = this.discoveryService.generateLocalDiscoverySuggestions(
          nodes,
          snap.clusters,
          snap.connections
        );
      }

      this.updateSnapshot(docId, prev => ({
        ...prev,
        isAnalyzing: false,
        discoverySuggestions: suggestions,
      }));
      await this.persistState(doc);
    } catch {
      this.updateSnapshot(docId, prev => ({ ...prev, isAnalyzing: false }));
    }
  }

  createIdeaFromSuggestion(
    doc: Doc,
    suggestion: {
      id?: string;
      title: string;
      description: string;
      relatedNodeIds?: string[];
    }
  ): string | null {
    const snap = this.getSnapshot$(doc.id).value;
    const related = snap.nodes.filter(n =>
      suggestion.relatedNodeIds?.includes(n.id)
    );
    const anchor =
      related.length > 0
        ? {
            x:
              related.reduce((acc, n) => acc + n.xywh.x + n.xywh.w / 2, 0) /
              related.length,
            y: Math.max(...related.map(n => n.xywh.y + n.xywh.h)) + 64,
          }
        : { x: 120, y: 120 };

    const createdId = this.extractor.createIdeaNote(doc.blockSuiteDoc, {
      title: suggestion.title,
      body: suggestion.description,
      position: anchor,
    });

    if (createdId && suggestion.relatedNodeIds?.length) {
      for (const relId of suggestion.relatedNodeIds.slice(0, 2)) {
        this.extractor.createPermanentConnector(
          doc.blockSuiteDoc,
          relId,
          createdId
        );
      }
    }

    if (suggestion.id) {
      this.updateSnapshot(doc.id, prev => ({
        ...prev,
        discoverySuggestions: prev.discoverySuggestions.map(s =>
          s.id === suggestion.id ? { ...s, status: 'accepted' } : s
        ),
      }));
      this.persistState(doc).catch(() => undefined);
    }

    this.refreshNodesFromDoc(doc);
    return createdId;
  }

  connectSuggestionIdeas(doc: Doc, suggestion: DiscoverySuggestion): void {
    const ids = suggestion.relatedNodeIds;
    if (ids.length >= 2) {
      this.extractor.createPermanentConnector(
        doc.blockSuiteDoc,
        ids[0],
        ids[1],
        suggestion.kind
      );
    }
    this.updateSnapshot(doc.id, prev => ({
      ...prev,
      discoverySuggestions: prev.discoverySuggestions.map(s =>
        s.id === suggestion.id ? { ...s, status: 'accepted' } : s
      ),
    }));
    this.refreshNodesFromDoc(doc);
    this.persistState(doc).catch(() => undefined);
  }

  async dismissSuggestion(doc: Doc, suggestionId: string): Promise<void> {
    this.updateSnapshot(doc.id, prev => ({
      ...prev,
      discoverySuggestions: prev.discoverySuggestions.filter(
        s => s.id !== suggestionId
      ),
    }));
    await this.persistState(doc);
  }

  async toggleEvolutionOverlay(doc: Doc): Promise<void> {
    this.updateSnapshot(doc.id, prev => ({
      ...prev,
      evolutionOverlayEnabled: !prev.evolutionOverlayEnabled,
    }));
    await this.persistState(doc);
  }

  selectCluster(docId: string, clusterId: string | null): void {
    this.updateSnapshot(docId, prev => ({
      ...prev,
      selectedClusterId: clusterId,
    }));
  }

  selectNode(docId: string, nodeId: string | null): void {
    this.updateSnapshot(docId, prev => ({
      ...prev,
      selectedNodeId: nodeId,
    }));
  }

  async setViewMode(doc: Doc, activeView: IdeaGardenViewMode): Promise<void> {
    const prev = this.getSnapshot$(doc.id).value;
    const focusedClusterId =
      activeView === 'focus'
        ? (prev.focusedClusterId ??
          prev.selectedClusterId ??
          prev.clusters[0]?.id ??
          null)
        : prev.focusedClusterId;

    this.updateSnapshot(doc.id, s => ({
      ...s,
      activeView,
      focusedClusterId,
    }));
    await this.persistState(doc);
  }

  async setOrganizeStrategy(
    doc: Doc,
    organizeStrategy: AutoOrganizeStrategy
  ): Promise<void> {
    this.updateSnapshot(doc.id, prev => ({
      ...prev,
      organizeStrategy,
    }));
    await this.persistState(doc);
  }

  async setFocusedCluster(
    doc: Doc,
    clusterId: string | null,
    openFocusView = false
  ): Promise<void> {
    this.updateSnapshot(doc.id, prev => ({
      ...prev,
      focusedClusterId: clusterId,
      selectedClusterId: clusterId ?? prev.selectedClusterId,
      ...(openFocusView ? { activeView: 'focus' as IdeaGardenViewMode } : {}),
    }));
    await this.persistState(doc);
  }

  async toggleFocusBranch(doc: Doc, branchId: string): Promise<void> {
    const prev = this.getSnapshot$(doc.id).value;
    const set = new Set(prev.collapsedFocusBranchIds);
    if (set.has(branchId)) set.delete(branchId);
    else set.add(branchId);

    this.updateSnapshot(doc.id, s => ({
      ...s,
      collapsedFocusBranchIds: Array.from(set),
    }));
    await this.persistState(doc);
  }

  async toggleFavoriteNode(doc: Doc, nodeId: string): Promise<void> {
    const prev = this.getSnapshot$(doc.id).value;
    const set = new Set(prev.favoriteNodeIds);
    const nextFav = !set.has(nodeId);
    if (nextFav) set.add(nodeId);
    else set.delete(nodeId);

    this.updateSnapshot(doc.id, s => ({
      ...s,
      favoriteNodeIds: Array.from(set),
      nodes: s.nodes.map(n =>
        n.id === nodeId ? { ...n, isFavorite: nextFav } : n
      ),
    }));
    await this.persistState(doc);
  }

  setSearchQuery(docId: string, searchQuery: string): void {
    this.updateSnapshot(docId, prev => ({
      ...prev,
      searchQuery,
    }));
  }

  async toggleConnectionWires(doc: Doc): Promise<void> {
    const next = !this.getSnapshot$(doc.id).value.showConnectionWires;
    this.updateSnapshot(doc.id, prev => ({
      ...prev,
      showConnectionWires: next,
    }));
    this.applyConnectorWireVisibility(doc, next);
    await this.persistState(doc);
  }

  async importWorkspaceDocsToCanvas(
    doc: Doc,
    docIds: string[],
    viewportCenter?: { x: number; y: number }
  ): Promise<string[]> {
    const existing = this.refreshNodesFromDoc(doc);
    const existingLinkedIds = new Set(
      existing.map(n => n.linkedDocId).filter((id): id is string => Boolean(id))
    );
    const base = viewportCenter ?? { x: 100, y: 100 };
    const created: string[] = [];

    docIds.forEach((linkedDocId, idx) => {
      if (linkedDocId === doc.id || existingLinkedIds.has(linkedDocId)) return;
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const id = this.extractor.insertLinkedDocCard(doc.blockSuiteDoc, {
        linkedDocId,
        position: {
          x: base.x + col * 320,
          y: base.y + row * 190,
        },
      });
      if (id) created.push(id);
    });

    if (created.length > 0) {
      this.refreshNodesFromDoc(doc);
      const strategy = this.getSnapshot$(doc.id).value.organizeStrategy;
      await this.runOrganization(doc, {
        incremental: false,
        trigger: 'reorganize_all',
        viewportCenter,
        strategy,
        force: true,
      });
    }
    return created;
  }
}
