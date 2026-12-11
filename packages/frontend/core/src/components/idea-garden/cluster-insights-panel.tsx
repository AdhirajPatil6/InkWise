import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import type { Doc } from '@affine/core/modules/doc';
import {
  type IdeaCluster,
  type IdeaGardenDocSnapshot,
  IdeaIntelligenceService,
} from '@affine/core/modules/idea-intelligence';
import { Bound } from '@blocksuite/global/gfx';
import { GfxControllerIdentifier } from '@blocksuite/std/gfx';
import { useService } from '@toeverything/infra';
import { useEffect, useState } from 'react';

import * as styles from './idea-garden.css';

export interface ClusterInsightsPanelProps {
  doc: Doc;
  editorContainer: AffineEditorContainer;
  snapshot: IdeaGardenDocSnapshot;
  cluster: IdeaCluster;
}

export const ClusterInsightsPanel = ({
  doc,
  editorContainer,
  snapshot,
  cluster,
}: ClusterInsightsPanelProps) => {
  const intelligence = useService(IdeaIntelligenceService);
  const [nameInput, setNameInput] = useState(cluster.name);

  useEffect(() => {
    setNameInput(cluster.name);
  }, [cluster.id, cluster.name]);

  const nodeById = new Map(snapshot.nodes.map(n => [n.id, n]));
  const mostConnected = cluster.insights.mostConnectedNodeId
    ? nodeById.get(cluster.insights.mostConnectedNodeId)
    : null;
  const recentNodes = cluster.insights.recentNodeIds
    .map(id => nodeById.get(id))
    .filter((n): n is NonNullable<typeof n> => Boolean(n));

  const focusNode = (nodeId: string) => {
    const node = nodeById.get(nodeId);
    const gfx = editorContainer.std?.get(GfxControllerIdentifier);
    if (!node || !gfx) return;
    const bound = new Bound(
      node.xywh.x - 100,
      node.xywh.y - 100,
      node.xywh.w + 200,
      node.xywh.h + 200
    );
    gfx.viewport.setViewportByBound(bound, [40, 40, 40, 40], true);
  };

  return (
    <aside
      className={styles.sidePanel}
      data-testid="cluster-insights-panel"
      aria-label="Cluster Insights"
    >
      <div className={styles.panelHeader}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <input
            value={nameInput}
            onChange={e => setNameInput(e.target.value)}
            onBlur={() => {
              if (nameInput.trim() && nameInput.trim() !== cluster.name) {
                intelligence
                  .renameCluster(doc, cluster.id, nameInput)
                  .catch(() => undefined);
              }
            }}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                intelligence
                  .renameCluster(doc, cluster.id, nameInput)
                  .catch(() => undefined);
                (e.target as HTMLInputElement).blur();
              }
            }}
            aria-label="Cluster Name"
            style={{
              width: '100%',
              border: '1px solid transparent',
              borderRadius: 6,
              padding: '2px 6px',
              background: 'transparent',
              color: 'var(--affine-text-primary-color)',
              fontSize: 14,
              fontWeight: 700,
              outline: 'none',
            }}
          />
          <div
            style={{
              fontSize: 11,
              color: 'var(--affine-text-secondary-color)',
              paddingLeft: 6,
            }}
          >
            {cluster.nodeIds.length} primary ideas
            {cluster.secondaryNodeIds.length > 0
              ? ` • ${cluster.secondaryNodeIds.length} related`
              : ''}
          </div>
        </div>
        <button
          type="button"
          className={styles.clusterActionIconBtn}
          onClick={() => intelligence.selectCluster(doc.id, null)}
          title="Close Cluster Insights"
        >
          ✕
        </button>
      </div>

      <div className={styles.panelBody}>
        <div className={styles.sectionCard}>
          <span className={styles.sectionLabel}>Cluster Overview</span>
          <div style={{ fontSize: 12, lineHeight: 1.5 }}>
            {cluster.description}
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
            <button
              type="button"
              className={styles.primaryActionBtn}
              onClick={() =>
                void intelligence.setFocusedCluster(doc, cluster.id, true)
              }
            >
              Focus Topic
            </button>
            <button
              type="button"
              className={styles.subtleActionBtn}
              onClick={() =>
                void intelligence.toggleCollapseCluster(doc, cluster.id)
              }
            >
              {cluster.isCollapsed ? 'Expand Cluster' : 'Collapse Cluster'}
            </button>
          </div>
        </div>

        {mostConnected && (
          <div className={styles.sectionCard}>
            <span className={styles.sectionLabel}>Most Connected Idea</span>
            <button
              type="button"
              onClick={() => focusNode(mostConnected.id)}
              style={{
                textAlign: 'left',
                border: 'none',
                background: 'transparent',
                padding: 0,
                cursor: 'pointer',
                color: 'var(--affine-primary-color)',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {mostConnected.title}
            </button>
          </div>
        )}

        <div className={styles.sectionCard}>
          <span className={styles.sectionLabel}>Strongest Relationships</span>
          {cluster.insights.strongestRelationships.length === 0 ? (
            <div
              style={{
                fontSize: 12,
                color: 'var(--affine-text-secondary-color)',
              }}
            >
              Add more ideas or run Reorganize All to score relationships.
            </div>
          ) : (
            cluster.insights.strongestRelationships.map((rel, idx) => (
              <div
                key={`${rel.sourceNodeId}-${rel.targetNodeId}-${idx}`}
                style={{
                  fontSize: 12,
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 6,
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {rel.sourceTitle.slice(0, 18)} ↔{' '}
                  {rel.targetTitle.slice(0, 18)}
                </span>
                <span
                  style={{
                    color: 'var(--affine-text-secondary-color)',
                    flexShrink: 0,
                  }}
                >
                  {Math.round(rel.strength * 100)}%
                </span>
              </div>
            ))
          )}
        </div>

        <div className={styles.sectionCard}>
          <span className={styles.sectionLabel}>Recently Added Ideas</span>
          {recentNodes.map(n => (
            <div
              key={n.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
                fontSize: 12,
              }}
            >
              <button
                type="button"
                onClick={() => focusNode(n.id)}
                style={{
                  flex: 1,
                  textAlign: 'left',
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--affine-text-primary-color)',
                  cursor: 'pointer',
                  padding: 0,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                • {n.title}
              </button>
              <button
                type="button"
                className={styles.subtleActionBtn}
                style={{ fontSize: 11, padding: '2px 6px' }}
                onClick={() => void intelligence.toggleExcludeNode(doc, n.id)}
              >
                {n.isExcluded ? 'Include' : 'Exclude'}
              </button>
            </div>
          ))}
        </div>

        <div className={styles.sectionCard}>
          <span className={styles.sectionLabel}>Potential Opportunities</span>
          {cluster.insights.unexploredDirections.map((dir, idx) => (
            <div
              key={idx}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                paddingBottom: 6,
                borderBottom:
                  idx < cluster.insights.unexploredDirections.length - 1
                    ? '1px solid var(--affine-border-color)'
                    : 'none',
              }}
            >
              <div style={{ fontSize: 12, lineHeight: 1.4 }}>{dir}</div>
              <div>
                <button
                  type="button"
                  className={styles.subtleActionBtn}
                  style={{ fontSize: 11, padding: '2px 7px' }}
                  onClick={() =>
                    intelligence.createIdeaFromSuggestion(doc, {
                      title: `${cluster.name}: Exploration`,
                      description: dir,
                      relatedNodeIds: [
                        cluster.insights.mostConnectedNodeId ??
                          cluster.nodeIds[0],
                      ].filter(Boolean),
                    })
                  }
                >
                  + Create as New Idea
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
};
