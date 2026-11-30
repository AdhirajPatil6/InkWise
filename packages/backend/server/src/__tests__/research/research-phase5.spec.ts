import { randomUUID } from 'node:crypto';

import { PrismaClient, WorkspaceMemberStatus } from '@prisma/client';
import ava, { TestFn } from 'ava';

import { WorkspaceRole } from '../../core/permission/types';
import { Models } from '../../models';
import { ResearchModule } from '../../plugins/research';
import { LiteratureReviewService } from '../../plugins/research/services/literature-review.service';
import { ResearchLibraryService } from '../../plugins/research/services/research-library.service';
import { ResearchProjectService } from '../../plugins/research/services/research-project.service';
import { ResearchTaskService } from '../../plugins/research/services/research-task.service';
import { createModule, type TestingModule } from '../create-module';

interface Ctx {
  module: TestingModule;
  prisma: PrismaClient;
  models: Models;
  taskService: ResearchTaskService;
  projectService: ResearchProjectService;
  libraryService: ResearchLibraryService;
  literatureService: LiteratureReviewService;
  ownerId: string;
  collaboratorId: string;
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
    email: `research-p5-owner-${randomUUID()}@inkwise.test`,
    name: 'Phase 5 Owner',
  });
  const collaborator = await models.user.create({
    email: `research-p5-collab-${randomUUID()}@inkwise.test`,
    name: 'Phase 5 Collaborator',
  });
  const outsider = await models.user.create({
    email: `research-p5-outsider-${randomUUID()}@inkwise.test`,
    name: 'Phase 5 Outsider',
  });
  const workspace = await models.workspace.create(owner.id);

  // Add accepted collaborator (Collaborator role) to test real multi-user workspace collaboration!
  await models.workspaceUser.set(
    workspace.id,
    collaborator.id,
    WorkspaceRole.Collaborator,
    { status: WorkspaceMemberStatus.Accepted }
  );

  t.context = {
    module,
    prisma,
    models,
    taskService: module.get(ResearchTaskService),
    projectService: module.get(ResearchProjectService),
    libraryService: module.get(ResearchLibraryService),
    literatureService: module.get(LiteratureReviewService),
    ownerId: owner.id,
    collaboratorId: collaborator.id,
    outsiderId: outsider.id,
    workspaceId: workspace.id,
  };
});

test.after.always(async t => {
  if (!t.context?.prisma) return;
  const { prisma, workspaceId, ownerId, collaboratorId, outsiderId, module } =
    t.context;
  await prisma.workspace
    .deleteMany({ where: { id: workspaceId } })
    .catch(() => undefined);
  await prisma.user
    .deleteMany({
      where: { id: { in: [ownerId, collaboratorId, outsiderId] } },
    })
    .catch(() => undefined);
  await module.close();
});

test('Phase 5: Tasks 7-category lifecycle, AI suggestions, Gap Analysis & Collaboration ACLs', async t => {
  const {
    taskService,
    projectService,
    libraryService,
    literatureService,
    ownerId,
    collaboratorId,
    outsiderId,
    workspaceId,
  } = t.context;

  const project = await projectService.createProject(ownerId, {
    workspaceId,
    title: 'Multimodal Diagnostic Reasoning',
    objectives: ['Benchmark cross-modal attention under sparse labels'],
  });

  // Collaborator can read project and create/update tasks; Outsider is blocked!
  const collabRead = await projectService.getProject(
    collaboratorId,
    workspaceId,
    project.id
  );
  t.is(collabRead.id, project.id);

  await t.throwsAsync(() =>
    taskService.listTasks(outsiderId, workspaceId, project.id)
  );

  const manualTask = await taskService.createTask(collaboratorId, {
    workspaceId,
    projectId: project.id,
    title: 'Prepare MIMIC-CXR evaluation split',
    category: 'data_collection',
    priority: 'high',
    milestone: 'Dataset Freeze',
    dueDate: '2026-12-15T00:00:00.000Z',
  });
  t.is(manualTask.category, 'data_collection');
  t.is(manualTask.priority, 'high');
  t.is(manualTask.status, 'todo');

  const updated = await taskService.updateTask(ownerId, {
    workspaceId,
    id: manualTask.id,
    status: 'done',
  });
  t.is(updated.status, 'done');

  const paper = await libraryService.createPaper(ownerId, {
    workspaceId,
    projectId: project.id,
    title: 'Zero-Shot Chest X-Ray Triage',
    keywords: ['radiology', 'zero-shot'],
    abstract: 'Clinical zero-shot classification study.',
  });
  await literatureService.upsertEntry(ownerId, {
    workspaceId,
    projectId: project.id,
    paperId: paper.id,
    limitations: 'No external pediatric ICU validation cohort.',
  });

  const suggested = await taskService.suggestTasksForProject(
    ownerId,
    workspaceId,
    project.id
  );
  t.true(suggested.length >= 1);
  t.true(suggested.every(s => s.aiSuggested));

  const gapsRes = await taskService.getGapAnalysisAndRecommendations({
    userId: collaboratorId,
    workspaceId,
    projectId: project.id,
  });
  t.true(gapsRes.gaps.some(g => g.includes('pediatric ICU')));
  t.true(gapsRes.underexploredThemes.includes('radiology'));
  t.true(Array.isArray(gapsRes.recommendations));
});
