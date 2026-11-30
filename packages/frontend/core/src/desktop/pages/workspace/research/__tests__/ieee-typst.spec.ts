// @vitest-environment happy-dom
import {
  type AcademicDocumentContent,
  getDefaultFormattingForTemplate,
  isIeeeLockedTemplate,
  ResearchTemplateType,
  validateAcademicDocument,
} from '@affine/core/modules/research';
import { describe, expect, test } from 'vitest';

import { buildClientTypstSource } from '../studio/ieee-typst';

describe('buildClientTypstSource', () => {
  const sampleDoc: AcademicDocumentContent = {
    title: 'Benchmarking [1] Sparse Models #2 & $Loss$ @Scale',
    authors: [
      {
        name: 'A. Researcher',
        affiliation: 'InkWise Lab',
        email: 'a@inkwise.example',
      },
    ],
    abstract: 'Verified abstract summarizing methodology.',
    indexTerms: ['IEEE', 'Machine Learning'],
    sections: [
      { id: 's1', heading: 'Introduction', level: 1, body: 'Body paragraph one.' },
      { id: 's2', heading: 'Setup', level: 2, body: 'Sub-section detail.' },
      { id: 's3', heading: 'Ablation', level: 3, body: 'Detail.' },
    ],
    figures: [{ id: 'f1', number: 1, caption: 'Architecture', description: 'Diagram' }],
    tables: [
      {
        id: 't1',
        number: 1,
        caption: 'Accuracy',
        headers: ['Model', 'F1'],
        rows: [['Ours', '0.94']],
      },
    ],
    equations: [{ id: 'e1', number: 1, latex: 'y = Wx + b' }],
    acknowledgment: 'Supported by InkWise.',
    references: ['[1] J. Smith, "Baseline," IEEE Trans., 2024.'],
    wordCount: 42,
  };

  test('renders two-column US Letter IEEE conference layout with Roman sections', () => {
    const src = buildClientTypstSource(
      sampleDoc,
      ResearchTemplateType.ieee_conference
    );

    expect(src).toContain(
      '#set page(paper: "us-letter", margin: (top: 0.75in, bottom: 1in, left: 0.625in, right: 0.625in))'
    );
    expect(src).toContain('#columns(2, gutter: 0.25in)[');
    expect(src).toContain('I. INTRODUCTION');
    expect(src).toContain('A. Setup');
    expect(src).toContain('Abstract—');
    expect(src).toContain('Index Terms—');
    expect(src).toContain('ACKNOWLEDGMENT');
    expect(src).toContain('REFERENCES');
    expect(src).toContain('Benchmarking \\[1\\] Sparse Models \\#2 & \\$Loss\\$ \\@Scale');
  });

  test('renders single-column generic paper without two-column wrapper', () => {
    const src = buildClientTypstSource(
      sampleDoc,
      ResearchTemplateType.generic_academic
    );

    expect(src).not.toContain('#columns(2, gutter: 0.25in)[');
    expect(src).toContain('1. Introduction');
  });
});

describe('validateAcademicDocument & IEEE formatting lock', () => {
  test('enforces IEEE lock on conference and journal templates', () => {
    expect(isIeeeLockedTemplate(ResearchTemplateType.ieee_conference)).toBe(true);
    expect(isIeeeLockedTemplate(ResearchTemplateType.ieee_journal)).toBe(true);
    expect(isIeeeLockedTemplate(ResearchTemplateType.generic_academic)).toBe(
      false
    );

    const confFmt = getDefaultFormattingForTemplate(
      ResearchTemplateType.ieee_conference
    );
    expect(confFmt.columnMode).toBe('two');
    expect(confFmt.fontSizePt).toBe(10);
  });

  test('detects missing abstract, index terms, missing IEEE sections, and bad citations', () => {
    const incompleteDoc: AcademicDocumentContent = {
      title: 'Draft Paper',
      authors: [],
      abstract: '',
      indexTerms: [],
      sections: [
        {
          id: 's1',
          heading: 'Introduction',
          level: 1,
          body: 'Using [@missing2025] here.',
        },
      ],
      figures: [{ id: 'f1', number: 1, caption: '' }],
      tables: [],
      equations: [],
      acknowledgment: '',
      references: [],
      wordCount: 5,
    };

    const issues = validateAcademicDocument(
      incompleteDoc,
      ResearchTemplateType.ieee_conference,
      [
        {
          id: 'ref-1',
          workspaceId: 'ws-1',
          projectId: null,
          paperId: null,
          title: 'Valid Paper',
          authors: { primary: 'A. Author' },
          publicationYear: 2024,
          publication: 'IEEE',
          doi: null,
          bibtex: null,
          citationMetadata: {},
          citeKey: 'valid2024',
          citationStyle: 'ieee' as any,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ]
    );

    const ids = issues.map(i => i.id);
    expect(ids).toContain('missing-abstract');
    expect(ids).toContain('missing-index-terms');
    expect(ids).toContain('missing-sec-methodology');
    expect(ids).toContain('missing-fig-cap-f1');
    expect(ids).toContain('missing-cite-missing2025');
  });
});
