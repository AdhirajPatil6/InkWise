import {
  analyzeResearchPaperMutation,
  type ApplyFormatAsIeeeInput,
  applyFormatAsIeeeMutation,
  askResearchAiMutation,
  auditResearchReferencesQuery,
  type CitationStyleType,
  type CreateResearchDocumentInput,
  createResearchDocumentMutation,
  type CreateResearchPaperAnnotationInput,
  createResearchPaperAnnotationMutation,
  type CreateResearchPaperInput,
  createResearchPaperMutation,
  type CreateResearchProjectInput,
  createResearchProjectMutation,
  type CreateResearchReferenceInput,
  createResearchReferenceMutation,
  type CreateResearchTaskInput,
  createResearchTaskMutation,
  deleteLiteratureReviewEntryMutation,
  deleteResearchDocumentMutation,
  deleteResearchPaperAnnotationMutation,
  deleteResearchPaperMutation,
  deleteResearchProjectMutation,
  deleteResearchReferenceMutation,
  deleteResearchTaskMutation,
  enableResearchWorkspaceMutation,
  extractPaperToLiteratureReviewMutation,
  formatDocumentCitationsMutation,
  getResearchDashboardQuery,
  getResearchDocumentQuery,
  getResearchPaperQuery,
  getResearchProjectQuery,
  getResearchWorkspaceProfileQuery,
  importResearchPaperByDoiMutation,
  importResearchPaperByUrlMutation,
  importResearchReferenceByDoiMutation,
  importResearchReferencesBibtexMutation,
  importResearchReferencesRisMutation,
  listLiteratureReviewEntriesQuery,
  listResearchDocumentsQuery,
  listResearchPaperAnnotationsQuery,
  listResearchPapersQuery,
  listResearchProjectsQuery,
  listResearchReferencesQuery,
  listResearchTasksQuery,
  markResearchPaperOpenedMutation,
  previewFormatAsIeeeMutation,
  researchGapAnalysisAndRecommendationsQuery,
  type ResearchPaperFilterInput,
  type ResearchProjectStatus,
  type ResearchTaskStatus,
  type ResearchTemplateType,
  suggestResearchTasksMutation,
  synthesizeLiteratureReviewMutation,
  undoResearchDocumentFormattingMutation,
  type UpdateResearchDocumentInput,
  updateResearchDocumentMutation,
  type UpdateResearchPaperAnnotationInput,
  updateResearchPaperAnnotationMutation,
  type UpdateResearchPaperInput,
  updateResearchPaperMutation,
  type UpdateResearchProjectInput,
  updateResearchProjectMutation,
  type UpdateResearchReferenceInput,
  updateResearchReferenceMutation,
  type UpdateResearchTaskInput,
  updateResearchTaskMutation,
  type UpsertLiteratureReviewEntryInput,
  upsertLiteratureReviewEntryMutation,
} from '@affine/graphql';
import { Text } from '@blocksuite/affine/store';
import { LiveData, Service } from '@toeverything/infra';

import type { WorkspaceServerService } from '../../cloud';
import type { DocsService } from '../../doc';
import type { WorkbenchService } from '../../workbench';
import type { WorkspaceService } from '../../workspace';
import {
  type AcademicDocumentContent,
  ARCHITECT_MAX_RAW_CHARS,
  type ArchitectAnalyzeResponse,
  type ArchitectDocument,
  type ArchitectDocumentType,
  type ArchitectMode,
  type ArchitectSuggestion,
  type ArchitectSuggestionCategory,
  type ArchitectTemplateConfig,
  type ArchitectTemplateId,
  type ArchitectTemplatesCatalogResponse,
  type ArchitectValidationResult,
  type DeepInsightChallengeResponse,
  type DeepInsightDiscovery,
  type DeepInsightJobStatus,
  type DeepInsightMode,
  type DeepInsightWorkspaceOverview,
  DEVIL_ADVOCATE_MAX_WORDS,
  type DevilAdvocateAnalysis,
  type FormatAsIeeePreview,
  type FormattedDocumentCitationsResult,
  type GapAnalysisRecommendationsSummary,
  type LiteratureReviewEntryObjectType,
  type LiteratureReviewSynthesisResult,
  type PaperAnalysisResult,
  type ReaderAiAction,
  type ReaderAiResponse,
  type ReferenceAuditSummary,
  type ResearchAssistantMode,
  type ResearchAssistantResponse,
  type ResearchDashboardSummaryObjectType,
  type ResearchDocumentObjectType,
  type ResearchExplorerFolder,
  type ResearchPaperAnnotationObjectType,
  type ResearchPaperObjectType,
  type ResearchProjectObjectType,
  type ResearchReferenceObjectType,
  type ResearchTaskObjectType,
  type ResearchWorkspaceProfileObjectType,
  type WritingAssistanceAction,
  type WritingAssistanceResponse,
} from '../types';
import { getDefaultFormattingForTemplate } from '../validation';

export class ResearchService extends Service {
  readonly dashboard$ = new LiveData<ResearchDashboardSummaryObjectType | null>(
    null
  );
  readonly profile$ = new LiveData<ResearchWorkspaceProfileObjectType | null>(
    null
  );
  readonly projects$ = new LiveData<ResearchProjectObjectType[]>([]);
  readonly papers$ = new LiveData<ResearchPaperObjectType[]>([]);
  readonly documents$ = new LiveData<ResearchDocumentObjectType[]>([]);
  readonly references$ = new LiveData<ResearchReferenceObjectType[]>([]);
  readonly literatureEntries$ = new LiveData<LiteratureReviewEntryObjectType[]>(
    []
  );
  readonly tasks$ = new LiveData<ResearchTaskObjectType[]>([]);
  readonly loadingDashboard$ = new LiveData(false);
  readonly loadingLibrary$ = new LiveData(false);

  constructor(
    private readonly workspaceService: WorkspaceService,
    private readonly workspaceServerService: WorkspaceServerService,
    private readonly docsService: DocsService,
    private readonly workbenchService: WorkbenchService
  ) {
    super();
  }

  get workspaceId() {
    return this.workspaceService.workspace.id;
  }

  get server() {
    return this.workspaceServerService.server;
  }

  get isCloudWorkspace() {
    return this.workspaceService.workspace.flavour !== 'local' && !!this.server;
  }

  private requireServer() {
    const server = this.server;
    if (!server || this.workspaceService.workspace.flavour === 'local') {
      throw new Error(
        'Research Lab requires a cloud-connected InkWise workspace. Sign in and select or create a cloud Research Lab workspace.'
      );
    }
    return server;
  }

  async getWorkspaceProfile(): Promise<ResearchWorkspaceProfileObjectType | null> {
    if (!this.isCloudWorkspace) {
      this.profile$.next(null);
      return null;
    }
    const server = this.requireServer();
    const res = await server.gql({
      query: getResearchWorkspaceProfileQuery,
      variables: { workspaceId: this.workspaceId },
    });
    this.profile$.next(res.researchWorkspaceProfile ?? null);
    return res.researchWorkspaceProfile ?? null;
  }

  async enableResearchWorkspace(
    kind = 'research_lab',
    settings: Record<string, unknown> = {}
  ): Promise<ResearchWorkspaceProfileObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: enableResearchWorkspaceMutation,
      variables: {
        workspaceId: this.workspaceId,
        kind,
        settings: settings as any,
      },
    });
    this.profile$.next(res.enableResearchWorkspace);
    return res.enableResearchWorkspace;
  }

  getExplorerFolders(): ResearchExplorerFolder[] {
    const settings = (this.profile$.value?.settings ?? {}) as Record<
      string,
      unknown
    >;
    const raw = settings.explorerFolders;
    return Array.isArray(raw) ? (raw as ResearchExplorerFolder[]) : [];
  }

  async saveExplorerFolders(
    folders: ResearchExplorerFolder[]
  ): Promise<ResearchExplorerFolder[]> {
    const current = (this.profile$.value?.settings ?? {}) as Record<
      string,
      unknown
    >;
    await this.enableResearchWorkspace(
      this.profile$.value?.kind ?? 'research_lab',
      {
        ...current,
        explorerFolders: folders,
      }
    );
    return folders;
  }

  async refreshDashboard(): Promise<ResearchDashboardSummaryObjectType | null> {
    if (!this.isCloudWorkspace) {
      this.dashboard$.next(null);
      return null;
    }
    const server = this.requireServer();
    this.loadingDashboard$.next(true);
    try {
      const res = await server.gql({
        query: getResearchDashboardQuery,
        variables: { workspaceId: this.workspaceId },
      });
      this.dashboard$.next(res.researchDashboard);
      this.profile$.next(res.researchDashboard.profile ?? null);
      return res.researchDashboard;
    } finally {
      this.loadingDashboard$.next(false);
    }
  }

  async listProjects(
    status?: ResearchProjectStatus
  ): Promise<ResearchProjectObjectType[]> {
    if (!this.isCloudWorkspace) {
      this.projects$.next([]);
      return [];
    }
    const server = this.requireServer();
    const res = await server.gql({
      query: listResearchProjectsQuery,
      variables: { workspaceId: this.workspaceId, status },
    });
    this.projects$.next(res.researchProjects);
    return res.researchProjects;
  }

  async getProject(id: string): Promise<ResearchProjectObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: getResearchProjectQuery,
      variables: { workspaceId: this.workspaceId, id },
    });
    return res.researchProject;
  }

  async createProject(
    input: Omit<CreateResearchProjectInput, 'workspaceId'>
  ): Promise<ResearchProjectObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: createResearchProjectMutation,
      variables: {
        input: { ...input, workspaceId: this.workspaceId },
      },
    });
    await this.listProjects();
    return res.createResearchProject;
  }

  async updateProject(
    input: Omit<UpdateResearchProjectInput, 'workspaceId'>
  ): Promise<ResearchProjectObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: updateResearchProjectMutation,
      variables: {
        input: { ...input, workspaceId: this.workspaceId },
      },
    });
    await this.listProjects();
    return res.updateResearchProject;
  }

  async deleteProject(id: string): Promise<boolean> {
    const server = this.requireServer();
    const res = await server.gql({
      query: deleteResearchProjectMutation,
      variables: { workspaceId: this.workspaceId, id },
    });
    await this.listProjects();
    return res.deleteResearchProject;
  }

  async listPapers(
    filter?: ResearchPaperFilterInput
  ): Promise<ResearchPaperObjectType[]> {
    if (!this.isCloudWorkspace) {
      this.papers$.next([]);
      return [];
    }
    const server = this.requireServer();
    this.loadingLibrary$.next(true);
    try {
      const res = await server.gql({
        query: listResearchPapersQuery,
        variables: { workspaceId: this.workspaceId, filter },
      });
      this.papers$.next(res.researchPapers);
      return res.researchPapers;
    } finally {
      this.loadingLibrary$.next(false);
    }
  }

  async getPaper(id: string): Promise<ResearchPaperObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: getResearchPaperQuery,
      variables: { workspaceId: this.workspaceId, id },
    });
    return res.researchPaper;
  }

  async createPaper(
    input: Omit<CreateResearchPaperInput, 'workspaceId'>
  ): Promise<ResearchPaperObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: createResearchPaperMutation,
      variables: {
        input: { ...input, workspaceId: this.workspaceId },
      },
    });
    await this.listPapers();
    return res.createResearchPaper;
  }

  async updatePaper(
    input: Omit<UpdateResearchPaperInput, 'workspaceId'>
  ): Promise<ResearchPaperObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: updateResearchPaperMutation,
      variables: {
        input: { ...input, workspaceId: this.workspaceId },
      },
    });
    this.papers$.next(
      this.papers$.value.map(item =>
        item.id === res.updateResearchPaper.id ? res.updateResearchPaper : item
      )
    );
    return res.updateResearchPaper;
  }

  async markPaperOpened(id: string): Promise<ResearchPaperObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: markResearchPaperOpenedMutation,
      variables: { workspaceId: this.workspaceId, id },
    });
    return res.markResearchPaperOpened;
  }

  async deletePaper(id: string): Promise<boolean> {
    const server = this.requireServer();
    const res = await server.gql({
      query: deleteResearchPaperMutation,
      variables: { workspaceId: this.workspaceId, id },
    });
    this.papers$.next(this.papers$.value.filter(item => item.id !== id));
    return res.deleteResearchPaper;
  }

  async uploadPaperPdf(
    file: File,
    opts?: {
      projectId?: string;
      title?: string;
      collectionName?: string;
      tags?: string[];
    }
  ): Promise<ResearchPaperObjectType> {
    const server = this.requireServer();
    const params = new URLSearchParams({
      fileName: file.name,
    });
    if (opts?.projectId) params.set('projectId', opts.projectId);
    if (opts?.title) params.set('title', opts.title);
    if (opts?.collectionName) {
      params.set('collectionName', opts.collectionName);
    }
    if (opts?.tags?.length) {
      params.set('tags', opts.tags.join(','));
    }

    const buffer = await file.arrayBuffer();
    const res = await server.fetch(
      `/api/research/${encodeURIComponent(this.workspaceId)}/papers/upload?${params.toString()}`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/pdf',
        },
        body: buffer,
      }
    );
    if (!res.ok) {
      let message = `PDF upload failed (${res.status})`;
      try {
        const errBody = (await res.json()) as { message?: string };
        if (errBody?.message) message = errBody.message;
      } catch {
        // fallback to status message
      }
      throw new Error(message);
    }
    const paper = (await res.json()) as ResearchPaperObjectType;
    await this.listPapers();
    return paper;
  }

  async importPaperByDoi(
    doi: string,
    opts?: { projectId?: string; collectionName?: string; tags?: string[] }
  ): Promise<ResearchPaperObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: importResearchPaperByDoiMutation,
      variables: {
        workspaceId: this.workspaceId,
        doi,
        projectId: opts?.projectId,
        collectionName: opts?.collectionName,
        tags: opts?.tags,
      },
    });
    await this.listPapers();
    return res.importResearchPaperByDoi;
  }

  async importPaperByUrl(
    url: string,
    opts?: { projectId?: string; collectionName?: string; tags?: string[] }
  ): Promise<ResearchPaperObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: importResearchPaperByUrlMutation,
      variables: {
        workspaceId: this.workspaceId,
        url,
        projectId: opts?.projectId,
        collectionName: opts?.collectionName,
        tags: opts?.tags,
      },
    });
    await this.listPapers();
    return res.importResearchPaperByUrl;
  }

  async fetchPaperPdfBuffer(paperId: string): Promise<ArrayBuffer | null> {
    const server = this.requireServer();
    const res = await server.fetch(
      `/api/research/${encodeURIComponent(this.workspaceId)}/papers/${encodeURIComponent(paperId)}/pdf`
    );
    return await res.arrayBuffer();
  }

  getPaperPdfDownloadUrl(paperId: string): string {
    const server = this.requireServer();
    return `${server.baseUrl}/api/research/${encodeURIComponent(this.workspaceId)}/papers/${encodeURIComponent(paperId)}/pdf?download=1`;
  }

  async listAnnotations(
    paperId: string
  ): Promise<ResearchPaperAnnotationObjectType[]> {
    const server = this.requireServer();
    const res = await server.gql({
      query: listResearchPaperAnnotationsQuery,
      variables: { workspaceId: this.workspaceId, paperId },
    });
    return res.researchPaperAnnotations;
  }

  async createAnnotation(
    input: Omit<CreateResearchPaperAnnotationInput, 'workspaceId'>
  ): Promise<ResearchPaperAnnotationObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: createResearchPaperAnnotationMutation,
      variables: {
        input: { ...input, workspaceId: this.workspaceId },
      },
    });
    return res.createResearchPaperAnnotation;
  }

  async updateAnnotation(
    input: Omit<UpdateResearchPaperAnnotationInput, 'workspaceId'>
  ): Promise<ResearchPaperAnnotationObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: updateResearchPaperAnnotationMutation,
      variables: {
        input: { ...input, workspaceId: this.workspaceId },
      },
    });
    return res.updateResearchPaperAnnotation;
  }

  async deleteAnnotation(id: string): Promise<boolean> {
    const server = this.requireServer();
    const res = await server.gql({
      query: deleteResearchPaperAnnotationMutation,
      variables: { workspaceId: this.workspaceId, id },
    });
    return res.deleteResearchPaperAnnotation;
  }

  async runReaderAiAction(
    paperId: string,
    action: ReaderAiAction,
    options?: {
      selectedText?: string;
      pageNumber?: number;
    }
  ): Promise<ReaderAiResponse> {
    const server = this.requireServer();
    const res = await server.fetch(
      `/api/research/${encodeURIComponent(this.workspaceId)}/papers/${encodeURIComponent(paperId)}/reader-ai`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          action,
          selectedText: options?.selectedText,
          pageNumber: options?.pageNumber,
        }),
      }
    );
    return (await res.json()) as ReaderAiResponse;
  }

  /**
   * Saves a selected PDF passage directly into an InkWise BlockSuite note doc
   * with source title, authors, page number, and DOI attribution.
   */
  async saveQuoteToNotes(
    paper: ResearchPaperObjectType,
    quote: {
      text: string;
      pageNumber: number;
      comment?: string;
      openAfterSave?: boolean;
    }
  ): Promise<{ noteDocId: string }> {
    let noteDocId = paper.personalNotesDocId ?? undefined;
    if (
      noteDocId &&
      (!this.docsService.list.doc$(noteDocId).value ||
        this.docsService.list.doc$(noteDocId).value?.trash$.value)
    ) {
      noteDocId = undefined;
    }

    if (!noteDocId) {
      const created = this.docsService.createDoc({
        primaryMode: 'page',
        title: `Research Notes — ${paper.title}`,
      });
      noteDocId = created.id;
      await this.updatePaper({
        id: paper.id,
        personalNotesDocId: noteDocId,
      });
    }

    const { doc, release } = this.docsService.open(noteDocId);
    const disposePriorityLoad = doc.addPriorityLoad(10);
    try {
      await doc.waitForSyncReady();
      const bsDoc = doc.blockSuiteDoc;
      const [noteBlock] = bsDoc.getBlocksByFlavour('affine:note');
      if (noteBlock) {
        const authors = Array.isArray(paper.authors)
          ? (paper.authors as string[])
          : [];
        const authorsLabel = authors.length
          ? ` (${authors.slice(0, 3).join(', ')}${authors.length > 3 ? ' et al.' : ''}${paper.publicationYear ? `, ${paper.publicationYear}` : ''})`
          : paper.publicationYear
            ? ` (${paper.publicationYear})`
            : '';
        bsDoc.addBlock(
          'affine:paragraph' as never,
          {
            type: 'quote',
            text: new Text(quote.text.trim()),
          } as never,
          noteBlock.id
        );
        const citationText = `— Source: "${paper.title}"${authorsLabel}, p. ${quote.pageNumber}${paper.doi ? ` | DOI: ${paper.doi}` : ''}`;
        bsDoc.addBlock(
          'affine:paragraph' as never,
          {
            text: new Text(citationText),
          } as never,
          noteBlock.id
        );
        if (quote.comment?.trim()) {
          bsDoc.addBlock(
            'affine:paragraph' as never,
            {
              text: new Text(`Note: ${quote.comment.trim()}`),
            } as never,
            noteBlock.id
          );
        }
      }
    } finally {
      disposePriorityLoad();
      release();
    }

    if (quote.openAfterSave) {
      this.workbenchService.workbench.openDoc(noteDocId, { at: 'beside' });
    }

    return { noteDocId };
  }

  // ================== Academic Writing Studio & IEEE Formatting ==================

  async listDocuments(
    projectId?: string
  ): Promise<ResearchDocumentObjectType[]> {
    if (!this.isCloudWorkspace) {
      this.documents$.next([]);
      return [];
    }
    const server = this.requireServer();
    const res = await server.gql({
      query: listResearchDocumentsQuery,
      variables: { workspaceId: this.workspaceId, projectId },
    });
    this.documents$.next(res.researchDocuments);
    return res.researchDocuments;
  }

  async getDocument(id: string): Promise<ResearchDocumentObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: getResearchDocumentQuery,
      variables: { workspaceId: this.workspaceId, id },
    });
    return res.researchDocument;
  }

  async createDocument(
    input: Omit<CreateResearchDocumentInput, 'workspaceId'>
  ): Promise<ResearchDocumentObjectType> {
    const server = this.requireServer();
    const targetDocId =
      input.docId?.trim() ||
      this.docsService.createDoc({
        primaryMode: 'page',
        title: input.title || 'Untitled Research Paper',
      }).id;

    const res = await server.gql({
      query: createResearchDocumentMutation,
      variables: {
        input: {
          ...input,
          workspaceId: this.workspaceId,
          docId: targetDocId,
        },
      },
    });
    const created = res.createResearchDocument;
    if (!input.docId?.trim()) {
      await this.syncStructuredContentToBlockSuiteDoc(
        created.docId,
        created.structuredContent as unknown as AcademicDocumentContent,
        { bodyOnly: true }
      );
    }
    await this.listDocuments();
    return created;
  }

  async updateDocument(
    input: Omit<UpdateResearchDocumentInput, 'workspaceId'>
  ): Promise<ResearchDocumentObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: updateResearchDocumentMutation,
      variables: {
        input: { ...input, workspaceId: this.workspaceId },
      },
    });
    this.documents$.next(
      this.documents$.value.map(d =>
        d.id === res.updateResearchDocument.id ? res.updateResearchDocument : d
      )
    );
    return res.updateResearchDocument;
  }

  async deleteDocument(id: string): Promise<boolean> {
    const server = this.requireServer();
    const res = await server.gql({
      query: deleteResearchDocumentMutation,
      variables: { workspaceId: this.workspaceId, id },
    });
    this.documents$.next(this.documents$.value.filter(d => d.id !== id));
    return res.deleteResearchDocument;
  }

  async duplicateDocument(
    doc: ResearchDocumentObjectType
  ): Promise<ResearchDocumentObjectType> {
    const clonedContent = structuredClone(
      doc.structuredContent as unknown as AcademicDocumentContent
    );
    const nextTitle = `${doc.title} (Copy)`;
    clonedContent.title = nextTitle;
    return await this.createDocument({
      title: nextTitle,
      projectId: doc.projectId ?? undefined,
      templateType: doc.templateType,
      citationStyle: doc.citationStyle,
      structuredContent: clonedContent as any,
    });
  }

  normalizeStructuredContent(
    raw: Partial<AcademicDocumentContent> | null | undefined,
    title: string,
    templateType: ResearchTemplateType
  ): AcademicDocumentContent {
    const baseFormatting = getDefaultFormattingForTemplate(templateType);
    const sections = Array.isArray(raw?.sections) ? raw.sections : [];
    const wordText = [
      raw?.abstract ?? '',
      ...sections.map(s => `${s.heading} ${s.body}`),
    ]
      .join(' ')
      .trim();
    const wordCount = wordText ? wordText.split(/\s+/).length : 0;
    return {
      title: raw?.title || title || 'Untitled Research Paper',
      authors: Array.isArray(raw?.authors) ? raw.authors : [],
      abstract: raw?.abstract ?? '',
      indexTerms: Array.isArray(raw?.indexTerms) ? raw.indexTerms : [],
      sections,
      figures: Array.isArray(raw?.figures) ? raw.figures : [],
      tables: Array.isArray(raw?.tables) ? raw.tables : [],
      equations: Array.isArray(raw?.equations) ? raw.equations : [],
      acknowledgment: raw?.acknowledgment ?? '',
      references: Array.isArray(raw?.references) ? raw.references : [],
      wordCount: raw?.wordCount ?? wordCount,
      formatting: { ...baseFormatting, ...raw?.formatting },
      undoHistory: raw?.undoHistory,
    };
  }

  /**
   * Reads the backing BlockSuite doc blocks and merges edited sections/paragraphs/equations
   * back into AcademicDocumentContent without clobbering front-matter metadata.
   */
  async syncBlockSuiteDocToStructuredContent(
    docId: string,
    currentContent: AcademicDocumentContent
  ): Promise<AcademicDocumentContent> {
    if (!this.docsService.list.doc$(docId).value) return currentContent;
    const { doc, release } = this.docsService.open(docId);
    const disposePriorityLoad = doc.addPriorityLoad(10);
    try {
      await doc.waitForSyncReady();
      const bsDoc = doc.blockSuiteDoc;
      const [noteBlock] = bsDoc.getBlocksByFlavour('affine:note');
      if (!noteBlock) return currentContent;

      const nextSections: AcademicDocumentContent['sections'] = [];
      let activeSection: AcademicDocumentContent['sections'][number] | null =
        null;
      const nextEquations = [...(currentContent.equations ?? [])];
      let eqCounter = 0;

      for (const child of noteBlock.model.children as any[]) {
        const flavour = child?.flavour as string | undefined;
        const type = (child?.type as string | undefined) ?? '';
        const textVal = (child?.text?.toString?.() ?? '').trim();

        if (flavour === 'affine:latex') {
          eqCounter++;
          const latex = (child?.latex ?? '').trim();
          if (latex) {
            if (nextEquations[eqCounter - 1]) {
              nextEquations[eqCounter - 1] = {
                ...nextEquations[eqCounter - 1],
                latex,
              };
            } else {
              nextEquations.push({
                id: `eq-${eqCounter}`,
                number: eqCounter,
                latex,
              });
            }
          }
          continue;
        }

        if (!textVal) continue;
        // Skip mirrored front-matter & bibliography lines if present
        if (
          textVal.startsWith('Abstract—') ||
          textVal.startsWith('Index Terms—')
        ) {
          continue;
        }

        if (
          flavour === 'affine:paragraph' &&
          (type === 'h1' || type === 'h2' || type === 'h3')
        ) {
          const cleanHeading = textVal.replace(
            /^[IVXLCDM]+\.\s+|^[A-Z]\.\s+|^\d+\)\s+/i,
            ''
          );
          if (
            cleanHeading.toLowerCase() === 'references' ||
            cleanHeading.toLowerCase() === 'acknowledgment'
          ) {
            activeSection = null;
            continue;
          }
          const level: 1 | 2 | 3 = type === 'h1' ? 1 : type === 'h2' ? 2 : 3;
          const prevMatch = currentContent.sections.find(
            s => s.heading.toLowerCase() === cleanHeading.toLowerCase()
          );
          activeSection = {
            id: prevMatch?.id ?? `sec-${nextSections.length + 1}`,
            heading: cleanHeading,
            level,
            body: '',
          };
          nextSections.push(activeSection);
        } else if (activeSection) {
          activeSection.body = activeSection.body
            ? `${activeSection.body}\n\n${textVal}`
            : textVal;
        }
      }

      const finalSections =
        nextSections.length > 0 ? nextSections : currentContent.sections;
      const wordText = [
        currentContent.abstract,
        ...finalSections.map(s => `${s.heading} ${s.body}`),
      ]
        .join(' ')
        .trim();

      return {
        ...currentContent,
        sections: finalSections,
        equations: nextEquations,
        wordCount: wordText ? wordText.split(/\s+/).length : 0,
      };
    } finally {
      disposePriorityLoad();
      release();
    }
  }

  async previewFormatAsIeee(
    rawText: string,
    templateType?: ResearchTemplateType
  ): Promise<FormatAsIeeePreview> {
    const server = this.requireServer();
    const res = await server.gql({
      query: previewFormatAsIeeeMutation,
      variables: {
        workspaceId: this.workspaceId,
        rawText,
        templateType,
      },
    });
    return res.previewFormatAsIeee;
  }

  async applyFormatAsIeee(
    input: Omit<ApplyFormatAsIeeeInput, 'workspaceId'>
  ): Promise<ResearchDocumentObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: applyFormatAsIeeeMutation,
      variables: {
        input: { ...input, workspaceId: this.workspaceId },
      },
    });
    const updated = res.applyFormatAsIeee;
    await this.syncStructuredContentToBlockSuiteDoc(
      updated.docId,
      updated.structuredContent as unknown as AcademicDocumentContent
    );
    await this.listDocuments();
    return updated;
  }

  async undoDocumentFormatting(
    documentId: string
  ): Promise<ResearchDocumentObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: undoResearchDocumentFormattingMutation,
      variables: { workspaceId: this.workspaceId, documentId },
    });
    const updated = res.undoResearchDocumentFormatting;
    await this.syncStructuredContentToBlockSuiteDoc(
      updated.docId,
      updated.structuredContent as unknown as AcademicDocumentContent
    );
    await this.listDocuments();
    return updated;
  }

  async runWritingAssistance(
    action: WritingAssistanceAction,
    text: string,
    context?: string
  ): Promise<WritingAssistanceResponse> {
    const server = this.requireServer();
    const res = await server.fetch(
      `/api/research/${encodeURIComponent(this.workspaceId)}/writing-ai`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify({ action, text, context }),
      }
    );
    return (await res.json()) as WritingAssistanceResponse;
  }

  getDocumentExportUrl(
    documentId: string,
    format: 'docx' | 'tex' | 'bib' | 'md' | 'typ'
  ): string {
    const server = this.requireServer();
    return `${server.baseUrl}/api/research/${encodeURIComponent(this.workspaceId)}/documents/${encodeURIComponent(documentId)}/export?format=${format}`;
  }

  /**
   * Synchronizes structured IEEE manuscript sections cleanly into the backing BlockSuite Doc.
   */
  async syncStructuredContentToBlockSuiteDoc(
    docId: string,
    content: AcademicDocumentContent,
    opts?: { bodyOnly?: boolean }
  ) {
    if (!this.docsService.list.doc$(docId).value) {
      return;
    }
    const { doc, release } = this.docsService.open(docId);
    const disposePriorityLoad = doc.addPriorityLoad(10);
    try {
      await doc.waitForSyncReady();
      doc.changeDocTitle(content.title || 'Untitled Research Paper');
      const bsDoc = doc.blockSuiteDoc;
      const [noteBlock] = bsDoc.getBlocksByFlavour('affine:note');
      if (!noteBlock) return;

      for (const child of noteBlock.model.children.slice()) {
        bsDoc.deleteBlock(child);
      }

      if (!opts?.bodyOnly) {
        if (content.authors?.length) {
          const authorLine = content.authors
            .map(
              a =>
                `${a.name}${a.affiliation ? ` (${a.affiliation})` : ''}${a.email ? ` <${a.email}>` : ''}`
            )
            .join(' · ');
          bsDoc.addBlock(
            'affine:paragraph' as never,
            { text: new Text(authorLine) } as never,
            noteBlock.id
          );
        }

        if (content.abstract?.trim()) {
          bsDoc.addBlock(
            'affine:paragraph' as never,
            { text: new Text(`Abstract—${content.abstract.trim()}`) } as never,
            noteBlock.id
          );
        }

        if (content.indexTerms?.length) {
          bsDoc.addBlock(
            'affine:paragraph' as never,
            {
              text: new Text(`Index Terms—${content.indexTerms.join(', ')}`),
            } as never,
            noteBlock.id
          );
        }
      }

      for (const sec of content.sections ?? []) {
        const headingType =
          sec.level === 1 ? 'h1' : sec.level === 2 ? 'h2' : 'h3';
        bsDoc.addBlock(
          'affine:paragraph' as never,
          {
            type: headingType,
            text: new Text(sec.heading),
          } as never,
          noteBlock.id
        );
        const paras = (sec.body ?? '')
          .split(/\n{2,}/)
          .map(p => p.trim())
          .filter(Boolean);
        for (const p of paras) {
          bsDoc.addBlock(
            'affine:paragraph' as never,
            { text: new Text(p) } as never,
            noteBlock.id
          );
        }
      }

      if (content.acknowledgment?.trim()) {
        bsDoc.addBlock(
          'affine:paragraph' as never,
          { type: 'h2', text: new Text('Acknowledgment') } as never,
          noteBlock.id
        );
        bsDoc.addBlock(
          'affine:paragraph' as never,
          { text: new Text(content.acknowledgment.trim()) } as never,
          noteBlock.id
        );
      }

      if (content.references?.length) {
        bsDoc.addBlock(
          'affine:paragraph' as never,
          { type: 'h2', text: new Text('References') } as never,
          noteBlock.id
        );
        content.references.forEach((ref, idx) => {
          const cleanRef = ref.replace(/^\[\d+\]\s*/, '');
          bsDoc.addBlock(
            'affine:paragraph' as never,
            { text: new Text(`[${idx + 1}] ${cleanRef}`) } as never,
            noteBlock.id
          );
        });
      }
    } finally {
      disposePriorityLoad();
      release();
    }
  }

  /**
   * Reads plain text from the backing BlockSuite doc so Format as IEEE or previews reflect direct edits.
   */
  async readBlockSuiteDocPlainText(docId: string): Promise<string> {
    if (!this.docsService.list.doc$(docId).value) return '';
    const { doc, release } = this.docsService.open(docId);
    const disposePriorityLoad = doc.addPriorityLoad(10);
    try {
      await doc.waitForSyncReady();
      const bsDoc = doc.blockSuiteDoc;
      const lines: string[] = [];
      if (doc.title$.value) {
        lines.push(`Title: ${doc.title$.value}`);
      }
      const [noteBlock] = bsDoc.getBlocksByFlavour('affine:note');
      if (noteBlock) {
        for (const child of noteBlock.model.children as any[]) {
          const type = child?.type ?? '';
          const txt = child?.text?.toString?.() ?? '';
          if (!txt) continue;
          if (type === 'h1') lines.push(`# ${txt}`);
          else if (type === 'h2') lines.push(`## ${txt}`);
          else if (type === 'h3') lines.push(`### ${txt}`);
          else lines.push(txt);
        }
      }
      return lines.join('\n\n');
    } finally {
      disposePriorityLoad();
      release();
    }
  }

  // ================== Citation & Reference Manager ==================

  async listReferences(
    projectId?: string,
    query?: string
  ): Promise<ResearchReferenceObjectType[]> {
    if (!this.isCloudWorkspace) {
      this.references$.next([]);
      return [];
    }
    const server = this.requireServer();
    const res = await server.gql({
      query: listResearchReferencesQuery,
      variables: { workspaceId: this.workspaceId, projectId, query },
    });
    this.references$.next(res.researchReferences);
    return res.researchReferences;
  }

  async createReference(
    input: Omit<CreateResearchReferenceInput, 'workspaceId'>
  ): Promise<ResearchReferenceObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: createResearchReferenceMutation,
      variables: { input: { ...input, workspaceId: this.workspaceId } },
    });
    await this.listReferences();
    return res.createResearchReference;
  }

  async updateReference(
    input: Omit<UpdateResearchReferenceInput, 'workspaceId'>
  ): Promise<ResearchReferenceObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: updateResearchReferenceMutation,
      variables: { input: { ...input, workspaceId: this.workspaceId } },
    });
    await this.listReferences();
    return res.updateResearchReference;
  }

  async deleteReference(id: string): Promise<boolean> {
    const server = this.requireServer();
    const res = await server.gql({
      query: deleteResearchReferenceMutation,
      variables: { workspaceId: this.workspaceId, id },
    });
    this.references$.next(this.references$.value.filter(r => r.id !== id));
    return res.deleteResearchReference;
  }

  async importReferenceByDoi(
    doi: string,
    projectId?: string,
    citationStyle?: CitationStyleType
  ): Promise<ResearchReferenceObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: importResearchReferenceByDoiMutation,
      variables: {
        workspaceId: this.workspaceId,
        doi,
        projectId,
        citationStyle,
      },
    });
    await this.listReferences();
    return res.importResearchReferenceByDoi;
  }

  async importBibtex(
    bibtex: string,
    projectId?: string
  ): Promise<ResearchReferenceObjectType[]> {
    const server = this.requireServer();
    const res = await server.gql({
      query: importResearchReferencesBibtexMutation,
      variables: { workspaceId: this.workspaceId, bibtex, projectId },
    });
    await this.listReferences();
    return res.importResearchReferencesBibtex;
  }

  async importRis(
    ris: string,
    projectId?: string
  ): Promise<ResearchReferenceObjectType[]> {
    const server = this.requireServer();
    const res = await server.gql({
      query: importResearchReferencesRisMutation,
      variables: { workspaceId: this.workspaceId, ris, projectId },
    });
    await this.listReferences();
    return res.importResearchReferencesRis;
  }

  async auditReferences(projectId?: string): Promise<ReferenceAuditSummary> {
    const server = this.requireServer();
    const res = await server.gql({
      query: auditResearchReferencesQuery,
      variables: { workspaceId: this.workspaceId, projectId },
    });
    return res.auditResearchReferences;
  }

  async formatDocumentCitations(
    text: string,
    style?: CitationStyleType,
    projectId?: string
  ): Promise<FormattedDocumentCitationsResult> {
    const server = this.requireServer();
    const res = await server.gql({
      query: formatDocumentCitationsMutation,
      variables: {
        workspaceId: this.workspaceId,
        text,
        style,
        projectId,
      },
    });
    return res.formatDocumentCitations;
  }

  // ================== Literature Review Manager ==================

  async listLiteratureReviewEntries(
    projectId?: string
  ): Promise<LiteratureReviewEntryObjectType[]> {
    if (!this.isCloudWorkspace) {
      this.literatureEntries$.next([]);
      return [];
    }
    const server = this.requireServer();
    const res = await server.gql({
      query: listLiteratureReviewEntriesQuery,
      variables: { workspaceId: this.workspaceId, projectId },
    });
    this.literatureEntries$.next(res.literatureReviewEntries);
    return res.literatureReviewEntries;
  }

  async upsertLiteratureReviewEntry(
    input: Omit<UpsertLiteratureReviewEntryInput, 'workspaceId'>
  ): Promise<LiteratureReviewEntryObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: upsertLiteratureReviewEntryMutation,
      variables: { input: { ...input, workspaceId: this.workspaceId } },
    });
    await this.listLiteratureReviewEntries(input.projectId);
    return res.upsertLiteratureReviewEntry;
  }

  async deleteLiteratureReviewEntry(
    id: string,
    projectId?: string
  ): Promise<boolean> {
    const server = this.requireServer();
    const res = await server.gql({
      query: deleteLiteratureReviewEntryMutation,
      variables: { workspaceId: this.workspaceId, id },
    });
    await this.listLiteratureReviewEntries(projectId);
    return res.deleteLiteratureReviewEntry;
  }

  async extractPaperToLiteratureReview(
    projectId: string,
    paperId: string
  ): Promise<LiteratureReviewEntryObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: extractPaperToLiteratureReviewMutation,
      variables: { workspaceId: this.workspaceId, projectId, paperId },
    });
    await this.listLiteratureReviewEntries(projectId);
    return res.extractPaperToLiteratureReview;
  }

  async synthesizeLiteratureReview(
    projectId: string,
    entryIds?: string[],
    topic?: string
  ): Promise<LiteratureReviewSynthesisResult> {
    const server = this.requireServer();
    const res = await server.gql({
      query: synthesizeLiteratureReviewMutation,
      variables: {
        workspaceId: this.workspaceId,
        projectId,
        entryIds,
        topic,
      },
    });
    return res.synthesizeLiteratureReview;
  }

  // ================== 5-Mode AI Research Assistant ==================

  async analyzeResearchPaper(paperId: string): Promise<PaperAnalysisResult> {
    const server = this.requireServer();
    const res = await server.gql({
      query: analyzeResearchPaperMutation,
      variables: { workspaceId: this.workspaceId, paperId },
    });
    await this.listPapers();
    return res.analyzeResearchPaper;
  }

  async askResearchAi(input: {
    mode: ResearchAssistantMode;
    prompt: string;
    projectId?: string;
    paperId?: string;
    paperIds?: string[];
    documentId?: string;
    selectedText?: string;
  }): Promise<ResearchAssistantResponse> {
    const server = this.requireServer();
    const res = await server.gql({
      query: askResearchAiMutation,
      variables: {
        input: {
          ...input,
          workspaceId: this.workspaceId,
        },
      },
    });
    return res.askResearchAi;
  }

  private async fetchRest(path: string, init: RequestInit): Promise<Response> {
    const server = this.workspaceServerService.server;
    const response = server
      ? await server.fetch(path, init)
      : await fetch(path, init);

    if (!response.ok) {
      let message = `Request failed (HTTP ${response.status}).`;
      try {
        const errBody = (await response.json()) as {
          message?: string | string[];
        };
        if (Array.isArray(errBody?.message) && errBody.message[0]) {
          message = errBody.message[0];
        } else if (typeof errBody?.message === 'string' && errBody.message) {
          message = errBody.message;
        }
      } catch {
        // Keep HTTP fallback message
      }
      if (response.status === 429 && !/rate limit/i.test(message)) {
        message =
          'Rate limit reached while contacting Gemini. Wait a few seconds and retry.';
      } else if (response.status === 503 && !/unavailable/i.test(message)) {
        message =
          'Gemini analysis service is temporarily unavailable. Please retry.';
      }
      throw new Error(message);
    }

    return response;
  }

  /**
   * Calls InkWise's AI Devil's Advocate backend endpoint (`POST /api/devil-advocate/analyze`)
   * strictly on user-selected text, reusing the existing server fetch client.
   */
  async analyzeDevilAdvocate(
    selectedText: string,
    signal?: AbortSignal
  ): Promise<DevilAdvocateAnalysis> {
    const trimmed = selectedText.trim();
    if (!trimmed) {
      throw new Error(
        'Select a sentence or passage before running AI Devil’s Advocate.'
      );
    }
    const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
    if (wordCount > DEVIL_ADVOCATE_MAX_WORDS) {
      throw new Error(
        `Selection has ${wordCount.toLocaleString()} words (limit is ${DEVIL_ADVOCATE_MAX_WORDS.toLocaleString()} words). Select a shorter passage.`
      );
    }

    const response = await this.fetchRest('/api/devil-advocate/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selected_text: trimmed }),
      signal,
    });

    return (await response.json()) as DevilAdvocateAnalysis;
  }

  // ================== InkWise AI Document Architect REST API ==================

  async getArchitectTemplates(
    signal?: AbortSignal
  ): Promise<ArchitectTemplatesCatalogResponse> {
    const res = await this.fetchRest('/api/document-architect/templates', {
      method: 'GET',
      signal,
    });
    return (await res.json()) as ArchitectTemplatesCatalogResponse;
  }

  async analyzeArchitectContent(
    input: {
      raw_text: string;
      mode: ArchitectMode;
      selection_mode: 'manual' | 'auto_detect';
      document_type?: ArchitectDocumentType;
      template?: ArchitectTemplateId;
      title_hint?: string;
    },
    signal?: AbortSignal
  ): Promise<ArchitectAnalyzeResponse> {
    const trimmed = input.raw_text.trim();
    if (!trimmed) {
      throw new Error('Please paste text, notes, or upload a document first.');
    }
    if (trimmed.length > ARCHITECT_MAX_RAW_CHARS) {
      throw new Error(
        `Input exceeds maximum length of ${ARCHITECT_MAX_RAW_CHARS.toLocaleString()} characters.`
      );
    }
    const res = await this.fetchRest('/api/document-architect/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...input, raw_text: trimmed }),
      signal,
    });
    return (await res.json()) as ArchitectAnalyzeResponse;
  }

  async structureArchitectDocument(
    input: {
      raw_text?: string;
      document?: ArchitectDocument;
      document_type?: ArchitectDocumentType;
      template?: ArchitectTemplateId;
      mode?: ArchitectMode;
      user_answers?: Array<{
        question_id: string;
        section: string;
        answer: string;
      }>;
      proposed_order?: string[];
    },
    signal?: AbortSignal
  ): Promise<{
    document: ArchitectDocument;
    validation: ArchitectValidationResult;
  }> {
    const res = await this.fetchRest('/api/document-architect/structure', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    });
    return (await res.json()) as {
      document: ArchitectDocument;
      validation: ArchitectValidationResult;
    };
  }

  async generateArchitectSuggestions(
    input: {
      document: ArchitectDocument;
      focus?: 'all' | ArchitectSuggestionCategory;
    },
    signal?: AbortSignal
  ): Promise<{ suggestions: ArchitectSuggestion[] }> {
    const res = await this.fetchRest('/api/document-architect/suggestions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        document: input.document,
        focus: input.focus ?? 'all',
      }),
      signal,
    });
    return (await res.json()) as { suggestions: ArchitectSuggestion[] };
  }

  async formatArchitectDocument(
    document: ArchitectDocument,
    template: ArchitectTemplateId,
    signal?: AbortSignal
  ): Promise<{
    document: ArchitectDocument;
    template_config: ArchitectTemplateConfig;
    validation: ArchitectValidationResult;
  }> {
    const res = await this.fetchRest('/api/document-architect/format', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document, template }),
      signal,
    });
    return (await res.json()) as {
      document: ArchitectDocument;
      template_config: ArchitectTemplateConfig;
      validation: ArchitectValidationResult;
    };
  }

  async validateArchitectDocument(
    document: ArchitectDocument,
    signal?: AbortSignal
  ): Promise<ArchitectValidationResult> {
    const res = await this.fetchRest('/api/document-architect/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document }),
      signal,
    });
    return (await res.json()) as ArchitectValidationResult;
  }

  async exportArchitectDocument(
    document: ArchitectDocument,
    format: 'pdf' | 'docx' | 'md',
    signal?: AbortSignal
  ): Promise<{ blob: Blob; fileName: string }> {
    const res = await this.fetchRest('/api/document-architect/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document, format }),
      signal,
    });
    const disposition = res.headers.get('Content-Disposition') ?? '';
    const match = /filename="([^"]+)"/.exec(disposition);
    const fallbackName = `${(document.title || 'document').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 64)}.${format}`;
    return {
      blob: await res.blob(),
      fileName: match?.[1] || fallbackName,
    };
  }

  // ================== InkWise Deep Insight Engine REST API ==================

  async startDeepInsightJob(
    input: {
      mode: DeepInsightMode;
      canvasId?: string;
      forceReindex?: boolean;
    },
    signal?: AbortSignal
  ): Promise<DeepInsightJobStatus> {
    const res = await this.fetchRest(
      `/api/deep-insight/workspaces/${this.workspaceId}/jobs`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal,
      }
    );
    return (await res.json()) as DeepInsightJobStatus;
  }

  async getDeepInsightJobStatus(
    jobId: string,
    signal?: AbortSignal
  ): Promise<DeepInsightJobStatus> {
    const res = await this.fetchRest(
      `/api/deep-insight/workspaces/${this.workspaceId}/jobs/${jobId}`,
      { method: 'GET', signal }
    );
    return (await res.json()) as DeepInsightJobStatus;
  }

  async listDeepInsights(
    params?: {
      mode?: DeepInsightMode;
      canvasId?: string;
      includeDismissed?: boolean;
    },
    signal?: AbortSignal
  ): Promise<DeepInsightWorkspaceOverview> {
    const qs = new URLSearchParams();
    if (params?.mode) qs.set('mode', params.mode);
    if (params?.canvasId) qs.set('canvasId', params.canvasId);
    if (params?.includeDismissed) qs.set('includeDismissed', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await this.fetchRest(
      `/api/deep-insight/workspaces/${this.workspaceId}/insights${suffix}`,
      { method: 'GET', signal }
    );
    return (await res.json()) as DeepInsightWorkspaceOverview;
  }

  async challengeDeepInsight(
    insightId: string,
    action: 'challenge' | 'counter_evidence',
    signal?: AbortSignal
  ): Promise<DeepInsightChallengeResponse> {
    const res = await this.fetchRest(
      `/api/deep-insight/workspaces/${this.workspaceId}/insights/${insightId}/challenge`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
        signal,
      }
    );
    return (await res.json()) as DeepInsightChallengeResponse;
  }

  async dismissDeepInsight(
    insightId: string,
    dismissed = true,
    signal?: AbortSignal
  ): Promise<DeepInsightDiscovery> {
    const res = await this.fetchRest(
      `/api/deep-insight/workspaces/${this.workspaceId}/insights/${insightId}/dismiss`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dismissed }),
        signal,
      }
    );
    return (await res.json()) as DeepInsightDiscovery;
  }

  async saveDeepInsightToCanvas(
    insightId: string,
    targetDocId?: string,
    signal?: AbortSignal
  ): Promise<{ docId: string; insightId: string }> {
    const res = await this.fetchRest(
      `/api/deep-insight/workspaces/${this.workspaceId}/insights/${insightId}/save-to-canvas`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetDocId: targetDocId || undefined }),
        signal,
      }
    );
    return (await res.json()) as { docId: string; insightId: string };
  }

  // ================== Research Tasks, Gaps & Paper Discovery ==================

  async listTasks(
    projectId?: string,
    status?: ResearchTaskStatus
  ): Promise<ResearchTaskObjectType[]> {
    if (!this.isCloudWorkspace) {
      this.tasks$.next([]);
      return [];
    }
    const server = this.requireServer();
    const res = await server.gql({
      query: listResearchTasksQuery,
      variables: {
        workspaceId: this.workspaceId,
        projectId: projectId || undefined,
        status: status || undefined,
      },
    });
    this.tasks$.next(res.researchTasks);
    return res.researchTasks;
  }

  async createTask(
    input: Omit<CreateResearchTaskInput, 'workspaceId'>
  ): Promise<ResearchTaskObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: createResearchTaskMutation,
      variables: {
        input: {
          ...input,
          workspaceId: this.workspaceId,
        },
      },
    });
    await this.listTasks(input.projectId);
    return res.createResearchTask;
  }

  async updateTask(
    input: Omit<UpdateResearchTaskInput, 'workspaceId'>
  ): Promise<ResearchTaskObjectType> {
    const server = this.requireServer();
    const res = await server.gql({
      query: updateResearchTaskMutation,
      variables: {
        input: {
          ...input,
          workspaceId: this.workspaceId,
        },
      },
    });
    this.tasks$.next(
      this.tasks$.value.map(t =>
        t.id === res.updateResearchTask.id ? res.updateResearchTask : t
      )
    );
    return res.updateResearchTask;
  }

  async deleteTask(id: string): Promise<boolean> {
    const server = this.requireServer();
    const res = await server.gql({
      query: deleteResearchTaskMutation,
      variables: { workspaceId: this.workspaceId, id },
    });
    this.tasks$.next(this.tasks$.value.filter(t => t.id !== id));
    return res.deleteResearchTask;
  }

  async suggestResearchTasks(
    projectId: string
  ): Promise<ResearchTaskObjectType[]> {
    const server = this.requireServer();
    const res = await server.gql({
      query: suggestResearchTasksMutation,
      variables: { workspaceId: this.workspaceId, projectId },
    });
    await this.listTasks(projectId);
    return res.suggestResearchTasks;
  }

  async getGapAnalysisAndRecommendations(params?: {
    projectId?: string;
    topicQuery?: string;
  }): Promise<GapAnalysisRecommendationsSummary> {
    const server = this.requireServer();
    const res = await server.gql({
      query: researchGapAnalysisAndRecommendationsQuery,
      variables: {
        workspaceId: this.workspaceId,
        projectId: params?.projectId || undefined,
        topicQuery: params?.topicQuery || undefined,
      },
    });
    return res.researchGapAnalysisAndRecommendations;
  }
}
