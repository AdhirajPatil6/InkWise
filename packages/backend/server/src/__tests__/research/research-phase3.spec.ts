import { randomUUID } from 'node:crypto';

import { PrismaClient } from '@prisma/client';
import ava, { TestFn } from 'ava';

import { Models } from '../../models';
import { ResearchModule } from '../../plugins/research';
import { CitationService } from '../../plugins/research/services/citation.service';
import { LiteratureReviewService } from '../../plugins/research/services/literature-review.service';
import { ResearchLibraryService } from '../../plugins/research/services/research-library.service';
import { ResearchProjectService } from '../../plugins/research/services/research-project.service';
import { createModule, type TestingModule } from '../create-module';

interface Ctx {
  module: TestingModule;
  prisma: PrismaClient;
  models: Models;
  citationService: CitationService;
  literatureService: LiteratureReviewService;
  libraryService: ResearchLibraryService;
  projectService: ResearchProjectService;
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
    email: `research-p3-${randomUUID()}@inkwise.test`,
    name: 'Phase 3 Researcher',
  });
  const workspace = await models.workspace.create(owner.id);

  t.context = {
    module,
    prisma,
    models,
    citationService: module.get(CitationService),
    literatureService: module.get(LiteratureReviewService),
    libraryService: module.get(ResearchLibraryService),
    projectService: module.get(ResearchProjectService),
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

test('Phase 3: BibTeX & RIS import, duplicate/missing-metadata audit & IEEE auto-renumbering', async t => {
  const { citationService, ownerId, workspaceId } = t.context;

  const bibtexSample = `
@inproceedings{vaswani2017attention,
  title = {Attention Is All You Need},
  author = {Ashish Vaswani and Noam Shazeer},
  booktitle = {NeurIPS},
  year = {2017},
  doi = {10.5555/3295222.3295349}
}
@article{he2016resnet,
  title = {Deep Residual Learning for Image Recognition},
  author = {Kaiming He and Xiangyu Zhang},
  journal = {CVPR},
  year = {2016}
}
`;

  const importedBib = await citationService.importBibtex({
    userId: ownerId,
    workspaceId,
    bibtex: bibtexSample,
  });
  t.is(importedBib.length, 2);

  const risSample = `
TY  - JOUR
TI  - Attention Is All You Need
AU  - Ashish Vaswani
PY  - 2017
DO  - 10.5555/3295222.3295349
ER  -

TY  - JOUR
TI  - Incomplete Draft Study
ER  -
`;
  const importedRis = await citationService.importRis({
    userId: ownerId,
    workspaceId,
    ris: risSample,
  });
  t.is(importedRis.length, 2);

  // Audit must catch duplicate DOI + missing authors/year/DOI
  const audit = await citationService.auditWorkspaceReferences(
    ownerId,
    workspaceId
  );
  t.true(audit.duplicateGroups.some(g => g.reason.includes('10.5555/3295222.3295349')));
  t.true(
    audit.missingMetadata.some(
      m => m.title === 'Incomplete Draft Study' && m.missingFields.includes('authors')
    )
  );

  // Order 1: he2016resnet cited first, vaswani2017attention cited second
  const docOrder1 =
    'Residual blocks enable deeper training [@he2016resnet], while attention helps [@vaswani2017attention] and see [@missing2026key].';
  const fmt1 = await citationService.formatDocumentCitations({
    userId: ownerId,
    workspaceId,
    text: docOrder1,
    style: 'ieee',
  });
  t.is(fmt1.citedOrder[0].citeKey, 'he2016resnet');
  t.is(fmt1.citedOrder[1].citeKey, 'vaswani2017attention');
  t.true(fmt1.renumberedText.includes('[1]'));
  t.true(fmt1.renumberedText.includes('[2]'));
  t.true(fmt1.missingCitationKeys.includes('missing2026key'));
  t.true(fmt1.uncitedReferences.length >= 1);

  // Reordered document: vaswani2017attention cited first -> IEEE numbers swap automatically!
  const docOrder2 =
    'Attention mechanisms [@vaswani2017attention] generalize residual networks [@he2016resnet].';
  const fmt2 = await citationService.formatDocumentCitations({
    userId: ownerId,
    workspaceId,
    text: docOrder2,
    style: 'ieee',
  });
  t.is(fmt2.citedOrder[0].citeKey, 'vaswani2017attention');
  t.is(fmt2.citedOrder[1].citeKey, 'he2016resnet');

  // Verify APA 7th formatting produces author-year output
  const fmtApa = await citationService.formatDocumentCitations({
    userId: ownerId,
    workspaceId,
    text: docOrder2,
    style: 'apa',
  });
  t.regex(fmtApa.renumberedText, /\(Vaswani, 2017\)/);
});

test('Phase 3: Literature Review matrix upsert, AI extraction, comparison & synthesis draft', async t => {
  const { projectService, libraryService, literatureService, ownerId, workspaceId } =
    t.context;

  const project = await projectService.createProject(ownerId, {
    workspaceId,
    title: 'Clinical Imaging Review',
  });

  const p1 = await libraryService.createPaper(ownerId, {
    workspaceId,
    projectId: project.id,
    title: 'Calibrated Vision Transformers for Radiology',
    authors: ['L. Chen', 'M. Patel'],
    publicationYear: 2025,
    publication: 'IEEE TMI',
    abstract:
      'We propose temperature-scaled ViTs improving ECE by 31% across multi-hospital X-ray cohorts.',
  });

  const p2 = await libraryService.createPaper(ownerId, {
    workspaceId,
    projectId: project.id,
    title: 'Federated DenseNet Baseline for ICU Triage',
    authors: ['K. Rao'],
    publicationYear: 2024,
    publication: 'MICCAI',
    abstract:
      'Evaluated federated CNN aggregation across 4 hospitals with heterogeneous label distributions.',
  });

  const e1 = await literatureService.upsertEntry(ownerId, {
    workspaceId,
    projectId: project.id,
    paperId: p1.id,
    objective: 'Calibrate multi-site radiology transformers',
    methodology: 'Post-hoc temperature scaling on ViT-B/16',
    findings: 'Reduced ECE by 31% across 5 external test sets',
    limitations: 'Single imaging modality (chest X-ray only)',
    futureScope: 'Extend to CT volumes',
  });
  t.is(e1.paperTitle, p1.title);

  const e2 = await literatureService.upsertEntry(ownerId, {
    workspaceId,
    projectId: project.id,
    paperId: p2.id,
    objective: 'Train privacy-preserving triage CNNs',
    methodology: 'FedAvg DenseNet-121',
    findings: 'Maintained AUROC 0.89 without centralizing patient scans',
    limitations: 'Non-IID client drift under small hospital cohorts',
    futureScope: 'Personalized client heads',
  });
  t.is(e2.paperYear, 2024);

  const list = await literatureService.listEntries(
    ownerId,
    workspaceId,
    project.id
  );
  t.is(list.length, 2);

  const synthesis = await literatureService.synthesizeLiteratureReview({
    userId: ownerId,
    workspaceId,
    projectId: project.id,
    entryIds: [e1.id, e2.id],
    topic: 'Multi-Site Clinical Imaging',
  });
  t.is(synthesis.sourceCount, 2);
  t.true(synthesis.differences.length > 0);
  t.true(synthesis.researchGaps.length > 0);
  t.truthy(synthesis.draftMarkdown);
});
