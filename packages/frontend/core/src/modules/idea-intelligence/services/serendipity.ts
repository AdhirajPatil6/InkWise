import { Service, LiveData } from '@toeverything/infra';
import { IdeaContextTrackerService } from './context';
import type { IdeaNode } from './layout';
import type { Doc } from '@affine/core/modules/doc';

export interface SerendipitySuggestion {
  id: string;
  sourceIdeaIds: string[];
  suggestedText: string;
  confidence: number;
}

export class IdeaSerendipityService extends Service {
  readonly suggestions$ = new LiveData<SerendipitySuggestion[]>([]);

  constructor(
    private readonly contextTracker: IdeaContextTrackerService
  ) {
    super();
    
    // Periodically generate suggestions based on active context
    // In a real environment, this would listen to contextTracker.activeContext$
    // and run a debounced background job to find unexpected connections.
  }

  generateSuggestions(nodes: IdeaNode[], doc: Doc) {
    console.log("Generating serendipity suggestions...");
    const context = this.contextTracker.activeContext$.value;
    
    // Mock serendipity generation
    if (nodes.length >= 2) {
      // Pick two random nodes
      const idx1 = Math.floor(Math.random() * nodes.length);
      let idx2 = Math.floor(Math.random() * nodes.length);
      if (idx1 === idx2) idx2 = (idx2 + 1) % nodes.length;
      
      const node1 = nodes[idx1];
      const node2 = nodes[idx2];
      
      const block1 = doc.blockSuiteDoc.getBlock(node1.id);
      const block2 = doc.blockSuiteDoc.getBlock(node2.id);
      
      const text1 = block1?.model?.text?.toString() || 'Idea 1';
      const text2 = block2?.model?.text?.toString() || 'Idea 2';
      
      const suggestion: SerendipitySuggestion = {
        id: `sugg-${Date.now()}`,
        sourceIdeaIds: [node1.id, node2.id],
        suggestedText: `What if we combined ${text1.slice(0, 10)}... and ${text2.slice(0, 10)}...?`,
        confidence: 0.85
      };
      
      this.suggestions$.next([...this.suggestions$.value, suggestion]);
    }
  }
}
