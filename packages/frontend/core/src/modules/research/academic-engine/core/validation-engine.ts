import type {
  AcademicDocumentContent,
  ResearchReferenceObjectType,
} from '../../types';
import {
  detectDuplicateReferences,
  extractCiteKeysFromText,
} from './citation-engine';
import { validateLatexExpression } from './equation-engine';
import { isFigureReferencedInText } from './figure-engine';
import { isTableReferencedInText } from './table-engine';
import type {
  AcademicEngineValidationIssue,
  AcademicEquationExtended,
  AcademicFigureExtended,
  AcademicFormatProfile,
  AcademicStyleCustomization,
  AcademicTableExtended,
} from './types';
import { isApprovedFont } from './typography-engine';

/**
 * Full academic formatting quality checker covering Typography, Document metadata,
 * Headings, Figures, Tables, Equations, Citations, and References.
 */
export function runAcademicQualityValidation(
  content: AcademicDocumentContent,
  profile: AcademicFormatProfile,
  style: AcademicStyleCustomization,
  workspaceReferences: ResearchReferenceObjectType[] = []
): AcademicEngineValidationIssue[] {
  const issues: AcademicEngineValidationIssue[] = [];

  // 1. Typography checks
  if (!isApprovedFont(profile, style.fontFamily)) {
    issues.push({
      id: 'typo-font',
      severity: 'warning',
      category: 'Typography',
      message: `Font "${style.fontFamily}" is outside ${profile.shortName} recommended fonts (${profile.typography.approvedFonts.join(', ')}).`,
      targetArea: 'typography',
      autoFixAvailable: true,
    });
  }

  if (
    profile.lockedStandard &&
    Math.abs(style.fontSizePt - profile.typography.bodyFontSizePt) > 0.5
  ) {
    issues.push({
      id: 'typo-size',
      severity: 'warning',
      category: 'Typography',
      message: `${profile.shortName} specifies ${profile.typography.bodyFontSizePt} pt body text (currently ${style.fontSizePt} pt).`,
      targetArea: 'typography',
      autoFixAvailable: true,
    });
  }

  if (
    profile.family === 'apa' &&
    style.lineSpacing < 1.9
  ) {
    issues.push({
      id: 'typo-spacing',
      severity: 'warning',
      category: 'Typography',
      message: `${profile.shortName} requires double line spacing (2.0).`,
      targetArea: 'typography',
      autoFixAvailable: true,
    });
  }

  // 2. Document metadata & layout checks
  if (!content.title?.trim() || /^untitled/i.test(content.title.trim())) {
    issues.push({
      id: 'doc-title',
      severity: 'warning',
      category: 'Document',
      message: 'Manuscript title is missing or still set to a placeholder.',
      targetArea: 'title',
    });
  }

  if (!content.authors || content.authors.length === 0) {
    issues.push({
      id: 'doc-authors',
      severity: 'warning',
      category: 'Document',
      message: 'No author metadata or institutional affiliations added yet.',
      targetArea: 'authors',
    });
  }

  if (profile.titlePage.abstractHeadingStyle !== 'none' && !content.abstract?.trim()) {
    issues.push({
      id: 'doc-abstract',
      severity: 'error',
      category: 'Document',
      message: 'Abstract is required for this academic format.',
      targetArea: 'abstract',
    });
  }

  if (
    (profile.family === 'ieee' || profile.family === 'acm' || profile.family === 'springer') &&
    (!content.indexTerms || content.indexTerms.length === 0)
  ) {
    issues.push({
      id: 'doc-keywords',
      severity: 'warning',
      category: 'Document',
      message: `${profile.titlePage.keywordsLabel} are missing.`,
      targetArea: 'indexTerms',
    });
  }

  if (
    profile.pageLayout.columnCount !== style.columnCount &&
    profile.lockedStandard
  ) {
    issues.push({
      id: 'doc-cols',
      severity: 'warning',
      category: 'Document',
      message: `${profile.shortName} specifies ${profile.pageLayout.columnCount}-column layout.`,
      targetArea: 'layout',
      autoFixAvailable: true,
    });
  }

  // 3. Headings checks
  const lowerHeadings = (content.sections ?? []).map(s =>
    s.heading.trim().toLowerCase()
  );
  for (const req of profile.requiredSections) {
    if (!lowerHeadings.some(h => h.includes(req.toLowerCase()))) {
      issues.push({
        id: `heading-missing-${req}`,
        severity: 'suggestion',
        category: 'Headings',
        message: `Recommended ${profile.shortName} section "${req}" is not present.`,
        targetArea: 'section',
      });
    }
  }
  for (const sec of content.sections ?? []) {
    if (!sec.heading.trim()) {
      issues.push({
        id: `heading-empty-${sec.id}`,
        severity: 'error',
        category: 'Headings',
        message: 'A section heading is empty.',
        targetArea: 'section',
        targetId: sec.id,
      });
    }
  }

  // 4. Figures checks
  const figures = (content.figures ?? []) as AcademicFigureExtended[];
  for (const fig of figures) {
    if (!fig.caption?.trim()) {
      issues.push({
        id: `fig-cap-${fig.id}`,
        severity: 'warning',
        category: 'Figures',
        message: `Figure ${fig.number} is missing a caption.`,
        targetArea: 'figure',
        targetId: fig.id,
      });
    }
    if (!isFigureReferencedInText(fig.number, content.sections ?? [], content.abstract)) {
      issues.push({
        id: `fig-unref-${fig.id}`,
        severity: 'warning',
        category: 'Figures',
        message: `Figure ${fig.number} is not referenced in the manuscript text.`,
        targetArea: 'figure',
        targetId: fig.id,
      });
    }
    if (fig.dpi && fig.dpi < 150) {
      issues.push({
        id: `fig-dpi-${fig.id}`,
        severity: 'warning',
        category: 'Figures',
        message: `Figure ${fig.number} has low resolution (${fig.dpi} DPI). Recommended >= 300 DPI for print.`,
        targetArea: 'figure',
        targetId: fig.id,
      });
    }
    if (!fig.source && !fig.attribution && profile.family === 'apa') {
      issues.push({
        id: `fig-source-${fig.id}`,
        severity: 'suggestion',
        category: 'Figures',
        message: `APA 7 recommends source/attribution notes if Figure ${fig.number} is adapted.`,
        targetArea: 'figure',
        targetId: fig.id,
      });
    }
  }

  // 5. Tables checks
  const tables = (content.tables ?? []) as AcademicTableExtended[];
  for (const tbl of tables) {
    if (!tbl.caption?.trim()) {
      issues.push({
        id: `tbl-cap-${tbl.id}`,
        severity: 'warning',
        category: 'Tables',
        message: `Table ${tbl.number} is missing a title/caption.`,
        targetArea: 'table',
        targetId: tbl.id,
      });
    }
    if (!isTableReferencedInText(tbl.number, content.sections ?? [], content.abstract)) {
      issues.push({
        id: `tbl-unref-${tbl.id}`,
        severity: 'warning',
        category: 'Tables',
        message: `Table ${tbl.number} is not referenced in the body text.`,
        targetArea: 'table',
        targetId: tbl.id,
      });
    }
  }

  // 6. Equations checks
  const equations = (content.equations ?? []) as AcademicEquationExtended[];
  for (const eq of equations) {
    const check = validateLatexExpression(eq.latex ?? '');
    if (!check.valid) {
      issues.push({
        id: `eq-invalid-${eq.id}`,
        severity: 'error',
        category: 'Equations',
        message: `Equation (${eq.number}): ${check.reason}`,
        targetArea: 'equation',
        targetId: eq.id,
      });
    }
  }

  // 7. Citations & References checks
  const fullBody = [
    content.abstract ?? '',
    ...(content.sections ?? []).map(s => s.body ?? ''),
  ].join('\n');
  const citedKeys = extractCiteKeysFromText(fullBody);
  const byKey = new Map(workspaceReferences.map(r => [r.citeKey, r]));

  for (const key of citedKeys) {
    if (workspaceReferences.length > 0 && !byKey.has(key)) {
      issues.push({
        id: `cite-missing-${key}`,
        severity: 'error',
        category: 'Citations',
        message: `In-text citation [@${key}] has no matching reference record.`,
        targetArea: 'references',
        targetId: key,
      });
    }
  }

  for (const ref of workspaceReferences) {
    const hasAuthors = Array.isArray(ref.authors)
      ? ref.authors.length > 0
      : Boolean(ref.authors && Object.keys(ref.authors).length > 0);
    if (!ref.publicationYear || !hasAuthors) {
      issues.push({
        id: `ref-meta-${ref.id}`,
        severity: 'suggestion',
        category: 'References',
        message: `Reference "${ref.title}" is missing author or publication year metadata.`,
        targetArea: 'references',
        targetId: ref.id,
      });
    }
  }

  for (const dup of detectDuplicateReferences(workspaceReferences)) {
    issues.push({
      id: `ref-dup-${dup.idA}-${dup.idB}`,
      severity: 'warning',
      category: 'References',
      message: dup.reason,
      targetArea: 'references',
    });
  }

  if (
    citedKeys.length === 0 &&
    !/\[\d+\]/.test(fullBody) &&
    (content.references?.length ?? 0) === 0
  ) {
    issues.push({
      id: 'cite-none',
      severity: 'warning',
      category: 'Citations',
      message: 'No in-text citations or bibliography entries included yet.',
      targetArea: 'references',
    });
  }

  return issues;
}
