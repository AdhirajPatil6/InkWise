import { WorkspaceNavigator } from '@affine/core/components/workspace-selector';
import type { ResearchDocumentObjectType } from '@affine/core/modules/research';
import {
  ArrowLeftSmallIcon,
  CommentIcon,
  DownloadIcon,
  EditIcon,
  RedoIcon,
  RightSidebarIcon,
  SearchIcon,
  SettingsIcon,
  SidebarIcon,
  UndoIcon,
  ViewIcon,
  ViewLayersIcon,
} from '@blocksuite/icons/rc';
import { useEffect, useState } from 'react';

import * as studioStyles from './studio-layout.css';

export type StudioWorkspaceTab =
  | 'editor'
  | 'library'
  | 'literature'
  | 'references'
  | 'ai'
  | 'insights'
  | 'templates';

const WORKSPACE_TABS: Array<{ id: StudioWorkspaceTab; label: string }> = [
  { id: 'editor', label: 'Editor' },
  { id: 'library', label: 'Research Library' },
  { id: 'literature', label: 'Literature Review' },
  { id: 'references', label: 'References' },
  { id: 'ai', label: 'Research AI' },
  { id: 'insights', label: 'Deep Insights' },
  { id: 'templates', label: 'Templates' },
];

export interface StudioTopToolbarProps {
  activeDoc: ResearchDocumentObjectType | null;
  documentTitle: string;
  projectName?: string;
  saving: boolean;
  dirty: boolean;
  lastSavedAt: string | null;
  activeTab: StudioWorkspaceTab;
  onTabChange: (tab: StudioWorkspaceTab) => void;
  leftSidebarOpen: boolean;
  rightSidebarOpen: boolean;
  onToggleLeftSidebar: () => void;
  onToggleRightSidebar: () => void;
  previewOpen: boolean;
  onTogglePreview: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onBack: () => void;
  onRenameTitle: (nextTitle: string) => void;
  onSave: () => void;
  onOpenSettings: () => void;
  onShare: () => void;
  isReadOnly?: boolean;
  onToggleReadOnly?: (next: boolean) => void;
  onOpenComments?: () => void;
  onExport: (format: 'pdf' | 'docx' | 'tex' | 'bib' | 'md') => void;
}

export const StudioTopToolbar = ({
  activeDoc,
  documentTitle,
  saving,
  dirty,
  lastSavedAt,
  activeTab,
  onTabChange,
  leftSidebarOpen,
  rightSidebarOpen,
  onToggleLeftSidebar,
  onToggleRightSidebar,
  previewOpen,
  onTogglePreview,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onBack,
  onRenameTitle,
  onSave,
  onOpenSettings,
  onShare,
  isReadOnly = false,
  onToggleReadOnly,
  onOpenComments,
  onExport,
}: StudioTopToolbarProps) => {
  const [exportOpen, setExportOpen] = useState(false);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen(v => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const savedLabel = saving
    ? 'Saving...'
    : dirty
      ? 'Save changes'
      : 'Saved to cloud';

  const activeViewLabel =
    activeTab === 'editor'
      ? 'Research Lab'
      : (WORKSPACE_TABS.find(t => t.id === activeTab)?.label ?? 'Research Lab');

  const filteredTabs = WORKSPACE_TABS.filter(t =>
    t.label.toLowerCase().includes(commandQuery.trim().toLowerCase())
  );

  return (
    <header className={studioStyles.topToolbar}>
      {/* LEFT SECTION: Sidebar, History, Clean Breadcrumb & Utilities */}
      <div className={studioStyles.toolbarLeft}>
        <button
          type="button"
          className={studioStyles.iconBtn}
          data-active={leftSidebarOpen}
          onClick={onToggleLeftSidebar}
          title={leftSidebarOpen ? 'Collapse Explorer' : 'Expand Explorer'}
          aria-label="Toggle Research Explorer"
        >
          <SidebarIcon />
        </button>

        <span className={studioStyles.toolbarDivider} />

        <button
          type="button"
          className={studioStyles.iconBtn}
          onClick={onBack}
          title="Back to Research Lab"
          aria-label="Back to Research Lab"
        >
          <ArrowLeftSmallIcon />
        </button>
        <button
          type="button"
          className={studioStyles.iconBtn}
          disabled={!canUndo}
          onClick={onUndo}
          title="Undo"
          aria-label="Undo"
        >
          <UndoIcon />
        </button>
        <button
          type="button"
          className={studioStyles.iconBtn}
          disabled={!canRedo}
          onClick={onRedo}
          title="Redo"
          aria-label="Redo"
        >
          <RedoIcon />
        </button>

        <div style={{ maxWidth: 135, flexShrink: 0 }}>
          <WorkspaceNavigator dense showArrowDownIcon={false} />
        </div>

        <span className={studioStyles.breadcrumbSlash}>/</span>

        <div style={{ position: 'relative', flexShrink: 0 }}>
          <button
            type="button"
            className={studioStyles.breadcrumbLinkBtn}
            onClick={() => setViewMenuOpen(o => !o)}
            title="Switch Research Studio view"
          >
            {activeViewLabel}
          </button>
          {viewMenuOpen ? (
            <div
              className={studioStyles.dropdownMenu}
              style={{ left: 0, right: 'auto' }}
              onMouseLeave={() => setViewMenuOpen(false)}
            >
              {WORKSPACE_TABS.map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  className={studioStyles.dropdownItem}
                  onClick={() => {
                    setViewMenuOpen(false);
                    onTabChange(tab.id);
                  }}
                >
                  <span>{tab.label}</span>
                  {activeTab === tab.id ? (
                    <span style={{ fontSize: 11, color: '#818cf8' }}>
                      Active
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <span className={studioStyles.breadcrumbSlash}>/</span>

        <input
          className={studioStyles.docTitleInput}
          style={{ minWidth: 96, maxWidth: 190 }}
          value={documentTitle}
          disabled={!activeDoc}
          aria-label="Current document title"
          placeholder="Untitled Research Paper"
          onChange={e => onRenameTitle(e.target.value)}
        />

        <button
          type="button"
          className={studioStyles.iconBtn}
          disabled={!activeDoc}
          onClick={onOpenSettings}
          title="Document details & settings"
          aria-label="Document settings"
        >
          <SettingsIcon />
        </button>

        <button
          type="button"
          className={studioStyles.iconBtn}
          data-active={previewOpen}
          disabled={!activeDoc}
          onClick={onTogglePreview}
          title="Toggle live IEEE Typst preview"
          aria-label="Toggle live IEEE Typst preview"
        >
          <ViewLayersIcon />
        </button>

        {/* Export Menu */}
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className={studioStyles.iconBtn}
            disabled={!activeDoc}
            onClick={() => setExportOpen(o => !o)}
            data-testid="studio-export-btn"
            title="Export manuscript (PDF / DOCX / LaTeX / BibTeX / Markdown)"
            aria-label="Export manuscript"
          >
            <DownloadIcon />
          </button>
          {exportOpen ? (
            <div
              className={studioStyles.dropdownMenu}
              style={{ left: 0, right: 'auto' }}
              onMouseLeave={() => setExportOpen(false)}
            >
              <button
                type="button"
                className={studioStyles.dropdownItem}
                onClick={() => {
                  setExportOpen(false);
                  onExport('pdf');
                }}
              >
                <span>Export as PDF</span>
                <span style={{ fontSize: 11, opacity: 0.65 }}>IEEE Typst</span>
              </button>
              <button
                type="button"
                className={studioStyles.dropdownItem}
                onClick={() => {
                  setExportOpen(false);
                  onExport('docx');
                }}
              >
                <span>Export as DOCX</span>
                <span style={{ fontSize: 11, opacity: 0.65 }}>Word</span>
              </button>
              <button
                type="button"
                className={studioStyles.dropdownItem}
                onClick={() => {
                  setExportOpen(false);
                  onExport('tex');
                }}
              >
                <span>Export as LaTeX</span>
                <span style={{ fontSize: 11, opacity: 0.65 }}>.tex</span>
              </button>
              <button
                type="button"
                className={studioStyles.dropdownItem}
                onClick={() => {
                  setExportOpen(false);
                  onExport('bib');
                }}
              >
                <span>Export BibTeX</span>
                <span style={{ fontSize: 11, opacity: 0.65 }}>.bib</span>
              </button>
              <button
                type="button"
                className={studioStyles.dropdownItem}
                onClick={() => {
                  setExportOpen(false);
                  onExport('md');
                }}
              >
                <span>Export Markdown</span>
                <span style={{ fontSize: 11, opacity: 0.65 }}>.md</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* CENTER SECTION: Sleek Command Search Pill */}
      <div className={studioStyles.toolbarCenter}>
        <button
          type="button"
          className={studioStyles.commandSearchBtn}
          onClick={() => setCommandOpen(o => !o)}
          title="Search workspace views or commands (⌘K)"
        >
          <SearchIcon style={{ fontSize: 14, opacity: 0.7 }} />
          <span>Search workspace or commands (⌘K)</span>
        </button>

        {commandOpen ? (
          <div
            className={studioStyles.dropdownMenu}
            style={{
              left: 0,
              right: 0,
              top: 'calc(100% + 6px)',
              padding: 8,
            }}
            onMouseLeave={() => setCommandOpen(false)}
          >
            <input
              autoFocus
              value={commandQuery}
              onChange={e => setCommandQuery(e.target.value)}
              placeholder="Jump to view or run action..."
              style={{
                width: '100%',
                height: 30,
                padding: '0 8px',
                borderRadius: 6,
                border: '1px solid var(--affine-border-color)',
                background: 'var(--affine-background-secondary-color)',
                color: 'var(--affine-text-primary-color)',
                fontSize: 12,
                outline: 'none',
                marginBottom: 4,
              }}
            />
            {filteredTabs.map(tab => (
              <button
                key={tab.id}
                type="button"
                className={studioStyles.dropdownItem}
                onClick={() => {
                  onTabChange(tab.id);
                  setCommandOpen(false);
                  setCommandQuery('');
                }}
              >
                <span>Go to {tab.label}</span>
              </button>
            ))}
            <button
              type="button"
              className={studioStyles.dropdownItem}
              onClick={() => {
                onTogglePreview();
                setCommandOpen(false);
              }}
            >
              <span>Toggle IEEE Typst Preview</span>
            </button>
            <button
              type="button"
              className={studioStyles.dropdownItem}
              onClick={() => {
                onSave();
                setCommandOpen(false);
              }}
            >
              <span>Save Manuscript Now</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* RIGHT SECTION: Cloud Sync Status, Comments, Editing, Share & Sidebar Toggle */}
      <div className={studioStyles.toolbarRight}>
        <button
          type="button"
          className={studioStyles.savedPill}
          onClick={onSave}
          disabled={!activeDoc || saving}
          title={
            lastSavedAt
              ? `Last saved at ${lastSavedAt} (click to save)`
              : 'Click to save manuscript'
          }
          style={{
            border: 'none',
            background: 'transparent',
            cursor: activeDoc ? 'pointer' : 'default',
            padding: '2px 6px',
            borderRadius: 6,
          }}
        >
          <span
            className={studioStyles.savedDot}
            style={{
              background: saving ? '#E5A03C' : dirty ? '#E5A03C' : '#22A06B',
            }}
          />
          <span>{savedLabel}</span>
        </button>

        <button
          type="button"
          className={studioStyles.toolbarPillBtn}
          onClick={() =>
            onOpenComments ? onOpenComments() : onToggleRightSidebar()
          }
          title="Open Comments & Annotations"
        >
          <CommentIcon style={{ fontSize: 13 }} />
          <span>Comments</span>
        </button>

        <button
          type="button"
          className={studioStyles.toolbarPillBtn}
          onClick={() => onToggleReadOnly?.(!isReadOnly)}
          title="Toggle Editing / Viewing mode"
        >
          {isReadOnly ? (
            <ViewIcon style={{ fontSize: 13 }} />
          ) : (
            <EditIcon style={{ fontSize: 13 }} />
          )}
          <span>{isReadOnly ? 'Viewing' : 'Editing'}</span>
        </button>

        <button
          type="button"
          className={studioStyles.sharePrimaryBtn}
          disabled={!activeDoc}
          onClick={onShare}
          title="Copy share link"
        >
          <span>Share</span>
        </button>

        <span className={studioStyles.toolbarDivider} />

        <button
          type="button"
          className={studioStyles.iconBtn}
          data-active={rightSidebarOpen}
          onClick={onToggleRightSidebar}
          title={rightSidebarOpen ? 'Collapse Inspector' : 'Expand Inspector'}
          aria-label="Toggle Right Research Tools"
        >
          <RightSidebarIcon />
        </button>
      </div>
    </header>
  );
};
