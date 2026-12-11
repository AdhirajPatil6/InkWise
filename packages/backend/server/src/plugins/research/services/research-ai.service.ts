import { Injectable, Logger, Optional } from '@nestjs/common';
import { z } from 'zod';

import { BadRequest, NotFound } from '../../../base';
import { PermissionAccess } from '../../../core/permission';
import { Models } from '../../../models';
import { CopilotEmbeddingClientService } from '../../copilot/embedding';
import { CapabilityRuntime } from '../../copilot/runtime/capability-runtime';
import {
  WritingDnaConsistencyService,
  WritingDnaMiddlewareService,
  type WritingDnaTaskType,
} from '../../writing-dna';
import { CitationService } from './citation.service';

export const ReaderAiActionSchema = z.enum([
  'explain_paragraph',
  'simplify_terminology',
  'summarize_section',
  'extract_findings',
  'identify_methodology',
  'explain_equations',
  'generate_questions',
  'extract_limitations',
  'future_directions',
]);

export type ReaderAiAction = z.infer<typeof ReaderAiActionSchema>;

const ACTION_INSTRUCTIONS: Record<ReaderAiAction, string> = {
  explain_paragraph:
    'Explain the selected passage clearly with technical precision. State only facts verified from the provided paper context.',
  simplify_terminology:
    'Identify specialized technical terms and define them clearly for a graduate researcher entering the subfield.',
  summarize_section:
    'Produce a concise, structured summary of the selected section or passage.',
  extract_findings:
    'Extract specific empirical findings, metrics, and experimental claims supported directly by the provided paper text.',
  identify_methodology:
    'Identify the proposed architecture, algorithms, experimental setup, datasets, and evaluation methodology.',
  explain_equations:
    'Explain any mathematical expressions, symbols, assumptions, and intuition present in the passage or paper.',
  generate_questions:
    'Generate critical comprehension, methodological, and follow-up research questions grounded in the passage.',
  extract_limitations:
    'Separate limitations explicitly acknowledged in the paper from potential analytical caveats you suggest.',
  future_directions:
    'Distinguish future work explicitly proposed by the authors from AI-suggested next research directions.',
};

export const WritingAssistanceActionSchema = z.enum([
  'improve_tone',
  'rewrite_professional',
  'simplify_writing',
  'expand',
  'shorten',
  'improve_clarity',
  'check_grammar',
  'find_repetition',
  'find_unsupported_claims',
  'suggest_transitions',
]);

export type WritingAssistanceAction = z.infer<
  typeof WritingAssistanceActionSchema
>;

const WRITING_INSTRUCTIONS: Record<WritingAssistanceAction, string> = {
  improve_tone:
    'Improve academic tone to match peer-reviewed IEEE/ACM publications without altering factual claims.',
  rewrite_professional:
    'Rewrite the text clearly and professionally while preserving all citations and empirical statements.',
  simplify_writing:
    'Simplify overly dense academic phrasing while retaining technical accuracy.',
  expand:
    'Expand the explanation with clearer methodological scaffolding while explicitly noting where empirical evidence is needed.',
  shorten:
    'Condense the paragraph by ~30% without losing key scientific facts or citations.',
  improve_clarity:
    'Improve sentence clarity, active voice balance, and precision.',
  check_grammar:
    'Identify grammatical, punctuation, and tense consistency issues and propose a corrected version.',
  find_repetition:
    'List repetitive phrases or redundant ideas in "keyPoints" and provide a tightened rewrite.',
  find_unsupported_claims:
    'Identify claims lacking quantitative evidence or citations in "keyPoints"; never invent fake citations.',
  suggest_transitions:
    'Suggest smooth academic transition sentences linking the preceding context cleanly.',
};

export interface ReaderAiResponsePayload {
  action: ReaderAiAction;
  paperId: string;
  pageNumber?: number;
  verifiedFromSource: string[];
  aiAnalysis: string;
  keyPoints: string[];
  modelId: string;
}

export interface WritingAssistanceResponsePayload {
  action: WritingAssistanceAction;
  originalText: string;
  suggestedText: string;
  findings: string[];
  disclaimer: string;
  modelId: string;
}

export const ResearchAssistantModeSchema = z.enum([
  'research_assistant',
  'literature_review',
  'academic_writing',
  'paper_analysis',
  'citation_assistant',
]);

export type ResearchAssistantMode = z.infer<typeof ResearchAssistantModeSchema>;

export interface VerifiedResearchSource {
  sourceType: 'paper' | 'reference' | 'document' | 'note' | 'semantic_chunk';
  id: string;
  title: string;
  citeKey?: string | null;
  year?: number | null;
  doi?: string | null;
  excerpt: string;
}

export interface PaperStructuredAnalysis {
  researchProblem: string;
  objectives: string;
  proposedMethodology: string;
  dataset: string;
  algorithms: string;
  experimentalResults: string;
  advantages: string;
  limitations: string;
  futureScope: string;
}

export interface ResearchAssistantResponsePayload {
  mode: ResearchAssistantMode;
  answer: string;
  verifiedSources: VerifiedResearchSource[];
  aiSuggestions: string[];
  paperAnalysis?: PaperStructuredAnalysis | null;
  citationRecommendations?: Array<{
    claimExcerpt: string;
    suggestedCiteKey: string;
    title: string;
    reason: string;
  }>;
  modelId: string;
}

const MODE_SYSTEM_PROMPTS: Record<ResearchAssistantMode, string> = {
  research_assistant:
    'Mode 1 (Research Assistant): Explain research topics, clarify technical terminology, suggest focused research questions, identify methodologies, and highlight potential research gaps grounded strictly in the workspace sources.',
  literature_review:
    'Mode 2 (Literature Review Assistant): Summarize papers, compare objectives and methodologies side by side, highlight common findings, conflicting results, and limitations with explicit source attribution.',
  academic_writing:
    'Mode 3 (Academic Writing Assistant): Suggest outlines, improve academic prose, strengthen logical flow, propose section structures, and check argument consistency without altering facts.',
  paper_analysis:
    'Mode 4 (Paper Analysis Assistant): Extract Research Problem, Objectives, Proposed Methodology, Dataset, Algorithms, Experimental Results, Advantages, Limitations, and Future Scope strictly from the uploaded paper text.',
  citation_assistant:
    'Mode 5 (Citation Assistant): Suggest citation placements in the manuscript using ONLY the provided verified Reference Manager citeKeys, check completeness, highlight uncited works, and never invent references or DOIs.',
};

function parseAiJson(raw: string): {
  verifiedFromSource: string[];
  aiAnalysis: string;
  keyPoints: string[];
} | null {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object') {
      return {
        verifiedFromSource: Array.isArray(parsed.verifiedFromSource)
          ? parsed.verifiedFromSource.map(String)
          : [],
        aiAnalysis:
          typeof parsed.aiAnalysis === 'string' ? parsed.aiAnalysis : cleaned,
        keyPoints: Array.isArray(parsed.keyPoints)
          ? parsed.keyPoints.map(String)
          : [],
      };
    }
  } catch {
    // Fall through to plain response wrapper
  }
  return null;
}

@Injectable()
export class ResearchAiService {
  private readonly logger = new Logger(ResearchAiService.name);

  constructor(
    private readonly models: Models,
    private readonly ac: PermissionAccess,
    private readonly citationService: CitationService,
    @Optional() private readonly runtime?: CapabilityRuntime,
    @Optional()
    private readonly embeddingClients?: CopilotEmbeddingClientService,
    @Optional() private readonly writingDna?: WritingDnaMiddlewareService,
    @Optional() private readonly dnaConsistency?: WritingDnaConsistencyService
  ) {}

  async runReaderAction(params: {
    userId: string;
    workspaceId: string;
    paperId: string;
    action: string;
    selectedText?: string;
    pageNumber?: number;
  }): Promise<ReaderAiResponsePayload> {
    await this.ac
      .user(params.userId)
      .workspace(params.workspaceId)
      .assert('Workspace.Read');

    const parsedAction = ReaderAiActionSchema.safeParse(params.action);
    if (!parsedAction.success) {
      throw new BadRequest(`Unsupported reader AI action: ${params.action}`);
    }

    const paper = await this.models.research.getPaper(
      params.workspaceId,
      params.paperId
    );
    if (!paper) {
      throw new NotFound(`Research paper ${params.paperId} not found`);
    }

    const excerpt = (params.selectedText ?? '').trim();
    const abstract = (paper.abstract ?? '').trim();
    const extracted = (paper.extractedText ?? '').slice(0, 12000).trim();
    const sourceExcerpt =
      excerpt || abstract || extracted.slice(0, 1500) || paper.title;

    if (!this.runtime) {
      return {
        action: parsedAction.data,
        paperId: paper.id,
        pageNumber: params.pageNumber,
        verifiedFromSource: [
          `Title: ${paper.title}`,
          sourceExcerpt.slice(0, 400),
        ].filter(Boolean),
        aiAnalysis:
          'AI runtime is not active in this process; showing verified source excerpt directly from the paper.',
        keyPoints: [],
        modelId: 'source-excerpt-only',
      };
    }

    const baseSystemPrompt = [
      'You are InkWise Research Paper Reader Assistant.',
      ACTION_INSTRUCTIONS[parsedAction.data],
      'CRITICAL PROVENANCE RULES:',
      '- Never invent citations, experiments, datasets, or numbers not present in the source.',
      '- Return valid JSON only with keys: "verifiedFromSource" (string[] of direct factual statements or quotes from the provided text with page number if known), "aiAnalysis" (string explanation), and "keyPoints" (string[]).',
    ].join('\n');

    const readerTaskType: WritingDnaTaskType =
      parsedAction.data === 'summarize_section' ||
      parsedAction.data === 'extract_findings'
        ? 'summarize'
        : 'explain';
    const personalizedReader = this.writingDna
      ? await this.writingDna.personalizeSystemPrompt(baseSystemPrompt, {
          userId: params.userId,
          workspaceId: params.workspaceId,
          taskType: readerTaskType,
          featureKey:
            readerTaskType === 'summarize' ? 'summarization' : 'explanation',
          contextHint: 'academic_writing',
          hasCanvasContext: true,
        })
      : { systemPrompt: baseSystemPrompt, directive: null };
    const systemPrompt = personalizedReader.systemPrompt;

    const userPrompt = [
      `Paper Title: ${paper.title}`,
      paper.authors ? `Authors: ${JSON.stringify(paper.authors)}` : '',
      paper.publicationYear ? `Year: ${paper.publicationYear}` : '',
      params.pageNumber ? `Target Page: ${params.pageNumber}` : '',
      excerpt ? `Selected Text:\n"""\n${excerpt}\n"""` : '',
      abstract ? `Abstract:\n${abstract}` : '',
      extracted
        ? `Extracted Paper Content (truncated):\n${extracted.slice(0, 8000)}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const response = await this.runtime.text(
        {},
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        {
          temperature: 0.2,
          user: params.userId,
          workspace: params.workspaceId,
          featureKind: 'action',
          quotaBackedRoutesAllowed: true,
        }
      );

      const rawText = response ?? '';
      const structured = parseAiJson(rawText);
      const aiAnalysis = structured?.aiAnalysis ?? rawText;
      if (aiAnalysis.trim()) {
        this.writingDna
          ?.recordGeneratedOutput(
            params.userId,
            null,
            `research_reader:${parsedAction.data}`,
            aiAnalysis
          )
          .catch(() => undefined);
      }
      return {
        action: parsedAction.data,
        paperId: paper.id,
        pageNumber: params.pageNumber,
        verifiedFromSource: structured?.verifiedFromSource?.length
          ? structured.verifiedFromSource
          : [sourceExcerpt.slice(0, 400)],
        aiAnalysis,
        keyPoints: structured?.keyPoints ?? [],
        modelId: 'configured-llm',
      };
    } catch (error) {
      this.logger.warn(
        `Reader AI call fell back to source excerpt: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
      return {
        action: parsedAction.data,
        paperId: paper.id,
        pageNumber: params.pageNumber,
        verifiedFromSource: [sourceExcerpt.slice(0, 500)],
        aiAnalysis: `AI completion unavailable (${
          error instanceof Error ? error.message : 'provider error'
        }). Verified passage from source is shown above.`,
        keyPoints: [],
        modelId: 'source-fallback',
      };
    }
  }

  /**
   * Non-destructive AI writing suggestion for Academic Studio.
   * Never mutates stored documents; caller chooses whether to accept.
   */
  async runWritingAssistance(params: {
    userId: string;
    workspaceId: string;
    action: string;
    text: string;
    context?: string;
  }): Promise<WritingAssistanceResponsePayload> {
    await this.ac
      .user(params.userId)
      .workspace(params.workspaceId)
      .assert('Workspace.Read');

    const parsedAction = WritingAssistanceActionSchema.safeParse(params.action);
    if (!parsedAction.success) {
      throw new BadRequest(`Unsupported writing action: ${params.action}`);
    }

    const originalText = params.text.trim();
    if (!originalText) {
      throw new BadRequest('Select or provide text for writing assistance.');
    }

    if (!this.runtime) {
      return {
        action: parsedAction.data,
        originalText,
        suggestedText: originalText,
        findings: ['AI runtime unavailable; original text preserved verbatim.'],
        disclaimer:
          'Optional AI suggestion — document text is unchanged until you click Apply.',
        modelId: 'manual-preserve',
      };
    }

    const baseSystemPrompt = [
      'You are InkWise Academic Writing Assistant.',
      WRITING_INSTRUCTIONS[parsedAction.data],
      'CRITICAL RULES:',
      '- Never fabricate citations, DOIs, dataset numbers, or author claims.',
      '- Return valid JSON with keys: "aiAnalysis" (string containing ONLY the revised academic text), and "keyPoints" (string[] listing specific issues/suggestions/unsupported claims found).',
    ].join('\n');

    const writingTaskType: WritingDnaTaskType =
      parsedAction.data === 'check_grammar'
        ? 'grammar'
        : parsedAction.data === 'shorten'
          ? 'summarize'
          : parsedAction.data === 'expand' ||
              parsedAction.data === 'suggest_transitions'
            ? 'writing_generation'
            : 'rewrite';
    const personalizedWriting = this.writingDna
      ? await this.writingDna.personalizeSystemPrompt(baseSystemPrompt, {
          userId: params.userId,
          workspaceId: params.workspaceId,
          taskType: writingTaskType,
          featureKey:
            writingTaskType === 'grammar'
              ? 'grammar'
              : writingTaskType === 'rewrite'
                ? 'rewriting'
                : 'writingAssistant',
          contextHint: 'academic_writing',
        })
      : { systemPrompt: baseSystemPrompt, directive: null };
    const systemPrompt = personalizedWriting.systemPrompt;

    try {
      const response = await this.runtime.text(
        {},
        [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: [
              params.context ? `Context: ${params.context}` : '',
              `Passage:\n${originalText}`,
            ]
              .filter(Boolean)
              .join('\n\n'),
          },
        ],
        {
          temperature: 0.25,
          user: params.userId,
          workspace: params.workspaceId,
          featureKind: 'action',
          quotaBackedRoutesAllowed: true,
        }
      );

      const structured = parseAiJson(response ?? '');
      let suggestedText = structured?.aiAnalysis ?? (response || originalText);
      if (
        this.dnaConsistency &&
        personalizedWriting.directive?.applied &&
        suggestedText.trim()
      ) {
        const checked = await this.dnaConsistency.checkAndOptionallyRefine({
          text: suggestedText,
          taskType: writingTaskType,
          consistencyCheckEnabled:
            personalizedWriting.directive.consistencyCheckEnabled,
          vocabularyDna: personalizedWriting.directive.vocabularyDna,
          structureDna: personalizedWriting.directive.structureDna,
          toneDna: personalizedWriting.directive.toneDna,
          styleInstruction: personalizedWriting.directive.directiveBlock,
        });
        suggestedText = checked.text;
      }
      if (suggestedText.trim() && suggestedText !== originalText) {
        this.writingDna
          ?.recordGeneratedOutput(
            params.userId,
            null,
            `writing_assist:${parsedAction.data}`,
            suggestedText
          )
          .catch(() => undefined);
      }
      return {
        action: parsedAction.data,
        originalText,
        suggestedText,
        findings: structured?.keyPoints ?? [],
        disclaimer:
          'AI Suggestion — review carefully. Your document will not be modified unless you explicitly click Accept Suggestion.',
        modelId: 'configured-llm',
      };
    } catch (error) {
      return {
        action: parsedAction.data,
        originalText,
        suggestedText: originalText,
        findings: [
          `AI writing assistant unavailable: ${
            error instanceof Error ? error.message : 'provider error'
          }`,
        ],
        disclaimer: 'Original text preserved verbatim.',
        modelId: 'error-fallback',
      };
    }
  }

  /**
   * Mode 4 helper: Extracts all 9 structured research dimensions from a paper and stores them in Postgres.
   */
  async analyzePaper(params: {
    userId: string;
    workspaceId: string;
    paperId: string;
  }): Promise<{
    paperId: string;
    title: string;
    analysis: PaperStructuredAnalysis;
    verifiedSources: VerifiedResearchSource[];
    aiSuggestions: string[];
    modelId: string;
  }> {
    await this.ac
      .user(params.userId)
      .workspace(params.workspaceId)
      .assert('Workspace.Read');

    const paper = await this.models.research.getPaper(
      params.workspaceId,
      params.paperId
    );
    if (!paper) {
      throw new NotFound(`Research paper ${params.paperId} not found`);
    }

    const sourceBody = [
      `Title: ${paper.title}`,
      Array.isArray(paper.authors) && paper.authors.length
        ? `Authors: ${paper.authors.join(', ')}`
        : '',
      paper.publicationYear ? `Year: ${paper.publicationYear}` : '',
      paper.abstract ? `Abstract:\n${paper.abstract}` : '',
      paper.extractedText
        ? `Extracted Full Text (truncated):\n${paper.extractedText.slice(0, 12000)}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    let analysis: PaperStructuredAnalysis = {
      researchProblem:
        paper.abstract?.slice(0, 320) ||
        'Not explicitly specified in available paper metadata.',
      objectives:
        'Not explicitly extracted yet (upload full PDF or review abstract).',
      proposedMethodology: 'Not explicitly extracted yet.',
      dataset: 'Not explicitly reported in available metadata.',
      algorithms: 'Not explicitly reported in available metadata.',
      experimentalResults: 'Not explicitly reported in available metadata.',
      advantages: 'Not explicitly reported in available metadata.',
      limitations: 'Not explicitly stated in available metadata.',
      futureScope: 'Not explicitly stated in available metadata.',
    };
    let aiSuggestions: string[] = [];
    let modelId = 'metadata-fallback';

    if (this.runtime && sourceBody.trim()) {
      try {
        const raw = await this.runtime.text(
          {},
          [
            {
              role: 'system',
              content:
                'Analyze the provided academic paper strictly from source text. NEVER fabricate datasets, metrics, or citations. If a field is absent in the text, state "Not explicitly stated in paper." Return strict JSON with keys: researchProblem, objectives, proposedMethodology, dataset, algorithms, experimentalResults, advantages, limitations, futureScope (all strings), and "aiSuggestions" (string[] separating your analytical recommendations from verified paper facts).',
            },
            { role: 'user', content: sourceBody },
          ],
          {
            temperature: 0.15,
            user: params.userId,
            workspace: params.workspaceId,
            featureKind: 'action',
            quotaBackedRoutesAllowed: true,
          }
        );
        const cleaned = (raw ?? '')
          .trim()
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/```\s*$/, '')
          .trim();
        const parsed = JSON.parse(cleaned);
        if (parsed && typeof parsed === 'object') {
          analysis = {
            researchProblem: String(
              parsed.researchProblem || analysis.researchProblem
            ),
            objectives: String(parsed.objectives || analysis.objectives),
            proposedMethodology: String(
              parsed.proposedMethodology || analysis.proposedMethodology
            ),
            dataset: String(parsed.dataset || analysis.dataset),
            algorithms: String(parsed.algorithms || analysis.algorithms),
            experimentalResults: String(
              parsed.experimentalResults || analysis.experimentalResults
            ),
            advantages: String(parsed.advantages || analysis.advantages),
            limitations: String(parsed.limitations || analysis.limitations),
            futureScope: String(parsed.futureScope || analysis.futureScope),
          };
          aiSuggestions = Array.isArray(parsed.aiSuggestions)
            ? parsed.aiSuggestions.map(String)
            : [];
          modelId = 'configured-llm';
        }
      } catch (err) {
        this.logger.warn(
          `Paper analysis fallback used for ${paper.id}: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    }

    await this.models.research.updatePaper(params.workspaceId, paper.id, {
      aiAnalysis: {
        ...analysis,
        analyzedAt: new Date().toISOString(),
        modelId,
      },
    });

    const verifiedSources: VerifiedResearchSource[] = [
      {
        sourceType: 'paper',
        id: paper.id,
        title: paper.title,
        year: paper.publicationYear,
        doi: paper.doi,
        excerpt: (
          paper.abstract ||
          paper.extractedText?.slice(0, 420) ||
          paper.title
        ).trim(),
      },
    ];

    return {
      paperId: paper.id,
      title: paper.title,
      analysis,
      verifiedSources,
      aiSuggestions,
      modelId,
    };
  }

  /**
   * 5-Mode Contextual Grounded Research Assistant.
   */
  async askResearchAssistant(params: {
    userId: string;
    workspaceId: string;
    mode: string;
    prompt: string;
    projectId?: string;
    paperId?: string;
    paperIds?: string[];
    documentId?: string;
    selectedText?: string;
  }): Promise<ResearchAssistantResponsePayload> {
    await this.ac
      .user(params.userId)
      .workspace(params.workspaceId)
      .assert('Workspace.Read');

    const parsedMode = ResearchAssistantModeSchema.safeParse(params.mode);
    if (!parsedMode.success) {
      throw new BadRequest(`Unsupported assistant mode: ${params.mode}`);
    }
    const mode = parsedMode.data;

    if (mode === 'paper_analysis' && params.paperId) {
      const analyzed = await this.analyzePaper({
        userId: params.userId,
        workspaceId: params.workspaceId,
        paperId: params.paperId,
      });
      return {
        mode,
        answer: `Structured 9-dimension extraction completed for "${analyzed.title}".`,
        verifiedSources: analyzed.verifiedSources,
        aiSuggestions: analyzed.aiSuggestions,
        paperAnalysis: analyzed.analysis,
        modelId: analyzed.modelId,
      };
    }

    // Gather comprehensive workspace research context
    const [project, allPapers, refs, doc, dashboardData] = await Promise.all([
      params.projectId
        ? this.models.research.getProject(params.workspaceId, params.projectId)
        : Promise.resolve(null),
      this.models.research.listPapers(
        params.workspaceId,
        params.projectId ? { projectId: params.projectId } : {}
      ),
      this.models.research.listReferences(params.workspaceId, params.projectId),
      params.documentId
        ? this.models.research.getDocument(
            params.workspaceId,
            params.documentId
          )
        : Promise.resolve(null),
      this.models.research.getDashboardData(params.workspaceId),
    ]);

    const paperIdFilter = params.paperIds;
    const targetPapers = paperIdFilter?.length
      ? allPapers.filter(p => paperIdFilter.includes(p.id))
      : params.paperId
        ? allPapers.filter(p => p.id === params.paperId)
        : allPapers.slice(0, 8);

    const verifiedSources: VerifiedResearchSource[] = [];
    const blobToPaper = new Map(
      allPapers.flatMap(p => (p.pdfBlobKey ? [[p.pdfBlobKey, p] as const] : []))
    );

    // Optional pgvector semantic retrieval when embeddings are active
    const embeddingClient = this.embeddingClients?.getClient();
    if (embeddingClient && params.prompt.trim()) {
      try {
        if (await embeddingClient.configured()) {
          const [queryVec] = await embeddingClient.generateEmbeddings(
            [{ index: 0, content: params.prompt.trim().slice(0, 2000) }],
            {
              workspaceId: params.workspaceId,
              userId: params.userId,
              featureKind: 'embedding',
            }
          );
          if (queryVec?.embedding?.length) {
            const chunks =
              await this.models.copilotWorkspace.matchBlobEmbedding(
                params.workspaceId,
                queryVec.embedding,
                6,
                0.78
              );
            for (const c of chunks) {
              const paper = blobToPaper.get(c.blobId);
              if (paper) {
                verifiedSources.push({
                  sourceType: 'semantic_chunk',
                  id: paper.id,
                  title: paper.title,
                  year: paper.publicationYear,
                  doi: paper.doi,
                  excerpt: c.content.slice(0, 420),
                });
              }
            }
          }
        }
      } catch (err) {
        this.logger.debug(
          `Semantic retrieval fallback to direct paper excerpts: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    }

    for (const p of targetPapers) {
      if (!verifiedSources.some(v => v.id === p.id)) {
        verifiedSources.push({
          sourceType: 'paper',
          id: p.id,
          title: p.title,
          year: p.publicationYear,
          doi: p.doi,
          excerpt: (
            p.abstract ||
            p.extractedText?.slice(0, 400) ||
            p.title
          ).trim(),
        });
      }
    }

    if (doc) {
      const sc = doc.structuredContent as Record<string, any> | null;
      const previewBody = Array.isArray(sc?.sections)
        ? sc.sections
            .map(
              (s: any) => `${s.heading}: ${String(s.body ?? '').slice(0, 200)}`
            )
            .join(' | ')
        : '';
      verifiedSources.push({
        sourceType: 'document',
        id: doc.id,
        title: doc.title,
        excerpt: previewBody.slice(0, 420) || doc.title,
      });
    }

    for (const ref of refs.slice(0, 10)) {
      if (!verifiedSources.some(v => v.title === ref.title)) {
        verifiedSources.push({
          sourceType: 'reference',
          id: ref.id,
          citeKey: ref.citeKey,
          title: ref.title,
          year: ref.publicationYear,
          doi: ref.doi,
          excerpt: `[@${ref.citeKey}] ${ref.title} (${ref.publication ?? 'Unknown venue'}, ${ref.publicationYear ?? 'n.d.'})`,
        });
      }
    }

    // Mode 5 enrichment: run citation audit + cross-check
    let citationRecommendations: ResearchAssistantResponsePayload['citationRecommendations'];
    if (mode === 'citation_assistant') {
      const docText =
        params.selectedText?.trim() ||
        (doc?.structuredContent as any)?.sections
          ?.map((s: any) => `${s.heading}\n${s.body}`)
          .join('\n\n') ||
        params.prompt;
      const check = await this.citationService.formatDocumentCitations({
        userId: params.userId,
        workspaceId: params.workspaceId,
        text: docText,
        style: (doc?.citationStyle as any) ?? 'ieee',
        projectId: params.projectId,
      });
      const audit = await this.citationService.auditWorkspaceReferences(
        params.userId,
        params.workspaceId,
        params.projectId
      );
      citationRecommendations = refs.slice(0, 5).map(r => ({
        claimExcerpt:
          params.selectedText?.slice(0, 120) || 'Manuscript context',
        suggestedCiteKey: r.citeKey,
        title: r.title,
        reason: `Available in workspace Reference Manager (${r.publicationYear ?? 'n.d.'}${r.doi ? `, DOI: ${r.doi}` : ''}).`,
      }));

      if (!this.runtime) {
        return {
          mode,
          answer: `Citation check found ${check.citedOrder.length} cited references, ${check.uncitedReferences.length} uncited references, ${check.missingCitationKeys.length} missing keys, and ${audit.duplicateGroups.length} duplicate groups.`,
          verifiedSources,
          aiSuggestions: [
            check.uncitedReferences.length
              ? `Uncited workspace references: ${check.uncitedReferences.map(u => `@${u.citeKey}`).join(', ')}`
              : 'All workspace references are cited.',
          ],
          citationRecommendations,
          modelId: 'citation-engine',
        };
      }
    }

    const contextBundle = [
      project
        ? `Current Project: ${project.title}\nObjectives: ${JSON.stringify(project.objectives)}\nResearch Questions: ${JSON.stringify(project.researchQuestions)}`
        : '',
      params.selectedText ? `Selected Passage:\n${params.selectedText}` : '',
      verifiedSources.length
        ? `Verified Workspace Sources:\n${verifiedSources
            .map(
              (s, i) =>
                `[Source ${i + 1} | ${s.sourceType}${s.citeKey ? ` | @${s.citeKey}` : ''}]: "${s.title}"${s.year ? ` (${s.year})` : ''}${s.doi ? ` DOI:${s.doi}` : ''}\nExcerpt: ${s.excerpt}`
            )
            .join('\n\n')}`
        : 'No papers or references in workspace yet.',
      dashboardData.recentWorkspaceDocs?.length
        ? `Recent Research Notes: ${dashboardData.recentWorkspaceDocs.map(n => n.title || n.docId).join(', ')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    if (!this.runtime) {
      return {
        mode,
        answer: `AI runtime unavailable. Retrieved ${verifiedSources.length} verified workspace source(s) matching your context.`,
        verifiedSources,
        aiSuggestions: [],
        citationRecommendations,
        modelId: 'context-only',
      };
    }

    const baseSystemPrompt = [
      'You are InkWise AI Research Assistant.',
      MODE_SYSTEM_PROMPTS[mode],
      'STRICT PROVENANCE RULES:',
      '1. Clearly separate verified facts retrieved from the provided workspace sources from your own AI-generated suggestions or hypotheses.',
      '2. Always cite source paper titles or [@citeKey] when referencing uploaded papers.',
      '3. NEVER fabricate citations, DOIs, authors, sample sizes, or experimental metrics.',
      '4. Return valid JSON ONLY with keys: "answer" (string grounded response citing sources), "aiSuggestions" (string[] explicitly marked as AI recommendations/next steps).',
    ].join('\n');

    const personalizedAssistant = this.writingDna
      ? await this.writingDna.personalizeSystemPrompt(baseSystemPrompt, {
          userId: params.userId,
          workspaceId: params.workspaceId,
          taskType: 'canvas_grounded',
          featureKey: 'canvasAi',
          contextHint: 'academic_writing',
          hasCanvasContext: true,
        })
      : { systemPrompt: baseSystemPrompt, directive: null };
    const systemPrompt = personalizedAssistant.systemPrompt;

    try {
      const raw = await this.runtime.text(
        {},
        [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: `${contextBundle}\n\nResearcher Request:\n${params.prompt}`,
          },
        ],
        {
          temperature: 0.25,
          user: params.userId,
          workspace: params.workspaceId,
          featureKind: 'action',
          quotaBackedRoutesAllowed: true,
        }
      );

      const cleaned = (raw ?? '')
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```\s*$/, '')
        .trim();
      let parsedAnswer = raw ?? '';
      let aiSuggestions: string[] = [];
      try {
        const obj = JSON.parse(cleaned);
        if (obj && typeof obj === 'object') {
          if (typeof obj.answer === 'string') parsedAnswer = obj.answer;
          if (Array.isArray(obj.aiSuggestions)) {
            aiSuggestions = obj.aiSuggestions.map(String);
          }
        }
      } catch {
        // Use plain response text cleanly
      }

      if (
        this.dnaConsistency &&
        personalizedAssistant.directive?.applied &&
        parsedAnswer.trim()
      ) {
        const checked = await this.dnaConsistency.checkAndOptionallyRefine({
          text: parsedAnswer,
          taskType: 'canvas_grounded',
          consistencyCheckEnabled:
            personalizedAssistant.directive.consistencyCheckEnabled,
          vocabularyDna: personalizedAssistant.directive.vocabularyDna,
          structureDna: personalizedAssistant.directive.structureDna,
          toneDna: personalizedAssistant.directive.toneDna,
          styleInstruction: personalizedAssistant.directive.directiveBlock,
        });
        parsedAnswer = checked.text;
      }

      if (parsedAnswer.trim()) {
        this.writingDna
          ?.recordGeneratedOutput(
            params.userId,
            null,
            `research_assistant:${mode}`,
            parsedAnswer
          )
          .catch(() => undefined);
      }

      return {
        mode,
        answer: parsedAnswer,
        verifiedSources,
        aiSuggestions,
        citationRecommendations,
        modelId: 'configured-llm',
      };
    } catch (err) {
      return {
        mode,
        answer: `AI generation unavailable (${
          err instanceof Error ? err.message : 'provider error'
        }). Grounded workspace sources remain attached below.`,
        verifiedSources,
        aiSuggestions: [],
        citationRecommendations,
        modelId: 'source-fallback',
      };
    }
  }
}
