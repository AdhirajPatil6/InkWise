import { Injectable, Logger, Optional } from '@nestjs/common';
import { z } from 'zod';

import { BadRequest, NotFound } from '../../../base';
import { PermissionAccess } from '../../../core/permission';
import { Models } from '../../../models';
import { CapabilityRuntime } from '../../copilot/runtime/capability-runtime';
import { WritingDnaMiddlewareService } from '../../writing-dna';

const UpsertLitEntrySchema = z.object({
  workspaceId: z.string().min(1),
  projectId: z.string().min(1),
  paperId: z.string().min(1),
  objective: z.string().max(5000).nullable().optional(),
  methodology: z.string().max(5000).nullable().optional(),
  findings: z.string().max(5000).nullable().optional(),
  limitations: z.string().max(5000).nullable().optional(),
  futureScope: z.string().max(5000).nullable().optional(),
  userNotes: z.string().max(10000).nullable().optional(),
  aiExtracted: z.boolean().optional(),
});

@Injectable()
export class LiteratureReviewService {
  private readonly logger = new Logger(LiteratureReviewService.name);

  constructor(
    private readonly models: Models,
    private readonly ac: PermissionAccess,
    @Optional() private readonly runtime?: CapabilityRuntime,
    @Optional() private readonly writingDna?: WritingDnaMiddlewareService
  ) {}

  async listEntries(userId: string, workspaceId: string, projectId?: string) {
    await this.ac.user(userId).workspace(workspaceId).assert('Workspace.Read');
    const [entries, papers] = await Promise.all([
      this.models.research.listLiteratureReviewEntries(workspaceId, projectId),
      this.models.research.listPapers(workspaceId, {}),
    ]);
    const paperMap = new Map(papers.map(p => [p.id, p]));
    return entries.map(entry => {
      const paper = paperMap.get(entry.paperId);
      return {
        ...entry,
        paperTitle: paper?.title ?? 'Unknown Paper',
        paperYear: paper?.publicationYear ?? null,
        paperAuthors: Array.isArray(paper?.authors) ? paper.authors : [],
        paperVenue: paper?.publication ?? null,
        paperDoi: paper?.doi ?? null,
      };
    });
  }

  async upsertEntry(
    userId: string,
    input: z.input<typeof UpsertLitEntrySchema>
  ) {
    const parsed = UpsertLitEntrySchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequest(parsed.error.message);
    }
    const data = parsed.data;
    await this.ac
      .user(userId)
      .workspace(data.workspaceId)
      .assert('Workspace.CreateDoc');

    const paper = await this.models.research.getPaper(
      data.workspaceId,
      data.paperId
    );
    if (!paper) {
      throw new NotFound(`Research paper ${data.paperId} not found`);
    }

    const saved = await this.models.research.upsertLiteratureReviewEntry({
      workspaceId: data.workspaceId,
      projectId: data.projectId,
      paperId: data.paperId,
      objective: data.objective ?? null,
      methodology: data.methodology ?? null,
      findings: data.findings ?? null,
      limitations: data.limitations ?? null,
      futureScope: data.futureScope ?? null,
      userNotes: data.userNotes ?? null,
      aiExtracted: data.aiExtracted ?? false,
    });

    return {
      ...saved,
      paperTitle: paper.title,
      paperYear: paper.publicationYear,
      paperAuthors: Array.isArray(paper.authors) ? paper.authors : [],
      paperVenue: paper.publication,
      paperDoi: paper.doi,
    };
  }

  async deleteEntry(userId: string, workspaceId: string, id: string) {
    await this.ac
      .user(userId)
      .workspace(workspaceId)
      .assert('Workspace.Delete');
    return await this.models.research.deleteLiteratureReviewEntry(
      workspaceId,
      id
    );
  }

  async extractPaperToEntry(params: {
    userId: string;
    workspaceId: string;
    projectId: string;
    paperId: string;
  }) {
    await this.ac
      .user(params.userId)
      .workspace(params.workspaceId)
      .assert('Workspace.CreateDoc');

    const paper = await this.models.research.getPaper(
      params.workspaceId,
      params.paperId
    );
    if (!paper) {
      throw new NotFound(`Paper ${params.paperId} not found`);
    }

    const sourceBody = [
      paper.abstract ? `Abstract:\n${paper.abstract}` : '',
      paper.extractedText
        ? `Paper Content:\n${paper.extractedText.slice(0, 9000)}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    let extracted = {
      objective: paper.abstract ? paper.abstract.slice(0, 260) : null,
      methodology: null as string | null,
      findings: null as string | null,
      limitations: null as string | null,
      futureScope: null as string | null,
    };

    if (this.runtime && sourceBody.trim()) {
      try {
        const raw = await this.runtime.text(
          {},
          [
            {
              role: 'system',
              content:
                'Extract structured research paper metadata ONLY from the provided text. Never fabricate results. Return strict JSON with keys: objective, methodology, findings, limitations, futureScope (each string or null if not stated in text).',
            },
            {
              role: 'user',
              content: `Title: ${paper.title}\n\n${sourceBody}`,
            },
          ],
          {
            temperature: 0.15,
            user: params.userId,
            workspace: params.workspaceId,
            featureKind: 'action',
            quotaBackedRoutesAllowed: true,
          }
        );
        const cleaned = (raw ?? '')
          .trim()
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/```\s*$/, '')
          .trim();
        const parsed = JSON.parse(cleaned);
        if (parsed && typeof parsed === 'object') {
          extracted = {
            objective: parsed.objective ?? extracted.objective,
            methodology: parsed.methodology ?? null,
            findings: parsed.findings ?? null,
            limitations: parsed.limitations ?? null,
            futureScope: parsed.futureScope ?? null,
          };
        }
      } catch (err) {
        this.logger.warn(
          `AI extraction fallback for paper ${paper.id}: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    }

    return await this.upsertEntry(params.userId, {
      workspaceId: params.workspaceId,
      projectId: params.projectId,
      paperId: paper.id,
      ...extracted,
      aiExtracted: true,
    });
  }

  /**
   * Compares multiple literature review rows: similarities, differences, research gaps,
   * outline, and source-grounded literature review draft.
   */
  async synthesizeLiteratureReview(params: {
    userId: string;
    workspaceId: string;
    projectId: string;
    entryIds?: string[];
    topic?: string;
  }) {
    await this.ac
      .user(params.userId)
      .workspace(params.workspaceId)
      .assert('Workspace.Read');

    const [allEntries, papers, refs] = await Promise.all([
      this.models.research.listLiteratureReviewEntries(
        params.workspaceId,
        params.projectId
      ),
      this.models.research.listPapers(params.workspaceId, {}),
      this.models.research.listReferences(params.workspaceId, params.projectId),
    ]);

    const entryIdFilter = params.entryIds;
    const selected = entryIdFilter?.length
      ? allEntries.filter(e => entryIdFilter.includes(e.id))
      : allEntries;

    if (selected.length === 0) {
      throw new BadRequest(
        'Select or add at least one paper to the Literature Review table before synthesizing.'
      );
    }

    const paperMap = new Map(papers.map(p => [p.id, p]));
    const refByPaperId = new Map(
      refs.flatMap(r => (r.paperId ? [[r.paperId, r] as const] : []))
    );

    const rowsSummary = selected.map((e, idx) => {
      const paper = paperMap.get(e.paperId);
      const ref = refByPaperId.get(e.paperId);
      const citeTag = ref ? `[@${ref.citeKey}]` : `[Paper ${idx + 1}]`;
      return {
        citeTag,
        title: paper?.title ?? e.paperId,
        year: paper?.publicationYear,
        objective: e.objective || 'Not extracted',
        methodology: e.methodology || 'Not extracted',
        findings: e.findings || 'Not extracted',
        limitations: e.limitations || 'Not extracted',
      };
    });

    if (this.runtime) {
      try {
        const baseSystem =
          'You are an academic Literature Review Synthesizer. Compare ONLY the provided papers. Always cite papers using their exact citeTag (e.g. [@smith2024]). Distinguish clearly between verified paper facts and AI synthesis. Return valid JSON with keys: "similarities" (string[]), "differences" (string[]), "researchGaps" (string[]), "outline" (string[]), "draftMarkdown" (string).';
        const personalized = this.writingDna
          ? await this.writingDna.personalizeSystemPrompt(baseSystem, {
              userId: params.userId,
              workspaceId: params.workspaceId,
              taskType: 'canvas_grounded',
              featureKey: 'canvasAi',
              contextHint: 'academic_writing',
              hasCanvasContext: true,
            })
          : { systemPrompt: baseSystem };
        const raw = await this.runtime.text(
          {},
          [
            {
              role: 'system',
              content: personalized.systemPrompt,
            },
            {
              role: 'user',
              content: `Topic: ${params.topic || 'Comparative Literature Review'}\n\nPapers:\n${JSON.stringify(rowsSummary, null, 2)}`,
            },
          ],
          {
            temperature: 0.25,
            user: params.userId,
            workspace: params.workspaceId,
            featureKind: 'action',
            quotaBackedRoutesAllowed: true,
          }
        );
        const cleaned = (raw ?? '')
          .trim()
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/```\s*$/, '')
          .trim();
        const parsed = JSON.parse(cleaned);
        if (parsed && typeof parsed === 'object') {
          return {
            similarities: Array.isArray(parsed.similarities)
              ? parsed.similarities.map(String)
              : [],
            differences: Array.isArray(parsed.differences)
              ? parsed.differences.map(String)
              : [],
            researchGaps: Array.isArray(parsed.researchGaps)
              ? parsed.researchGaps.map(String)
              : [],
            outline: Array.isArray(parsed.outline)
              ? parsed.outline.map(String)
              : [],
            draftMarkdown:
              typeof parsed.draftMarkdown === 'string'
                ? parsed.draftMarkdown
                : '',
            sourceCount: rowsSummary.length,
          };
        }
      } catch (err) {
        this.logger.warn(
          `Literature synthesis fallback used: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    }

    // Deterministic verified comparison summary when AI offline
    return {
      similarities: [
        `Reviewed ${rowsSummary.length} papers comparing objectives and empirical methodologies.`,
      ],
      differences: rowsSummary.map(
        r => `${r.citeTag} ${r.title}: Methodology — ${r.methodology}`
      ),
      researchGaps: rowsSummary
        .filter(r => r.limitations !== 'Not extracted')
        .map(r => `Reported limitation in ${r.citeTag}: ${r.limitations}`),
      outline: [
        'I. Review Scope & Included Studies',
        'II. Methodological Taxonomy & Comparative Findings',
        'III. Open Limitations & Research Gaps',
      ],
      draftMarkdown: [
        `## Literature Review Synthesis${params.topic ? `: ${params.topic}` : ''}`,
        ...rowsSummary.map(
          r =>
            `- **${r.title}** ${r.citeTag}: Objective: ${r.objective}. Methodology: ${r.methodology}. Findings: ${r.findings}. Limitations: ${r.limitations}.`
        ),
      ].join('\n\n'),
      sourceCount: rowsSummary.length,
    };
  }
}
