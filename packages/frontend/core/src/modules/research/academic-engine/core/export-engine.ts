import type {
  AcademicDocumentContent,
  ResearchReferenceObjectType,
} from '../../types';
import {
  formatAlgorithmCaption,
  formatFigureCaption,
  formatTableCaption,
} from './caption-engine';
import { formatDocumentHeadings } from './heading-engine';
import { resolveEffectivePageDimensions, resolveRunningHeaderText } from './page-layout-engine';
import { synchronizeCitationsAndBibliography } from './reference-engine';
import type {
  AcademicAlgorithm,
  AcademicEquationExtended,
  AcademicFigureExtended,
  AcademicFootnote,
  AcademicFormatProfile,
  AcademicStyleCustomization,
  AcademicTableExtended,
} from './types';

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

function escapeLatex(text: string): string {
  return text
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([%$#&_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

export interface ExportPreflightResult {
  canExport: boolean;
  warnings: string[];
}

export function validateBeforeExport(
  content: AcademicDocumentContent,
  profile: AcademicFormatProfile
): ExportPreflightResult {
  const warnings: string[] = [];
  if (!content.title?.trim()) {
    warnings.push('Title is empty.');
  }
  if ((content.sections?.length ?? 0) === 0 && !content.abstract?.trim()) {
    warnings.push('Document has no body sections or abstract.');
  }
  const figures = (content.figures ?? []) as AcademicFigureExtended[];
  if (figures.some(f => !f.imageUrl)) {
    warnings.push(
      'One or more figures lack an attached binary image; placeholder frame will be exported.'
    );
  }
  if (profile.titlePage.abstractHeadingStyle !== 'none' && !content.abstract?.trim()) {
    warnings.push(`${profile.shortName} expects an Abstract.`);
  }
  return {
    canExport: true,
    warnings,
  };
}

/**
 * Generates publication-accurate Typst source for browser WASM PDF rendering & export
 * honoring typography, page geometry, margins, columns, headers, headings, figures,
 * tables, equations, algorithms, footnotes, and bibliography.
 */
export function buildProfileTypstSource(
  content: AcademicDocumentContent,
  profile: AcademicFormatProfile,
  style: AcademicStyleCustomization,
  workspaceReferences: ResearchReferenceObjectType[] = []
): string {
  const dims = resolveEffectivePageDimensions(
    style.paperSize,
    style.orientation,
    style.pageWidthInches,
    style.pageHeightInches
  );
  const runningHeader = resolveRunningHeaderText(
    profile,
    style,
    content.title || 'Untitled Manuscript',
    content.authors?.[0]?.name
  );

  const fontTuple = `("${style.fontFamily}", "Lora", "Inter", "Libertinus Serif", "New Computer Modern")`;
  const leadingEm = Math.max(0.45, Number((style.lineSpacing - 0.52).toFixed(2)));
  const paraAlign = style.paragraphAlignment === 'justify' ? 'true' : 'false';

  const headerDirective = style.showRunningHeader && runningHeader
    ? `, header: align(${profile.pageLayout.pageNumberPosition === 'top-right' ? 'right' : 'center'})[#text(size: 8.5pt)[${escapeTypst(runningHeader)}${style.showPageNumbers ? '   #counter(page).display()' : ''}]]`
    : style.showPageNumbers && profile.pageLayout.pageNumberPosition.startsWith('top')
      ? `, header: align(right)[#text(size: 9pt)[#counter(page).display()]]`
      : '';

  const footerDirective =
    style.showPageNumbers && profile.pageLayout.pageNumberPosition.startsWith('bottom')
      ? `, footer: align(${profile.pageLayout.pageNumberPosition === 'bottom-right' ? 'right' : 'center'})[#text(size: 9pt)[#counter(page).display()]]`
      : '';

  const lines: string[] = [
    `#set page(width: ${dims.widthInches}in, height: ${dims.heightInches}in, margin: (top: ${style.marginTopInches}in, bottom: ${style.marginBottomInches}in, left: ${style.marginLeftInches + style.gutterInches}in, right: ${style.marginRightInches}in)${headerDirective}${footerDirective})`,
    `#set text(font: ${fontTuple}, size: ${style.fontSizePt}pt, tracking: ${style.characterSpacingEm}em, lang: "en")`,
    `#set par(justify: ${paraAlign}, leading: ${leadingEm}em, first-line-indent: ${style.firstLineIndentInches}in)`,
    '',
    `#align(${profile.titlePage.titleAlignment === 'center' ? 'center' : 'left'})[`,
    `  #text(size: ${profile.titlePage.titleFontSizePt}pt, weight: "${profile.titlePage.titleFontWeight === 'bold' ? 'bold' : 'regular'}")[${escapeTypst(content.title || 'Untitled Manuscript')}]`,
    `]`,
    `#v(10pt)`,
  ];

  if (content.authors.length > 0) {
    lines.push(`#align(center)[`);
    lines.push(
      content.authors
        .map(a => {
          const parts = [
            `#text(size: ${profile.titlePage.authorFontSizePt}pt)[${escapeTypst(a.name)}]`,
          ];
          const affil =
            a.affiliation ||
            [a.department, a.institution, a.city, a.country]
              .filter(Boolean)
              .join(', ');
          if (affil) {
            parts.push(
              `#text(size: ${profile.titlePage.affiliationFontSizePt}pt, style: "italic")[${escapeTypst(affil)}]`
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

  if (profile.titlePage.hasSeparateTitlePage) {
    lines.push(`#pagebreak()`);
  }

  const bodyLines: string[] = [];

  if (content.abstract?.trim() && profile.titlePage.abstractHeadingStyle !== 'none') {
    if (profile.titlePage.abstractHeadingStyle === 'ieee-run-in') {
      bodyLines.push(
        `#par(first-line-indent: 0in)[#text(size: 9pt, weight: "bold", style: "italic")[Abstract—]#text(size: 9pt, weight: "bold")[${escapeTypst(content.abstract.trim())}]]`
      );
    } else {
      bodyLines.push(
        `#align(${profile.titlePage.abstractHeadingStyle === 'centered-bold' ? 'center' : 'left'})[#text(weight: "bold")[Abstract]]`
      );
      bodyLines.push(escapeTypst(content.abstract.trim()));
    }
    bodyLines.push(`#v(8pt)`);
  }

  if (content.indexTerms.length > 0) {
    bodyLines.push(
      `#par(first-line-indent: 0in)[#text(size: 9pt, weight: "bold", style: "italic")[${profile.titlePage.keywordsLabel}—]#text(size: 9pt, weight: "bold")[${escapeTypst(content.indexTerms.join(', '))}.]]`
    );
    bodyLines.push(`#v(10pt)`);
  }

  const formattedHeadings = formatDocumentHeadings(content.sections ?? [], profile);
  formattedHeadings.forEach((fh, idx) => {
    const sec = content.sections[idx];
    const alignMode = fh.rule.alignment === 'center' ? 'center' : 'left';
    const weight = fh.rule.fontWeight === 'bold' || fh.rule.fontWeight === 'semibold' ? 'bold' : 'regular';
    const fontStyle = fh.rule.italic ? 'italic' : 'normal';
    bodyLines.push(`#v(${fh.rule.spacingBeforePt}pt)`);
    bodyLines.push(
      `#align(${alignMode})[#text(size: ${fh.rule.fontSizePt}pt, weight: "${weight}", style: "${fontStyle}")[${escapeTypst(fh.formattedText)}]]`
    );
    bodyLines.push(`#v(${fh.rule.spacingAfterPt}pt)`);

    const syncedBody = synchronizeCitationsAndBibliography(
      sec.body ?? '',
      workspaceReferences,
      profile
    ).renderedText;

    const paragraphs = syncedBody
      .split(/\n{2,}/)
      .map(p => p.trim())
      .filter(Boolean);
    for (const p of paragraphs) {
      bodyLines.push(escapeTypst(p));
      bodyLines.push(`#v(${style.paragraphSpacingAfterPt}pt)`);
    }
  });

  const equations = (content.equations ?? []) as AcademicEquationExtended[];
  for (const eq of equations) {
    bodyLines.push(
      `#grid(columns: (1fr, auto), align: (center, right))[#text(style: "italic")[${escapeTypst(eq.latex)}]][(${eq.number})]`
    );
    bodyLines.push(`#v(5pt)`);
  }

  const algorithms = (content.algorithms ?? []) as AcademicAlgorithm[];
  for (const algo of algorithms) {
    const cap = formatAlgorithmCaption(algo, profile);
    bodyLines.push(
      `#rect(width: 100%, stroke: (top: 1pt, bottom: 1pt), inset: 6pt)[*${escapeTypst(cap)}* \\ Input: ${escapeTypst(algo.inputs.join(', '))} \\ Output: ${escapeTypst(algo.outputs.join(', '))} \\ ${algo.steps.map((s, i) => `${i + 1}. ${escapeTypst(s)}`).join(' \\ ')}]`
    );
    bodyLines.push(`#v(6pt)`);
  }

  const figures = (content.figures ?? []) as AcademicFigureExtended[];
  for (const fig of figures) {
    const cap = formatFigureCaption(fig, profile);
    if (cap.placement === 'above') {
      bodyLines.push(`#text(size: ${cap.fontSizePt}pt, weight: "bold")[${escapeTypst(cap.label)}] #text(size: ${cap.fontSizePt}pt, style: "${cap.italicTitle ? 'italic' : 'normal'}")[${escapeTypst(cap.title)}]`);
    }
    bodyLines.push(
      `#rect(width: 100%, stroke: 0.6pt + gray, inset: 8pt)[#align(center)[#text(size: 8pt)[${escapeTypst(fig.altText || fig.description || 'Figure')}]]]`
    );
    if (cap.placement === 'below') {
      bodyLines.push(
        `#align(center)[#text(size: ${cap.fontSizePt}pt)[${escapeTypst(cap.fullText)}]]`
      );
    }
    bodyLines.push(`#v(6pt)`);
  }

  const tables = (content.tables ?? []) as AcademicTableExtended[];
  for (const tbl of tables) {
    const cap = formatTableCaption(tbl, profile);
    bodyLines.push(
      `#align(center)[#text(size: ${cap.fontSizePt}pt)[${escapeTypst(cap.label)}${profile.family === 'ieee' ? ' \\\\ ' : '. '}${escapeTypst(cap.title)}]]`
    );
    if (tbl.headers.length > 0) {
      bodyLines.push(
        `#table(columns: ${tbl.headers.length}, stroke: (x: none, y: 0.6pt), ${tbl.headers
          .map(h => `[*${escapeTypst(h)}*]`)
          .join(', ')}, ${tbl.rows
          .flatMap(r => r.map(c => `[${escapeTypst(c)}]`))
          .join(', ')})`
      );
    }
    bodyLines.push(`#v(6pt)`);
  }

  const footnotes = (content.footnotes ?? []) as AcademicFootnote[];
  if (footnotes.length > 0) {
    bodyLines.push(`#line(length: 40%, stroke: 0.5pt)`);
    for (const fn of footnotes) {
      bodyLines.push(`#text(size: 8pt)[${fn.number}. ${escapeTypst(fn.text)}]`);
    }
  }

  const fullTextForCites = [
    content.abstract ?? '',
    ...(content.sections ?? []).map(s => s.body ?? ''),
  ].join('\n');
  const syncedRefs = synchronizeCitationsAndBibliography(
    fullTextForCites,
    workspaceReferences,
    profile
  );
  const refsToRender =
    syncedRefs.formattedReferences.length > 0
      ? syncedRefs.formattedReferences
      : (content.references ?? []);

  if (refsToRender.length > 0) {
    bodyLines.push(`#v(10pt)`);
    bodyLines.push(
      `#align(${profile.family === 'ieee' ? 'center' : 'left'})[#text(size: 10pt, weight: "bold")[${profile.citations.bibliographyHeading}]]`
    );
    refsToRender.forEach(ref => {
      bodyLines.push(
        `#par(hanging-indent: ${profile.citations.bibliographyHangingIndentInches}in, first-line-indent: 0in)[#text(size: ${profile.citations.bibliographyFontSizePt}pt)[${escapeTypst(ref)}]]`
      );
    });
  }

  if (style.columnCount >= 2) {
    lines.push(
      `#columns(${style.columnCount}, gutter: ${style.columnGapInches}in)[`
    );
    lines.push(...bodyLines.map(l => `  ${l}`));
    lines.push(`]`);
  } else {
    lines.push(...bodyLines);
  }

  return lines.join('\n');
}

/**
 * Generates publication-grade LaTeX (.tex) source using the official class
 * (`IEEEtran`, `apa7`, `acmart`, `llncs`, `article`) for the selected profile.
 */
export function buildProfileLatexSource(
  content: AcademicDocumentContent,
  profile: AcademicFormatProfile,
  style: AcademicStyleCustomization,
  workspaceReferences: ResearchReferenceObjectType[] = []
): string {
  const opts = [...profile.exportSpec.latexClassOptions];
  if (style.paperSize === 'a4' && !opts.includes('a4paper')) {
    opts.push('a4paper');
  }
  const lines: string[] = [
    `\\documentclass[${opts.join(',')}]{${profile.exportSpec.latexDocumentClass}}`,
    ...profile.exportSpec.latexPackages.map(pkg => `\\usepackage{${pkg}}`),
    `\\usepackage[margin=${style.marginTopInches}in]{geometry}`,
    '',
    `\\title{${escapeLatex(content.title || 'Untitled Manuscript')}}`,
  ];

  if (content.authors.length > 0) {
    lines.push(
      `\\author{${content.authors.map(a => escapeLatex(a.name)).join(' \\and ')}}`
    );
  }

  lines.push('\\begin{document}');
  lines.push('\\maketitle');

  if (content.abstract?.trim()) {
    lines.push('\\begin{abstract}');
    lines.push(escapeLatex(content.abstract.trim()));
    lines.push('\\end{abstract}');
  }

  if (content.indexTerms.length > 0) {
    lines.push(
      profile.family === 'ieee'
        ? `\\begin{IEEEkeywords}\n${escapeLatex(content.indexTerms.join(', '))}\n\\end{IEEEkeywords}`
        : `\\paragraph*{${profile.titlePage.keywordsLabel}:} ${escapeLatex(content.indexTerms.join(', '))}`
    );
  }

  for (const sec of content.sections ?? []) {
    const cmd =
      sec.level === 1
        ? '\\section'
        : sec.level === 2
          ? '\\subsection'
          : '\\subsubsection';
    lines.push(`${cmd}{${escapeLatex(sec.heading)}}`);
    const bodyWithCites = (sec.body ?? '').replace(
      /\[@([a-zA-Z0-9_.:-]+)\]/g,
      '\\cite{$1}'
    );
    lines.push(escapeLatex(bodyWithCites));
  }

  for (const eq of (content.equations ?? []) as AcademicEquationExtended[]) {
    lines.push('\\begin{equation}');
    lines.push(eq.latex);
    lines.push('\\end{equation}');
  }

  for (const tbl of (content.tables ?? []) as AcademicTableExtended[]) {
    lines.push('\\begin{table}[t]');
    lines.push('\\centering');
    lines.push(`\\caption{${escapeLatex(tbl.caption)}}`);
    if (tbl.headers.length > 0) {
      lines.push(`\\begin{tabular}{${'l'.repeat(tbl.headers.length)}}`);
      lines.push('\\hline');
      lines.push(`${tbl.headers.map(escapeLatex).join(' & ')} \\\\`);
      lines.push('\\hline');
      for (const row of tbl.rows) {
        lines.push(`${row.map(escapeLatex).join(' & ')} \\\\`);
      }
      lines.push('\\hline');
      lines.push('\\end{tabular}');
    }
    lines.push('\\end{table}');
  }

  for (const fig of (content.figures ?? []) as AcademicFigureExtended[]) {
    lines.push('\\begin{figure}[t]');
    lines.push('\\centering');
    lines.push(`% Figure ${fig.number}: ${escapeLatex(fig.altText || fig.description || '')}`);
    lines.push(`\\caption{${escapeLatex(fig.caption)}}`);
    lines.push('\\end{figure}');
  }

  const refs = synchronizeCitationsAndBibliography(
    (content.sections ?? []).map(s => s.body).join('\n'),
    workspaceReferences,
    profile
  ).formattedReferences;
  const finalRefs = refs.length > 0 ? refs : content.references ?? [];
  if (finalRefs.length > 0) {
    lines.push('\\begin{thebibliography}{99}');
    finalRefs.forEach((r, i) => {
      lines.push(`\\bibitem{ref${i + 1}} ${escapeLatex(r)}`);
    });
    lines.push('\\end{thebibliography}');
  }

  lines.push('\\end{document}');
  return lines.join('\n');
}
