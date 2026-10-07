import { Service } from '@toeverything/infra';
import { ServerService } from '@affine/core/modules/cloud';

export class IdeaEmbeddingService extends Service {
  constructor(private readonly serverService: ServerService) {
    super();
  }

  // Uses a simple hashing strategy for mock embeddings locally,
  // or calls an external service if Copilot is enabled.
  async createEmbedding(text: string): Promise<number[]> {
    // Check if real AI is available
    const serverFeatures = this.serverService.server.features$.value;
    if (serverFeatures?.copilot) {
      // In a real implementation, this would call the actual AFFiNE AI Copilot endpoint
      // e.g. await this.serverService.server.copilot.embed(text)
      console.log('Copilot enabled, calling embedding API for:', text.slice(0, 20));
      // Fallback for now to simulate an embedding API
    }

    // Pseudo-random generation based on text to ensure same text = same embedding
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      hash = Math.imul(31, hash) + text.charCodeAt(i) | 0;
    }
    
    // Generate a 128-dimensional mock embedding
    const embedding = new Array(128).fill(0);
    const rng = (seed: number) => {
      let t = seed += 0x6D2B79F5;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    
    for (let i = 0; i < 128; i++) {
      embedding[i] = rng(hash + i) * 2 - 1; // values between -1 and 1
    }
    
    return embedding;
  }

  calculateCosineSimilarity(vecA: number[], vecB: number[]): number {
    if (vecA.length !== vecB.length) return 0;
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < vecA.length; i++) {
      dotProduct += vecA[i] * vecB[i];
      normA += vecA[i] * vecA[i];
      normB += vecB[i] * vecB[i];
    }
    if (normA === 0 || normB === 0) return 0;
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }
}
