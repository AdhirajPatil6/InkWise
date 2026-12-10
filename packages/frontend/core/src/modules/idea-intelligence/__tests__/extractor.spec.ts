import { Framework } from '@toeverything/infra';
import { describe, expect, it, vi } from 'vitest';

import { IdeaExtractorService } from '../services/extractor';

describe('IdeaExtractorService', () => {
  const framework = new Framework();
  framework.service(IdeaExtractorService);
  const extractor = framework.provider().get(IdeaExtractorService);

  it('extracts notes, edgeless-text, and text-bearing shapes while ignoring blank shapes and reading connectors', () => {
    const mockConnectors = [
      {
        id: 'conn-1',
        type: 'connector',
        source: { id: 'note-1' },
        target: { id: 'shape-1' },
      },
    ];
    const mockShapes = [
      {
        id: 'shape-1',
        type: 'shape',
        text: {
          toString: () =>
            'Personal Productivity Tracking\nDaily streaks #habits',
        },
        xywh: '[400,100,220,120]',
      },
      {
        id: 'shape-blank',
        type: 'shape',
        text: { toString: () => '   ' },
        xywh: '[700,100,100,100]',
      },
    ];

    const surfaceModel = {
      id: 'surface-1',
      flavour: 'affine:surface',
      props: {},
      getElementsByType: (type: string) => {
        if (type === 'connector') return mockConnectors;
        if (type === 'shape') return mockShapes;
        return [];
      },
      getElementById: (id: string) => mockShapes.find(s => s.id === id),
      updateElement: vi.fn(),
      addElement: vi.fn(() => 'conn-new'),
    };

    const noteModel = {
      id: 'note-1',
      flavour: 'affine:note',
      props: {
        xywh: '[40,60,280,150]',
        createdAt: 1733000000000,
      },
      children: [
        {
          id: 'p-1',
          flavour: 'affine:paragraph',
          text: { toString: () => 'Gamification in Education #learning' },
          children: [],
        },
        {
          id: 'p-2',
          flavour: 'affine:paragraph',
          text: {
            toString: () => 'Reward students for completing milestones.',
          },
          children: [],
        },
      ],
    };

    const edgelessTextModel = {
      id: 'etext-1',
      flavour: 'affine:edgeless-text',
      props: {
        xywh: '[100,320,240,80]',
        text: { toString: () => 'Adaptive Quiz Engine' },
      },
      children: [],
    };

    const mockStore: any = {
      root: { id: 'root-1' },
      blocks: {
        value: {
          'surface-1': { model: surfaceModel },
          'note-1': { model: noteModel },
          'etext-1': { model: edgelessTextModel },
        },
      },
      getBlocksByFlavour: (flavour: string) =>
        Object.values(mockStore.blocks.value).filter(
          (b: any) => b.model.flavour === flavour
        ),
      getBlock: (id: string) => mockStore.blocks.value[id],
      updateBlock: vi.fn(),
      addBlock: vi.fn(() => 'new-block-id'),
      transact: (fn: () => void) => fn(),
    };

    const nodes = extractor.extractNodes(mockStore, { docTags: ['research'] });
    expect(nodes.map(n => n.id)).toEqual(['note-1', 'etext-1', 'shape-1']);

    const noteNode = nodes.find(n => n.id === 'note-1')!;
    expect(noteNode.title).toBe('Gamification in Education #learning');
    expect(noteNode.tags).toEqual(
      expect.arrayContaining(['research', 'learning'])
    );
    expect(noteNode.permanentNeighborIds).toEqual(['shape-1']);

    const shapeNode = nodes.find(n => n.id === 'shape-1')!;
    expect(shapeNode.permanentNeighborIds).toEqual(['note-1']);

    // Verify applyNodePositions updates both block models and surface elements
    extractor.applyNodePositions(mockStore, {
      'note-1': { x: 10, y: 20, w: 280, h: 150 },
      'shape-1': { x: 300, y: 200, w: 220, h: 120 },
    });
    expect(mockStore.updateBlock).toHaveBeenCalledWith(noteModel, {
      xywh: '[10,20,280,150]',
    });
    expect(surfaceModel.updateElement).toHaveBeenCalledWith('shape-1', {
      xywh: '[300,200,220,120]',
    });

    // Verify createPermanentConnector deduplicates existing connections and creates new ones
    expect(
      extractor.createPermanentConnector(mockStore, 'note-1', 'shape-1')
    ).toBe('conn-1');
    expect(
      extractor.createPermanentConnector(
        mockStore,
        'note-1',
        'etext-1',
        'synergy'
      )
    ).toBe('conn-new');
    expect(surfaceModel.addElement).toHaveBeenCalledTimes(1);
  });

  it('extracts linked-docs, synced-docs, images, embeds, bookmarks, and frame obstacles cleanly', () => {
    const mockStore: any = {
      root: { id: 'root-2' },
      getBlocksByFlavour: () => [],
      blocks: {
        value: {
          'linked-1': {
            model: {
              id: 'linked-1',
              flavour: 'affine:embed-linked-doc',
              props: {
                xywh: '[10,10,280,140]',
                pageId: 'doc-xyz',
                title: 'Inline Doc Title',
              },
            },
          },
          'synced-1': {
            model: {
              id: 'synced-1',
              flavour: 'affine:embed-synced-doc',
              props: {
                xywh: '[320,10,280,140]',
                pageId: 'doc-sync',
              },
            },
          },
          'img-1': {
            model: {
              id: 'img-1',
              flavour: 'affine:image',
              props: {
                xywh: '[640,10,240,180]',
                caption: 'System Architecture Diagram',
              },
            },
          },
          'yt-1': {
            model: {
              id: 'yt-1',
              flavour: 'affine:embed-youtube',
              props: {
                xywh: '[10,220,300,180]',
                title: 'Keynote Talk #ai',
                url: 'https://youtube.com/watch?v=123',
              },
            },
          },
          'bm-1': {
            model: {
              id: 'bm-1',
              flavour: 'affine:bookmark',
              props: {
                xywh: '[340,220,260,120]',
                title: 'Research Paper',
                url: 'https://example.org/paper',
              },
            },
          },
          'frame-1': {
            model: {
              id: 'frame-1',
              flavour: 'affine:frame',
              props: {
                xywh: '[0,0,900,600]',
              },
            },
          },
        },
      },
      addBlock: vi.fn(() => 'linked-new'),
      transact: (fn: () => void) => fn(),
    };

    const nodes = extractor.extractNodes(mockStore, {
      externalDocMeta: {
        'doc-xyz': {
          title: 'Workspace Spec Document',
          tags: ['spec'],
          isFavorite: true,
        },
      },
    });

    expect(nodes.map(n => n.kind)).toEqual([
      'linked-doc',
      'synced-doc',
      'image',
      'embed',
      'bookmark',
    ]);
    const linked = nodes.find(n => n.id === 'linked-1')!;
    expect(linked.title).toBe('Workspace Spec Document');
    expect(linked.linkedDocId).toBe('doc-xyz');
    expect(linked.isFavorite).toBe(true);
    expect(linked.tags).toContain('spec');

    const obstacles = extractor.extractObstacleBounds(
      mockStore,
      new Set(nodes.map(n => n.id))
    );
    expect(obstacles).toEqual([{ x: 0, y: 0, w: 900, h: 600 }]);

    // Deduplicates existing linked doc cards
    expect(
      extractor.insertLinkedDocCard(mockStore, {
        linkedDocId: 'doc-xyz',
        position: { x: 0, y: 0 },
      })
    ).toBe('linked-1');
    // Inserts new linked doc card when absent
    expect(
      extractor.insertLinkedDocCard(mockStore, {
        linkedDocId: 'doc-brand-new',
        position: { x: 400, y: 400 },
      })
    ).toBe('linked-new');
  });
});
