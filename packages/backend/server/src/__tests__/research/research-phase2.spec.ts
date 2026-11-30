import { randomUUID } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';

import { PrismaClient } from '@prisma/client';
import ava, { TestFn } from 'ava';

import { Models } from '../../models';
import { ResearchModule } from '../../plugins/research';
import { IeeeFormattingService } from '../../plugins/research/services/ieee-formatting.service';
import { ResearchAiService } from '../../plugins/research/services/research-ai.service';
import { ResearchDocumentService } from '../../plugins/research/services/research-document.service';
import { ResearchExportService } from '../../plugins/research/services/research-export.service';
import { createModule, type TestingModule } from '../create-module';

interface Ctx {
  module: TestingModule;
  prisma: PrismaClient;
  models: Models;
  docService: ResearchDocumentService;
  exportService: ResearchExportService;
  ieeeService: IeeeFormattingService;
  aiService: ResearchAiService;
  ownerId: string;
  workspaceId: string;
}

const test = ava as TestFn<Ctx>;

/**
 * Lightweight local ZIP reader using Node zlib so tests validate real OOXML structure inside .docx exports.
 */
function readZipEntryUtf8(zipBuffer: Buffer, entryName: string): string {
  // Find End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  for (let i = zipBuffer.length - 22; i >= 0; i--) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid ZIP buffer: EOCD signature not found');
  }

  const centralDirOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  let pos = centralDirOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (zipBuffer.readUInt32LE(pos) !== 0x02014b50) break;
    const compressionMethod = zipBuffer.readUInt16LE(pos + 10);
    const compressedSize = zipBuffer.readUInt32LE(pos + 20);
    const fileNameLen = zipBuffer.readUInt16LE(pos + 28);
    const extraLen = zipBuffer.readUInt16LE(pos + 30);
    const commentLen = zipBuffer.readUInt16LE(pos + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(pos + 42);
    const name = zipBuffer
      .subarray(pos + 46, pos + 46 + fileNameLen)
      .toString('utf8');

    if (name === entryName) {
      const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const compressed = zipBuffer.subarray(
        dataStart,
        dataStart + compressedSize
      );
      if (compressionMethod === 0) {
        return compressed.toString('utf8');
      }
      if (compressionMethod === 8) {
        return inflateRawSync(compressed).toString('utf8');
      }
      throw new Error(`Unsupported ZIP compression: ${compressionMethod}`);
    }

    pos += 46 + fileNameLen + extraLen + commentLen;
  }

  throw new Error(`Entry ${entryName} not found in DOCX archive`);
}

test.before(async t => {
  const module = await createModule({
    imports: [ResearchModule],
  });
  const prisma = module.get(PrismaClient);
  const models = module.get(Models);

  const owner = await models.user.create({
    email: `research-p2-${randomUUID()}@inkwise.test`,
    name: 'Phase 2 Researcher',
  });
  const workspace = await models.workspace.create(owner.id);

  t.context = {
    module,
    prisma,
    models,
    docService: module.get(ResearchDocumentService),
    exportService: module.get(ResearchExportService),
    ieeeService: module.get(IeeeFormattingService),
    aiService: module.get(ResearchAiService),
    ownerId: owner.id,
    workspaceId: workspace.id,
  };
});

test.after.always(async t => {
  if (!t.context?.prisma) return;
  const { prisma, workspaceId, ownerId, module } = t.context;
  await prisma.workspace
    .deleteMany({ where: { id: workspaceId } })
    .catch(() => undefined);
  await prisma.user
    .deleteMany({ where: { id: ownerId } })
    .catch(() => undefined);
  await module.close();
});

test('Phase 2: All 6 academic templates initialize valid structured manuscripts', async t => {
  const { docService, ownerId, workspaceId } = t.context;
  const templates = [
    'ieee_conference',
    'ieee_journal',
    'generic_academic',
    'literature_review',
    'research_proposal',
    'thesis_chapter',
  ] as const;

  for (const templateType of templates) {
    const created = await docService.createDocument(ownerId, {
      workspaceId,
      title: `Paper (${templateType})`,
      templateType,
    });
    t.is(created.templateType, templateType);
    const sc = created.structuredContent as any;
    t.is(sc.title, `Paper (${templateType})`);
    t.true(Array.isArray(sc.sections) && sc.sections.length >= 5);
  }
});

test('Phase 2: Format as IEEE preserves content, never invents missing metadata, and supports Undo', async t => {
  const { docService, ieeeService, ownerId, workspaceId } = t.context;

  const rawPasted = `
Title: Machine Learning in Healthcare

Introduction:
Machine learning models improve diagnostic triage accuracy in radiology workflows.

Methodology:
We evaluate calibrated gradient boosted trees and vision transformers across five cohorts.

Results and Discussion:
Calibration error dropped by 34% without reducing sensitivity.
  `.trim();

  const preview = ieeeService.formatAsIeee(rawPasted, 'ieee_conference');
  t.is(preview.structuredContent.title, 'Machine Learning in Healthcare');
  // Strict constraint: NEVER invent authors/emails/DOIs/references!
  t.deepEqual(preview.structuredContent.authors, []);
  t.deepEqual(preview.structuredContent.references, []);
  t.true(preview.missingFields.includes('Authors / Affiliations / Emails'));
  t.true(preview.missingSections.includes('Abstract'));
  t.true(preview.missingSections.includes('Related Work'));
  t.true(preview.missingSections.includes('References'));
  t.true(preview.requiresConfirmation);
  // Preserves original prose verbatim
  t.regex(
    preview.structuredContent.sections[0].body,
    /diagnostic triage accuracy/
  );
  t.regex(preview.typstSource, /#columns\(2, gutter: 0\.25in\)/);

  const doc = await docService.createDocument(ownerId, {
    workspaceId,
    title: 'Original Unformatted Draft',
    templateType: 'generic_academic',
  });

  const applied = await docService.applyFormatAsIeee({
    userId: ownerId,
    workspaceId,
    documentId: doc.id,
    structuredContent: preview.structuredContent,
    templateType: 'ieee_conference',
  });
  t.is(applied.title, 'Machine Learning in Healthcare');
  t.is(applied.templateType, 'ieee_conference');
  t.is((applied.structuredContent as any).undoHistory.length, 1);

  const undone = await docService.undoFormatting(ownerId, workspaceId, doc.id);
  t.is(undone.title, 'Original Unformatted Draft');
  t.is(undone.templateType, 'generic_academic');
  t.is((undone.structuredContent as any).undoHistory.length, 0);
});

test('Phase 2: Official 2-column IEEE DOCX, LaTeX, Typst, and Markdown exports are structurally valid', async t => {
  const { docService, exportService, ownerId, workspaceId } = t.context;

  const doc = await docService.createDocument(ownerId, {
    workspaceId,
    title: 'Sparse Kernel Routing in Edge Systems',
    templateType: 'ieee_conference',
    structuredContent: {
      title: 'Sparse Kernel Routing in Edge Systems',
      authors: [
        {
          name: 'A. Sharma',
          affiliation: 'Dept. of Computer Science, Institute of Tech',
          email: 'a.sharma@inst.edu',
        },
      ],
      abstract:
        'We present a deterministic routing kernel achieving 1.9x throughput under bounded tail latency.',
      indexTerms: ['Edge Computing', 'Routing', 'Latency'],
      sections: [
        {
          id: 's1',
          heading: 'Introduction',
          level: 1,
          body: 'Edge clusters must balance tail latency and power envelopes.',
        },
        {
          id: 's2',
          heading: 'Proposed Architecture',
          level: 2,
          body: 'Each scheduler partitions ring buffers across deterministic lanes.',
        },
      ],
      figures: [
        {
          id: 'f1',
          number: 1,
          caption: 'End-to-end throughput scaling across cluster sizes.',
        },
      ],
      tables: [
        {
          id: 't1',
          number: 1,
          caption: 'Latency Comparison',
          headers: ['Method', 'P99 (ms)'],
          rows: [['Baseline', '14.2'], ['Ours', '7.4']],
        },
      ],
      equations: [{ id: 'e1', number: 1, latex: 'L_{p99} <= B / R' }],
      acknowledgment: 'Supported by Lab Grant 42.',
      references: [
        '[1] B. Researcher, "Deterministic Packet Queues," IEEE Trans. Netw., 2025.',
      ],
      wordCount: 80,
    },
  });

  // 1. Validate DOCX OOXML output has US Letter + IEEE margins + 2 columns + IEEE content
  const docxExp = await exportService.exportDocument({
    userId: ownerId,
    workspaceId,
    documentId: doc.id,
    format: 'docx',
  });
  t.is(docxExp.buffer.subarray(0, 2).toString('ascii'), 'PK');
  const documentXml = readZipEntryUtf8(docxExp.buffer, 'word/document.xml');
  t.regex(documentXml, /<w:cols[^>]*w:num="2"/);
  t.regex(documentXml, /w:w="12240"[^>]*w:h="15840"/);
  t.regex(documentXml, /w:top="1080"/);
  t.regex(documentXml, /w:bottom="1440"/);
  t.regex(documentXml, /w:left="900"/);
  t.regex(documentXml, /Abstract—/);
  t.regex(documentXml, /I\. INTRODUCTION/);
  t.regex(documentXml, /TABLE I/);
  t.regex(documentXml, /Fig\. 1\./);

  // 2. Validate official LaTeX IEEEtran export
  const texExp = await exportService.exportDocument({
    userId: ownerId,
    workspaceId,
    documentId: doc.id,
    format: 'tex',
  });
  const tex = texExp.buffer.toString('utf8');
  t.regex(tex, /\\documentclass\[conference\]\{IEEEtran\}/);
  t.regex(tex, /\\begin\{IEEEkeywords\}/);
  t.regex(tex, /\\begin\{thebibliography\}/);

  // 3. Validate Typst & Markdown exports
  const typExp = await exportService.exportDocument({
    userId: ownerId,
    workspaceId,
    documentId: doc.id,
    format: 'typ',
  });
  t.regex(typExp.buffer.toString('utf8'), /#columns\(2, gutter: 0\.25in\)/);

  const mdExp = await exportService.exportDocument({
    userId: ownerId,
    workspaceId,
    documentId: doc.id,
    format: 'md',
  });
  t.regex(mdExp.buffer.toString('utf8'), /^# Sparse Kernel Routing/);
});

test('Phase 2: Non-destructive writing assistance contract never mutates source document', async t => {
  const { aiService, ownerId, workspaceId } = t.context;
  const result = await aiService.runWritingAssistance({
    userId: ownerId,
    workspaceId,
    action: 'improve_tone',
    text: 'This model works pretty good on lots of scans.',
  });
  t.is(result.originalText, 'This model works pretty good on lots of scans.');
  t.truthy(result.suggestedText);
  t.true(result.disclaimer.length > 0);
});
