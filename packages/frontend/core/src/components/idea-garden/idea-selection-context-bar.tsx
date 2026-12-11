import type { Doc } from '@affine/core/modules/doc';
import {
  type ExtractedIdeaNode,
  type IdeaGardenDocSnapshot,
  IdeaIntelligenceService,
} from '@affine/core/modules/idea-intelligence';
import { KnowledgeGapService } from '@affine/core/modules/knowledge-gap';
import { WorkbenchService } from '@affine/core/modules/workbench';
import { useService, useServiceOptional } from '@toeverything/infra';
import { useState } from 'react';

import * as styles from './idea-garden.css';

export interface IdeaSelectionContextBarProps {
  doc: Doc;
  snapshot: IdeaGardenDocSnapshot;
  selectedNode: ExtractedIdeaNode;
}

export const IdeaSelectionContextBar = ({
  doc,
  snapshot,
  selectedNode,
}: IdeaSelectionContextBarProps) => {
  const intelligence = useService(IdeaIntelligenceService);
  const gapService = useServiceOptional(KnowledgeGapService);
  const workbenchService = useServiceOptional(WorkbenchService);
  const [savedToBin, setSavedToBin] = useState(false);

  const primaryCluster = snapshot.clusters.find(c =>
    c.nodeIds.includes(selectedNode.id)
  );
  const secondaryClusters = snapshot.clusters.filter(c =>
    c.secondaryNodeIds.includes(selectedNode.id)
  );
  const aiLinkCount = snapshot.connections.filter(
    c =>
      c.status === 'pending' &&
      (c.sourceNodeId === selectedNode.id || c.targetNodeId === selectedNode.id)
  ).length;

  return (
    <div
      className={styles.selectionPillBar}
      data-testid="idea-selection-context-bar"
    >
      <span
        style={{
          fontWeight: 600,
          maxWidth: 160,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {selectedNode.title}
      </span>

      <select
        aria-label="Move idea to cluster"
        value={primaryCluster?.id ?? ''}
        onChange={e =>
          void intelligence.assignNodeToCluster(
            doc,
            selectedNode.id,
            e.target.value || null
          )
        }
        style={{
          fontSize: 12,
          borderRadius: 6,
          border: '1px solid var(--affine-border-color)',
          backgroundColor: 'var(--affine-background-primary-color)',
          color: 'var(--affine-text-primary-color)',
          padding: '2px 6px',
        }}
      >
        <option value="">Exploratory Zone (Unclustered)</option>
        {snapshot.clusters.map(c => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>

      {secondaryClusters.length > 0 && (
        <span
          style={{
            fontSize: 11,
            color: 'var(--affine-text-secondary-color)',
          }}
        >
          +{secondaryClusters.length} related
        </span>
      )}

      {aiLinkCount > 0 && (
        <span style={{ fontSize: 11, color: '#7c3aed', fontWeight: 600 }}>
          {aiLinkCount} AI link{aiLinkCount > 1 ? 's' : ''}
        </span>
      )}

      <button
        type="button"
        className={styles.subtleActionBtn}
        onClick={() =>
          void intelligence.toggleFavoriteNode(doc, selectedNode.id)
        }
        title="Favorite or unfavorite this item in Library View"
      >
        {selectedNode.isFavorite ? '★ Favorited' : '☆ Favorite'}
      </button>

      {gapService && (
        <button
          type="button"
          className={styles.subtleActionBtn}
          onClick={() => {
            gapService
              .addSnippetToBin({
                sourceId: selectedNode.id,
                sourceKind: 'canvas_node',
                sourceTitle: selectedNode.title,
                docId: selectedNode.linkedDocId ?? doc.id,
                blockId: selectedNode.id,
                excerpt: selectedNode.fullText || selectedNode.title,
                tags: selectedNode.tags,
              })
              .then(() => {
                setSavedToBin(true);
                setTimeout(() => setSavedToBin(false), 1800);
              })
              .catch(() => undefined);
          }}
          title="Save selected canvas card excerpt to Research Bin for scoped Knowledge Gap Analysis"
        >
          {savedToBin ? 'Saved to Bin ✓' : '+ Research Bin'}
        </button>
      )}

      {selectedNode.linkedDocId && workbenchService?.workbench && (
        <button
          type="button"
          className={styles.primaryActionBtn}
          onClick={() => {
            if (selectedNode.linkedDocId) {
              workbenchService.workbench.openDoc(selectedNode.linkedDocId);
            }
          }}
          title="Open original workspace document"
        >
          Open Doc
        </button>
      )}

      <button
        type="button"
        className={styles.subtleActionBtn}
        onClick={() => void intelligence.toggleLockNode(doc, selectedNode.id)}
        title="Pin/unpin idea position during Auto-Organization"
      >
        {selectedNode.isLocked ? 'Pinned' : 'Pin'}
      </button>

      <button
        type="button"
        className={styles.subtleActionBtn}
        onClick={() =>
          void intelligence.toggleExcludeNode(doc, selectedNode.id)
        }
        title="Exclude or include this idea in automatic organization"
      >
        {selectedNode.isExcluded ? 'Excluded' : 'Exclude'}
      </button>
    </div>
  );
};
