import { WorkspaceNavigator } from '@affine/core/components/workspace-selector';
import type { ResearchDocumentObjectType } from '@affine/core/modules/research';
import {
  ArrowLeftSmallIcon,
  DownloadIcon,
  PageIcon,
  RedoIcon,
  RightSidebarIcon,
  SettingsIcon,
  ShareIcon,
  SidebarIcon,
  UndoIcon,
  ViewLayersIcon,
} from '@blocksuite/icons/rc';
import { useState } from 'react';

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
  onExport: (format: 'pdf' | 'docx' | 'tex' | 'bib' | 'md') => void;
}

export const StudioTopToolbar = ({
  activeDoc,
  documentTitle,
  projectName,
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
  onExport,
}: StudioTopToolbarProps) => {
  const [exportOpen, setExportOpen] = useState(false);

  const savedLabel = saving
    ? 'Saving...'
    : dirty
      ? 'Unsaved changes'
      : lastSavedAt
        ? `Saved ${lastSavedAt}`
        : 'Saved';

  return (
    <header className={studioStyles.topToolbar}>
      {/* LEFT SECTION */}
      <div className={studioStyles.toolbarLeft}>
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
          data-active={leftSidebarOpen}
          onClick={onToggleLeftSidebar}
          title={leftSidebarOpen ? 'Collapse Explorer' : 'Expand Explorer'}
          aria-label="Toggle Research Explorer"
        >
          <SidebarIcon />
        </button>

        <div style={{ maxWidth: 165, flexShrink: 0 }}>
          <WorkspaceNavigator dense showArrowDownIcon />
        </div>

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 28,
            height: 28,
            borderRadius: 7,
            background: 'rgba(99, 102, 241, 0.14)',
            border: '1px solid rgba(99, 102, 241, 0.28)',
            color: '#818cf8',
            fontSize: 15,
            flexShrink: 0,
          }}
        >
          <PageIcon />
        </span>

        <div className={studioStyles.docIdentityBlock}>
          <div className={studioStyles.docTitleRow}>
            <input
              className={studioStyles.docTitleInput}
              value={documentTitle}
              disabled={!activeDoc}
              aria-label="Current document title"
              placeholder="Untitled Research Paper"
              onChange={e => onRenameTitle(e.target.value)}
            />
            <span className={studioStyles.savedPill}>
              <span
                className={studioStyles.savedDot}
                style={{
                  background: saving
                    ? '#E5A03C'
                    : dirty
                      ? '#E5A03C'
                      : '#22A06B',
                }}
              />
              {savedLabel}
            </span>
          </div>
          <div className={studioStyles.breadcrumbText}>
            Research Lab / {projectName || 'Workspace Manuscripts'} /{' '}
            {documentTitle || 'Untitled Paper'}
          </div>
        </div>
      </div>

      {/* CENTER SECTION */}
      <nav
        className={studioStyles.toolbarCenter}
        aria-label="Research workspace views"
      >
        {WORKSPACE_TABS.map(tab => (
          <button
            key={tab.id}
            type="button"
            className={studioStyles.modeTab}
            data-active={activeTab === tab.id}
            onClick={() => onTabChange(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* RIGHT SECTION */}
      <div className={studioStyles.toolbarRight}>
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
        <button
          type="button"
          className={studioStyles.iconBtn}
          disabled={!activeDoc}
          onClick={onOpenSettings}
          title="Document settings"
          aria-label="Document settings"
        >
          <SettingsIcon />
        </button>
        <button
          type="button"
          className={studioStyles.compactBtn}
          data-active={previewOpen}
          disabled={!activeDoc}
          onClick={onTogglePreview}
          title="Toggle live IEEE Typst preview"
        >
          <ViewLayersIcon /> Preview
        </button>
        <button
          type="button"
          className={studioStyles.compactBtn}
          disabled={!activeDoc || saving}
          onClick={onSave}
          title="Save manuscript"
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
        <button
          type="button"
          className={studioStyles.iconBtn}
          disabled={!activeDoc}
          onClick={onShare}
          title="Copy share link"
          aria-label="Share document"
        >
          <ShareIcon />
        </button>

        {/* Primary Action: Export */}
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className={studioStyles.primaryActionBtn}
            disabled={!activeDoc}
            onClick={() => setExportOpen(o => !o)}
            data-testid="studio-export-btn"
          >
            <DownloadIcon /> Export ▾
          </button>
          {exportOpen ? (
            <div
              className={studioStyles.dropdownMenu}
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
                <span style={{ fontSize: 11, color: '#777782' }}>
                  IEEE Typst
                </span>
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
                <span style={{ fontSize: 11, color: '#777782' }}>Word</span>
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
                <span style={{ fontSize: 11, color: '#777782' }}>.tex</span>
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
                <span style={{ fontSize: 11, color: '#777782' }}>.bib</span>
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
                <span style={{ fontSize: 11, color: '#777782' }}>.md</span>
              </button>
            </div>
          ) : null}
        </div>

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
