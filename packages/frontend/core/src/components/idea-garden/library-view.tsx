import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import type { Doc } from '@affine/core/modules/doc';
import {
  type ExtractedIdeaNode,
  type IdeaGardenDocSnapshot,
  IdeaIntelligenceService,
  type IdeaNodeKind,
} from '@affine/core/modules/idea-intelligence';
import { WorkbenchService } from '@affine/core/modules/workbench';
import { Bound } from '@blocksuite/global/gfx';
import { GfxControllerIdentifier } from '@blocksuite/std/gfx';
import { useService, useServiceOptional } from '@toeverything/infra';
import { useMemo, useState } from 'react';

import * as styles from './idea-garden.css';

export interface LibraryViewProps {
  doc: Doc;
  editorContainer?: AffineEditorContainer | null;
  snapshot: IdeaGardenDocSnapshot;
}

type LibrarySortField =
  | 'updated'
  | 'created'
  | 'title'
  | 'connections'
  | 'favorites';
type LibraryTypeFilter = 'all' | 'note' | 'linked-doc' | 'shape' | 'media';

const KIND_BADGE_LABEL: Record<IdeaNodeKind, string> = {
  note: 'Note',
  'edgeless-text': 'Text Card',
  shape: 'Diagram / Shape',
  'linked-doc': 'Document',
  'synced-doc': 'Synced Doc',
  image: 'Image',
  embed: 'Media Embed',
  bookmark: 'Bookmark',
};

function formatDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'Unknown date';
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const LibraryView = ({
  doc,
  editorContainer,
  snapshot,
}: LibraryViewProps) => {
  const intelligence = useService(IdeaIntelligenceService);
  const workbenchService = useServiceOptional(WorkbenchService);

  const [layoutMode, setLayoutMode] = useState<'grid' | 'list'>('grid');
  const [typeFilter, setTypeFilter] = useState<LibraryTypeFilter>('all');
  const [clusterFilter, setClusterFilter] = useState<string>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sortBy, setSortBy] = useState<LibrarySortField>('updated');

  const clusterByNodeId = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const c of snapshot.clusters) {
      for (const nid of c.nodeIds) {
        map.set(nid, { id: c.id, name: c.name });
      }
    }
    return map;
  }, [snapshot.clusters]);

  const favoriteSet = useMemo(
    () => new Set(snapshot.favoriteNodeIds),
    [snapshot.favoriteNodeIds]
  );

  const filteredNodes = useMemo(() => {
    const q = snapshot.searchQuery.trim().toLowerCase();

    const matchesType = (kind: IdeaNodeKind) => {
      if (typeFilter === 'all') return true;
      if (typeFilter === 'note') {
        return kind === 'note' || kind === 'edgeless-text';
      }
      if (typeFilter === 'linked-doc') {
        return kind === 'linked-doc' || kind === 'synced-doc';
      }
      if (typeFilter === 'shape') return kind === 'shape';
      if (typeFilter === 'media') {
        return kind === 'image' || kind === 'embed' || kind === 'bookmark';
      }
      return true;
    };

    const list = snapshot.nodes.filter(node => {
      if (!matchesType(node.kind)) return false;

      const isFav = Boolean(node.isFavorite || favoriteSet.has(node.id));
      if (favoritesOnly && !isFav) return false;

      const cluster = clusterByNodeId.get(node.id);
      if (clusterFilter === 'unclustered' && cluster) return false;
      if (
        clusterFilter !== 'all' &&
        clusterFilter !== 'unclustered' &&
        cluster?.id !== clusterFilter
      ) {
        return false;
      }

      if (q) {
        const hay =
          `${node.title} ${node.description} ${node.tags.join(' ')} ${cluster?.name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title);
      }
      if (sortBy === 'connections') {
        return b.permanentNeighborIds.length - a.permanentNeighborIds.length;
      }
      if (sortBy === 'favorites') {
        const af = favoriteSet.has(a.id) || a.isFavorite ? 1 : 0;
        const bf = favoriteSet.has(b.id) || b.isFavorite ? 1 : 0;
        if (bf !== af) return bf - af;
      }
      if (sortBy === 'created') {
        return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
      }
      return (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0);
    });

    return list;
  }, [
    clusterByNodeId,
    clusterFilter,
    favoriteSet,
    favoritesOnly,
    snapshot.nodes,
    snapshot.searchQuery,
    sortBy,
    typeFilter,
  ]);

  const handleLocateInGalaxy = async (node: ExtractedIdeaNode) => {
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

  const handleOpenDocument = (node: ExtractedIdeaNode) => {
    if (node.linkedDocId && workbenchService?.workbench) {
      workbenchService.workbench.openDoc(node.linkedDocId);
      return;
    }
    handleLocateInGalaxy(node).catch(() => undefined);
  };

  return (
    <section
      className={styles.fullViewSurface}
      data-testid="idea-garden-library-view"
      aria-label="Knowledge Garden Library View"
    >
      <div className={styles.fullViewHeader}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <strong style={{ fontSize: 16 }}>
            Knowledge Library ({filteredNodes.length} / {snapshot.nodes.length})
          </strong>
          <span
            style={{
              fontSize: 12,
              color: 'var(--affine-text-secondary-color)',
            }}
          >
            All canvas documents, notes, media, and uncategorized items
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <input
            type="search"
            value={snapshot.searchQuery}
            onChange={e => intelligence.setSearchQuery(doc.id, e.target.value)}
            placeholder="Search library…"
            aria-label="Search library documents"
            className={styles.toolbarSearchInput}
          />

          <select
            aria-label="Filter by document type"
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value as LibraryTypeFilter)}
            className={styles.filterSelect}
          >
            <option value="all">All Types</option>
            <option value="note">Notes & Text</option>
            <option value="linked-doc">Workspace Docs</option>
            <option value="shape">Shapes & Diagrams</option>
            <option value="media">Images & Links</option>
          </select>

          <select
            aria-label="Filter by topic cluster"
            value={clusterFilter}
            onChange={e => setClusterFilter(e.target.value)}
            className={styles.filterSelect}
          >
            <option value="all">All Topics ({snapshot.nodes.length})</option>
            <option value="unclustered">
              Uncategorized ({snapshot.unclusteredNodeIds.length})
            </option>
            {snapshot.clusters.map(c => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.nodeIds.length})
              </option>
            ))}
          </select>

          <select
            aria-label="Sort documents"
            value={sortBy}
            onChange={e => setSortBy(e.target.value as LibrarySortField)}
            className={styles.filterSelect}
          >
            <option value="updated">Sort: Modified</option>
            <option value="created">Sort: Created</option>
            <option value="title">Sort: Title (A–Z)</option>
            <option value="connections">Sort: Most Connected</option>
            <option value="favorites">Sort: Favorites First</option>
          </select>

          <button
            type="button"
            className={styles.subtleActionBtn}
            data-active={favoritesOnly}
            onClick={() => setFavoritesOnly(v => !v)}
          >
            ★ Favorites
          </button>

          <div className={styles.segmentedControl}>
            <button
              type="button"
              className={styles.segmentedBtn}
              data-active={layoutMode === 'grid'}
              onClick={() => setLayoutMode('grid')}
            >
              Grid
            </button>
            <button
              type="button"
              className={styles.segmentedBtn}
              data-active={layoutMode === 'list'}
              onClick={() => setLayoutMode('list')}
            >
              List
            </button>
          </div>
        </div>
      </div>

      <div className={styles.fullViewContent}>
        {filteredNodes.length === 0 ? (
          <div className={styles.sectionCard} style={{ maxWidth: 460 }}>
            <strong>No matching documents found</strong>
            <span style={{ fontSize: 12 }}>
              Clear active search or filters to view all {snapshot.nodes.length}{' '}
              Knowledge Garden items.
            </span>
          </div>
        ) : layoutMode === 'grid' ? (
          <div className={styles.libraryGrid}>
            {filteredNodes.map(node => {
              const cluster = clusterByNodeId.get(node.id);
              const isFav = Boolean(
                node.isFavorite || favoriteSet.has(node.id)
              );
              return (
                <article
                  key={node.id}
                  className={styles.libraryCard}
                  data-testid={`library-item-${node.id}`}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <span className={styles.sectionLabel}>
                        {KIND_BADGE_LABEL[node.kind]}
                      </span>
                      <button
                        type="button"
                        className={styles.clusterActionIconBtn}
                        aria-label={isFav ? 'Remove favorite' : 'Mark favorite'}
                        title={isFav ? 'Unfavorite' : 'Favorite'}
                        onClick={() =>
                          void intelligence.toggleFavoriteNode(doc, node.id)
                        }
                        style={{
                          color: isFav ? '#f59e0b' : undefined,
                          fontSize: 14,
                        }}
                      >
                        {isFav ? '★' : '☆'}
                      </button>
                    </div>

                    <div style={{ fontSize: 14, fontWeight: 600 }}>
                      {node.title}
                    </div>

                    {node.description && (
                      <div
                        style={{
                          fontSize: 12,
                          color: 'var(--affine-text-secondary-color)',
                          lineHeight: 1.45,
                          display: '-webkit-box',
                          WebkitLineClamp: 3,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {node.description}
                      </div>
                    )}

                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 4,
                        marginTop: 2,
                      }}
                    >
                      <span className={styles.clusterCountBadge}>
                        {cluster ? cluster.name : 'Independent'}
                      </span>
                      {node.tags.slice(0, 3).map(tag => (
                        <span key={tag} className={styles.clusterCountBadge}>
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      borderTop: '1px solid var(--affine-border-color)',
                      paddingTop: 8,
                      fontSize: 11,
                      color: 'var(--affine-text-secondary-color)',
                    }}
                  >
                    <span>
                      {formatDate(node.updatedAt)} •{' '}
                      {node.permanentNeighborIds.length} link
                      {node.permanentNeighborIds.length === 1 ? '' : 's'}
                    </span>

                    <div style={{ display: 'flex', gap: 6 }}>
                      {cluster && (
                        <button
                          type="button"
                          className={styles.subtleActionBtn}
                          onClick={() =>
                            void intelligence.setFocusedCluster(
                              doc,
                              cluster.id,
                              true
                            )
                          }
                        >
                          Focus
                        </button>
                      )}
                      <button
                        type="button"
                        className={styles.primaryActionBtn}
                        onClick={() => handleOpenDocument(node)}
                      >
                        Open
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className={styles.libraryList}>
            {filteredNodes.map(node => {
              const cluster = clusterByNodeId.get(node.id);
              const isFav = Boolean(
                node.isFavorite || favoriteSet.has(node.id)
              );
              return (
                <div
                  key={node.id}
                  className={styles.libraryRow}
                  data-testid={`library-item-${node.id}`}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <button
                        type="button"
                        className={styles.clusterActionIconBtn}
                        aria-label={isFav ? 'Remove favorite' : 'Mark favorite'}
                        onClick={() =>
                          void intelligence.toggleFavoriteNode(doc, node.id)
                        }
                        style={{
                          color: isFav ? '#f59e0b' : undefined,
                          fontSize: 14,
                        }}
                      >
                        {isFav ? '★' : '☆'}
                      </button>
                      <strong style={{ fontSize: 13 }}>{node.title}</strong>
                      <span className={styles.sectionLabel}>
                        {KIND_BADGE_LABEL[node.kind]}
                      </span>
                      <span className={styles.clusterCountBadge}>
                        {cluster ? cluster.name : 'Independent'}
                      </span>
                    </div>
                    {node.description && (
                      <div
                        style={{
                          fontSize: 12,
                          color: 'var(--affine-text-secondary-color)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          paddingLeft: 28,
                        }}
                      >
                        {node.description}
                      </div>
                    )}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      fontSize: 11,
                      color: 'var(--affine-text-secondary-color)',
                      flexShrink: 0,
                    }}
                  >
                    <span>{formatDate(node.updatedAt)}</span>
                    <button
                      type="button"
                      className={styles.subtleActionBtn}
                      onClick={() => void handleLocateInGalaxy(node)}
                    >
                      Locate
                    </button>
                    <button
                      type="button"
                      className={styles.primaryActionBtn}
                      onClick={() => handleOpenDocument(node)}
                    >
                      Open
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
