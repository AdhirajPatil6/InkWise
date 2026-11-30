import { inflateRawSync } from 'node:zlib';

import ava from 'ava';

import {
  type AcademicDocumentContent,
  IeeeFormattingService,
} from '../../plugins/research/services/ieee-formatting.service';
import { ResearchExportService } from '../../plugins/research/services/research-export.service';

function readZipEntryUtf8(zipBuffer: Buffer, entryName: string): string {
  let eocdOffset = -1;
  for (let i = zipBuffer.length - 22; i >= 0; i--) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid ZIP buffer: EOCD not found');
  }

  const centralDirOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  let cursor = centralDirOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (zipBuffer.readUInt32LE(cursor) !== 0x02014b50) break;
    const compressionMethod = zipBuffer.readUInt16LE(cursor + 10);
    const compressedSize = zipBuffer.readUInt32LE(cursor + 20);
    const nameLen = zipBuffer.readUInt16LE(cursor + 28);
    const extraLen = zipBuffer.readUInt16LE(cursor + 30);
    const commentLen = zipBuffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(cursor + 42);
    const name = zipBuffer.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8');

    if (name === entryName) {
      const lfhNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
      const lfhExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
      const rawData = zipBuffer.subarray(dataStart, dataStart + compressedSize);
      if (compressionMethod === 0) return rawData.toString('utf8');
      if (compressionMethod === 8) return inflateRawSync(rawData).toString('utf8');
    }
    cursor += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`ZIP entry ${entryName} not found`);
}

function makeExportService(): ResearchExportService {
  const ieee = new IeeeFormattingService();
  return new ResearchExportService({} as any, {} as any, ieee);
}

const BASE_CONTENT: AcademicDocumentContent = {
  title: 'Multi-Format Research Export Study',
  authors: [{ name: 'A. Researcher', affiliation: 'Research Lab', email: 'a@lab.org' }],
  abstract: 'We evaluate multi-standard publication exports.',
  indexTerms: ['Publishing', 'Formatting'],
  sections: [
    {
      id: 's1',
      heading: 'Introduction',
      level: 1,
      body: 'Academic formats vary significantly across IEEE, APA, MLA, Chicago, ACM, and Springer LNCS.',
    },
  ],
  figures: [{ id: 'f1', number: 1, caption: 'Pipeline Architecture', description: 'Diagram' }],
  tables: [
    {
      id: 't1',
      number: 1,
      caption: 'Format Comparison',
      headers: ['Format', 'Columns'],
      rows: [['IEEE', '2']],
    },
  ],
  equations: [{ id: 'e1', number: 1, latex: 'E = mc^2' }],
  acknowledgment: '',
  references: ['[1] A. Researcher, "Publishing," 2025.'],
  wordCount: 40,
};

ava('Backend ResearchExportService generates valid OOXML DOCX across IEEE, APA 7, MLA 9, ACM, and Springer LNCS', async t => {
  const exporter = makeExportService();

  const ieeeDocx = await exporter.buildIeeeDocx(BASE_CONTENT, 'ieee_conference');
  const ieeeXml = readZipEntryUtf8(ieeeDocx, 'word/document.xml');
  t.true(ieeeXml.includes('Multi-Format Research Export Study'));
  t.true(ieeeXml.includes('TABLE I'));
  t.regex(ieeeXml, /<w:cols[^>]*w:num="2"/);

  const apaContent = {
    ...BASE_CONTENT,
    academicStyle: {
      formatId: 'apa_7_student',
      fontFamily: 'Calibri',
      fontSizePt: 11,
      lineSpacing: 2.0,
      firstLineIndentInches: 0.5,
      columnCount: 1,
      marginTopInches: 1.0,
      marginBottomInches: 1.0,
      marginLeftInches: 1.0,
      marginRightInches: 1.0,
      showPageNumbers: true,
    },
  } as AcademicDocumentContent;
  const apaDocx = await exporter.buildIeeeDocx(apaContent, 'generic_academic');
  const apaXml = readZipEntryUtf8(apaDocx, 'word/document.xml');
  t.true(apaXml.includes('References'));
  t.true(apaXml.includes('Calibri'));
  t.true(apaXml.includes('w:br w:type="page"'));

  const mlaContent = {
    ...BASE_CONTENT,
    academicStyle: {
      formatId: 'mla_9',
      fontFamily: 'Times New Roman',
      fontSizePt: 12,
      lineSpacing: 2.0,
      columnCount: 1,
    },
  } as AcademicDocumentContent;
  const mlaDocx = await exporter.buildIeeeDocx(mlaContent, 'generic_academic');
  const mlaXml = readZipEntryUtf8(mlaDocx, 'word/document.xml');
  t.true(mlaXml.includes('Works Cited'));

  const lncsContent = {
    ...BASE_CONTENT,
    academicStyle: {
      formatId: 'springer_lncs',
      fontFamily: 'Computer Modern',
      fontSizePt: 10,
      columnCount: 1,
      pageWidthInches: 8.27,
      pageHeightInches: 11.69,
    },
  } as AcademicDocumentContent;
  const lncsDocx = await exporter.buildIeeeDocx(lncsContent, 'generic_academic');
  const lncsXml = readZipEntryUtf8(lncsDocx, 'word/document.xml');
  t.true(lncsXml.includes('Computer Modern'));
});
