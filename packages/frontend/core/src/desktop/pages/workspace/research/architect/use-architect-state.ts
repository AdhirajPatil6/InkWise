import type {
  ArchitectBlock,
  ArchitectDocument,
  ArchitectSection,
  ArchitectSuggestion,
  ArchitectTemplateConfig,
  ArchitectTemplateId,
  ArchitectVersionSnapshot,
} from '@affine/core/modules/research';
import { useCallback, useState } from 'react';

function cloneDoc(doc: ArchitectDocument): ArchitectDocument {
  return structuredClone(doc);
}

/**
 * Human-in-the-loop state manager for InkWise AI Document Architect:
 * - Preserves `original_text` and original ordering on every block/section
 * - Undo / Redo stacks + explicit Version History snapshots & comparison
 * - Accept / Reject / Edit / Ignore individual AI suggestions
 */
export function useArchitectState() {
  const [document, setDocumentState] = useState<ArchitectDocument | null>(null);
  const [templateConfig, setTemplateConfig] =
    useState<ArchitectTemplateConfig | null>(null);
  const [suggestions, setSuggestions] = useState<ArchitectSuggestion[]>([]);
  const [undoStack, setUndoStack] = useState<ArchitectDocument[]>([]);
  const [redoStack, setRedoStack] = useState<ArchitectDocument[]>([]);
  const [formattingWarnings, setFormattingWarnings] = useState<string[]>([]);

  const applyDocChange = useCallback(
    (updater: (prev: ArchitectDocument) => ArchitectDocument) => {
      setDocumentState(prev => {
        if (!prev) return prev;
        setUndoStack(u => [...u.slice(-24), cloneDoc(prev)]);
        setRedoStack([]);
        return updater(cloneDoc(prev));
      });
    },
    []
  );

  const loadDocument = useCallback(
    (
      nextDoc: ArchitectDocument,
      nextTemplate: ArchitectTemplateConfig,
      warnings: string[] = []
    ) => {
      setDocumentState(cloneDoc(nextDoc));
      setTemplateConfig(nextTemplate);
      setFormattingWarnings(warnings);
      setUndoStack([]);
      setRedoStack([]);
    },
    []
  );

  const undo = useCallback(() => {
    setUndoStack(prevUndo => {
      if (prevUndo.length === 0) return prevUndo;
      const previous = prevUndo[prevUndo.length - 1];
      setDocumentState(current => {
        if (current) setRedoStack(r => [...r, cloneDoc(current)]);
        return cloneDoc(previous);
      });
      return prevUndo.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setRedoStack(prevRedo => {
      if (prevRedo.length === 0) return prevRedo;
      const next = prevRedo[prevRedo.length - 1];
      setDocumentState(current => {
        if (current) setUndoStack(u => [...u, cloneDoc(current)]);
        return cloneDoc(next);
      });
      return prevRedo.slice(0, -1);
    });
  }, []);

  const saveSnapshot = useCallback(
    (label: string) => {
      applyDocChange(prev => {
        const snap: ArchitectVersionSnapshot = {
          version_id: `ver_${Date.now()}`,
          created_at: new Date().toISOString(),
          label,
          title: prev.title,
          template: prev.template,
          sections: structuredClone(prev.sections),
          references: [...prev.references],
        };
        return {
          ...prev,
          version_history: [...prev.version_history, snap],
        };
      });
    },
    [applyDocChange]
  );

  const restoreSnapshot = useCallback(
    (versionId: string) => {
      applyDocChange(prev => {
        const target = prev.version_history.find(
          v => v.version_id === versionId
        );
        if (!target) return prev;
        return {
          ...prev,
          title: target.title,
          template: target.template,
          sections: structuredClone(target.sections),
          references: [...target.references],
        };
      });
    },
    [applyDocChange]
  );

  const restoreOriginalDocument = useCallback(() => {
    applyDocChange(prev => {
      const initial = prev.version_history[0];
      if (initial) {
        return {
          ...prev,
          title: initial.title,
          sections: structuredClone(initial.sections).map(sec => ({
            ...sec,
            blocks: sec.blocks.map(b => ({
              ...b,
              current_text: b.original_text,
              origin: 'author',
              ai_modified: false,
            })),
          })),
          references: [...initial.references],
        };
      }
      return {
        ...prev,
        sections: prev.sections.map(sec => ({
          ...sec,
          blocks: sec.blocks.map(b => ({
            ...b,
            current_text: b.original_text,
            origin: 'author',
            ai_modified: false,
          })),
        })),
      };
    });
    setSuggestions(prev =>
      prev.map(s => (s.status === 'accepted' ? { ...s, status: 'pending' } : s))
    );
  }, [applyDocChange]);

  const restoreOriginalOrder = useCallback(() => {
    applyDocChange(prev => ({
      ...prev,
      sections: [...prev.sections]
        .sort((a, b) => a.source_order - b.source_order)
        .map(sec => ({
          ...sec,
          blocks: [...sec.blocks].sort(
            (a, b) => a.source_index - b.source_index
          ),
        })),
    }));
  }, [applyDocChange]);

  const moveSection = useCallback(
    (sectionId: string, direction: -1 | 1) => {
      applyDocChange(prev => {
        const idx = prev.sections.findIndex(s => s.section_id === sectionId);
        const nextIdx = idx + direction;
        if (idx < 0 || nextIdx < 0 || nextIdx >= prev.sections.length) {
          return prev;
        }
        const copy = [...prev.sections];
        const [item] = copy.splice(idx, 1);
        copy.splice(nextIdx, 0, item);
        return { ...prev, sections: copy };
      });
    },
    [applyDocChange]
  );

  const moveBlock = useCallback(
    (
      fromSectionId: string,
      blockId: string,
      toSectionId: string,
      toIndex?: number
    ) => {
      applyDocChange(prev => {
        let moved: ArchitectBlock | null = null;
        const removed = prev.sections.map(sec => {
          if (sec.section_id !== fromSectionId) return sec;
          const idx = sec.blocks.findIndex(b => b.block_id === blockId);
          if (idx < 0) return sec;
          const nextBlocks = [...sec.blocks];
          [moved] = nextBlocks.splice(idx, 1);
          return { ...sec, blocks: nextBlocks };
        });
        if (!moved) return prev;
        const movedBlock = moved;
        const inserted = removed.map(sec => {
          if (sec.section_id !== toSectionId) return sec;
          const nextBlocks = [...sec.blocks];
          const insertAt =
            typeof toIndex === 'number'
              ? Math.max(0, Math.min(toIndex, nextBlocks.length))
              : nextBlocks.length;
          nextBlocks.splice(insertAt, 0, movedBlock);
          return { ...sec, blocks: nextBlocks };
        });
        return { ...prev, sections: inserted };
      });
    },
    [applyDocChange]
  );

  const updateMeta = useCallback(
    (
      patch: Partial<Pick<ArchitectDocument, 'title' | 'subtitle' | 'abstract'>>
    ) => {
      applyDocChange(prev => ({ ...prev, ...patch }));
    },
    [applyDocChange]
  );

  const updateSectionHeading = useCallback(
    (sectionId: string, heading: string) => {
      applyDocChange(prev => ({
        ...prev,
        sections: prev.sections.map(sec =>
          sec.section_id === sectionId ? { ...sec, heading } : sec
        ),
      }));
    },
    [applyDocChange]
  );

  const updateBlockText = useCallback(
    (sectionId: string, blockId: string, nextText: string) => {
      applyDocChange(prev => ({
        ...prev,
        sections: prev.sections.map(sec => {
          if (sec.section_id !== sectionId) return sec;
          return {
            ...sec,
            blocks: sec.blocks.map(b =>
              b.block_id === blockId
                ? {
                    ...b,
                    current_text: nextText,
                    origin:
                      nextText === b.original_text ? 'author' : 'author_edited',
                  }
                : b
            ),
          };
        }),
      }));
    },
    [applyDocChange]
  );

  const restoreBlockOriginal = useCallback(
    (sectionId: string, blockId: string) => {
      applyDocChange(prev => ({
        ...prev,
        sections: prev.sections.map(sec => {
          if (sec.section_id !== sectionId) return sec;
          return {
            ...sec,
            blocks: sec.blocks.map(b =>
              b.block_id === blockId
                ? {
                    ...b,
                    current_text: b.original_text,
                    origin: 'author',
                    ai_modified: false,
                  }
                : b
            ),
          };
        }),
      }));
    },
    [applyDocChange]
  );

  const actOnSuggestion = useCallback(
    (
      suggestionId: string,
      action: 'accept' | 'reject' | 'ignore' | 'edit',
      editedText?: string
    ) => {
      const target = suggestions.find(s => s.suggestion_id === suggestionId);
      if (!target) return;

      if (action === 'accept' || action === 'edit') {
        const replacement =
          action === 'edit' && editedText?.trim()
            ? editedText.trim()
            : target.suggested_text.trim();
        if (replacement && target.block_id) {
          applyDocChange(prev => ({
            ...prev,
            sections: prev.sections.map(sec => ({
              ...sec,
              blocks: sec.blocks.map(b =>
                b.block_id === target.block_id
                  ? {
                      ...b,
                      current_text: replacement,
                      origin:
                        action === 'edit'
                          ? 'author_edited'
                          : 'author_accepted_ai',
                      ai_modified: true,
                    }
                  : b
              ),
            })),
          }));
        }
        setSuggestions(prev =>
          prev.map(s =>
            s.suggestion_id === suggestionId
              ? {
                  ...s,
                  status: 'accepted',
                  edited_text: action === 'edit' ? replacement : s.edited_text,
                }
              : s
          )
        );
        return;
      }

      if (action === 'reject') {
        // Strictly leaves document content untouched.
        setSuggestions(prev =>
          prev.map(s =>
            s.suggestion_id === suggestionId ? { ...s, status: 'rejected' } : s
          )
        );
        return;
      }

      setSuggestions(prev =>
        prev.map(s =>
          s.suggestion_id === suggestionId ? { ...s, status: 'ignored' } : s
        )
      );
    },
    [applyDocChange, suggestions]
  );

  const applyDeterministicFormat = useCallback(
    (
      nextTemplate: ArchitectTemplateId,
      config: ArchitectTemplateConfig,
      warnings: string[]
    ) => {
      setTemplateConfig(config);
      setFormattingWarnings(warnings);
      setDocumentState(prev =>
        prev ? { ...prev, template: nextTemplate } : prev
      );
    },
    []
  );

  return {
    document,
    setDocumentState,
    templateConfig,
    suggestions,
    setSuggestions,
    undoStack,
    redoStack,
    formattingWarnings,
    setFormattingWarnings,
    loadDocument,
    undo,
    redo,
    saveSnapshot,
    restoreSnapshot,
    restoreOriginalDocument,
    restoreOriginalOrder,
    moveSection,
    moveBlock,
    updateMeta,
    updateSectionHeading,
    updateBlockText,
    restoreBlockOriginal,
    actOnSuggestion,
    applyDeterministicFormat,
  };
}

export type ArchitectStateController = ReturnType<typeof useArchitectState>;
export type { ArchitectSection };
