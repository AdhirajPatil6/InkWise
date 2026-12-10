/**
 * @vitest-environment happy-dom
 */
import type {
  ArchitectDocument,
  ArchitectSuggestion,
  ArchitectTemplateConfig,
} from '@affine/core/modules/research';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useArchitectState } from '../architect/use-architect-state';

const SAMPLE_DOC: ArchitectDocument = {
  title: 'Original Paper Title',
  authors: ['Author One'],
  keywords: ['ml'],
  document_type: 'research_paper',
  template: 'ieee',
  mode: 'format',
  metadata: {},
  sections: [
    {
      section_id: 'section_001',
      heading: 'Introduction',
      level: 1,
      status: 'Detected',
      source_order: 0,
      blocks: [
        {
          block_id: 'block_001',
          type: 'paragraph',
          original_text: 'Original wording one.',
          current_text: 'Original wording one.',
          origin: 'author',
          ai_modified: false,
          source_index: 0,
          suggestions: [],
        },
      ],
    },
    {
      section_id: 'section_002',
      heading: 'Conclusion',
      level: 1,
      status: 'Detected',
      source_order: 1,
      blocks: [
        {
          block_id: 'block_002',
          type: 'paragraph',
          original_text: 'Original wording two.',
          current_text: 'Original wording two.',
          origin: 'author',
          ai_modified: false,
          source_index: 1,
          suggestions: [],
        },
      ],
    },
  ],
  references: [],
  completeness: [],
  missing_questions: [],
  version_history: [
    {
      version_id: 'ver_init',
      created_at: '2026-12-06T00:00:00Z',
      label: 'Initial Original Snapshot',
      title: 'Original Paper Title',
      template: 'ieee',
      sections: [
        {
          section_id: 'section_001',
          heading: 'Introduction',
          level: 1,
          status: 'Detected',
          source_order: 0,
          blocks: [
            {
              block_id: 'block_001',
              type: 'paragraph',
              original_text: 'Original wording one.',
              current_text: 'Original wording one.',
              origin: 'author',
              ai_modified: false,
              source_index: 0,
              suggestions: [],
            },
          ],
        },
        {
          section_id: 'section_002',
          heading: 'Conclusion',
          level: 1,
          status: 'Detected',
          source_order: 1,
          blocks: [
            {
              block_id: 'block_002',
              type: 'paragraph',
              original_text: 'Original wording two.',
              current_text: 'Original wording two.',
              origin: 'author',
              ai_modified: false,
              source_index: 1,
              suggestions: [],
            },
          ],
        },
      ],
      references: [],
    },
  ],
};

const SAMPLE_TPL = {
  template_id: 'ieee',
  name: 'IEEE',
} as ArchitectTemplateConfig;

const SAMPLE_SUGGESTION: ArchitectSuggestion = {
  suggestion_id: 'sug_1',
  block_id: 'block_001',
  section_id: 'section_001',
  category: 'writing',
  title: 'Improve clarity',
  reason: 'Tighten wording',
  original_text: 'Original wording one.',
  suggested_text: 'Improved scholarly wording one.',
  status: 'pending',
};

describe('useArchitectState human-in-the-loop protections', () => {
  it('rejects a suggestion without affecting document content', () => {
    const { result } = renderHook(() => useArchitectState());
    act(() => {
      result.current.loadDocument(SAMPLE_DOC, SAMPLE_TPL);
      result.current.setSuggestions([SAMPLE_SUGGESTION]);
    });

    act(() => {
      result.current.actOnSuggestion('sug_1', 'reject');
    });

    expect(result.current.document?.sections[0].blocks[0].current_text).toBe(
      'Original wording one.'
    );
    expect(result.current.suggestions[0].status).toBe('rejected');
  });

  it('accepts a suggestion, preserves original_text, supports undo/redo and restore original', () => {
    const { result } = renderHook(() => useArchitectState());
    act(() => {
      result.current.loadDocument(SAMPLE_DOC, SAMPLE_TPL);
      result.current.setSuggestions([SAMPLE_SUGGESTION]);
    });

    act(() => {
      result.current.actOnSuggestion('sug_1', 'accept');
    });

    const b1 = result.current.document!.sections[0].blocks[0];
    expect(b1.current_text).toBe('Improved scholarly wording one.');
    expect(b1.original_text).toBe('Original wording one.');
    expect(b1.origin).toBe('author_accepted_ai');
    expect(b1.ai_modified).toBe(true);

    act(() => {
      result.current.undo();
    });
    expect(result.current.document!.sections[0].blocks[0].current_text).toBe(
      'Original wording one.'
    );

    act(() => {
      result.current.redo();
    });
    expect(result.current.document!.sections[0].blocks[0].current_text).toBe(
      'Improved scholarly wording one.'
    );

    act(() => {
      result.current.restoreOriginalDocument();
    });
    const restored = result.current.document!.sections[0].blocks[0];
    expect(restored.current_text).toBe('Original wording one.');
    expect(restored.origin).toBe('author');
    expect(restored.ai_modified).toBe(false);
  });

  it('reorders sections manually and restores original source order', () => {
    const { result } = renderHook(() => useArchitectState());
    act(() => {
      result.current.loadDocument(SAMPLE_DOC, SAMPLE_TPL);
    });

    act(() => {
      result.current.moveSection('section_002', -1);
    });
    expect(result.current.document!.sections.map(s => s.section_id)).toEqual([
      'section_002',
      'section_001',
    ]);

    act(() => {
      result.current.restoreOriginalOrder();
    });
    expect(result.current.document!.sections.map(s => s.section_id)).toEqual([
      'section_001',
      'section_002',
    ]);
  });
});
