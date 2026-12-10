import { Button, notify } from '@affine/component';
import { JournalService } from '@affine/core/modules/journal';
import {
  type GeneratedJournalPayload,
  LifePagesService,
} from '@affine/core/modules/lifepages';
import { type BlockModel, type Store, Text } from '@blocksuite/affine/store';
import { AiIcon } from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import { useCallback, useState } from 'react';

const MEDIA_FLAVOURS = new Set([
  'affine:image',
  'affine:attachment',
  'affine:bookmark',
  'affine:embed-linked-doc',
  'affine:embed-synced-doc',
]);

interface CapturedMediaBlock {
  model: BlockModel;
  uploadFilename: string;
  caption?: string;
}

function collectBlockText(model: BlockModel, lines: string[]): void {
  if (MEDIA_FLAVOURS.has(model.flavour)) {
    return;
  }
  const maybeText = model as unknown as {
    props?: { text?: { toString?: () => string } };
    text?: { toString?: () => string };
  };
  const textValue =
    maybeText.text?.toString?.() ?? maybeText.props?.text?.toString?.() ?? '';
  const trimmed = textValue.trim();
  if (trimmed) {
    lines.push(trimmed);
  }
  for (const child of model.children ?? []) {
    collectBlockText(child, lines);
  }
}

function getPropString(model: BlockModel, key: string): string {
  const m = model as unknown as Record<string, unknown> & {
    props?: Record<string, unknown>;
  };
  const direct = m[key];
  if (typeof direct === 'string') return direct;
  const nested = m.props?.[key];
  return typeof nested === 'string' ? nested : '';
}

function guessMimeFromName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.txt')) return 'text/plain';
  if (lower.endsWith('.md')) return 'text/markdown';
  if (lower.endsWith('.docx'))
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.webm')) return 'audio/webm';
  return 'image/jpeg';
}

export const JournalAiRestructureButton = ({ page }: { page: Store }) => {
  const lifepages = useService(LifePagesService);
  const journalService = useService(JournalService);
  const journalDateStr = useLiveData(journalService.journalDate$(page.id));
  const [busy, setBusy] = useState(false);

  const handleRestructure = useCallback(async () => {
    if (busy) return;

    const [noteBlock] = page.getBlocksByFlavour('affine:note');
    if (!noteBlock) {
      notify({
        title: 'Cannot restructure journal',
        message: 'No note container found on this journal page.',
      });
      return;
    }

    const children = [...(noteBlock.model.children ?? [])];
    const textLines: string[] = [];
    const textModelsToDelete: BlockModel[] = [];
    const preservedMedia: CapturedMediaBlock[] = [];
    const uploadCandidates: Array<{ blockIdx: number; file: File }> = [];

    children.forEach((child, idx) => {
      if (MEDIA_FLAVOURS.has(child.flavour)) {
        const nameProp =
          getPropString(child, 'name') ||
          getPropString(child, 'title') ||
          getPropString(child, 'caption') ||
          `${child.flavour.replace('affine:', '')}-${idx + 1}${child.flavour === 'affine:image' ? '.jpg' : ''}`;
        const safeName = `${idx + 1}-${nameProp.replace(/[^a-zA-Z0-9._-]+/g, '_')}`;
        preservedMedia.push({
          model: child,
          uploadFilename: safeName,
          caption: getPropString(child, 'caption') || undefined,
        });
      } else {
        textModelsToDelete.push(child);
        collectBlockText(child, textLines);
      }
    });

    const rawNotes = textLines.join('\n').trim();
    if (!rawNotes && preservedMedia.length === 0) {
      notify({
        title: 'Journal is empty',
        message:
          'Write rough thoughts or drop photos, PDFs, or notes into this journal before restructuring.',
      });
      return;
    }

    setBusy(true);
    try {
      // Read real blobs from BlockSuite embedded images/attachments so backend Vision/OCR inspects them
      for (let i = 0; i < preservedMedia.length; i++) {
        const item = preservedMedia[i];
        const sourceId = getPropString(item.model, 'sourceId');
        if (!sourceId) continue;
        try {
          const blob = await page.blobSync.get(sourceId);
          if (blob && blob.size > 0) {
            const mime =
              blob.type ||
              getPropString(item.model, 'type') ||
              guessMimeFromName(item.uploadFilename);
            const file = new File([blob], item.uploadFilename, { type: mime });
            uploadCandidates.push({ blockIdx: i, file });
          }
        } catch {
          // Preserve media block natively even if blob cannot be read locally
        }
      }

      const attachmentHints = preservedMedia
        .filter((_, idx) => !uploadCandidates.some(u => u.blockIdx === idx))
        .map(
          m =>
            `[Attached item: ${m.uploadFilename}${m.caption ? ` (${m.caption})` : ''}]`
        )
        .join('\n');

      const combinedInput = [rawNotes, attachmentHints]
        .filter(Boolean)
        .join('\n\n');

      const draft = await lifepages.createDraft({
        originalInput: combinedInput,
        journalDate: journalDateStr || null,
        writingStyle: 'storytelling',
      });

      const uploadedIndexToBlock = new Map<string, CapturedMediaBlock>();
      if (uploadCandidates.length > 0) {
        const { uploaded } = await lifepages.uploadFiles(
          draft.id,
          uploadCandidates.map(u => u.file),
          new Date().toISOString()
        );
        uploaded.forEach((rec, uIdx) => {
          const cand = uploadCandidates[uIdx];
          if (cand !== undefined) {
            uploadedIndexToBlock.set(rec.id, preservedMedia[cand.blockIdx]);
          }
        });
      }

      const generated = await lifepages.generateJournal(draft.id, {
        writingStyle: 'storytelling',
        additionalNotes: combinedInput,
      });

      const content =
        generated.generatedContent as Partial<GeneratedJournalPayload>;
      const sections = Array.isArray(content.sections) ? content.sections : [];

      page.captureSync();

      // Remove only previous unstructured text blocks; preserved media blocks remain untouched in blobSync
      for (const oldTextBlock of textModelsToDelete) {
        page.deleteBlock(oldTextBlock);
      }

      const appendParagraph = (
        text: string,
        type: 'text' | 'h1' | 'h2' | 'h3' | 'quote' = 'text'
      ): BlockModel | null => {
        const id = page.addBlock(
          'affine:paragraph' as never,
          { type, text: new Text(text) } as never,
          noteBlock.id
        );
        return page.getBlock(id)?.model ?? null;
      };

      if (content.title?.trim()) {
        appendParagraph(content.title.trim(), 'h1');
      }

      const metaLine = [
        content.date || journalDateStr || '',
        content.location || generated.location || '',
      ]
        .filter(Boolean)
        .join(' · ');
      if (metaLine) {
        appendParagraph(metaLine, 'quote');
      }

      if (content.introduction?.trim()) {
        for (const para of content.introduction
          .split(/\n{2,}/)
          .map(p => p.trim())
          .filter(Boolean)) {
          appendParagraph(para, 'text');
        }
      }

      page.addBlock('affine:divider' as never, {} as never, noteBlock.id);

      const placedBlockIds = new Set<string>();
      const allMediaBySection = new Map<string, CapturedMediaBlock[]>();
      for (const m of generated.media ?? []) {
        if (!m.sectionId || m.placementStatus === 'unassigned') continue;
        const captured = uploadedIndexToBlock.get(m.id);
        if (!captured) continue;
        const arr = allMediaBySection.get(m.sectionId) ?? [];
        arr.push(captured);
        allMediaBySection.set(m.sectionId, arr);
        if (
          m.caption &&
          !captured.caption &&
          captured.model.flavour === 'affine:image'
        ) {
          page.updateBlock(captured.model, { caption: m.caption });
        }
      }

      for (const sec of sections) {
        const prefix = [sec.time_label, sec.location]
          .filter(Boolean)
          .join(' · ');
        const headingText = prefix ? `${sec.heading} (${prefix})` : sec.heading;
        let lastAnchor = appendParagraph(headingText, 'h2');

        for (const para of (sec.content ?? '')
          .split(/\n{2,}/)
          .map(p => p.trim())
          .filter(Boolean)) {
          const pModel = appendParagraph(para, 'text');
          if (pModel) lastAnchor = pModel;
        }

        const secBlocks = allMediaBySection.get(sec.id) ?? [];
        if (secBlocks.length > 0 && lastAnchor) {
          page.moveBlocks(
            secBlocks.map(b => b.model),
            noteBlock.model,
            lastAnchor,
            false
          );
          for (const b of secBlocks) placedBlockIds.add(b.model.id);
        }
      }

      if (content.reflections?.trim()) {
        page.addBlock('affine:divider' as never, {} as never, noteBlock.id);
        appendParagraph('Reflections', 'h2');
        for (const para of content.reflections
          .split(/\n{2,}/)
          .map(p => p.trim())
          .filter(Boolean)) {
          appendParagraph(para, 'text');
        }
      }

      if (content.closing_summary?.trim()) {
        appendParagraph(content.closing_summary.trim(), 'quote');
      }

      // Ensure any remaining media blocks (e.g. non-blob bookmarks or unassigned media) stay at end cleanly
      const leftover = preservedMedia
        .filter(item => !placedBlockIds.has(item.model.id))
        .map(item => item.model);
      if (leftover.length > 0) {
        const latestChildren = noteBlock.model.children ?? [];
        const tail = latestChildren[latestChildren.length - 1] ?? null;
        if (tail && !leftover.some(m => m.id === tail.id)) {
          page.moveBlocks(leftover, noteBlock.model, tail, false);
        }
      }

      page.captureSync();

      notify({
        title: 'Journal restructured with AI',
        message: 'Organized chronologically in place (press Cmd+Z to undo).',
      });
    } catch (err) {
      notify({
        title: 'AI Restructure failed',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to restructure this journal right now.',
      });
    } finally {
      setBusy(false);
    }
  }, [busy, journalDateStr, lifepages, page]);

  return (
    <Button
      size="default"
      variant="primary"
      data-testid="journal-ai-restructure-button"
      disabled={busy}
      onClick={() => void handleRestructure()}
      style={{ height: 32, padding: '0px 10px', flexShrink: 0 }}
    >
      <AiIcon style={{ fontSize: 15, marginRight: 5 }} />
      {busy ? 'Restructuring…' : 'AI Restructure'}
    </Button>
  );
};
