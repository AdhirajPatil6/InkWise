import { describe, expect, it } from 'vitest';

import {
  type AcademicDocumentContent,
  CitationStyleType,
  type ResearchReferenceObjectType,
} from '../../types';
import {
  ACADEMIC_FORMAT_LIST,
  ACADEMIC_FORMAT_PROFILES,
  type AcademicFigureExtended,
  type AcademicTableExtended,
  addTableColumn,
  addTableRow,
  buildDefaultStyleCustomization,
  buildProfileLatexSource,
  buildProfileTypstSource,
  buildTableOfContents,
  computePageLayoutCssVars,
  computeParagraphCssVars,
  computeTypographyCssVars,
  convertDocumentFormat,
  detectDuplicateReferences,
  formatBibliographyEntry,
  formatDocumentHeadings,
  formatFigureCaption,
  formatInTextCitation,
  formatTableCaption,
  isApprovedFont,
  parseCsvOrTsvToTable,
  parseRisText,
  removeTableColumn,
  removeTableRow,
  renumberEquationsAndReferences,
  renumberFiguresAndReferences,
  renumberTablesAndReferences,
  resolveEffectivePageDimensions,
  runAcademicQualityValidation,
  synchronizeCitationsAndBibliography,
  validateBeforeExport,
  validateLatexExpression,
} from '../index';

const SAMPLE_REFS: ResearchReferenceObjectType[] = [
  {
    id: 'ref-1',
    workspaceId: 'ws-1',
    projectId: null,
    paperId: null,
    citeKey: 'vaswani2017attention',
    title: 'Attention Is All You Need',
    authors: ['Ashish Vaswani', 'Noam Shazeer'] as unknown as Record<string, string>,
    doi: '10.48550/arXiv.1706.03762',
    publicationYear: 2017,
    publication: 'Advances in Neural Information Processing Systems',
    citationStyle: CitationStyleType.ieee,
    citationMetadata: { volume: '30', pages: '5998-6008' },
    bibtex: '',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'ref-2',
    workspaceId: 'ws-1',
    projectId: null,
    paperId: null,
    citeKey: 'lecun2015deep',
    title: 'Deep learning',
    authors: ['Yann LeCun', 'Yoshua Bengio', 'Geoffrey Hinton'] as unknown as Record<string, string>,
    doi: '10.1038/nature14539',
    publicationYear: 2015,
    publication: 'Nature',
    citationStyle: CitationStyleType.ieee,
    citationMetadata: { volume: '521', issue: '7553', pages: '436-444' },
    bibtex: '',
    createdAt: '',
    updatedAt: '',
  },
];

function createSampleContent(): AcademicDocumentContent {
  return {
    title: 'Adaptive Neural Architectures for Clinical Triage',
    authors: [
      {
        name: 'A. Sharma',
        department: 'Computer Science',
        institution: 'IIT Bombay',
        affiliation: 'Dept. of CSE, IIT Bombay',
        email: 'asharma@iitb.ac.in',
        orcid: '0000-0001-2345-6789',
        isCorresponding: true,
      },
    ],
    abstract:
      'Clinical triage requires accurate multi-modal predictions. As shown in Fig. 2 and Table II, our approach improves F1 score [@vaswani2017attention].',
    indexTerms: ['Deep Learning', 'Clinical Triage', 'Transformers'],
    sections: [
      {
        id: 'sec-1',
        heading: 'Introduction',
        level: 1,
        body: 'Transformers have reshaped sequence modeling [@vaswani2017attention] building on earlier deep networks [@lecun2015deep]. See Fig. 2 and Equation (2).',
      },
      {
        id: 'sec-2',
        heading: 'System Architecture',
        level: 2,
        body: 'Table II summarizes benchmarks.',
      },
      {
        id: 'sec-3',
        heading: 'Implementation Details',
        level: 3,
        body: 'Model weights converge within 40 epochs.',
      },
      {
        id: 'sec-4',
        heading: 'Related Work',
        level: 1,
        body: 'Prior systems lacked calibrated uncertainty.',
      },
      {
        id: 'sec-5',
        heading: 'Methodology',
        level: 1,
        body: 'Standard five-fold validation was performed.',
      },
      {
        id: 'sec-6',
        heading: 'Results and Discussion',
        level: 1,
        body: 'Outperforms baselines across all cohorts.',
      },
      {
        id: 'sec-7',
        heading: 'Conclusion',
        level: 1,
        body: 'Demonstrates robust generalization.',
      },
    ],
    figures: [
      {
        id: 'fig-1',
        number: 1,
        caption: 'Pipeline overview',
        altText: 'Block diagram',
        dpi: 300,
      } as AcademicFigureExtended,
      {
        id: 'fig-2',
        number: 2,
        caption: 'Calibration curve',
        altText: 'Reliability plot',
        dpi: 300,
      } as AcademicFigureExtended,
    ],
    tables: [
      {
        id: 'tbl-1',
        number: 1,
        caption: 'Dataset statistics',
        headers: ['Split', 'Samples'],
        rows: [['Train', '4000']],
      } as AcademicTableExtended,
      {
        id: 'tbl-2',
        number: 2,
        caption: 'Model comparison',
        headers: ['Model', 'AUROC'],
        rows: [['Proposed', '0.94']],
      } as AcademicTableExtended,
    ],
    equations: [
      { id: 'eq-1', number: 1, latex: 'z = W x + b' },
      { id: 'eq-2', number: 2, latex: '\\hat{y} = \\sigma(z)' },
    ],
    algorithms: [
      {
        id: 'algo-1',
        number: 1,
        title: 'Training Loop',
        language: 'python',
        inputs: ['Dataset D'],
        outputs: ['Weights theta*'],
        steps: ['Sample batch', 'Update gradients'],
      },
    ],
    footnotes: [
      { id: 'fn-1', number: 1, text: 'Code available upon publication.', kind: 'footnote' },
    ],
    acknowledgment: '',
    references: [],
    wordCount: 120,
  };
}

describe('AcademicFormattingEngine across all 7 standards', () => {
  it('defines profiles for IEEE, APA 7, MLA 9, Chicago, ACM, Springer LNCS, and Generic', () => {
    expect(ACADEMIC_FORMAT_LIST.length).toBe(10);
    for (const profile of ACADEMIC_FORMAT_LIST) {
      const style = buildDefaultStyleCustomization(profile);
      const typoVars = computeTypographyCssVars(style);
      const layoutVars = computePageLayoutCssVars(style);
      const paraVars = computeParagraphCssVars(style);

      expect(typoVars['--inkwise-font-family']).toContain(profile.typography.defaultFontFamily);
      expect(layoutVars['--inkwise-columns']).toBe(String(profile.pageLayout.columnCount));
      expect(paraVars['--inkwise-para-align']).toBe(profile.typography.paragraphAlignment);
    }
  });

  it('validates format-specific typography, page dimensions, and orientation', () => {
    const ieee = ACADEMIC_FORMAT_PROFILES.ieee_conference;
    const apa = ACADEMIC_FORMAT_PROFILES.apa_7_student;
    const lncs = ACADEMIC_FORMAT_PROFILES.springer_lncs;

    expect(isApprovedFont(ieee, 'Times New Roman')).toBe(true);
    expect(isApprovedFont(apa, 'Calibri')).toBe(true);
    expect(isApprovedFont(ieee, 'Comic Sans')).toBe(false);

    const a4Landscape = resolveEffectivePageDimensions('a4', 'landscape');
    expect(a4Landscape.widthInches).toBeCloseTo(11.69, 2);
    expect(a4Landscape.heightInches).toBeCloseTo(8.27, 2);
    expect(lncs.pageLayout.paperSize).toBe('a4');
  });

  it('formats 5-level heading hierarchies per standard (IEEE Roman, APA 7, ACM/LNCS decimal, MLA unnumbered)', () => {
    const content = createSampleContent();
    const ieeeHeadings = formatDocumentHeadings(
      content.sections,
      ACADEMIC_FORMAT_PROFILES.ieee_conference
    );
    expect(ieeeHeadings[0].formattedText).toBe('I. INTRODUCTION');
    expect(ieeeHeadings[1].formattedText).toBe('A. System Architecture');
    expect(ieeeHeadings[2].formattedText).toBe('1) Implementation Details: ');

    const acmHeadings = formatDocumentHeadings(
      content.sections,
      ACADEMIC_FORMAT_PROFILES.acm_sigconf
    );
    expect(acmHeadings[0].formattedText).toBe('1 INTRODUCTION');
    expect(acmHeadings[1].formattedText).toBe('1.1 System Architecture');
    expect(acmHeadings[2].formattedText).toBe('1.1.1 Implementation Details');

    const mlaHeadings = formatDocumentHeadings(
      content.sections,
      ACADEMIC_FORMAT_PROFILES.mla_9
    );
    expect(mlaHeadings[0].prefix).toBe('');

    const toc = buildTableOfContents(
      content.sections,
      ACADEMIC_FORMAT_PROFILES.ieee_conference
    );
    expect(toc.length).toBe(7);
  });

  it('renumbers figures, tables, and equations and rewrites in-text cross-references automatically', () => {
    const content = createSampleContent();
    const figRes = renumberFiguresAndReferences(
      [content.figures[1]] as AcademicFigureExtended[],
      content.sections,
      content.abstract
    );
    expect(figRes.figures[0].number).toBe(1);
    expect(figRes.sections[0].body).toContain('Fig. 1');
    expect(figRes.abstract).toContain('Fig. 1');

    const tblRes = renumberTablesAndReferences(
      [content.tables[1]] as AcademicTableExtended[],
      figRes.sections,
      figRes.abstract
    );
    expect(tblRes.tables[0].number).toBe(1);
    expect(tblRes.sections[1].body).toContain('Table I');

    const eqRes = renumberEquationsAndReferences(
      [content.equations[1]],
      tblRes.sections,
      tblRes.abstract
    );
    expect(eqRes.equations[0].number).toBe(1);
    expect(eqRes.sections[0].body).toContain('Equation (1)');
  });

  it('supports CSV/Excel table import, row/column mutations, and format-specific captions', () => {
    const parsed = parseCsvOrTsvToTable('Method\tScore\nBaseline\t0.81\nProposed\t0.93');
    expect(parsed.headers).toEqual(['Method', 'Score']);
    expect(parsed.rows.length).toBe(2);

    let tbl: AcademicTableExtended = {
      id: 't1',
      number: 1,
      caption: 'Benchmark Metrics',
      headers: parsed.headers,
      rows: parsed.rows,
    };
    tbl = addTableRow(tbl);
    expect(tbl.rows.length).toBe(3);
    tbl = addTableColumn(tbl, 'Variance');
    expect(tbl.headers.length).toBe(3);
    tbl = removeTableRow(tbl, 2);
    tbl = removeTableColumn(tbl, 2);
    expect(tbl.headers.length).toBe(2);

    const ieeeCap = formatTableCaption(tbl, ACADEMIC_FORMAT_PROFILES.ieee_conference);
    expect(ieeeCap.label).toBe('TABLE I');
    expect(ieeeCap.uppercaseTitle).toBe(true);
    expect(ieeeCap.placement).toBe('above');

    const apaFigCap = formatFigureCaption(
      { id: 'f1', number: 1, caption: 'System Diagram' },
      ACADEMIC_FORMAT_PROFILES.apa_7_student
    );
    expect(apaFigCap.placement).toBe('above');
    expect(apaFigCap.italicTitle).toBe(true);

    expect(validateLatexExpression('\\frac{a}{b}').valid).toBe(true);
    expect(validateLatexExpression('\\frac{a}{b').valid).toBe(false);
  });

  it('formats citations & bibliographies across IEEE, APA 7, MLA 9, Chicago and parses RIS', () => {
    const apaCite = formatInTextCitation(
      SAMPLE_REFS[0],
      1,
      ACADEMIC_FORMAT_PROFILES.apa_7_student
    );
    expect(apaCite).toBe('(Vaswani & Shazeer, 2017)');

    const mlaCite = formatInTextCitation(
      SAMPLE_REFS[0],
      1,
      ACADEMIC_FORMAT_PROFILES.mla_9,
      '42'
    );
    expect(mlaCite).toBe('(Vaswani 42)');

    const ieeeBib = formatBibliographyEntry(
      SAMPLE_REFS[0],
      1,
      ACADEMIC_FORMAT_PROFILES.ieee_conference
    );
    expect(ieeeBib).toContain('[1] A. Vaswani, N. Shazeer');

    const sync = synchronizeCitationsAndBibliography(
      'Earlier work [@lecun2015deep] and [@vaswani2017attention].',
      SAMPLE_REFS,
      ACADEMIC_FORMAT_PROFILES.apa_7_professional
    );
    expect(sync.renderedText).toContain('(LeCun et al., 2015)');
    expect(sync.formattedReferences[0]).toContain('LeCun, Y.');

    const ris = parseRisText(
      'TY  - JOUR\nTI  - Graph Neural Networks\nAU  - Smith, Jane\nPY  - 2023\nJO  - IEEE TPAMI\nDO  - 10.1109/TPAMI.2023.1\nER  -'
    );
    expect(ris.length).toBe(1);
    expect(ris[0].publicationYear).toBe(2023);
    expect(detectDuplicateReferences([SAMPLE_REFS[0], SAMPLE_REFS[0]]).length).toBe(1);
  });

  it('exports Typst PDF source and LaTeX for all profiles and validates format conversion', () => {
    const content = createSampleContent();
    for (const profile of ACADEMIC_FORMAT_LIST) {
      const style = buildDefaultStyleCustomization(profile);
      const preflight = validateBeforeExport(content, profile);
      expect(preflight.canExport).toBe(true);

      const typst = buildProfileTypstSource(content, profile, style, SAMPLE_REFS);
      expect(typst).toContain(content.title);
      expect(typst).toContain(profile.citations.bibliographyHeading);

      const latex = buildProfileLatexSource(content, profile, style, SAMPLE_REFS);
      expect(latex).toContain(`\\documentclass`);
      expect(latex).toContain(profile.exportSpec.latexDocumentClass);
    }

    const conversion = convertDocumentFormat(
      content,
      'generic_academic',
      ACADEMIC_FORMAT_PROFILES.ieee_conference,
      SAMPLE_REFS
    );
    expect(conversion.report.preservedElements.sections).toBe(7);
    expect(conversion.nextStyle.columnCount).toBe(2);

    const issues = runAcademicQualityValidation(
      content,
      ACADEMIC_FORMAT_PROFILES.ieee_conference,
      buildDefaultStyleCustomization(ACADEMIC_FORMAT_PROFILES.ieee_conference),
      SAMPLE_REFS
    );
    expect(issues.filter(i => i.severity === 'error').length).toBe(0);
  });
});
