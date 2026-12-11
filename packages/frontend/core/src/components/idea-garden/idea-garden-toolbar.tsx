import type { AffineEditorContainer } from '@affine/core/blocksuite/block-suite-editor';
import type { Doc } from '@affine/core/modules/doc';
import {
  type AutoOrganizeStrategy,
  type IdeaGardenDocSnapshot,
  type IdeaGardenViewMode,
  IdeaIntelligenceService,
} from '@affine/core/modules/idea-intelligence';
import { AiOutlineIcon, ResetIcon, UndoIcon } from '@blocksuite/icons/rc';
import { GfxControllerIdentifier } from '@blocksuite/std/gfx';
import { useService } from '@toeverything/infra';
import { useEffect, useRef, useState } from 'react';

import { computeAllVisibleCanvasBound } from './garden-minimap-and-controls';
import * as styles from './idea-garden.css';

export interface IdeaGardenToolbarProps {
  doc: Doc;
  editorContainer: AffineEditorContainer;
  snapshot: IdeaGardenDocSnapshot;
  gapPanelOpen?: boolean;
  onToggleGapPanel?: () => void;
  gapCount?: number;
}

const STRATEGY_META: Array<{
  id: AutoOrganizeStrategy;
  label: string;
  description: string;
}> = [
  {
    id: 'balanced',
    label: 'Balanced Layout',
    description: 'Default semantic + spatial cluster spacing',
  },
  {
    id: 'topic',
    label: 'By Topic',
    description: 'Structured topical islands + independent shelf',
  },
  {
    id: 'timeline',
    label: 'By Timeline',
    description: 'Chronological left-to-right evolution lanes',
  },
  {
    id: 'connections',
    label: 'By Connections',
    description: 'Hub centrality rings minimizing edge crossings',
  },
];

export const IdeaGardenToolbar = ({
  doc,
  editorContainer,
  snapshot,
  gapPanelOpen,
  onToggleGapPanel,
  gapCount = 0,
}: IdeaGardenToolbarProps) => {
  const intelligence = useService(IdeaIntelligenceService);
  const [strategyMenuOpen, setStrategyMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!strategyMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setStrategyMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [strategyMenuOpen]);

  const pendingSuggestionsCount =
    snapshot.connections.filter(c => c.status === 'pending').length +
    snapshot.discoverySuggestions.filter(s => s.status === 'pending').length;

  const getViewportCenter = () => {
    const gfx = editorContainer.std?.get(GfxControllerIdentifier);
    return gfx
      ? {
          x: gfx.viewport.centerX,
          y: gfx.viewport.centerY,
        }
      : undefined;
  };

  const handleReorganizeAll = () => {
    intelligence.reorganizeAll(doc, getViewportCenter()).catch(() => undefined);
  };

  const handleSelectStrategy = (strategy: AutoOrganizeStrategy) => {
    setStrategyMenuOpen(false);
    intelligence
      .reorganizeWithStrategy(doc, strategy, getViewportCenter())
      .catch(() => undefined);
  };

  const handleFitScreen = () => {
    const gfx = editorContainer.std?.get(GfxControllerIdentifier);
    if (!gfx) return;
    const bound = computeAllVisibleCanvasBound(snapshot);
    if (bound) {
      gfx.viewport.setViewportByBound(bound, [64, 64, 64, 64], true);
    } else {
      gfx.fitToScreen();
    }
  };

  const currentStrategyLabel =
    STRATEGY_META.find(s => s.id === snapshot.organizeStrategy)?.label ??
    'Balanced Layout';

  const switchView = (view: IdeaGardenViewMode) => {
    intelligence.setViewMode(doc, view).catch(() => undefined);
  };

  return (
    <div
      className={styles.toolbarHost}
      data-testid="idea-garden-toolbar"
      role="toolbar"
      aria-label="Idea Garden Organization Controls"
    >
      {/* Multi-view switcher */}
      <div
        className={styles.segmentedControl}
        aria-label="Knowledge Garden Views"
      >
        <button
          type="button"
          className={styles.segmentedBtn}
          data-active={snapshot.activeView === 'galaxy'}
          onClick={() => switchView('galaxy')}
          title="Galaxy View: interactive visual knowledge graph"
        >
          Galaxy
        </button>
        <button
          type="button"
          className={styles.segmentedBtn}
          data-active={snapshot.activeView === 'library'}
          onClick={() => switchView('library')}
          title="Library View: complete searchable document gallery"
        >
          Library
        </button>
        <button
          type="button"
          className={styles.segmentedBtn}
          data-active={snapshot.activeView === 'focus'}
          onClick={() => switchView('focus')}
          title="Focus View: deep exploration of a single topic"
        >
          Focus
        </button>
      </div>

      {/* Sync Mode: Manual / Auto */}
      <div className={styles.segmentedControl}>
        <button
          type="button"
          className={styles.segmentedBtn}
          data-active={snapshot.mode === 'manual'}
          onClick={() => void intelligence.setMode(doc, 'manual')}
          title="Manual Mode: full manual positioning without auto-rearrangement"
        >
          Manual
        </button>
        <button
          type="button"
          className={styles.segmentedBtn}
          data-active={snapshot.mode === 'auto'}
          onClick={() => void intelligence.setMode(doc, 'auto')}
          title="Auto Mode: automatically organize new or edited ideas while preserving layout"
        >
          Auto
        </button>
      </div>

      {/* Auto Organize Strategy Dropdown + Trigger */}
      <div className={styles.dropdownAnchor} ref={menuRef}>
        <button
          type="button"
          className={styles.toolbarBtn}
          disabled={snapshot.isAnalyzing || snapshot.nodes.length === 0}
          onClick={handleReorganizeAll}
          title={`Run ${currentStrategyLabel} without overlaps`}
        >
          <ResetIcon style={{ width: 14, height: 14 }} />
          <span>{snapshot.isAnalyzing ? 'Organizing…' : 'Reorganize All'}</span>
        </button>
        <button
          type="button"
          className={styles.toolbarBtn}
          data-active={strategyMenuOpen}
          disabled={snapshot.isAnalyzing}
          onClick={() => setStrategyMenuOpen(v => !v)}
          aria-expanded={strategyMenuOpen}
          aria-haspopup="menu"
          title={`Auto Organize Strategy: ${currentStrategyLabel}`}
        >
          <span>
            Auto Organize ({currentStrategyLabel.replace(' Layout', '')}) ▾
          </span>
        </button>

        {strategyMenuOpen && (
          <div
            className={styles.dropdownMenu}
            role="menu"
            aria-label="Auto Organize Strategies"
          >
            {STRATEGY_META.map(item => (
              <button
                key={item.id}
                type="button"
                role="menuitemradio"
                aria-checked={snapshot.organizeStrategy === item.id}
                className={styles.dropdownItem}
                data-active={snapshot.organizeStrategy === item.id}
                onClick={() => handleSelectStrategy(item.id)}
              >
                <span>{item.label}</span>
                <span
                  style={{
                    fontSize: 10,
                    color: 'var(--affine-text-secondary-color)',
                    fontWeight: 400,
                  }}
                >
                  {item.description}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Document Search */}
      <input
        type="search"
        value={snapshot.searchQuery}
        onChange={e => intelligence.setSearchQuery(doc.id, e.target.value)}
        placeholder="Search docs…"
        aria-label="Search Knowledge Garden documents"
        className={styles.toolbarSearchInput}
      />

      <button
        type="button"
        className={styles.toolbarBtn}
        data-active={snapshot.discoveryEnabled}
        onClick={() => void intelligence.toggleDiscoveryMode(doc)}
        title="Discover: analyze documents for hidden links, emerging topics, and themes"
      >
        <AiOutlineIcon style={{ width: 14, height: 14 }} />
        <span>Discover</span>
        {pendingSuggestionsCount > 0 && (
          <span className={styles.badgePill}>{pendingSuggestionsCount}</span>
        )}
      </button>

      {onToggleGapPanel && (
        <button
          type="button"
          className={styles.toolbarBtn}
          data-active={Boolean(gapPanelOpen)}
          onClick={onToggleGapPanel}
          title="Knowledge Gap Detector: audit evidence coverage, contradictions, and research gaps"
        >
          <span>Research Gaps</span>
          {gapCount > 0 && <span className={styles.badgePill}>{gapCount}</span>}
        </button>
      )}

      <button
        type="button"
        className={styles.toolbarBtn}
        data-active={snapshot.showConnectionWires}
        aria-pressed={snapshot.showConnectionWires}
        onClick={() => void intelligence.toggleConnectionWires(doc)}
        title={
          snapshot.showConnectionWires
            ? 'Hide connection wires on the canvas'
            : 'Show connection wires on the canvas'
        }
      >
        <span>
          {snapshot.showConnectionWires ? 'Hide Wires' : 'Show Wires'}
        </span>
      </button>

      <button
        type="button"
        className={styles.toolbarBtn}
        data-active={snapshot.evolutionOverlayEnabled}
        onClick={() => void intelligence.toggleEvolutionOverlay(doc)}
        title="Toggle visual chronological Idea Evolution paths"
      >
        <span>Evolution</span>
      </button>

      {snapshot.activeView === 'galaxy' && (
        <button
          type="button"
          className={styles.toolbarBtn}
          onClick={handleFitScreen}
          title="Fit all visible Knowledge Garden elements to screen"
        >
          <span>Fit</span>
        </button>
      )}

      <button
        type="button"
        className={styles.toolbarBtn}
        disabled={!snapshot.canUndo}
        onClick={() => void intelligence.undoOrganization(doc)}
        title="Undo Layout: restore previous idea positions"
      >
        <UndoIcon style={{ width: 14, height: 14 }} />
        <span>Undo</span>
      </button>
    </div>
  );
};
