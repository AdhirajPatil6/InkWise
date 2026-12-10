export type OrganizationMode = 'manual' | 'auto';

export type IdeaGardenViewMode = 'galaxy' | 'library' | 'focus';

export type AutoOrganizeStrategy =
  | 'balanced'
  | 'topic'
  | 'timeline'
  | 'connections';

export type IdeaNodeKind =
  | 'note'
  | 'edgeless-text'
  | 'shape'
  | 'linked-doc'
  | 'synced-doc'
  | 'image'
  | 'embed'
  | 'bookmark';

export interface IdeaBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ExtractedIdeaNode {
  id: string;
  kind: IdeaNodeKind;
  title: string;
  description: string;
  tags: string[];
  fullText: string;
  contentHash: string;
  xywh: IdeaBounds;
  createdAt: string;
  updatedAt: string;
  permanentNeighborIds: string[];
  isLocked: boolean;
  isExcluded: boolean;
  linkedDocId?: string;
  externalUrl?: string;
  isFavorite?: boolean;
}

export interface ClusterSubtopic {
  id: string;
  name: string;
  nodeIds: string[];
}

export interface ClusterRelationshipSummary {
  sourceNodeId: string;
  targetNodeId: string;
  sourceTitle: string;
  targetTitle: string;
  strength: number;
  isCrossCluster: boolean;
}

export interface ClusterInsights {
  mostConnectedNodeId: string | null;
  strongestRelationships: ClusterRelationshipSummary[];
  recentNodeIds: string[];
  unexploredDirections: string[];
}

export interface IdeaCluster {
  id: string;
  name: string;
  isCustomName: boolean;
  description: string;
  colorIndex: number;
  nodeIds: string[];
  secondaryNodeIds: string[];
  centroid: { x: number; y: number };
  bounds: IdeaBounds;
  isCollapsed: boolean;
  collapsedAnchor?: { x: number; y: number };
  subtopics?: ClusterSubtopic[];
  insights: ClusterInsights;
}

export type ConnectionTier = 'strong' | 'exploratory';
export type ConnectionRelationshipType =
  | 'synergy'
  | 'extension'
  | 'contrast'
  | 'foundation';

export interface DiscoveredConnection {
  id: string;
  pairKey: string;
  sourceNodeId: string;
  targetNodeId: string;
  strength: number;
  tier: ConnectionTier;
  relationshipType: ConnectionRelationshipType;
  explanation: string;
  isCrossCluster: boolean;
  status: 'pending' | 'accepted' | 'rejected';
  connectorElementId?: string | null;
}

export interface EvolutionStep {
  nodeId: string;
  title: string;
  timestamp: string;
  role: 'seed' | 'specialization' | 'extension' | 'pivot';
}

export interface EvolutionChain {
  id: string;
  title: string;
  summary: string;
  steps: EvolutionStep[];
}

export type DiscoverySuggestionKind =
  | 'combination'
  | 'extension'
  | 'missing_component'
  | 'unexplored_direction'
  | 'emerging_topic'
  | 'common_theme'
  | 'potential_relationship'
  | 'recurring_concept';

export interface DiscoverySuggestion {
  id: string;
  kind: DiscoverySuggestionKind;
  title: string;
  description: string;
  whySuggested: string;
  relatedNodeIds: string[];
  strength: number;
  status: 'pending' | 'accepted' | 'dismissed';
}

export interface OrganizationSnapshot {
  id: string;
  timestamp: number;
  trigger: 'auto' | 'reorganize_all' | 'cluster_move';
  strategy?: AutoOrganizeStrategy;
  positions: Record<string, string>;
  clusters: IdeaCluster[];
}

export interface IdeaGardenDocSnapshot {
  docId: string;
  mode: OrganizationMode;
  activeView: IdeaGardenViewMode;
  organizeStrategy: AutoOrganizeStrategy;
  focusedClusterId: string | null;
  collapsedFocusBranchIds: string[];
  favoriteNodeIds: string[];
  searchQuery: string;
  discoveryEnabled: boolean;
  evolutionOverlayEnabled: boolean;
  showConnectionWires: boolean;
  isAnalyzing: boolean;
  aiAvailable: boolean;
  lastError: string | null;
  nodes: ExtractedIdeaNode[];
  clusters: IdeaCluster[];
  unclusteredNodeIds: string[];
  connections: DiscoveredConnection[];
  evolutionChains: EvolutionChain[];
  discoverySuggestions: DiscoverySuggestion[];
  excludedNodeIds: string[];
  lockedNodeIds: string[];
  rejectedConnectionKeys: string[];
  manualClusterOverrides: Record<string, string>;
  canUndo: boolean;
  selectedClusterId: string | null;
  selectedNodeId: string | null;
}
