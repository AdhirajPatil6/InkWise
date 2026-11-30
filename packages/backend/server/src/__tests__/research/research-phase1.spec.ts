import { randomUUID } from 'node:crypto';

import { PrismaClient } from '@prisma/client';
import ava, { TestFn } from 'ava';

import { Models } from '../../models';
import { ResearchModule } from '../../plugins/research';
import { ResearchAiService } from '../../plugins/research/services/research-ai.service';
import { ResearchAnnotationService } from '../../plugins/research/services/research-annotation.service';
import { ResearchLibraryService } from '../../plugins/research/services/research-library.service';
import { ResearchProjectService } from '../../plugins/research/services/research-project.service';
import { createModule, type TestingModule } from '../create-module';

const MIN_PDF = Buffer.from(
  `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length 64 >> stream
BT /F1 16 Tf 72 720 Td (InkWise Neural Attention Paper Test) Tj ET
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000241 00000 n 
0000000355 00000 n 
trailer << /Size 6 /Root 1 0 R >>
startxref
423
%%EOF`,
  'utf8'
);

interface Ctx {
  module: TestingModule;
  prisma: PrismaClient;
  models: Models;
  projectService: ResearchProjectService;
  libraryService: ResearchLibraryService;
  annotationService: ResearchAnnotationService;
  aiService: ResearchAiService;
  ownerId: string;
  outsiderId: string;
  workspaceId: string;
}

const test = ava as TestFn<Ctx>;

test.before(async t => {
  const module = await createModule({
    imports: [ResearchModule],
  });
  const prisma = module.get(PrismaClient);
  const models = module.get(Models);

  const owner = await models.user.create({
    email: `research-owner-${randomUUID()}@inkwise.test`,
    name: 'Research Owner',
  });
  const outsider = await models.user.create({
    email: `research-outsider-${randomUUID()}@inkwise.test`,
    name: 'Research Outsider',
  });
  const workspace = await models.workspace.create(owner.id);

  t.context = {
    module,
    prisma,
    models,
    projectService: module.get(ResearchProjectService),
    libraryService: module.get(ResearchLibraryService),
    annotationService: module.get(ResearchAnnotationService),
    aiService: module.get(ResearchAiService),
    ownerId: owner.id,
    outsiderId: outsider.id,
    workspaceId: workspace.id,
  };
});

test.after.always(async t => {
  if (!t.context?.prisma) return;
  const { prisma, workspaceId, ownerId, outsiderId, module } = t.context;
  await prisma.workspace
    .deleteMany({ where: { id: workspaceId } })
    .catch(() => undefined);
  await prisma.user
    .deleteMany({ where: { id: { in: [ownerId, outsiderId] } } })
    .catch(() => undefined);
  await module.close();
});

test('Phase 1: Research Workspace profile & Project CRUD lifecycle', async t => {
  const { projectService, ownerId, outsiderId, workspaceId } = t.context;

  const initialProfile = await projectService.getWorkspaceProfile(
    ownerId,
    workspaceId
  );
  t.is(initialProfile, null);

  const enabled = await projectService.enableResearchWorkspace(
    ownerId,
    workspaceId,
    'research_lab',
    { defaultCitationStyle: 'ieee' }
  );
  t.is(enabled.workspaceId, workspaceId);
  t.is(enabled.kind, 'research_lab');

  const project = await projectService.createProject(ownerId, {
    workspaceId,
    title: 'Sparse Attention Benchmarks',
    description: 'Long-context clinical NLP evaluation',
    objectives: ['Survey 2024-2026 baselines', 'Run ablation benchmarks'],
    researchQuestions: ['RQ1: Memory scaling under 32k context?'],
    timeline: [{ phase: 'Literature Review', targetDate: '2026-12-20' }],
  });
  t.truthy(project.id);
  t.is(project.status, 'active');

  await t.throwsAsync(() =>
    projectService.getProject(outsiderId, workspaceId, project.id)
  );

  const updated = await projectService.updateProject(ownerId, {
    workspaceId,
    id: project.id,
    status: 'completed',
  });
  t.is(updated.status, 'completed');

  const summary = await projectService.getDashboardSummary(
    ownerId,
    workspaceId
  );
  t.is(summary.profile?.kind, 'research_lab');
});

test('Phase 1: Research Library PDF upload validation, storage, filters & Annotations', async t => {
  const {
    projectService,
    libraryService,
    annotationService,
    aiService,
    ownerId,
    outsiderId,
    workspaceId,
  } = t.context;

  const project = await projectService.createProject(ownerId, {
    workspaceId,
    title: 'Paper Reader E2E Project',
  });

  await t.throwsAsync(
    () =>
      libraryService.uploadPaperPdf({
        userId: ownerId,
        workspaceId,
        fileName: 'fake.pdf',
        buffer: Buffer.from('NOT_A_REAL_PDF_FILE'),
      }),
    { message: /valid PDF/i }
  );

  const uploaded = await libraryService.uploadPaperPdf({
    userId: ownerId,
    workspaceId,
    projectId: project.id,
    fileName: 'attention-study.pdf',
    title: 'InkWise Attention Study',
    collectionName: 'Core Baselines',
    tags: ['attention', 'transformers'],
    buffer: MIN_PDF,
  });

  t.truthy(uploaded.id);
  t.truthy(uploaded.pdfBlobKey);
  t.is(uploaded.collectionName, 'Core Baselines');

  const filtered = await libraryService.listPapers(ownerId, workspaceId, {
    collectionName: 'Core Baselines',
    topic: 'attention',
  });
  t.true(filtered.some(p => p.id === uploaded.id));

  const streamResult = await libraryService.getPaperPdfStream(
    ownerId,
    workspaceId,
    uploaded.id
  );
  t.is(streamResult.paper.id, uploaded.id);
  streamResult.blob.body?.destroy();

  const updatedPaper = await libraryService.updatePaper(ownerId, {
    workspaceId,
    id: uploaded.id,
    readingStatus: 'important',
    isFavorite: true,
  });
  t.is(updatedPaper.readingStatus, 'important');
  t.true(updatedPaper.isFavorite);

  const favOnly = await libraryService.listPapers(ownerId, workspaceId, {
    isFavorite: true,
    readingStatus: 'important',
  });
  t.is(favOnly.length, 1);

  const ann = await annotationService.createAnnotation(ownerId, {
    workspaceId,
    paperId: uploaded.id,
    type: 'highlight',
    pageNumber: 1,
    rects: [{ x: 0.1, y: 0.2, width: 0.4, height: 0.03 }],
    selectedText: 'InkWise Neural Attention Paper Test',
    color: '#facc15',
    commentText: 'Key benchmark definition',
  });
  t.is(ann.pageNumber, 1);

  const listAnns = await annotationService.listAnnotations(
    ownerId,
    workspaceId,
    uploaded.id
  );
  t.is(listAnns.length, 1);

  await t.throwsAsync(() =>
    annotationService.listAnnotations(outsiderId, workspaceId, uploaded.id)
  );

  const aiResp = await aiService.runReaderAction({
    userId: ownerId,
    workspaceId,
    paperId: uploaded.id,
    action: 'explain_paragraph',
    selectedText: 'InkWise Neural Attention Paper Test',
    pageNumber: 1,
  });
  t.is(aiResp.paperId, uploaded.id);
  t.true(aiResp.verifiedFromSource.length > 0);
  t.truthy(aiResp.aiAnalysis);

  const deleted = await annotationService.deleteAnnotation(
    ownerId,
    workspaceId,
    ann.id
  );
  t.true(deleted);
});
