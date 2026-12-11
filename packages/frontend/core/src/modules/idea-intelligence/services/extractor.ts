import {
  CanvasElementType,
  getSurfaceBlock,
  type SurfaceBlockModel,
} from '@blocksuite/affine/blocks/surface';
import {
  type ConnectorElementModel,
  ConnectorMode,
  NoteDisplayMode,
  type ShapeElementModel,
  StrokeStyle,
} from '@blocksuite/affine/model';
import type { BlockModel, Store } from '@blocksuite/affine/store';
import { Text } from '@blocksuite/affine/store';
import { Bound } from '@blocksuite/global/gfx';
import { Service } from '@toeverything/infra';

import type { ExtractedIdeaNode, IdeaBounds } from '../types';

function parseXywh(raw: unknown): IdeaBounds {
  if (typeof raw === 'string') {
    try {
      const bound = Bound.deserialize(raw);
      return {
        x: Number.isFinite(bound.x) ? bound.x : 0,
        y: Number.isFinite(bound.y) ? bound.y : 0,
        w: bound.w > 10 ? bound.w : 260,
        h: bound.h > 10 ? bound.h : 140,
      };
    } catch {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length >= 4) {
          return {
            x: Number(parsed[0]) || 0,
            y: Number(parsed[1]) || 0,
            w: Math.max(40, Number(parsed[2]) || 260),
            h: Math.max(40, Number(parsed[3]) || 140),
          };
        }
      } catch {
        // ignore
      }
    }
  }
  return { x: 0, y: 0, w: 260, h: 140 };
}

export function serializeXywh(bounds: IdeaBounds): string {
  const x = Number.isFinite(bounds.x) ? Math.round(bounds.x) : 0;
  const y = Number.isFinite(bounds.y) ? Math.round(bounds.y) : 0;
  const w =
    Number.isFinite(bounds.w) && bounds.w > 10 ? Math.round(bounds.w) : 260;
  const h =
    Number.isFinite(bounds.h) && bounds.h > 10 ? Math.round(bounds.h) : 140;
  return `[${x},${y},${w},${h}]`;
}

export function hashString(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

function extractInlineTags(text: string): string[] {
  const matches = text.match(/#([a-zA-Z0-9_-]{2,32})/g) ?? [];
  return Array.from(new Set(matches.map(m => m.slice(1).toLowerCase())));
}

function collectNoteTextLines(noteModel: BlockModel): string[] {
  const lines: string[] = [];
  const walk = (block: BlockModel) => {
    const textVal = (block as { text?: { toString: () => string } }).text;
    if (textVal && typeof textVal.toString === 'function') {
      const str = textVal.toString().trim();
      if (str) lines.push(str);
    }
    if (Array.isArray(block.children)) {
      for (const child of block.children) {
        walk(child);
      }
    }
  };
  walk(noteModel);
  return lines;
}

export interface ExternalDocMetaEntry {
  title?: string;
  tags?: string[];
  updatedAt?: number | string;
  createdAt?: number | string;
  isFavorite?: boolean;
}

export class IdeaExtractorService extends Service {
  private readonly firstSeenAt = new Map<string, string>();

  extractNodes(
    store: Store,
    opts?: {
      docTags?: string[];
      excludedNodeIds?: Set<string>;
      lockedNodeIds?: Set<string>;
      favoriteNodeIds?: Set<string>;
      externalDocMeta?: Record<string, ExternalDocMetaEntry>;
    }
  ): ExtractedIdeaNode[] {
    const surface = getSurfaceBlock(store) as SurfaceBlockModel | null;
    const neighborMap = new Map<string, Set<string>>();

    if (surface) {
      const connectors = surface.getElementsByType(
        'connector'
      ) as ConnectorElementModel[];
      for (const conn of connectors) {
        const src = conn.source?.id;
        const tgt = conn.target?.id;
        if (src && tgt && src !== tgt) {
          const srcSet = neighborMap.get(src) ?? new Set<string>();
          srcSet.add(tgt);
          neighborMap.set(src, srcSet);
          const tgtSet = neighborMap.get(tgt) ?? new Set<string>();
          tgtSet.add(src);
          neighborMap.set(tgt, tgtSet);
        }
      }
    }

    const excluded = opts?.excludedNodeIds ?? new Set<string>();
    const locked = opts?.lockedNodeIds ?? new Set<string>();
    const favorites = opts?.favoriteNodeIds ?? new Set<string>();
    const externalDocMeta = opts?.externalDocMeta ?? {};
    const docTags = opts?.docTags ?? [];
    const results: ExtractedIdeaNode[] = [];
    const nowIso = new Date().toISOString();

    const toIso = (raw?: number | string, fallback = nowIso): string => {
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        return new Date(raw).toISOString();
      }
      if (typeof raw === 'string' && raw) {
        return raw;
      }
      return fallback;
    };

    const registerTimestamp = (id: string, rawCreated?: unknown): string => {
      if (typeof rawCreated === 'number' && Number.isFinite(rawCreated)) {
        return new Date(rawCreated).toISOString();
      }
      if (typeof rawCreated === 'string' && rawCreated) {
        return rawCreated;
      }
      const existing = this.firstSeenAt.get(id);
      if (existing) return existing;
      const offsetIso = new Date(
        Date.now() + this.firstSeenAt.size
      ).toISOString();
      this.firstSeenAt.set(id, offsetIso);
      return offsetIso;
    };

    // 1. Extract affine:note and affine:edgeless-text blocks
    for (const block of Object.values(store.blocks.value)) {
      const model = block.model;
      if (model.flavour === 'affine:note') {
        const props = model.props as {
          xywh?: string;
          displayMode?: NoteDisplayMode;
          createdAt?: number;
          updatedAt?: number;
        };
        if (props.displayMode === NoteDisplayMode.DocOnly) {
          continue;
        }
        const lines = collectNoteTextLines(model);
        if (lines.length === 0) continue;

        const title = lines[0].slice(0, 140);
        const description = lines.slice(1).join('\n').trim();
        const fullText = lines.join('\n').trim();
        const tags = Array.from(
          new Set([...docTags, ...extractInlineTags(fullText)])
        );
        const createdAt = registerTimestamp(model.id, props.createdAt);
        const updatedAt =
          typeof props.updatedAt === 'number'
            ? new Date(props.updatedAt).toISOString()
            : nowIso;

        results.push({
          id: model.id,
          kind: 'note',
          title,
          description,
          tags,
          fullText,
          contentHash: hashString(`note:${fullText}:${tags.join(',')}`),
          xywh: parseXywh(props.xywh),
          createdAt,
          updatedAt,
          permanentNeighborIds: Array.from(neighborMap.get(model.id) ?? []),
          isLocked: locked.has(model.id),
          isExcluded: excluded.has(model.id),
          isFavorite: favorites.has(model.id),
        });
      } else if (model.flavour === 'affine:edgeless-text') {
        const props = model.props as {
          xywh?: string;
          text?: { toString: () => string };
        };
        const fullText =
          props.text?.toString().trim() ||
          collectNoteTextLines(model).join('\n').trim();
        if (!fullText) continue;

        const lines = fullText
          .split('\n')
          .map(l => l.trim())
          .filter(Boolean);
        const title = (lines[0] ?? fullText).slice(0, 140);
        const description = lines.slice(1).join('\n').trim();
        const tags = Array.from(
          new Set([...docTags, ...extractInlineTags(fullText)])
        );
        const createdAt = registerTimestamp(model.id);

        results.push({
          id: model.id,
          kind: 'edgeless-text',
          title,
          description,
          tags,
          fullText,
          contentHash: hashString(
            `edgeless-text:${fullText}:${tags.join(',')}`
          ),
          xywh: parseXywh(props.xywh),
          createdAt,
          updatedAt: nowIso,
          permanentNeighborIds: Array.from(neighborMap.get(model.id) ?? []),
          isLocked: locked.has(model.id),
          isExcluded: excluded.has(model.id),
          isFavorite: favorites.has(model.id),
        });
      } else if (
        model.flavour === 'affine:embed-linked-doc' ||
        model.flavour === 'affine:embed-synced-doc'
      ) {
        const props = model.props as {
          xywh?: string;
          pageId?: string;
          title?: string;
          description?: string;
          caption?: string;
        } & Record<string, any>;
        const linkedDocId = props.pageId;
        const meta = linkedDocId ? externalDocMeta[linkedDocId] : undefined;
        const rawTitle =
          meta?.title ||
          (props['title$'] as { value?: string } | undefined)?.value ||
          props.title ||
          props.caption ||
          'Linked Document';
        const title = rawTitle.trim().slice(0, 140) || 'Linked Document';
        const description = (
          (props['description$'] as { value?: string } | undefined)?.value ||
          props.description ||
          props.caption ||
          ''
        ).trim();
        const tags = Array.from(
          new Set([
            ...docTags,
            ...(meta?.tags ?? []),
            ...extractInlineTags(`${title}\n${description}`),
          ])
        );
        const fullText = [title, description, ...tags]
          .filter(Boolean)
          .join('\n');
        const createdAt = registerTimestamp(model.id, meta?.createdAt);
        const updatedAt = toIso(meta?.updatedAt, createdAt);
        const kind =
          model.flavour === 'affine:embed-synced-doc'
            ? 'synced-doc'
            : 'linked-doc';

        results.push({
          id: model.id,
          kind,
          title,
          description,
          tags,
          fullText,
          contentHash: hashString(`${kind}:${linkedDocId ?? ''}:${fullText}`),
          xywh: parseXywh(props.xywh),
          createdAt,
          updatedAt,
          permanentNeighborIds: Array.from(neighborMap.get(model.id) ?? []),
          isLocked: locked.has(model.id),
          isExcluded: excluded.has(model.id),
          linkedDocId,
          isFavorite: Boolean(favorites.has(model.id) || meta?.isFavorite),
        });
      } else if (model.flavour === 'affine:image') {
        const props = model.props as {
          xywh?: string;
          caption?: string;
          sourceId?: string;
        };
        const title = (props.caption?.trim() || 'Visual Canvas Image').slice(
          0,
          140
        );
        const description = props.caption?.trim()
          ? props.caption.trim()
          : 'Embedded image element on canvas';
        const tags = Array.from(
          new Set([
            ...docTags,
            ...extractInlineTags(`${title}\n${description}`),
          ])
        );
        const createdAt = registerTimestamp(model.id);

        results.push({
          id: model.id,
          kind: 'image',
          title,
          description,
          tags,
          fullText: `${title}\n${description}`,
          contentHash: hashString(`image:${props.sourceId ?? ''}:${title}`),
          xywh: parseXywh(props.xywh),
          createdAt,
          updatedAt: createdAt,
          permanentNeighborIds: Array.from(neighborMap.get(model.id) ?? []),
          isLocked: locked.has(model.id),
          isExcluded: excluded.has(model.id),
          isFavorite: favorites.has(model.id),
        });
      } else if (
        model.flavour === 'affine:embed-youtube' ||
        model.flavour === 'affine:bookmark'
      ) {
        const props = model.props as {
          xywh?: string;
          title?: string;
          description?: string;
          caption?: string;
          url?: string;
        };
        const isBookmark = model.flavour === 'affine:bookmark';
        const kind = isBookmark ? 'bookmark' : 'embed';
        const title = (
          props.title?.trim() ||
          props.caption?.trim() ||
          props.url?.trim() ||
          (isBookmark ? 'Web Bookmark' : 'Embedded Media')
        ).slice(0, 140);
        const description = (
          props.description?.trim() ||
          props.caption?.trim() ||
          props.url?.trim() ||
          ''
        ).slice(0, 600);
        const fullText = [title, description, props.url ?? '']
          .filter(Boolean)
          .join('\n');
        const tags = Array.from(
          new Set([...docTags, ...extractInlineTags(fullText)])
        );
        const createdAt = registerTimestamp(model.id);

        results.push({
          id: model.id,
          kind,
          title,
          description,
          tags,
          fullText,
          contentHash: hashString(`${kind}:${props.url ?? ''}:${title}`),
          xywh: parseXywh(props.xywh),
          createdAt,
          updatedAt: createdAt,
          permanentNeighborIds: Array.from(neighborMap.get(model.id) ?? []),
          isLocked: locked.has(model.id),
          isExcluded: excluded.has(model.id),
          externalUrl: props.url,
          isFavorite: favorites.has(model.id),
        });
      }
    }

    // 2. Extract text-bearing shapes from SurfaceBlockModel
    if (surface) {
      const shapes = surface.getElementsByType('shape') as ShapeElementModel[];
      for (const shape of shapes) {
        const text = shape.text?.toString().trim() ?? '';
        if (!text) continue;

        const lines = text
          .split('\n')
          .map(l => l.trim())
          .filter(Boolean);
        const title = (lines[0] ?? text).slice(0, 140);
        const description = lines.slice(1).join('\n').trim();
        const tags = Array.from(
          new Set([...docTags, ...extractInlineTags(text)])
        );
        const createdAt = registerTimestamp(shape.id);

        results.push({
          id: shape.id,
          kind: 'shape',
          title,
          description,
          tags,
          fullText: text,
          contentHash: hashString(`shape:${text}:${tags.join(',')}`),
          xywh: parseXywh(shape.xywh),
          createdAt,
          updatedAt: nowIso,
          permanentNeighborIds: Array.from(neighborMap.get(shape.id) ?? []),
          isLocked: locked.has(shape.id),
          isExcluded: excluded.has(shape.id),
          isFavorite: favorites.has(shape.id),
        });
      }
    }

    return results;
  }

  /**
   * Collect passive frame or unlabeled-shape bounds so auto-layout can avoid
   * placing organized cards on top of user-drawn diagrams or frames.
   */
  extractObstacleBounds(store: Store, knownNodeIds: Set<string>): IdeaBounds[] {
    const obstacles: IdeaBounds[] = [];
    for (const block of Object.values(store.blocks.value)) {
      const model = block.model;
      if (knownNodeIds.has(model.id)) continue;
      if (model.flavour === 'affine:frame') {
        const xywh = (model.props as { xywh?: string }).xywh;
        if (xywh) obstacles.push(parseXywh(xywh));
      }
    }
    return obstacles;
  }

  insertLinkedDocCard(
    store: Store,
    opts: {
      linkedDocId: string;
      position: { x: number; y: number };
      width?: number;
      height?: number;
    }
  ): string | null {
    const root = store.root;
    if (!root) return null;

    const existing = Object.values(store.blocks.value).find(
      b =>
        (b.model.flavour === 'affine:embed-linked-doc' ||
          b.model.flavour === 'affine:embed-synced-doc') &&
        (b.model.props as { pageId?: string }).pageId === opts.linkedDocId
    );
    if (existing) {
      return existing.model.id;
    }

    const w = opts.width ?? 280;
    const h = opts.height ?? 140;
    const xywh = serializeXywh({
      x: opts.position.x,
      y: opts.position.y,
      w,
      h,
    });

    let createdId: string | null = null;
    store.transact(() => {
      createdId = store.addBlock(
        'affine:embed-linked-doc',
        {
          xywh,
          pageId: opts.linkedDocId,
          style: 'vertical',
        },
        root.id
      );
    });
    return createdId;
  }

  capturePositionSnapshot(
    store: Store,
    nodeIds: string[]
  ): Record<string, string> {
    const surface = getSurfaceBlock(store) as SurfaceBlockModel | null;
    const positions: Record<string, string> = {};

    for (const id of nodeIds) {
      const block = store.getBlock(id);
      if (block) {
        const xywh = (block.model.props as { xywh?: string }).xywh;
        if (xywh) positions[id] = xywh;
        continue;
      }
      const el = surface?.getElementById(id);
      if (el && 'xywh' in el && typeof el.xywh === 'string') {
        positions[id] = el.xywh;
      }
    }
    return positions;
  }

  applyNodePositions(
    store: Store,
    updates: Record<string, IdeaBounds | string>
  ): void {
    if (store.readonly) return;
    const surface = getSurfaceBlock(store) as SurfaceBlockModel | null;
    store.transact(() => {
      for (const [id, value] of Object.entries(updates)) {
        const xywh = typeof value === 'string' ? value : serializeXywh(value);
        const block = store.getBlock(id);
        if (block) {
          store.updateBlock(block.model, { xywh });
          continue;
        }
        const el = surface?.getElementById(id);
        if (
          el &&
          surface &&
          typeof el.type === 'string' &&
          el.type.length > 0
        ) {
          surface.updateElement(id, { xywh });
        }
      }
    });
  }

  createPermanentConnector(
    store: Store,
    sourceNodeId: string,
    targetNodeId: string,
    label?: string
  ): string | null {
    if (store.readonly) return null;
    const surface = getSurfaceBlock(store) as SurfaceBlockModel | null;
    if (!surface) return null;

    // Avoid duplicate permanent connector between same endpoints
    const existing = (
      surface.getElementsByType('connector') as ConnectorElementModel[]
    ).find(
      c =>
        (c.source?.id === sourceNodeId && c.target?.id === targetNodeId) ||
        (c.source?.id === targetNodeId && c.target?.id === sourceNodeId)
    );
    if (existing) {
      return existing.id;
    }

    let createdId: string | null = null;
    store.transact(() => {
      createdId = surface.addElement({
        type: CanvasElementType?.CONNECTOR ?? 'connector',
        mode: ConnectorMode.Curve,
        controllers: [],
        strokeStyle: StrokeStyle.Solid,
        strokeWidth: 2,
        source: { id: sourceNodeId },
        target: { id: targetNodeId },
        ...(label ? { text: new Text(label.slice(0, 60)) } : {}),
      });
    });

    return createdId;
  }

  createIdeaNote(
    store: Store,
    opts: {
      title: string;
      body: string;
      position: { x: number; y: number };
      width?: number;
    }
  ): string | null {
    const root = store.root;
    if (!root) return null;

    const w = opts.width ?? 280;
    const h = 140;
    const xywh = serializeXywh({
      x: opts.position.x,
      y: opts.position.y,
      w,
      h,
    });

    let noteId: string | null = null;
    store.transact(() => {
      noteId = store.addBlock(
        'affine:note',
        {
          xywh,
          displayMode: NoteDisplayMode.DocAndEdgeless,
        },
        root.id
      );
      if (noteId) {
        store.addBlock(
          'affine:paragraph',
          {
            type: 'h3',
            text: new Text(opts.title),
          },
          noteId
        );
        if (opts.body.trim()) {
          store.addBlock(
            'affine:paragraph',
            {
              type: 'text',
              text: new Text(opts.body.trim()),
            },
            noteId
          );
        }
      }
    });

    return noteId;
  }
}
