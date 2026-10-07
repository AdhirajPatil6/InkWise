import { Service } from '@toeverything/infra';
import type { Doc } from '@affine/core/modules/doc';
import { IdeaEmbeddingService } from './embedding';
import { IdeaLayoutService, IdeaNode } from './layout';

export class IdeaIntelligenceService extends Service {
  constructor(
    private readonly embeddingService: IdeaEmbeddingService,
    private readonly layoutService: IdeaLayoutService
  ) {
    super();
  }

  // Analyzes nodes, computes embeddings if necessary, and organizes them
  async autoOrganize(nodes: IdeaNode[], doc: Doc): Promise<IdeaNode[]> {
    console.log('Auto-organizing Idea Garden...');
    
    // Step 1: Compute missing embeddings
    for (const node of nodes) {
      if (!node.embedding) {
        // Extract text from the node block (assuming it's a note block)
        const block = doc.blockSuiteDoc.getBlock(node.id);
        const text = block?.model?.text?.toString() || '';
        if (text) {
          node.embedding = await this.embeddingService.createEmbedding(text);
        } else {
          // fallback
          node.embedding = new Array(128).fill(0);
        }
      }
    }

    // Step 2: Compute pairwise similarities
    const similarities = new Map<string, number>();
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        if (nodes[i].embedding && nodes[j].embedding) {
          const sim = this.embeddingService.calculateCosineSimilarity(
            nodes[i].embedding!, 
            nodes[j].embedding!
          );
          similarities.set(`${nodes[i].id}-${nodes[j].id}`, sim);
        }
      }
    }

    // Step 3: Run force-directed layout
    const updatedNodes = this.layoutService.applyForceLayout(nodes, similarities);
    
    return updatedNodes;
  }
}
