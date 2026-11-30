import {
  ArrowDownSmallIcon,
  ArrowRightSmallIcon,
  BookPanelIcon,
  DeleteIcon,
  DuplicateIcon,
  EditIcon,
  ExperimentIcon,
  FileIcon,
  FolderIcon,
  MoreHorizontalIcon,
  PageIcon,
  PlusIcon,
  QuoteIcon,
  SearchIcon,
  UploadIcon,
  ViewLayersIcon,
} from '@blocksuite/icons/rc';
import { useMemo, useState } from 'react';

import {
  type AcademicDocumentContent,
  type ResearchDocumentObjectType,
  type ResearchExplorerFolder,
  type ResearchPaperObjectType,
  type ResearchProjectObjectType,
  ResearchReadingStatus,
  type ResearchReferenceObjectType,
  ResearchTemplateType,
} from '@affine/core/modules/research';
import * as styles from '../research.css';
import type { StudioWorkspaceTab } from './studio-top-toolbar';
import * as studioStyles from './studio-layout.css';

export type ReferenceFilterBucket = 'all' | 'ieee' | 'apa' | 'bibtex' | 'unverified';

interface ContextMenuState {
  x: number;
  y: number;
  targetType: 'doc' | 'folder' | 'project';
  id: string;
  label: string;
}

export interface ResearchExplorerSidebarProps {
  width: number;
  projects: ResearchProjectObjectType[];
  documents: ResearchDocumentObjectType[];
  papers: ResearchPaperObjectType[];
  references: ResearchReferenceObjectType[];
  folders: ResearchExplorerFolder[];
  activeDocId?: string;
  content: AcademicDocumentContent | null;
  onChangeContent: (next: AcademicDocumentContent) => void;
  onAddSectionAtCursor: (level: 1 | 2) => void;
  onJumpToTarget: (area: string, sectionId?: string) => void;
  onSelectDocument: (doc: ResearchDocumentObjectType) => void;
  onOpenPaper: (paper: ResearchPaperObjectType) => void;
  onOpenTemplate: (template: ResearchTemplateType) => void;
  onOpenReferencesBucket: (bucket: ReferenceFilterBucket) => void;
  onOpenTab: (tab: StudioWorkspaceTab) => void;
  onCreateDocument: (opts?: { projectId?: string; folderId?: string }) => void;
  onCreateFolder: (name: string, parentId: string | null, projectId?: string | null) => void;
  onRenameFolder: (folderId: string, nextName: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onRenameDocument: (doc: ResearchDocumentObjectType, nextTitle: string) => void;
  onDuplicateDocument: (doc: ResearchDocumentObjectType) => void;
  onDeleteDocument: (doc: ResearchDocumentObjectType) => void;
  onMoveDocumentToTarget: (
    docId: string,
    target: { projectId?: string | null; folderId?: string | null }
  ) => void;
  onImportFile: () => void;
  onOpenNoteDoc: (noteDocId: string) => void;
}

const TEMPLATE_ITEMS: Array<{ type: ResearchTemplateType; label: string }> = [
  { type: ResearchTemplateType.ieee_conference, label: 'IEEE Conference Paper' },
  { type: ResearchTemplateType.ieee_journal, label: 'IEEE Journal Paper' },
  { type: ResearchTemplateType.research_proposal, label: 'Research Proposal' },
  { type: ResearchTemplateType.literature_review, label: 'Literature Review' },
  { type: ResearchTemplateType.thesis_chapter, label: 'Thesis Chapter' },
];

export const ResearchExplorerSidebar = ({
  width,
  projects,
  documents,
  papers,
  references,
  folders,
  activeDocId,
  content,
  onChangeContent,
  onAddSectionAtCursor,
  onJumpToTarget,
  onSelectDocument,
  onOpenPaper,
  onOpenTemplate,
  onOpenReferencesBucket,
  onOpenTab,
  onCreateDocument,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onRenameDocument,
  onDuplicateDocument,
  onDeleteDocument,
  onMoveDocumentToTarget,
  onImportFile,
  onOpenNoteDoc,
}: ResearchExplorerSidebarProps) => {
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    structure: true,
    projects: true,
    library: true,
    references: false,
    templates: false,
    datasets: false,
    standalone: true,
  });
  const [moreOpen, setMoreOpen] = useState(false);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [menu, setMenu] = useState<ContextMenuState | null>(null);

  const [newFolderInput, setNewFolderInput] = useState<{
    parentId: string | null;
    projectId: string | null;
    name: string;
  } | null>(null);
  const [renaming, setRenaming] = useState<{
    kind: 'doc' | 'folder';
    id: string;
    value: string;
  } | null>(null);

  const q = search.trim().toLowerCase();

  const isExpanded = (key: string, defaultOpen = false) =>
    q ? true : (expanded[key] ?? defaultOpen);

  const toggle = (key: string) =>
    setExpanded(prev => ({ ...prev, [key]: !(prev[key] ?? false) }));

  const docFolderMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const folder of folders) {
      for (const ref of folder.itemRefs) {
        if (ref.kind === 'doc') map.set(ref.id, folder.id);
      }
    }
    return map;
  }, [folders]);

  const filteredDocs = useMemo(
    () =>
      documents.filter(d => !q || d.title.toLowerCase().includes(q)),
    [documents, q]
  );

  const filteredPapers = useMemo(
    () =>
      papers.filter(
        p =>
          !q ||
          p.title.toLowerCase().includes(q) ||
          (Array.isArray(p.authors) &&
            p.authors.some(a => String(a).toLowerCase().includes(q)))
      ),
    [papers, q]
  );

  const papersByStatus = useMemo(() => {
    return {
      unread: filteredPapers.filter(
        p => p.readingStatus === ResearchReadingStatus.unread
      ),
      reading: filteredPapers.filter(
        p => p.readingStatus === ResearchReadingStatus.reading
      ),
      completed: filteredPapers.filter(
        p => p.readingStatus === ResearchReadingStatus.completed
      ),
      important: filteredPapers.filter(
        p =>
          p.readingStatus === ResearchReadingStatus.important || p.isFavorite
      ),
    };
  }, [filteredPapers]);

  const referenceBuckets = useMemo(() => {
    return {
      ieee: references.filter(r => r.citationStyle === 'ieee').length,
      apa: references.filter(r => r.citationStyle === 'apa').length,
      bibtex: references.filter(r => Boolean(r.bibtex?.trim())).length,
      unverified: references.filter(r => !r.doi?.trim()).length,
    };
  }, [references]);

  const noteItems = useMemo(
    () => papers.filter(p => Boolean(p.personalNotesDocId)),
    [papers]
  );

  const renderDocRow = (doc: ResearchDocumentObjectType, depth: number) => {
    const isSelected = doc.id === activeDocId;
    const isRenamingThis = renaming?.kind === 'doc' && renaming.id === doc.id;
    return (
      <div
        key={doc.id}
        className={studioStyles.treeRow}
        data-active={isSelected}
        style={{ paddingLeft: 8 + depth * 14 }}
        draggable
        onDragStart={e => {
          e.dataTransfer.setData('text/research-doc-id', doc.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onClick={() => onSelectDocument(doc)}
        onContextMenu={e => {
          e.preventDefault();
          setMenu({
            x: e.clientX,
            y: e.clientY,
            targetType: 'doc',
            id: doc.id,
            label: doc.title,
          });
        }}
        title={doc.title}
      >
        <PageIcon style={{ fontSize: 16, flexShrink: 0, color: isSelected ? '#FFFFFF' : '#27272A' }} />
        {isRenamingThis ? (
          <input
            autoFocus
            value={renaming.value}
            onClick={e => e.stopPropagation()}
            onChange={e =>
              setRenaming(prev =>
                prev ? { ...prev, value: e.target.value } : null
              )
            }
            onKeyDown={e => {
              if (e.key === 'Enter' && renaming.value.trim()) {
                onRenameDocument(doc, renaming.value.trim());
                setRenaming(null);
              } else if (e.key === 'Escape') {
                setRenaming(null);
              }
            }}
            onBlur={() => {
              if (renaming.value.trim() && renaming.value.trim() !== doc.title) {
                onRenameDocument(doc, renaming.value.trim());
              }
              setRenaming(null);
            }}
            style={{
              flex: 1,
              fontSize: 13,
              border: '1px solid #171717',
              borderRadius: 5,
              padding: '2px 6px',
              background: '#FFFFFF',
              color: '#171717',
            }}
          />
        ) : (
          <span className={studioStyles.treeRowLabel}>{doc.title}</span>
        )}
      </div>
    );
  };

  const renderFolderBranch = (
    parentId: string | null,
    projectId: string | null,
    depth: number
  ) => {
    const branchFolders = folders.filter(
      f =>
        (f.parentId ?? null) === parentId &&
        (f.projectId ?? null) === projectId &&
        (!q || f.name.toLowerCase().includes(q))
    );

    return branchFolders.map(folder => {
      const folderKey = `folder:${folder.id}`;
      const open = isExpanded(folderKey, true);
      const docsInFolder = filteredDocs.filter(
        d => docFolderMap.get(d.id) === folder.id
      );
      const isRenamingThis =
        renaming?.kind === 'folder' && renaming.id === folder.id;

      return (
        <div key={folder.id}>
          <div
            className={studioStyles.treeRow}
            data-drag-over={dragOverId === folderKey}
            style={{ paddingLeft: 8 + depth * 14 }}
            onClick={() => toggle(folderKey)}
            onDragOver={e => {
              if (e.dataTransfer.types.includes('text/research-doc-id')) {
                e.preventDefault();
                setDragOverId(folderKey);
              }
            }}
            onDragLeave={() => setDragOverId(null)}
            onDrop={e => {
              e.preventDefault();
              setDragOverId(null);
              const docId = e.dataTransfer.getData('text/research-doc-id');
              if (docId) {
                onMoveDocumentToTarget(docId, {
                  projectId,
                  folderId: folder.id,
                });
              }
            }}
            onContextMenu={e => {
              e.preventDefault();
              setMenu({
                x: e.clientX,
                y: e.clientY,
                targetType: 'folder',
                id: folder.id,
                label: folder.name,
              });
            }}
          >
            {open ? (
              <ArrowDownSmallIcon style={{ fontSize: 16, flexShrink: 0, color: '#27272A' }} />
            ) : (
              <ArrowRightSmallIcon style={{ fontSize: 16, flexShrink: 0, color: '#27272A' }} />
            )}
            <FolderIcon
              style={{ fontSize: 16, color: '#171717', flexShrink: 0 }}
            />
            {isRenamingThis ? (
              <input
                autoFocus
                value={renaming.value}
                onClick={e => e.stopPropagation()}
                onChange={e =>
                  setRenaming(prev =>
                    prev ? { ...prev, value: e.target.value } : null
                  )
                }
                onKeyDown={e => {
                  if (e.key === 'Enter' && renaming.value.trim()) {
                    onRenameFolder(folder.id, renaming.value.trim());
                    setRenaming(null);
                  } else if (e.key === 'Escape') {
                    setRenaming(null);
                  }
                }}
                onBlur={() => {
                  if (
                    renaming.value.trim() &&
                    renaming.value.trim() !== folder.name
                  ) {
                    onRenameFolder(folder.id, renaming.value.trim());
                  }
                  setRenaming(null);
                }}
                style={{
                  flex: 1,
                  fontSize: 13,
                  border: '1px solid #171717',
                  borderRadius: 5,
                  padding: '2px 6px',
                  background: '#FFFFFF',
                  color: '#171717',
                }}
              />
            ) : (
              <span className={studioStyles.treeRowLabel} style={{ fontWeight: 600 }}>{folder.name}</span>
            )}
          </div>
          {open ? (
            <>
              {renderFolderBranch(folder.id, projectId, depth + 1)}
              {docsInFolder.map(doc => renderDocRow(doc, depth + 1))}
            </>
          ) : null}
        </div>
      );
    });
  };

  return (
    <aside
      className={studioStyles.leftSidebar}
      style={{ width }}
      onClick={() => {
        if (menu) setMenu(null);
        if (moreOpen) setMoreOpen(false);
      }}
    >
      {/* Header */}
      <div className={studioStyles.sidebarHeader}>
        <span className={studioStyles.sidebarTitle}>Research Explorer</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 3, position: 'relative' }}>
          <button
            type="button"
            className={studioStyles.iconBtn}
            style={{ width: 28, height: 28 }}
            title="New folder"
            onClick={() =>
              setNewFolderInput({ parentId: null, projectId: null, name: '' })
            }
          >
            <FolderIcon style={{ fontSize: 17 }} />
          </button>
          <button
            type="button"
            className={studioStyles.iconBtn}
            style={{ width: 28, height: 28 }}
            title="New research document"
            onClick={() => onCreateDocument()}
          >
            <PlusIcon style={{ fontSize: 17 }} />
          </button>
          <button
            type="button"
            className={studioStyles.iconBtn}
            style={{ width: 28, height: 28 }}
            title="Import file (PDF / BibTeX)"
            onClick={onImportFile}
          >
            <UploadIcon style={{ fontSize: 17 }} />
          </button>
          <button
            type="button"
            className={studioStyles.iconBtn}
            style={{ width: 28, height: 28 }}
            title="More options"
            onClick={e => {
              e.stopPropagation();
              setMoreOpen(o => !o);
            }}
          >
            <MoreHorizontalIcon style={{ fontSize: 17 }} />
          </button>
          {moreOpen ? (
            <div
              className={studioStyles.dropdownMenu}
              style={{ top: 28, right: 0, minWidth: 165 }}
              onClick={e => e.stopPropagation()}
            >
              <button
                type="button"
                className={studioStyles.dropdownItem}
                onClick={() => {
                  setExpanded({
                    projects: true,
                    library: true,
                    references: true,
                    templates: true,
                    datasets: true,
                    standalone: true,
                  });
                  setMoreOpen(false);
                }}
              >
                Expand All Sections
              </button>
              <button
                type="button"
                className={studioStyles.dropdownItem}
                onClick={() => {
                  setExpanded({
                    projects: true,
                    library: false,
                    references: false,
                    templates: false,
                    datasets: false,
                    standalone: false,
                  });
                  setMoreOpen(false);
                }}
              >
                Collapse Secondary
              </button>
              <button
                type="button"
                className={studioStyles.dropdownItem}
                onClick={() => {
                  setNewFolderInput({ parentId: null, projectId: null, name: '' });
                  setMoreOpen(false);
                }}
              >
                + Create Folder
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Search */}
      <div style={{ padding: '10px 10px 4px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '7px 10px',
            borderRadius: 8,
            background: '#FFFFFF',
            border: '1px solid #D4D4DC',
          }}
        >
          <SearchIcon style={{ fontSize: 16, color: '#27272A', flexShrink: 0 }} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search files..."
            style={{
              width: '100%',
              border: 'none',
              outline: 'none',
              fontSize: 13,
              fontWeight: 500,
              background: 'transparent',
              color: '#171717',
            }}
          />
        </div>
      </div>

      {/* Inline New Folder Creator */}
      {newFolderInput ? (
        <form
          onSubmit={e => {
            e.preventDefault();
            if (newFolderInput.name.trim()) {
              onCreateFolder(
                newFolderInput.name.trim(),
                newFolderInput.parentId,
                newFolderInput.projectId
              );
            }
            setNewFolderInput(null);
          }}
          style={{
            margin: '4px 8px',
            padding: 8,
            borderRadius: 8,
            background: '#FFFFFF',
            border: '1px solid #7040C8',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <input
            autoFocus
            placeholder="Folder name..."
            value={newFolderInput.name}
            onChange={e =>
              setNewFolderInput(prev =>
                prev ? { ...prev, name: e.target.value } : null
              )
            }
            style={{
              fontSize: 12,
              padding: '4px 6px',
              border: '1px solid #E5E5EA',
              borderRadius: 5,
              outline: 'none',
            }}
          />
          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
            <button
              type="button"
              className={studioStyles.compactBtn}
              style={{ height: 24, fontSize: 11 }}
              onClick={() => setNewFolderInput(null)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={studioStyles.primaryActionBtn}
              style={{ height: 24, fontSize: 11, padding: '0 8px' }}
            >
              Create
            </button>
          </div>
        </form>
      ) : null}

      {/* Explorer Tree + Document Structure */}
      <div className={studioStyles.sidebarScroll}>
        {/* 0. DOCUMENT STRUCTURE (moved to left sidebar) */}
        {content ? (
          <div style={{ marginBottom: 6 }}>
            <div
              className={studioStyles.treeSectionHeader}
              style={{ cursor: 'pointer', marginTop: 0 }}
              onClick={() => toggle('structure')}
            >
              <span>Document Structure</span>
              <span>{isExpanded('structure', true) ? '▾' : '▸'}</span>
            </div>

            {isExpanded('structure', true) ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5,
                  padding: '4px 4px 8px',
                  borderBottom: '1px solid #E2E2E8',
                }}
              >
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    style={{
                      flex: 1,
                      height: 28,
                      fontSize: 12,
                      justifyContent: 'center',
                    }}
                    onClick={() => onAddSectionAtCursor(1)}
                  >
                    <PlusIcon /> Section
                  </button>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    style={{
                      flex: 1,
                      height: 28,
                      fontSize: 12,
                      justifyContent: 'center',
                    }}
                    onClick={() => onAddSectionAtCursor(2)}
                  >
                    <PlusIcon /> Subsection
                  </button>
                </div>

                {(
                  [
                    ['Title', 'abstract'],
                    ['Authors', 'abstract'],
                    ['Abstract', 'abstract'],
                    ['Index Terms', 'indexTerms'],
                  ] as const
                ).map(([label, area]) => (
                  <div
                    key={label}
                    className={studioStyles.treeRow}
                    style={{ padding: '5px 8px', fontSize: 12.5 }}
                    onClick={() => onJumpToTarget(area)}
                  >
                    <PageIcon style={{ fontSize: 15, color: '#27272A' }} />
                    <span className={studioStyles.treeRowLabel}>{label}</span>
                  </div>
                ))}

                {content.sections.map((sec, idx) => (
                  <div
                    key={sec.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 3,
                      paddingLeft: (sec.level - 1) * 10,
                    }}
                  >
                    <input
                      className={styles.inputControl}
                      style={{
                        flex: 1,
                        padding: '4px 7px',
                        fontSize: 12.5,
                        fontWeight: 600,
                        color: '#171717',
                      }}
                      value={sec.heading}
                      onClick={() => onJumpToTarget('section', sec.id)}
                      onChange={e => {
                        const next = [...content.sections];
                        next[idx] = { ...next[idx], heading: e.target.value };
                        onChangeContent({ ...content, sections: next });
                      }}
                    />
                    <button
                      type="button"
                      className={studioStyles.iconBtn}
                      style={{ width: 22, height: 22, fontSize: 12 }}
                      disabled={idx === 0}
                      onClick={() => {
                        const next = [...content.sections];
                        [next[idx - 1], next[idx]] = [
                          next[idx],
                          next[idx - 1],
                        ];
                        onChangeContent({ ...content, sections: next });
                      }}
                      title="Move up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className={studioStyles.iconBtn}
                      style={{ width: 22, height: 22, fontSize: 12 }}
                      disabled={idx === content.sections.length - 1}
                      onClick={() => {
                        const next = [...content.sections];
                        [next[idx + 1], next[idx]] = [
                          next[idx],
                          next[idx + 1],
                        ];
                        onChangeContent({ ...content, sections: next });
                      }}
                      title="Move down"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className={studioStyles.iconBtn}
                      style={{ width: 22, height: 22, color: '#DC2626' }}
                      onClick={() =>
                        onChangeContent({
                          ...content,
                          sections: content.sections.filter(
                            (_, i) => i !== idx
                          ),
                        })
                      }
                      title="Remove section"
                    >
                      <DeleteIcon style={{ fontSize: 13 }} />
                    </button>
                  </div>
                ))}

                <div
                  className={studioStyles.treeRow}
                  style={{ padding: '5px 8px', fontSize: 12.5 }}
                  onClick={() => onJumpToTarget('references')}
                >
                  <QuoteIcon style={{ fontSize: 15, color: '#171717' }} />
                  <span className={studioStyles.treeRowLabel}>
                    References ({content.references.length})
                  </span>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* 1. RESEARCH PROJECTS */}
        <div
          className={studioStyles.treeSectionHeader}
          style={{ cursor: 'pointer', marginTop: 0 }}
          onClick={() => toggle('projects')}
        >
          <span>Research Projects</span>
          <span>{isExpanded('projects', true) ? '▾' : '▸'}</span>
        </div>

        {isExpanded('projects', true) ? (
          <>
            {projects.map(project => {
              const pKey = `proj:${project.id}`;
              const open = isExpanded(pKey, true);
              const projectDocs = filteredDocs.filter(
                d => d.projectId === project.id && !docFolderMap.has(d.id)
              );
              return (
                <div key={project.id}>
                  <div
                    className={studioStyles.treeRow}
                    data-drag-over={dragOverId === pKey}
                    onClick={() => toggle(pKey)}
                    onDragOver={e => {
                      if (e.dataTransfer.types.includes('text/research-doc-id')) {
                        e.preventDefault();
                        setDragOverId(pKey);
                      }
                    }}
                    onDragLeave={() => setDragOverId(null)}
                    onDrop={e => {
                      e.preventDefault();
                      setDragOverId(null);
                      const docId = e.dataTransfer.getData('text/research-doc-id');
                      if (docId) {
                        onMoveDocumentToTarget(docId, {
                          projectId: project.id,
                          folderId: null,
                        });
                      }
                    }}
                    onContextMenu={e => {
                      e.preventDefault();
                      setMenu({
                        x: e.clientX,
                        y: e.clientY,
                        targetType: 'project',
                        id: project.id,
                        label: project.title,
                      });
                    }}
                  >
                    {open ? (
                      <ArrowDownSmallIcon style={{ fontSize: 16, flexShrink: 0, color: '#27272A' }} />
                    ) : (
                      <ArrowRightSmallIcon style={{ fontSize: 16, flexShrink: 0, color: '#27272A' }} />
                    )}
                    <FolderIcon
                      style={{ fontSize: 17, color: '#171717', flexShrink: 0 }}
                    />
                    <span className={studioStyles.treeRowLabel} style={{ fontWeight: 700, color: '#111827' }}>
                      {project.title}
                    </span>
                  </div>
                  {open ? (
                    <>
                      {renderFolderBranch(null, project.id, 1)}
                      {projectDocs.map(doc => renderDocRow(doc, 1))}
                      {projectDocs.length === 0 &&
                      folders.filter(f => f.projectId === project.id).length ===
                        0 ? (
                        <div
                          className={studioStyles.treeRow}
                          style={{
                            paddingLeft: 28,
                            fontSize: 11.5,
                            color: '#777782',
                          }}
                          onClick={() =>
                            onCreateDocument({ projectId: project.id })
                          }
                        >
                          + Add manuscript
                        </div>
                      ) : null}
                    </>
                  ) : null}
                </div>
              );
            })}

            {/* Workspace-level custom folders */}
            {renderFolderBranch(null, null, 0)}

            {/* Standalone manuscripts */}
            {filteredDocs
              .filter(d => !d.projectId && !docFolderMap.has(d.id))
              .map(doc => renderDocRow(doc, 0))}
          </>
        ) : null}

        {/* 2. RESEARCH LIBRARY */}
        <div
          className={studioStyles.treeSectionHeader}
          style={{ cursor: 'pointer' }}
          onClick={() => toggle('library')}
        >
          <span>Research Library ({papers.length})</span>
          <span>{isExpanded('library', true) ? '▾' : '▸'}</span>
        </div>

        {isExpanded('library', true) ? (
          <>
            {(
              [
                ['unread', 'Unread Papers', papersByStatus.unread],
                ['reading', 'Currently Reading', papersByStatus.reading],
                ['completed', 'Completed Papers', papersByStatus.completed],
                ['important', 'Important Papers', papersByStatus.important],
              ] as const
            ).map(([bucket, label, items]) => {
              const bKey = `lib:${bucket}`;
              const open = isExpanded(bKey, false);
              return (
                <div key={bucket}>
                  <div
                    className={studioStyles.treeRow}
                    onClick={() => toggle(bKey)}
                  >
                    {open ? (
                      <ArrowDownSmallIcon style={{ fontSize: 16, flexShrink: 0, color: '#27272A' }} />
                    ) : (
                      <ArrowRightSmallIcon style={{ fontSize: 16, flexShrink: 0, color: '#27272A' }} />
                    )}
                    <BookPanelIcon
                      style={{ fontSize: 16, color: '#171717', flexShrink: 0 }}
                    />
                    <span className={studioStyles.treeRowLabel} style={{ fontWeight: 600 }}>{label}</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#3F3F46', background: '#E4E4E9', padding: '1px 7px', borderRadius: 999 }}>
                      {items.length}
                    </span>
                  </div>
                  {open
                    ? items.map(paper => (
                        <div
                          key={paper.id}
                          className={studioStyles.treeRow}
                          style={{ paddingLeft: 26 }}
                          onClick={() => onOpenPaper(paper)}
                          title={paper.title}
                        >
                          <FileIcon
                            style={{
                              fontSize: 16,
                              color: '#171717',
                              flexShrink: 0,
                            }}
                          />
                          <span className={studioStyles.treeRowLabel}>
                            {paper.title}
                          </span>
                        </div>
                      ))
                    : null}
                </div>
              );
            })}
          </>
        ) : null}

        {/* 3. REFERENCES */}
        <div
          className={studioStyles.treeSectionHeader}
          style={{ cursor: 'pointer' }}
          onClick={() => toggle('references')}
        >
          <span>References ({references.length})</span>
          <span>{isExpanded('references', false) ? '▾' : '▸'}</span>
        </div>

        {isExpanded('references', false) ? (
          <>
            {(
              [
                ['ieee', 'IEEE References', referenceBuckets.ieee],
                ['apa', 'APA References', referenceBuckets.apa],
                ['bibtex', 'Imported BibTeX', referenceBuckets.bibtex],
                ['unverified', 'Unverified References', referenceBuckets.unverified],
              ] as const
            ).map(([bucket, label, count]) => (
              <div
                key={bucket}
                className={studioStyles.treeRow}
                onClick={() => onOpenReferencesBucket(bucket)}
              >
                <QuoteIcon style={{ fontSize: 16, color: '#171717', flexShrink: 0 }} />
                <span className={studioStyles.treeRowLabel}>{label}</span>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#3F3F46', background: '#E4E4E9', padding: '1px 7px', borderRadius: 999 }}>{count}</span>
              </div>
            ))}
          </>
        ) : null}

        {/* 4. TEMPLATES */}
        <div
          className={studioStyles.treeSectionHeader}
          style={{ cursor: 'pointer' }}
          onClick={() => toggle('templates')}
        >
          <span>Templates</span>
          <span>{isExpanded('templates', false) ? '▾' : '▸'}</span>
        </div>

        {isExpanded('templates', false) ? (
          <>
            {TEMPLATE_ITEMS.map(tpl => (
              <div
                key={tpl.type}
                className={studioStyles.treeRow}
                onClick={() => onOpenTemplate(tpl.type)}
              >
                <ViewLayersIcon
                  style={{ fontSize: 16, color: '#171717', flexShrink: 0 }}
                />
                <span className={studioStyles.treeRowLabel}>{tpl.label}</span>
              </div>
            ))}
          </>
        ) : null}

        {/* 5. DATASETS & NOTES */}
        <div
          className={studioStyles.treeSectionHeader}
          style={{ cursor: 'pointer' }}
          onClick={() => toggle('datasets')}
        >
          <span>Datasets & Research Notes</span>
          <span>{isExpanded('datasets', false) ? '▾' : '▸'}</span>
        </div>

        {isExpanded('datasets', false) ? (
          <>
            <div
              className={studioStyles.treeRow}
              onClick={() => onOpenTab('literature')}
            >
              <ExperimentIcon
                style={{ fontSize: 16, color: '#171717', flexShrink: 0 }}
              />
              <span className={studioStyles.treeRowLabel}>
                Literature Matrix & Experiments
              </span>
            </div>
            {noteItems.map(p => (
              <div
                key={p.id}
                className={studioStyles.treeRow}
                onClick={() =>
                  p.personalNotesDocId && onOpenNoteDoc(p.personalNotesDocId)
                }
                title={`Notes: ${p.title}`}
              >
                <PageIcon style={{ fontSize: 16, color: '#27272A', flexShrink: 0 }} />
                <span className={studioStyles.treeRowLabel}>
                  Notes — {p.title}
                </span>
              </div>
            ))}
          </>
        ) : null}
      </div>

      {/* Right-click Context Menu */}
      {menu ? (
        <div
          className={studioStyles.contextMenu}
          style={{ left: menu.x, top: menu.y }}
          onClick={e => e.stopPropagation()}
        >
          {menu.targetType === 'doc' ? (
            <>
              <button
                type="button"
                className={studioStyles.dropdownItem}
                onClick={() => {
                  const doc = documents.find(d => d.id === menu.id);
                  if (doc) onSelectDocument(doc);
                  setMenu(null);
                }}
              >
                <span>Open in Editor</span>
              </button>
              <button
                type="button"
                className={studioStyles.dropdownItem}
                onClick={() => {
                  const doc = documents.find(d => d.id === menu.id);
                  if (doc) {
                    setRenaming({ kind: 'doc', id: doc.id, value: doc.title });
                  }
                  setMenu(null);
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <EditIcon /> Rename
                </span>
              </button>
              <button
                type="button"
                className={studioStyles.dropdownItem}
                onClick={() => {
                  const doc = documents.find(d => d.id === menu.id);
                  if (doc) onDuplicateDocument(doc);
                  setMenu(null);
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <DuplicateIcon /> Duplicate
                </span>
              </button>
              <button
                type="button"
                className={studioStyles.dropdownItem}
                style={{ color: '#DC2626' }}
                onClick={() => {
                  const doc = documents.find(d => d.id === menu.id);
                  if (doc) onDeleteDocument(doc);
                  setMenu(null);
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <DeleteIcon /> Delete
                </span>
              </button>
            </>
          ) : null}

          {menu.targetType === 'folder' ? (
            <>
              <button
                type="button"
                className={studioStyles.dropdownItem}
                onClick={() => {
                  const folder = folders.find(f => f.id === menu.id);
                  onCreateDocument({
                    projectId: folder?.projectId ?? undefined,
                    folderId: menu.id,
                  });
                  setMenu(null);
                }}
              >
                <span>+ New Document Here</span>
              </button>
              <button
                type="button"
                className={studioStyles.dropdownItem}
                onClick={() => {
                  const folder = folders.find(f => f.id === menu.id);
                  setNewFolderInput({
                    parentId: menu.id,
                    projectId: folder?.projectId ?? null,
                    name: '',
                  });
                  setMenu(null);
                }}
              >
                <span>+ New Subfolder</span>
              </button>
              <button
                type="button"
                className={studioStyles.dropdownItem}
                onClick={() => {
                  setRenaming({
                    kind: 'folder',
                    id: menu.id,
                    value: menu.label,
                  });
                  setMenu(null);
                }}
              >
                <span>Rename Folder</span>
              </button>
              <button
                type="button"
                className={studioStyles.dropdownItem}
                style={{ color: '#DC2626' }}
                onClick={() => {
                  onDeleteFolder(menu.id);
                  setMenu(null);
                }}
              >
                <span>Delete Folder</span>
              </button>
            </>
          ) : null}

          {menu.targetType === 'project' ? (
            <>
              <button
                type="button"
                className={studioStyles.dropdownItem}
                onClick={() => {
                  onCreateDocument({ projectId: menu.id });
                  setMenu(null);
                }}
              >
                <span>+ New Manuscript</span>
              </button>
              <button
                type="button"
                className={studioStyles.dropdownItem}
                onClick={() => {
                  setNewFolderInput({
                    parentId: null,
                    projectId: menu.id,
                    name: '',
                  });
                  setMenu(null);
                }}
              >
                <span>+ New Folder in Project</span>
              </button>
            </>
          ) : null}
        </div>
      ) : null}
    </aside>
  );
};
