import { createHash } from 'node:crypto';

import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { z } from 'zod';

import { BadRequest, Config } from '../../../base';
import { WritingDnaMiddlewareService } from '../../writing-dna';
import {
  type AnalyzeArchitectRequest,
  AnalyzeArchitectRequestSchema,
  type ArchitectBlock,
  type ArchitectBlockType,
  type ArchitectDocument,
  ArchitectDocumentTypeSchema,
  type ArchitectSection,
  type ArchitectSuggestion,
  type ArchitectTemplateId,
  type CompletenessItem,
  CompletenessStatusSchema,
  ExportArchitectRequestSchema,
  FormatArchitectRequestSchema,
  type MissingInfoQuestion,
  StructureArchitectRequestSchema,
  SuggestionCategorySchema,
  SuggestionsArchitectRequestSchema,
  ValidateArchitectRequestSchema,
} from '../schemas/document-architect.schema';
import { DocumentArchitectExportService } from './document-architect-export.service';
import {
  ARCHITECT_TEMPLATES,
  DOCUMENT_TYPE_CATALOG,
  getDocumentTypeInfo,
  getTemplateConfig,
} from './document-architect-templates';
import { callGeminiStructuredJson, resolveGeminiApiKey } from './gemini-client';

const REQUEST_TIMEOUT_MS = 25_000;
const CHUNK_UNIT_LIMIT = 40;
const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX = 100;

export interface RawContentUnit {
  unit_index: number;
  original_text: string;
  detected_heading?: string;
  heading_level?: 1 | 2 | 3;
  block_type: ArchitectBlockType;
  items?: string[];
  table?: { caption?: string; headers: string[]; rows: string[][] };
  equation_latex?: string;
}

const ANALYZE_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    recommended_document_type: { type: 'STRING' },
    type_confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] },
    type_reason: { type: 'STRING' },
    topic: { type: 'STRING' },
    central_objective: { type: 'STRING' },
    detected_title: { type: 'STRING' },
    detected_authors: { type: 'ARRAY', items: { type: 'STRING' } },
    detected_keywords: { type: 'ARRAY', items: { type: 'STRING' } },
    classifications: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          unit_index: { type: 'INTEGER' },
          section_heading: { type: 'STRING' },
          heading_level: { type: 'INTEGER' },
          role: { type: 'STRING' },
          block_type: { type: 'STRING' },
        },
        required: [
          'unit_index',
          'section_heading',
          'heading_level',
          'block_type',
        ],
      },
    },
    completeness: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          section: { type: 'STRING' },
          status: {
            type: 'STRING',
            enum: ['Detected', 'Missing', 'Needs Review', 'Incomplete'],
          },
          explanation: { type: 'STRING' },
          guidance: { type: 'STRING' },
        },
        required: ['section', 'status', 'explanation'],
      },
    },
    missing_questions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          id: { type: 'STRING' },
          section: { type: 'STRING' },
          question: { type: 'STRING' },
          hint: { type: 'STRING' },
        },
        required: ['section', 'question'],
      },
    },
    repetitive_unit_indices: { type: 'ARRAY', items: { type: 'INTEGER' } },
  },
  required: ['recommended_document_type', 'classifications', 'completeness'],
};

const SUGGESTIONS_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    suggestions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          block_id: { type: 'STRING' },
          section_id: { type: 'STRING' },
          category: {
            type: 'STRING',
            enum: ['writing', 'structural', 'research', 'formatting'],
          },
          title: { type: 'STRING' },
          reason: { type: 'STRING' },
          suggested_text: { type: 'STRING' },
        },
        required: ['category', 'title', 'reason'],
      },
    },
  },
  required: ['suggestions'],
};

const GeminiChunkAnalysisSchema = z.object({
  recommended_document_type:
    ArchitectDocumentTypeSchema.catch('research_paper'),
  type_confidence: z.enum(['high', 'medium', 'low']).catch('medium'),
  type_reason: z.string().default(''),
  topic: z.string().default(''),
  central_objective: z.string().default(''),
  detected_title: z.string().default(''),
  detected_authors: z.array(z.string()).default([]),
  detected_keywords: z.array(z.string()).default([]),
  classifications: z
    .array(
      z.object({
        unit_index: z.number().int().nonnegative(),
        section_heading: z.string().min(1),
        heading_level: z
          .union([z.literal(1), z.literal(2), z.literal(3)])
          .catch(1),
        role: z.string().default('body'),
        block_type: z
          .enum([
            'paragraph',
            'ordered_list',
            'unordered_list',
            'table',
            'figure',
            'caption',
            'equation',
            'reference',
            'code',
            'callout',
          ])
          .catch('paragraph'),
      })
    )
    .default([]),
  completeness: z
    .array(
      z.object({
        section: z.string().min(1),
        status: CompletenessStatusSchema.catch('Missing'),
        explanation: z.string().default(''),
        guidance: z.string().default(''),
      })
    )
    .default([]),
  missing_questions: z
    .array(
      z.object({
        id: z.string().default(''),
        section: z.string().default('General'),
        question: z.string().min(1),
        hint: z.string().default(''),
      })
    )
    .default([]),
  repetitive_unit_indices: z.array(z.number().int().nonnegative()).default([]),
});

const GeminiSuggestionsSchema = z.object({
  suggestions: z
    .array(
      z.object({
        block_id: z.string().optional(),
        section_id: z.string().optional(),
        category: SuggestionCategorySchema.catch('writing'),
        title: z.string().min(1),
        reason: z.string().min(1),
        suggested_text: z.string().default(''),
      })
    )
    .max(20)
    .default([]),
});

const ANALYZE_SYSTEM_PROMPT = `You are InkWise AI Document Architect, a strict human-in-the-loop structural analyzer.
Your job is to UNDERSTAND, CLASSIFY, and ORGANIZE author-supplied content — NEVER rewrite, paraphrase, or invent content.

Non-negotiable rules:
1. Reference paragraphs ONLY by their exact unit_index integer [P0], [P1], etc. Never alter original text.
2. Only create sections appropriate for the document type and supported by the supplied text.
3. If essential information/sections are missing for the document type, mark them Missing or Incomplete in completeness and explain what is missing without writing fictional text.
4. NEVER fabricate citations, authors, references, experimental results, survey responses, or statistics.
5. For technical/educational/creative docs, do NOT force academic sections like Abstract or Methodology unless the content belongs to an academic paper.`;

const SUGGESTIONS_SYSTEM_PROMPT = `You are InkWise AI Document Architect's optional editorial advisor.
Generate strictly OPTIONAL suggestions separated from author content.

Categories:
- "writing": grammar, clarity, conciseness, academic tone, vocabulary (provide concrete suggested_text ONLY for the target block_id without inventing new facts).
- "structural": weak headings, misplaced paragraphs, repetitive content, ordering improvements.
- "research": unsupported claims needing citations, missing empirical/methodological explanation (NEVER invent fake references or stats!).
- "formatting": heading hierarchy gaps, missing figure/table captions, inconsistent reference style.

Return concise, actionable JSON suggestions referencing existing block_id / section_id where applicable.`;

@Injectable()
export class DocumentArchitectService {
  private readonly logger = new Logger(DocumentArchitectService.name);
  private readonly cache = new Map<
    string,
    { data: unknown; expiresAt: number }
  >();

  constructor(
    @Optional() @Inject(Config) private readonly config?: Config,
    @Optional()
    @Inject(DocumentArchitectExportService)
    private readonly exportService?: DocumentArchitectExportService,
    @Optional() private readonly writingDna?: WritingDnaMiddlewareService
  ) {}

  private getExportService(): DocumentArchitectExportService {
    return this.exportService ?? new DocumentArchitectExportService();
  }

  private getCached<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    return entry.data as T;
  }

  private setCached(key: string, data: unknown): void {
    if (this.cache.size >= CACHE_MAX) {
      const oldest = this.cache.keys().next().value;
      if (oldest) this.cache.delete(oldest);
    }
    this.cache.set(key, {
      data,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
  }

  getTemplates() {
    return {
      document_types: DOCUMENT_TYPE_CATALOG,
      templates: Object.values(ARCHITECT_TEMPLATES),
    };
  }

  /**
   * Splits unstructured text or Markdown/notes into deterministic indexed units
   * preserving exact author wording and original ordering (`unit_index`).
   */
  parseRawContentIntoUnits(rawText: string): {
    titleCandidate: string;
    units: RawContentUnit[];
    extractedReferences: string[];
  } {
    const blocks = rawText
      .replace(/\r\n/g, '\n')
      .split(/\n{2,}/)
      .map(b => b.trim())
      .filter(Boolean);

    const units: RawContentUnit[] = [];
    const extractedReferences: string[] = [];
    let titleCandidate = '';
    let inReferences = false;
    let activeHeading = 'Main Content';
    let activeLevel: 1 | 2 | 3 = 1;

    for (const chunk of blocks) {
      const lines = chunk.split('\n').map(l => l.trimEnd());
      const first = lines[0]?.trim() ?? '';

      // Detect Markdown headings or standalone title/heading lines
      const mdHeading = /^(#{1,3})\s+(.+)$/.exec(first);
      if (mdHeading) {
        const lvl = Math.min(3, mdHeading[1].length) as 1 | 2 | 3;
        const headingText = mdHeading[2].trim();
        if (!titleCandidate && lvl === 1 && units.length === 0) {
          titleCandidate = headingText;
          if (lines.length > 1) {
            const rest = lines.slice(1).join('\n').trim();
            if (rest) {
              units.push({
                unit_index: units.length,
                original_text: rest,
                detected_heading: 'Introduction',
                heading_level: 1,
                block_type: 'paragraph',
              });
            }
          }
          continue;
        }
        inReferences = /^(references|bibliography|works cited)$/i.test(
          headingText
        );
        activeHeading = headingText;
        activeLevel = lvl;
        if (lines.length > 1) {
          const rest = lines.slice(1).join('\n').trim();
          if (rest) {
            if (inReferences) {
              rest
                .split('\n')
                .map(r => r.trim())
                .filter(Boolean)
                .forEach(r => extractedReferences.push(r));
            } else {
              units.push({
                unit_index: units.length,
                original_text: rest,
                detected_heading: activeHeading,
                heading_level: activeLevel,
                block_type: 'paragraph',
              });
            }
          }
        }
        continue;
      }

      // First short single line without punctuation -> title candidate
      if (
        !titleCandidate &&
        units.length === 0 &&
        lines.length === 1 &&
        first.length <= 140 &&
        !/[.!?]$/.test(first)
      ) {
        titleCandidate = first.replace(/^title\s*:\s*/i, '').trim();
        continue;
      }

      if (/^(references|bibliography|works cited)\s*:?$/i.test(first)) {
        inReferences = true;
        lines
          .slice(1)
          .map(l => l.trim())
          .filter(Boolean)
          .forEach(r => extractedReferences.push(r));
        continue;
      }

      if (inReferences || lines.every(l => /^\[\d+\]\s+/.test(l.trim()))) {
        lines
          .map(l => l.trim().replace(/^\[\d+\]\s*/, ''))
          .filter(Boolean)
          .forEach(r => extractedReferences.push(r));
        continue;
      }

      // Code fence
      if (first.startsWith('```')) {
        const inner = chunk
          .replace(/^```[^\n]*\n?/, '')
          .replace(/```$/, '')
          .trim();
        units.push({
          unit_index: units.length,
          original_text: inner || chunk,
          detected_heading: activeHeading,
          heading_level: activeLevel,
          block_type: 'code',
        });
        continue;
      }

      // Equation block
      if (
        (first.startsWith('$$') && chunk.endsWith('$$')) ||
        first.startsWith('\\[')
      ) {
        const eq = chunk
          .replace(/^\$\$|\$\$$/g, '')
          .replace(/^\\\[|\\\]$/g, '')
          .trim();
        units.push({
          unit_index: units.length,
          original_text: chunk,
          detected_heading: activeHeading,
          heading_level: activeLevel,
          block_type: 'equation',
          equation_latex: eq,
        });
        continue;
      }

      // Markdown table
      if (
        lines.length >= 2 &&
        lines[0].includes('|') &&
        /^\|?[\s:-]+\|/.test(lines[1].trim())
      ) {
        const parseRow = (row: string) =>
          row
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map(c => c.trim());
        const headers = parseRow(lines[0]);
        const rows = lines.slice(2).map(parseRow);
        units.push({
          unit_index: units.length,
          original_text: chunk,
          detected_heading: activeHeading,
          heading_level: activeLevel,
          block_type: 'table',
          table: { headers, rows },
        });
        continue;
      }

      // Ordered list
      if (lines.every(l => /^\d+[.)]\s+/.test(l.trim()))) {
        const items = lines.map(l => l.trim().replace(/^\d+[.)]\s+/, ''));
        units.push({
          unit_index: units.length,
          original_text: chunk,
          detected_heading: activeHeading,
          heading_level: activeLevel,
          block_type: 'ordered_list',
          items,
        });
        continue;
      }

      // Unordered list
      if (lines.every(l => /^[-*•]\s+/.test(l.trim()))) {
        const items = lines.map(l => l.trim().replace(/^[-*•]\s+/, ''));
        units.push({
          unit_index: units.length,
          original_text: chunk,
          detected_heading: activeHeading,
          heading_level: activeLevel,
          block_type: 'unordered_list',
          items,
        });
        continue;
      }

      // Figure / caption line
      if (/^(fig(?:ure)?|table)\s+\d+[:.]/i.test(first)) {
        units.push({
          unit_index: units.length,
          original_text: chunk,
          detected_heading: activeHeading,
          heading_level: activeLevel,
          block_type: /^fig/i.test(first) ? 'figure' : 'caption',
        });
        continue;
      }

      units.push({
        unit_index: units.length,
        original_text: chunk,
        detected_heading: activeHeading,
        heading_level: activeLevel,
        block_type: 'paragraph',
      });
    }

    // Fallback if input had only one line that got treated as title
    if (units.length === 0 && titleCandidate) {
      units.push({
        unit_index: 0,
        original_text: titleCandidate,
        detected_heading: 'Main Content',
        heading_level: 1,
        block_type: 'paragraph',
      });
    }

    return {
      titleCandidate: titleCandidate || 'Untitled Document',
      units,
      extractedReferences,
    };
  }

  async analyzeContent(rawBody: unknown, fetchImpl: typeof fetch = fetch) {
    const parsedReq = AnalyzeArchitectRequestSchema.safeParse(rawBody);
    if (!parsedReq.success) {
      throw new BadRequest(
        parsedReq.error.issues[0]?.message ||
          'Invalid Document Architect input.'
      );
    }

    const req = parsedReq.data;
    const cacheKey = createHash('sha256')
      .update(
        JSON.stringify({
          raw_text: req.raw_text,
          mode: req.mode,
          selection_mode: req.selection_mode,
          document_type: req.document_type ?? null,
          template: req.template ?? null,
        })
      )
      .digest('hex');

    const cached = this.getCached<Record<string, unknown>>(cacheKey);
    if (cached) return cached;

    const { titleCandidate, units, extractedReferences } =
      this.parseRawContentIntoUnits(req.raw_text);

    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey) {
      throw new HttpException(
        'Gemini API key is not configured on the server. Set GEMINI_API_KEY.',
        HttpStatus.SERVICE_UNAVAILABLE
      );
    }

    const docTypeCatalogSummary = DOCUMENT_TYPE_CATALOG.map(
      d => `${d.type} (${d.categoryLabel}): ${d.expectedSections.join(', ')}`
    ).join('\n');

    const unitClassifications = new Map<
      number,
      {
        section_heading: string;
        heading_level: 1 | 2 | 3;
        role: string;
        block_type: ArchitectBlockType;
      }
    >();

    let recommendedType = req.document_type ?? 'research_paper';
    let typeConfidence: 'high' | 'medium' | 'low' = 'medium';
    let typeReason = '';
    let topic = '';
    let centralObjective = '';
    let detectedTitle = req.title_hint?.trim() || titleCandidate;
    let detectedAuthors: string[] = [];
    let detectedKeywords: string[] = [];
    let completeness: CompletenessItem[] = [];
    let missingQuestions: MissingInfoQuestion[] = [];
    const repetitiveIndices = new Set<number>();

    // Chunk long content while preserving exact global unit indices & order
    for (let start = 0; start < units.length; start += CHUNK_UNIT_LIMIT) {
      const chunkUnits = units.slice(start, start + CHUNK_UNIT_LIMIT);
      const indexedPromptText = chunkUnits
        .map(u => `[P${u.unit_index}] (${u.block_type}): ${u.original_text}`)
        .join('\n\n');

      const userPrompt = [
        `Mode: ${req.mode === 'build' ? 'MODE B (Build My Document from rough notes)' : 'MODE A (Format Existing Content)'}`,
        `Document Type Selection Mode: ${req.selection_mode}`,
        req.selection_mode === 'manual' && req.document_type
          ? `Author Selected Document Type: ${req.document_type}`
          : 'Auto-detect the best document_type from the catalog below.',
        `Chunk ${Math.floor(start / CHUNK_UNIT_LIMIT) + 1} of ${Math.max(1, Math.ceil(units.length / CHUNK_UNIT_LIMIT))}:`,
        '',
        'Available Document Types & Typical Sections:',
        docTypeCatalogSummary,
        '',
        'Author Content Units (map EVERY unit_index cleanly without rewriting text):',
        indexedPromptText,
      ].join('\n');

      const rawAi = await callGeminiStructuredJson({
        apiKey,
        systemPrompt: ANALYZE_SYSTEM_PROMPT,
        userPrompt,
        responseSchema: ANALYZE_RESPONSE_SCHEMA,
        temperature: 0.2,
        maxOutputTokens: 2800,
        timeoutMs: REQUEST_TIMEOUT_MS,
        fetchImpl,
        logger: this.logger,
      });

      const parsedAi = GeminiChunkAnalysisSchema.safeParse(rawAi);
      if (!parsedAi.success) {
        this.logger.warn(
          `Analyze schema mismatch: ${parsedAi.error.issues[0]?.message ?? 'unknown'}`
        );
        throw new HttpException(
          'AI analysis returned an unexpected structure. Please retry.',
          HttpStatus.BAD_GATEWAY
        );
      }

      const ai = parsedAi.data;
      if (start === 0) {
        if (req.selection_mode === 'auto_detect' || !req.document_type) {
          recommendedType = ai.recommended_document_type;
        }
        typeConfidence = ai.type_confidence;
        typeReason = ai.type_reason;
        topic = ai.topic;
        centralObjective = ai.central_objective;
        if (ai.detected_title.trim() && !req.title_hint?.trim()) {
          detectedTitle = ai.detected_title.trim();
        }
        detectedAuthors = ai.detected_authors;
        detectedKeywords = ai.detected_keywords;
        completeness = ai.completeness;
        missingQuestions = ai.missing_questions.map((q, idx) => ({
          id: q.id || `q_${idx + 1}`,
          section: q.section || 'General',
          question: q.question,
          hint: q.hint || '',
        }));
      }

      for (const cls of ai.classifications) {
        unitClassifications.set(cls.unit_index, {
          section_heading: cls.section_heading,
          heading_level: cls.heading_level,
          role: cls.role,
          block_type: cls.block_type,
        });
      }
      ai.repetitive_unit_indices.forEach(idx => repetitiveIndices.add(idx));
    }

    const effectiveDocType =
      req.selection_mode === 'manual' && req.document_type
        ? req.document_type
        : recommendedType;
    const typeInfo = getDocumentTypeInfo(effectiveDocType);
    const chosenTemplate: ArchitectTemplateId =
      req.template ?? typeInfo.defaultTemplate;

    const assembled = this.assembleStructuredDocument({
      title: detectedTitle,
      authors: detectedAuthors,
      keywords: detectedKeywords,
      docType: effectiveDocType,
      template: chosenTemplate,
      mode: req.mode,
      units,
      unitClassifications,
      extractedReferences,
      missingQuestions,
      topic,
      centralObjective,
    });

    // Merge AI completeness with deterministic expected-section check
    const validated = this.computeCompletenessAndWarnings(
      assembled,
      completeness
    );
    assembled.completeness = validated.completeness;

    const response = {
      requires_type_approval: req.selection_mode === 'auto_detect',
      recommendation: {
        document_type: recommendedType,
        label: getDocumentTypeInfo(recommendedType).label,
        confidence: typeConfidence,
        reason:
          typeReason ||
          `Matched content structure and terminology to ${getDocumentTypeInfo(recommendedType).label}.`,
        suggested_template:
          getDocumentTypeInfo(recommendedType).defaultTemplate,
      },
      understanding: {
        topic: topic || detectedTitle,
        central_objective: centralObjective,
        unit_count: units.length,
        repetitive_unit_indices: Array.from(repetitiveIndices),
      },
      document: assembled,
      validation: validated,
    };

    this.setCached(cacheKey, response);
    return response;
  }

  /**
   * Builds structured ArchitectDocument strictly mapping exact `original_text`
   * from author source units without altering wording.
   */
  assembleStructuredDocument(params: {
    title: string;
    authors: string[];
    keywords: string[];
    docType: AnalyzeArchitectRequest['document_type'] & string;
    template: ArchitectTemplateId;
    mode: 'format' | 'build';
    units: RawContentUnit[];
    unitClassifications: Map<
      number,
      {
        section_heading: string;
        heading_level: 1 | 2 | 3;
        role: string;
        block_type: ArchitectBlockType;
      }
    >;
    extractedReferences: string[];
    missingQuestions: MissingInfoQuestion[];
    topic?: string;
    centralObjective?: string;
  }): ArchitectDocument {
    const sectionsMap = new Map<string, ArchitectSection>();
    const sectionOrder: string[] = [];
    let abstractText = '';
    const extraRefs: string[] = [...params.extractedReferences];

    params.units.forEach((unit, idx) => {
      const cls = params.unitClassifications.get(unit.unit_index);
      const heading =
        cls?.section_heading?.trim() || unit.detected_heading || 'Main Content';
      const level = cls?.heading_level ?? unit.heading_level ?? 1;
      const role = cls?.role ?? 'body';

      // Extract Abstract only as reference-preserving text when heading/role is Abstract
      if (
        /^abstract$/i.test(heading) &&
        !abstractText &&
        params.docType !== 'readme'
      ) {
        abstractText = unit.original_text.replace(/^abstract\s*[:—-]\s*/i, '');
      }

      if (
        cls?.block_type === 'reference' ||
        /^(references|bibliography|works cited)$/i.test(heading)
      ) {
        unit.original_text
          .split('\n')
          .map(r => r.trim().replace(/^\[\d+\]\s*/, ''))
          .filter(Boolean)
          .forEach(r => {
            if (!extraRefs.includes(r)) extraRefs.push(r);
          });
        return;
      }

      const key = `${level}:${heading.toLowerCase()}`;
      let sec = sectionsMap.get(key);
      if (!sec) {
        sec = {
          section_id: `section_${String(sectionOrder.length + 1).padStart(3, '0')}`,
          heading,
          level,
          status: 'Detected',
          source_order: sectionOrder.length,
          blocks: [],
        };
        sectionsMap.set(key, sec);
        sectionOrder.push(key);
      }

      // CRITICAL INVARIANT: original_text === current_text === exact verbatim input
      const blockType: ArchitectBlockType =
        unit.block_type !== 'paragraph'
          ? unit.block_type
          : (cls?.block_type ?? 'paragraph');

      const block: ArchitectBlock = {
        block_id: `block_${String(idx + 1).padStart(3, '0')}`,
        type: blockType,
        original_text: unit.original_text,
        current_text: unit.original_text,
        origin: 'author',
        ai_modified: false,
        source_index: unit.unit_index,
        role,
        items: unit.items,
        table: unit.table,
        equation_latex: unit.equation_latex,
        suggestions: [],
      };
      sec.blocks.push(block);
    });

    const sections = sectionOrder.flatMap(k => {
      const s = sectionsMap.get(k);
      return s && s.blocks.length > 0 ? [s] : [];
    });

    const doc: ArchitectDocument = {
      title: params.title || 'Untitled Document',
      authors: params.authors,
      abstract: abstractText || undefined,
      keywords: params.keywords,
      document_type: params.docType,
      template: params.template,
      mode: params.mode,
      metadata: {
        ...(params.topic ? { topic: params.topic } : {}),
        ...(params.centralObjective
          ? { central_objective: params.centralObjective }
          : {}),
      },
      sections,
      references: extraRefs,
      completeness: [],
      missing_questions: params.missingQuestions,
      version_history: [],
    };

    doc.version_history = [
      {
        version_id: `ver_init_${Date.now()}`,
        created_at: new Date().toISOString(),
        label: 'Initial Original Snapshot',
        title: doc.title,
        template: doc.template,
        sections: structuredClone(doc.sections),
        references: [...doc.references],
      },
    ];

    return doc;
  }

  buildStructure(rawBody: unknown) {
    const parsed = StructureArchitectRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid structure payload.'
      );
    }
    const req = parsed.data;
    if (req.document) {
      let nextDoc: ArchitectDocument = structuredClone(req.document);
      if (req.document_type) nextDoc.document_type = req.document_type;
      if (req.template) nextDoc.template = req.template;

      if (req.proposed_order?.length) {
        const orderMap = new Map(req.proposed_order.map((id, i) => [id, i]));
        nextDoc.sections.sort(
          (a, b) =>
            (orderMap.get(a.section_id) ?? 999) -
            (orderMap.get(b.section_id) ?? 999)
        );
      }

      if (req.user_answers?.length) {
        for (const ans of req.user_answers) {
          const trimmed = ans.answer.trim();
          if (!trimmed) continue;
          const q = nextDoc.missing_questions.find(
            item => item.id === ans.question_id
          );
          if (q) q.answer = trimmed;

          let targetSec = nextDoc.sections.find(
            s => s.heading.toLowerCase() === ans.section.toLowerCase()
          );
          if (!targetSec) {
            targetSec = {
              section_id: `section_${String(nextDoc.sections.length + 1).padStart(3, '0')}`,
              heading: ans.section,
              level: 1,
              status: 'Detected',
              source_order: nextDoc.sections.length,
              blocks: [],
            };
            nextDoc.sections.push(targetSec);
          }
          targetSec.blocks.push({
            block_id: `block_author_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            type: 'paragraph',
            original_text: trimmed,
            current_text: trimmed,
            origin: 'author',
            ai_modified: false,
            source_index: 9000 + targetSec.blocks.length,
            role: 'author_addition',
            suggestions: [],
          });
        }
      }

      const validation = this.computeCompletenessAndWarnings(nextDoc);
      nextDoc.completeness = validation.completeness;
      return { document: nextDoc, validation };
    }

    if (!req.raw_text?.trim()) {
      throw new BadRequest('Provide either document or raw_text.');
    }

    const { titleCandidate, units, extractedReferences } =
      this.parseRawContentIntoUnits(req.raw_text);
    const docType = req.document_type ?? 'research_paper';
    const template =
      req.template ?? getDocumentTypeInfo(docType).defaultTemplate;
    const doc = this.assembleStructuredDocument({
      title: titleCandidate,
      authors: [],
      keywords: [],
      docType,
      template,
      mode: req.mode,
      units,
      unitClassifications: new Map(),
      extractedReferences,
      missingQuestions: [],
    });
    const validation = this.computeCompletenessAndWarnings(doc);
    doc.completeness = validation.completeness;
    return { document: doc, validation };
  }

  async generateSuggestions(
    rawBody: unknown,
    fetchImpl: typeof fetch = fetch,
    userId?: string
  ): Promise<{ suggestions: ArchitectSuggestion[] }> {
    const parsedReq = SuggestionsArchitectRequestSchema.safeParse(rawBody);
    if (!parsedReq.success) {
      throw new BadRequest(
        parsedReq.error.issues[0]?.message || 'Invalid suggestions request.'
      );
    }

    const { document, focus } = parsedReq.data;
    const personalized =
      this.writingDna && userId
        ? await this.writingDna.personalizeSystemPrompt(
            SUGGESTIONS_SYSTEM_PROMPT,
            {
              userId,
              taskType: 'rewrite',
              featureKey: 'documentArchitect',
              contextHint: 'academic_writing',
            }
          )
        : { systemPrompt: SUGGESTIONS_SYSTEM_PROMPT, directive: null };

    const cacheKey = createHash('sha256')
      .update(
        JSON.stringify({
          userScope: personalized.directive?.applied ? userId : 'anon',
          focus,
          template: document.template,
          document_type: document.document_type,
          blocks: document.sections.map(s => ({
            h: s.heading,
            l: s.level,
            b: s.blocks.map(b => [b.block_id, b.current_text]),
          })),
        })
      )
      .digest('hex');

    const cached = this.getCached<{ suggestions: ArchitectSuggestion[] }>(
      cacheKey
    );
    if (cached) return cached;

    // 1. Deterministic structural & formatting suggestions
    const deterministic = this.buildDeterministicSuggestions(document);

    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey) {
      throw new HttpException(
        'Gemini API key is not configured on the server. Set GEMINI_API_KEY.',
        HttpStatus.SERVICE_UNAVAILABLE
      );
    }

    const blockMap = new Map<string, ArchitectBlock>();
    const serializedBlocks: string[] = [];
    for (const sec of document.sections) {
      serializedBlocks.push(
        `## [${sec.section_id}] (L${sec.level}) ${sec.heading}`
      );
      for (const b of sec.blocks) {
        blockMap.set(b.block_id, b);
        if (b.current_text.trim()) {
          serializedBlocks.push(`- (${b.block_id}): ${b.current_text}`);
        }
      }
    }

    const userPrompt = [
      `Document Type: ${document.document_type}`,
      `Template: ${document.template}`,
      `Requested Suggestion Focus: ${focus}`,
      `Reference Count: ${document.references.length}`,
      '',
      'Author Document Blocks (read-only; emit optional suggestions bound to exact block_id/section_id):',
      serializedBlocks.slice(0, 60).join('\n'),
    ].join('\n');

    const rawAi = await callGeminiStructuredJson({
      apiKey,
      systemPrompt: personalized.systemPrompt,
      userPrompt,
      responseSchema: SUGGESTIONS_RESPONSE_SCHEMA,
      temperature: 0.3,
      maxOutputTokens: 2200,
      timeoutMs: REQUEST_TIMEOUT_MS,
      fetchImpl,
      logger: this.logger,
    });

    const parsedAi = GeminiSuggestionsSchema.safeParse(rawAi);
    const aiSuggestions: ArchitectSuggestion[] = [];
    if (parsedAi.success) {
      parsedAi.data.suggestions.forEach((s, idx) => {
        if (focus !== 'all' && s.category !== focus) return;
        const targetBlock = s.block_id ? blockMap.get(s.block_id) : undefined;
        aiSuggestions.push({
          suggestion_id: `sug_ai_${idx + 1}`,
          block_id: targetBlock ? targetBlock.block_id : undefined,
          section_id: s.section_id,
          category: s.category,
          title: s.title,
          reason: s.reason,
          original_text: targetBlock ? targetBlock.current_text : '',
          suggested_text: s.suggested_text.trim(),
          status: 'pending',
        });
      });
    }

    const filteredDeterministic =
      focus === 'all'
        ? deterministic
        : deterministic.filter(s => s.category === focus);

    const combined = [...aiSuggestions, ...filteredDeterministic];
    const res = { suggestions: combined };
    this.setCached(cacheKey, res);
    return res;
  }

  private buildDeterministicSuggestions(
    doc: ArchitectDocument
  ): ArchitectSuggestion[] {
    const out: ArchitectSuggestion[] = [];
    let prevLevel = 1;
    doc.sections.forEach((sec, idx) => {
      if (sec.level - prevLevel > 1) {
        out.push({
          suggestion_id: `sug_fmt_hier_${idx}`,
          section_id: sec.section_id,
          category: 'formatting',
          title: `Heading hierarchy jump before "${sec.heading}"`,
          reason: `Jumped from Level ${prevLevel} directly to Level ${sec.level}. Use consecutive heading levels.`,
          original_text: '',
          suggested_text: '',
          status: 'pending',
        });
      }
      prevLevel = sec.level;

      sec.blocks.forEach(b => {
        if (
          b.type === 'figure' &&
          !b.figure?.caption &&
          !b.caption &&
          !b.current_text.includes(':')
        ) {
          out.push({
            suggestion_id: `sug_fmt_cap_${b.block_id}`,
            block_id: b.block_id,
            section_id: sec.section_id,
            category: 'formatting',
            title: 'Figure appears without numbered caption',
            reason:
              'Add a descriptive caption (e.g., "Fig. 1. ...") for clarity.',
            original_text: b.current_text,
            suggested_text: '',
            status: 'pending',
          });
        }
      });
    });

    if (doc.document_type === 'research_paper' && doc.references.length === 0) {
      out.push({
        suggestion_id: 'sug_res_norefs',
        category: 'research',
        title: 'No references detected',
        reason:
          'Scholarly claims in Research Papers normally require peer-reviewed citations. Add your verified references; AI will never invent them.',
        original_text: '',
        suggested_text: '',
        status: 'pending',
      });
    }

    return out;
  }

  applyTemplateFormat(rawBody: unknown) {
    const parsed = FormatArchitectRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid format request.'
      );
    }
    const { document, template } = parsed.data;
    const config = getTemplateConfig(template);

    // Deterministic formatting only: NEVER alter any block's original_text or current_text.
    const formattedDoc: ArchitectDocument = {
      ...structuredClone(document),
      template,
    };
    const validation = this.computeCompletenessAndWarnings(formattedDoc);
    formattedDoc.completeness = validation.completeness;

    return {
      document: formattedDoc,
      template_config: config,
      validation,
    };
  }

  validateDocument(rawBody: unknown) {
    const parsed = ValidateArchitectRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid validation payload.'
      );
    }
    return this.computeCompletenessAndWarnings(parsed.data.document);
  }

  computeCompletenessAndWarnings(
    doc: ArchitectDocument,
    aiCompleteness?: CompletenessItem[]
  ): {
    completeness: CompletenessItem[];
    formatting_warnings: string[];
    template_config: ReturnType<typeof getTemplateConfig>;
  } {
    const typeInfo = getDocumentTypeInfo(doc.document_type);
    const templateConfig = getTemplateConfig(doc.template);
    const presentHeadings = doc.sections.map(s => s.heading.toLowerCase());
    const aiMap = new Map(
      (aiCompleteness ?? []).map(item => [item.section.toLowerCase(), item])
    );

    const completeness: CompletenessItem[] = typeInfo.expectedSections.map(
      expected => {
        const lower = expected.toLowerCase();
        if (lower === 'abstract') {
          const hasAbstract =
            Boolean(doc.abstract?.trim()) ||
            presentHeadings.some(h => h.includes('abstract'));
          return {
            section: expected,
            status: hasAbstract ? 'Detected' : 'Missing',
            explanation: hasAbstract
              ? 'Abstract content is present.'
              : 'No Abstract was detected in the supplied content.',
            guidance: hasAbstract
              ? ''
              : 'Add a concise summary of problem, method, and key takeaways.',
          };
        }

        if (lower === 'references') {
          const hasRefs =
            doc.references.length > 0 ||
            presentHeadings.some(
              h => h.includes('reference') || h.includes('bibliography')
            );
          return {
            section: expected,
            status: hasRefs ? 'Detected' : 'Missing',
            explanation: hasRefs
              ? `${doc.references.length} reference entry(ies) found.`
              : 'No verified references were detected.',
            guidance: hasRefs
              ? ''
              : 'Insert your own verified citations/bibliography entries. InkWise never fabricates references.',
          };
        }

        const matchedSection = doc.sections.find(
          s =>
            s.heading.toLowerCase().includes(lower) ||
            lower
              .split(/\W+/)
              .some(
                tok => tok.length > 3 && s.heading.toLowerCase().includes(tok)
              )
        );
        const aiHint = aiMap.get(lower);

        if (matchedSection) {
          const wordCount = matchedSection.blocks
            .map(b => b.current_text)
            .join(' ')
            .trim()
            .split(/\s+/)
            .filter(Boolean).length;
          if (wordCount < 15) {
            return {
              section: expected,
              status: 'Incomplete',
              explanation: `"${matchedSection.heading}" has very brief content (${wordCount} words).`,
              guidance:
                aiHint?.guidance ||
                `Consider expanding "${expected}" with concrete details in your own words.`,
            };
          }
          return {
            section: expected,
            status:
              aiHint?.status === 'Needs Review' ? 'Needs Review' : 'Detected',
            explanation:
              aiHint?.explanation ||
              `Detected in section "${matchedSection.heading}" (${wordCount} words).`,
            guidance: aiHint?.guidance ?? '',
          };
        }

        return {
          section: expected,
          status: 'Missing',
          explanation:
            aiHint?.explanation ||
            `Your document does not appear to contain sufficient information about ${expected}.`,
          guidance:
            aiHint?.guidance ||
            `Consider adding details for ${expected} before finalizing.`,
        };
      }
    );

    const warnings: string[] = [];
    if (!doc.title.trim() || doc.title === 'Untitled Document') {
      warnings.push('Document title is currently generic or empty.');
    }
    if (templateConfig.sections.abstract.enabled && !doc.abstract?.trim()) {
      warnings.push(
        `${templateConfig.name} expects a "${templateConfig.sections.abstract.label.replace(/[—:]+$/, '')}" section.`
      );
    }
    let prevLvl = 1;
    doc.sections.forEach(s => {
      if (s.level - prevLvl > 1) {
        warnings.push(
          `Heading hierarchy jump before "${s.heading}" (Level ${prevLvl} -> Level ${s.level}).`
        );
      }
      prevLvl = s.level;
    });

    return {
      completeness,
      formatting_warnings: warnings,
      template_config: templateConfig,
    };
  }

  async exportDocument(rawBody: unknown) {
    const parsed = ExportArchitectRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequest(
        parsed.error.issues[0]?.message || 'Invalid export request.'
      );
    }
    return await this.getExportService().exportApprovedDocument(
      parsed.data.document,
      parsed.data.format
    );
  }
}
