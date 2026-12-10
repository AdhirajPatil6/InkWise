import type { Store } from '@blocksuite/affine/store';
import { Service } from '@toeverything/infra';

import {
  hashString,
  IdeaExtractorService,
} from '../../idea-intelligence/services/extractor';
import type {
  LiteratureReviewEntryObjectType,
  ResearchPaperAnnotationObjectType,
  ResearchPaperObjectType,
} from '../../research/types';
import type {
  ResearchScopeSelection,
  ResearchSnippet,
  ScopedEvidenceSource,
} from '../types';

export interface ScopeCollectionInput {
  scope: ResearchScopeSelection;
  canvasStore?: Store | null;
  canvasDocTitle?: string;
  binSnippets?: ResearchSnippet[];
  papers?: ResearchPaperObjectType[];
  annotationsByPaperId?: Record<string, ResearchPaperAnnotationObjectType[]>;
  literatureEntries?: LiteratureReviewEntryObjectType[];
}

export interface CollectedScopeBundle {
  sources: ScopedEvidenceSource[];
  snippets: ResearchSnippet[];
  fingerprint: string;
  scopeDescription: string;
}

const METHODOLOGY_HINT_RX =
  /\b(randomized controlled trial|rct|qualitative|quantitative|mixed[- ]methods|longitudinal|cross[- ]sectional|case study|meta[- ]analysis|ethnograph|ablation|simulation|benchmark|survey|interview|cohort|observational|quasi[- ]experimental)\b/i;

const POPULATION_HINT_RX =
  /\b(undergraduate|graduate students|k-?12|children|pediatric|adolescents|older adults|elderly|clinicians|patients|physicians|developers|engineers|enterprise|small business|smb|rural|low[- ]income|novices|experts)\b/i;

const REGION_HINT_RX =
  /\b(north america|united states|usa|europe|uk|united kingdom|east asia|china|japan|south asia|india|africa|latin america|middle east|global south|australia)\b/i;

function extractFirstMatch(text: string, rx: RegExp): string | undefined {
  const m = text.match(rx);
  return m ? m[0].trim() : undefined;
}

function splitIntoEvidenceSnippets(
  text: string,
  meta: Omit<ResearchSnippet, 'id' | 'excerpt'>
): ResearchSnippet[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  const paragraphs = cleaned
    .split(/\n{2,}|(?<=[.!?])\s+(?=[A-Z0-9])/)
    .map(p => p.trim())
    .filter(p => p.length >= 16);

  const chunks =
    paragraphs.length > 0 ? paragraphs.slice(0, 8) : [cleaned.slice(0, 500)];

  return chunks.map((excerpt, idx) => ({
    ...meta,
    id: `snip:${meta.sourceId}:${idx}:${hashString(excerpt)}`,
    excerpt: excerpt.slice(0, 600),
    methodology:
      meta.methodology ?? extractFirstMatch(excerpt, METHODOLOGY_HINT_RX),
    population:
      meta.population ?? extractFirstMatch(excerpt, POPULATION_HINT_RX),
  }));
}

export class ScopeCollectorService extends Service {
  constructor(
    private readonly extractor: IdeaExtractorService = new IdeaExtractorService()
  ) {
    super();
  }

  collect(input: ScopeCollectionInput): CollectedScopeBundle {
    const { scope } = input;
    const sources: ScopedEvidenceSource[] = [];
    const snippets: ResearchSnippet[] = [];

    if (
      scope.scopeType === 'entire_canvas' ||
      scope.scopeType === 'selected_canvas_objects'
    ) {
      if (input.canvasStore) {
        const extracted = this.extractor.extractNodes(input.canvasStore);
        const selectedSet =
          scope.scopeType === 'selected_canvas_objects'
            ? new Set(scope.selectedCanvasNodeIds ?? [])
            : null;

        const filtered = selectedSet
          ? extracted.filter(n => selectedSet.has(n.id))
          : extracted.filter(n => !n.isExcluded);

        for (const node of filtered) {
          const text = node.fullText || `${node.title}\n${node.description}`;
          const source: ScopedEvidenceSource = {
            id: node.id,
            kind: 'canvas_node',
            title: node.title || 'Canvas Note',
            docId: node.linkedDocId ?? scope.canvasDocId,
            blockId: node.id,
            methodology: extractFirstMatch(text, METHODOLOGY_HINT_RX),
            population: extractFirstMatch(text, POPULATION_HINT_RX),
            region: extractFirstMatch(text, REGION_HINT_RX),
            fullText: text,
            tags: node.tags,
            createdAt: node.createdAt,
            updatedAt: node.updatedAt,
          };
          sources.push(source);

          const nodeSnips = splitIntoEvidenceSnippets(text, {
            sourceId: source.id,
            sourceKind: 'canvas_node',
            sourceTitle: source.title,
            docId: source.docId,
            blockId: node.id,
            methodology: source.methodology,
            population: source.population,
            tags: node.tags,
            createdAt: node.createdAt,
          });
          snippets.push(...nodeSnips);
        }
      }

      return this.finalize(
        sources,
        snippets,
        scope.scopeType === 'entire_canvas'
          ? `Entire Research Canvas (${input.canvasDocTitle || scope.canvasDocId || 'Active Canvas'})`
          : `Selected Canvas Objects (${sources.length} selected)`
      );
    }

    if (scope.scopeType === 'research_bin_snippets') {
      const bin = input.binSnippets ?? [];
      const selectedSet =
        scope.selectedSnippetIds && scope.selectedSnippetIds.length > 0
          ? new Set(scope.selectedSnippetIds)
          : null;
      const chosen = selectedSet ? bin.filter(s => selectedSet.has(s.id)) : bin;

      const bySource = new Map<string, ResearchSnippet[]>();
      for (const snip of chosen) {
        snippets.push(snip);
        const list = bySource.get(snip.sourceId) ?? [];
        list.push(snip);
        bySource.set(snip.sourceId, list);
      }

      for (const [sourceId, group] of bySource.entries()) {
        const first = group[0];
        const combined = group
          .map(g =>
            g.comment ? `${g.excerpt}\nNote: ${g.comment}` : g.excerpt
          )
          .join('\n\n');
        sources.push({
          id: sourceId,
          kind: first.sourceKind,
          title: first.sourceTitle,
          docId: first.docId,
          paperId: first.paperId,
          blockId: first.blockId,
          methodology:
            group.find(g => g.methodology)?.methodology ??
            extractFirstMatch(combined, METHODOLOGY_HINT_RX),
          population:
            group.find(g => g.population)?.population ??
            extractFirstMatch(combined, POPULATION_HINT_RX),
          region: extractFirstMatch(combined, REGION_HINT_RX),
          fullText: combined,
          tags: Array.from(new Set(group.flatMap(g => g.tags))),
          createdAt: first.createdAt,
          updatedAt: group[group.length - 1].createdAt,
        });
      }

      return this.finalize(
        sources,
        snippets,
        `Selected Research Bin Snippets (${snippets.length} snippets from ${sources.length} sources)`
      );
    }

    if (scope.scopeType === 'paper_collection') {
      const papers = input.papers ?? [];
      const idSet =
        scope.paperIds && scope.paperIds.length > 0
          ? new Set(scope.paperIds)
          : null;

      const filteredPapers = papers.filter(p => {
        if (idSet && !idSet.has(p.id)) return false;
        if (!idSet && scope.projectId && p.projectId !== scope.projectId) {
          return false;
        }
        if (
          !idSet &&
          scope.collectionName &&
          p.collectionName !== scope.collectionName
        ) {
          return false;
        }
        return true;
      });

      for (const p of filteredPapers) {
        const anns = input.annotationsByPaperId?.[p.id] ?? [];
        const analysis =
          (p.aiAnalysis as Record<string, unknown> | null) ?? null;
        const methodology =
          typeof analysis?.proposedMethodology === 'string'
            ? analysis.proposedMethodology
            : undefined;
        const limitationsText = Array.isArray(analysis?.limitations)
          ? analysis.limitations.map(String).join('; ')
          : typeof analysis?.limitations === 'string'
            ? analysis.limitations
            : undefined;

        const bodyParts = [
          p.title,
          p.abstract ?? '',
          typeof analysis?.researchProblem === 'string'
            ? analysis.researchProblem
            : '',
          typeof analysis?.experimentalResults === 'string'
            ? analysis.experimentalResults
            : '',
          limitationsText ? `Limitations: ${limitationsText}` : '',
          p.extractedText ? p.extractedText.slice(0, 4000) : '',
        ].filter(Boolean);
        const fullText = bodyParts.join('\n\n');

        const source: ScopedEvidenceSource = {
          id: `paper:${p.id}`,
          kind: 'research_paper',
          title: p.title,
          paperId: p.id,
          collectionName: p.collectionName ?? undefined,
          projectId: p.projectId ?? undefined,
          authors: Array.isArray(p.authors) ? p.authors.map(String) : [],
          publicationYear: p.publicationYear ?? null,
          venue: p.publication ?? null,
          doi: p.doi ?? null,
          methodology:
            methodology ?? extractFirstMatch(fullText, METHODOLOGY_HINT_RX),
          population: extractFirstMatch(fullText, POPULATION_HINT_RX),
          region: extractFirstMatch(fullText, REGION_HINT_RX),
          timePeriod: p.publicationYear ? String(p.publicationYear) : undefined,
          limitations: limitationsText,
          fullText,
          tags: Array.from(
            new Set([
              ...(Array.isArray(p.keywords) ? p.keywords.map(String) : []),
              ...(Array.isArray(p.tags) ? p.tags.map(String) : []),
            ])
          ),
          createdAt: String(p.createdAt ?? new Date().toISOString()),
          updatedAt: String(p.updatedAt ?? new Date().toISOString()),
        };
        sources.push(source);

        if (anns.length > 0) {
          for (const ann of anns) {
            const excerpt = (ann.selectedText || ann.commentText || '').trim();
            if (!excerpt) continue;
            snippets.push({
              id: `ann:${ann.id}`,
              sourceId: source.id,
              sourceKind: 'research_paper',
              sourceTitle: p.title,
              paperId: p.id,
              annotationId: ann.id,
              pageNumber: ann.pageNumber,
              excerpt,
              comment: ann.commentText ?? undefined,
              methodology:
                source.methodology ??
                extractFirstMatch(excerpt, METHODOLOGY_HINT_RX),
              population:
                source.population ??
                extractFirstMatch(excerpt, POPULATION_HINT_RX),
              tags: source.tags,
              createdAt: String(ann.createdAt ?? source.createdAt),
            });
          }
        }

        const abstractOrTextSnips = splitIntoEvidenceSnippets(
          [
            p.abstract ?? '',
            p.extractedText?.slice(0, 2400) ?? '',
            limitationsText ? `Limitations: ${limitationsText}` : '',
          ]
            .filter(Boolean)
            .join('\n\n'),
          {
            sourceId: source.id,
            sourceKind: 'research_paper',
            sourceTitle: p.title,
            paperId: p.id,
            methodology: source.methodology,
            population: source.population,
            tags: source.tags,
            createdAt: source.createdAt,
          }
        );
        snippets.push(...abstractOrTextSnips);
      }

      const scopeLabel = scope.collectionName
        ? `Paper Collection "${scope.collectionName}"`
        : scope.projectId
          ? `Project Papers (${sources.length})`
          : `Selected Research Papers (${sources.length})`;
      return this.finalize(sources, snippets, scopeLabel);
    }

    if (scope.scopeType === 'literature_matrix') {
      const entries = input.literatureEntries ?? [];
      const papersById = new Map((input.papers ?? []).map(p => [p.id, p]));
      const idSet =
        scope.literatureEntryIds && scope.literatureEntryIds.length > 0
          ? new Set(scope.literatureEntryIds)
          : null;

      const filtered = entries.filter(e => {
        if (idSet && !idSet.has(e.id)) return false;
        if (!idSet && scope.projectId && e.projectId !== scope.projectId) {
          return false;
        }
        return true;
      });

      for (const entry of filtered) {
        const paper = papersById.get(entry.paperId);
        const title = paper?.title ?? `Paper ${entry.paperId.slice(0, 8)}`;
        const parts = [
          entry.objective ? `Objective: ${entry.objective}` : '',
          entry.methodology ? `Methodology: ${entry.methodology}` : '',
          entry.findings ? `Findings: ${entry.findings}` : '',
          entry.limitations ? `Limitations: ${entry.limitations}` : '',
          entry.futureScope ? `Future Scope: ${entry.futureScope}` : '',
          entry.userNotes ? `Notes: ${entry.userNotes}` : '',
        ].filter(Boolean);
        const fullText = parts.join('\n\n');

        const source: ScopedEvidenceSource = {
          id: `matrix:${entry.id}`,
          kind: 'literature_entry',
          title,
          paperId: entry.paperId,
          projectId: entry.projectId,
          authors: Array.isArray(paper?.authors)
            ? paper.authors.map(String)
            : [],
          publicationYear: paper?.publicationYear ?? null,
          venue: paper?.publication ?? null,
          doi: paper?.doi ?? null,
          methodology:
            entry.methodology ??
            extractFirstMatch(fullText, METHODOLOGY_HINT_RX),
          population: extractFirstMatch(fullText, POPULATION_HINT_RX),
          region: extractFirstMatch(fullText, REGION_HINT_RX),
          timePeriod: paper?.publicationYear
            ? String(paper.publicationYear)
            : undefined,
          limitations: entry.limitations ?? undefined,
          fullText,
          tags: Array.isArray(paper?.tags) ? paper.tags.map(String) : [],
          createdAt: String(entry.createdAt ?? new Date().toISOString()),
          updatedAt: String(entry.updatedAt ?? new Date().toISOString()),
        };
        sources.push(source);

        for (const [colLabel, val] of [
          ['Findings', entry.findings],
          ['Limitations', entry.limitations],
          ['Methodology', entry.methodology],
          ['Future Scope', entry.futureScope],
          ['Notes', entry.userNotes],
        ] as const) {
          if (!val?.trim()) continue;
          snippets.push({
            id: `matrix-snip:${entry.id}:${colLabel.toLowerCase().replace(/\s+/g, '_')}`,
            sourceId: source.id,
            sourceKind: 'literature_entry',
            sourceTitle: title,
            paperId: entry.paperId,
            excerpt: `${colLabel}: ${val.trim()}`,
            methodology: source.methodology,
            population: source.population,
            tags: source.tags,
            createdAt: source.createdAt,
          });
        }
      }

      return this.finalize(
        sources,
        snippets,
        `Literature Review Matrix (${sources.length} entries)`
      );
    }

    return this.finalize(sources, snippets, 'Empty Scope');
  }

  private finalize(
    sources: ScopedEvidenceSource[],
    snippets: ResearchSnippet[],
    scopeDescription: string
  ): CollectedScopeBundle {
    const fingerprintRaw = [
      ...sources.map(s => `${s.id}:${hashString(s.fullText)}:${s.updatedAt}`),
      ...snippets.map(sn => `${sn.id}:${hashString(sn.excerpt)}`),
    ]
      .sort()
      .join('|');
    return {
      sources,
      snippets,
      fingerprint: hashString(fingerprintRaw || 'empty'),
      scopeDescription,
    };
  }
}
