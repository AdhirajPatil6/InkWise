import { AIAppEvents } from '@affine/core/blocksuite/ai';
import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import type { Doc } from '@affine/core/modules/doc';
import {
  type DiscoverySuggestion,
  type IdeaGardenDocSnapshot,
  IdeaIntelligenceService,
} from '@affine/core/modules/idea-intelligence';
import { Bound } from '@blocksuite/global/gfx';
import { GfxControllerIdentifier } from '@blocksuite/std/gfx';
import { useService } from '@toeverything/infra';
import { useState } from 'react';

import * as styles from './idea-garden.css';

export interface DiscoveryModeDrawerProps {
  doc: Doc;
  editorContainer?: AffineEditorContainer | null;
  snapshot: IdeaGardenDocSnapshot;
}

const KIND_LABELS: Record<DiscoverySuggestion['kind'], string> = {
  potential_relationship: 'Unconnected Relation',
  emerging_topic: 'Emerging Topic',
  common_theme: 'Common Theme',
  recurring_concept: 'Recurring Concept',
  combination: 'Combine Ideas',
  extension: 'Extend Concept',
  missing_component: 'Missing Bridge',
  unexplored_direction: 'Unexplored Direction',
};

export const DiscoveryModeDrawer = ({
  doc,
  editorContainer,
  snapshot,
}: DiscoveryModeDrawerProps) => {
  const intelligence = useService(IdeaIntelligenceService);
  const [tab, setTab] = useState<'discover' | 'connections' | 'evolution'>(
    'discover'
  );

  const pendingConnections = snapshot.connections.filter(
    c => c.status === 'pending'
  );
  const pendingDiscoveries = snapshot.discoverySuggestions.filter(
    s => s.status !== 'dismissed'
  );
  const nodeById = new Map(snapshot.nodes.map(n => [n.id, n]));

  const focusNode = (nodeId: string) => {
    intelligence.selectNode(doc.id, nodeId);
    const node = nodeById.get(nodeId);
    const gfx = editorContainer?.std?.get(GfxControllerIdentifier);
    if (node && gfx) {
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

  const handleExploreFurther = (title: string, context: string) => {
    const host = editorContainer?.host;
    if (host) {
      AIAppEvents.requestSendWithChat.next({
        host,
        input: `Help me explore this Knowledge Garden direction further: "${title}". Context: ${context}`,
      });
    } else {
      intelligence.createIdeaFromSuggestion(doc, {
        title: `Explore: ${title}`,
        description: context,
      });
    }
  };

  return (
    <aside
      className={styles.sidePanelLeft}
      data-testid="discovery-mode-drawer"
      aria-label="AI Knowledge Discovery"
    >
      <div className={styles.panelHeader}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <strong style={{ fontSize: 14 }}>AI Knowledge Discovery</strong>
          <span
            style={{
              fontSize: 11,
              color: 'var(--affine-text-secondary-color)',
            }}
          >
            {snapshot.unclusteredNodeIds.length} independent docs •{' '}
            {pendingConnections.length} hidden links • suggestions require
            approval
          </span>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            type="button"
            className={styles.subtleActionBtn}
            disabled={snapshot.isAnalyzing}
            onClick={() => {
              Promise.resolve(intelligence.runDiscoveryMode(doc)).catch(
                console.error
              );
            }}
          >
            {snapshot.isAnalyzing ? 'Thinking…' : 'Refresh'}
          </button>
          <button
            type="button"
            className={styles.clusterActionIconBtn}
            onClick={() => {
              Promise.resolve(intelligence.toggleDiscoveryMode(doc)).catch(
                console.error
              );
            }}
            title="Close Knowledge Discovery"
          >
            ✕
          </button>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          gap: 4,
          padding: '8px 14px 0',
        }}
      >
        <button
          type="button"
          className={styles.segmentedBtn}
          data-active={tab === 'discover'}
          onClick={() => setTab('discover')}
        >
          Discoveries ({pendingDiscoveries.length})
        </button>
        <button
          type="button"
          className={styles.segmentedBtn}
          data-active={tab === 'connections'}
          onClick={() => setTab('connections')}
        >
          Hidden Links ({pendingConnections.length})
        </button>
        <button
          type="button"
          className={styles.segmentedBtn}
          data-active={tab === 'evolution'}
          onClick={() => setTab('evolution')}
        >
          Evolution ({snapshot.evolutionChains.length})
        </button>
      </div>

      <div className={styles.panelBody}>
        {tab === 'discover' && (
          <>
            {pendingDiscoveries.length === 0 ? (
              <div className={styles.sectionCard}>
                <div style={{ fontSize: 12 }}>
                  Click <strong>Refresh</strong> to uncover unconnected related
                  documents, emerging topics, cross-cluster themes, and
                  recurring concepts. Existing relationships are never modified
                  automatically.
                </div>
              </div>
            ) : (
              pendingDiscoveries.map(sugg => (
                <div key={sugg.id} className={styles.sectionCard}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <span className={styles.sectionLabel}>
                      {KIND_LABELS[sugg.kind] ?? sugg.kind}
                    </span>
                    <span
                      style={{
                        fontSize: 11,
                        color: 'var(--affine-text-secondary-color)',
                      }}
                    >
                      {Math.round(sugg.strength * 100)}% relevance
                    </span>
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>
                    {sugg.title}
                  </div>
                  <div style={{ fontSize: 12, lineHeight: 1.45 }}>
                    {sugg.description}
                  </div>
                  {sugg.relatedNodeIds.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {sugg.relatedNodeIds.slice(0, 4).map(nid => {
                        const rel = nodeById.get(nid);
                        if (!rel) return null;
                        return (
                          <button
                            key={nid}
                            type="button"
                            className={styles.clusterCountBadge}
                            style={{ border: 'none', cursor: 'pointer' }}
                            onClick={() => focusNode(nid)}
                            title="Focus related document"
                          >
                            {rel.title.slice(0, 22)}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div
                    style={{
                      fontSize: 11,
                      color: 'var(--affine-text-secondary-color)',
                      backgroundColor: 'var(--affine-background-primary-color)',
                      padding: '6px 8px',
                      borderRadius: 6,
                    }}
                  >
                    <strong>Evidence:</strong> {sugg.whySuggested}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 6,
                      marginTop: 4,
                    }}
                  >
                    <button
                      type="button"
                      className={styles.primaryActionBtn}
                      onClick={() =>
                        intelligence.createIdeaFromSuggestion(doc, sugg)
                      }
                    >
                      Create as New Idea
                    </button>
                    {sugg.relatedNodeIds.length >= 2 && (
                      <button
                        type="button"
                        className={styles.subtleActionBtn}
                        onClick={() =>
                          intelligence.connectSuggestionIdeas(doc, sugg)
                        }
                      >
                        Accept &amp; Connect
                      </button>
                    )}
                    <button
                      type="button"
                      className={styles.subtleActionBtn}
                      onClick={() =>
                        handleExploreFurther(sugg.title, sugg.description)
                      }
                    >
                      Explore Further
                    </button>
                    <button
                      type="button"
                      className={styles.subtleActionBtn}
                      onClick={() => {
                        Promise.resolve(
                          intelligence.dismissSuggestion(doc, sugg.id)
                        ).catch(console.error);
                      }}
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))
            )}
          </>
        )}

        {tab === 'connections' && (
          <>
            {pendingConnections.length === 0 ? (
              <div className={styles.sectionCard}>
                <div style={{ fontSize: 12 }}>
                  No pending hidden links yet. Add documents across multiple
                  themes and run <strong>Reorganize All</strong>.
                </div>
              </div>
            ) : (
              pendingConnections.map(conn => {
                const src = nodeById.get(conn.sourceNodeId);
                const tgt = nodeById.get(conn.targetNodeId);
                if (!src || !tgt) return null;
                return (
                  <div key={conn.id} className={styles.sectionCard}>
                    <span className={styles.sectionLabel}>
                      {conn.isCrossCluster ? 'Cross-Cluster' : 'Latent'} •{' '}
                      {conn.tier} ({Math.round(conn.strength * 100)}%)
                    </span>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>
                      {src.title} ↔ {tgt.title}
                    </div>
                    <div style={{ fontSize: 12, lineHeight: 1.45 }}>
                      {conn.explanation}
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                      <button
                        type="button"
                        className={styles.primaryActionBtn}
                        onClick={() => {
                          intelligence
                            .acceptConnection(doc, conn.id)
                            .catch(console.error);
                        }}
                      >
                        Accept &amp; Connect
                      </button>
                      <button
                        type="button"
                        className={styles.subtleActionBtn}
                        onClick={() => {
                          intelligence
                            .rejectConnection(doc, conn.id)
                            .catch(console.error);
                        }}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}

        {tab === 'evolution' && (
          <>
            {snapshot.evolutionChains.length === 0 ? (
              <div className={styles.sectionCard}>
                <div style={{ fontSize: 12 }}>
                  No multi-step evolutions detected yet. As notes evolve over
                  time, lineages appear here without merging your documents.
                </div>
              </div>
            ) : (
              snapshot.evolutionChains.map(chain => (
                <div key={chain.id} className={styles.sectionCard}>
                  <span className={styles.sectionLabel}>Evolution Lineage</span>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>
                    {chain.title}
                  </div>
                  <div style={{ fontSize: 12, lineHeight: 1.45 }}>
                    {chain.summary}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      marginTop: 4,
                    }}
                  >
                    {chain.steps.map((step, i) => (
                      <div
                        key={step.nodeId}
                        style={{
                          fontSize: 12,
                          display: 'flex',
                          gap: 6,
                          alignItems: 'center',
                        }}
                      >
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '1px 6px',
                            borderRadius: 999,
                            backgroundColor: 'rgba(16, 185, 129, 0.14)',
                            color: '#059669',
                          }}
                        >
                          {i + 1} · {step.role}
                        </span>
                        <span>{step.title}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </>
        )}
      </div>
    </aside>
  );
};
