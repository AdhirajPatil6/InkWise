import { Service } from '@toeverything/infra';

import type { CacheStorage } from '../../storage';
import type { ExtractedIdeaNode } from '../types';
import { hashString } from './extractor';

const LOCAL_VECTOR_DIM = 512;

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'that',
  'with',
  'this',
  'from',
  'into',
  'your',
  'have',
  'will',
  'what',
  'when',
  'where',
  'which',
  'about',
  'there',
  'their',
  'these',
  'those',
  'could',
  'would',
  'should',
  'using',
  'based',
  'through',
  'between',
  'more',
  'than',
  'also',
  'some',
  'such',
  'only',
  'over',
  'idea',
  'ideas',
  'note',
  'notes',
]);

// Lightweight semantic synonym normalization so related terms align even offline
const CONCEPT_GROUPS: Record<string, string> = {
  ai: 'artificial_intelligence',
  llm: 'artificial_intelligence',
  ml: 'artificial_intelligence',
  model: 'artificial_intelligence',
  neural: 'artificial_intelligence',
  intelligent: 'artificial_intelligence',
  automation: 'automate',
  automated: 'automate',
  automating: 'automate',
  learn: 'education',
  learning: 'education',
  study: 'education',
  student: 'education',
  students: 'education',
  tutoring: 'education',
  curriculum: 'education',
  school: 'education',
  course: 'education',
  game: 'gamification',
  gamify: 'gamification',
  gamified: 'gamification',
  reward: 'gamification',
  rewards: 'gamification',
  badge: 'gamification',
  streak: 'gamification',
  productivity: 'workflow',
  habits: 'workflow',
  habit: 'workflow',
  task: 'workflow',
  tasks: 'workflow',
  planner: 'workflow',
  schedule: 'workflow',
  tracking: 'analytics',
  tracker: 'analytics',
  metrics: 'analytics',
  analytics: 'analytics',
  performance: 'analytics',
  detection: 'analysis',
  personalized: 'adaptive',
  adaptive: 'adaptive',
  customize: 'adaptive',
  health: 'wellness',
  fitness: 'wellness',
  sleep: 'wellness',
  nutrition: 'wellness',
  finance: 'economics',
  budget: 'economics',
  pricing: 'economics',
  revenue: 'economics',
  design: 'interface',
  ux: 'interface',
  ui: 'interface',
  visual: 'interface',
};

export function tokenizeSemanticTerms(text: string): string[] {
  const rawTokens = text
    .toLowerCase()
    .replace(/[^a-z0-9_#\s-]/g, ' ')
    .split(/\s+/)
    .map(t => t.replace(/^#+/, '').trim())
    .filter(t => t.length >= 2 && !STOP_WORDS.has(t));

  const normalized: string[] = [];
  for (const token of rawTokens) {
    const stem =
      token.endsWith('ing') && token.length > 5
        ? token.slice(0, -3)
        : token.endsWith('s') && token.length > 4
          ? token.slice(0, -1)
          : token;
    normalized.push(token);
    if (CONCEPT_GROUPS[token]) {
      normalized.push(CONCEPT_GROUPS[token]);
    } else if (CONCEPT_GROUPS[stem]) {
      normalized.push(CONCEPT_GROUPS[stem]);
    }
  }

  // Add bigrams for multi-word phrase similarity (mildly weighted)
  for (let i = 0; i < rawTokens.length - 1; i++) {
    normalized.push(`bi:${rawTokens[i]}_${rawTokens[i + 1]}`);
  }

  return normalized;
}

function stableIndex(term: string, dim: number): number {
  let hash = 2166136261;
  for (let i = 0; i < term.length; i++) {
    hash ^= term.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % dim;
}

function stableSign(term: string): number {
  const h = hashString(term);
  return h.charCodeAt(0) % 2 === 0 ? 1 : -1;
}

function normalizeVector(vec: number[]): number[] {
  let normSq = 0;
  for (let i = 0; i < vec.length; i++) {
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm === 0) return vec;
  return vec.map(v => v / norm);
}

export class IdeaEmbeddingService extends Service {
  private readonly memoryCache = new Map<string, number[]>();

  constructor(private readonly cacheStorage?: CacheStorage) {
    super();
  }

  private cacheKey(docId: string, nodeId: string, contentHash: string) {
    return `idea-garden:emb:${docId}:${nodeId}:${contentHash}`;
  }

  private get hasCacheStorage(): boolean {
    return Boolean(
      this.cacheStorage &&
      typeof this.cacheStorage.get === 'function' &&
      typeof this.cacheStorage.set === 'function'
    );
  }

  async getCachedEmbedding(
    docId: string,
    nodeId: string,
    contentHash: string
  ): Promise<number[] | null> {
    const key = this.cacheKey(docId, nodeId, contentHash);
    const inMem = this.memoryCache.get(key);
    if (inMem) return inMem;

    if (this.hasCacheStorage && this.cacheStorage) {
      const stored = await this.cacheStorage.get<number[]>(key);
      if (Array.isArray(stored) && stored.length > 0) {
        this.memoryCache.set(key, stored);
        return stored;
      }
    }
    return null;
  }

  async setCachedEmbedding(
    docId: string,
    nodeId: string,
    contentHash: string,
    embedding: number[]
  ): Promise<void> {
    const key = this.cacheKey(docId, nodeId, contentHash);
    this.memoryCache.set(key, embedding);
    if (this.hasCacheStorage && this.cacheStorage) {
      await this.cacheStorage.set(key, embedding).catch(() => undefined);
    }
  }

  /**
   * Computes corpus-aware TF-IDF + concept-normalized semantic embeddings locally
   * so offline/local workspaces get genuine semantic similarity without random hashes.
   */
  computeLocalEmbeddings(nodes: ExtractedIdeaNode[]): Map<string, number[]> {
    const docTokens = new Map<string, string[]>();
    const df = new Map<string, number>();

    for (const node of nodes) {
      const text = `${node.title} ${node.title} ${node.tags.join(' ')} ${node.description}`;
      const tokens = tokenizeSemanticTerms(text);
      docTokens.set(node.id, tokens);
      for (const uniqueTerm of new Set(tokens)) {
        df.set(uniqueTerm, (df.get(uniqueTerm) ?? 0) + 1);
      }
    }

    const totalDocs = Math.max(1, nodes.length);
    const vectors = new Map<string, number[]>();

    for (const node of nodes) {
      const tokens = docTokens.get(node.id) ?? [];
      const tf = new Map<string, number>();
      for (const tok of tokens) {
        tf.set(tok, (tf.get(tok) ?? 0) + 1);
      }

      const vec = new Array<number>(LOCAL_VECTOR_DIM).fill(0);
      for (const [term, count] of tf.entries()) {
        const docFreq = df.get(term) ?? 1;
        const idf = 1 + Math.log((totalDocs + 1) / (docFreq + 1)) * 0.6;
        const isBigram = term.startsWith('bi:');
        const isConcept = Object.values(CONCEPT_GROUPS).includes(term);
        const termScale = isBigram ? 0.55 : isConcept ? 1.35 : 1.0;
        const weight = (1 + Math.log(count)) * idf * termScale;
        const idx = stableIndex(term, LOCAL_VECTOR_DIM);
        vec[idx] += weight * stableSign(term);
      }

      vectors.set(node.id, normalizeVector(vec));
    }

    return vectors;
  }

  async resolveEmbeddings(
    docId: string,
    nodes: ExtractedIdeaNode[],
    cloudEmbeddings?: Record<string, number[]>
  ): Promise<Map<string, number[]>> {
    const resolved = new Map<string, number[]>();
    const localVectors = this.computeLocalEmbeddings(nodes);

    for (const node of nodes) {
      const cloudVec = cloudEmbeddings?.[node.id];
      if (Array.isArray(cloudVec) && cloudVec.length > 0) {
        const norm = normalizeVector(cloudVec);
        resolved.set(node.id, norm);
        await this.setCachedEmbedding(docId, node.id, node.contentHash, norm);
        continue;
      }

      const cached = await this.getCachedEmbedding(
        docId,
        node.id,
        node.contentHash
      );
      if (cached && cached.length > 0) {
        // Prefer high-dim cached cloud embeddings when available; recompute local TF-IDF if corpus changed
        if (cached.length > LOCAL_VECTOR_DIM) {
          resolved.set(node.id, cached);
          continue;
        }
      }

      const localVec =
        localVectors.get(node.id) ?? new Array(LOCAL_VECTOR_DIM).fill(0);
      resolved.set(node.id, localVec);
    }

    return resolved;
  }

  calculateCosineSimilarity(vecA: number[], vecB: number[]): number {
    if (!vecA.length || vecA.length !== vecB.length) return 0;
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < vecA.length; i++) {
      dot += vecA[i] * vecB[i];
      normA += vecA[i] * vecA[i];
      normB += vecB[i] * vecB[i];
    }
    if (normA === 0 || normB === 0) return 0;
    return Math.max(
      -1,
      Math.min(1, dot / (Math.sqrt(normA) * Math.sqrt(normB)))
    );
  }

  buildSimilarityMatrix(
    nodes: ExtractedIdeaNode[],
    embeddings: Map<string, number[]>
  ): Map<string, number> {
    const matrix = new Map<string, number>();

    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const embA = embeddings.get(a.id);
        const embB = embeddings.get(b.id);
        const semanticSim =
          embA && embB && embA.length === embB.length
            ? Math.max(0, this.calculateCosineSimilarity(embA, embB))
            : 0;

        // Tag Jaccard boost
        const tagsA = new Set(a.tags);
        const tagsB = new Set(b.tags);
        let sharedTags = 0;
        for (const t of tagsA) {
          if (tagsB.has(t)) sharedTags++;
        }
        const unionTags = tagsA.size + tagsB.size - sharedTags;
        const tagBoost = unionTags > 0 ? (sharedTags / unionTags) * 0.25 : 0;

        // Permanent connector affinity boost
        const connected =
          a.permanentNeighborIds.includes(b.id) ||
          b.permanentNeighborIds.includes(a.id)
            ? 0.25
            : 0;

        const combined = Math.min(1, semanticSim + tagBoost + connected);
        const key = a.id < b.id ? `${a.id}::${b.id}` : `${b.id}::${a.id}`;
        matrix.set(key, combined);
      }
    }

    return matrix;
  }

  getPairSimilarity(
    matrix: Map<string, number>,
    nodeAId: string,
    nodeBId: string
  ): number {
    const key =
      nodeAId < nodeBId ? `${nodeAId}::${nodeBId}` : `${nodeBId}::${nodeAId}`;
    return matrix.get(key) ?? 0;
  }
}
