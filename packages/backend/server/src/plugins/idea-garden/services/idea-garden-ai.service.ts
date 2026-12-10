import { Inject, Injectable, Logger, Optional } from '@nestjs/common';

import { Config } from '../../../base';
import {
  callGeminiEmbedding,
  callGeminiStructuredJson,
  resolveGeminiApiKey,
} from '../../research/services/gemini-client';
import type {
  AnalyzeIdeaGardenInput,
  DiscoverIdeaGardenInput,
} from '../schemas/idea-garden.schema';

export interface AiClusterSynthesis {
  clusterId: string;
  name: string;
  description: string;
  unexploredDirections: string[];
}

export interface AiConnectionSynthesis {
  sourceNodeId: string;
  targetNodeId: string;
  strength: number;
  tier: 'strong' | 'exploratory';
  relationshipType: 'synergy' | 'extension' | 'contrast' | 'foundation';
  explanation: string;
}

export interface AiEvolutionSynthesis {
  olderNodeId: string;
  newerNodeId: string;
  isEvolution: boolean;
  role: 'seed' | 'specialization' | 'extension' | 'pivot';
  summary: string;
}

export interface AiDiscoveryItem {
  kind:
    | 'combination'
    | 'extension'
    | 'missing_component'
    | 'unexplored_direction'
    | 'emerging_topic'
    | 'common_theme'
    | 'potential_relationship'
    | 'recurring_concept';
  title: string;
  description: string;
  whySuggested: string;
  relatedNodeIds: string[];
  strength: number;
}

const CLUSTER_AND_LINK_SCHEMA = {
  type: 'OBJECT',
  properties: {
    clusters: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          clusterId: { type: 'STRING' },
          name: { type: 'STRING' },
          description: { type: 'STRING' },
          unexploredDirections: { type: 'ARRAY', items: { type: 'STRING' } },
        },
        required: ['clusterId', 'name', 'description', 'unexploredDirections'],
      },
    },
    connections: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          sourceNodeId: { type: 'STRING' },
          targetNodeId: { type: 'STRING' },
          strength: { type: 'NUMBER' },
          tier: { type: 'STRING', enum: ['strong', 'exploratory'] },
          relationshipType: {
            type: 'STRING',
            enum: ['synergy', 'extension', 'contrast', 'foundation'],
          },
          explanation: { type: 'STRING' },
        },
        required: [
          'sourceNodeId',
          'targetNodeId',
          'strength',
          'tier',
          'relationshipType',
          'explanation',
        ],
      },
    },
    evolutions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          olderNodeId: { type: 'STRING' },
          newerNodeId: { type: 'STRING' },
          isEvolution: { type: 'BOOLEAN' },
          role: {
            type: 'STRING',
            enum: ['seed', 'specialization', 'extension', 'pivot'],
          },
          summary: { type: 'STRING' },
        },
        required: ['olderNodeId', 'newerNodeId', 'isEvolution', 'summary'],
      },
    },
  },
  required: ['clusters', 'connections', 'evolutions'],
};

const DISCOVERY_MODE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    suggestions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          kind: {
            type: 'STRING',
            enum: [
              'combination',
              'extension',
              'missing_component',
              'unexplored_direction',
              'emerging_topic',
              'common_theme',
              'potential_relationship',
              'recurring_concept',
            ],
          },
          title: { type: 'STRING' },
          description: { type: 'STRING' },
          whySuggested: { type: 'STRING' },
          relatedNodeIds: { type: 'ARRAY', items: { type: 'STRING' } },
          strength: { type: 'NUMBER' },
        },
        required: [
          'kind',
          'title',
          'description',
          'whySuggested',
          'relatedNodeIds',
          'strength',
        ],
      },
    },
  },
  required: ['suggestions'],
};

@Injectable()
export class IdeaGardenAiService {
  private readonly logger = new Logger(IdeaGardenAiService.name);

  constructor(@Optional() @Inject(Config) private readonly config?: Config) {}

  hasApiKey(): boolean {
    return Boolean(resolveGeminiApiKey(this.config));
  }

  async embedNodeText(text: string): Promise<number[] | null> {
    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey || !text.trim()) {
      return null;
    }

    try {
      return await callGeminiEmbedding({
        apiKey,
        text: text.slice(0, 6000),
        dimensions: 1024,
        logger: this.logger,
      });
    } catch (err) {
      this.logger.warn(
        `Embedding fallback triggered: ${err instanceof Error ? err.message : String(err)}`
      );
      return null;
    }
  }

  async synthesizeCanvasIntelligence(input: AnalyzeIdeaGardenInput): Promise<{
    clusters: AiClusterSynthesis[];
    connections: AiConnectionSynthesis[];
    evolutions: AiEvolutionSynthesis[];
  }> {
    const apiKey = resolveGeminiApiKey(this.config);
    if (
      !apiKey ||
      !input.includeAiSynthesis ||
      (input.clusters.length === 0 &&
        input.candidatePairs.length === 0 &&
        input.evolutionPairs.length === 0)
    ) {
      return { clusters: [], connections: [], evolutions: [] };
    }

    const clusterPayload = input.clusters.slice(0, 20).map(c => ({
      clusterId: c.id,
      preserveExistingName: Boolean(c.isCustomName && c.existingName),
      existingName: c.existingName ?? '',
      ideas: c.nodeTitles.map((t, idx) => ({
        title: t,
        excerpt: c.nodeExcerpts[idx] ?? '',
      })),
    }));

    const pairPayload = input.candidatePairs.slice(0, 14).map(p => ({
      sourceNodeId: p.sourceNodeId,
      targetNodeId: p.targetNodeId,
      sourceTitle: p.sourceTitle,
      sourceExcerpt: p.sourceExcerpt.slice(0, 320),
      targetTitle: p.targetTitle,
      targetExcerpt: p.targetExcerpt.slice(0, 320),
      semanticSimilarity: Number(p.similarity.toFixed(3)),
      isCrossCluster: p.isCrossCluster,
    }));

    const evolutionPayload = input.evolutionPairs.slice(0, 12).map(e => ({
      olderNodeId: e.olderNodeId,
      newerNodeId: e.newerNodeId,
      olderTitle: e.olderTitle,
      olderExcerpt: e.olderExcerpt.slice(0, 280),
      newerTitle: e.newerTitle,
      newerExcerpt: e.newerExcerpt.slice(0, 280),
      similarity: Number(e.similarity.toFixed(3)),
    }));

    const systemPrompt = `You are InkWise Idea Garden Intelligence.
Analyze dynamic idea clusters, cross-cluster hidden connections, and chronological idea evolution on a spatial canvas.
Rules:
1. NEVER invent hardcoded generic categories. Derive concise, evocative cluster names (2-4 words) directly from the member ideas. If preserveExistingName=true, keep existingName unchanged.
2. Provide a 1-2 sentence cluster description and 2-3 concrete unexploredDirections for each cluster.
3. For candidate cross-cluster pairs, explain WHY combining or linking them is insightful (e.g. shared latent mechanism, product synergy, complementary angle). Set strength (0.0-1.0) and tier ('strong' if >= 0.65 else 'exploratory'). Skip trivial or unrelated pairs by giving low strength < 0.3.
4. For evolutionPairs, evaluate whether the newer idea genuinely refines, specializes, or extends the older idea. Do NOT suggest merging them.`;

    const userPrompt = JSON.stringify({
      clusters: clusterPayload,
      candidatePairs: pairPayload,
      evolutionPairs: evolutionPayload,
    });

    try {
      const result = (await callGeminiStructuredJson({
        apiKey,
        systemPrompt,
        userPrompt,
        responseSchema: CLUSTER_AND_LINK_SCHEMA,
        temperature: 0.25,
        maxOutputTokens: 4096,
        logger: this.logger,
      })) as {
        clusters?: AiClusterSynthesis[];
        connections?: AiConnectionSynthesis[];
        evolutions?: AiEvolutionSynthesis[];
      };

      return {
        clusters: Array.isArray(result?.clusters) ? result.clusters : [],
        connections: Array.isArray(result?.connections)
          ? result.connections
          : [],
        evolutions: Array.isArray(result?.evolutions) ? result.evolutions : [],
      };
    } catch (err) {
      this.logger.warn(
        `Cluster/link AI synthesis fallback: ${err instanceof Error ? err.message : String(err)}`
      );
      return { clusters: [], connections: [], evolutions: [] };
    }
  }

  async generateDiscoverySuggestions(
    input: DiscoverIdeaGardenInput
  ): Promise<AiDiscoveryItem[]> {
    const apiKey = resolveGeminiApiKey(this.config);
    if (!apiKey || input.nodes.length < 2) {
      return [];
    }

    const systemPrompt = `You are InkWise Idea Garden Discovery Mode.
Given the user's current spatial documents, ideas, and clusters, propose 5-8 high-value creative discoveries covering:
- 'potential_relationship': related documents across clusters that are not yet connected
- 'emerging_topic': cohesive unclustered documents forming a new topic
- 'common_theme': shared cross-cluster themes bridging separate areas
- 'recurring_concept': frequently recurring concepts across multiple documents
- 'combination': combining 2+ ideas into a concrete new concept
- 'extension': a natural next capability or deeper question on an existing idea
- 'missing_component': a structural gap or bridge missing between current clusters
- 'unexplored_direction': an adjacent territory implied by multiple documents
Every suggestion MUST reference valid node IDs from the input in relatedNodeIds and include a clear whySuggested explanation. Never modify user connections automatically.`;

    const userPrompt = JSON.stringify({
      clusters: input.clusters.slice(0, 15).map(c => ({
        id: c.id,
        name: c.existingName ?? '',
        nodeIds: c.nodeIds,
      })),
      ideas: input.nodes.slice(0, 60).map(n => ({
        id: n.id,
        title: n.title,
        description: n.description.slice(0, 260),
        tags: n.tags,
      })),
    });

    try {
      const result = (await callGeminiStructuredJson({
        apiKey,
        systemPrompt,
        userPrompt,
        responseSchema: DISCOVERY_MODE_SCHEMA,
        temperature: 0.35,
        maxOutputTokens: 3072,
        logger: this.logger,
      })) as { suggestions?: AiDiscoveryItem[] };

      const validIds = new Set(input.nodes.map(n => n.id));
      return (Array.isArray(result?.suggestions) ? result.suggestions : [])
        .map(s => ({
          ...s,
          relatedNodeIds: (s.relatedNodeIds ?? []).filter(id =>
            validIds.has(id)
          ),
        }))
        .filter(s => s.title && s.description && s.whySuggested);
    } catch (err) {
      this.logger.warn(
        `Discovery Mode AI fallback: ${err instanceof Error ? err.message : String(err)}`
      );
      return [];
    }
  }
}
