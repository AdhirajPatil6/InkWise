import { Service } from '@toeverything/infra';
import type { Doc } from '@affine/core/modules/doc';
import { IdeaEmbeddingService } from './embedding';

export class IdeaEvolutionService extends Service {
  constructor(
    private readonly embeddingService: IdeaEmbeddingService
  ) {
    super();
  }

  // Suggests merging two ideas if they are highly similar
  async suggestMerges(doc: Doc): Promise<{sourceId: string, targetId: string, confidence: number}[]> {
    console.log("Checking for merge candidates...");
    // Mock implementation
    return [];
  }

  // Analyzes an idea to see if it has grown too large and should be split
  async suggestSplits(doc: Doc, ideaId: string): Promise<string[]> {
    console.log("Analyzing idea for potential splits...");
    const block = doc.blockSuiteDoc.getBlock(ideaId);
    const text = block?.model?.text?.toString() || '';
    
    // Simplistic check: if text is over 500 characters, suggest split
    if (text.length > 500) {
      // Mock returning potential split points
      return [
        text.slice(0, Math.floor(text.length / 2)),
        text.slice(Math.floor(text.length / 2))
      ];
    }
    
    return [];
  }
}
