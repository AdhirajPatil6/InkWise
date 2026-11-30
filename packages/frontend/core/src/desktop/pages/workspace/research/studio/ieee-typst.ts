import {
  type AcademicDocumentContent,
  ResearchTemplateType,
} from '@affine/core/modules/research';

export const IEEE_TYPST_FONT_URLS = [
  '/fonts/Lora-Regular.woff2',
  '/fonts/Lora-Bold.woff2',
  '/fonts/Lora-Italic.woff2',
  '/fonts/Lora-BoldItalic.woff2',
  '/fonts/Inter-Regular.woff2',
];

const ROMAN = [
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
];

function toRoman(n: number): string {
  return ROMAN[n - 1] ?? String(n);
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

/**
 * Generates official-specification Typst source for browser WASM rendering & PDF export.
 */
export function buildClientTypstSource(
  content: AcademicDocumentContent,
  templateType: ResearchTemplateType
): string {
  const isTwoCol =
    templateType === ResearchTemplateType.ieee_conference ||
    templateType === ResearchTemplateType.ieee_journal;

  const lines: string[] = [
    `#set page(paper: "us-letter", margin: (top: 0.75in, bottom: 1in, left: 0.625in, right: 0.625in))`,
    `#set text(font: ("Lora", "Inter", "Libertinus Serif", "New Computer Modern"), size: ${isTwoCol ? 10 : 11}pt, lang: "en")`,
    `#set par(justify: ${isTwoCol ? 'true' : 'false'}, leading: 0.62em, first-line-indent: ${isTwoCol ? '0.2in' : '0in'})`,
    '',
    `#align(center)[`,
    `  #text(size: 24pt, weight: "regular")[${escapeTypst(content.title || 'Untitled Manuscript')}]`,
    `]`,
    `#v(10pt)`,
  ];

  if (content.authors.length > 0) {
    lines.push(`#align(center)[`);
    lines.push(
      content.authors
        .map(a => {
          const parts = [`#text(size: 11pt)[${escapeTypst(a.name)}]`];
          if (a.affiliation) {
            parts.push(
              `#text(size: 10pt, style: "italic")[${escapeTypst(a.affiliation)}]`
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
      `#par(first-line-indent: 0in)[#text(size: 9pt, weight: "bold", style: "italic")[Abstract—]#text(size: 9pt, weight: "bold")[${escapeTypst(content.abstract.trim())}]]`
    );
    bodyLines.push(`#v(6pt)`);
  }

  if (content.indexTerms.length > 0) {
    bodyLines.push(
      `#par(first-line-indent: 0in)[#text(size: 9pt, weight: "bold", style: "italic")[Index Terms—]#text(size: 9pt, weight: "bold")[${escapeTypst(content.indexTerms.join(', '))}.]]`
    );
    bodyLines.push(`#v(10pt)`);
  }

  let l1 = 0;
  let l2 = 0;
  let l3 = 0;

  for (const sec of content.sections ?? []) {
    if (sec.level === 1) {
      l1++;
      l2 = 0;
      l3 = 0;
      const prefix = isTwoCol ? `${toRoman(l1)}. ` : `${l1}. `;
      const heading = isTwoCol ? sec.heading.toUpperCase() : sec.heading;
      bodyLines.push(`#v(8pt)`);
      bodyLines.push(
        isTwoCol
          ? `#align(center)[#text(size: 10pt)[${escapeTypst(prefix + heading)}]]`
          : `#text(size: 13pt, weight: "bold")[${escapeTypst(prefix + heading)}]`
      );
      bodyLines.push(`#v(4pt)`);
    } else if (sec.level === 2) {
      l2++;
      l3 = 0;
      const letter = String.fromCharCode(64 + l2);
      bodyLines.push(`#v(5pt)`);
      bodyLines.push(
        `#par(first-line-indent: 0in)[#text(size: 10pt, style: "italic")[${escapeTypst(`${letter}. ${sec.heading}`)}]]`
      );
      bodyLines.push(`#v(3pt)`);
    } else {
      l3++;
      bodyLines.push(
        `#par(first-line-indent: 0.15in)[#text(size: 10pt, style: "italic")[${l3}) ${escapeTypst(sec.heading)}:]]`
      );
    }

    const paragraphs = (sec.body ?? '')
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
      `#align(center)[#text(size: 8pt)[Fig. ${fig.number}. ${escapeTypst(fig.caption)}]]`
    );
    bodyLines.push(`#v(6pt)`);
  }

  for (const tbl of content.tables ?? []) {
    bodyLines.push(
      `#align(center)[#text(size: 8pt)[TABLE ${toRoman(tbl.number)}\\n${escapeTypst(tbl.caption.toUpperCase())}]]`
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
        ? `#align(center)[#text(size: 10pt)[ACKNOWLEDGMENT]]`
        : `#text(size: 13pt, weight: "bold")[Acknowledgment]`
    );
    bodyLines.push(`#v(3pt)`);
    bodyLines.push(escapeTypst(content.acknowledgment.trim()));
    bodyLines.push('');
  }

  if ((content.references ?? []).length > 0) {
    bodyLines.push(`#v(8pt)`);
    bodyLines.push(
      isTwoCol
        ? `#align(center)[#text(size: 10pt)[REFERENCES]]`
        : `#text(size: 13pt, weight: "bold")[References]`
    );
    bodyLines.push(`#v(4pt)`);
    content.references.forEach((ref, idx) => {
      const cleanRef = ref.replace(/^\[\d+\]\s*/, '');
      bodyLines.push(
        `#par(first-line-indent: 0in, hanging-indent: 0.22in)[#text(size: 8pt)[\\[${idx + 1}\\] ${escapeTypst(cleanRef)}]]`
      );
    });
  }

  if (isTwoCol) {
    lines.push(`#columns(2, gutter: 0.25in)[`);
    lines.push(bodyLines.map(l => `  ${l}`).join('\n'));
    lines.push(`]`);
  } else {
    lines.push(...bodyLines);
  }

  return lines.join('\n');
}
