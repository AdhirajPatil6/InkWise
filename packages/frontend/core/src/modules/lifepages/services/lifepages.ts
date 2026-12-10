import { LiveData, Service } from '@toeverything/infra';

import type { WorkspaceServerService } from '../../cloud';
import type { FetchInit } from '../../cloud/services/fetch';
import type { WorkspaceService } from '../../workspace';
import type {
  GeneratedJournalPayload,
  JournalRecordDto,
  JournalWritingStyle,
  LifePagesDashboardDto,
  MemoryConnectionDto,
  MemorySearchResultDto,
  MemoryTimelineItemDto,
} from '../types';

export class LifePagesService extends Service {
  readonly dashboard$ = new LiveData<LifePagesDashboardDto | null>(null);
  readonly loading$ = new LiveData<boolean>(false);
  readonly error$ = new LiveData<string | null>(null);

  constructor(
    private readonly workspaceService: WorkspaceService,
    private readonly workspaceServer: WorkspaceServerService
  ) {
    super();
  }

  get workspaceId(): string {
    return this.workspaceService.workspace.id;
  }

  private async fetchRest(path: string, init?: FetchInit): Promise<Response> {
    const server = this.workspaceServer.server;
    if (!server) {
      throw new Error('Workspace server is not connected.');
    }
    const res = await server.fetch(path, {
      ...init,
      timeout: init?.timeout ?? 180_000,
    });
    if (!res.ok) {
      let msg = `LifePages request failed (HTTP ${res.status})`;
      try {
        const data = (await res.json()) as { message?: string | string[] };
        if (Array.isArray(data?.message)) msg = data.message.join(', ');
        else if (typeof data?.message === 'string') msg = data.message;
      } catch {
        // default error message
      }
      throw new Error(msg);
    }
    return res;
  }

  async refreshDashboard(filters?: {
    location?: string;
    style?: string;
  }): Promise<LifePagesDashboardDto> {
    this.loading$.next(true);
    this.error$.next(null);
    try {
      const qs = new URLSearchParams();
      qs.set('workspaceId', this.workspaceId);
      if (filters?.location) qs.set('location', filters.location);
      if (filters?.style) qs.set('style', filters.style);
      const res = await this.fetchRest(`/api/journals?${qs.toString()}`, {
        method: 'GET',
      });
      const data = (await res.json()) as LifePagesDashboardDto;
      this.dashboard$.next(data);
      return data;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to load LifePages.';
      this.error$.next(msg);
      throw err;
    } finally {
      this.loading$.next(false);
    }
  }

  async createDraft(input: {
    title?: string;
    originalInput: string;
    journalDate?: string | null;
    endDate?: string | null;
    location?: string | null;
    writingStyle: JournalWritingStyle;
    tags?: string[];
  }): Promise<JournalRecordDto> {
    const res = await this.fetchRest('/api/journals/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        workspaceId: this.workspaceId,
        ...input,
      }),
    });
    return (await res.json()) as JournalRecordDto;
  }

  async uploadFiles(
    journalId: string,
    files: File[],
    clientTimestamp?: string
  ): Promise<{ uploaded: JournalRecordDto['media'] }> {
    const form = new FormData();
    for (const file of files) {
      form.append('files', file, file.name);
    }
    if (clientTimestamp) {
      form.append('clientTimestamp', clientTimestamp);
    }
    const res = await this.fetchRest(
      `/api/journals/${encodeURIComponent(journalId)}/upload`,
      {
        method: 'POST',
        body: form,
      }
    );
    return (await res.json()) as { uploaded: JournalRecordDto['media'] };
  }

  async getCompanionQuestions(
    journalId: string,
    input: { notes?: string; location?: string; date?: string }
  ): Promise<{ questions: string[]; optional: true }> {
    const res = await this.fetchRest(
      `/api/journals/${encodeURIComponent(journalId)}/companion`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }
    );
    return (await res.json()) as { questions: string[]; optional: true };
  }

  async generateJournal(
    journalId: string,
    input: {
      writingStyle?: JournalWritingStyle;
      additionalNotes?: string;
      companionAnswers?: Array<{ question: string; answer: string }>;
      async?: boolean;
    }
  ): Promise<JournalRecordDto> {
    const res = await this.fetchRest(
      `/api/journals/${encodeURIComponent(journalId)}/generate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }
    );
    return (await res.json()) as JournalRecordDto;
  }

  async getJournal(journalId: string): Promise<{
    journal: JournalRecordDto;
    connections: MemoryConnectionDto[];
  }> {
    const res = await this.fetchRest(
      `/api/journals/${encodeURIComponent(journalId)}`,
      { method: 'GET' }
    );
    return (await res.json()) as {
      journal: JournalRecordDto;
      connections: MemoryConnectionDto[];
    };
  }

  async updateJournal(
    journalId: string,
    input: {
      title?: string;
      description?: string;
      journalDate?: string | null;
      endDate?: string | null;
      location?: string | null;
      writingStyle?: JournalWritingStyle;
      coverMediaId?: string | null;
      tags?: string[];
      originalInput?: string;
      generatedContent?: Partial<GeneratedJournalPayload>;
    }
  ): Promise<JournalRecordDto> {
    const res = await this.fetchRest(
      `/api/journals/${encodeURIComponent(journalId)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }
    );
    return (await res.json()) as JournalRecordDto;
  }

  async regenerateJournal(
    journalId: string,
    input: {
      sectionId?: string;
      writingStyle?: JournalWritingStyle;
      additionalNotes?: string;
      instruction?: string;
    }
  ): Promise<JournalRecordDto> {
    const res = await this.fetchRest(
      `/api/journals/${encodeURIComponent(journalId)}/regenerate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }
    );
    return (await res.json()) as JournalRecordDto;
  }

  async updateMediaPlacement(
    journalId: string,
    mediaId: string,
    input: {
      sectionId?: string | null;
      placementMode?: 'inline' | 'gallery' | 'document_card' | 'audio';
      placementStatus?: 'auto_placed' | 'suggested' | 'unassigned' | 'manual';
      caption?: string | null;
      positionOrder?: number;
    }
  ): Promise<JournalRecordDto> {
    const res = await this.fetchRest(
      `/api/journals/${encodeURIComponent(journalId)}/media/${encodeURIComponent(mediaId)}/placement`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }
    );
    return (await res.json()) as JournalRecordDto;
  }

  async deleteMedia(journalId: string, mediaId: string): Promise<void> {
    await this.fetchRest(
      `/api/journals/${encodeURIComponent(journalId)}/media/${encodeURIComponent(mediaId)}`,
      { method: 'DELETE' }
    );
  }

  async deleteJournal(journalId: string): Promise<void> {
    await this.fetchRest(`/api/journals/${encodeURIComponent(journalId)}`, {
      method: 'DELETE',
    });
  }

  async searchMemories(q: string): Promise<{
    query: string;
    results: MemorySearchResultDto[];
  }> {
    const qs = new URLSearchParams({
      q,
      workspaceId: this.workspaceId,
    });
    const res = await this.fetchRest(`/api/memories/search?${qs.toString()}`, {
      method: 'GET',
    });
    return (await res.json()) as {
      query: string;
      results: MemorySearchResultDto[];
    };
  }

  async getTimeline(): Promise<{
    timeline: MemoryTimelineItemDto[];
    connections: MemoryConnectionDto[];
  }> {
    const qs = new URLSearchParams({ workspaceId: this.workspaceId });
    const res = await this.fetchRest(
      `/api/memories/timeline?${qs.toString()}`,
      {
        method: 'GET',
      }
    );
    return (await res.json()) as {
      timeline: MemoryTimelineItemDto[];
      connections: MemoryConnectionDto[];
    };
  }

  async getSummary(params?: {
    period?: 'monthly' | 'yearly';
    year?: number;
    month?: number;
  }): Promise<{
    period: 'monthly' | 'yearly';
    year: number;
    month: number | null;
    entryCount: number;
    summary: string;
    highlights: string[];
  }> {
    const qs = new URLSearchParams({
      workspaceId: this.workspaceId,
      period: params?.period ?? 'monthly',
    });
    if (params?.year) qs.set('year', String(params.year));
    if (params?.month) qs.set('month', String(params.month));
    const res = await this.fetchRest(`/api/memories/summary?${qs.toString()}`, {
      method: 'GET',
    });
    return (await res.json()) as {
      period: 'monthly' | 'yearly';
      year: number;
      month: number | null;
      entryCount: number;
      summary: string;
      highlights: string[];
    };
  }

  async downloadJournalPdf(journalId: string): Promise<{
    blob: Blob;
    filename: string;
  }> {
    const res = await this.fetchRest(
      `/api/journals/${encodeURIComponent(journalId)}/export`,
      { method: 'GET' }
    );
    const disp = res.headers.get('content-disposition') ?? '';
    const match = disp.match(/filename="([^"]+)"/);
    return {
      blob: await res.blob(),
      filename: match?.[1] || 'lifepages_journal.pdf',
    };
  }

  getMediaFileUrl(journalId: string, mediaId: string): string {
    return `/api/journals/${encodeURIComponent(journalId)}/media/${encodeURIComponent(mediaId)}/file`;
  }
}
