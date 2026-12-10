import type {
  ArchitectDocumentType,
  ArchitectTemplateId,
  DocumentCategory,
} from '../schemas/document-architect.schema';

export interface DocumentTypeCatalogItem {
  type: ArchitectDocumentType;
  label: string;
  category: DocumentCategory;
  categoryLabel: string;
  defaultTemplate: ArchitectTemplateId;
  expectedSections: string[];
  description: string;
}

export interface ArchitectHeadingRule {
  size_pt: number;
  bold: boolean;
  italic: boolean;
  uppercase: boolean;
  alignment: 'left' | 'center' | 'right';
  numbering: 'roman' | 'alpha' | 'decimal' | 'none';
  spacing_before_pt: number;
  spacing_after_pt: number;
}

export interface ArchitectTemplateConfig {
  template_id: ArchitectTemplateId;
  name: string;
  description: string;
  implemented_scope_note: string;
  page: {
    size: 'A4' | 'Letter';
    width_inches: number;
    height_inches: number;
    columns: 1 | 2;
    column_gap_inches: number;
    margins: {
      top: number;
      bottom: number;
      left: number;
      right: number;
    };
    page_numbering: boolean;
    header_text: string;
    footer_text: string;
    show_toc: boolean;
  };
  typography: {
    body_font: string;
    body_size: number;
    heading_font: string;
    line_spacing: number;
    paragraph_spacing_pt: number;
    alignment: 'left' | 'justify' | 'center';
    first_line_indent_inches: number;
  };
  sections: {
    title: {
      size_pt: number;
      bold: boolean;
      alignment: 'left' | 'center';
    };
    abstract: {
      enabled: boolean;
      label: string;
      size_pt: number;
      italic_label: boolean;
    };
    heading_1: ArchitectHeadingRule;
    heading_2: ArchitectHeadingRule;
    heading_3: ArchitectHeadingRule;
    references: {
      heading: string;
      style_label: string;
      hanging_indent_inches: number;
    };
  };
}

export const DOCUMENT_TYPE_CATALOG: DocumentTypeCatalogItem[] = [
  // Academic Documents
  {
    type: 'research_paper',
    label: 'Research Paper',
    category: 'academic',
    categoryLabel: 'Academic Documents',
    defaultTemplate: 'ieee',
    expectedSections: [
      'Abstract',
      'Introduction',
      'Literature Review',
      'Methodology',
      'Results',
      'Discussion',
      'Conclusion',
      'References',
    ],
    description:
      'Structured scholarly paper with empirical/analytical sections and citations.',
  },
  {
    type: 'literature_review',
    label: 'Literature Review',
    category: 'academic',
    categoryLabel: 'Academic Documents',
    defaultTemplate: 'apa_7',
    expectedSections: [
      'Abstract',
      'Introduction',
      'Search & Selection Strategy',
      'Thematic Synthesis',
      'Research Gaps',
      'Conclusion',
      'References',
    ],
    description:
      'Comparative synthesis of prior peer-reviewed literature and open gaps.',
  },
  {
    type: 'thesis',
    label: 'Thesis',
    category: 'academic',
    categoryLabel: 'Academic Documents',
    defaultTemplate: 'generic_academic',
    expectedSections: [
      'Abstract',
      'Introduction',
      'Literature Review',
      'Methodology',
      'Implementation / Experiments',
      'Results & Discussion',
      'Conclusion & Future Work',
      'References',
    ],
    description: 'Comprehensive multi-chapter academic thesis structure.',
  },
  {
    type: 'dissertation',
    label: 'Dissertation',
    category: 'academic',
    categoryLabel: 'Academic Documents',
    defaultTemplate: 'chicago',
    expectedSections: [
      'Abstract',
      'Introduction',
      'Literature Review',
      'Theoretical Framework',
      'Methodology',
      'Findings',
      'Discussion',
      'Conclusion',
      'References',
    ],
    description:
      'Doctoral dissertation layout with formal chapters and bibliography.',
  },
  {
    type: 'academic_assignment',
    label: 'Academic Assignment',
    category: 'academic',
    categoryLabel: 'Academic Documents',
    defaultTemplate: 'apa_7',
    expectedSections: ['Introduction', 'Analysis', 'Conclusion', 'References'],
    description:
      'Coursework assignment with clear analytical responses and sources.',
  },
  {
    type: 'research_proposal',
    label: 'Research Proposal',
    category: 'academic',
    categoryLabel: 'Academic Documents',
    defaultTemplate: 'generic_academic',
    expectedSections: [
      'Abstract',
      'Problem Statement',
      'Objectives',
      'Background & Literature',
      'Proposed Methodology',
      'Timeline & Deliverables',
      'References',
    ],
    description:
      'Grant or thesis proposal outlining problem, scope, and research plan.',
  },
  // Professional Documents
  {
    type: 'project_report',
    label: 'Project Report',
    category: 'professional',
    categoryLabel: 'Professional Documents',
    defaultTemplate: 'project_report_standard',
    expectedSections: [
      'Executive Summary',
      'Project Objectives',
      'Scope & Architecture',
      'Implementation Progress',
      'Results & Deliverables',
      'Conclusion & Next Steps',
    ],
    description:
      'Structured organizational or engineering project report with TOC support.',
  },
  {
    type: 'technical_report',
    label: 'Technical Report',
    category: 'professional',
    categoryLabel: 'Professional Documents',
    defaultTemplate: 'technical_spec',
    expectedSections: [
      'Summary',
      'Introduction',
      'System Architecture',
      'Evaluation & Benchmarks',
      'Findings & Recommendations',
      'References',
    ],
    description: 'Formal engineering/R&D technical evaluation report.',
  },
  {
    type: 'business_proposal',
    label: 'Business Proposal',
    category: 'professional',
    categoryLabel: 'Professional Documents',
    defaultTemplate: 'business_proposal_clean',
    expectedSections: [
      'Executive Summary',
      'Problem & Opportunity',
      'Proposed Solution',
      'Deliverables & Timeline',
      'Budget / Resources',
      'Conclusion',
    ],
    description:
      'Client-ready proposal focused on value, scope, and milestones.',
  },
  {
    type: 'project_documentation',
    label: 'Project Documentation',
    category: 'professional',
    categoryLabel: 'Professional Documents',
    defaultTemplate: 'technical_spec',
    expectedSections: [
      'Overview',
      'Architecture',
      'Setup & Configuration',
      'Usage Workflows',
      'Troubleshooting',
    ],
    description: 'Internal or external project handbook and operational guide.',
  },
  {
    type: 'case_study',
    label: 'Case Study',
    category: 'professional',
    categoryLabel: 'Professional Documents',
    defaultTemplate: 'business_proposal_clean',
    expectedSections: [
      'Overview',
      'Challenge',
      'Approach & Solution',
      'Measured Outcomes',
      'Key Takeaways',
    ],
    description:
      'Evidence-based retrospective examining a concrete deployment or case.',
  },
  {
    type: 'business_report',
    label: 'Business Report',
    category: 'professional',
    categoryLabel: 'Professional Documents',
    defaultTemplate: 'project_report_standard',
    expectedSections: [
      'Executive Summary',
      'Context & Metrics',
      'Analysis',
      'Recommendations',
      'Conclusion',
    ],
    description: 'Decision-oriented operational or market report.',
  },
  // Educational Documents
  {
    type: 'study_notes',
    label: 'Study Notes',
    category: 'educational',
    categoryLabel: 'Educational Documents',
    defaultTemplate: 'study_guide_structured',
    expectedSections: [
      'Core Concepts',
      'Detailed Notes',
      'Examples',
      'Key Takeaways',
    ],
    description:
      'Organized study material with concept blocks and clear takeaways.',
  },
  {
    type: 'learning_guide',
    label: 'Learning Guide',
    category: 'educational',
    categoryLabel: 'Educational Documents',
    defaultTemplate: 'study_guide_structured',
    expectedSections: [
      'Learning Objectives',
      'Prerequisites',
      'Core Modules',
      'Practice Exercises',
      'Summary',
    ],
    description: 'Step-by-step instructional guide structured for learners.',
  },
  {
    type: 'qa_document',
    label: 'Question and Answer Document',
    category: 'educational',
    categoryLabel: 'Educational Documents',
    defaultTemplate: 'study_guide_structured',
    expectedSections: ['Topic Overview', 'Questions & Answers', 'Summary'],
    description:
      'Structured Q&A compilation without losing author explanations.',
  },
  {
    type: 'summary_notes',
    label: 'Summary Notes',
    category: 'educational',
    categoryLabel: 'Educational Documents',
    defaultTemplate: 'study_guide_structured',
    expectedSections: ['Overview', 'Key Points', 'Actionable Takeaways'],
    description: 'Concise distillation of notes into logical topical sections.',
  },
  // Technical Documents
  {
    type: 'technical_documentation',
    label: 'Technical Documentation',
    category: 'technical',
    categoryLabel: 'Technical Documents',
    defaultTemplate: 'technical_spec',
    expectedSections: [
      'Introduction',
      'Core Concepts',
      'Architecture & Components',
      'Configuration',
      'Examples',
    ],
    description: 'Clear hierarchical documentation for engineering systems.',
  },
  {
    type: 'api_documentation',
    label: 'API Documentation',
    category: 'technical',
    categoryLabel: 'Technical Documents',
    defaultTemplate: 'technical_spec',
    expectedSections: [
      'Overview',
      'Authentication',
      'Endpoints & Schemas',
      'Error Handling',
      'Examples',
    ],
    description:
      'Structured API reference preserving endpoint paths and parameters verbatim.',
  },
  {
    type: 'readme',
    label: 'README',
    category: 'technical',
    categoryLabel: 'Technical Documents',
    defaultTemplate: 'readme_markdown',
    expectedSections: [
      'Overview',
      'Features',
      'Installation & Setup',
      'Usage',
      'Configuration & Testing',
    ],
    description: 'Clean repository README structure.',
  },
  {
    type: 'software_project_report',
    label: 'Software Project Report',
    category: 'technical',
    categoryLabel: 'Technical Documents',
    defaultTemplate: 'project_report_standard',
    expectedSections: [
      'Abstract',
      'Introduction',
      'System Requirements',
      'System Design & Architecture',
      'Implementation',
      'Testing & Results',
      'Conclusion',
    ],
    description: 'Academic or engineering capstone software project report.',
  },
  // Creative Documents
  {
    type: 'blog_article',
    label: 'Blog Article',
    category: 'creative',
    categoryLabel: 'Creative Documents',
    defaultTemplate: 'editorial_clean',
    expectedSections: ['Introduction', 'Main Discussion', 'Conclusion'],
    description: 'Readable web article preserving author voice.',
  },
  {
    type: 'essay',
    label: 'Essay',
    category: 'creative',
    categoryLabel: 'Creative Documents',
    defaultTemplate: 'mla_9',
    expectedSections: ['Introduction & Thesis', 'Body Arguments', 'Conclusion'],
    description:
      'Cohesive thematic essay with clean typography and optional citations.',
  },
  {
    type: 'newsletter',
    label: 'Newsletter',
    category: 'creative',
    categoryLabel: 'Creative Documents',
    defaultTemplate: 'editorial_clean',
    expectedSections: ['Highlights', 'Main Story', 'Links & Closing'],
    description: 'Digestible multi-section newsletter format.',
  },
];

export const ARCHITECT_TEMPLATES: Record<
  ArchitectTemplateId,
  ArchitectTemplateConfig
> = {
  ieee: {
    template_id: 'ieee',
    name: 'IEEE (2-Column Conference)',
    description:
      'US Letter, 2-column body with centered title span, 10pt Times New Roman, Roman-numeral Level 1 headings.',
    implemented_scope_note:
      'Implements US Letter geometry, 2-column body in preview/PDF/DOCX, Roman Level-1 & Italic Letter Level-2 headings, caption labels, and bibliography section. Full LaTeX/BibTeX compilation requires external TeX tooling.',
    page: {
      size: 'Letter',
      width_inches: 8.5,
      height_inches: 11.0,
      columns: 2,
      column_gap_inches: 0.25,
      margins: { top: 0.75, bottom: 1.0, left: 0.625, right: 0.625 },
      page_numbering: false,
      header_text: '',
      footer_text: '',
      show_toc: false,
    },
    typography: {
      body_font: 'Times New Roman',
      body_size: 10,
      heading_font: 'Times New Roman',
      line_spacing: 1.15,
      paragraph_spacing_pt: 4,
      alignment: 'justify',
      first_line_indent_inches: 0.2,
    },
    sections: {
      title: { size_pt: 24, bold: false, alignment: 'center' },
      abstract: {
        enabled: true,
        label: 'Abstract—',
        size_pt: 9,
        italic_label: true,
      },
      heading_1: {
        size_pt: 10,
        bold: false,
        italic: false,
        uppercase: true,
        alignment: 'center',
        numbering: 'roman',
        spacing_before_pt: 12,
        spacing_after_pt: 6,
      },
      heading_2: {
        size_pt: 10,
        bold: false,
        italic: true,
        uppercase: false,
        alignment: 'left',
        numbering: 'alpha',
        spacing_before_pt: 8,
        spacing_after_pt: 4,
      },
      heading_3: {
        size_pt: 10,
        bold: false,
        italic: true,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 6,
        spacing_after_pt: 2,
      },
      references: {
        heading: 'References',
        style_label: 'IEEE Numbered [1]',
        hanging_indent_inches: 0.25,
      },
    },
  },
  apa_7: {
    template_id: 'apa_7',
    name: 'APA 7th Edition',
    description:
      'US Letter, 1-column double-spaced 12pt Times New Roman, 1-inch margins, bold centered H1 & left bold H2.',
    implemented_scope_note:
      'Implements 1-inch US Letter margins, double spacing (2.0x), 0.5in first-line paragraph indent, APA Level 1-3 heading hierarchy, page numbers, and hanging-indent References layout.',
    page: {
      size: 'Letter',
      width_inches: 8.5,
      height_inches: 11.0,
      columns: 1,
      column_gap_inches: 0,
      margins: { top: 1.0, bottom: 1.0, left: 1.0, right: 1.0 },
      page_numbering: true,
      header_text: '',
      footer_text: '',
      show_toc: false,
    },
    typography: {
      body_font: 'Times New Roman',
      body_size: 12,
      heading_font: 'Times New Roman',
      line_spacing: 2.0,
      paragraph_spacing_pt: 0,
      alignment: 'left',
      first_line_indent_inches: 0.5,
    },
    sections: {
      title: { size_pt: 14, bold: true, alignment: 'center' },
      abstract: {
        enabled: true,
        label: 'Abstract',
        size_pt: 12,
        italic_label: false,
      },
      heading_1: {
        size_pt: 12,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'center',
        numbering: 'none',
        spacing_before_pt: 12,
        spacing_after_pt: 6,
      },
      heading_2: {
        size_pt: 12,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 10,
        spacing_after_pt: 4,
      },
      heading_3: {
        size_pt: 12,
        bold: true,
        italic: true,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 8,
        spacing_after_pt: 4,
      },
      references: {
        heading: 'References',
        style_label: 'APA 7 Author-Date',
        hanging_indent_inches: 0.5,
      },
    },
  },
  mla_9: {
    template_id: 'mla_9',
    name: 'MLA 9th Edition',
    description:
      'US Letter, 1-inch margins, 12pt Times New Roman, double-spaced, Works Cited hanging indent.',
    implemented_scope_note:
      'Implements 1-inch US Letter margins, double-spaced 12pt Times New Roman, centered title, header page numbering, and Works Cited hanging indent.',
    page: {
      size: 'Letter',
      width_inches: 8.5,
      height_inches: 11.0,
      columns: 1,
      column_gap_inches: 0,
      margins: { top: 1.0, bottom: 1.0, left: 1.0, right: 1.0 },
      page_numbering: true,
      header_text: '',
      footer_text: '',
      show_toc: false,
    },
    typography: {
      body_font: 'Times New Roman',
      body_size: 12,
      heading_font: 'Times New Roman',
      line_spacing: 2.0,
      paragraph_spacing_pt: 0,
      alignment: 'left',
      first_line_indent_inches: 0.5,
    },
    sections: {
      title: { size_pt: 12, bold: false, alignment: 'center' },
      abstract: {
        enabled: false,
        label: 'Summary',
        size_pt: 12,
        italic_label: false,
      },
      heading_1: {
        size_pt: 12,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'decimal',
        spacing_before_pt: 10,
        spacing_after_pt: 4,
      },
      heading_2: {
        size_pt: 12,
        bold: false,
        italic: true,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 8,
        spacing_after_pt: 4,
      },
      heading_3: {
        size_pt: 12,
        bold: false,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 6,
        spacing_after_pt: 2,
      },
      references: {
        heading: 'Works Cited',
        style_label: 'MLA 9 Works Cited',
        hanging_indent_inches: 0.5,
      },
    },
  },
  chicago: {
    template_id: 'chicago',
    name: 'Chicago Manual of Style',
    description:
      'US Letter, 1-inch margins, 12pt Georgia/Times, generous 1.8x spacing, Bibliography layout.',
    implemented_scope_note:
      'Implements 1-inch margins, serif body typography, centered Level-1 headings, page numbering, and Bibliography section.',
    page: {
      size: 'Letter',
      width_inches: 8.5,
      height_inches: 11.0,
      columns: 1,
      column_gap_inches: 0,
      margins: { top: 1.0, bottom: 1.0, left: 1.0, right: 1.0 },
      page_numbering: true,
      header_text: '',
      footer_text: '',
      show_toc: false,
    },
    typography: {
      body_font: 'Georgia',
      body_size: 12,
      heading_font: 'Georgia',
      line_spacing: 1.8,
      paragraph_spacing_pt: 4,
      alignment: 'left',
      first_line_indent_inches: 0.5,
    },
    sections: {
      title: { size_pt: 16, bold: true, alignment: 'center' },
      abstract: {
        enabled: true,
        label: 'Abstract',
        size_pt: 11,
        italic_label: false,
      },
      heading_1: {
        size_pt: 13,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'center',
        numbering: 'none',
        spacing_before_pt: 14,
        spacing_after_pt: 6,
      },
      heading_2: {
        size_pt: 12,
        bold: false,
        italic: true,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 10,
        spacing_after_pt: 4,
      },
      heading_3: {
        size_pt: 11,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 8,
        spacing_after_pt: 2,
      },
      references: {
        heading: 'Bibliography',
        style_label: 'Chicago Bibliography',
        hanging_indent_inches: 0.5,
      },
    },
  },
  generic_academic: {
    template_id: 'generic_academic',
    name: 'Generic Academic Format',
    description:
      'A4 single-column manuscript, 11pt serif body, decimal numbered sections, clear captions.',
    implemented_scope_note:
      'Implements A4 single-column geometry, 1-inch margins, decimal section numbering, page numbers, and numbered References.',
    page: {
      size: 'A4',
      width_inches: 8.27,
      height_inches: 11.69,
      columns: 1,
      column_gap_inches: 0,
      margins: { top: 1.0, bottom: 1.0, left: 1.0, right: 1.0 },
      page_numbering: true,
      header_text: '',
      footer_text: '',
      show_toc: true,
    },
    typography: {
      body_font: 'Times New Roman',
      body_size: 11,
      heading_font: 'Times New Roman',
      line_spacing: 1.5,
      paragraph_spacing_pt: 6,
      alignment: 'justify',
      first_line_indent_inches: 0,
    },
    sections: {
      title: { size_pt: 18, bold: true, alignment: 'center' },
      abstract: {
        enabled: true,
        label: 'Abstract',
        size_pt: 10,
        italic_label: false,
      },
      heading_1: {
        size_pt: 13,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'decimal',
        spacing_before_pt: 14,
        spacing_after_pt: 6,
      },
      heading_2: {
        size_pt: 11.5,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'decimal',
        spacing_before_pt: 10,
        spacing_after_pt: 4,
      },
      heading_3: {
        size_pt: 11,
        bold: false,
        italic: true,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 8,
        spacing_after_pt: 2,
      },
      references: {
        heading: 'References',
        style_label: 'Academic Numbered',
        hanging_indent_inches: 0.35,
      },
    },
  },
  project_report_standard: {
    template_id: 'project_report_standard',
    name: 'Project & Business Report',
    description:
      'A4 executive layout, clean sans-serif typography (11pt), Table of Contents, numbered sections.',
    implemented_scope_note:
      'Implements A4 margins, Table of Contents block, decimal section hierarchy, callout/table support, headers, and page numbers.',
    page: {
      size: 'A4',
      width_inches: 8.27,
      height_inches: 11.69,
      columns: 1,
      column_gap_inches: 0,
      margins: { top: 0.9, bottom: 0.9, left: 0.9, right: 0.9 },
      page_numbering: true,
      header_text: 'Project Report',
      footer_text: 'Prepared in InkWise AI Document Architect',
      show_toc: true,
    },
    typography: {
      body_font: 'Calibri',
      body_size: 11,
      heading_font: 'Arial',
      line_spacing: 1.35,
      paragraph_spacing_pt: 8,
      alignment: 'left',
      first_line_indent_inches: 0,
    },
    sections: {
      title: { size_pt: 22, bold: true, alignment: 'left' },
      abstract: {
        enabled: true,
        label: 'Executive Summary',
        size_pt: 11,
        italic_label: false,
      },
      heading_1: {
        size_pt: 15,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'decimal',
        spacing_before_pt: 16,
        spacing_after_pt: 6,
      },
      heading_2: {
        size_pt: 12.5,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'decimal',
        spacing_before_pt: 12,
        spacing_after_pt: 4,
      },
      heading_3: {
        size_pt: 11,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 8,
        spacing_after_pt: 3,
      },
      references: {
        heading: 'References & Appendices',
        style_label: 'Standard List',
        hanging_indent_inches: 0.25,
      },
    },
  },
  technical_spec: {
    template_id: 'technical_spec',
    name: 'Technical & API Documentation',
    description:
      'Clean sans-serif layout optimized for system architecture specs, endpoints, tables, and code blocks.',
    implemented_scope_note:
      'Implements A4 margins, TOC, decimal heading hierarchy, structured table/code rendering, and page numbers.',
    page: {
      size: 'A4',
      width_inches: 8.27,
      height_inches: 11.69,
      columns: 1,
      column_gap_inches: 0,
      margins: { top: 0.85, bottom: 0.85, left: 0.85, right: 0.85 },
      page_numbering: true,
      header_text: 'Technical Documentation',
      footer_text: '',
      show_toc: true,
    },
    typography: {
      body_font: 'Arial',
      body_size: 10.5,
      heading_font: 'Arial',
      line_spacing: 1.4,
      paragraph_spacing_pt: 7,
      alignment: 'left',
      first_line_indent_inches: 0,
    },
    sections: {
      title: { size_pt: 20, bold: true, alignment: 'left' },
      abstract: {
        enabled: true,
        label: 'Overview',
        size_pt: 10.5,
        italic_label: false,
      },
      heading_1: {
        size_pt: 14,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'decimal',
        spacing_before_pt: 14,
        spacing_after_pt: 6,
      },
      heading_2: {
        size_pt: 12,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'decimal',
        spacing_before_pt: 10,
        spacing_after_pt: 4,
      },
      heading_3: {
        size_pt: 10.5,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 8,
        spacing_after_pt: 3,
      },
      references: {
        heading: 'References',
        style_label: 'Technical Links',
        hanging_indent_inches: 0.25,
      },
    },
  },
  business_proposal_clean: {
    template_id: 'business_proposal_clean',
    name: 'Business Proposal & Case Study',
    description:
      'US Letter modern proposal template with clean typography, left-aligned bold headings, and footer numbering.',
    implemented_scope_note:
      'Implements US Letter single-column layout, unnumbered bold section headers, executive summary framing, and footer page numbering.',
    page: {
      size: 'Letter',
      width_inches: 8.5,
      height_inches: 11.0,
      columns: 1,
      column_gap_inches: 0,
      margins: { top: 0.9, bottom: 0.9, left: 1.0, right: 1.0 },
      page_numbering: true,
      header_text: '',
      footer_text: 'Proposal & Case Study',
      show_toc: false,
    },
    typography: {
      body_font: 'Calibri',
      body_size: 11,
      heading_font: 'Calibri',
      line_spacing: 1.35,
      paragraph_spacing_pt: 8,
      alignment: 'left',
      first_line_indent_inches: 0,
    },
    sections: {
      title: { size_pt: 24, bold: true, alignment: 'left' },
      abstract: {
        enabled: true,
        label: 'Executive Summary',
        size_pt: 11,
        italic_label: false,
      },
      heading_1: {
        size_pt: 15,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 16,
        spacing_after_pt: 6,
      },
      heading_2: {
        size_pt: 12.5,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 10,
        spacing_after_pt: 4,
      },
      heading_3: {
        size_pt: 11,
        bold: true,
        italic: true,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 8,
        spacing_after_pt: 2,
      },
      references: {
        heading: 'Supporting Sources',
        style_label: 'Standard List',
        hanging_indent_inches: 0.25,
      },
    },
  },
  study_guide_structured: {
    template_id: 'study_guide_structured',
    name: 'Educational Study Guide',
    description:
      'Clear 11pt sans-serif educational layout with scannable section headers, lists, and Q&A readability.',
    implemented_scope_note:
      'Implements A4 layout, generous line spacing (1.45x), list/callout support, TOC, and page numbering.',
    page: {
      size: 'A4',
      width_inches: 8.27,
      height_inches: 11.69,
      columns: 1,
      column_gap_inches: 0,
      margins: { top: 0.85, bottom: 0.85, left: 0.85, right: 0.85 },
      page_numbering: true,
      header_text: 'Study Guide',
      footer_text: '',
      show_toc: true,
    },
    typography: {
      body_font: 'Calibri',
      body_size: 11,
      heading_font: 'Calibri',
      line_spacing: 1.45,
      paragraph_spacing_pt: 7,
      alignment: 'left',
      first_line_indent_inches: 0,
    },
    sections: {
      title: { size_pt: 20, bold: true, alignment: 'left' },
      abstract: {
        enabled: true,
        label: 'Overview',
        size_pt: 11,
        italic_label: false,
      },
      heading_1: {
        size_pt: 14,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'decimal',
        spacing_before_pt: 14,
        spacing_after_pt: 6,
      },
      heading_2: {
        size_pt: 12,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 10,
        spacing_after_pt: 4,
      },
      heading_3: {
        size_pt: 11,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 8,
        spacing_after_pt: 2,
      },
      references: {
        heading: 'Further Reading',
        style_label: 'Reference List',
        hanging_indent_inches: 0.25,
      },
    },
  },
  editorial_clean: {
    template_id: 'editorial_clean',
    name: 'Editorial Article & Newsletter',
    description:
      'Expressive serif/editorial layout (Georgia 11.5pt, 1.6x line height) preserving author tone.',
    implemented_scope_note:
      'Implements US Letter single-column editorial typography with left-aligned headings and subtle page numbers.',
    page: {
      size: 'Letter',
      width_inches: 8.5,
      height_inches: 11.0,
      columns: 1,
      column_gap_inches: 0,
      margins: { top: 1.0, bottom: 1.0, left: 1.1, right: 1.1 },
      page_numbering: true,
      header_text: '',
      footer_text: '',
      show_toc: false,
    },
    typography: {
      body_font: 'Georgia',
      body_size: 11.5,
      heading_font: 'Georgia',
      line_spacing: 1.6,
      paragraph_spacing_pt: 10,
      alignment: 'left',
      first_line_indent_inches: 0,
    },
    sections: {
      title: { size_pt: 24, bold: true, alignment: 'left' },
      abstract: {
        enabled: true,
        label: 'Lead Summary',
        size_pt: 11.5,
        italic_label: true,
      },
      heading_1: {
        size_pt: 15,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 16,
        spacing_after_pt: 6,
      },
      heading_2: {
        size_pt: 13,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 12,
        spacing_after_pt: 4,
      },
      heading_3: {
        size_pt: 11.5,
        bold: false,
        italic: true,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 8,
        spacing_after_pt: 3,
      },
      references: {
        heading: 'Links & References',
        style_label: 'Editorial Links',
        hanging_indent_inches: 0.25,
      },
    },
  },
  readme_markdown: {
    template_id: 'readme_markdown',
    name: 'Developer README Spec',
    description:
      'Clean developer-friendly specification optimized for Markdown, DOCX, and PDF technical documentation.',
    implemented_scope_note:
      'Implements clean hierarchical headings, ordered/unordered lists, code blocks, and tables.',
    page: {
      size: 'A4',
      width_inches: 8.27,
      height_inches: 11.69,
      columns: 1,
      column_gap_inches: 0,
      margins: { top: 0.75, bottom: 0.75, left: 0.8, right: 0.8 },
      page_numbering: true,
      header_text: '',
      footer_text: '',
      show_toc: true,
    },
    typography: {
      body_font: 'Arial',
      body_size: 10.5,
      heading_font: 'Arial',
      line_spacing: 1.4,
      paragraph_spacing_pt: 7,
      alignment: 'left',
      first_line_indent_inches: 0,
    },
    sections: {
      title: { size_pt: 22, bold: true, alignment: 'left' },
      abstract: {
        enabled: true,
        label: 'Summary',
        size_pt: 10.5,
        italic_label: false,
      },
      heading_1: {
        size_pt: 15,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 14,
        spacing_after_pt: 6,
      },
      heading_2: {
        size_pt: 12.5,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 10,
        spacing_after_pt: 4,
      },
      heading_3: {
        size_pt: 11,
        bold: true,
        italic: false,
        uppercase: false,
        alignment: 'left',
        numbering: 'none',
        spacing_before_pt: 8,
        spacing_after_pt: 2,
      },
      references: {
        heading: 'Resources & References',
        style_label: 'Markdown Links',
        hanging_indent_inches: 0.2,
      },
    },
  },
};

export function getDocumentTypeInfo(
  docType: ArchitectDocumentType
): DocumentTypeCatalogItem {
  return (
    DOCUMENT_TYPE_CATALOG.find(item => item.type === docType) ??
    DOCUMENT_TYPE_CATALOG[0]
  );
}

export function getTemplateConfig(
  templateId: ArchitectTemplateId
): ArchitectTemplateConfig {
  return (
    ARCHITECT_TEMPLATES[templateId] ?? ARCHITECT_TEMPLATES.generic_academic
  );
}
