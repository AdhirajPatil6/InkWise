import { Injectable } from '@nestjs/common';
import type { ResearchTemplateType } from '@prisma/client';
import {
  AlignmentType,
  BorderStyle,
  convertInchesToTwip,
  Document,
  Footer,
  Header,
  Packer,
  PageBreak,
  PageNumber,
  PageOrientation,
  Paragraph,
  SectionType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

import { PermissionAccess } from '../../../core/permission';
import { Models } from '../../../models';
import {
  type AcademicDocumentContent,
  IeeeFormattingService,
  OFFICIAL_IEEE_SPECS,
  toRoman,
} from './ieee-formatting.service';

export type ExportFormat = 'docx' | 'tex' | 'bib' | 'md' | 'typ';

@Injectable()
export class ResearchExportService {
  constructor(
    private readonly models: Models,
    private readonly ac: PermissionAccess,
    private readonly ieee: IeeeFormattingService
  ) {}

  async exportDocument(params: {
    userId: string;
    workspaceId: string;
    documentId: string;
    format: ExportFormat;
  }): Promise<{
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  }> {
    await this.ac
      .user(params.userId)
      .workspace(params.workspaceId)
      .assert('Workspace.Read');

    const doc = await this.models.research.getDocument(
      params.workspaceId,
      params.documentId
    );
    if (!doc) {
      throw new Error(`Research document ${params.documentId} not found`);
    }

    const content = (doc.structuredContent ??
      this.ieee.getTemplateDefinition(
        doc.templateType,
        doc.title
      )) as AcademicDocumentContent;

    const baseName = (doc.title || 'manuscript')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .slice(0, 72);

    switch (params.format) {
      case 'docx': {
        const buffer = await this.buildIeeeDocx(content, doc.templateType);
        return {
          fileName: `${baseName}.docx`,
          mimeType:
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          buffer,
        };
      }
      case 'tex': {
        const academicStyle = (content as any)?.academicStyle as
          | Record<string, any>
          | undefined;
        const formatId = academicStyle?.formatId as string | undefined;
        const tex =
          formatId &&
          formatId !== 'ieee_conference' &&
          formatId !== 'ieee_journal'
            ? this.buildMultiFormatLatex(content, formatId, academicStyle)
            : this.ieee.generateLatexPreview(content, doc.templateType);
        return {
          fileName: `${baseName}.tex`,
          mimeType: 'application/x-tex; charset=utf-8',
          buffer: Buffer.from(tex, 'utf-8'),
        };
      }
      case 'typ': {
        const typ = this.ieee.generateTypstSource(content, doc.templateType);
        return {
          fileName: `${baseName}.typ`,
          mimeType: 'text/plain; charset=utf-8',
          buffer: Buffer.from(typ, 'utf-8'),
        };
      }
      case 'bib': {
        const refs = await this.models.research.listReferences(
          params.workspaceId,
          doc.projectId ?? undefined
        );
        const bibEntries = refs.map(ref => {
          if (ref.bibtex?.trim()) return ref.bibtex.trim();
          const authors = Array.isArray(ref.authors)
            ? (ref.authors as string[]).join(' and ')
            : '';
          return [
            `@article{${ref.citeKey},`,
            `  title = {${ref.title}},`,
            authors ? `  author = {${authors}},` : '',
            ref.publication ? `  journal = {${ref.publication}},` : '',
            ref.publicationYear ? `  year = {${ref.publicationYear}},` : '',
            ref.doi ? `  doi = {${ref.doi}},` : '',
            '}',
          ]
            .filter(Boolean)
            .join('\n');
        });
        return {
          fileName: `${baseName}.bib`,
          mimeType: 'application/x-bibtex; charset=utf-8',
          buffer: Buffer.from(bibEntries.join('\n\n'), 'utf-8'),
        };
      }
      case 'md': {
        const md = this.buildMarkdown(content);
        return {
          fileName: `${baseName}.md`,
          mimeType: 'text/markdown; charset=utf-8',
          buffer: Buffer.from(md, 'utf-8'),
        };
      }
    }
  }

  /**
   * Generates a validated OOXML .docx using official IEEEtran conference/journal dimensions:
   * - US Letter (8.5in x 11in)
   * - Top 0.75in, Bottom 1.0in, Left/Right 0.625in
   * - Single-column header section (Title + Authors/Affiliations) + continuous 2-column IEEE body (0.25in gutter)
   */
  async buildIeeeDocx(
    content: AcademicDocumentContent,
    templateType: ResearchTemplateType
  ): Promise<Buffer> {
    const style = (content as any)?.academicStyle as
      | Record<string, any>
      | undefined;
    const formatId = (style?.formatId as string | undefined) ?? templateType;
    const isIeeeFamily =
      formatId === 'ieee_conference' || formatId === 'ieee_journal';
    const isApa =
      formatId === 'apa_7_student' || formatId === 'apa_7_professional';
    const isMla = formatId === 'mla_9';
    const isChicago =
      formatId === 'chicago_notes' || formatId === 'chicago_author_date';
    const isAcm = formatId === 'acm_sigconf';
    const isSpringer = formatId === 'springer_lncs';

    const isTwoCol = style?.columnCount
      ? Number(style.columnCount) >= 2
      : templateType === 'ieee_conference' || templateType === 'ieee_journal' || isAcm;
    const spec =
      templateType === 'ieee_journal'
        ? OFFICIAL_IEEE_SPECS.journal
        : OFFICIAL_IEEE_SPECS.conference;

    const fontFamily =
      (style?.fontFamily as string | undefined) ||
      (isAcm ? 'Libertine' : isSpringer ? 'Computer Modern' : 'Times New Roman');
    const bodySizePt = Number(style?.fontSizePt ?? (isTwoCol ? spec.bodySizePt : isApa || isMla || isChicago ? 12 : 11));
    const lineSpacingMult = Number(style?.lineSpacing ?? (isApa || isMla || isChicago ? 2.0 : 1.15));
    const docxLineSpacing = Math.round(lineSpacingMult * 240);
    const firstLineIndent = Number(
      style?.firstLineIndentInches ??
        (isTwoCol ? spec.firstLineIndentInches : isApa || isMla || isChicago ? 0.5 : 0)
    );
    const colGapInches = Number(style?.columnGapInches ?? spec.columnGapInches);

    const widthInches = Number(
      style?.pageWidthInches ?? (isSpringer ? 8.27 : spec.pageWidthInches)
    );
    const heightInches = Number(
      style?.pageHeightInches ?? (isSpringer ? 11.69 : spec.pageHeightInches)
    );
    const orientation =
      style?.orientation === 'landscape'
        ? PageOrientation.LANDSCAPE
        : PageOrientation.PORTRAIT;

    const pageConfig = {
      size: {
        width: convertInchesToTwip(widthInches),
        height: convertInchesToTwip(heightInches),
        orientation,
      },
      margin: {
        top: convertInchesToTwip(Number(style?.marginTopInches ?? (isIeeeFamily ? spec.marginTopInches : 1.0))),
        bottom: convertInchesToTwip(Number(style?.marginBottomInches ?? (isIeeeFamily ? spec.marginBottomInches : 1.0))),
        left: convertInchesToTwip(
          Number(style?.marginLeftInches ?? (isIeeeFamily ? spec.marginLeftInches : 1.0)) +
            Number(style?.gutterInches ?? 0)
        ),
        right: convertInchesToTwip(Number(style?.marginRightInches ?? (isIeeeFamily ? spec.marginRightInches : 1.0))),
      },
    };

    const showRunningHeader = Boolean(style?.showRunningHeader || isApa || isMla || isAcm || isSpringer || formatId === 'ieee_journal');
    const showPageNumbers = style?.showPageNumbers !== undefined ? Boolean(style.showPageNumbers) : !isIeeeFamily;
    const runningHeaderText =
      (style?.runningHeaderText as string | undefined) ||
      (isMla
        ? `${(content.authors?.[0]?.name || 'Author').split(/\s+/).pop()} `
        : isApa
          ? (content.title || 'MANUSCRIPT').slice(0, 45).toUpperCase()
          : '');

    const headerObj = showRunningHeader || showPageNumbers
      ? {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  ...(runningHeaderText
                    ? [
                        new TextRun({
                          text: `${runningHeaderText}  `,
                          font: fontFamily,
                          size: 18,
                        }),
                      ]
                    : []),
                  ...(showPageNumbers
                    ? [
                        new TextRun({
                          children: [PageNumber.CURRENT],
                          font: fontFamily,
                          size: 18,
                        }),
                      ]
                    : []),
                ],
              }),
            ],
          }),
        }
      : undefined;

    const footerObj =
      isAcm && showPageNumbers
        ? {
            default: new Footer({
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      children: [PageNumber.CURRENT],
                      font: fontFamily,
                      size: 18,
                    }),
                  ],
                }),
              ],
            }),
          }
        : undefined;

    const headerChildren: Paragraph[] = [
      new Paragraph({
        alignment: isAcm ? AlignmentType.LEFT : AlignmentType.CENTER,
        spacing: { after: 180, line: docxLineSpacing },
        children: [
          new TextRun({
            text: content.title || 'Untitled Manuscript',
            font: fontFamily,
            bold: isApa || isAcm || isSpringer || isChicago,
            size: (isIeeeFamily ? spec.titleSizePt : isAcm ? 18 : isSpringer ? 14 : 12) * 2,
          }),
        ],
      }),
    ];

    for (const author of content.authors ?? []) {
      const affil =
        author.affiliation ||
        [
          (author as any).department,
          (author as any).institution,
          (author as any).city,
          (author as any).country,
        ]
          .filter(Boolean)
          .join(', ');
      headerChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 40 },
          children: [
            new TextRun({
              text: author.name,
              font: fontFamily,
              size: (isIeeeFamily ? spec.authorSizePt : bodySizePt) * 2,
            }),
          ],
        })
      );
      if (affil) {
        headerChildren.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 30 },
            children: [
              new TextRun({
                text: affil,
                font: fontFamily,
                italics: true,
                size: (isIeeeFamily ? spec.affiliationSizePt : bodySizePt) * 2,
              }),
            ],
          })
        );
      }
      if (author.email) {
        headerChildren.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: author.email,
                font: fontFamily,
                size: 18,
              }),
            ],
          })
        );
      }
    }

    if (isApa || isChicago) {
      headerChildren.push(new Paragraph({ children: [new PageBreak()] }));
    }

    const bodyChildren: Array<Paragraph | Table> = [];

    if (content.abstract?.trim()) {
      bodyChildren.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { after: 120 },
          children: [
            new TextRun({
              text: 'Abstract—',
              font: 'Times New Roman',
              bold: true,
              italics: true,
              size: spec.abstractSizePt * 2,
            }),
            new TextRun({
              text: content.abstract.trim(),
              font: 'Times New Roman',
              bold: true,
              size: spec.abstractSizePt * 2,
            }),
          ],
        })
      );
    }

    if ((content.indexTerms ?? []).length > 0) {
      bodyChildren.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { after: 160 },
          children: [
            new TextRun({
              text: 'Index Terms—',
              font: 'Times New Roman',
              bold: true,
              italics: true,
              size: spec.abstractSizePt * 2,
            }),
            new TextRun({
              text: `${content.indexTerms.join(', ')}.`,
              font: 'Times New Roman',
              bold: true,
              size: spec.abstractSizePt * 2,
            }),
          ],
        })
      );
    }

    let h1 = 0;
    let h2 = 0;
    let h3 = 0;

    for (const sec of content.sections ?? []) {
      if (sec.level === 1) {
        h1++;
        h2 = 0;
        h3 = 0;
        const prefix = isTwoCol ? `${toRoman(h1)}. ` : `${h1}. `;
        const headingText = isTwoCol ? sec.heading.toUpperCase() : sec.heading;
        bodyChildren.push(
          new Paragraph({
            alignment: isTwoCol ? AlignmentType.CENTER : AlignmentType.LEFT,
            spacing: { before: 180, after: 80 },
            children: [
              new TextRun({
                text: `${prefix}${headingText}`,
                font: 'Times New Roman',
                size: (isTwoCol ? spec.heading1SizePt : 13) * 2,
                smallCaps: isTwoCol,
                bold: !isTwoCol,
              }),
            ],
          })
        );
      } else if (sec.level === 2) {
        h2++;
        h3 = 0;
        const letter = String.fromCharCode(64 + h2);
        bodyChildren.push(
          new Paragraph({
            alignment: AlignmentType.LEFT,
            spacing: { before: 120, after: 60 },
            children: [
              new TextRun({
                text: `${letter}. ${sec.heading}`,
                font: 'Times New Roman',
                italics: true,
                size: spec.heading2SizePt * 2,
              }),
            ],
          })
        );
      } else {
        h3++;
        bodyChildren.push(
          new Paragraph({
            indent: { firstLine: convertInchesToTwip(0.15) },
            spacing: { before: 80, after: 40 },
            children: [
              new TextRun({
                text: `${h3}) ${sec.heading}:`,
                font: 'Times New Roman',
                italics: true,
                size: spec.bodySizePt * 2,
              }),
            ],
          })
        );
      }

      const paragraphs = (sec.body ?? '')
        .split(/\n{2,}/)
        .map(p => p.trim())
        .filter(Boolean);
      for (const para of paragraphs) {
        bodyChildren.push(
          new Paragraph({
            alignment: isTwoCol ? AlignmentType.JUSTIFIED : AlignmentType.LEFT,
            indent:
              firstLineIndent > 0
                ? { firstLine: convertInchesToTwip(firstLineIndent) }
                : undefined,
            spacing: { after: 80, line: docxLineSpacing },
            children: [
              new TextRun({
                text: para,
                font: fontFamily,
                size: bodySizePt * 2,
              }),
            ],
          })
        );
      }
    }

    for (const fig of content.figures ?? []) {
      bodyChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 120, after: 40 },
          children: [
            new TextRun({
              text: `[Figure Placeholder: ${fig.description || fig.caption}]`,
              font: 'Times New Roman',
              size: 16,
              color: '666666',
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 120 },
          children: [
            new TextRun({
              text: `Fig. ${fig.number}. ${fig.caption}`,
              font: 'Times New Roman',
              size: spec.captionSizePt * 2,
            }),
          ],
        })
      );
    }

    for (const tbl of content.tables ?? []) {
      bodyChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 120, after: 40 },
          children: [
            new TextRun({
              text: `TABLE ${toRoman(tbl.number)}`,
              font: 'Times New Roman',
              size: spec.captionSizePt * 2,
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 80 },
          children: [
            new TextRun({
              text: tbl.caption.toUpperCase(),
              font: 'Times New Roman',
              smallCaps: true,
              size: spec.captionSizePt * 2,
            }),
          ],
        })
      );

      if (tbl.headers.length > 0) {
        const allRows = [tbl.headers, ...tbl.rows];
        bodyChildren.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: allRows.map(
              (row, rIdx) =>
                new TableRow({
                  children: row.map(
                    cellText =>
                      new TableCell({
                        borders: {
                          top: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
                          bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
                          left: { style: BorderStyle.NONE },
                          right: { style: BorderStyle.NONE },
                        },
                        children: [
                          new Paragraph({
                            children: [
                              new TextRun({
                                text: cellText,
                                font: 'Times New Roman',
                                bold: rIdx === 0,
                                size: 16,
                              }),
                            ],
                          }),
                        ],
                      })
                  ),
                })
            ),
          })
        );
      }
    }

    for (const eq of content.equations ?? []) {
      bodyChildren.push(
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { before: 80, after: 80 },
          children: [
            new TextRun({
              text: `${eq.latex}    (${eq.number})`,
              font: 'Times New Roman',
              italics: true,
              size: spec.bodySizePt * 2,
            }),
          ],
        })
      );
    }

    if (content.acknowledgment?.trim()) {
      bodyChildren.push(
        new Paragraph({
          alignment: isTwoCol ? AlignmentType.CENTER : AlignmentType.LEFT,
          spacing: { before: 160, after: 80 },
          children: [
            new TextRun({
              text: 'ACKNOWLEDGMENT',
              font: 'Times New Roman',
              smallCaps: true,
              size: spec.heading1SizePt * 2,
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { after: 100 },
          children: [
            new TextRun({
              text: content.acknowledgment.trim(),
              font: 'Times New Roman',
              size: spec.bodySizePt * 2,
            }),
          ],
        })
      );
    }

    const bibHeading = isApa
      ? 'References'
      : isMla
        ? 'Works Cited'
        : isChicago
          ? 'Bibliography'
          : 'REFERENCES';

    if ((content.references ?? []).length > 0) {
      bodyChildren.push(
        new Paragraph({
          alignment: isIeeeFamily ? AlignmentType.CENTER : AlignmentType.LEFT,
          spacing: { before: 160, after: 80 },
          children: [
            new TextRun({
              text: bibHeading,
              font: fontFamily,
              smallCaps: isIeeeFamily,
              bold: !isIeeeFamily,
              size: (isIeeeFamily ? spec.heading1SizePt : bodySizePt) * 2,
            }),
          ],
        })
      );
      content.references.forEach((ref, idx) => {
        const cleanRef = ref.replace(/^\[\d+\]\s*/, '');
        const entryText =
          isIeeeFamily || isAcm || isSpringer
            ? `[${idx + 1}] ${cleanRef}`
            : cleanRef;
        bodyChildren.push(
          new Paragraph({
            alignment: isIeeeFamily ? AlignmentType.JUSTIFIED : AlignmentType.LEFT,
            indent: {
              left: convertInchesToTwip(isApa || isMla || isChicago ? 0.5 : 0.22),
              hanging: convertInchesToTwip(isApa || isMla || isChicago ? 0.5 : 0.22),
            },
            spacing: { after: 60, line: docxLineSpacing },
            children: [
              new TextRun({
                text: entryText,
                font: fontFamily,
                size: (isIeeeFamily ? spec.referenceSizePt : bodySizePt) * 2,
              }),
            ],
          })
        );
      });
    }

    const algorithms = ((content as any).algorithms ?? []) as Array<{
      number: number;
      title: string;
      inputs?: string[];
      outputs?: string[];
      steps?: string[];
    }>;
    for (const algo of algorithms) {
      bodyChildren.push(
        new Paragraph({
          spacing: { before: 120, after: 40 },
          children: [
            new TextRun({
              text: `Algorithm ${algo.number}: ${algo.title}`,
              font: fontFamily,
              bold: true,
              size: bodySizePt * 2,
            }),
          ],
        }),
        ...(algo.steps ?? []).map(
          (step, sIdx) =>
            new Paragraph({
              indent: { left: convertInchesToTwip(0.25) },
              spacing: { after: 30 },
              children: [
                new TextRun({
                  text: `${sIdx + 1}. ${step}`,
                  font: 'Courier New',
                  size: Math.max(16, bodySizePt * 2 - 2),
                }),
              ],
            })
        )
      );
    }

    const footnotes = ((content as any).footnotes ?? []) as Array<{
      number: number;
      text: string;
    }>;
    if (footnotes.length > 0) {
      bodyChildren.push(
        new Paragraph({
          spacing: { before: 140, after: 40 },
          children: [
            new TextRun({
              text: 'Notes',
              font: fontFamily,
              bold: true,
              size: bodySizePt * 2,
            }),
          ],
        }),
        ...footnotes.map(
          fn =>
            new Paragraph({
              spacing: { after: 40 },
              children: [
                new TextRun({
                  text: `${fn.number}. ${fn.text}`,
                  font: fontFamily,
                  size: Math.max(16, bodySizePt * 2 - 2),
                }),
              ],
            })
        )
      );
    }

    const docxDocument = new Document({
      sections: [
        {
          properties: {
            page: pageConfig,
          },
          headers: headerObj,
          footers: footerObj,
          children: headerChildren,
        },
        {
          properties: {
            type: SectionType.CONTINUOUS,
            page: pageConfig,
            column: isTwoCol
              ? {
                  count: Number(style?.columnCount ?? spec.columns),
                  space: convertInchesToTwip(colGapInches),
                  equalWidth: true,
                }
              : undefined,
          },
          headers: headerObj,
          footers: footerObj,
          children: bodyChildren,
        },
      ],
    });

    return await Packer.toBuffer(docxDocument);
  }

  private buildMultiFormatLatex(
    content: AcademicDocumentContent,
    formatId: string,
    style?: Record<string, any>
  ): string {
    const classMap: Record<string, { cls: string; opts: string[] }> = {
      apa_7_student: { cls: 'apa7', opts: ['stu'] },
      apa_7_professional: { cls: 'apa7', opts: ['man'] },
      mla_9: { cls: 'article', opts: ['12pt', 'letterpaper'] },
      chicago_notes: { cls: 'article', opts: ['12pt', 'letterpaper'] },
      chicago_author_date: { cls: 'article', opts: ['12pt', 'letterpaper'] },
      acm_sigconf: { cls: 'acmart', opts: ['sigconf'] },
      springer_lncs: { cls: 'llncs', opts: ['runningheads'] },
      generic_academic: { cls: 'article', opts: ['11pt'] },
    };
    const chosen = classMap[formatId] ?? classMap.generic_academic;
    const marginIn = Number(style?.marginTopInches ?? 1.0);
    const lines: string[] = [
      `\\documentclass[${chosen.opts.join(',')}]{${chosen.cls}}`,
      `\\usepackage[margin=${marginIn}in]{geometry}`,
      `\\usepackage{graphicx,amsmath,amssymb,booktabs}`,
      `\\title{${content.title || 'Untitled Manuscript'}}`,
      content.authors?.length
        ? `\\author{${content.authors.map(a => a.name).join(' \\and ')}}`
        : '',
      '\\begin{document}',
      '\\maketitle',
      content.abstract?.trim()
        ? `\\begin{abstract}\n${content.abstract.trim()}\n\\end{abstract}`
        : '',
      ...(content.sections ?? []).map(s => {
        const cmd =
          s.level === 1
            ? '\\section'
            : s.level === 2
              ? '\\subsection'
              : '\\subsubsection';
        return `${cmd}{${s.heading}}\n${s.body ?? ''}`;
      }),
      ...(content.equations ?? []).map(
        eq => `\\begin{equation}\n${eq.latex}\n\\end{equation}`
      ),
      '\\end{document}',
    ].filter(Boolean);
    return lines.join('\n\n');
  }

  private buildMarkdown(content: AcademicDocumentContent): string {
    const out: string[] = [`# ${content.title}`];
    if (content.authors.length > 0) {
      out.push(
        content.authors
          .map(
            a =>
              `${a.name}${a.affiliation ? ` (${a.affiliation})` : ''}${a.email ? ` <${a.email}>` : ''}`
          )
          .join(', ')
      );
    }
    if (content.abstract?.trim()) {
      out.push(`## Abstract\n${content.abstract.trim()}`);
    }
    if (content.indexTerms.length > 0) {
      out.push(`**Index Terms:** ${content.indexTerms.join(', ')}`);
    }
    for (const sec of content.sections) {
      const hashes = '#'.repeat(Math.min(4, sec.level + 1));
      out.push(`${hashes} ${sec.heading}\n\n${sec.body}`);
    }
    if (content.acknowledgment?.trim()) {
      out.push(`## Acknowledgment\n\n${content.acknowledgment.trim()}`);
    }
    if (content.references.length > 0) {
      out.push(
        `## References\n\n${content.references
          .map((r, i) => `[${i + 1}] ${r.replace(/^\[\d+\]\s*/, '')}`)
          .join('\n')}`
      );
    }
    return out.join('\n\n');
  }
}
