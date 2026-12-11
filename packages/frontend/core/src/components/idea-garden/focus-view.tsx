import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import type { Doc } from '@affine/core/modules/doc';
import {
  type ClusterSubtopic,
  type ExtractedIdeaNode,
  type IdeaGardenDocSnapshot,
  IdeaIntelligenceService,
} from '@affine/core/modules/idea-intelligence';
import { WorkbenchService } from '@affine/core/modules/workbench';
import { Bound } from '@blocksuite/global/gfx';
import { GfxControllerIdentifier } from '@blocksuite/std/gfx';
import { useService, useServiceOptional } from '@toeverything/infra';
import { useMemo, useState } from 'react';

import * as styles from './idea-garden.css';

export interface FocusViewProps {
  doc: Doc;
  editorContainer?: AffineEditorContainer | null;
  snapshot: IdeaGardenDocSnapshot;
}

export const FocusView = ({
  doc,
  editorContainer,
  snapshot,
}: FocusViewProps) => {
  const intelligence = useService(IdeaIntelligenceService);
  const workbenchService = useServiceOptional(WorkbenchService);

  const [activeNodeId, setActiveNodeId] = useState<string | null>(
    snapshot.selectedNodeId
  );

  const focusedCluster = useMemo(() => {
    if (snapshot.focusedClusterId) {
      const found = snapshot.clusters.find(
        c => c.id === snapshot.focusedClusterId
      );
      if (found) return found;
    }
    return snapshot.clusters[0] ?? null;
  }, [snapshot.clusters, snapshot.focusedClusterId]);

  const nodeById = useMemo(
    () => new Map(snapshot.nodes.map(n => [n.id, n])),
    [snapshot.nodes]
  );

  const collapsedBranches = useMemo(
    () => new Set(snapshot.collapsedFocusBranchIds),
    [snapshot.collapsedFocusBranchIds]
  );

  const branches: ClusterSubtopic[] = useMemo(() => {
    if (!focusedCluster) return [];
    if (focusedCluster.subtopics && focusedCluster.subtopics.length > 0) {
      return focusedCluster.subtopics;
    }
    const hubId = focusedCluster.insights.mostConnectedNodeId;
    const leafIds = focusedCluster.nodeIds.filter(id => id !== hubId);
    return [
      {
        id: `${focusedCluster.id}:sub:all`,
        name: 'Topic Documents',
        nodeIds: leafIds.length > 0 ? leafIds : focusedCluster.nodeIds,
      },
    ];
  }, [focusedCluster]);

  const highlightedRelatedIds = useMemo(() => {
    const related = new Set<string>();
    if (!activeNodeId) return related;
    related.add(activeNodeId);
    const active = nodeById.get(activeNodeId);
    for (const nId of active?.permanentNeighborIds ?? []) {
      related.add(nId);
    }
    for (const c of snapshot.connections) {
      if (c.sourceNodeId === activeNodeId) related.add(c.targetNodeId);
      if (c.targetNodeId === activeNodeId) related.add(c.sourceNodeId);
    }
    return related;
  }, [activeNodeId, nodeById, snapshot.connections]);

  const handleOpenOrJump = async (node: ExtractedIdeaNode) => {
    if (node.linkedDocId && workbenchService?.workbench) {
      workbenchService.workbench.openDoc(node.linkedDocId);
      return;
    }
    await intelligence.setViewMode(doc, 'galaxy');
    intelligence.selectNode(doc.id, node.id);
    const gfx = editorContainer?.std?.get(GfxControllerIdentifier);
    if (gfx) {
      gfx.viewport.setViewportByBound(
        new Bound(
          node.xywh.x - 140,
          node.xywh.y - 140,
          node.xywh.w + 280,
          node.xywh.h + 280
        ),
        [48, 48, 48, 48],
        true
      );
    }
  };

  if (!focusedCluster) {
    return (
      <section
        className={styles.fullViewSurface}
        data-testid="idea-garden-focus-view"
      >
        <div className={styles.fullViewHeader}>
          <button
            type="button"
            className={styles.subtleActionBtn}
            onClick={() => void intelligence.setViewMode(doc, 'galaxy')}
          >
            ← Back to Galaxy View
          </button>
          <strong>Focus View</strong>
        </div>
        <div className={styles.fullViewContent}>
          <div className={styles.sectionCard} style={{ maxWidth: 460 }}>
            <strong>No topic clusters yet</strong>
            <span style={{ fontSize: 12 }}>
              Run <strong>Auto Organize</strong> in Galaxy View to group related
              documents into topics before opening Focus View.
            </span>
          </div>
        </div>
      </section>
    );
  }

  const hubNode = focusedCluster.insights.mostConnectedNodeId
    ? (nodeById.get(focusedCluster.insights.mostConnectedNodeId) ?? null)
    : null;
  const searchLower = snapshot.searchQuery.trim().toLowerCase();

  return (
    <section
      className={styles.fullViewSurface}
      data-testid="idea-garden-focus-view"
      aria-label={`Focus View for ${focusedCluster.name}`}
    >
      <div className={styles.fullViewHeader}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className={styles.subtleActionBtn}
            onClick={() => void intelligence.setViewMode(doc, 'galaxy')}
          >
            ← Back to Galaxy View
          </button>

          <select
            aria-label="Select topic to focus"
            value={focusedCluster.id}
            onChange={e =>
              void intelligence.setFocusedCluster(doc, e.target.value, true)
            }
            className={styles.filterSelect}
          >
            {snapshot.clusters.map(c => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.nodeIds.length})
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {activeNodeId && (
            <button
              type="button"
              className={styles.subtleActionBtn}
              onClick={() => setActiveNodeId(null)}
            >
              Clear Highlight
            </button>
          )}
          <span
            style={{
              fontSize: 12,
              color: 'var(--affine-text-secondary-color)',
            }}
          >
            {focusedCluster.nodeIds.length} topic docs •{' '}
            {focusedCluster.secondaryNodeIds.length} cross-topic links
          </span>
        </div>
      </div>

      <div className={styles.focusCanvasWrap}>
        {/* Central Topic Hub Node */}
        <div className={styles.focusCenterTopicCard}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <span className={styles.sectionLabel}>Central Topic Hub</span>
            <span className={styles.clusterCountBadge}>
              {focusedCluster.nodeIds.length} items
            </span>
          </div>
          <h2 style={{ margin: 0, fontSize: 18 }}>{focusedCluster.name}</h2>
          <p
            style={{
              margin: 0,
              fontSize: 12,
              color: 'var(--affine-text-secondary-color)',
              lineHeight: 1.5,
            }}
          >
            {focusedCluster.description}
          </p>

          {hubNode && (
            <div
              className={styles.focusNodeItem}
              data-highlighted={
                highlightedRelatedIds.has(hubNode.id) || undefined
              }
              onClick={() =>
                setActiveNodeId(prev =>
                  prev === hubNode.id ? null : hubNode.id
                )
              }
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <strong style={{ fontSize: 13 }}>
                  Anchor: {hubNode.title}
                </strong>
                <button
                  type="button"
                  className={styles.primaryActionBtn}
                  onClick={e => {
                    e.stopPropagation();
                    handleOpenOrJump(hubNode).catch(() => undefined);
                  }}
                >
                  Open
                </button>
              </div>
              {hubNode.description && (
                <span
                  style={{
                    fontSize: 12,
                    color: 'var(--affine-text-secondary-color)',
                  }}
                >
                  {hubNode.description}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Subtopic Branches with Expand/Collapse */}
        <div className={styles.focusBranchGrid}>
          {branches.map(branch => {
            const isCollapsed = collapsedBranches.has(branch.id);
            const branchNodes = branch.nodeIds
              .map(id => nodeById.get(id))
              .filter((n): n is ExtractedIdeaNode => Boolean(n))
              .filter(n =>
                searchLower
                  ? `${n.title} ${n.description} ${n.tags.join(' ')}`
                      .toLowerCase()
                      .includes(searchLower)
                  : true
              );

            return (
              <div
                key={branch.id}
                className={styles.focusBranchCard}
                data-testid={`focus-branch-${branch.id}`}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <div>
                    <span className={styles.sectionLabel}>Subtopic Branch</span>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>
                      {branch.name}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={styles.subtleActionBtn}
                    onClick={() =>
                      void intelligence.toggleFocusBranch(doc, branch.id)
                    }
                    aria-label={
                      isCollapsed
                        ? `Expand ${branch.name}`
                        : `Collapse ${branch.name}`
                    }
                  >
                    {isCollapsed
                      ? `Expand (${branchNodes.length})`
                      : 'Collapse'}
                  </button>
                </div>

                {!isCollapsed && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    {branchNodes.map(node => {
                      const isHighlighted =
                        highlightedRelatedIds.size > 0 &&
                        highlightedRelatedIds.has(node.id);
                      const isDimmed =
                        highlightedRelatedIds.size > 0 &&
                        !highlightedRelatedIds.has(node.id);

                      return (
                        <div
                          key={node.id}
                          className={styles.focusNodeItem}
                          data-highlighted={isHighlighted || undefined}
                          data-dimmed={isDimmed || undefined}
                          onClick={() =>
                            setActiveNodeId(prev =>
                              prev === node.id ? null : node.id
                            )
                          }
                        >
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 6,
                            }}
                          >
                            <strong style={{ fontSize: 12 }}>
                              {node.title}
                            </strong>
                            <button
                              type="button"
                              className={styles.subtleActionBtn}
                              onClick={e => {
                                e.stopPropagation();
                                handleOpenOrJump(node).catch(() => undefined);
                              }}
                            >
                              Open
                            </button>
                          </div>
                          {node.description && (
                            <div
                              style={{
                                fontSize: 11,
                                color: 'var(--affine-text-secondary-color)',
                                lineHeight: 1.4,
                              }}
                            >
                              {node.description}
                            </div>
                          )}
                          <div
                            style={{
                              fontSize: 10,
                              color: 'var(--affine-text-secondary-color)',
                            }}
                          >
                            {node.permanentNeighborIds.length} link
                            {node.permanentNeighborIds.length === 1 ? '' : 's'}
                            {node.tags.length > 0
                              ? ` • ${node.tags
                                  .slice(0, 3)
                                  .map(t => `#${t}`)
                                  .join(' ')}`
                              : ''}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* Related Cross-Topic & Exploratory Connections */}
          {focusedCluster.secondaryNodeIds.length > 0 && (
            <div className={styles.focusBranchCard}>
              <div>
                <span className={styles.sectionLabel}>
                  Cross-Topic Connections
                </span>
                <div style={{ fontSize: 14, fontWeight: 600 }}>
                  Related External Documents
                </div>
              </div>
              {focusedCluster.secondaryNodeIds
                .map(id => nodeById.get(id))
                .filter((n): n is ExtractedIdeaNode => Boolean(n))
                .slice(0, 8)
                .map(node => (
                  <div
                    key={node.id}
                    className={styles.focusNodeItem}
                    data-highlighted={
                      highlightedRelatedIds.has(node.id) || undefined
                    }
                    onClick={() =>
                      setActiveNodeId(prev =>
                        prev === node.id ? null : node.id
                      )
                    }
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <strong style={{ fontSize: 12 }}>{node.title}</strong>
                      <button
                        type="button"
                        className={styles.subtleActionBtn}
                        onClick={e => {
                          e.stopPropagation();
                          handleOpenOrJump(node).catch(() => undefined);
                        }}
                      >
                        Open
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
