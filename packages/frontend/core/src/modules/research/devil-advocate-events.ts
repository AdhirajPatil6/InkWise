import { Subject } from 'rxjs';

export interface DevilAdvocateSelectionAnchor {
  docId: string;
  selectedText: string;
  from: { blockId: string; index: number; length: number };
  to: { blockId: string; index: number; length: number } | null;
  blockIds: string[];
}

export const devilAdvocateEvents = {
  /* eslint-disable rxjs/finnish */
  requestAnalyze: new Subject<DevilAdvocateSelectionAnchor>(),
  /* eslint-enable rxjs/finnish */
};
