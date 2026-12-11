import { Injectable } from '@nestjs/common';
import {
  AlignmentType,
  BorderStyle,
  convertInchesToTwip,
  Document,
  Footer,
  Header,
  Packer,
  PageNumber,
  Paragraph,
  SectionType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  PDFDocument,
  type PDFFont,
  type PDFPage,
  rgb,
  StandardFonts,
} from 'pdf-lib';

import type {
  ArchitectBlock,
  ArchitectDocument,
  ArchitectSection,
} from '../schemas/document-architect.schema';
import {
  type ArchitectHeadingRule,
  type ArchitectTemplateConfig,
  getTemplateConfig,
} from './document-architect-templates';

export interface ArchitectExportResult {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}

function toRoman(num: number): string {
  const vals = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1];
  const syms = [
    'M',
    'CM',
    'D',
    'CD',
    'C',
    'XC',
    'L',
    'XL',
    'X',
    'IX',
    'V',
    'IV',
    'I',
  ];
  let n = Math.max(1, num);
  let out = '';
  for (let i = 0; i < vals.length; i++) {
    while (n >= vals[i]) {
      out += syms[i];
      n -= vals[i];
    }
  }
  return out;
}

export function formatSectionHeadingText(
  section: ArchitectSection,
  counters: { h1: number; h2: number },
  rule: ArchitectHeadingRule
): string {
  let prefix = '';
  if (section.level === 1) {
    counters.h1 += 1;
    counters.h2 = 0;
    if (rule.numbering === 'roman') prefix = `${toRoman(counters.h1)}. `;
    else if (rule.numbering === 'decimal') prefix = `${counters.h1}. `;
    else if (rule.numbering === 'alpha') {
      prefix = `${String.fromCharCode(64 + ((counters.h1 - 1) % 26) + 1)}. `;
    }
  } else if (section.level === 2) {
    counters.h2 += 1;
    if (rule.numbering === 'alpha') {
      prefix = `${String.fromCharCode(64 + ((counters.h2 - 1) % 26) + 1)}. `;
    } else if (rule.numbering === 'decimal') {
      prefix = `${Math.max(1, counters.h1)}.${counters.h2} `;
    }
  }
  const text = `${prefix}${section.heading}`;
  return rule.uppercase ? text.toUpperCase() : text;
}

/**
 * Strips non-WinAnsi characters so pdf-lib standard Type1 fonts never throw
 * when rendering author prose containing smart quotes, dashes, bullets, or symbols.
 */
function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '--')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u00A0/g, ' ')
    .replace(/[\s\S]/g, ch => {
      const code = ch.charCodeAt(0);
      return code === 9 ||
        code === 10 ||
        code === 13 ||
        (code >= 0x20 && code <= 0x7e) ||
        (code >= 0xa0 && code <= 0xff)
        ? ch
        : '?';
    });
}

function wrapTextToWidth(
  text: string,
  font: PDFFont,
  sizePt: number,
  maxWidth: number
): string[] {
  const safe = sanitizeWinAnsi(text);
  const rawLines = safe.split(/\r?\n/);
  const lines: string[] = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, sizePt) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Break overly long single tokens (URLs/identifiers)
        if (font.widthOfTextAtSize(word, sizePt) > maxWidth) {
          let token = '';
          for (const ch of word) {
            if (font.widthOfTextAtSize(token + ch, sizePt) <= maxWidth) {
              token += ch;
            } else {
              if (token) lines.push(token);
              token = ch;
            }
          }
          current = token;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

/**
 * Strictly renders ONLY author-approved `current_text` (never pending/rejected AI suggestions).
 */
@Injectable()
export class DocumentArchitectExportService {
  async exportApprovedDocument(
    doc: ArchitectDocument,
    format: 'pdf' | 'docx' | 'md'
  ): Promise<ArchitectExportResult> {
    const template = getTemplateConfig(doc.template);
    const safeName =
      (doc.title || 'document')
        .trim()
        .replace(/[^a-zA-Z0-9._-]+/g, '_')
        .slice(0, 72) || 'document';

    if (format === 'md') {
      const md = this.buildMarkdown(doc, template);
      return {
        fileName: `${safeName}.md`,
        mimeType: 'text/markdown; charset=utf-8',
        buffer: Buffer.from(md, 'utf-8'),
      };
    }

    if (format === 'docx') {
      const buffer = await this.buildDocx(doc, template);
      return {
        fileName: `${safeName}.docx`,
        mimeType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        buffer,
      };
    }

    const pdfBytes = await this.buildPdf(doc, template);
    return {
      fileName: `${safeName}.pdf`,
      mimeType: 'application/pdf',
      buffer: Buffer.from(pdfBytes),
    };
  }

  private getApprovedBlockText(block: ArchitectBlock): string {
    // Never include block.suggestions unless accepted/applied into current_text by author.
    return block.current_text ?? '';
  }

  buildMarkdown(
    doc: ArchitectDocument,
    template: ArchitectTemplateConfig
  ): string {
    const out: string[] = [];
    out.push(`# ${doc.title || 'Untitled Document'}`);
    if (doc.subtitle?.trim()) {
      out.push(`*${doc.subtitle.trim()}*`);
    }
    if (doc.authors.length > 0) {
      out.push(`**Authors:** ${doc.authors.join(', ')}`);
    }
    if (doc.abstract?.trim()) {
      out.push('');
      out.push(`## ${template.sections.abstract.label.replace(/[—:]+$/, '')}`);
      out.push(doc.abstract.trim());
    }
    if (doc.keywords.length > 0) {
      out.push(`**Keywords:** ${doc.keywords.join(', ')}`);
    }

    if (template.page.show_toc && doc.sections.length > 0) {
      out.push('');
      out.push('## Table of Contents');
      const tocCounters = { h1: 0, h2: 0 };
      for (const sec of doc.sections) {
        const rule =
          sec.level === 1
            ? template.sections.heading_1
            : sec.level === 2
              ? template.sections.heading_2
              : template.sections.heading_3;
        const label = formatSectionHeadingText(sec, tocCounters, rule);
        const indent = '  '.repeat(sec.level - 1);
        out.push(`${indent}- ${label}`);
      }
    }

    const counters = { h1: 0, h2: 0 };
    for (const sec of doc.sections) {
      out.push('');
      const rule =
        sec.level === 1
          ? template.sections.heading_1
          : sec.level === 2
            ? template.sections.heading_2
            : template.sections.heading_3;
      const heading = formatSectionHeadingText(sec, counters, rule);
      const hashes = '#'.repeat(Math.min(4, sec.level + 1));
      out.push(`${hashes} ${heading}`);
      out.push('');

      for (const block of sec.blocks) {
        const text = this.getApprovedBlockText(block).trim();
        if (block.type === 'page_break') {
          out.push('\n---\n');
        } else if (block.type === 'ordered_list') {
          const items = block.items?.length ? block.items : text.split(/\n+/);
          items.forEach((it, idx) => {
            if (it.trim()) out.push(`${idx + 1}. ${it.trim()}`);
          });
          out.push('');
        } else if (block.type === 'unordered_list') {
          const items = block.items?.length ? block.items : text.split(/\n+/);
          items.forEach(it => {
            if (it.trim()) out.push(`- ${it.trim()}`);
          });
          out.push('');
        } else if (block.type === 'table' && block.table) {
          if (block.table.caption) out.push(`*${block.table.caption}*`);
          if (block.table.headers.length > 0) {
            out.push(`| ${block.table.headers.join(' | ')} |`);
            out.push(`| ${block.table.headers.map(() => '---').join(' | ')} |`);
            for (const row of block.table.rows) {
              out.push(`| ${row.join(' | ')} |`);
            }
          } else if (text) {
            out.push(text);
          }
          out.push('');
        } else if (block.type === 'equation') {
          const eq = block.equation_latex || text;
          out.push(`$$\n${eq}\n$$`);
          out.push('');
        } else if (block.type === 'code') {
          out.push('```');
          out.push(text);
          out.push('```');
          out.push('');
        } else if (block.type === 'figure') {
          const cap = block.figure?.caption || block.caption || text;
          out.push(`> **[Figure]** ${cap}`);
          out.push('');
        } else if (block.type === 'caption') {
          out.push(`*${text}*`);
          out.push('');
        } else if (text) {
          out.push(text);
          out.push('');
        }
      }
    }

    if (doc.references.length > 0) {
      out.push('');
      out.push(`## ${template.sections.references.heading}`);
      doc.references.forEach((ref, idx) => {
        out.push(
          template.template_id === 'ieee' ? `[${idx + 1}] ${ref}` : `- ${ref}`
        );
      });
    }

    return out.join('\n').trim() + '\n';
  }

  private async buildDocx(
    doc: ArchitectDocument,
    template: ArchitectTemplateConfig
  ): Promise<Buffer> {
    const fontFamily = template.typography.body_font;
    const headingFont = template.typography.heading_font;
    const bodyHalfPt = Math.round(template.typography.body_size * 2);
    const lineTwip = Math.round(template.typography.line_spacing * 240);
    const alignment =
      template.typography.alignment === 'justify'
        ? AlignmentType.JUSTIFIED
        : template.typography.alignment === 'center'
          ? AlignmentType.CENTER
          : AlignmentType.LEFT;

    const headerChildren: Paragraph[] = [
      new Paragraph({
        alignment:
          template.sections.title.alignment === 'center'
            ? AlignmentType.CENTER
            : AlignmentType.LEFT,
        spacing: { after: 120 },
        children: [
          new TextRun({
            text: doc.title || 'Untitled Document',
            font: headingFont,
            size: Math.round(template.sections.title.size_pt * 2),
            bold: template.sections.title.bold,
          }),
        ],
      }),
    ];

    if (doc.subtitle?.trim()) {
      headerChildren.push(
        new Paragraph({
          alignment:
            template.sections.title.alignment === 'center'
              ? AlignmentType.CENTER
              : AlignmentType.LEFT,
          spacing: { after: 100 },
          children: [
            new TextRun({
              text: doc.subtitle.trim(),
              font: fontFamily,
              size: bodyHalfPt,
              italics: true,
            }),
          ],
        })
      );
    }

    if (doc.authors.length > 0) {
      headerChildren.push(
        new Paragraph({
          alignment:
            template.sections.title.alignment === 'center'
              ? AlignmentType.CENTER
              : AlignmentType.LEFT,
          spacing: { after: 160 },
          children: [
            new TextRun({
              text: doc.authors.join(', '),
              font: fontFamily,
              size: bodyHalfPt,
            }),
          ],
        })
      );
    }

    const bodyChildren: Array<Paragraph | Table> = [];

    if (template.sections.abstract.enabled && doc.abstract?.trim()) {
      bodyChildren.push(
        new Paragraph({
          alignment,
          spacing: { line: lineTwip, after: 120 },
          children: [
            new TextRun({
              text: `${template.sections.abstract.label} `,
              font: fontFamily,
              size: Math.round(template.sections.abstract.size_pt * 2),
              bold: true,
              italics: template.sections.abstract.italic_label,
            }),
            new TextRun({
              text: doc.abstract.trim(),
              font: fontFamily,
              size: Math.round(template.sections.abstract.size_pt * 2),
            }),
          ],
        })
      );
    }

    if (doc.keywords.length > 0) {
      bodyChildren.push(
        new Paragraph({
          alignment,
          spacing: { line: lineTwip, after: 160 },
          children: [
            new TextRun({
              text: 'Keywords—',
              font: fontFamily,
              size: Math.round(template.typography.body_size * 2 - 2),
              bold: true,
              italics: true,
            }),
            new TextRun({
              text: doc.keywords.join(', '),
              font: fontFamily,
              size: Math.round(template.typography.body_size * 2 - 2),
            }),
          ],
        })
      );
    }

    if (template.page.show_toc && doc.sections.length > 0) {
      bodyChildren.push(
        new Paragraph({
          spacing: { before: 120, after: 80 },
          children: [
            new TextRun({
              text: 'Table of Contents',
              font: headingFont,
              size: Math.round(template.sections.heading_1.size_pt * 2),
              bold: true,
            }),
          ],
        })
      );
      const tocCounters = { h1: 0, h2: 0 };
      for (const sec of doc.sections) {
        const rule =
          sec.level === 1
            ? template.sections.heading_1
            : sec.level === 2
              ? template.sections.heading_2
              : template.sections.heading_3;
        const label = formatSectionHeadingText(sec, tocCounters, rule);
        bodyChildren.push(
          new Paragraph({
            indent: { left: convertInchesToTwip((sec.level - 1) * 0.25) },
            spacing: { after: 40 },
            children: [
              new TextRun({
                text: label,
                font: fontFamily,
                size: Math.max(18, bodyHalfPt - 2),
              }),
            ],
          })
        );
      }
    }

    const counters = { h1: 0, h2: 0 };
    for (const sec of doc.sections) {
      const rule =
        sec.level === 1
          ? template.sections.heading_1
          : sec.level === 2
            ? template.sections.heading_2
            : template.sections.heading_3;
      const headingText = formatSectionHeadingText(sec, counters, rule);
      bodyChildren.push(
        new Paragraph({
          alignment:
            rule.alignment === 'center'
              ? AlignmentType.CENTER
              : rule.alignment === 'right'
                ? AlignmentType.RIGHT
                : AlignmentType.LEFT,
          spacing: {
            before: rule.spacing_before_pt * 20,
            after: rule.spacing_after_pt * 20,
          },
          keepNext: true,
          children: [
            new TextRun({
              text: headingText,
              font: headingFont,
              size: Math.round(rule.size_pt * 2),
              bold: rule.bold,
              italics: rule.italic,
            }),
          ],
        })
      );

      for (const block of sec.blocks) {
        const text = this.getApprovedBlockText(block);
        if (block.type === 'page_break') {
          bodyChildren.push(new Paragraph({ pageBreakBefore: true }));
          continue;
        }
        if (block.type === 'table' && block.table?.headers.length) {
          if (block.table.caption) {
            bodyChildren.push(
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 80, after: 40 },
                children: [
                  new TextRun({
                    text: block.table.caption,
                    font: fontFamily,
                    size: Math.max(16, bodyHalfPt - 2),
                    bold: true,
                  }),
                ],
              })
            );
          }
          const tableRows = [block.table.headers, ...block.table.rows].map(
            (row, rowIdx) =>
              new TableRow({
                children: row.map(
                  cell =>
                    new TableCell({
                      borders: {
                        top: { style: BorderStyle.SINGLE, size: 4 },
                        bottom: { style: BorderStyle.SINGLE, size: 4 },
                        left: { style: BorderStyle.NONE },
                        right: { style: BorderStyle.NONE },
                      },
                      children: [
                        new Paragraph({
                          children: [
                            new TextRun({
                              text: cell,
                              font: fontFamily,
                              size: Math.max(16, bodyHalfPt - 2),
                              bold: rowIdx === 0,
                            }),
                          ],
                        }),
                      ],
                    })
                ),
              })
          );
          bodyChildren.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: tableRows,
            })
          );
          continue;
        }

        if (block.type === 'ordered_list' || block.type === 'unordered_list') {
          const items = block.items?.length ? block.items : text.split(/\n+/);
          items.forEach((item, idx) => {
            if (!item.trim()) return;
            bodyChildren.push(
              new Paragraph({
                alignment,
                indent: { left: convertInchesToTwip(0.3) },
                spacing: {
                  line: lineTwip,
                  after: template.typography.paragraph_spacing_pt * 20,
                },
                children: [
                  new TextRun({
                    text:
                      block.type === 'ordered_list'
                        ? `${idx + 1}. ${item.trim()}`
                        : `• ${item.trim()}`,
                    font: fontFamily,
                    size: bodyHalfPt,
                  }),
                ],
              })
            );
          });
          continue;
        }

        const display =
          block.type === 'equation'
            ? block.equation_latex || text
            : block.type === 'figure'
              ? `[Figure] ${block.figure?.caption || block.caption || text}`
              : text;

        if (!display.trim()) continue;
        bodyChildren.push(
          new Paragraph({
            alignment:
              block.type === 'equation' ||
              block.type === 'caption' ||
              block.type === 'figure'
                ? AlignmentType.CENTER
                : alignment,
            indent:
              block.type === 'paragraph' &&
              template.typography.first_line_indent_inches > 0
                ? {
                    firstLine: convertInchesToTwip(
                      template.typography.first_line_indent_inches
                    ),
                  }
                : undefined,
            spacing: {
              line: lineTwip,
              after: template.typography.paragraph_spacing_pt * 20,
            },
            children: [
              new TextRun({
                text: display,
                font: block.type === 'code' ? 'Courier New' : fontFamily,
                size: bodyHalfPt,
                italics: block.type === 'caption',
              }),
            ],
          })
        );
      }
    }

    if (doc.references.length > 0) {
      bodyChildren.push(
        new Paragraph({
          spacing: { before: 160, after: 80 },
          keepNext: true,
          children: [
            new TextRun({
              text: template.sections.references.heading,
              font: headingFont,
              size: Math.round(template.sections.heading_1.size_pt * 2),
              bold: true,
            }),
          ],
        })
      );
      doc.references.forEach((ref, idx) => {
        bodyChildren.push(
          new Paragraph({
            indent: {
              left: convertInchesToTwip(
                template.sections.references.hanging_indent_inches
              ),
              hanging: convertInchesToTwip(
                template.sections.references.hanging_indent_inches
              ),
            },
            spacing: { line: lineTwip, after: 60 },
            children: [
              new TextRun({
                text:
                  template.template_id === 'ieee' ? `[${idx + 1}] ${ref}` : ref,
                font: fontFamily,
                size: Math.max(16, bodyHalfPt - 2),
              }),
            ],
          })
        );
      });
    }

    const pageSpec = {
      size: {
        width: convertInchesToTwip(template.page.width_inches),
        height: convertInchesToTwip(template.page.height_inches),
      },
      margin: {
        top: convertInchesToTwip(template.page.margins.top),
        bottom: convertInchesToTwip(template.page.margins.bottom),
        left: convertInchesToTwip(template.page.margins.left),
        right: convertInchesToTwip(template.page.margins.right),
      },
    };

    const headers = template.page.header_text
      ? {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `${template.page.header_text} — ${doc.title || ''}`.slice(
                      0,
                      90
                    ),
                    font: fontFamily,
                    size: 16,
                  }),
                ],
              }),
            ],
          }),
        }
      : undefined;

    const footers = template.page.page_numbering
      ? {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  ...(template.page.footer_text
                    ? [
                        new TextRun({
                          text: `${template.page.footer_text}   |   `,
                          font: fontFamily,
                          size: 16,
                        }),
                      ]
                    : []),
                  new TextRun({
                    children: ['Page ', PageNumber.CURRENT],
                    font: fontFamily,
                    size: 16,
                  }),
                ],
              }),
            ],
          }),
        }
      : undefined;

    const sections =
      template.page.columns === 2
        ? [
            {
              properties: { page: pageSpec },
              headers,
              footers,
              children: headerChildren,
            },
            {
              properties: {
                type: SectionType.CONTINUOUS,
                page: pageSpec,
                column: {
                  count: 2,
                  space: convertInchesToTwip(template.page.column_gap_inches),
                  separate: false,
                },
              },
              children: bodyChildren,
            },
          ]
        : [
            {
              properties: { page: pageSpec },
              headers,
              footers,
              children: [...headerChildren, ...bodyChildren],
            },
          ];

    const wordDoc = new Document({
      title: doc.title || 'Untitled Document',
      creator: doc.authors.join(', ') || 'InkWise Author',
      sections,
    });

    return await Packer.toBuffer(wordDoc);
  }

  private async buildPdf(
    doc: ArchitectDocument,
    template: ArchitectTemplateConfig
  ): Promise<Uint8Array> {
    const pdfDoc = await PDFDocument.create();
    pdfDoc.setTitle(sanitizeWinAnsi(doc.title || 'Untitled Document'));
    if (doc.authors.length > 0) {
      pdfDoc.setAuthor(sanitizeWinAnsi(doc.authors.join(', ')));
    }

    const useSerif =
      template.typography.body_font === 'Times New Roman' ||
      template.typography.body_font === 'Georgia';
    const regularFont = await pdfDoc.embedFont(
      useSerif ? StandardFonts.TimesRoman : StandardFonts.Helvetica
    );
    const boldFont = await pdfDoc.embedFont(
      useSerif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold
    );
    const italicFont = await pdfDoc.embedFont(
      useSerif ? StandardFonts.TimesRomanItalic : StandardFonts.HelveticaOblique
    );
    const monoFont = await pdfDoc.embedFont(StandardFonts.Courier);

    const ptPerIn = 72;
    const pageW = template.page.width_inches * ptPerIn;
    const pageH = template.page.height_inches * ptPerIn;
    const marginTop = template.page.margins.top * ptPerIn;
    const marginBottom = template.page.margins.bottom * ptPerIn;
    const marginLeft = template.page.margins.left * ptPerIn;
    const marginRight = template.page.margins.right * ptPerIn;
    const contentWidth = pageW - marginLeft - marginRight;
    const colCount = template.page.columns;
    const colGap = template.page.column_gap_inches * ptPerIn;
    const colWidth =
      colCount === 2 ? (contentWidth - colGap) / 2 : contentWidth;

    const pages: PDFPage[] = [];
    const addPage = () => {
      const p = pdfDoc.addPage([pageW, pageH]);
      pages.push(p);
      return p;
    };

    let currentPage = addPage();
    let cursorY = pageH - marginTop;

    // Full-width title + authors header span
    const drawFullWidthCenteredOrLeft = (
      text: string,
      font: PDFFont,
      sizePt: number,
      align: 'left' | 'center',
      gapAfter: number
    ) => {
      const lines = wrapTextToWidth(text, font, sizePt, contentWidth);
      const lineH = sizePt * 1.25;
      for (const line of lines) {
        if (cursorY - lineH < marginBottom) {
          currentPage = addPage();
          cursorY = pageH - marginTop;
        }
        const w = font.widthOfTextAtSize(line, sizePt);
        const x =
          align === 'center' ? marginLeft + (contentWidth - w) / 2 : marginLeft;
        currentPage.drawText(line, {
          x,
          y: cursorY - sizePt,
          size: sizePt,
          font,
          color: rgb(0.08, 0.08, 0.1),
        });
        cursorY -= lineH;
      }
      cursorY -= gapAfter;
    };

    drawFullWidthCenteredOrLeft(
      doc.title || 'Untitled Document',
      template.sections.title.bold ? boldFont : regularFont,
      template.sections.title.size_pt,
      template.sections.title.alignment,
      6
    );

    if (doc.subtitle?.trim()) {
      drawFullWidthCenteredOrLeft(
        doc.subtitle.trim(),
        italicFont,
        Math.max(10, template.typography.body_size),
        template.sections.title.alignment,
        6
      );
    }

    if (doc.authors.length > 0) {
      drawFullWidthCenteredOrLeft(
        doc.authors.join(', '),
        regularFont,
        Math.max(10, template.typography.body_size),
        template.sections.title.alignment,
        12
      );
    }

    // Column cursor tracking for body content
    let colIndex = 0;
    let bodyTopY = cursorY;
    let colY = cursorY;

    const advanceColumnOrPage = (neededHeight: number) => {
      if (colY - neededHeight >= marginBottom) return;
      if (colCount === 2 && colIndex === 0) {
        colIndex = 1;
        colY = bodyTopY;
      } else {
        currentPage = addPage();
        colIndex = 0;
        bodyTopY = pageH - marginTop;
        colY = bodyTopY;
      }
    };

    const getColX = () =>
      colCount === 2 && colIndex === 1
        ? marginLeft + colWidth + colGap
        : marginLeft;

    const drawColLines = (
      lines: string[],
      font: PDFFont,
      sizePt: number,
      lineSpacing: number,
      options?: {
        align?: 'left' | 'center' | 'right';
        firstLineIndentPt?: number;
        hangingIndentPt?: number;
        afterPt?: number;
      }
    ) => {
      const lineH = sizePt * lineSpacing;
      const afterPt = options?.afterPt ?? 0;
      const align = options?.align ?? 'left';

      lines.forEach((line, idx) => {
        advanceColumnOrPage(lineH);
        const colX = getColX();
        const indent =
          idx === 0
            ? (options?.firstLineIndentPt ?? 0)
            : (options?.hangingIndentPt ?? 0);
        const w = font.widthOfTextAtSize(line, sizePt);
        let drawX = colX + indent;
        if (align === 'center') {
          drawX = colX + Math.max(0, (colWidth - w) / 2);
        } else if (align === 'right') {
          drawX = colX + Math.max(0, colWidth - w);
        }
        if (line.trim()) {
          currentPage.drawText(line, {
            x: drawX,
            y: colY - sizePt,
            size: sizePt,
            font,
            color: rgb(0.1, 0.1, 0.12),
          });
        }
        colY -= lineH;
      });
      colY -= afterPt;
    };

    if (template.sections.abstract.enabled && doc.abstract?.trim()) {
      const absSize = template.sections.abstract.size_pt;
      const absLines = wrapTextToWidth(
        `${template.sections.abstract.label} ${doc.abstract.trim()}`,
        regularFont,
        absSize,
        colWidth
      );
      drawColLines(
        absLines,
        regularFont,
        absSize,
        template.typography.line_spacing,
        {
          afterPt: 6,
        }
      );
    }

    if (doc.keywords.length > 0) {
      const kwSize = Math.max(8.5, template.typography.body_size - 1);
      const kwLines = wrapTextToWidth(
        `Keywords: ${doc.keywords.join(', ')}`,
        italicFont,
        kwSize,
        colWidth
      );
      drawColLines(kwLines, italicFont, kwSize, 1.3, { afterPt: 8 });
    }

    if (template.page.show_toc && doc.sections.length > 0) {
      drawColLines(
        ['Table of Contents'],
        boldFont,
        template.sections.heading_1.size_pt,
        1.3,
        { afterPt: 4 }
      );
      const tocCounters = { h1: 0, h2: 0 };
      for (const sec of doc.sections) {
        const rule =
          sec.level === 1
            ? template.sections.heading_1
            : sec.level === 2
              ? template.sections.heading_2
              : template.sections.heading_3;
        const label = formatSectionHeadingText(sec, tocCounters, rule);
        const tocLines = wrapTextToWidth(
          label,
          regularFont,
          Math.max(9, template.typography.body_size - 0.5),
          colWidth - (sec.level - 1) * 14
        );
        drawColLines(
          tocLines,
          regularFont,
          Math.max(9, template.typography.body_size - 0.5),
          1.25,
          { firstLineIndentPt: (sec.level - 1) * 14, afterPt: 2 }
        );
      }
      colY -= 8;
    }

    const bodySize = template.typography.body_size;
    const bodyLineSpacing = template.typography.line_spacing;
    const indentPt = template.typography.first_line_indent_inches * ptPerIn;
    const counters = { h1: 0, h2: 0 };

    for (const sec of doc.sections) {
      const rule =
        sec.level === 1
          ? template.sections.heading_1
          : sec.level === 2
            ? template.sections.heading_2
            : template.sections.heading_3;
      const heading = formatSectionHeadingText(sec, counters, rule);
      const hFont = rule.bold
        ? boldFont
        : rule.italic
          ? italicFont
          : regularFont;
      colY -= rule.spacing_before_pt * 0.6;
      const hLines = wrapTextToWidth(heading, hFont, rule.size_pt, colWidth);
      drawColLines(hLines, hFont, rule.size_pt, 1.25, {
        align: rule.alignment,
        afterPt: rule.spacing_after_pt * 0.6,
      });

      for (const block of sec.blocks) {
        if (block.type === 'page_break') {
          currentPage = addPage();
          colIndex = 0;
          bodyTopY = pageH - marginTop;
          colY = bodyTopY;
          continue;
        }

        const approved = this.getApprovedBlockText(block);
        if (block.type === 'ordered_list' || block.type === 'unordered_list') {
          const items = block.items?.length
            ? block.items
            : approved.split(/\n+/);
          items.forEach((item, idx) => {
            if (!item.trim()) return;
            const prefix =
              block.type === 'ordered_list' ? `${idx + 1}. ` : '* ';
            const lines = wrapTextToWidth(
              `${prefix}${item.trim()}`,
              regularFont,
              bodySize,
              colWidth - 14
            );
            drawColLines(lines, regularFont, bodySize, bodyLineSpacing, {
              firstLineIndentPt: 10,
              hangingIndentPt: 18,
              afterPt: 2,
            });
          });
          colY -= template.typography.paragraph_spacing_pt * 0.5;
          continue;
        }

        if (block.type === 'table' && block.table?.headers.length) {
          if (block.table.caption) {
            const capLines = wrapTextToWidth(
              block.table.caption,
              boldFont,
              Math.max(8.5, bodySize - 1),
              colWidth
            );
            drawColLines(
              capLines,
              boldFont,
              Math.max(8.5, bodySize - 1),
              1.25,
              {
                align: 'center',
                afterPt: 3,
              }
            );
          }
          const allRows = [block.table.headers, ...block.table.rows];
          allRows.forEach((row, rIdx) => {
            const rowText = row.join('  |  ');
            const f = rIdx === 0 ? boldFont : regularFont;
            const lines = wrapTextToWidth(
              rowText,
              f,
              Math.max(8.5, bodySize - 1),
              colWidth
            );
            drawColLines(lines, f, Math.max(8.5, bodySize - 1), 1.25, {
              afterPt: 2,
            });
          });
          colY -= 4;
          continue;
        }

        const blockText =
          block.type === 'equation'
            ? block.equation_latex || approved
            : block.type === 'figure'
              ? `[Figure] ${block.figure?.caption || block.caption || approved}`
              : approved;
        if (!blockText.trim()) continue;

        const blockFont =
          block.type === 'code'
            ? monoFont
            : block.type === 'caption' || block.type === 'equation'
              ? italicFont
              : regularFont;
        const lines = wrapTextToWidth(
          blockText,
          blockFont,
          bodySize,
          colWidth - (block.type === 'paragraph' ? 0 : 8)
        );
        drawColLines(lines, blockFont, bodySize, bodyLineSpacing, {
          align:
            block.type === 'equation' || block.type === 'figure'
              ? 'center'
              : 'left',
          firstLineIndentPt: block.type === 'paragraph' ? indentPt : 0,
          afterPt: template.typography.paragraph_spacing_pt,
        });
      }
    }

    if (doc.references.length > 0) {
      colY -= 8;
      drawColLines(
        [template.sections.references.heading],
        boldFont,
        template.sections.heading_1.size_pt,
        1.25,
        { afterPt: 4 }
      );
      const refSize = Math.max(8.5, bodySize - 1);
      const hangPt =
        template.sections.references.hanging_indent_inches * ptPerIn;
      doc.references.forEach((ref, idx) => {
        const lineText =
          template.template_id === 'ieee' ? `[${idx + 1}] ${ref}` : ref;
        const lines = wrapTextToWidth(
          lineText,
          regularFont,
          refSize,
          colWidth - hangPt
        );
        drawColLines(lines, regularFont, refSize, 1.3, {
          hangingIndentPt: Math.min(24, hangPt),
          afterPt: 3,
        });
      });
    }

    // Running headers / footers + page numbering across all generated pages
    pages.forEach((page, idx) => {
      if (template.page.header_text) {
        const hdr = sanitizeWinAnsi(
          `${template.page.header_text} — ${doc.title || ''}`.slice(0, 75)
        );
        page.drawText(hdr, {
          x: marginLeft,
          y: pageH - marginTop * 0.55,
          size: 8.5,
          font: regularFont,
          color: rgb(0.45, 0.45, 0.5),
        });
      }
      if (template.page.page_numbering || template.page.footer_text) {
        const footerStr = [
          template.page.footer_text,
          template.page.page_numbering
            ? `Page ${idx + 1} of ${pages.length}`
            : '',
        ]
          .filter(Boolean)
          .join('   |   ');
        const safeFooter = sanitizeWinAnsi(footerStr);
        const w = regularFont.widthOfTextAtSize(safeFooter, 8.5);
        page.drawText(safeFooter, {
          x: Math.max(marginLeft, (pageW - w) / 2),
          y: marginBottom * 0.45,
          size: 8.5,
          font: regularFont,
          color: rgb(0.45, 0.45, 0.5),
        });
      }
    });

    return await pdfDoc.save();
  }
}
