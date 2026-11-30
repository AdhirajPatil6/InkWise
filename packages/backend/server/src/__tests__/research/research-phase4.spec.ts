import { randomUUID } from 'node:crypto';

import { PrismaClient } from '@prisma/client';
import ava, { TestFn } from 'ava';

import { Models } from '../../models';
import { ResearchModule } from '../../plugins/research';
import { ResearchAiService } from '../../plugins/research/services/research-ai.service';
import { ResearchDocumentService } from '../../plugins/research/services/research-document.service';
import { ResearchLibraryService } from '../../plugins/research/services/research-library.service';
import { ResearchProjectService } from '../../plugins/research/services/research-project.service';
import { createModule, type TestingModule } from '../create-module';

interface Ctx {
  module: TestingModule;
  prisma: PrismaClient;
  models: Models;
  aiService: ResearchAiService;
  libraryService: ResearchLibraryService;
  projectService: ResearchProjectService;
  docService: ResearchDocumentService;
  ownerId: string;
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
    email: `research-p4-${randomUUID()}@inkwise.test`,
    name: 'Phase 4 Researcher',
  });
  const workspace = await models.workspace.create(owner.id);

  t.context = {
    module,
    prisma,
    models,
    aiService: module.get(ResearchAiService),
    libraryService: module.get(ResearchLibraryService),
    projectService: module.get(ResearchProjectService),
    docService: module.get(ResearchDocumentService),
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

test('Phase 4: All 5 AI Assistant modes & structured 9-field Paper Analysis persist provenance cleanly', async t => {
  const { aiService, libraryService, projectService, docService, ownerId, workspaceId } =
    t.context;

  const project = await projectService.createProject(ownerId, {
    workspaceId,
    title: 'Neuro-Symbolic Theorem Proving',
    objectives: ['Measure proof step accuracy against Lean 4 kernels'],
    researchQuestions: ['RQ1: Does premise selection reduce search depth?'],
  });

  const paper = await libraryService.createPaper(ownerId, {
    workspaceId,
    projectId: project.id,
    title: 'Neural Premise Selection for Formal Verification',
    authors: ['J. Wang', 'R. Singh'],
    publicationYear: 2025,
    publication: 'ICLR',
    doi: '10.1234/iclr.2025.999',
    abstract:
      'We evaluate dual-encoder premise retrieval on Mathlib achieving 68.4% pass@32 across formal theorems, noting GPU memory limits on long proof states.',
  });

  const doc = await docService.createDocument(ownerId, {
    workspaceId,
    projectId: project.id,
    title: 'Premise Selection Survey',
    templateType: 'ieee_conference',
  });

  // Mode 4: Structured Paper Analysis persists directly onto paper.aiAnalysis
  const mode4 = await aiService.askResearchAssistant({
    userId: ownerId,
    workspaceId,
    mode: 'paper_analysis',
    prompt: 'Analyze uploaded paper',
    projectId: project.id,
    paperId: paper.id,
  });
  t.is(mode4.mode, 'paper_analysis');
  t.truthy(mode4.paperAnalysis);
  t.truthy(mode4.paperAnalysis!.researchProblem);
  t.true(mode4.verifiedSources.some(s => s.title === paper.title));

  const persisted = await libraryService.getPaper(ownerId, workspaceId, paper.id);
  t.truthy(persisted.aiAnalysis);
  t.truthy((persisted.aiAnalysis as any).proposedMethodology);

  // Modes 1, 2, 3, 5 verify contextual grounding & source separation
  for (const mode of [
    'research_assistant',
    'literature_review',
    'academic_writing',
    'citation_assistant',
  ] as const) {
    const res = await aiService.askResearchAssistant({
      userId: ownerId,
      workspaceId,
      mode,
      prompt: `Evaluate ${paper.title}`,
      projectId: project.id,
      paperId: paper.id,
      documentId: doc.id,
    });
    t.is(res.mode, mode);
    t.true(res.verifiedSources.length > 0);
    t.truthy(res.answer);
    t.true(Array.isArray(res.aiSuggestions));
  }
});
