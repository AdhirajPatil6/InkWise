import { z } from 'zod';

export const IdeaNodeInputSchema = z.object({
  id: z.string().min(1).max(160),
  kind: z.enum([
    'note',
    'edgeless-text',
    'shape',
    'linked-doc',
    'synced-doc',
    'image',
    'embed',
    'bookmark',
  ]),
  title: z.string().max(400),
  description: z.string().max(4000).default(''),
  tags: z.array(z.string().max(80)).max(30).default([]),
  fullText: z.string().max(8000),
  contentHash: z.string().min(1).max(160),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

export const ClusterInputSummarySchema = z.object({
  id: z.string().min(1),
  nodeIds: z.array(z.string()).min(1),
  existingName: z.string().optional(),
  isCustomName: z.boolean().optional(),
  nodeTitles: z.array(z.string()).max(30),
  nodeExcerpts: z.array(z.string()).max(30),
  mostConnectedTitle: z.string().optional(),
});

export const CrossClusterPairInputSchema = z.object({
  sourceNodeId: z.string().min(1),
  targetNodeId: z.string().min(1),
  sourceTitle: z.string().max(300),
  sourceExcerpt: z.string().max(1200),
  targetTitle: z.string().max(300),
  targetExcerpt: z.string().max(1200),
  similarity: z.number().min(-1).max(1),
  isCrossCluster: z.boolean(),
});

export const EvolutionPairInputSchema = z.object({
  olderNodeId: z.string().min(1),
  newerNodeId: z.string().min(1),
  olderTitle: z.string().max(300),
  olderExcerpt: z.string().max(1000),
  newerTitle: z.string().max(300),
  newerExcerpt: z.string().max(1000),
  similarity: z.number().min(0).max(1),
});

export const AnalyzeIdeaGardenSchema = z.object({
  nodes: z.array(IdeaNodeInputSchema).max(500),
  clusters: z.array(ClusterInputSummarySchema).max(80).default([]),
  candidatePairs: z.array(CrossClusterPairInputSchema).max(32).default([]),
  evolutionPairs: z.array(EvolutionPairInputSchema).max(24).default([]),
  includeEmbeddings: z.boolean().default(true),
  includeAiSynthesis: z.boolean().default(true),
});

export const DiscoverIdeaGardenSchema = z.object({
  nodes: z.array(IdeaNodeInputSchema).max(500),
  clusters: z.array(ClusterInputSummarySchema).max(60).default([]),
  existingConnections: z
    .array(z.object({ sourceNodeId: z.string(), targetNodeId: z.string() }))
    .max(500)
    .default([]),
});

export const UpdateIdeaGardenStateSchema = z.object({
  organizationMode: z.enum(['manual', 'auto']).optional(),
  discoveryEnabled: z.boolean().optional(),
  evolutionOverlayEnabled: z.boolean().optional(),
  clusters: z.array(z.record(z.unknown())).optional(),
  evolutionChains: z.array(z.record(z.unknown())).optional(),
  excludedNodeIds: z.array(z.string()).optional(),
  lockedNodeIds: z.array(z.string()).optional(),
  rejectedConnectionKeys: z.array(z.string()).optional(),
  manualClusterOverrides: z.record(z.string()).optional(),
});

export const RespondSuggestionSchema = z.object({
  action: z.enum(['accept', 'reject', 'dismiss']),
  connectorElementId: z.string().optional(),
});

export const SaveOrganizationRunSchema = z.object({
  trigger: z.enum(['auto', 'reorganize_all', 'cluster_move']),
  positionsBefore: z.record(z.string()),
  clustersBefore: z.array(z.record(z.unknown())).default([]),
});

export type AnalyzeIdeaGardenInput = z.infer<typeof AnalyzeIdeaGardenSchema>;
export type DiscoverIdeaGardenInput = z.infer<typeof DiscoverIdeaGardenSchema>;
export type UpdateIdeaGardenStateInput = z.infer<
  typeof UpdateIdeaGardenStateSchema
>;
export type SaveOrganizationRunInput = z.infer<
  typeof SaveOrganizationRunSchema
>;
