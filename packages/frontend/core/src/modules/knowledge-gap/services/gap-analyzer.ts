import { Service } from '@toeverything/infra';

import {
  IdeaEmbeddingService,
  tokenizeSemanticTerms,
} from '../../idea-intelligence/services/embedding';
import { hashString } from '../../idea-intelligence/services/extractor';
import type {
  AnalysisTransparencyMetrics,
  AnalysisVersionDiff,
  ContradictionRecord,
  FacetGapItem,
  GapFeedbackEntry,
  KnowledgeGapAnalysisSnapshot,
  ResearchScopeSelection,
  ResearchSnippet,
  ScopedEvidenceSource,
  SuggestedResearchQuestion,
  ThemeCoverageItem,
} from '../types';
import type { CollectedScopeBundle } from './scope-collector';

const METHODOLOGY_TAXONOMY = [
  'randomized controlled trial',
  'longitudinal study',
  'qualitative interview',
  'quantitative benchmark',
  'meta-analysis',
  'case study',
  'ablation study',
  'observational cohort',
];

const POPULATION_TAXONOMY = [
  'undergraduate students',
  'k-12 learners',
  'older adults / elderly',
  'clinical patients',
  'healthcare clinicians',
  'industry practitioners',
  'low-resource / rural populations',
];

const REGION_TAXONOMY = [
  'North America',
  'Europe',
  'East Asia',
  'South Asia',
  'Africa',
  'Latin America',
  'Global South',
];

const POSITIVE_MARKERS =
  /\b(improve[ds]?|increase[ds]?|effective|outperform[eds]*|significant(?:ly)?\s+(?:gain|higher|better|positive|improve|reduce)|beneficial|confirm[eds]*|support[eds]*|enhance[ds]?|reduce[ds]?\s+error|higher\s+accuracy)\b/i;

const NEGATIVE_MARKERS =
  /\b(fail[eds]*|ineffective|no\s+significant(?:\s+difference|\s+gain|\s+effect|\s+improvement)?|not\s+effective|decrease[ds]?|degrade[ds]?|worse|worsen[eds]*|lower\s+accuracy|insufficient|did\s+not\s+improve|negative\s+impact|contradict[eds]*|null\s+effect)\b/i;

const LIMITATION_RX =
  /\b(limitation|drawback|shortcoming|small\s+sample|short\s+duration|generalizability|bias|confound|lack\s+of|underpowered|restricted\s+to|cannot\s+generalize|future\s+work)\b/i;

const UNANSWERED_QUESTION_RX =
  /(\?$|\b(remains?\s+(?:unclear|unknown|unanswered|open)|open\s+question|not\s+yet\s+(?:known|evaluated|studied)|warrants?\s+further\s+investigation)\b)/i;

const STANDARD_SCOPE_DISCLAIMER =
  'Gap in your collected research (not independently verified against all external academic literature).';

const STANDARD_LIMITATIONS_NOTE =
  'Findings reflect ONLY the selected workspace materials. Absence of evidence inside this selection does not establish absence in published literature.';

const CONFIDENCE_DISCLAIMER =
  'Indicators reflect coverage density and textual signals within the selected collection — not proof of a literature-wide gap.';

function titleCase(str: string): string {
  return str
    .split(/[\s_]+/)
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function makeExcerptRef(snippet: ResearchSnippet) {
  return {
    snippetId: snippet.id,
    sourceId: snippet.sourceId,
    sourceTitle: snippet.sourceTitle,
    excerpt: snippet.excerpt.slice(0, 260),
    pageNumber: snippet.pageNumber,
  };
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map(s => s.trim())
    .filter(s => s.length >= 18);
}

/**
 * Grounded Evidence Coverage, Contradiction Detection, Research Gap Generation,
 * and Version-Diff Analyzer. Never invents papers, DOIs, or authors and preserves
 * all researcher feedback across iterative refreshes.
 */
export class KnowledgeGapAnalyzerService extends Service {
  constructor(
    private readonly embeddingService: IdeaEmbeddingService = new IdeaEmbeddingService()
  ) {
    super();
  }

  analyze(params: {
    scope: ResearchScopeSelection;
    bundle: CollectedScopeBundle;
    previousSnapshot?: KnowledgeGapAnalysisSnapshot | null;
    preserveFeedbackByKey?: Record<string, GapFeedbackEntry>;
  }): KnowledgeGapAnalysisSnapshot {
    const { scope, bundle, previousSnapshot } = params;
    const sources = bundle.sources;
    const snippets = bundle.snippets;
    const feedbackMap: Record<string, GapFeedbackEntry> = {
      ...previousSnapshot?.feedbackByKey,
      ...params.preserveFeedbackByKey,
    };

    const nextVersion = (previousSnapshot?.version ?? 0) + 1;
    const timestamp = new Date().toISOString();
    const analysisId = `gap-${hashString(`${bundle.fingerprint}:${nextVersion}:${timestamp}`)}`;

    const isInsufficient = sources.length < 2 || snippets.length < 2;
    const baseMetrics: AnalysisTransparencyMetrics = {
      scopeType: scope.scopeType,
      scopeDescription: bundle.scopeDescription,
      documentsAnalyzed: sources.length,
      snippetsAnalyzed: snippets.length,
      contradictionsDetected: 0,
      isInsufficient,
      ...(isInsufficient
        ? {
            insufficiencyReason:
              sources.length === 0
                ? 'No documents or snippets match the selected research scope. Select at least 2 sources or add snippets to analyze.'
                : `Only ${sources.length} source (${snippets.length} snippet${snippets.length === 1 ? '' : 's'}) selected. Cross-source coverage and contradiction detection require at least 2 sources with substantive text.`,
          }
        : {}),
      limitationsNote: STANDARD_LIMITATIONS_NOTE,
      confidenceDisclaimer: CONFIDENCE_DISCLAIMER,
    };

    if (sources.length === 0 || (isInsufficient && sources.length < 2)) {
      const emptyThemes =
        sources.length === 1 ? this.analyzeThemes(sources, snippets) : [];
      return {
        analysisId,
        version: nextVersion,
        timestamp,
        collectionFingerprint: bundle.fingerprint,
        hasCollectionChanged: false,
        pendingSourceDeltaCount: 0,
        scope,
        sources,
        snippets,
        metrics: baseMetrics,
        themes: emptyThemes,
        facetGaps: [],
        contradictions: [],
        researchQuestions: [],
        versionDiff: previousSnapshot
          ? this.computeVersionDiff(
              previousSnapshot,
              sources,
              emptyThemes,
              [],
              [],
              feedbackMap
            )
          : null,
        externalRecommendations:
          previousSnapshot?.externalRecommendations ?? [],
        feedbackByKey: feedbackMap,
        linkedCanvasEdges: previousSnapshot?.linkedCanvasEdges ?? [],
        gapMapEnabled: previousSnapshot?.gapMapEnabled ?? true,
        isAnalyzing: false,
        lastError: null,
      };
    }

    // 1. Evidence Coverage Analysis across themes
    const themes = this.analyzeThemes(sources, snippets);

    // 2. Structural Facet Gaps (Populations, Regions, Methodologies, Time Periods, Limitations, Open Questions)
    const rawFacetGaps = this.analyzeFacetGaps(
      sources,
      snippets,
      themes,
      feedbackMap
    );

    // 3. Contradiction Detection (keeping methodology & population/context distinctions explicit)
    const rawContradictions = this.detectContradictions(
      sources,
      snippets,
      feedbackMap
    );
    baseMetrics.contradictionsDetected = rawContradictions.length;

    // 4. AI-distinguished Potential Research Questions & Actionable Next Research
    const researchQuestions = this.generateResearchQuestions(
      themes,
      rawFacetGaps,
      rawContradictions,
      sources,
      feedbackMap
    );

    const versionDiff = previousSnapshot
      ? this.computeVersionDiff(
          previousSnapshot,
          sources,
          themes,
          rawFacetGaps,
          rawContradictions,
          feedbackMap
        )
      : null;

    return {
      analysisId,
      version: nextVersion,
      timestamp,
      collectionFingerprint: bundle.fingerprint,
      hasCollectionChanged: false,
      pendingSourceDeltaCount: 0,
      scope,
      sources,
      snippets,
      metrics: baseMetrics,
      themes,
      facetGaps: rawFacetGaps,
      contradictions: rawContradictions,
      researchQuestions,
      versionDiff,
      externalRecommendations: previousSnapshot?.externalRecommendations ?? [],
      feedbackByKey: feedbackMap,
      linkedCanvasEdges: previousSnapshot?.linkedCanvasEdges ?? [],
      gapMapEnabled: previousSnapshot?.gapMapEnabled ?? true,
      isAnalyzing: false,
      lastError: null,
    };
  }

  private analyzeThemes(
    sources: ScopedEvidenceSource[],
    snippets: ResearchSnippet[]
  ): ThemeCoverageItem[] {
    const snippetsBySource = new Map<string, ResearchSnippet[]>();
    for (const s of snippets) {
      const list = snippetsBySource.get(s.sourceId) ?? [];
      list.push(s);
      snippetsBySource.set(s.sourceId, list);
    }

    const termMap = new Map<
      string,
      {
        sourceIds: Set<string>;
        snippets: ResearchSnippet[];
        score: number;
      }
    >();

    for (const src of sources) {
      const tagBoost = new Set(src.tags.map(t => t.toLowerCase()));
      const docTerms = new Set(
        tokenizeSemanticTerms(
          `${src.title} ${src.tags.join(' ')} ${src.fullText}`
        ).filter(t => !t.includes('_') && t.length >= 4)
      );
      const srcSnips = snippetsBySource.get(src.id) ?? [];

      for (const term of docTerms) {
        const entry = termMap.get(term) ?? {
          sourceIds: new Set<string>(),
          snippets: [],
          score: 0,
        };
        entry.sourceIds.add(src.id);
        entry.score += tagBoost.has(term) ? 2.5 : 1;

        for (const sn of srcSnips) {
          if (
            sn.excerpt.toLowerCase().includes(term) &&
            !entry.snippets.some(x => x.id === sn.id)
          ) {
            entry.snippets.push(sn);
          }
        }
        if (entry.snippets.length === 0 && srcSnips[0]) {
          entry.snippets.push(srcSnips[0]);
        }
        termMap.set(term, entry);
      }
    }

    // Also include explicit tags even if short (< 4 chars)
    for (const src of sources) {
      const srcSnips = snippetsBySource.get(src.id) ?? [];
      for (const tag of src.tags) {
        const clean = tag.trim().toLowerCase();
        if (!clean || clean.length < 2) continue;
        const entry = termMap.get(clean) ?? {
          sourceIds: new Set<string>(),
          snippets: [],
          score: 0,
        };
        entry.sourceIds.add(src.id);
        entry.score += 2.2;
        if (entry.snippets.length === 0 && srcSnips[0]) {
          entry.snippets.push(srcSnips[0]);
        }
        termMap.set(clean, entry);
      }
    }

    const totalDocs = sources.length;
    const wellThreshold = Math.max(2, Math.ceil(totalDocs * 0.45));

    const ranked = Array.from(termMap.entries())
      .map(([term, info]) => {
        const count = info.sourceIds.size;
        const level =
          count >= wellThreshold && count >= 2
            ? ('well_supported' as const)
            : count >= 1
              ? ('weakly_supported' as const)
              : ('unexplored' as const);

        return {
          term,
          count,
          level,
          score: info.score,
          info,
        };
      })
      .sort((a, b) => {
        // Surface mix of strongest well-supported and weakly supported distinct themes
        if (b.count !== a.count) return b.count - a.count;
        return b.score - a.score || a.term.localeCompare(b.term);
      });

    // Pick top well-supported themes AND explicit weakly supported single-source themes
    const well = ranked.filter(r => r.level === 'well_supported').slice(0, 6);
    const weak = ranked.filter(r => r.level === 'weakly_supported').slice(0, 6);
    const combined = [...well, ...weak];

    return combined.map(item => ({
      id: `theme:${item.term}`,
      theme: titleCase(item.term),
      supportLevel: item.level,
      sourceIds: Array.from(item.info.sourceIds),
      snippetIds: item.info.snippets.slice(0, 5).map(s => s.id),
      excerpts: item.info.snippets.slice(0, 4).map(makeExcerptRef),
      coverageLabel:
        item.level === 'well_supported'
          ? `Well-supported (${item.count} of ${totalDocs} collected sources)`
          : `Gap in your collected research — supported by only ${item.count} source`,
      isGapInCollectedResearch: item.level !== 'well_supported',
    }));
  }

  private analyzeFacetGaps(
    sources: ScopedEvidenceSource[],
    snippets: ResearchSnippet[],
    themes: ThemeCoverageItem[],
    feedbackMap: Record<string, GapFeedbackEntry>
  ): FacetGapItem[] {
    const gaps: FacetGapItem[] = [];
    const corpusLower = sources.map(s => s.fullText.toLowerCase()).join('\n');

    const attachFeedback = (
      id: string,
      base: Omit<
        FacetGapItem,
        'id' | 'status' | 'linkedCanvasNodeIds' | 'canvasNoteId'
      >
    ): FacetGapItem => {
      const fb = feedbackMap[id];
      return {
        id,
        ...base,
        status: fb?.gapStatus ?? 'relevant',
        linkedCanvasNodeIds: fb?.linkedCanvasNodeIds ?? [],
        canvasNoteId: fb?.canvasNoteId ?? null,
      };
    };

    // A. Weakly supported themes -> missing depth in collected collection
    const weakThemes = themes.filter(
      t => t.supportLevel === 'weakly_supported'
    );
    if (weakThemes.length > 0) {
      const topWeak = weakThemes[0];
      gaps.push(
        attachFeedback(`gap:weak-theme:${topWeak.theme.toLowerCase()}`, {
          category: 'missing_topic',
          title: `Underrepresented Theme: ${topWeak.theme}`,
          description: `In this collection, "${topWeak.theme}" is discussed in only ${topWeak.sourceIds.length} of ${sources.length} sources. Additional corroborating studies are missing from your collection.`,
          scopeDisclaimer: STANDARD_SCOPE_DISCLAIMER,
          observedValues: weakThemes.map(w => w.theme),
          missingOrUnderrepresented: weakThemes
            .slice(0, 4)
            .map(w => `${w.theme} (${w.sourceIds.length} source)`),
          supportingSourceIds: topWeak.sourceIds,
          supportingSnippetIds: topWeak.snippetIds,
          supportingExcerpts: topWeak.excerpts,
        })
      );
    }

    // B. Methodologies coverage
    const observedMethods = new Set<string>();
    const methodSourceIds = new Set<string>();
    const methodExcerpts: FacetGapItem['supportingExcerpts'] = [];
    for (const src of sources) {
      if (src.methodology) {
        observedMethods.add(src.methodology.toLowerCase());
        methodSourceIds.add(src.id);
      }
      for (const m of METHODOLOGY_TAXONOMY) {
        const keyword = m.split(' ')[0];
        if (src.fullText.toLowerCase().includes(keyword)) {
          observedMethods.add(m);
          methodSourceIds.add(src.id);
          const matchingSnip = snippets.find(
            sn =>
              sn.sourceId === src.id &&
              sn.excerpt.toLowerCase().includes(keyword)
          );
          if (matchingSnip && methodExcerpts.length < 3) {
            methodExcerpts.push(makeExcerptRef(matchingSnip));
          }
        }
      }
    }
    const missingMethods = METHODOLOGY_TAXONOMY.filter(
      m => !observedMethods.has(m)
    ).slice(0, 4);
    if (missingMethods.length > 0) {
      gaps.push(
        attachFeedback('gap:facet:methodology', {
          category: 'underrepresented_methodology',
          title: 'Underrepresented Research Methodologies in Collection',
          description:
            observedMethods.size > 0
              ? `Collected sources rely primarily on ${Array.from(observedMethods).slice(0, 3).join(', ')}. Methodologies not observed in this workspace selection include: ${missingMethods.join(', ')}.`
              : 'Explicit study methodologies were not clearly stated or extracted across the selected sources.',
          scopeDisclaimer: STANDARD_SCOPE_DISCLAIMER,
          observedValues: Array.from(observedMethods),
          missingOrUnderrepresented: missingMethods,
          supportingSourceIds: Array.from(methodSourceIds),
          supportingSnippetIds: methodExcerpts.map(e => e.snippetId),
          supportingExcerpts: methodExcerpts,
        })
      );
    }

    // C. Populations & Sample Cohorts
    const observedPops = new Set<string>();
    const popSourceIds = new Set<string>();
    for (const src of sources) {
      if (src.population) {
        observedPops.add(src.population.toLowerCase());
        popSourceIds.add(src.id);
      }
      for (const p of POPULATION_TAXONOMY) {
        const head = p.split('/')[0].trim().split(' ')[0].toLowerCase();
        if (src.fullText.toLowerCase().includes(head)) {
          observedPops.add(p);
          popSourceIds.add(src.id);
        }
      }
    }
    const missingPops = POPULATION_TAXONOMY.filter(
      p => !observedPops.has(p)
    ).slice(0, 4);
    if (missingPops.length > 0) {
      gaps.push(
        attachFeedback('gap:facet:population', {
          category: 'underrepresented_population',
          title: 'Underrepresented Study Populations in Collection',
          description:
            observedPops.size > 0
              ? `Observed cohorts include ${Array.from(observedPops).slice(0, 3).join(', ')}. Absent from your selected sources: ${missingPops.join(', ')}.`
              : `No explicit participant demographics or target cohorts were detected across the ${sources.length} selected sources.`,
          scopeDisclaimer: STANDARD_SCOPE_DISCLAIMER,
          observedValues: Array.from(observedPops),
          missingOrUnderrepresented: missingPops,
          supportingSourceIds: Array.from(popSourceIds),
          supportingSnippetIds: [],
          supportingExcerpts: [],
        })
      );
    }

    // D. Geographic Regions
    const observedRegions = REGION_TAXONOMY.filter(r =>
      corpusLower.includes(r.toLowerCase())
    );
    const missingRegions = REGION_TAXONOMY.filter(
      r => !corpusLower.includes(r.toLowerCase())
    );
    if (missingRegions.length >= 4) {
      gaps.push(
        attachFeedback('gap:facet:region', {
          category: 'underrepresented_region',
          title: 'Limited Geographic Representation in Collection',
          description:
            observedRegions.length > 0
              ? `Geographic contexts detected only in: ${observedRegions.join(', ')}. Unrepresented regions in your collected sources: ${missingRegions.slice(0, 4).join(', ')}.`
              : 'Geographic context is unspecified across collected sources — regional generalizability inside this collection cannot be verified.',
          scopeDisclaimer: STANDARD_SCOPE_DISCLAIMER,
          observedValues: observedRegions,
          missingOrUnderrepresented: missingRegions.slice(0, 4),
          supportingSourceIds: sources.slice(0, 3).map(s => s.id),
          supportingSnippetIds: [],
          supportingExcerpts: [],
        })
      );
    }

    // E. Time Period Coverage
    const years = new Set<number>();
    for (const src of sources) {
      if (src.publicationYear && src.publicationYear > 1900) {
        years.add(src.publicationYear);
      }
      const matches = src.fullText.match(/\b(19\d{2}|20[0-2]\d)\b/g) ?? [];
      for (const m of matches) years.add(Number(m));
    }
    const sortedYears = Array.from(years).sort((a, b) => a - b);
    if (sortedYears.length > 0) {
      const minY = sortedYears[0];
      const maxY = sortedYears[sortedYears.length - 1];
      const missingYears: string[] = [];
      for (let y = minY; y <= maxY; y++) {
        if (!years.has(y)) missingYears.push(String(y));
      }
      const currentYear = new Date().getFullYear();
      if (maxY < currentYear - 1) {
        missingYears.push(`${maxY + 1}–${currentYear}`);
      }
      if (missingYears.length > 0 || sortedYears.length <= 2) {
        gaps.push(
          attachFeedback('gap:facet:timeline', {
            category: 'missing_time_period',
            title: 'Missing Time Periods in Collected Evidence',
            description: `Collected dates span ${minY}–${maxY} (${sortedYears.length} distinct year(s)). Missing intermediate/recent coverage in your workspace selection: ${missingYears.slice(0, 5).join(', ') || 'narrow longitudinal span'}.`,
            scopeDisclaimer: STANDARD_SCOPE_DISCLAIMER,
            observedValues: sortedYears.map(String),
            missingOrUnderrepresented: missingYears.slice(0, 6),
            supportingSourceIds: sources.map(s => s.id),
            supportingSnippetIds: [],
            supportingExcerpts: [],
          })
        );
      }
    }

    // F. Repeatedly Mentioned Limitations
    const limitationSnippets = snippets.filter(s =>
      LIMITATION_RX.test(s.excerpt)
    );
    const limitationSources = Array.from(
      new Set([
        ...limitationSnippets.map(s => s.sourceId),
        ...sources.filter(s => Boolean(s.limitations)).map(s => s.id),
      ])
    );
    if (limitationSnippets.length > 0 || limitationSources.length > 0) {
      const excerpts = limitationSnippets.slice(0, 4).map(makeExcerptRef);
      gaps.push(
        attachFeedback('gap:facet:limitations', {
          category: 'repeated_limitation',
          title: `Recurring Limitations Across ${limitationSources.length} Source(s)`,
          description: `Multiple sources report explicit constraints or boundary conditions that remain unresolved within your selected materials.`,
          scopeDisclaimer: STANDARD_SCOPE_DISCLAIMER,
          observedValues: Array.from(
            new Set(
              sources
                .map(s => s.limitations)
                .filter((l): l is string => Boolean(l))
            )
          ).slice(0, 4),
          missingOrUnderrepresented: [
            'Replication addressing stated constraints',
          ],
          supportingSourceIds: limitationSources,
          supportingSnippetIds: excerpts.map(e => e.snippetId),
          supportingExcerpts: excerpts,
        })
      );
    }

    // G. Unanswered Questions remaining in collected notes/papers
    const questionSnippets = snippets.filter(s =>
      UNANSWERED_QUESTION_RX.test(s.excerpt)
    );
    if (questionSnippets.length > 0) {
      const excerpts = questionSnippets.slice(0, 4).map(makeExcerptRef);
      gaps.push(
        attachFeedback('gap:facet:unanswered', {
          category: 'unanswered_question',
          title: `Unanswered Questions Raised in Collection (${questionSnippets.length})`,
          description:
            'Open questions or uncertainties explicitly noted in your highlights/documents lack resolved answers in the currently scoped evidence.',
          scopeDisclaimer: STANDARD_SCOPE_DISCLAIMER,
          observedValues: excerpts.map(e => e.excerpt.slice(0, 120)),
          missingOrUnderrepresented: [
            'Empirical answers within selected collection',
          ],
          supportingSourceIds: Array.from(
            new Set(questionSnippets.map(q => q.sourceId))
          ),
          supportingSnippetIds: excerpts.map(e => e.snippetId),
          supportingExcerpts: excerpts,
        })
      );
    }

    return gaps;
  }

  private detectContradictions(
    sources: ScopedEvidenceSource[],
    snippets: ResearchSnippet[],
    feedbackMap: Record<string, GapFeedbackEntry>
  ): ContradictionRecord[] {
    const sourceById = new Map(sources.map(s => [s.id, s]));

    type PolarClaim = {
      source: ScopedEvidenceSource;
      snippet: ResearchSnippet;
      sentence: string;
      polarity: 'positive' | 'negative';
      terms: Set<string>;
    };

    const polarClaims: PolarClaim[] = [];
    for (const snip of snippets) {
      const source = sourceById.get(snip.sourceId);
      if (!source) continue;
      for (const sentence of splitSentences(snip.excerpt)) {
        const hasPos = POSITIVE_MARKERS.test(sentence);
        const hasNeg = NEGATIVE_MARKERS.test(sentence);
        // If negative marker appears (e.g. "no significant improvement"), treat as negative
        const polarity: 'positive' | 'negative' | null = hasNeg
          ? 'negative'
          : hasPos
            ? 'positive'
            : null;
        if (!polarity) continue;
        const terms = new Set(
          tokenizeSemanticTerms(`${source.title} ${sentence}`).filter(
            t => !t.includes('_') && t.length >= 4
          )
        );
        if (terms.size === 0) continue;
        polarClaims.push({ source, snippet: snip, sentence, polarity, terms });
      }
    }

    const contradictions: ContradictionRecord[] = [];
    const seenSourcePairs = new Set<string>();

    for (let i = 0; i < polarClaims.length; i++) {
      for (let j = i + 1; j < polarClaims.length; j++) {
        const a = polarClaims[i];
        const b = polarClaims[j];
        if (a.source.id === b.source.id) continue;
        if (a.polarity === b.polarity) continue;

        const pairKey =
          a.source.id < b.source.id
            ? `${a.source.id}::${b.source.id}`
            : `${b.source.id}::${a.source.id}`;
        if (seenSourcePairs.has(pairKey)) continue;

        const shared: string[] = [];
        for (const t of a.terms) {
          if (b.terms.has(t)) shared.push(t);
        }
        if (shared.length < 2) continue;

        seenSourcePairs.add(pairKey);
        const id = `contradiction:${pairKey}`;
        const fb = feedbackMap[id];

        const methDiffs: string[] = [];
        if (
          a.source.methodology &&
          b.source.methodology &&
          a.source.methodology.toLowerCase() !==
            b.source.methodology.toLowerCase()
        ) {
          methDiffs.push(
            `${a.source.title}: "${a.source.methodology}" vs. ${b.source.title}: "${b.source.methodology}"`
          );
        } else if (a.source.methodology !== b.source.methodology) {
          methDiffs.push(
            `Methodology reported in ${a.source.methodology ? a.source.title : b.source.title} ("${a.source.methodology ?? b.source.methodology}") is not matched in the other source.`
          );
        }

        const popCtxDiffs: string[] = [];
        if (
          a.source.population &&
          b.source.population &&
          a.source.population.toLowerCase() !==
            b.source.population.toLowerCase()
        ) {
          popCtxDiffs.push(
            `Sample difference: ${a.source.population} vs. ${b.source.population}`
          );
        }
        if (
          a.source.region &&
          b.source.region &&
          a.source.region.toLowerCase() !== b.source.region.toLowerCase()
        ) {
          popCtxDiffs.push(
            `Geographic context: ${a.source.region} vs. ${b.source.region}`
          );
        }

        const explanations: string[] = [
          ...(methDiffs.length > 0
            ? [
                'Divergent findings may stem from differences in study design or measurement methodology rather than direct logical contradiction.',
              ]
            : []),
          ...(popCtxDiffs.length > 0
            ? [
                'Sample population or regional context differences could account for opposite observed effects.',
              ]
            : []),
          `Both sources address shared concepts (${shared.slice(0, 4).join(', ')}) with opposing outcome directions; researcher verification is required.`,
        ];

        contradictions.push({
          id,
          pairKey,
          topic: titleCase(shared.slice(0, 3).join(' ')),
          claims: [
            {
              sourceId: a.source.id,
              sourceTitle: a.source.title,
              snippetId: a.snippet.id,
              claimText: a.sentence,
              excerpt: a.snippet.excerpt,
              pageNumber: a.snippet.pageNumber,
              docId: a.source.docId,
              paperId: a.source.paperId,
              methodology: a.source.methodology,
              population: a.source.population,
              context: a.source.region,
            },
            {
              sourceId: b.source.id,
              sourceTitle: b.source.title,
              snippetId: b.snippet.id,
              claimText: b.sentence,
              excerpt: b.snippet.excerpt,
              pageNumber: b.snippet.pageNumber,
              docId: b.source.docId,
              paperId: b.source.paperId,
              methodology: b.source.methodology,
              population: b.source.population,
              context: b.source.region,
            },
          ],
          methodologyDifferences: methDiffs,
          populationContextDifferences: popCtxDiffs,
          possibleExplanations: explanations,
          reviewStatus: fb?.contradictionReviewStatus ?? 'pending',
          reviewerNote: fb?.reviewerNote,
          requiresResearcherReview: true,
        });
      }
    }

    return contradictions.slice(0, 10);
  }

  private generateResearchQuestions(
    themes: ThemeCoverageItem[],
    facetGaps: FacetGapItem[],
    contradictions: ContradictionRecord[],
    sources: ScopedEvidenceSource[],
    feedbackMap: Record<string, GapFeedbackEntry>
  ): SuggestedResearchQuestion[] {
    const questions: SuggestedResearchQuestion[] = [];
    const docsAnalyzed = sources.length;

    // 1. From Contradictions (highest signal if conflicting evidence exists)
    for (const c of contradictions.slice(0, 2)) {
      const qId = `rq:contradiction:${c.pairKey}`;
      const fb = feedbackMap[qId];
      const keywords = c.topic.toLowerCase().split(/\s+/).filter(Boolean);
      questions.push({
        id: qId,
        question: `What methodological or contextual moderators explain why ${c.claims[0].sourceTitle} and ${c.claims[1].sourceTitle} report divergent outcomes on ${c.topic}?`,
        editedQuestion: fb?.editedQuestion,
        whyEmerged: `Detected opposing outcome statements across ${c.claims.map(cl => cl.sourceTitle).join(' and ')} on shared topic "${c.topic}".`,
        supportingEvidenceIds: c.claims.map(cl => cl.snippetId),
        relatedSourceIds: c.claims.map(cl => cl.sourceId),
        missingEvidence:
          'Head-to-head controlled comparison holding methodology and cohort constant.',
        additionalResearchNeeded:
          'Reconcile study protocols or run a stratified replication across both contexts.',
        nextActions: {
          suggestedKeywords: [...keywords, 'moderator', 'replication'],
          sourceTypesToSearch: [
            'Systematic review / meta-analysis',
            'Controlled comparative trials',
          ],
          questionsToInvestigate: [
            'Do baseline sample characteristics or outcome metrics differ between the two studies?',
          ],
          populationsOrContexts: Array.from(
            new Set(
              c.claims
                .map(cl => cl.population || cl.context)
                .filter((x): x is string => Boolean(x))
            )
          ),
          methodologiesToExplore: [
            'Controlled ablation or stratified cohort study',
          ],
        },
        confidenceLevel:
          c.reviewStatus === 'confirmed_contradiction'
            ? 'strong_signal'
            : 'preliminary',
        limitations:
          'AI-generated question derived from opposing polarity statements; pending researcher verification of genuine conflict vs. context difference.',
        isAiGenerated: true,
        status: fb?.gapStatus ?? 'relevant',
        linkedCanvasNodeIds: fb?.linkedCanvasNodeIds ?? [],
        canvasNoteId: fb?.canvasNoteId ?? null,
      });
    }

    // 2. From Weakly Supported Themes
    const weakThemes = themes.filter(
      t => t.supportLevel === 'weakly_supported'
    );
    for (const wt of weakThemes.slice(0, 2)) {
      const qId = `rq:weak:${wt.theme.toLowerCase().replace(/\s+/g, '-')}`;
      const fb = feedbackMap[qId];
      questions.push({
        id: qId,
        question: `How generalizeable are current claims about "${wt.theme}" beyond the ${wt.sourceIds.length} source(s) presently in this workspace?`,
        editedQuestion: fb?.editedQuestion,
        whyEmerged: `"${wt.theme}" appeared in only ${wt.sourceIds.length} of ${docsAnalyzed} analyzed documents.`,
        supportingEvidenceIds: wt.snippetIds,
        relatedSourceIds: wt.sourceIds,
        missingEvidence:
          'Independent replication studies and broader empirical evidence mentioning this theme.',
        additionalResearchNeeded:
          'Targeted literature search and methodological triangulation in additional datasets.',
        nextActions: {
          suggestedKeywords: [
            wt.theme.toLowerCase(),
            'empirical evaluation',
            'benchmark',
          ],
          sourceTypesToSearch: ['Peer-reviewed empirical studies', 'Datasets'],
          questionsToInvestigate: [
            `Which populations or settings test "${wt.theme}" outside existing citations?`,
          ],
          populationsOrContexts: ['Broader non-overlapping sample cohorts'],
          methodologiesToExplore: [
            'Longitudinal evaluation',
            'Mixed-methods study',
          ],
        },
        confidenceLevel: 'preliminary',
        limitations:
          'Reflects low frequency within this collection only; external literature may already cover this theme.',
        isAiGenerated: true,
        status: fb?.gapStatus ?? 'relevant',
        linkedCanvasNodeIds: fb?.linkedCanvasNodeIds ?? [],
        canvasNoteId: fb?.canvasNoteId ?? null,
      });
    }

    // 3. From Facet Gaps (Methodology, Population, Repeated Limitations)
    for (const fg of facetGaps
      .filter(
        f =>
          f.category === 'underrepresented_methodology' ||
          f.category === 'underrepresented_population' ||
          f.category === 'repeated_limitation'
      )
      .slice(0, 2)) {
      const qId = `rq:facet:${fg.category}`;
      const fb = feedbackMap[qId];
      const targetMissing =
        fg.missingOrUnderrepresented[0] ?? 'underexplored settings';
      questions.push({
        id: qId,
        question:
          fg.category === 'repeated_limitation'
            ? `How can future study designs overcome the recurring limitations reported across ${fg.supportingSourceIds.length} sources?`
            : `What evidence emerges when investigating existing findings using ${targetMissing}?`,
        editedQuestion: fb?.editedQuestion,
        whyEmerged: fg.description,
        supportingEvidenceIds: fg.supportingSnippetIds,
        relatedSourceIds: fg.supportingSourceIds,
        missingEvidence: fg.missingOrUnderrepresented.join(', '),
        additionalResearchNeeded:
          'Design a study targeting the missing facet or import external papers covering it.',
        nextActions: {
          suggestedKeywords: [
            ...fg.missingOrUnderrepresented.slice(0, 3),
            ...themes.slice(0, 2).map(t => t.theme.toLowerCase()),
          ],
          sourceTypesToSearch: ['Experimental evaluations', 'Cohort studies'],
          questionsToInvestigate: [
            `Does applying ${targetMissing} alter reported effect sizes or failure modes?`,
          ],
          populationsOrContexts:
            fg.category === 'underrepresented_population'
              ? fg.missingOrUnderrepresented
              : ['Diverse deployment settings'],
          methodologiesToExplore:
            fg.category === 'underrepresented_methodology'
              ? fg.missingOrUnderrepresented
              : ['Controlled field validation'],
        },
        confidenceLevel:
          fg.supportingSourceIds.length >= 2 ? 'moderate' : 'preliminary',
        limitations:
          'AI-generated exploratory direction bounded by currently collected workspace sources.',
        isAiGenerated: true,
        status: fb?.gapStatus ?? 'relevant',
        linkedCanvasNodeIds: fb?.linkedCanvasNodeIds ?? [],
        canvasNoteId: fb?.canvasNoteId ?? null,
      });
    }

    void this.embeddingService;
    return questions;
  }

  private computeVersionDiff(
    prev: KnowledgeGapAnalysisSnapshot,
    nextSources: ScopedEvidenceSource[],
    nextThemes: ThemeCoverageItem[],
    nextFacetGaps: FacetGapItem[],
    nextContradictions: ContradictionRecord[],
    feedbackMap: Record<string, GapFeedbackEntry>
  ): AnalysisVersionDiff {
    const prevThemeNames = new Set(prev.themes.map(t => t.theme));
    const newThemes = nextThemes
      .filter(t => !prevThemeNames.has(t.theme))
      .map(t => t.theme);

    const prevWeakThemes = new Set(
      prev.themes
        .filter(t => t.supportLevel === 'weakly_supported')
        .map(t => t.theme)
    );
    const prevGapIds = new Set(prev.facetGaps.map(g => g.id));
    const nextGapIds = new Set(nextFacetGaps.map(g => g.id));

    const resolvedGaps: string[] = [];
    for (const t of nextThemes) {
      if (t.supportLevel === 'well_supported' && prevWeakThemes.has(t.theme)) {
        resolvedGaps.push(`Theme "${t.theme}" now has multi-source support`);
      }
    }
    for (const oldGap of prev.facetGaps) {
      if (!nextGapIds.has(oldGap.id) && prevGapIds.has(oldGap.id)) {
        resolvedGaps.push(oldGap.title);
      }
    }

    const prevContPairs = new Set(prev.contradictions.map(c => c.pairKey));
    const newContradictions = nextContradictions
      .filter(c => !prevContPairs.has(c.pairKey))
      .map(
        c => `${c.topic} (${c.claims.map(cl => cl.sourceTitle).join(' vs ')})`
      );

    const prevSourceIds = new Set(prev.sources.map(s => s.id));
    const addedSourceIds = nextSources
      .filter(s => !prevSourceIds.has(s.id))
      .map(s => s.id);

    const preservedFeedbackCount = Object.keys(feedbackMap).length;

    return {
      previousVersion: prev.version,
      newThemes,
      resolvedGaps,
      newContradictions,
      addedSourceIds,
      preservedFeedbackCount,
    };
  }
}
