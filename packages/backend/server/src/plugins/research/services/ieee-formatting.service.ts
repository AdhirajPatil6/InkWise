import { Injectable } from '@nestjs/common';
import type { ResearchTemplateType } from '@prisma/client';

export interface AcademicAuthor {
  name: string;
  affiliation?: string;
  email?: string;
}

export interface AcademicSection {
  id: string;
  heading: string;
  level: 1 | 2 | 3;
  body: string;
}

export interface AcademicFigure {
  id: string;
  number: number;
  caption: string;
  description?: string;
}

export interface AcademicTable {
  id: string;
  number: number;
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface AcademicEquation {
  id: string;
  number: number;
  latex: string;
  label?: string;
}

export interface AcademicUndoSnapshot {
  savedAt: string;
  title: string;
  templateType: ResearchTemplateType;
  structuredContent: Omit<AcademicDocumentContent, 'undoHistory'>;
}

export interface AcademicDocumentContent {
  title: string;
  authors: AcademicAuthor[];
  abstract: string;
  indexTerms: string[];
  sections: AcademicSection[];
  figures: AcademicFigure[];
  tables: AcademicTable[];
  equations: AcademicEquation[];
  acknowledgment: string;
  references: string[];
  wordCount: number;
  undoHistory?: AcademicUndoSnapshot[];
}

export interface AmbiguousSegment {
  rawHeading: string;
  detectedRole: string;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
  excerpt: string;
}

export interface FormatAsIeeeResult {
  requiresConfirmation: boolean;
  structuredContent: AcademicDocumentContent;
  missingSections: string[];
  missingFields: string[];
  ambiguousSegments: AmbiguousSegment[];
  warnings: string[];
  typstSource: string;
  latexPreview: string;
}

/**
 * Official IEEEtran Conference & Journal formatting geometry & typographic specs.
 */
export const OFFICIAL_IEEE_SPECS = {
  conference: {
    standard: 'IEEEtran conference (10pt, US Letter, 2-column)',
    pageWidthInches: 8.5,
    pageHeightInches: 11.0,
    marginTopInches: 0.75,
    marginBottomInches: 1.0,
    marginLeftInches: 0.625,
    marginRightInches: 0.625,
    columns: 2,
    columnGapInches: 0.25,
    titleSizePt: 24,
    authorSizePt: 11,
    affiliationSizePt: 10,
    abstractSizePt: 9,
    heading1SizePt: 10,
    heading2SizePt: 10,
    bodySizePt: 10,
    captionSizePt: 8,
    referenceSizePt: 8,
    firstLineIndentInches: 0.2,
  },
  journal: {
    standard: 'IEEEtran journal (10pt, US Letter, 2-column)',
    pageWidthInches: 8.5,
    pageHeightInches: 11.0,
    marginTopInches: 0.75,
    marginBottomInches: 0.85,
    marginLeftInches: 0.65,
    marginRightInches: 0.65,
    columns: 2,
    columnGapInches: 0.25,
    titleSizePt: 24,
    authorSizePt: 11,
    affiliationSizePt: 10,
    abstractSizePt: 9,
    heading1SizePt: 10,
    heading2SizePt: 10,
    bodySizePt: 10,
    captionSizePt: 8,
    referenceSizePt: 8,
    firstLineIndentInches: 0.18,
  },
} as const;

const REQUIRED_IEEE_SECTIONS = [
  'Introduction',
  'Related Work',
  'Methodology',
  'Proposed System',
  'Results and Discussion',
  'Conclusion',
];

const ROMAN_NUMERALS = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
  'XIII',
  'XIV',
  'XV',
];

export function toRoman(n: number): string {
  return ROMAN_NUMERALS[n - 1] ?? String(n);
}

export function computeAcademicWordCount(
  content: Partial<AcademicDocumentContent>
): number {
  const chunks = [
    content.title ?? '',
    content.abstract ?? '',
    ...(content.indexTerms ?? []),
    ...(content.sections ?? []).flatMap(s => [s.heading, s.body]),
    content.acknowledgment ?? '',
    ...(content.references ?? []),
  ];
  return chunks.join(' ').trim().split(/\s+/).filter(Boolean).length;
}

const KNOWN_SECTION_ALIASES: Array<{
  canonical: string;
  patterns: RegExp[];
}> = [
  {
    canonical: 'Introduction',
    patterns: [/^introduction$/i, /^background\s*(and|&)?\s*introduction$/i],
  },
  {
    canonical: 'Related Work',
    patterns: [
      /^related\s*work$/i,
      /^literature\s*review$/i,
      /^background(\s*&\s*related\s*work)?$/i,
      /^prior\s*work$/i,
    ],
  },
  {
    canonical: 'Methodology',
    patterns: [
      /^method(ology|s)?$/i,
      /^materials\s*and\s*methods$/i,
      /^experimental\s*setup$/i,
    ],
  },
  {
    canonical: 'Proposed System',
    patterns: [
      /^proposed\s*(system|approach|architecture|model|framework|method)$/i,
      /^system\s*(design|architecture|model)$/i,
    ],
  },
  {
    canonical: 'Results and Discussion',
    patterns: [
      /^results(\s*(and|&)\s*discussion)?$/i,
      /^experiments(\s*(and|&)\s*results)?$/i,
      /^evaluation$/i,
      /^discussion$/i,
    ],
  },
  {
    canonical: 'Conclusion',
    patterns: [
      /^conclusion(s)?(\s*(and|&)\s*future\s*work)?$/i,
      /^summary(\s*(and|&)\s*conclusions?)?$/i,
    ],
  },
];

function stripHeadingDecoration(line: string): string {
  return line
    .trim()
    .replace(/^#{1,4}\s+/, '')
    .replace(/^(?:[IVXLC]+|\d+(?:\.\d+)*|[A-Z])\.\s+/i, '')
    .replace(/:$/, '')
    .trim();
}

function matchCanonicalSection(headingText: string): {
  canonical: string;
  exact: boolean;
} {
  const clean = stripHeadingDecoration(headingText);
  for (const entry of KNOWN_SECTION_ALIASES) {
    if (entry.patterns.some(rx => rx.test(clean))) {
      return { canonical: entry.canonical, exact: true };
    }
  }
  return { canonical: clean, exact: false };
}

function escapeTypst(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/#/g, '\\#')
    .replace(/\$/g, '\\$')
    .replace(/@/g, '\\@')
    .replace(/</g, '\\<')
    .replace(/>/g, '\\>')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/\*/g, '\\*')
    .replace(/_/g, '\\_');
}

@Injectable()
export class IeeeFormattingService {
  getTemplateDefinition(
    templateType: ResearchTemplateType,
    customTitle?: string
  ): AcademicDocumentContent {
    const fallbackTitles: Record<ResearchTemplateType, string> = {
      ieee_conference: 'Untitled IEEE Conference Paper',
      ieee_journal: 'Untitled IEEE Journal Manuscript',
      generic_academic: 'Untitled Academic Research Paper',
      literature_review: 'Structured Literature Review Manuscript',
      research_proposal: 'Research Proposal Draft',
      thesis_chapter: 'Thesis Chapter Draft',
    };

    const title = customTitle?.trim() || fallbackTitles[templateType];

    const sectionTemplates: Record<ResearchTemplateType, AcademicSection[]> = {
      ieee_conference: [
        {
          id: 'sec-intro',
          heading: 'Introduction',
          level: 1,
          body: 'Introduce the research domain, problem statement, motivation, and key contributions.',
        },
        {
          id: 'sec-related',
          heading: 'Related Work',
          level: 1,
          body: 'Compare existing approaches from peer-reviewed literature and highlight unresolved limitations.',
        },
        {
          id: 'sec-method',
          heading: 'Methodology',
          level: 1,
          body: 'Detail the experimental protocol, datasets, formal definitions, and evaluation metrics.',
        },
        {
          id: 'sec-proposed',
          heading: 'Proposed System',
          level: 1,
          body: 'Describe the architecture, algorithm, and analytical guarantees of the proposed method.',
        },
        {
          id: 'sec-results',
          heading: 'Results and Discussion',
          level: 1,
          body: 'Present quantitative benchmarks, ablation studies, error analysis, and comparative discussion.',
        },
        {
          id: 'sec-conclusion',
          heading: 'Conclusion',
          level: 1,
          body: 'Summarize empirical conclusions, practical implications, limitations, and future work.',
        },
      ],
      ieee_journal: [
        {
          id: 'sec-intro',
          heading: 'Introduction',
          level: 1,
          body: 'Establish research significance, state hypotheses, and list contributions.',
        },
        {
          id: 'sec-related',
          heading: 'Related Work',
          level: 1,
          body: 'Survey state-of-the-art literature.',
        },
        {
          id: 'sec-formulation',
          heading: 'Problem Formulation',
          level: 1,
          body: 'Define notation, assumptions, and formal objectives.',
        },
        {
          id: 'sec-method',
          heading: 'Methodology and Architecture',
          level: 1,
          body: 'Present complete algorithmic and mathematical design.',
        },
        {
          id: 'sec-eval',
          heading: 'Experimental Evaluation',
          level: 1,
          body: 'Report datasets, baselines, statistical significance, and ablations.',
        },
        {
          id: 'sec-conclusion',
          heading: 'Conclusion',
          level: 1,
          body: 'Synthesize key insights and future directions.',
        },
      ],
      generic_academic: [
        { id: 'sec-1', heading: 'Introduction', level: 1, body: '' },
        {
          id: 'sec-2',
          heading: 'Background and Literature',
          level: 1,
          body: '',
        },
        { id: 'sec-3', heading: 'Methodology', level: 1, body: '' },
        { id: 'sec-4', heading: 'Results and Discussion', level: 1, body: '' },
        { id: 'sec-5', heading: 'Conclusion', level: 1, body: '' },
      ],
      literature_review: [
        {
          id: 'sec-1',
          heading: 'Introduction and Review Scope',
          level: 1,
          body: '',
        },
        {
          id: 'sec-2',
          heading: 'Search Strategy and Inclusion Criteria',
          level: 1,
          body: '',
        },
        {
          id: 'sec-3',
          heading: 'Thematic and Methodological Synthesis',
          level: 1,
          body: '',
        },
        {
          id: 'sec-4',
          heading: 'Conflicting Findings and Research Gaps',
          level: 1,
          body: '',
        },
        {
          id: 'sec-5',
          heading: 'Conclusion and Research Agenda',
          level: 1,
          body: '',
        },
      ],
      research_proposal: [
        {
          id: 'sec-1',
          heading: 'Problem Statement and Significance',
          level: 1,
          body: '',
        },
        {
          id: 'sec-2',
          heading: 'Research Objectives and Questions',
          level: 1,
          body: '',
        },
        {
          id: 'sec-3',
          heading: 'Preliminary Literature Review',
          level: 1,
          body: '',
        },
        {
          id: 'sec-4',
          heading: 'Proposed Methodology and Evaluation Plan',
          level: 1,
          body: '',
        },
        {
          id: 'sec-5',
          heading: 'Timeline and Expected Outcomes',
          level: 1,
          body: '',
        },
      ],
      thesis_chapter: [
        { id: 'sec-1', heading: 'Chapter Introduction', level: 1, body: '' },
        { id: 'sec-2', heading: 'Theoretical Foundations', level: 1, body: '' },
        {
          id: 'sec-3',
          heading: 'Design and Implementation',
          level: 1,
          body: '',
        },
        { id: 'sec-4', heading: 'Empirical Validation', level: 1, body: '' },
        { id: 'sec-5', heading: 'Chapter Summary', level: 1, body: '' },
      ],
    };

    const content: AcademicDocumentContent = {
      title,
      authors: [],
      abstract:
        'Provide a concise 150-250 word summary stating objective, methodology, key quantitative findings, and conclusions.',
      indexTerms: [],
      sections:
        sectionTemplates[templateType] ?? sectionTemplates.ieee_conference,
      figures: [],
      tables: [],
      equations: [],
      acknowledgment: '',
      references: [],
      wordCount: 0,
      undoHistory: [],
    };
    content.wordCount = computeAcademicWordCount(content);
    return content;
  }

  /**
   * Parses pasted / raw research text into official IEEE structure.
   * Strict invariant: NEVER invents missing authors, affiliations, emails, DOIs, or references.
   */
  formatAsIeee(
    rawText: string,
    templateType: ResearchTemplateType = 'ieee_conference'
  ): FormatAsIeeeResult {
    const normalized = rawText.replace(/\r\n/g, '\n').trim();
    const lines = normalized.split('\n');

    let title = '';
    const authors: AcademicAuthor[] = [];
    let abstract = '';
    let indexTerms: string[] = [];
    let acknowledgment = '';
    const references: string[] = [];
    const sections: AcademicSection[] = [];
    const ambiguousSegments: AmbiguousSegment[] = [];
    const warnings: string[] = [];

    type BucketKind =
      | 'preamble'
      | 'abstract'
      | 'keywords'
      | 'section'
      | 'acknowledgment'
      | 'references';

    let currentBucket: BucketKind = 'preamble';
    let currentSection: AcademicSection | null = null;
    const buffer: string[] = [];

    const flushBuffer = () => {
      const text = buffer.join('\n').trim();
      buffer.length = 0;
      if (!text) return;

      if (currentBucket === 'abstract') {
        abstract = abstract ? `${abstract}\n${text}` : text;
      } else if (currentBucket === 'keywords') {
        const terms = text
          .split(/[,;]/)
          .map(s => s.trim())
          .filter(Boolean);
        indexTerms = [...indexTerms, ...terms];
      } else if (currentBucket === 'acknowledgment') {
        acknowledgment = acknowledgment ? `${acknowledgment}\n${text}` : text;
      } else if (currentBucket === 'references') {
        const refLines = text
          .split('\n')
          .map(l => l.trim())
          .filter(Boolean);
        references.push(...refLines);
      } else if (currentBucket === 'section' && currentSection) {
        currentSection.body = currentSection.body
          ? `${currentSection.body}\n\n${text}`
          : text;
      } else if (currentBucket === 'preamble') {
        // Any remaining unassigned preamble paragraphs become an ambiguous General section rather than dropping user text
        const sectionCount = sections.length + 1;
        sections.push({
          id: `sec-auto-${sectionCount}`,
          heading: 'Introduction',
          level: 1,
          body: text,
        });
        ambiguousSegments.push({
          rawHeading: '(Unlabeled opening text)',
          detectedRole: 'Introduction',
          confidence: 'low',
          reason: 'Opening paragraphs lacked an explicit section heading.',
          excerpt: text.slice(0, 140),
        });
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();

      const titleMatch = /^Title\s*:\s*(.+)$/i.exec(line);
      if (titleMatch && !title) {
        title = titleMatch[1].trim();
        continue;
      }

      const authorMatch = /^Authors?\s*:\s*(.+)$/i.exec(line);
      if (authorMatch && currentBucket === 'preamble') {
        for (const name of authorMatch[1]
          .split(/,|;|\band\b/i)
          .map(s => s.trim())
          .filter(Boolean)) {
          authors.push({ name });
        }
        continue;
      }

      const affiliationMatch = /^Affiliations?\s*:\s*(.+)$/i.exec(line);
      if (affiliationMatch && currentBucket === 'preamble') {
        const aff = affiliationMatch[1].trim();
        if (authors.length > 0 && aff) {
          authors[authors.length - 1].affiliation = aff;
        }
        continue;
      }

      const emailMatch = /^Emails?\s*:\s*(.+)$/i.exec(line);
      if (emailMatch && currentBucket === 'preamble') {
        const em = emailMatch[1].trim();
        if (authors.length > 0 && em) {
          authors[authors.length - 1].email = em;
        }
        continue;
      }

      const abstractInline = /^Abstract\s*(?::|—|-)\s*(.*)$/i.exec(line);
      if (abstractInline) {
        flushBuffer();
        currentBucket = 'abstract';
        currentSection = null;
        if (abstractInline[1]?.trim()) {
          buffer.push(abstractInline[1].trim());
        }
        continue;
      }

      const keywordsInline =
        /^(?:Index\s*Terms|Keywords)\s*(?::|—|-)\s*(.*)$/i.exec(line);
      if (keywordsInline) {
        flushBuffer();
        currentBucket = 'keywords';
        currentSection = null;
        if (keywordsInline[1]?.trim()) {
          buffer.push(keywordsInline[1].trim());
        }
        continue;
      }

      const ackMatch = /^Acknowledgments?\s*:?\s*(.*)$/i.exec(line);
      if (ackMatch) {
        flushBuffer();
        currentBucket = 'acknowledgment';
        currentSection = null;
        if (ackMatch[1]?.trim()) {
          buffer.push(ackMatch[1].trim());
        }
        continue;
      }

      const refMatch = /^(?:References|Bibliography)\s*:?\s*$/i.exec(line);
      if (refMatch) {
        flushBuffer();
        currentBucket = 'references';
        currentSection = null;
        continue;
      }

      // If no explicit "Title:" line yet and this is the very first short non-empty line without sentence period
      if (
        !title &&
        currentBucket === 'preamble' &&
        line.length > 3 &&
        line.length <= 180 &&
        !/[.!?]$/.test(line) &&
        !line.endsWith(':')
      ) {
        title = line.replace(/^#\s*/, '');
        ambiguousSegments.push({
          rawHeading: line,
          detectedRole: 'Paper Title',
          confidence: 'medium',
          reason:
            'Inferred first heading line as paper title (no "Title:" prefix).',
          excerpt: line,
        });
        continue;
      }

      // Detect section headings: markdown #, ##, ### OR labeled "Heading:" OR short known section heading OR Roman/numeric heading
      const mdHeading = /^(#{1,3})\s+(.+)$/.exec(line);
      const explicitColonHeading =
        line.length > 0 &&
        line.length <= 80 &&
        /^[A-Za-z0-9\s.&/-]+:\s*$/.test(line);
      const numberedHeading =
        /^(?:[IVXLC]+|\d+(?:\.\d+){0,2})\.\s+[A-Z][A-Za-z0-9\s,&/-]{2,70}$/.test(
          line
        );
      const cleanAlias = matchCanonicalSection(line);
      const isBareKnownHeading =
        line.length <= 60 && cleanAlias.exact && !line.endsWith('.');

      if (
        mdHeading ||
        explicitColonHeading ||
        numberedHeading ||
        isBareKnownHeading
      ) {
        flushBuffer();
        currentBucket = 'section';
        const level: 1 | 2 | 3 = mdHeading
          ? (Math.min(3, mdHeading[1].length) as 1 | 2 | 3)
          : /^\d+\.\d+/.test(line)
            ? 2
            : 1;
        const rawHeadingText = mdHeading ? mdHeading[2] : line;
        const matched = matchCanonicalSection(rawHeadingText);
        if (!matched.exact && level === 1) {
          ambiguousSegments.push({
            rawHeading: rawHeadingText,
            detectedRole: `Custom Section (${matched.canonical})`,
            confidence: 'medium',
            reason:
              'Heading is non-standard for IEEE conference format; confirm mapping.',
            excerpt: rawHeadingText,
          });
        }
        currentSection = {
          id: `sec-${sections.length + 1}`,
          heading: matched.canonical || rawHeadingText,
          level,
          body: '',
        };
        sections.push(currentSection);
        continue;
      }

      if (
        (currentBucket === 'preamble' && line) ||
        currentBucket !== 'preamble'
      ) {
        buffer.push(rawLine);
      }
    }

    flushBuffer();

    const detectedLower = new Set(
      sections.map(s => s.heading.trim().toLowerCase())
    );
    const missingSections: string[] = [];
    if (!abstract) missingSections.push('Abstract');
    if (indexTerms.length === 0) missingSections.push('Index Terms');
    for (const reqSec of REQUIRED_IEEE_SECTIONS) {
      if (!detectedLower.has(reqSec.toLowerCase())) {
        missingSections.push(reqSec);
      }
    }
    if (references.length === 0) missingSections.push('References');

    const missingFields: string[] = [];
    if (!title) {
      missingFields.push('Title');
      warnings.push(
        'No explicit paper title detected. Provide or confirm the paper title before publishing.'
      );
    }
    if (authors.length === 0) {
      missingFields.push('Authors / Affiliations / Emails');
      warnings.push(
        'Author names, affiliations, and emails were not found in the pasted text and were NOT fabricated.'
      );
    }

    const structuredContent: AcademicDocumentContent = {
      title: title || 'Untitled Paper (Confirm Title)',
      authors,
      abstract,
      indexTerms,
      sections,
      figures: [],
      tables: [],
      equations: [],
      acknowledgment,
      references,
      wordCount: 0,
    };
    structuredContent.wordCount = computeAcademicWordCount(structuredContent);

    const typstSource = this.generateTypstSource(
      structuredContent,
      templateType
    );
    const latexPreview = this.generateLatexPreview(
      structuredContent,
      templateType
    );

    const requiresConfirmation =
      ambiguousSegments.length > 0 ||
      missingFields.length > 0 ||
      missingSections.length > 0;

    return {
      requiresConfirmation,
      structuredContent,
      missingSections,
      missingFields,
      ambiguousSegments,
      warnings,
      typstSource,
      latexPreview,
    };
  }

  generateTypstSource(
    content: AcademicDocumentContent,
    templateType: ResearchTemplateType = 'ieee_conference'
  ): string {
    const isTwoCol =
      templateType === 'ieee_conference' || templateType === 'ieee_journal';
    const spec =
      templateType === 'ieee_journal'
        ? OFFICIAL_IEEE_SPECS.journal
        : OFFICIAL_IEEE_SPECS.conference;

    const lines: string[] = [
      `#set page(paper: "us-letter", margin: (top: ${spec.marginTopInches}in, bottom: ${spec.marginBottomInches}in, left: ${spec.marginLeftInches}in, right: ${spec.marginRightInches}in))`,
      `#set text(font: ("Times New Roman", "Lora", "Libertinus Serif", "New Computer Modern"), size: ${isTwoCol ? spec.bodySizePt : 11}pt, lang: "en")`,
      `#set par(justify: ${isTwoCol ? 'true' : 'false'}, leading: 0.62em, first-line-indent: ${isTwoCol ? `${spec.firstLineIndentInches}in` : '0in'})`,
      '',
      `// Paper Title (${spec.standard})`,
      `#align(center)[`,
      `  #text(size: ${spec.titleSizePt}pt, weight: "regular")[${escapeTypst(content.title || 'Untitled Manuscript')}]`,
      `]`,
      `#v(10pt)`,
    ];

    if (content.authors.length > 0) {
      lines.push(`#align(center)[`);
      lines.push(
        content.authors
          .map(a => {
            const parts = [
              `#text(size: ${spec.authorSizePt}pt)[${escapeTypst(a.name)}]`,
            ];
            if (a.affiliation) {
              parts.push(
                `#text(size: ${spec.affiliationSizePt}pt, style: "italic")[${escapeTypst(a.affiliation)}]`
              );
            }
            if (a.email) {
              parts.push(`#text(size: 9pt)[${escapeTypst(a.email)}]`);
            }
            return parts.join(' \\\\\n    ');
          })
          .join('\n  #v(4pt)\n  ')
      );
      lines.push(`]`);
      lines.push(`#v(12pt)`);
    }

    const bodyLines: string[] = [];

    if (content.abstract?.trim()) {
      bodyLines.push(
        `#par(first-line-indent: 0in)[#text(size: ${spec.abstractSizePt}pt, weight: "bold", style: "italic")[Abstract—]#text(size: ${spec.abstractSizePt}pt, weight: "bold")[${escapeTypst(content.abstract.trim())}]]`
      );
      bodyLines.push(`#v(6pt)`);
    }

    if (content.indexTerms.length > 0) {
      bodyLines.push(
        `#par(first-line-indent: 0in)[#text(size: ${spec.abstractSizePt}pt, weight: "bold", style: "italic")[Index Terms—]#text(size: ${spec.abstractSizePt}pt, weight: "bold")[${escapeTypst(content.indexTerms.join(', '))}.]]`
      );
      bodyLines.push(`#v(10pt)`);
    }

    let level1Idx = 0;
    let level2Idx = 0;
    let level3Idx = 0;

    for (const sec of content.sections) {
      if (sec.level === 1) {
        level1Idx++;
        level2Idx = 0;
        level3Idx = 0;
        const prefix = isTwoCol ? `${toRoman(level1Idx)}. ` : `${level1Idx}. `;
        const titleStr = isTwoCol ? sec.heading.toUpperCase() : sec.heading;
        bodyLines.push(`#v(8pt)`);
        if (isTwoCol) {
          bodyLines.push(
            `#align(center)[#text(size: ${spec.heading1SizePt}pt)[${escapeTypst(prefix + titleStr)}]]`
          );
        } else {
          bodyLines.push(
            `#text(size: 13pt, weight: "bold")[${escapeTypst(prefix + titleStr)}]`
          );
        }
        bodyLines.push(`#v(4pt)`);
      } else if (sec.level === 2) {
        level2Idx++;
        level3Idx = 0;
        const letter = String.fromCharCode(64 + level2Idx);
        bodyLines.push(`#v(5pt)`);
        bodyLines.push(
          `#par(first-line-indent: 0in)[#text(size: ${spec.heading2SizePt}pt, style: "italic")[${escapeTypst(`${letter}. ${sec.heading}`)}]]`
        );
        bodyLines.push(`#v(3pt)`);
      } else {
        level3Idx++;
        bodyLines.push(
          `#par(first-line-indent: 0.15in)[#text(size: ${spec.bodySizePt}pt, style: "italic")[${level3Idx}) ${escapeTypst(sec.heading)}:]]`
        );
      }

      const paragraphs = sec.body
        .split(/\n{2,}/)
        .map(p => p.trim())
        .filter(Boolean);
      for (const p of paragraphs) {
        bodyLines.push(escapeTypst(p));
        bodyLines.push('');
      }
    }

    for (const eq of content.equations ?? []) {
      bodyLines.push(
        `#grid(columns: (1fr, auto), align: (center, right))[#text(style: "italic")[${escapeTypst(eq.latex)}]][(${eq.number})]`
      );
      bodyLines.push(`#v(4pt)`);
    }

    for (const fig of content.figures ?? []) {
      bodyLines.push(
        `#rect(width: 100%, stroke: 0.6pt + gray, inset: 8pt)[#align(center)[#text(size: 8pt)[${escapeTypst(fig.description || 'Figure placeholder')}]]]`
      );
      bodyLines.push(
        `#align(center)[#text(size: ${spec.captionSizePt}pt)[Fig. ${fig.number}. ${escapeTypst(fig.caption)}]]`
      );
      bodyLines.push(`#v(6pt)`);
    }

    for (const tbl of content.tables ?? []) {
      bodyLines.push(
        `#align(center)[#text(size: ${spec.captionSizePt}pt)[TABLE ${toRoman(tbl.number)}\\n${escapeTypst(tbl.caption.toUpperCase())}]]`
      );
      if (tbl.headers.length > 0) {
        const colSpec = `(${tbl.headers.map(() => '1fr').join(', ')})`;
        const cells = [...tbl.headers, ...tbl.rows.flat()]
          .map(c => `[#text(size: 8pt)[${escapeTypst(c)}]]`)
          .join(', ');
        bodyLines.push(`#table(columns: ${colSpec}, stroke: 0.5pt, ${cells})`);
      }
      bodyLines.push(`#v(6pt)`);
    }

    if (content.acknowledgment?.trim()) {
      bodyLines.push(`#v(8pt)`);
      bodyLines.push(
        isTwoCol
          ? `#align(center)[#text(size: ${spec.heading1SizePt}pt)[ACKNOWLEDGMENT]]`
          : `#text(size: 13pt, weight: "bold")[Acknowledgment]`
      );
      bodyLines.push(`#v(3pt)`);
      bodyLines.push(escapeTypst(content.acknowledgment.trim()));
      bodyLines.push('');
    }

    if (content.references.length > 0) {
      bodyLines.push(`#v(8pt)`);
      bodyLines.push(
        isTwoCol
          ? `#align(center)[#text(size: ${spec.heading1SizePt}pt)[REFERENCES]]`
          : `#text(size: 13pt, weight: "bold")[References]`
      );
      bodyLines.push(`#v(4pt)`);
      content.references.forEach((ref, idx) => {
        const cleanRef = ref.replace(/^\[\d+\]\s*/, '');
        bodyLines.push(
          `#par(first-line-indent: 0in, hanging-indent: 0.22in)[#text(size: ${spec.referenceSizePt}pt)[\\[${idx + 1}\\] ${escapeTypst(cleanRef)}]]`
        );
      });
    }

    if (isTwoCol) {
      lines.push(`#columns(2, gutter: ${spec.columnGapInches}in)[`);
      lines.push(bodyLines.map(l => `  ${l}`).join('\n'));
      lines.push(`]`);
    } else {
      lines.push(...bodyLines);
    }

    return lines.join('\n');
  }

  generateLatexPreview(
    content: AcademicDocumentContent,
    templateType: ResearchTemplateType = 'ieee_conference'
  ): string {
    const escapeTex = (str: string) =>
      str.replace(/\\/g, '\\textbackslash{}').replace(/([&%$#_{}])/g, '\\$1');

    const docClass =
      templateType === 'ieee_journal'
        ? '\\documentclass[journal]{IEEEtran}'
        : templateType === 'ieee_conference'
          ? '\\documentclass[conference]{IEEEtran}'
          : '\\documentclass[11pt]{article}';

    const blocks: string[] = [
      docClass,
      '\\usepackage{cite}',
      '\\usepackage{amsmath,amssymb,amsfonts}',
      '\\usepackage{graphicx}',
      '\\begin{document}',
      `\\title{${escapeTex(content.title || 'Untitled Manuscript')}}`,
    ];

    if (content.authors.length > 0) {
      const authorBlocks = content.authors
        .map(a => {
          const lines = [`\\IEEEauthorblockN{${escapeTex(a.name)}}`];
          const aff = [a.affiliation, a.email].filter(Boolean).join(' \\\\ ');
          if (aff) lines.push(`\\IEEEauthorblockA{${escapeTex(aff)}}`);
          return lines.join('\n');
        })
        .join('\n\\and\n');
      blocks.push(`\\author{${authorBlocks}}`);
    } else {
      blocks.push('\\author{}');
    }

    blocks.push('\\maketitle');

    if (content.abstract?.trim()) {
      blocks.push(
        `\\begin{abstract}\n${escapeTex(content.abstract.trim())}\n\\end{abstract}`
      );
    }
    if (content.indexTerms.length > 0) {
      blocks.push(
        `\\begin{IEEEkeywords}\n${escapeTex(content.indexTerms.join(', '))}\n\\end{IEEEkeywords}`
      );
    }

    for (const sec of content.sections) {
      const cmd =
        sec.level === 1
          ? '\\section'
          : sec.level === 2
            ? '\\subsection'
            : '\\subsubsection';
      blocks.push(`${cmd}{${escapeTex(sec.heading)}}`);
      if (sec.body?.trim()) {
        blocks.push(escapeTex(sec.body.trim()));
      }
    }

    if (content.acknowledgment?.trim()) {
      blocks.push(
        `\\section*{Acknowledgment}\n${escapeTex(content.acknowledgment.trim())}`
      );
    }

    if (content.references.length > 0) {
      blocks.push('\\begin{thebibliography}{99}');
      content.references.forEach((ref, idx) => {
        const cleanRef = ref.replace(/^\[\d+\]\s*/, '');
        blocks.push(`\\bibitem{b${idx + 1}} ${escapeTex(cleanRef)}`);
      });
      blocks.push('\\end{thebibliography}');
    }

    blocks.push('\\end{document}');
    return blocks.join('\n\n');
  }
}
