import { LiveData, Service } from '@toeverything/infra';

import type { WorkspaceServerService } from '../../cloud';
import type { Doc } from '../../doc';
import type { IdeaExtractorService } from '../../idea-intelligence/services/extractor';
import { hashString } from '../../idea-intelligence/services/extractor';
import type { ResearchService } from '../../research/services/research';
import type { CacheStorage } from '../../storage';
import type { WorkspaceService } from '../../workspace';
import type {
  ContradictionRecord,
  ContradictionReviewStatus,
  ExternalLiteratureItem,
  GapFeedbackStatus,
  KnowledgeGapAnalysisSnapshot,
  ResearchScopeSelection,
  ResearchSnippet,
} from '../types';
import type { KnowledgeGapAnalyzerService } from './gap-analyzer';
import type { ScopeCollectorService } from './scope-collector';

function createEmptyGapSnapshot(
  scopeKey: string
): KnowledgeGapAnalysisSnapshot {
  return {
    analysisId: `gap-empty-${scopeKey}`,
    version: 0,
    timestamp: new Date().toISOString(),
    collectionFingerprint: '',
    hasCollectionChanged: false,
    pendingSourceDeltaCount: 0,
    scope: { scopeType: 'entire_canvas', canvasDocId: scopeKey },
    sources: [],
    snippets: [],
    metrics: {
      scopeType: 'entire_canvas',
      scopeDescription: 'Not analyzed yet',
      documentsAnalyzed: 0,
      snippetsAnalyzed: 0,
      contradictionsDetected: 0,
      isInsufficient: false,
      limitationsNote:
        'Select a research scope and run Knowledge Gap Detection to audit your collected evidence.',
      confidenceDisclaimer:
        'Indicators reflect coverage within the selected collection — not proof of a literature-wide gap.',
    },
    themes: [],
    facetGaps: [],
    contradictions: [],
    researchQuestions: [],
    versionDiff: null,
    externalRecommendations: [],
    feedbackByKey: {},
    linkedCanvasEdges: [],
    gapMapEnabled: true,
    isAnalyzing: false,
    lastError: null,
  };
}

interface PersistedGapStorage {
  latest: KnowledgeGapAnalysisSnapshot;
  history: Array<{
    analysisId: string;
    version: number;
    timestamp: string;
    scope: ResearchScopeSelection;
    documentsAnalyzed: number;
    snippetsAnalyzed: number;
  }>;
}

export class KnowledgeGapService extends Service {
  private readonly snapshots = new Map<
    string,
    LiveData<KnowledgeGapAnalysisSnapshot>
  >();
  readonly binSnippets$ = new LiveData<ResearchSnippet[]>([]);
  private binHydrated = false;

  constructor(
    private readonly workspaceService: WorkspaceService,
    private readonly workspaceServerService: WorkspaceServerService,
    private readonly cacheStorage: CacheStorage,
    private readonly scopeCollector: ScopeCollectorService,
    private readonly analyzer: KnowledgeGapAnalyzerService,
    private readonly extractor: IdeaExtractorService,
    private readonly researchService?: ResearchService
  ) {
    super();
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

  private stateCacheKey(scopeKey: string) {
    return `knowledge-gap:state:${this.workspaceId}:${scopeKey}`;
  }

  private binCacheKey() {
    return `knowledge-gap:bin:${this.workspaceId}`;
  }

  getSnapshot$(scopeKey: string): LiveData<KnowledgeGapAnalysisSnapshot> {
    let live$ = this.snapshots.get(scopeKey);
    if (!live$) {
      live$ = new LiveData<KnowledgeGapAnalysisSnapshot>(
        createEmptyGapSnapshot(scopeKey)
      );
      this.snapshots.set(scopeKey, live$);
    }
    return live$;
  }

  private updateSnapshot(
    scopeKey: string,
    updater: (
      prev: KnowledgeGapAnalysisSnapshot
    ) => KnowledgeGapAnalysisSnapshot
  ): KnowledgeGapAnalysisSnapshot {
    const live$ = this.getSnapshot$(scopeKey);
    const next = updater(live$.value);
    live$.next(next);
    return next;
  }

  async initialize(scopeKey: string): Promise<void> {
    await this.hydrateBin();
    const cached = await this.cacheStorage
      .get<PersistedGapStorage>(this.stateCacheKey(scopeKey))
      .catch(() => null);
    if (cached?.latest) {
      this.updateSnapshot(scopeKey, () => ({
        ...cached.latest,
        isAnalyzing: false,
      }));
    }
  }

  async hydrateBin(): Promise<ResearchSnippet[]> {
    if (this.binHydrated) return this.binSnippets$.value;
    const cached = await this.cacheStorage
      .get<ResearchSnippet[]>(this.binCacheKey())
      .catch(() => null);
    if (Array.isArray(cached)) {
      this.binSnippets$.next(cached);
    }
    this.binHydrated = true;
    return this.binSnippets$.value;
  }

  async addSnippetToBin(
    input: Omit<ResearchSnippet, 'id' | 'createdAt'> & { id?: string }
  ): Promise<ResearchSnippet> {
    await this.hydrateBin();
    const snippet: ResearchSnippet = {
      ...input,
      id: input.id ?? `bin:${input.sourceId}:${hashString(input.excerpt)}`,
      createdAt: new Date().toISOString(),
    };
    const existing = this.binSnippets$.value;
    if (!existing.some(s => s.id === snippet.id)) {
      const next = [snippet, ...existing];
      this.binSnippets$.next(next);
      await this.cacheStorage
        .set(this.binCacheKey(), next)
        .catch(() => undefined);
    }
    return snippet;
  }

  async removeSnippetFromBin(snippetId: string): Promise<void> {
    const next = this.binSnippets$.value.filter(s => s.id !== snippetId);
    this.binSnippets$.next(next);
    await this.cacheStorage
      .set(this.binCacheKey(), next)
      .catch(() => undefined);
  }

  private get resolvedResearchService(): ResearchService | undefined {
    const candidate = this.researchService as
      | Partial<ResearchService>
      | undefined;
    if (candidate && typeof candidate.listPapers === 'function') {
      return candidate as ResearchService;
    }
    return undefined;
  }

  private async gatherBundle(scope: ResearchScopeSelection, doc?: Doc | null) {
    await this.hydrateBin();

    const research = this.resolvedResearchService;
    let papers = research?.papers$?.value ?? [];
    let literatureEntries = research?.literatureEntries$?.value ?? [];
    const annotationsByPaperId: Record<string, any[]> = {};

    if (
      research &&
      (scope.scopeType === 'paper_collection' ||
        scope.scopeType === 'literature_matrix')
    ) {
      try {
        if (papers.length === 0) {
          papers = await research.listPapers({
            projectId: scope.projectId || undefined,
          });
        }
        if (
          scope.scopeType === 'literature_matrix' &&
          literatureEntries.length === 0
        ) {
          literatureEntries = await research.listLiteratureReviewEntries(
            scope.projectId || undefined
          );
        }
        if (scope.scopeType === 'paper_collection') {
          const paperIds = scope.paperIds ?? [];
          const targetPapers =
            paperIds.length > 0
              ? papers.filter(p => paperIds.includes(p.id))
              : papers.slice(0, 20);
          await Promise.all(
            targetPapers.map(async p => {
              try {
                annotationsByPaperId[p.id] = await research.listAnnotations(
                  p.id
                );
              } catch {
                annotationsByPaperId[p.id] = [];
              }
            })
          );
        }
      } catch {
        // Proceed with cached in-memory research collections cleanly
      }
    }

    return this.scopeCollector.collect({
      scope,
      canvasStore: doc?.blockSuiteDoc ?? null,
      canvasDocTitle: doc?.meta$.value?.title ?? 'Research Canvas',
      binSnippets: this.binSnippets$.value,
      papers,
      annotationsByPaperId,
      literatureEntries,
    });
  }

  async checkForCollectionChanges(
    scopeKey: string,
    scope: ResearchScopeSelection,
    doc?: Doc | null
  ): Promise<boolean> {
    const snap = this.getSnapshot$(scopeKey).value;
    if (snap.version === 0) return false;
    const bundle = await this.gatherBundle(scope, doc);
    const changed = bundle.fingerprint !== snap.collectionFingerprint;
    const deltaCount = Math.abs(bundle.sources.length - snap.sources.length);

    if (
      changed !== snap.hasCollectionChanged ||
      deltaCount !== snap.pendingSourceDeltaCount
    ) {
      this.updateSnapshot(scopeKey, prev => ({
        ...prev,
        hasCollectionChanged: changed,
        pendingSourceDeltaCount: deltaCount,
      }));
    }
    return changed;
  }

  async runAnalysis(
    scopeKey: string,
    scope: ResearchScopeSelection,
    doc?: Doc | null
  ): Promise<KnowledgeGapAnalysisSnapshot> {
    const prevSnap = this.getSnapshot$(scopeKey).value;
    this.updateSnapshot(scopeKey, prev => ({
      ...prev,
      scope,
      isAnalyzing: true,
      lastError: null,
    }));

    try {
      const bundle = await this.gatherBundle(scope, doc);

      let nextSnap = this.analyzer.analyze({
        scope,
        bundle,
        previousSnapshot: prevSnap.version > 0 ? prevSnap : null,
        preserveFeedbackByKey: prevSnap.feedbackByKey,
      });

      // Optional backend Gemini augmentation strictly grounded in collected sources
      if (
        this.isCloudWorkspace &&
        this.server &&
        !nextSnap.metrics.isInsufficient
      ) {
        try {
          const res = await this.server.fetch(
            `/api/research/workspaces/${encodeURIComponent(this.workspaceId)}/knowledge-gaps/analyze`,
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                scopeKey,
                scope,
                sources: nextSnap.sources.slice(0, 60).map(s => ({
                  id: s.id,
                  kind: s.kind,
                  title: s.title,
                  methodology: s.methodology,
                  population: s.population,
                  region: s.region,
                  publicationYear: s.publicationYear,
                  limitations: s.limitations,
                  excerpt: s.fullText.slice(0, 1200),
                })),
                snippets: nextSnap.snippets.slice(0, 100).map(sn => ({
                  id: sn.id,
                  sourceId: sn.sourceId,
                  sourceTitle: sn.sourceTitle,
                  pageNumber: sn.pageNumber,
                  excerpt: sn.excerpt.slice(0, 450),
                })),
                localThemes: nextSnap.themes.map(t => t.theme),
                localContradictionCount: nextSnap.contradictions.length,
              }),
            }
          );
          if (res.ok) {
            const payload = (await res.json()) as {
              aiQuestions?: Array<{
                id?: string;
                question: string;
                whyEmerged: string;
                missingEvidence: string;
                additionalResearchNeeded: string;
                relatedSourceIds: string[];
                keywords: string[];
                limitations: string;
              }>;
            };
            if (
              Array.isArray(payload.aiQuestions) &&
              payload.aiQuestions.length > 0
            ) {
              const validSrcIds = new Set(nextSnap.sources.map(s => s.id));
              const merged = [...nextSnap.researchQuestions];
              for (const aq of payload.aiQuestions) {
                const qId = aq.id || `rq:ai:${hashString(aq.question)}`;
                if (merged.some(m => m.id === qId)) continue;
                const fb = nextSnap.feedbackByKey[qId];
                merged.push({
                  id: qId,
                  question: aq.question,
                  editedQuestion: fb?.editedQuestion,
                  whyEmerged: aq.whyEmerged,
                  supportingEvidenceIds: [],
                  relatedSourceIds: (aq.relatedSourceIds ?? []).filter(id =>
                    validSrcIds.has(id)
                  ),
                  missingEvidence: aq.missingEvidence,
                  additionalResearchNeeded: aq.additionalResearchNeeded,
                  nextActions: {
                    suggestedKeywords: aq.keywords ?? [],
                    sourceTypesToSearch: ['Peer-reviewed research articles'],
                    questionsToInvestigate: [aq.question],
                    populationsOrContexts: ['Broader validation cohorts'],
                    methodologiesToExplore: ['Empirical / Comparative studies'],
                  },
                  confidenceLevel: 'preliminary',
                  limitations:
                    aq.limitations ||
                    'AI-generated hypothesis grounded in your selected workspace scope.',
                  isAiGenerated: true,
                  status: fb?.gapStatus ?? 'relevant',
                  linkedCanvasNodeIds: fb?.linkedCanvasNodeIds ?? [],
                  canvasNoteId: fb?.canvasNoteId ?? null,
                });
              }
              nextSnap = {
                ...nextSnap,
                researchQuestions: merged.slice(0, 12),
              };
            }
          }
        } catch {
          // Offline / local analyzer result remains complete and grounded
        }
      }

      this.updateSnapshot(scopeKey, () => nextSnap);
      await this.persistSnapshot(scopeKey, nextSnap);
      return nextSnap;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Knowledge Gap Detection failed unexpectedly.';
      return this.updateSnapshot(scopeKey, prev => ({
        ...prev,
        isAnalyzing: false,
        lastError: msg,
      }));
    }
  }

  private async persistSnapshot(
    scopeKey: string,
    snap: KnowledgeGapAnalysisSnapshot
  ): Promise<void> {
    const prev = await this.cacheStorage
      .get<PersistedGapStorage>(this.stateCacheKey(scopeKey))
      .catch(() => null);
    const history = prev?.history ?? [];
    const nextHistory = [
      {
        analysisId: snap.analysisId,
        version: snap.version,
        timestamp: snap.timestamp,
        scope: snap.scope,
        documentsAnalyzed: snap.metrics.documentsAnalyzed,
        snippetsAnalyzed: snap.metrics.snippetsAnalyzed,
      },
      ...history.filter(h => h.analysisId !== snap.analysisId),
    ].slice(0, 15);

    await this.cacheStorage
      .set(this.stateCacheKey(scopeKey), {
        latest: snap,
        history: nextHistory,
      })
      .catch(() => undefined);

    if (this.isCloudWorkspace && this.server) {
      void this.server
        .fetch(
          `/api/research/workspaces/${encodeURIComponent(this.workspaceId)}/knowledge-gaps/save`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              scopeKey,
              snapshot: {
                analysisId: snap.analysisId,
                version: snap.version,
                timestamp: snap.timestamp,
                scope: snap.scope,
                sourceIds: snap.sources.map(s => s.id),
                snippetIds: snap.snippets.map(sn => sn.id),
                themes: snap.themes,
                facetGaps: snap.facetGaps,
                contradictions: snap.contradictions,
                researchQuestions: snap.researchQuestions,
                feedbackByKey: snap.feedbackByKey,
              },
            }),
          }
        )
        .catch(() => undefined);
    }
  }

  async setGapStatus(
    scopeKey: string,
    gapId: string,
    status: GapFeedbackStatus
  ): Promise<void> {
    const next = this.updateSnapshot(scopeKey, prev => {
      const nextFeedback = {
        ...prev.feedbackByKey,
        [gapId]: {
          ...prev.feedbackByKey[gapId],
          gapStatus: status,
        },
      };
      return {
        ...prev,
        feedbackByKey: nextFeedback,
        facetGaps: prev.facetGaps.map(g =>
          g.id === gapId ? { ...g, status } : g
        ),
        researchQuestions: prev.researchQuestions.map(q =>
          q.id === gapId ? { ...q, status } : q
        ),
      };
    });
    await this.persistSnapshot(scopeKey, next);
  }

  async editResearchQuestion(
    scopeKey: string,
    questionId: string,
    editedQuestion: string
  ): Promise<void> {
    const trimmed = editedQuestion.trim();
    const next = this.updateSnapshot(scopeKey, prev => ({
      ...prev,
      feedbackByKey: {
        ...prev.feedbackByKey,
        [questionId]: {
          ...prev.feedbackByKey[questionId],
          editedQuestion: trimmed,
        },
      },
      researchQuestions: prev.researchQuestions.map(q =>
        q.id === questionId ? { ...q, editedQuestion: trimmed } : q
      ),
    }));
    await this.persistSnapshot(scopeKey, next);
  }

  async reviewContradiction(
    scopeKey: string,
    contradictionId: string,
    reviewStatus: ContradictionReviewStatus,
    reviewerNote?: string
  ): Promise<void> {
    const next = this.updateSnapshot(scopeKey, prev => ({
      ...prev,
      feedbackByKey: {
        ...prev.feedbackByKey,
        [contradictionId]: {
          ...prev.feedbackByKey[contradictionId],
          contradictionReviewStatus: reviewStatus,
          ...(reviewerNote !== undefined ? { reviewerNote } : {}),
        },
      },
      contradictions: prev.contradictions.map((c: ContradictionRecord) =>
        c.id === contradictionId
          ? {
              ...c,
              reviewStatus,
              ...(reviewerNote !== undefined ? { reviewerNote } : {}),
            }
          : c
      ),
    }));
    await this.persistSnapshot(scopeKey, next);
  }

  toggleGapMap(scopeKey: string): void {
    this.updateSnapshot(scopeKey, prev => ({
      ...prev,
      gapMapEnabled: !prev.gapMapEnabled,
    }));
  }

  /**
   * Explicitly converts a Research Question or Gap into a new Canvas Note
   * WITHOUT altering or rearranging any existing canvas objects.
   */
  async convertGapOrQuestionToCanvasNote(
    doc: Doc,
    item: {
      id: string;
      title: string;
      body: string;
      relatedSourceIds?: string[];
      position?: { x: number; y: number };
    }
  ): Promise<string | null> {
    const existingNodes = this.extractor.extractNodes(doc.blockSuiteDoc);
    const maxRight =
      existingNodes.length > 0
        ? Math.max(...existingNodes.map(n => n.xywh.x + n.xywh.w)) + 90
        : 120;
    const avgY =
      existingNodes.length > 0
        ? existingNodes.reduce((s, n) => s + n.xywh.y, 0) / existingNodes.length
        : 120;

    const noteId = this.extractor.createIdeaNote(doc.blockSuiteDoc, {
      title: item.title,
      body: item.body,
      position: item.position ?? { x: maxRight, y: avgY },
      width: 300,
    });
    if (!noteId) return null;

    const next = this.updateSnapshot(doc.id, prev => ({
      ...prev,
      feedbackByKey: {
        ...prev.feedbackByKey,
        [item.id]: {
          ...prev.feedbackByKey[item.id],
          canvasNoteId: noteId,
        },
      },
      facetGaps: prev.facetGaps.map(g =>
        g.id === item.id ? { ...g, canvasNoteId: noteId } : g
      ),
      researchQuestions: prev.researchQuestions.map(q =>
        q.id === item.id ? { ...q, canvasNoteId: noteId } : q
      ),
    }));
    await this.persistSnapshot(doc.id, next);
    return noteId;
  }

  /**
   * Connects a gap record to an existing canvas object via a permanent connector
   * ONLY when explicitly triggered by the researcher.
   */
  async connectGapToCanvasObject(
    doc: Doc,
    params: {
      gapId: string;
      gapTitle: string;
      gapBody: string;
      targetCanvasNodeId: string;
    }
  ): Promise<string | null> {
    const snap = this.getSnapshot$(doc.id).value;
    let gapNoteId = snap.feedbackByKey[params.gapId]?.canvasNoteId ?? null;

    if (!gapNoteId) {
      gapNoteId = await this.convertGapOrQuestionToCanvasNote(doc, {
        id: params.gapId,
        title: `Research Gap: ${params.gapTitle}`,
        body: params.gapBody,
      });
    }
    if (!gapNoteId) return null;

    const connectorId = this.extractor.createPermanentConnector(
      doc.blockSuiteDoc,
      gapNoteId,
      params.targetCanvasNodeId,
      'gap link'
    );

    const next = this.updateSnapshot(doc.id, prev => {
      const existingLinked =
        prev.feedbackByKey[params.gapId]?.linkedCanvasNodeIds ?? [];
      const mergedLinked = Array.from(
        new Set([...existingLinked, params.targetCanvasNodeId])
      );
      return {
        ...prev,
        feedbackByKey: {
          ...prev.feedbackByKey,
          [params.gapId]: {
            ...prev.feedbackByKey[params.gapId],
            canvasNoteId: gapNoteId,
            linkedCanvasNodeIds: mergedLinked,
          },
        },
        facetGaps: prev.facetGaps.map(g =>
          g.id === params.gapId
            ? { ...g, linkedCanvasNodeIds: mergedLinked }
            : g
        ),
        researchQuestions: prev.researchQuestions.map(q =>
          q.id === params.gapId
            ? { ...q, linkedCanvasNodeIds: mergedLinked }
            : q
        ),
        linkedCanvasEdges: [
          ...prev.linkedCanvasEdges,
          {
            id: `gapedge:${params.gapId}:${params.targetCanvasNodeId}`,
            gapId: params.gapId,
            gapTitle: params.gapTitle,
            canvasNodeId: params.targetCanvasNodeId,
            connectorElementId: connectorId,
            createdAt: new Date().toISOString(),
          },
        ],
      };
    });
    await this.persistSnapshot(doc.id, next);
    return connectorId;
  }

  async searchExternalLiterature(
    scopeKey: string,
    query: string
  ): Promise<ExternalLiteratureItem[]> {
    const clean = query.trim();
    if (!clean) return [];
    let results: ExternalLiteratureItem[] = [];

    if (this.isCloudWorkspace && this.server) {
      try {
        const res = await this.server.fetch(
          `/api/research/workspaces/${encodeURIComponent(this.workspaceId)}/knowledge-gaps/external-search`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ query: clean }),
          }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            items?: ExternalLiteratureItem[];
          };
          results = (data.items ?? []).map(item => ({
            ...item,
            isExternalToWorkspace: true as const,
          }));
        }
      } catch {
        // Fallback silently with empty results
      }
    } else if (this.researchService) {
      try {
        const res = await this.researchService.getGapAnalysisAndRecommendations(
          {
            topicQuery: clean,
          }
        );
        const recs = Array.isArray(res.recommendations)
          ? res.recommendations
          : [];
        results = recs.map((r: any) => ({
          title: String(r.title ?? ''),
          authors: Array.isArray(r.authors) ? r.authors.map(String) : [],
          publicationYear: r.publicationYear ?? null,
          publication: r.publication ?? null,
          doi: r.doi ?? null,
          url: r.url ?? null,
          citedByCount: Number(r.citedByCount ?? 0),
          source: 'openalex' as const,
          isExternalToWorkspace: true as const,
        }));
      } catch {
        // Offline OpenAlex skipped gracefully without fabricating papers
      }
    }

    this.updateSnapshot(scopeKey, prev => ({
      ...prev,
      externalRecommendations: results,
    }));
    return results;
  }
}
