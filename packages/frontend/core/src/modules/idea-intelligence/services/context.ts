import { Service, LiveData } from '@toeverything/infra';
import type { Doc } from '@affine/core/modules/doc';

// Context of what the user is currently writing
export interface WritingContext {
  docId: string;
  recentText: string;
  keywords: string[];
}

export class IdeaContextTrackerService extends Service {
  readonly activeContext$ = new LiveData<WritingContext | null>(null);

  // Called periodically or on save to update the current writing context
  updateContext(doc: Doc) {
    // Basic extraction: get all text from the doc (in a real implementation, 
    // we would extract just the recently modified blocks or the cursor context)
    const blocks = Array.from(doc.blockSuiteDoc.blocks.values());
    
    // Simplistic extraction of last 1000 chars for context
    let fullText = '';
    for (const block of blocks) {
      if (block.model?.text) {
        fullText += block.model.text.toString() + '\n';
      }
    }
    
    const recentText = fullText.slice(-1000);
    
    // Very basic keyword extraction (mock)
    const words = recentText.split(/\W+/).filter(w => w.length > 4);
    const keywords = [...new Set(words)].slice(0, 5);
    
    this.activeContext$.next({
      docId: doc.id,
      recentText,
      keywords
    });
    
    console.log('Writing context updated for:', doc.id, keywords);
  }
}
