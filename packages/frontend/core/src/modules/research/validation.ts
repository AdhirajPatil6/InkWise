import {
  type AcademicDocumentContent,
  type AcademicFormattingConfig,
  type DocumentValidationIssue,
  type ResearchReferenceObjectType,
  ResearchTemplateType,
} from './types';

export const OFFICIAL_IEEE_FORMATTING: AcademicFormattingConfig = {
  columnMode: 'two',
  fontFamily: 'Times New Roman / Lora',
  fontSizePt: 10,
  lineSpacing: 1.15,
  paragraphSpacingPt: 4,
  headingStyle: 'ieee_roman',
  pageSize: 'us-letter',
  marginTopInches: 0.75,
  marginBottomInches: 1.0,
  marginLeftInches: 0.625,
  marginRightInches: 0.625,
  figurePlacement: 'top',
  tablePlacement: 'top',
};

export function getDefaultFormattingForTemplate(
  templateType: ResearchTemplateType
): AcademicFormattingConfig {
  const isIeee =
    templateType === ResearchTemplateType.ieee_conference ||
    templateType === ResearchTemplateType.ieee_journal;
  if (isIeee) {
    return {
      ...OFFICIAL_IEEE_FORMATTING,
      marginBottomInches:
        templateType === ResearchTemplateType.ieee_journal ? 0.85 : 1.0,
    };
  }
  return {
    columnMode: 'single',
    fontFamily: 'Inter / Serif',
    fontSizePt: 11,
    lineSpacing: 1.5,
    paragraphSpacingPt: 8,
    headingStyle: 'numeric',
    pageSize: 'us-letter',
    marginTopInches: 1.0,
    marginBottomInches: 1.0,
    marginLeftInches: 1.0,
    marginRightInches: 1.0,
    figurePlacement: 'here',
    tablePlacement: 'here',
  };
}

export function isIeeeLockedTemplate(templateType: ResearchTemplateType): boolean {
  return (
    templateType === ResearchTemplateType.ieee_conference ||
    templateType === ResearchTemplateType.ieee_journal
  );
}

const CORE_IEEE_SECTION_KEYWORDS = [
  'introduction',
  'related work',
  'methodology',
  'results',
  'conclusion',
];

/**
 * Validates an academic manuscript for missing metadata, IEEE structural completeness,
 * citation mismatches, and caption compliance without fabricating content.
 */
export function validateAcademicDocument(
  content: AcademicDocumentContent,
  templateType: ResearchTemplateType,
  workspaceReferences: ResearchReferenceObjectType[] = []
): DocumentValidationIssue[] {
  const issues: DocumentValidationIssue[] = [];

  if (!content.abstract?.trim()) {
    issues.push({
      id: 'missing-abstract',
      severity: 'error',
      category: 'Metadata',
      message: 'Abstract is empty. Summarize objective, method, and findings.',
      targetArea: 'abstract',
    });
  }

  if (!content.indexTerms || content.indexTerms.length === 0) {
    issues.push({
      id: 'missing-index-terms',
      severity: 'warning',
      category: 'Metadata',
      message: 'Index Terms (keywords) are missing.',
      targetArea: 'indexTerms',
    });
  }

  const headingsLower = (content.sections ?? []).map(s =>
    s.heading.trim().toLowerCase()
  );

  if (isIeeeLockedTemplate(templateType)) {
    for (const req of CORE_IEEE_SECTION_KEYWORDS) {
      const found = headingsLower.some(h => h.includes(req));
      if (!found) {
        issues.push({
          id: `missing-sec-${req}`,
          severity: 'warning',
          category: 'IEEE Structure',
          message: `Recommended IEEE section "${req.toUpperCase()}" is not present.`,
          targetArea: 'section',
        });
      }
    }
  }

  for (const sec of content.sections ?? []) {
    if (!sec.heading.trim()) {
      issues.push({
        id: `unformatted-heading-${sec.id}`,
        severity: 'error',
        category: 'Headings',
        message: 'A section has an empty or unformatted heading.',
        targetArea: 'section',
        targetSectionId: sec.id,
      });
    }
  }

  for (const fig of content.figures ?? []) {
    if (!fig.caption?.trim()) {
      issues.push({
        id: `missing-fig-cap-${fig.id}`,
        severity: 'warning',
        category: 'Figures',
        message: `Figure ${fig.number} is missing a descriptive caption.`,
        targetArea: 'figure',
      });
    }
  }

  for (const tbl of content.tables ?? []) {
    if (!tbl.caption?.trim()) {
      issues.push({
        id: `missing-tbl-cap-${tbl.id}`,
        severity: 'warning',
        category: 'Tables',
        message: `Table ${tbl.number} is missing a descriptive caption.`,
        targetArea: 'table',
      });
    }
  }

  // Citation key checks: [@citeKey] markers vs workspace references & document bibliography
  const fullBody = [
    content.abstract ?? '',
    ...(content.sections ?? []).map(s => s.body ?? ''),
  ].join('\n');

  const citedKeys = new Set<string>();
  const keyRegex = /\[@([a-zA-Z0-9_.:-]+)\]/g;
  let match: RegExpExecArray | null = keyRegex.exec(fullBody);
  while (match !== null) {
    citedKeys.add(match[1]);
    match = keyRegex.exec(fullBody);
  }

  const numericCiteRegex = /\[(\d+)\]/g;
  let hasNumericCites = false;
  if (numericCiteRegex.test(fullBody)) {
    hasNumericCites = true;
  }

  const knownKeys = new Set(workspaceReferences.map(r => r.citeKey));
  for (const key of citedKeys) {
    if (workspaceReferences.length > 0 && !knownKeys.has(key)) {
      issues.push({
        id: `missing-cite-${key}`,
        severity: 'error',
        category: 'Citations',
        message: `Citation key [@${key}] is not found in Reference Manager.`,
        targetArea: 'references',
      });
    }
  }

  if (
    citedKeys.size === 0 &&
    !hasNumericCites &&
    (content.references?.length ?? 0) === 0
  ) {
    issues.push({
      id: 'no-citations',
      severity: 'warning',
      category: 'Citations',
      message: 'No in-text citations or references added yet.',
      targetArea: 'references',
    });
  }

  if (workspaceReferences.length > 0 && citedKeys.size > 0) {
    const uncitedCount = workspaceReferences.filter(
      r => !citedKeys.has(r.citeKey)
    ).length;
    if (uncitedCount > 0 && (content.references?.length ?? 0) === 0) {
      issues.push({
        id: 'uncited-refs',
        severity: 'warning',
        category: 'Bibliography',
        message: `${uncitedCount} workspace reference(s) are not yet cited or compiled into References.`,
        targetArea: 'references',
      });
    }
  }

  if (
    isIeeeLockedTemplate(templateType) &&
    content.formatting &&
    content.formatting.columnMode !== 'two'
  ) {
    issues.push({
      id: 'ieee-col-mismatch',
      severity: 'warning',
      category: 'Formatting',
      message:
        'IEEE mode requires two-column body layout. Reset formatting to restore compliance.',
      targetArea: 'formatting',
    });
  }

  return issues;
}
