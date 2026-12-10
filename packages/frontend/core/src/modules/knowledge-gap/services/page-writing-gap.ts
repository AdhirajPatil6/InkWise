import {
  getSurfaceBlock,
  type SurfaceBlockModel,
} from '@blocksuite/affine/blocks/surface';
import { NoteDisplayMode } from '@blocksuite/affine/model';
import type { BlockModel, Store } from '@blocksuite/affine/store';
import { LiveData, Service } from '@toeverything/infra';

import type { WorkspaceServerService } from '../../cloud';
import type { Doc, DocsService } from '../../doc';
import {
  IdeaEmbeddingService,
  tokenizeSemanticTerms,
} from '../../idea-intelligence/services/embedding';
import {
  hashString,
  IdeaExtractorService,
} from '../../idea-intelligence/services/extractor';
import type { ExtractedIdeaNode } from '../../idea-intelligence/types';
import type { WorkspaceService } from '../../workspace';
import type {
  CanvasMaterialItem,
  CanvasMaterialKind,
  PageCanvasSourceMode,
  PageDraftExtract,
  PageDraftSection,
  PageFacetReminder,
  PageMissingMaterialSuggestion,
  PageWritingGapSnapshot,
} from '../types';
import type { KnowledgeGapService } from './knowledge-gap';

const METHODOLOGY_HINT_RX =
  /\b(randomized controlled trial|rct|qualitative|quantitative|mixed[- ]methods|longitudinal|cross[- ]sectional|case study|meta[- ]analysis|ethnograph|ablation|simulation|benchmark|survey|interview|cohort|observational|quasi[- ]experimental)\b/gi;

const POPULATION_HINT_RX =
  /\b(undergraduate|graduate students|k-?12|children|pediatric|adolescents|older adults|elderly|clinicians|patients|physicians|developers|engineers|enterprise|small business|smb|rural|low[- ]income|novices|experts)\b/gi;

const LIMITATION_RX =
  /\b(limitation|drawback|shortcoming|small\s+sample|short\s+duration|generalizability|bias|confound|lack\s+of|underpowered|restricted\s+to|cannot\s+generalize)\b/i;

const QUESTION_RX =
  /(\?$|\b(remains?\s+(?:unclear|unknown|unanswered|open)|open\s+question|not\s+yet\s+(?:known|evaluated|studied)|warrants?\s+further\s+investigation)\b)/i;

const POSITIVE_RX =
  /\b(improve[ds]?|increase[ds]?|effective|outperform[eds]*|significant(?:ly)?\s+(?:gain|higher|better|positive|improve|reduce)|beneficial|confirm[eds]*|support[eds]*|enhance[ds]?|reduce[ds]?\s+error|higher\s+accuracy)\b/i;

const NEGATIVE_RX =
  /\b(fail[eds]*|ineffective|no\s+significant(?:\s+difference|\s+gain|\s+effect|\s+improvement)?|not\s+effective|decrease[ds]?|degrade[ds]?|worse|worsen[eds]*|lower\s+accuracy|insufficient|did\s+not\s+improve|negative\s+impact|contradict[eds]*|null\s+effect)\b/i;

function collectBlockText(block: BlockModel): string {
  const parts: string[] = [];
  const walk = (b: BlockModel) => {
    const t = (b as { text?: { toString?: () => string } }).text
      ?.toString?.()
      .trim();
    if (t) parts.push(t);
    const props = (b as { props?: Record<string, any> }).props;
    const latex = typeof props?.latex === 'string' ? props.latex.trim() : '';
    if (latex) parts.push(latex);
    const caption =
      typeof props?.caption === 'string' ? props.caption.trim() : '';
    if (caption) parts.push(caption);
    if (Array.isArray(b.children)) {
      for (const child of b.children) walk(child);
    }
  };
  walk(block);
  return parts.join('\n').trim();
}

function collectMindmapTexts(node: any, out: string[] = []): string[] {
  if (!node || typeof node !== 'object') return out;
  const text =
    typeof node.text === 'string'
      ? node.text.trim()
      : (node.text?.toString?.().trim() ?? '');
  if (text) out.push(text);
  if (Array.isArray(node.children)) {
    for (const c of node.children) collectMindmapTexts(c, out);
  }
  return out;
}

function extractCitationKeys(text: string): string[] {
  const keys = new Set<string>();
  const rx = /\[@([a-zA-Z0-9_.:-]+)\]/g;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(text)) !== null) {
    keys.add(m[1]);
  }
  return Array.from(keys);
}

function createEmptyWritingSnapshot(docId: string): PageWritingGapSnapshot {
  return {
    docId,
    timestamp: new Date().toISOString(),
    sourceMode: 'all_workspace_canvas',
    availableCanvasDocs: [],
    draft: {
      docId,
      title: 'Untitled Page',
      fullText: '',
      wordCount: 0,
      headings: [],
      sections: [],
      activeSectionHeading: '',
      activeParagraph: '',
      citationKeysPresent: [],
      fingerprint: '',
    },
    totalCanvasMaterials: 0,
    coveredCount: 0,
    partialCount: 0,
    missingCount: 0,
    coveragePercent: 0,
    suggestions: [],
    facetReminders: [],
    dismissedIds: [],
    isUpdating: false,
    lastError: null,
  };
}

/**
 * Live Page-View Writing Intelligence: compares what the user is currently
 * writing in Page Mode against materials placed on the Edgeless Canvas
 * (current doc's canvas + workspace canvas docs + Research Bin) and reports
 * what is missing and what concrete evidence/visuals should be added.
 */
export class PageWritingGapService extends Service {
  private readonly snapshots = new Map<
    string,
    LiveData<PageWritingGapSnapshot>
  >();
  private readonly dismissedByDoc = new Map<string, Set<string>>();
  private readonly activeBlockByDoc = new Map<string, string>();
  private readonly sourceModeByDoc = new Map<
    string,
    { mode: PageCanvasSourceMode; targetDocId?: string }
  >();
  private readonly aiSynthesizedByDocAndItem = new Map<
    string,
    Map<string, string>
  >();
  private readonly debounceTimers = new Map<
    string,
    ReturnType<typeof setTimeout>
  >();

  constructor(
    private readonly workspaceService: WorkspaceService,
    private readonly workspaceServerService: WorkspaceServerService,
    private readonly extractor: IdeaExtractorService,
    private readonly embedding: IdeaEmbeddingService,
    private readonly knowledgeGapService?: KnowledgeGapService,
    private readonly docsService?: DocsService
  ) {
    super();
  }

  private get resolvedDocsService(): DocsService | undefined {
    const candidate = this.docsService as Partial<DocsService> | undefined;
    if (candidate && candidate.list && typeof candidate.open === 'function') {
      return candidate as DocsService;
    }
    return undefined;
  }

  private get resolvedKnowledgeGapService(): KnowledgeGapService | undefined {
    const candidate = this.knowledgeGapService as
      | Partial<KnowledgeGapService>
      | undefined;
    if (candidate && candidate.binSnippets$) {
      return candidate as KnowledgeGapService;
    }
    return undefined;
  }

  private get workspaceId() {
    return this.workspaceService.workspace.id;
  }

  private get server() {
    return this.workspaceServerService?.server ?? null;
  }

  private get isCloudWorkspace() {
    return (
      this.workspaceService.workspace.flavour !== 'local' &&
      Boolean(this.server)
    );
  }

  getSnapshot$(docId: string): LiveData<PageWritingGapSnapshot> {
    let live$ = this.snapshots.get(docId);
    if (!live$) {
      live$ = new LiveData<PageWritingGapSnapshot>(
        createEmptyWritingSnapshot(docId)
      );
      this.snapshots.set(docId, live$);
    }
    return live$;
  }

  setActiveBlock(docId: string, blockId?: string | null) {
    if (blockId) {
      this.activeBlockByDoc.set(docId, blockId);
    }
  }

  setSourceMode(
    docId: string,
    mode: PageCanvasSourceMode,
    targetCanvasDocId?: string
  ) {
    this.sourceModeByDoc.set(docId, { mode, targetDocId: targetCanvasDocId });
  }

  dismissSuggestion(doc: Doc, suggestionId: string) {
    let set = this.dismissedByDoc.get(doc.id);
    if (!set) {
      set = new Set<string>();
      this.dismissedByDoc.set(doc.id, set);
    }
    set.add(suggestionId);
    this.analyzePageWriting(doc);
  }

  restoreSuggestion(doc: Doc, suggestionId: string) {
    this.dismissedByDoc.get(doc.id)?.delete(suggestionId);
    this.analyzePageWriting(doc);
  }

  /**
   * Extract the current Page View written content (notes rendered in Page mode,
   * headings, active section/paragraph near cursor, citations, and embedded refs).
   */
  extractPageDraft(
    doc: Doc,
    activeBlockId?: string
  ): {
    draft: PageDraftExtract;
    embeddedSurfaceRefIds: Set<string>;
    embeddedDocIds: Set<string>;
  } {
    const store = doc.blockSuiteDoc;
    const title = doc.meta$?.value?.title?.trim() || 'Untitled Page';
    const blocksVal = (store?.blocks?.value ?? {}) as Record<
      string,
      { model: BlockModel }
    >;

    const sections: PageDraftSection[] = [];
    const headings: string[] = [];
    const bodyLines: string[] = [];
    const embeddedSurfaceRefIds = new Set<string>();
    const embeddedDocIds = new Set<string>();

    let currentHeading = title;
    let currentSectionLines: string[] = [];
    let currentSectionId = 'root';
    let activeSectionHeading = title;
    let activeParagraph = '';

    const noteBlocks = Object.values(blocksVal)
      .map(b => b.model)
      .filter(m => {
        if (m.flavour !== 'affine:note') return false;
        const displayMode = (m.props as { displayMode?: NoteDisplayMode })
          ?.displayMode;
        return displayMode !== NoteDisplayMode.EdgelessOnly;
      });

    const walkPageChildren = (block: BlockModel) => {
      if (block.flavour === 'affine:surface-ref') {
        const refId = (block.props as { reference?: string })?.reference;
        if (refId) embeddedSurfaceRefIds.add(refId);
      } else if (
        block.flavour === 'affine:embed-synced-doc' ||
        block.flavour === 'affine:embed-linked-doc'
      ) {
        const pageId = (block.props as { pageId?: string })?.pageId;
        if (pageId) embeddedDocIds.add(pageId);
      }

      const blockType =
        (block as { type?: string; props?: { type?: string } }).type ??
        (block as { props?: { type?: string } }).props?.type;
      const ownText = (block as { text?: { toString?: () => string } }).text
        ?.toString?.()
        .trim();

      if (
        block.flavour === 'affine:paragraph' &&
        (blockType === 'h1' || blockType === 'h2' || blockType === 'h3') &&
        ownText
      ) {
        if (currentSectionLines.length > 0 || headings.length > 0) {
          sections.push({
            blockId: currentSectionId,
            heading: currentHeading,
            body: currentSectionLines.join('\n').trim(),
          });
        }
        currentHeading = ownText;
        currentSectionId = block.id;
        currentSectionLines = [];
        headings.push(ownText);
        bodyLines.push(ownText);
      } else if (ownText) {
        currentSectionLines.push(ownText);
        bodyLines.push(ownText);
      } else if (block.flavour === 'affine:latex') {
        const latex = ((block.props as { latex?: string })?.latex ?? '').trim();
        if (latex) {
          currentSectionLines.push(latex);
          bodyLines.push(latex);
        }
      }

      if (activeBlockId && block.id === activeBlockId) {
        activeSectionHeading = currentHeading;
        activeParagraph = ownText || collectBlockText(block);
      }

      if (Array.isArray(block.children)) {
        for (const child of block.children) {
          walkPageChildren(child);
        }
      }
    };

    for (const note of noteBlocks) {
      walkPageChildren(note);
    }

    if (currentSectionLines.length > 0 || sections.length === 0) {
      sections.push({
        blockId: currentSectionId,
        heading: currentHeading,
        body: currentSectionLines.join('\n').trim(),
      });
    }

    if (!activeParagraph && bodyLines.length > 0) {
      activeParagraph = bodyLines[bodyLines.length - 1];
      activeSectionHeading = currentHeading;
    }

    const fullText = bodyLines.join('\n').trim();
    const wordCount = fullText
      ? fullText.split(/\s+/).filter(Boolean).length
      : 0;
    const citationKeysPresent = extractCitationKeys(fullText);

    return {
      draft: {
        docId: doc.id,
        title,
        fullText,
        wordCount,
        headings,
        sections,
        activeSectionHeading,
        activeParagraph,
        citationKeysPresent,
        fingerprint: hashString(`${title}:${fullText}`),
      },
      embeddedSurfaceRefIds,
      embeddedDocIds,
    };
  }

  /**
   * Collect all relevant Canvas materials from:
   * - Current doc's Edgeless canvas (EdgelessOnly notes, shapes, frames, mindmaps, edgeless-text, images, bookmarks, linked docs)
   * - Workspace Edgeless / Canvas boards (via DocsService)
   * - Research Bin snippets (KnowledgeGapService)
   */
  collectCanvasMaterials(
    activeDoc: Doc,
    sourceMode: PageCanvasSourceMode,
    targetCanvasDocId?: string
  ): {
    materials: CanvasMaterialItem[];
    availableCanvasDocs: Array<{
      id: string;
      title: string;
      isCurrent: boolean;
    }>;
  } {
    const materials: CanvasMaterialItem[] = [];
    const seenKeys = new Set<string>();
    const availableCanvasDocs: Array<{
      id: string;
      title: string;
      isCurrent: boolean;
    }> = [
      {
        id: activeDoc.id,
        title: `${activeDoc.meta$?.value?.title?.trim() || 'Current Document'} (This Doc Canvas)`,
        isCurrent: true,
      },
    ];

    const pushMaterial = (item: CanvasMaterialItem) => {
      const dedupeKey = `${item.kind}:${item.sourceDocId}:${hashString(item.title + item.fullText)}`;
      if (seenKeys.has(dedupeKey)) return;
      seenKeys.add(dedupeKey);
      materials.push(item);
    };

    const extractFromStore = (
      store: Store,
      sourceDocId: string,
      sourceDocTitle: string,
      isCurrentDoc: boolean
    ) => {
      const extracted = this.extractor.extractNodes(store);
      for (const node of extracted) {
        if (node.isExcluded) continue;

        // For the Page doc itself, only treat Edgeless-specific items as Canvas materials
        // so the user's own Page paragraphs are NOT treated as Canvas reference notes.
        if (isCurrentDoc && node.kind === 'note') {
          const rawBlock = store.getBlock?.(node.id)?.model;
          const displayMode = (
            rawBlock?.props as { displayMode?: NoteDisplayMode } | undefined
          )?.displayMode;
          if (displayMode !== NoteDisplayMode.EdgelessOnly) {
            continue;
          }
        }

        const kindMap: Record<string, CanvasMaterialKind> = {
          note: 'canvas_note',
          shape: 'shape',
          'edgeless-text': 'edgeless_text',
          'linked-doc': 'linked_doc',
          'synced-doc': 'linked_doc',
          image: 'image',
          bookmark: 'bookmark',
          embed: 'bookmark',
        };
        const kind: CanvasMaterialKind = kindMap[node.kind] ?? 'canvas_note';
        const fullText = node.fullText || `${node.title}\n${node.description}`;
        if (!fullText.trim()) continue;

        const citeMatch = fullText.match(/\[@([a-zA-Z0-9_.:-]+)\]/);

        pushMaterial({
          id: `cm:${sourceDocId}:${node.id}`,
          kind,
          title: node.title || 'Canvas Note',
          excerpt: fullText.slice(0, 260),
          fullText,
          sourceDocId,
          sourceDocTitle,
          isFromCurrentDoc: isCurrentDoc,
          blockId: node.id,
          surfaceRefFlavour: node.kind === 'shape' ? 'shape' : undefined,
          methodology: fullText.match(METHODOLOGY_HINT_RX)?.[0],
          population: fullText.match(POPULATION_HINT_RX)?.[0],
          limitations: LIMITATION_RX.test(fullText)
            ? fullText.slice(0, 200)
            : undefined,
          citationKey: citeMatch?.[1],
          tags: node.tags,
        });
      }

      // Extract Frames
      const frames = (store.getBlocksByFlavour?.('affine:frame') ??
        []) as Array<{
        model: BlockModel;
      }>;
      for (const { model } of frames) {
        const props = model.props as {
          title?: { toString?: () => string } | string;
        };
        const frameTitle =
          typeof props.title === 'string'
            ? props.title.trim()
            : (props.title?.toString?.().trim() ?? '');
        const childText = collectBlockText(model);
        const full = [frameTitle, childText].filter(Boolean).join('\n').trim();
        if (!full || full.length < 3) continue;
        pushMaterial({
          id: `cm:frame:${sourceDocId}:${model.id}`,
          kind: 'frame',
          title: frameTitle || 'Canvas Frame',
          excerpt: full.slice(0, 260),
          fullText: full,
          sourceDocId,
          sourceDocTitle,
          isFromCurrentDoc: isCurrentDoc,
          blockId: model.id,
          surfaceRefFlavour: 'affine:frame',
          methodology: full.match(METHODOLOGY_HINT_RX)?.[0],
          population: full.match(POPULATION_HINT_RX)?.[0],
          tags: ['frame', 'visual'],
        });
      }

      // Extract Mindmap trees on Surface
      const surface = getSurfaceBlock(store) as SurfaceBlockModel | null;
      if (surface && typeof surface.getElementsByType === 'function') {
        const mindmaps = (surface.getElementsByType('mindmap') ?? []) as Array<{
          id: string;
          children?: any;
        }>;
        for (const mm of mindmaps) {
          const texts = collectMindmapTexts(mm.children ?? mm);
          if (texts.length === 0) continue;
          const rootTitle = texts[0] || 'Canvas Mind Map';
          const full = texts.join(' — ');
          pushMaterial({
            id: `cm:mindmap:${sourceDocId}:${mm.id}`,
            kind: 'mindmap',
            title: rootTitle,
            excerpt: full.slice(0, 260),
            fullText: full,
            sourceDocId,
            sourceDocTitle,
            isFromCurrentDoc: isCurrentDoc,
            blockId: mm.id,
            surfaceRefFlavour: 'mindmap',
            methodology: full.match(METHODOLOGY_HINT_RX)?.[0],
            population: full.match(POPULATION_HINT_RX)?.[0],
            tags: ['mindmap', 'visual'],
          });
        }
      }
    };

    // 1. Always inspect current doc's canvas when mode includes it
    if (
      sourceMode === 'current_doc_canvas' ||
      sourceMode === 'all_workspace_canvas' ||
      (sourceMode === 'specific_canvas_doc' &&
        targetCanvasDocId === activeDoc.id)
    ) {
      if (activeDoc.blockSuiteDoc) {
        extractFromStore(
          activeDoc.blockSuiteDoc,
          activeDoc.id,
          activeDoc.meta$?.value?.title?.trim() || 'This Canvas',
          true
        );
      }
    }

    // 2. Inspect other workspace Canvas / Edgeless docs via DocsService
    const docsSvc = this.resolvedDocsService;
    if (docsSvc) {
      const records = docsSvc.list.docs$.value ?? [];
      const candidateRecords = records.filter(r => {
        if (r.id === activeDoc.id) return false;
        const meta = r.meta$.value;
        if (meta?.trash) return false;
        return true;
      });

      const isRecordEdgeless = (
        r: {
          getPrimaryMode?: () => string;
        } & Record<string, any>
      ) =>
        (typeof r.getPrimaryMode === 'function'
          ? r.getPrimaryMode()
          : ((r['primaryMode$'] as { value?: string } | undefined)?.value ??
            (r['mode$'] as { value?: string } | undefined)?.value)) ===
        'edgeless';

      // Populate selector list with Edgeless / Research docs prioritized first
      const sortedCandidates = [...candidateRecords].sort((a, b) => {
        const aEdgeless = isRecordEdgeless(a as any) ? 0 : 1;
        const bEdgeless = isRecordEdgeless(b as any) ? 0 : 1;
        return aEdgeless - bEdgeless;
      });

      for (const rec of sortedCandidates.slice(0, 20)) {
        const recTitle = rec.meta$.value?.title?.trim() || 'Untitled Board';
        const isEdgeless = isRecordEdgeless(rec as any);
        availableCanvasDocs.push({
          id: rec.id,
          title: isEdgeless ? `${recTitle} (Canvas)` : recTitle,
          isCurrent: false,
        });
      }

      const docsToScan =
        sourceMode === 'current_doc_canvas'
          ? []
          : sourceMode === 'specific_canvas_doc' && targetCanvasDocId
            ? sortedCandidates.filter(r => r.id === targetCanvasDocId)
            : // In all_workspace_canvas mode, inspect edgeless boards first (up to 12 docs)
              sortedCandidates
                .filter(
                  r =>
                    isRecordEdgeless(r as any) || Boolean(docsSvc.loaded(r.id))
                )
                .slice(0, 12);

      for (const rec of docsToScan) {
        const alreadyLoaded = docsSvc.loaded(rec.id);
        let handle = alreadyLoaded;
        let shouldRelease = false;
        try {
          if (!handle) {
            handle = docsSvc.open(rec.id);
            shouldRelease = true;
          }
          const store = handle.doc.blockSuiteDoc;
          if (store) {
            const title = rec.meta$.value?.title?.trim() || 'Workspace Canvas';
            extractFromStore(store, rec.id, title, false);
          }
        } catch {
          // Ignore unloaded/unreadable docs cleanly
        } finally {
          if (shouldRelease && handle) {
            try {
              handle.release();
            } catch {
              // ignore release errors
            }
          }
        }
      }
    }

    // 3. Include Research Bin snippets when in all_workspace_canvas mode
    if (sourceMode === 'all_workspace_canvas') {
      const bin = this.resolvedKnowledgeGapService?.binSnippets$.value ?? [];
      for (const snip of bin) {
        pushMaterial({
          id: `cm:bin:${snip.id}`,
          kind: 'bin_snippet',
          title: snip.sourceTitle || 'Research Bin Snippet',
          excerpt: snip.excerpt.slice(0, 260),
          fullText: snip.comment
            ? `${snip.excerpt}\nNote: ${snip.comment}`
            : snip.excerpt,
          sourceDocId: snip.docId || snip.sourceId,
          sourceDocTitle: 'Research Bin',
          isFromCurrentDoc: false,
          blockId: snip.blockId,
          methodology: snip.methodology,
          population: snip.population,
          limitations: LIMITATION_RX.test(snip.excerpt)
            ? snip.excerpt
            : undefined,
          tags: snip.tags,
        });
      }
    }

    return { materials, availableCanvasDocs };
  }

  /**
   * Run live Page Writing Gap Analysis: compare what's currently written
   * in the Page draft against the collected Canvas materials.
   */
  analyzePageWriting(doc: Doc): PageWritingGapSnapshot {
    const modePref = this.sourceModeByDoc.get(doc.id) ?? {
      mode: 'all_workspace_canvas' as PageCanvasSourceMode,
    };
    const activeBlockId = this.activeBlockByDoc.get(doc.id);

    const { draft, embeddedSurfaceRefIds, embeddedDocIds } =
      this.extractPageDraft(doc, activeBlockId);

    const { materials, availableCanvasDocs } = this.collectCanvasMaterials(
      doc,
      modePref.mode,
      modePref.targetDocId
    );

    const dismissedSet = this.dismissedByDoc.get(doc.id) ?? new Set<string>();
    const aiMap = this.aiSynthesizedByDocAndItem.get(doc.id);

    const draftLower = draft.fullText.toLowerCase();
    const draftTerms = new Set(
      tokenizeSemanticTerms(`${draft.title} ${draft.fullText}`)
    );
    const activeCtxTerms = new Set(
      tokenizeSemanticTerms(
        `${draft.activeSectionHeading} ${draft.activeParagraph}`
      )
    );

    const activeQueryText =
      draft.activeParagraph.trim().length > 0
        ? `${draft.activeSectionHeading} ${draft.activeParagraph}`
        : `${draft.title} ${draft.fullText}`;

    const makePseudoNode = (
      id: string,
      title: string,
      description: string,
      tags: string[]
    ): ExtractedIdeaNode => ({
      id,
      kind: 'note',
      title,
      description,
      tags,
      fullText: `${title}\n${description}`,
      contentHash: hashString(title + description),
      xywh: { x: 0, y: 0, w: 100, h: 100 },
      createdAt: '',
      updatedAt: '',
      permanentNeighborIds: [],
      isLocked: false,
      isExcluded: false,
    });

    const semanticVectors =
      activeQueryText.trim().length > 0 && materials.length > 0
        ? this.embedding.computeLocalEmbeddings([
            makePseudoNode(
              '__active_ctx__',
              draft.activeSectionHeading || draft.title,
              activeQueryText,
              []
            ),
            ...materials.map(m =>
              makePseudoNode(m.id, m.title, m.fullText, m.tags)
            ),
          ])
        : new Map<string, number[]>();
    const activeVec = semanticVectors.get('__active_ctx__') ?? [];

    const suggestions: PageMissingMaterialSuggestion[] = [];

    for (const mat of materials) {
      const matTermsRaw = tokenizeSemanticTerms(`${mat.title} ${mat.fullText}`);
      const distinctiveTerms = Array.from(
        new Set(matTermsRaw.filter(t => t.length >= 4))
      ).slice(0, 14);

      const matchedTerms = distinctiveTerms.filter(
        t => draftTerms.has(t) || draftLower.includes(t)
      );
      const missingTerms = distinctiveTerms.filter(
        t => !matchedTerms.includes(t)
      );

      const termRatio =
        distinctiveTerms.length > 0
          ? matchedTerms.length / distinctiveTerms.length
          : draftLower.includes(mat.title.toLowerCase())
            ? 1
            : 0;

      const isVisualAlreadyEmbedded = Boolean(
        (mat.blockId && embeddedSurfaceRefIds.has(mat.blockId)) ||
        (!mat.isFromCurrentDoc && embeddedDocIds.has(mat.sourceDocId))
      );

      const citeAlreadyPresent = Boolean(
        mat.citationKey && draft.citationKeysPresent.includes(mat.citationKey)
      );

      const coverageRatio = isVisualAlreadyEmbedded
        ? Math.max(0.85, termRatio)
        : Math.min(1, termRatio + (citeAlreadyPresent ? 0.25 : 0));

      let status: PageMissingMaterialSuggestion['status'];
      if (dismissedSet.has(mat.id)) {
        status = 'dismissed';
      } else if (coverageRatio >= 0.52 || isVisualAlreadyEmbedded) {
        status = 'covered';
      } else if (coverageRatio >= 0.24) {
        status = 'partial';
      } else {
        status = 'missing';
      }

      // Compute relevance to current writing section / cursor context
      const activeOverlap = distinctiveTerms.filter(t =>
        activeCtxTerms.has(t)
      ).length;
      const matVec = semanticVectors.get(mat.id) ?? [];
      const activeSim =
        activeVec.length > 0 && matVec.length > 0
          ? Math.max(
              0,
              this.embedding.calculateCosineSimilarity(activeVec, matVec)
            )
          : 0;
      const matchesActiveSection =
        draft.activeParagraph.trim().length > 8 &&
        (activeOverlap >= 2 || activeSim >= 0.24);

      const relevanceScore = Number(
        (
          (matchesActiveSection ? 0.45 : 0) +
          activeSim * 0.35 +
          (1 - coverageRatio) * 0.2
        ).toFixed(3)
      );

      const canEmbedVisual = Boolean(
        mat.isFromCurrentDoc &&
        mat.blockId &&
        (mat.kind === 'frame' ||
          mat.kind === 'mindmap' ||
          mat.kind === 'shape') &&
        !embeddedSurfaceRefIds.has(mat.blockId)
      );
      const canEmbedCanvasDoc = Boolean(
        !mat.isFromCurrentDoc &&
        mat.sourceDocId &&
        mat.kind !== 'bin_snippet' &&
        !embeddedDocIds.has(mat.sourceDocId)
      );

      const reasonMissing =
        status === 'covered'
          ? 'Already reflected in your current Page draft.'
          : canEmbedVisual
            ? `${mat.kind === 'mindmap' ? 'Mind map' : mat.kind === 'frame' ? 'Frame' : 'Diagram'} "${mat.title}" on your canvas is not yet embedded or discussed here.`
            : missingTerms.length > 0
              ? `Canvas material covers ${missingTerms.slice(0, 4).join(', ')} — not yet mentioned in your draft${
                  matchesActiveSection && draft.activeSectionHeading
                    ? ` (relevant to "${draft.activeSectionHeading}")`
                    : ''
                }.`
              : `Evidence from "${mat.title}" (${mat.sourceDocTitle}) is not yet included in your draft.`;

      const recommendedAction =
        status === 'covered'
          ? 'Covered in draft'
          : canEmbedVisual
            ? `Embed "${mat.title}" diagram or insert summary`
            : mat.citationKey && !citeAlreadyPresent
              ? `Add point & cite [@${mat.citationKey}]`
              : matchesActiveSection && draft.activeSectionHeading
                ? `Add to "${draft.activeSectionHeading}"`
                : 'Insert evidence into draft';

      const bodyExcerpt = mat.fullText
        .replace(/\n+/g, ' ')
        .trim()
        .slice(0, 320);
      const citeSuffix =
        mat.citationKey && !citeAlreadyPresent ? ` [@${mat.citationKey}]` : '';
      const readyToInsertText =
        mat.title &&
        !bodyExcerpt.toLowerCase().startsWith(mat.title.toLowerCase())
          ? `${mat.title}: ${bodyExcerpt}${citeSuffix} (Source: ${mat.sourceDocTitle})`
          : `${bodyExcerpt}${citeSuffix}`;

      suggestions.push({
        id: mat.id,
        material: mat,
        status,
        coverageRatio: Number(coverageRatio.toFixed(2)),
        matchesActiveSection,
        relevanceScore,
        reasonMissing,
        recommendedAction,
        readyToInsertText,
        aiSynthesizedText: aiMap?.get(mat.id),
        matchedTerms,
        missingTerms: missingTerms.slice(0, 6),
        canEmbedVisual,
        canEmbedCanvasDoc,
      });
    }

    // Prioritize: active-section missing first, then missing, then partial, then covered/dismissed
    const rankOrder: Record<PageMissingMaterialSuggestion['status'], number> = {
      missing: 0,
      partial: 1,
      covered: 2,
      dismissed: 3,
    };
    suggestions.sort((a, b) => {
      if (rankOrder[a.status] !== rankOrder[b.status]) {
        return rankOrder[a.status] - rankOrder[b.status];
      }
      if (a.matchesActiveSection !== b.matchesActiveSection) {
        return a.matchesActiveSection ? -1 : 1;
      }
      return b.relevanceScore - a.relevanceScore;
    });

    // Build facet & conflict reminders comparing Canvas materials against Draft
    const facetReminders = this.computeFacetReminders(draft, materials);

    const activeMaterials = suggestions.filter(s => s.status !== 'dismissed');
    const coveredCount = activeMaterials.filter(
      s => s.status === 'covered'
    ).length;
    const partialCount = activeMaterials.filter(
      s => s.status === 'partial'
    ).length;
    const missingCount = activeMaterials.filter(
      s => s.status === 'missing'
    ).length;
    const weightedCovered = coveredCount + partialCount * 0.5;
    const coveragePercent =
      activeMaterials.length > 0
        ? Math.round((weightedCovered / activeMaterials.length) * 100)
        : 0;

    const snap: PageWritingGapSnapshot = {
      docId: doc.id,
      timestamp: new Date().toISOString(),
      sourceMode: modePref.mode,
      targetCanvasDocId: modePref.targetDocId,
      availableCanvasDocs,
      draft,
      totalCanvasMaterials: activeMaterials.length,
      coveredCount,
      partialCount,
      missingCount,
      coveragePercent,
      suggestions,
      facetReminders,
      dismissedIds: Array.from(dismissedSet),
      isUpdating: false,
      lastError: null,
    };

    this.getSnapshot$(doc.id).next(snap);
    return snap;
  }

  private computeFacetReminders(
    draft: PageDraftExtract,
    materials: CanvasMaterialItem[]
  ): PageFacetReminder[] {
    const reminders: PageFacetReminder[] = [];
    const draftLower = draft.fullText.toLowerCase();

    // 1. Methodologies present in canvas but absent in draft
    const methSources = new Map<string, CanvasMaterialItem[]>();
    const popSources = new Map<string, CanvasMaterialItem[]>();
    const limitationItems: CanvasMaterialItem[] = [];
    const questionItems: CanvasMaterialItem[] = [];
    const posItems: CanvasMaterialItem[] = [];
    const negItems: CanvasMaterialItem[] = [];

    for (const m of materials) {
      const mMatches = m.fullText.match(METHODOLOGY_HINT_RX) ?? [];
      for (const hit of mMatches) {
        const key = hit.toLowerCase();
        const arr = methSources.get(key) ?? [];
        arr.push(m);
        methSources.set(key, arr);
      }

      const pMatches = m.fullText.match(POPULATION_HINT_RX) ?? [];
      for (const hit of pMatches) {
        const key = hit.toLowerCase();
        const arr = popSources.get(key) ?? [];
        arr.push(m);
        popSources.set(key, arr);
      }

      if (LIMITATION_RX.test(m.fullText)) limitationItems.push(m);
      if (QUESTION_RX.test(m.fullText)) questionItems.push(m);
      if (POSITIVE_RX.test(m.fullText)) posItems.push(m);
      if (NEGATIVE_RX.test(m.fullText)) negItems.push(m);
    }

    // Highest priority: surface conflicting findings, limitations, and open questions first
    if (
      posItems.length > 0 &&
      negItems.length > 0 &&
      !/\b(however|contrast|contradict|mixed|whereas|conversely|conflict)\b/i.test(
        draft.fullText
      )
    ) {
      const p = posItems[0];
      const n = negItems[0];
      if (p.id !== n.id) {
        reminders.push({
          id: `rem:conflict:${p.id}:${n.id}`,
          category: 'conflict',
          title: 'Reconcile conflicting canvas findings',
          detail: `"${p.title}" reports supportive effects while "${n.title}" reports null or negative outcomes. Address both in your draft rather than citing one side.`,
          sourceMaterialIds: [p.id, n.id],
          sourceTitles: [p.title, n.title],
          suggestedAdditionText: `While ${p.title} observes positive gains (${p.excerpt.slice(0, 120)}), contrasting evidence in ${n.title} reports mixed/null effects (${n.excerpt.slice(0, 120)}), potentially due to methodological or cohort differences.`,
        });
      }
    }

    if (
      limitationItems.length > 0 &&
      !/\b(limitation|caveat|shortcoming|generaliz|sample size|bias)\b/i.test(
        draft.fullText
      )
    ) {
      reminders.push({
        id: 'rem:limitations',
        category: 'limitation',
        title: 'Add limitations / caveats noted on canvas',
        detail: `${limitationItems.length} canvas material(s) note methodological limitations (${limitationItems[0].title}), but your draft does not state limitations yet.`,
        sourceMaterialIds: limitationItems.map(i => i.id),
        sourceTitles: limitationItems.map(i => i.title),
        suggestedAdditionText: `Limitations noted across collected materials: ${limitationItems
          .slice(0, 2)
          .map(i => `${i.title} (${i.excerpt.slice(0, 140)})`)
          .join('; ')}.`,
      });
    }

    if (
      questionItems.length > 0 &&
      draft.wordCount > 15 &&
      !draft.fullText.includes('?')
    ) {
      const q = questionItems[0];
      reminders.push({
        id: `rem:question:${q.id}`,
        category: 'unanswered_question',
        title: 'Address open research question from canvas',
        detail: `"${q.title}" raises an unresolved question that fits your discussion / future work section.`,
        sourceMaterialIds: [q.id],
        sourceTitles: [q.title],
        suggestedAdditionText: `Open question from canvas (${q.title}): ${q.excerpt.slice(0, 200)}`,
      });
    }

    for (const [meth, items] of methSources.entries()) {
      if (!draftLower.includes(meth)) {
        reminders.push({
          id: `rem:meth:${meth}`,
          category: 'methodology',
          title: `Mention methodology from canvas: ${meth}`,
          detail: `${items.length} canvas material(s) (${items
            .slice(0, 2)
            .map(i => i.title)
            .join(
              ', '
            )}) reference "${meth}", which is not yet discussed in your writing.`,
          sourceMaterialIds: items.map(i => i.id),
          sourceTitles: items.map(i => i.title),
          suggestedAdditionText: `From canvas materials, ${meth} evidence (${items[0].title}: ${items[0].excerpt.slice(0, 180)}) informs this section.`,
        });
      }
    }

    for (const [pop, items] of popSources.entries()) {
      if (!draftLower.includes(pop)) {
        reminders.push({
          id: `rem:pop:${pop}`,
          category: 'population',
          title: `Cohort/context missing: ${pop}`,
          detail: `Your canvas materials examine "${pop}" (${items[0].title}), currently unmentioned in the draft.`,
          sourceMaterialIds: items.map(i => i.id),
          sourceTitles: items.map(i => i.title),
          suggestedAdditionText: `Context note from canvas: evidence involving ${pop} highlights that ${items[0].excerpt.slice(0, 180)}`,
        });
      }
    }

    return reminders.slice(0, 6);
  }

  /**
   * Optional backend Gemini synthesis producing a cohesive bridging paragraph
   * strictly grounded in the chosen missing Canvas material and current draft section.
   */
  async synthesizeSuggestion(
    doc: Doc,
    suggestionId: string
  ): Promise<string | null> {
    const snap = this.getSnapshot$(doc.id).value;
    const item = snap.suggestions.find(s => s.id === suggestionId);
    if (!item) return null;

    if (!this.isCloudWorkspace || !this.server) {
      return item.readyToInsertText;
    }

    try {
      const res = await this.server.fetch(
        `/api/research/workspaces/${encodeURIComponent(this.workspaceId)}/knowledge-gaps/writing-coach`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            draftTitle: snap.draft.title,
            activeSectionHeading: snap.draft.activeSectionHeading,
            surroundingParagraph: snap.draft.activeParagraph.slice(0, 900),
            materialTitle: item.material.title,
            materialSourceDocTitle: item.material.sourceDocTitle,
            materialText: item.material.fullText.slice(0, 1500),
            citationKey: item.material.citationKey,
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as { suggestedParagraph?: string };
        if (data.suggestedParagraph?.trim()) {
          let map = this.aiSynthesizedByDocAndItem.get(doc.id);
          if (!map) {
            map = new Map();
            this.aiSynthesizedByDocAndItem.set(doc.id, map);
          }
          map.set(suggestionId, data.suggestedParagraph.trim());
          this.analyzePageWriting(doc);
          return data.suggestedParagraph.trim();
        }
      }
    } catch {
      // Fallback safely to deterministic grounded excerpt
    }
    return item.readyToInsertText;
  }

  /**
   * Attach a debounced watcher to a Page Mode doc so missing-from-canvas
   * suggestions update live as the user writes.
   */
  attachPageWritingWatcher(doc: Doc): () => void {
    const store = doc.blockSuiteDoc;
    if (!store) return () => undefined;

    this.analyzePageWriting(doc);

    const schedule = () => {
      const prev = this.debounceTimers.get(doc.id);
      if (prev) clearTimeout(prev);
      this.debounceTimers.set(
        doc.id,
        setTimeout(() => {
          this.debounceTimers.delete(doc.id);
          this.analyzePageWriting(doc);
        }, 550)
      );
    };

    const subBlock = store.slots?.blockUpdated?.subscribe(evt => {
      if (
        evt.type === 'add' ||
        evt.type === 'delete' ||
        evt.type === 'update'
      ) {
        schedule();
      }
    });

    const surface = getSurfaceBlock(store) as SurfaceBlockModel | null;
    const subSurfAdd = surface?.elementAdded?.subscribe(schedule);
    const subSurfUpd = surface?.elementUpdated?.subscribe(schedule);

    return () => {
      const prev = this.debounceTimers.get(doc.id);
      if (prev) {
        clearTimeout(prev);
        this.debounceTimers.delete(doc.id);
      }
      subBlock?.unsubscribe();
      subSurfAdd?.unsubscribe();
      subSurfUpd?.unsubscribe();
    };
  }
}
