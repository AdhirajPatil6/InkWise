import { LiveData, Service } from '@toeverything/infra';

import type { DefaultServerService, ServersService } from '../../cloud';
import type { GlobalContextService } from '../../global-context';
import type { WritingDnaOverviewDto } from '../types';

export class WritingDnaService extends Service {
  readonly overview$ = new LiveData<WritingDnaOverviewDto | null>(null);
  readonly loading$ = new LiveData<boolean>(false);
  readonly error$ = new LiveData<string | null>(null);

  constructor(
    private readonly serversService: ServersService,
    private readonly defaultServerService: DefaultServerService,
    private readonly globalContextService: GlobalContextService
  ) {
    super();
  }

  get activeWorkspaceId(): string | null {
    return this.globalContextService.globalContext.workspaceId.get() ?? null;
  }

  private async fetchRest(path: string, init?: RequestInit): Promise<Response> {
    const serverId = this.globalContextService.globalContext.serverId.get();
    const server =
      (serverId ? this.serversService.server$(serverId).value : null) ??
      this.defaultServerService.server;
    const res = await server.fetch(path, init);
    if (!res.ok) {
      let msg = `Writing DNA request failed (HTTP ${res.status})`;
      try {
        const data = (await res.json()) as { message?: string | string[] };
        if (Array.isArray(data?.message)) msg = data.message.join(', ');
        else if (typeof data?.message === 'string') msg = data.message;
      } catch {
        // fallback message
      }
      throw new Error(msg);
    }
    return res;
  }

  async refreshOverview(): Promise<WritingDnaOverviewDto> {
    this.loading$.next(true);
    this.error$.next(null);
    try {
      const res = await this.fetchRest('/api/writing-dna/overview', {
        method: 'GET',
      });
      const data = (await res.json()) as WritingDnaOverviewDto;
      this.overview$.next(data);
      return data;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to load Writing DNA.';
      this.error$.next(msg);
      throw err;
    } finally {
      this.loading$.next(false);
    }
  }

  async updatePreferences(input: {
    personalizationEnabled?: boolean;
    learningEnabled?: boolean;
    consistencyCheckEnabled?: boolean;
    manualContextKey?: string | null;
    featureConfig?: Record<string, boolean>;
    excludedDocIds?: string[];
  }): Promise<void> {
    await this.fetchRest('/api/writing-dna/preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    await this.refreshOverview();
  }

  async createCustomProfile(input: {
    contextKey: string;
    label: string;
  }): Promise<void> {
    await this.fetchRest('/api/writing-dna/profiles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    await this.refreshOverview();
  }

  async updateProfile(
    contextKey: string,
    input: {
      label?: string;
      vocabularyDna?: Record<string, unknown>;
      toneDna?: Record<string, unknown>;
      structureDna?: Record<string, unknown>;
      explanationDna?: Record<string, unknown>;
      removePreferenceItem?: {
        pillar: 'vocabulary' | 'grammar' | 'expression' | 'explanation';
        field: string;
        value: string;
      };
    }
  ): Promise<void> {
    await this.fetchRest(
      `/api/writing-dna/profiles/${encodeURIComponent(contextKey)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }
    );
    await this.refreshOverview();
  }

  async ingestSample(input: {
    text: string;
    contextKey?: string;
    sourceType?: 'manual_sample' | 'external_opt_in';
  }): Promise<{ duplicate: boolean; aiBlocksSkipped: number }> {
    const res = await this.fetchRest('/api/writing-dna/samples', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const out = (await res.json()) as {
      duplicate: boolean;
      aiBlocksSkipped: number;
    };
    await this.refreshOverview();
    return out;
  }

  async deleteSample(sampleId: string): Promise<void> {
    await this.fetchRest(
      `/api/writing-dna/samples/${encodeURIComponent(sampleId)}`,
      { method: 'DELETE' }
    );
    await this.refreshOverview();
  }

  async analyzeWorkspace(
    workspaceId: string
  ): Promise<{ processed: number; learned: number }> {
    const res = await this.fetchRest(
      `/api/writing-dna/workspaces/${encodeURIComponent(workspaceId)}/analyze`,
      { method: 'POST' }
    );
    const out = (await res.json()) as { processed: number; learned: number };
    await this.refreshOverview();
    return out;
  }

  async resetProfile(contextKey?: string): Promise<void> {
    await this.fetchRest('/api/writing-dna/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(contextKey ? { contextKey } : {}),
    });
    await this.refreshOverview();
  }
}
