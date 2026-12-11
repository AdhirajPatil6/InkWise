import { DocsService } from '@affine/core/modules/doc';
import {
  type GeneratedJournalPayload,
  type GeneratedJournalSection,
  JOURNAL_STYLE_OPTIONS,
  type JournalMediaItemDto,
  type JournalRecordDto,
  type JournalWritingStyle,
  LifePagesService,
  type MemoryConnectionDto,
  type MemorySearchResultDto,
  type MemoryTimelineItemDto,
} from '@affine/core/modules/lifepages';
import {
  ViewBody,
  ViewIcon,
  ViewTitle,
  WorkbenchService,
} from '@affine/core/modules/workbench';
import {
  ArrowLeftSmallIcon,
  DeleteIcon,
  DownloadIcon,
  FolderIcon,
  PageIcon,
  PlusIcon,
  RightSidebarIcon,
  SearchIcon,
  SidebarIcon,
  TodayIcon,
} from '@blocksuite/icons/rc';
import {
  useLiveData,
  useService,
  useServiceOptional,
} from '@toeverything/infra';
import {
  type ChangeEvent,
  type DragEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation, useParams } from 'react-router-dom';

import * as studioStyles from '../research/studio/studio-layout.css';
import * as styles from './lifepages.css';

type StudioTab = 'dump' | 'organized' | 'hub';
type HubSubTab = 'cards' | 'timeline' | 'calendar' | 'collections';

interface StagedUploadItem {
  localId: string;
  file: File;
  kind: 'image' | 'audio' | 'document';
  previewUrl?: string;
}

interface AttachedWorkspaceDoc {
  docId: string;
  title: string;
  extractedText: string;
}

function classifyUpload(file: File): 'image' | 'audio' | 'document' {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('audio/')) return 'audio';
  return 'document';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function normalizePayload(journal: JournalRecordDto): GeneratedJournalPayload {
  const raw = journal.generatedContent as Partial<GeneratedJournalPayload>;
  return {
    title: raw?.title ?? journal.title ?? 'Untitled Memory',
    description: raw?.description ?? journal.description ?? '',
    date: raw?.date ?? journal.journalDate ?? null,
    location: raw?.location ?? journal.location ?? null,
    introduction: raw?.introduction ?? '',
    sections: Array.isArray(raw?.sections) ? raw.sections : [],
    reflections: raw?.reflections ?? '',
    closing_summary: raw?.closing_summary ?? '',
    unassigned_media: Array.isArray(raw?.unassigned_media)
      ? raw.unassigned_media
      : [],
    tags: Array.isArray(raw?.tags) ? raw.tags : (journal.tags ?? []),
    chapter_title: raw?.chapter_title ?? journal.chapterTitle ?? null,
    ai_generated: Boolean(raw?.ai_generated),
    fallback_used: Boolean(raw?.fallback_used),
    fallback_reason: raw?.fallback_reason,
  };
}

function getPlacementBadgeLabel(media: JournalMediaItemDto): string {
  const pct = Math.round((media.placementConfidence || 0) * 100);
  if (media.placementStatus === 'suggested') return `Suggested (${pct}%)`;
  if (media.placementStatus === 'auto_placed') return `Auto-placed (${pct}%)`;
  if (media.placementStatus === 'manual') return 'Placed manually';
  return 'Unassigned';
}

export const LifePagesStudioPage = () => {
  const { journalId: routeJournalId } = useParams<{ journalId?: string }>();
  const location = useLocation();
  const lifepages = useService(LifePagesService);
  const workbench = useService(WorkbenchService).workbench;
  const docsService = useServiceOptional(DocsService);
  const dashboard = useLiveData(lifepages.dashboard$);
  const allWorkspaceDocs = useLiveData(docsService?.list.docs$);

  const isExplicitNew = location.pathname.endsWith('/lifepages/new');
  const effectiveRouteId = isExplicitNew ? undefined : routeJournalId;

  // Layout state matching Writing Studio
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<StudioTab>('dump');
  const [hubSubTab, setHubSubTab] = useState<HubSubTab>('cards');

  // Active Journal state
  const [journal, setJournal] = useState<JournalRecordDto | null>(null);
  const [payload, setPayload] = useState<GeneratedJournalPayload | null>(null);
  const [connections, setConnections] = useState<MemoryConnectionDto[]>([]);

  // Composer / Editable Header fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [journalDate, setJournalDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [locationText, setLocationText] = useState('');
  const [writingStyle, setWritingStyle] =
    useState<JournalWritingStyle>('personal_diary');
  const [coverMediaId, setCoverMediaId] = useState<string | null>(null);
  const [tagsRaw, setTagsRaw] = useState('');

  // Journal Bin staged files & workspace docs
  const [stagedFiles, setStagedFiles] = useState<StagedUploadItem[]>([]);
  const [attachedDocs, setAttachedDocs] = useState<AttachedWorkspaceDoc[]>([]);
  const [docSearchQuery, setDocSearchQuery] = useState('');
  const [dragOver, setDragOver] = useState(false);

  // Voice recording
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const createdUrlsRef = useRef<string[]>([]);

  // Optional skippable AI Companion
  const [companionQuestions, setCompanionQuestions] = useState<string[]>([]);
  const [companionAnswers, setCompanionAnswers] = useState<
    Record<number, string>
  >({});
  const [companionDismissed, setCompanionDismissed] = useState(false);

  // Editor & Inspector helpers
  const [captionDrafts, setCaptionDrafts] = useState<Record<string, string>>(
    {}
  );
  const [sectionInstruction, setSectionInstruction] = useState<
    Record<string, string>
  >({});
  const [dragSectionId, setDragSectionId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showRawInOrganized, setShowRawInOrganized] = useState(false);

  // Memory Hub state
  const [memoryQuery, setMemoryQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    MemorySearchResultDto[] | null
  >(null);
  const [timeline, setTimeline] = useState<MemoryTimelineItemDto[]>([]);
  const [calMonthOffset, setCalMonthOffset] = useState(0);
  const [summaryPeriod, setSummaryPeriod] = useState<'monthly' | 'yearly'>(
    'monthly'
  );
  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [summaryHighlights, setSummaryHighlights] = useState<string[]>([]);

  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const multiFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isRecording) return;
    const timer = window.setInterval(() => setRecordSeconds(s => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    const urls = createdUrlsRef.current;
    return () => {
      for (const u of urls) URL.revokeObjectURL(u);
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) t.stop();
      }
    };
  }, []);

  const hydrateFromJournal = useCallback((record: JournalRecordDto) => {
    setJournal(record);
    const norm = normalizePayload(record);
    setPayload(norm);
    setTitle(record.title || norm.title);
    setDescription(record.description || norm.description || '');
    setNotes(record.originalInput ?? '');
    setJournalDate(record.journalDate ? record.journalDate.slice(0, 10) : '');
    setEndDate(record.endDate ? record.endDate.slice(0, 10) : '');
    setLocationText(record.location ?? norm.location ?? '');
    setWritingStyle(record.writingStyle);
    setCoverMediaId(record.coverMediaId);
    setTagsRaw((record.tags ?? norm.tags ?? []).join(', '));
    const captions: Record<string, string> = {};
    for (const m of record.media ?? []) {
      captions[m.id] = m.caption ?? '';
    }
    setCaptionDrafts(captions);
  }, []);

  const resetForBlankSession = useCallback(() => {
    setJournal(null);
    setPayload(null);
    setConnections([]);
    setTitle('');
    setDescription('');
    setNotes('');
    setJournalDate('');
    setEndDate('');
    setLocationText('');
    setWritingStyle('personal_diary');
    setCoverMediaId(null);
    setTagsRaw('');
    setStagedFiles([]);
    setAttachedDocs([]);
    setCompanionQuestions([]);
    setCompanionAnswers({});
    setCompanionDismissed(false);
    setConfirmDelete(false);
    setError(null);
    setNotice(null);
    setActiveTab('dump');
  }, []);

  // Load workspace journal list & timeline for sidebar + hub
  const refreshHubData = useCallback(async () => {
    try {
      await lifepages.refreshDashboard();
      const tl = await lifepages.getTimeline();
      setTimeline(tl.timeline);
    } catch {
      // handled gracefully in UI error bar if needed
    }
  }, [lifepages]);

  useEffect(() => {
    refreshHubData().catch(() => undefined);
  }, [refreshHubData]);

  // Load route journal if specified
  useEffect(() => {
    if (!effectiveRouteId) {
      resetForBlankSession();
      return;
    }
    let cancelled = false;
    setBusyLabel('Loading journal...');
    setError(null);
    lifepages
      .getJournal(effectiveRouteId)
      .then(res => {
        if (cancelled) return;
        hydrateFromJournal(res.journal);
        setConnections(res.connections ?? []);
        const hasSections =
          res.journal.status === 'ready' &&
          Array.isArray(
            (res.journal.generatedContent as Partial<GeneratedJournalPayload>)
              ?.sections
          ) &&
          ((res.journal.generatedContent as Partial<GeneratedJournalPayload>)
            ?.sections?.length ?? 0) > 0;
        setActiveTab(hasSections ? 'organized' : 'dump');
      })
      .catch(err => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : 'Failed to load journal.'
        );
      })
      .finally(() => {
        if (!cancelled) setBusyLabel(null);
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveRouteId, hydrateFromJournal, lifepages, resetForBlankSession]);

  // Poll async BullMQ generation if processing
  useEffect(() => {
    if (journal?.status !== 'processing') return;
    const timer = window.setTimeout(() => {
      lifepages
        .getJournal(journal.id)
        .then(res => {
          hydrateFromJournal(res.journal);
          setConnections(res.connections ?? []);
          if (res.journal.status === 'ready') {
            setActiveTab('organized');
            refreshHubData().catch(() => undefined);
          }
        })
        .catch(() => undefined);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [
    hydrateFromJournal,
    journal?.id,
    journal?.status,
    lifepages,
    refreshHubData,
  ]);

  const parsedTags = useMemo(
    () =>
      tagsRaw
        .split(',')
        .map(t => t.trim())
        .filter(Boolean)
        .slice(0, 12),
    [tagsRaw]
  );

  const filteredWorkspaceDocs = useMemo(() => {
    const docs = allWorkspaceDocs ?? [];
    const q = docSearchQuery.trim().toLowerCase();
    return docs
      .filter(d => {
        const meta = d.meta$.value;
        if (meta?.trash) return false;
        const t = (meta?.title || 'Untitled').toLowerCase();
        return !q || t.includes(q);
      })
      .slice(0, 8);
  }, [allWorkspaceDocs, docSearchQuery]);

  const mediaBySection = useMemo(() => {
    const map = new Map<string, JournalMediaItemDto[]>();
    const unassigned: JournalMediaItemDto[] = [];
    for (const item of journal?.media ?? []) {
      if (item.sectionId && item.placementStatus !== 'unassigned') {
        const list = map.get(item.sectionId) ?? [];
        list.push(item);
        map.set(item.sectionId, list);
      } else {
        unassigned.push(item);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.positionOrder - b.positionOrder);
    }
    return { map, unassigned };
  }, [journal?.media]);

  const appendFiles = (incomingList: FileList | File[]) => {
    const incoming = Array.from(incomingList);
    if (incoming.length === 0) return;
    setStagedFiles(prev => {
      const next = [...prev];
      for (const file of incoming) {
        const kind = classifyUpload(file);
        let previewUrl: string | undefined;
        if (kind === 'image' || kind === 'audio') {
          previewUrl = URL.createObjectURL(file);
          createdUrlsRef.current.push(previewUrl);
        }
        next.push({
          localId: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          file,
          kind,
          previewUrl,
        });
      }
      return next;
    });
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      appendFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.length) {
      appendFiles(e.dataTransfer.files);
    }
  };

  const removeStagedFile = (localId: string) => {
    setStagedFiles(prev => prev.filter(item => item.localId !== localId));
  };

  const handleToggleRecording = async () => {
    setError(null);
    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError(
        'Microphone recording is not available here. You can upload an audio file instead.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recordChunksRef.current = [];
      recorder.ondataavailable = ev => {
        if (ev.data?.size) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const audioFile = new File([blob], `voice-note-${stamp}.webm`, {
          type: recorder.mimeType || 'audio/webm',
        });
        appendFiles([audioFile]);
        for (const tr of stream.getTracks()) tr.stop();
        streamRef.current = null;
        setRecordSeconds(0);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecordSeconds(0);
      setIsRecording(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Microphone error: ${err.message}`
          : 'Could not start microphone.'
      );
    }
  };

  const handleAttachWorkspaceDoc = async (docId: string, docTitle: string) => {
    if (!docsService) return;
    if (attachedDocs.some(d => d.docId === docId)) {
      setAttachedDocs(prev => prev.filter(d => d.docId !== docId));
      return;
    }
    setBusyLabel(`Reading "${docTitle}"...`);
    setError(null);
    try {
      const { doc, release } = docsService.open(docId);
      const disposePriority = doc.addPriorityLoad(10);
      try {
        await doc.waitForSyncReady();
        const bsDoc = doc.blockSuiteDoc;
        const lines: string[] = [];
        const blocksMap = bsDoc.blocks.value as Record<
          string,
          { model?: { text?: { toString: () => string } } }
        >;
        for (const blk of Object.values(blocksMap ?? {})) {
          const textVal = blk?.model?.text?.toString?.().trim();
          if (textVal) lines.push(textVal);
        }
        const extractedText =
          lines.join('\n').trim() || `Referenced InkWise doc: ${docTitle}`;
        setAttachedDocs(prev => [
          ...prev,
          { docId, title: docTitle, extractedText },
        ]);
      } finally {
        disposePriority();
        release();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Unable to read workspace doc "${docTitle}".`
      );
    } finally {
      setBusyLabel(null);
    }
  };

  const buildCombinedSourceNotes = (): string => {
    const parts = [notes.trim()];
    for (const d of attachedDocs) {
      parts.push(`\n--- InkWise Doc: ${d.title} ---\n${d.extractedText}`);
    }
    return parts.filter(Boolean).join('\n').trim();
  };

  /**
   * THE SINGLE PRIMARY BUTTON ACTION:
   * Collects all staged files, workspace docs, rough notes & voice memos,
   * then runs event extraction -> chronological ordering -> contextual media placement -> journal writing.
   */
  const handleOrganizeJournal = async () => {
    const combinedNotes = buildCombinedSourceNotes();
    if (
      !combinedNotes &&
      stagedFiles.length === 0 &&
      (journal?.media?.length ?? 0) === 0
    ) {
      setError(
        'Put notes, workspace docs, photos, voice recordings, or PDFs into the Journal Bin first.'
      );
      return;
    }

    setError(null);
    setNotice(null);

    try {
      let currentId = journal?.id;
      if (!currentId) {
        setBusyLabel('Creating journal workspace...');
        const draft = await lifepages.createDraft({
          title: title.trim() || undefined,
          originalInput: combinedNotes,
          journalDate: journalDate || null,
          endDate: endDate || null,
          location: locationText.trim() || null,
          writingStyle,
          tags: parsedTags,
        });
        currentId = draft.id;
        setJournal(draft);
      } else {
        await lifepages.updateJournal(currentId, {
          title: title.trim() || journal?.title || 'Untitled Memory',
          journalDate: journalDate || null,
          endDate: endDate || null,
          location: locationText.trim() || null,
          writingStyle,
          tags: parsedTags,
          originalInput: combinedNotes || journal?.originalInput || '',
        });
      }

      if (stagedFiles.length > 0) {
        setBusyLabel(
          `Uploading & reading ${stagedFiles.length} item${stagedFiles.length === 1 ? '' : 's'}...`
        );
        await lifepages.uploadFiles(
          currentId,
          stagedFiles.map(s => s.file),
          new Date().toISOString()
        );
        setStagedFiles([]);
      }

      const filledCompanion = companionQuestions
        .map((question, idx) => ({
          question,
          answer: (companionAnswers[idx] ?? '').trim(),
        }))
        .filter(item => item.answer.length > 0);

      setBusyLabel(
        'Organizing timeline, placing docs & photos in sections, and writing journal...'
      );
      const organized = await lifepages.generateJournal(currentId, {
        writingStyle,
        additionalNotes: combinedNotes || undefined,
        companionAnswers:
          filledCompanion.length > 0 ? filledCompanion : undefined,
      });

      hydrateFromJournal(organized);
      setAttachedDocs([]);
      setActiveTab('organized');
      setNotice('Memories organized into a structured journal.');
      refreshHubData().catch(() => undefined);
      if (!effectiveRouteId || effectiveRouteId !== organized.id) {
        workbench.open(`/lifepages/${organized.id}`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to organize journal.'
      );
    } finally {
      setBusyLabel(null);
    }
  };

  const handleAskCompanion = async () => {
    const combined = buildCombinedSourceNotes();
    if (!combined && stagedFiles.length === 0 && !journal) {
      setError(
        'Add a thought or attachment first for tailored companion prompts.'
      );
      return;
    }
    setError(null);
    setCompanionDismissed(false);
    setBusyLabel('Thinking of reflection prompts...');
    try {
      let targetId = journal?.id;
      if (!targetId) {
        const draft = await lifepages.createDraft({
          title: title.trim() || undefined,
          originalInput: combined,
          journalDate: journalDate || null,
          endDate: endDate || null,
          location: locationText.trim() || null,
          writingStyle,
          tags: parsedTags,
        });
        targetId = draft.id;
        setJournal(draft);
      }
      const res = await lifepages.getCompanionQuestions(targetId, {
        notes: combined || undefined,
        location: locationText.trim() || undefined,
        date: journalDate || undefined,
      });
      setCompanionQuestions(res.questions);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not fetch companion prompts.'
      );
    } finally {
      setBusyLabel(null);
    }
  };

  const handleSaveEdits = async () => {
    if (!journal || !payload) return;
    setBusyLabel('Saving...');
    setError(null);
    setNotice(null);
    try {
      const updated = await lifepages.updateJournal(journal.id, {
        title: title.trim() || 'Untitled Memory',
        description: description.trim(),
        journalDate: journalDate || null,
        endDate: endDate || null,
        location: locationText.trim() || null,
        writingStyle,
        coverMediaId,
        tags: parsedTags,
        originalInput: notes,
        generatedContent: {
          ...payload,
          title: title.trim() || 'Untitled Memory',
          description: description.trim(),
          location: locationText.trim() || null,
          tags: parsedTags,
        },
      });
      hydrateFromJournal(updated);
      setNotice('Saved.');
      refreshHubData().catch(() => undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleRegenerateSection = async (sectionId: string) => {
    if (!journal) return;
    setBusyLabel('Regenerating section...');
    setError(null);
    try {
      const updated = await lifepages.regenerateJournal(journal.id, {
        sectionId,
        writingStyle,
        instruction: sectionInstruction[sectionId]?.trim() || undefined,
      });
      hydrateFromJournal(updated);
      setNotice('Section refreshed.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to regenerate section.'
      );
    } finally {
      setBusyLabel(null);
    }
  };

  const handleMediaPlacement = async (
    mediaId: string,
    patch: {
      sectionId?: string | null;
      placementMode?: 'inline' | 'gallery' | 'document_card' | 'audio';
      placementStatus?: 'auto_placed' | 'suggested' | 'unassigned' | 'manual';
      caption?: string | null;
    }
  ) => {
    if (!journal) return;
    setBusyLabel('Updating placement...');
    setError(null);
    try {
      const updated = await lifepages.updateMediaPlacement(
        journal.id,
        mediaId,
        patch
      );
      hydrateFromJournal(updated);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to update media placement.'
      );
    } finally {
      setBusyLabel(null);
    }
  };

  const handleDeleteMedia = async (mediaId: string) => {
    if (!journal) return;
    setBusyLabel('Removing file...');
    setError(null);
    try {
      await lifepages.deleteMedia(journal.id, mediaId);
      const fresh = await lifepages.getJournal(journal.id);
      hydrateFromJournal(fresh.journal);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to delete attachment.'
      );
    } finally {
      setBusyLabel(null);
    }
  };

  const handleExportPdf = async () => {
    if (!journal) return;
    setBusyLabel('Exporting PDF...');
    setError(null);
    try {
      const { blob, filename } = await lifepages.downloadJournalPdf(journal.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.append(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export PDF.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleDeleteJournal = async () => {
    if (!journal) return;
    setBusyLabel('Deleting journal...');
    setError(null);
    try {
      await lifepages.deleteJournal(journal.id);
      refreshHubData().catch(() => undefined);
      workbench.open('/lifepages/new');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to delete journal.'
      );
      setBusyLabel(null);
    }
  };

  const updateSection = (
    sectionId: string,
    patch: Partial<GeneratedJournalSection>
  ) => {
    setPayload(prev =>
      prev
        ? {
            ...prev,
            sections: prev.sections.map(s =>
              s.id === sectionId ? { ...s, ...patch } : s
            ),
          }
        : prev
    );
  };

  const moveSectionByOffset = (sectionId: string, delta: -1 | 1) => {
    setPayload(prev => {
      if (!prev) return prev;
      const idx = prev.sections.findIndex(s => s.id === sectionId);
      const target = idx + delta;
      if (idx === -1 || target < 0 || target >= prev.sections.length)
        return prev;
      const copy = [...prev.sections];
      const [item] = copy.splice(idx, 1);
      if (!item) return prev;
      copy.splice(target, 0, item);
      return { ...prev, sections: copy };
    });
  };

  const reorderSections = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    setPayload(prev => {
      if (!prev) return prev;
      const copy = [...prev.sections];
      const from = copy.findIndex(s => s.id === fromId);
      const to = copy.findIndex(s => s.id === toId);
      if (from === -1 || to === -1) return prev;
      const [item] = copy.splice(from, 1);
      if (!item) return prev;
      copy.splice(to, 0, item);
      return { ...prev, sections: copy };
    });
  };

  // Hub helpers
  const handleMemorySearch = async () => {
    if (!memoryQuery.trim()) {
      setSearchResults(null);
      return;
    }
    setBusyLabel('Searching memories...');
    try {
      const res = await lifepages.searchMemories(memoryQuery.trim());
      setSearchResults(res.results);
      setHubSubTab('cards');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Memory search failed.');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleLoadSummary = async () => {
    setBusyLabel('Generating summary...');
    try {
      const now = new Date();
      const res = await lifepages.getSummary({
        period: summaryPeriod,
        year: now.getFullYear(),
        month: summaryPeriod === 'monthly' ? now.getMonth() + 1 : undefined,
      });
      setSummaryText(res.summary);
      setSummaryHighlights(res.highlights);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to generate summary.'
      );
    } finally {
      setBusyLabel(null);
    }
  };

  const calendarMeta = useMemo(() => {
    const now = new Date();
    const first = new Date(
      now.getFullYear(),
      now.getMonth() + calMonthOffset,
      1
    );
    const year = first.getFullYear();
    const month = first.getMonth();
    const label = first.toLocaleDateString(undefined, {
      month: 'long',
      year: 'numeric',
    });
    const startWeekday = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < startWeekday; i++) cells.push({ day: null, iso: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ day: d, iso: `${year}-${mm}-${dd}` });
    }
    return { label, cells };
  }, [calMonthOffset]);

  const savedJournals = dashboard?.journals ?? [];
  const displayedHubJournals = searchResults
    ? searchResults.map(r => r.journal)
    : savedJournals;

  const totalBinCount =
    stagedFiles.length + attachedDocs.length + (journal?.media?.length ?? 0);

  const renderMediaCard = (media: JournalMediaItemDto) => {
    const fileUrl = lifepages.getMediaFileUrl(media.journalId, media.id);
    return (
      <div key={media.id} className={styles.mediaCard}>
        {media.fileType === 'image' ? (
          <img
            src={fileUrl}
            alt={media.caption || media.originalFilename}
            style={{
              width: '100%',
              height: 165,
              objectFit: 'cover',
              borderRadius: 7,
            }}
          />
        ) : media.fileType === 'audio' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <audio controls src={fileUrl} style={{ width: '100%' }} />
            {media.transcript ? (
              <div style={{ fontSize: 12, color: '#52525B', lineHeight: 1.45 }}>
                <strong>Transcript:</strong> {media.transcript}
              </div>
            ) : null}
          </div>
        ) : (
          <div
            style={{
              padding: 9,
              borderRadius: 7,
              background: '#FFFFFF',
              border: '1px solid #E5E5EA',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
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
              <strong style={{ fontSize: 12.5 }}>
                {media.originalFilename}
              </strong>
              <a
                href={fileUrl}
                target="_blank"
                rel="noreferrer"
                style={{ fontSize: 11.5, color: '#7040C8', fontWeight: 600 }}
              >
                Open
              </a>
            </div>
            {media.extractedText ? (
              <div
                style={{ fontSize: 11.5, color: '#52525B', lineHeight: 1.4 }}
              >
                {media.extractedText.slice(0, 200)}
                {media.extractedText.length > 200 ? '…' : ''}
              </div>
            ) : null}
          </div>
        )}

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 5,
            alignItems: 'center',
          }}
        >
          <span className={styles.binBadge}>
            {getPlacementBadgeLabel(media)}
          </span>
          {media.isDuplicateOf ? (
            <span
              className={styles.subtleChip}
              style={{ color: '#B45309', borderColor: '#F59E0B' }}
            >
              Duplicate
            </span>
          ) : null}
          {media.placementStatus === 'suggested' ? (
            <button
              type="button"
              className={styles.smallGhostBtn}
              onClick={() =>
                void handleMediaPlacement(media.id, {
                  placementStatus: 'auto_placed',
                })
              }
            >
              Accept Placement
            </button>
          ) : null}
          {media.fileType === 'image' ? (
            <button
              type="button"
              className={styles.smallGhostBtn}
              onClick={() => setCoverMediaId(media.id)}
            >
              {coverMediaId === media.id ? 'Cover' : 'Set Cover'}
            </button>
          ) : null}
        </div>

        <input
          className={styles.studioInput}
          placeholder="Caption..."
          value={captionDrafts[media.id] ?? ''}
          onChange={e =>
            setCaptionDrafts(prev => ({ ...prev, [media.id]: e.target.value }))
          }
          onBlur={() => {
            const val = captionDrafts[media.id] ?? '';
            if (val !== (media.caption ?? '')) {
              handleMediaPlacement(media.id, { caption: val || null }).catch(
                () => undefined
              );
            }
          }}
        />

        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <select
            aria-label={`Move ${media.originalFilename} to section`}
            className={styles.studioInput}
            style={{ flex: 1, padding: '4px 7px', fontSize: 11.5 }}
            value={
              media.placementStatus === 'unassigned' || !media.sectionId
                ? '__unassigned__'
                : media.sectionId
            }
            onChange={e => {
              const v = e.target.value;
              if (v === '__unassigned__') {
                handleMediaPlacement(media.id, {
                  sectionId: null,
                  placementStatus: 'unassigned',
                }).catch(() => undefined);
              } else {
                handleMediaPlacement(media.id, {
                  sectionId: v,
                  placementStatus: 'manual',
                }).catch(() => undefined);
              }
            }}
          >
            <option value="__unassigned__">Unassigned Tray</option>
            {(payload?.sections ?? []).map((sec, idx) => (
              <option key={sec.id} value={sec.id}>
                {idx + 1}. {sec.heading}
              </option>
            ))}
          </select>

          {media.fileType === 'image' ? (
            <select
              className={styles.studioInput}
              style={{ width: 92, padding: '4px 6px', fontSize: 11.5 }}
              value={media.placementMode}
              onChange={e =>
                void handleMediaPlacement(media.id, {
                  placementMode: e.target.value as 'inline' | 'gallery',
                })
              }
            >
              <option value="inline">Inline</option>
              <option value="gallery">Gallery</option>
            </select>
          ) : null}

          <button
            type="button"
            className={styles.smallGhostBtn}
            style={{ color: '#DC2626' }}
            onClick={() => void handleDeleteMedia(media.id)}
          >
            Remove
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      <ViewTitle title="LifePages Journal Studio" />
      <ViewIcon icon="journal" />
      <ViewBody>
        <div className={studioStyles.studioShell}>
          {/* ================= 68px TOP TOOLBAR ================= */}
          <header className={studioStyles.topToolbar}>
            <div className={studioStyles.toolbarLeft}>
              <button
                type="button"
                className={studioStyles.iconBtn}
                onClick={() => workbench.open('/all')}
                title="Back to InkWise Workspace"
                aria-label="Back to InkWise Workspace"
              >
                <ArrowLeftSmallIcon />
              </button>

              <button
                type="button"
                className={studioStyles.iconBtn}
                data-active={leftOpen}
                onClick={() => setLeftOpen(v => !v)}
                title={leftOpen ? 'Hide Journal Bin' : 'Show Journal Bin'}
                aria-label={leftOpen ? 'Hide Journal Bin' : 'Show Journal Bin'}
              >
                <SidebarIcon />
              </button>

              <div className={studioStyles.docIdentityBlock}>
                <div className={studioStyles.docTitleRow}>
                  <input
                    className={studioStyles.docTitleInput}
                    value={title}
                    placeholder="Untitled Journal Memory"
                    onChange={e => setTitle(e.target.value)}
                  />
                  <span className={studioStyles.savedPill}>
                    <span className={studioStyles.savedDot} />
                    {busyLabel
                      ? 'Working...'
                      : journal?.status === 'ready'
                        ? 'Organized'
                        : 'Draft'}
                  </span>
                </div>
                <div className={studioStyles.breadcrumbText}>
                  LifePages Studio · {totalBinCount} source item
                  {totalBinCount === 1 ? '' : 's'}
                </div>
              </div>
            </div>

            <div className={studioStyles.toolbarCenter}>
              <button
                type="button"
                className={studioStyles.modeTab}
                data-active={activeTab === 'dump'}
                onClick={() => setActiveTab('dump')}
              >
                Journal Bin &amp; Notes
              </button>
              <button
                type="button"
                className={studioStyles.modeTab}
                data-active={activeTab === 'organized'}
                onClick={() => setActiveTab('organized')}
              >
                Organized Journal
              </button>
              <button
                type="button"
                className={studioStyles.modeTab}
                data-active={activeTab === 'hub'}
                onClick={() => setActiveTab('hub')}
              >
                All Memories ({savedJournals.length})
              </button>
            </div>

            <div className={studioStyles.toolbarRight}>
              <select
                aria-label="Journal writing style"
                className={studioStyles.compactBtn}
                style={{ maxWidth: 148 }}
                value={writingStyle}
                onChange={e =>
                  setWritingStyle(e.target.value as JournalWritingStyle)
                }
              >
                {JOURNAL_STYLE_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              {journal ? (
                <>
                  <button
                    type="button"
                    className={studioStyles.compactBtn}
                    disabled={Boolean(busyLabel)}
                    onClick={() => void handleSaveEdits()}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    className={studioStyles.iconBtn}
                    disabled={Boolean(busyLabel)}
                    onClick={() => void handleExportPdf()}
                    title="Export PDF"
                    aria-label="Export PDF"
                  >
                    <DownloadIcon />
                  </button>
                </>
              ) : null}

              <button
                type="button"
                className={styles.organizePrimaryBtn}
                disabled={Boolean(busyLabel)}
                onClick={() => void handleOrganizeJournal()}
              >
                {busyLabel ? 'Organizing...' : 'Organize Journal'}
              </button>

              <button
                type="button"
                className={studioStyles.iconBtn}
                data-active={rightOpen}
                onClick={() => setRightOpen(v => !v)}
                title={rightOpen ? 'Hide Inspector' : 'Show Inspector'}
                aria-label={rightOpen ? 'Hide Inspector' : 'Show Inspector'}
              >
                <RightSidebarIcon />
              </button>
            </div>
          </header>

          {/* ================= 3-COLUMN WORKSPACE BODY ================= */}
          <div className={studioStyles.workspaceBody}>
            {/* -------- LEFT SIDEBAR: JOURNAL BIN (DOCS & THINGS) -------- */}
            {leftOpen ? (
              <aside
                className={studioStyles.leftSidebar}
                style={{ width: 274 }}
              >
                <div className={studioStyles.sidebarHeader}>
                  <span className={studioStyles.sidebarTitle}>
                    Journal Bin &amp; Docs
                  </span>
                  <button
                    type="button"
                    className={styles.smallGhostBtn}
                    onClick={() => workbench.open('/lifepages/new')}
                  >
                    <PlusIcon /> New
                  </button>
                </div>

                <div className={studioStyles.sidebarScroll}>
                  <input
                    ref={multiFileInputRef}
                    type="file"
                    accept="image/*,audio/*,.pdf,.txt,.md,.docx"
                    multiple
                    hidden
                    onChange={handleFileInput}
                  />

                  <div
                    className={styles.studioDropZone}
                    data-over={dragOver}
                    onDragOver={e => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={handleDrop}
                  >
                    <div
                      style={{
                        fontSize: 12.5,
                        fontWeight: 700,
                        color: '#171717',
                      }}
                    >
                      Put Docs, Photos &amp; Audio Here
                    </div>
                    <div style={{ fontSize: 11.5, color: '#52525B' }}>
                      Drag &amp; drop PDFs, tickets, receipts, photos, or voice
                      notes
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        gap: 6,
                        flexWrap: 'wrap',
                        justifyContent: 'center',
                      }}
                    >
                      <button
                        type="button"
                        className={styles.smallGhostBtn}
                        onClick={() => multiFileInputRef.current?.click()}
                      >
                        <PlusIcon /> Add Files
                      </button>
                      <button
                        type="button"
                        className={styles.smallGhostBtn}
                        onClick={() => void handleToggleRecording()}
                        style={
                          isRecording
                            ? { color: '#DC2626', borderColor: '#DC2626' }
                            : undefined
                        }
                      >
                        {isRecording
                          ? `Stop (${recordSeconds}s)`
                          : 'Voice Note'}
                      </button>
                    </div>
                  </div>

                  {/* Staged + Uploaded Source List */}
                  <div className={studioStyles.treeSectionHeader}>
                    <span>In This Journal ({totalBinCount})</span>
                  </div>

                  {stagedFiles.map(item => (
                    <div key={item.localId} className={styles.binItemCard}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontWeight: 600,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {item.file.name}
                        </div>
                        <div style={{ fontSize: 11, color: '#52525B' }}>
                          {item.kind} · {formatBytes(item.file.size)} · Ready
                        </div>
                      </div>
                      <button
                        type="button"
                        className={styles.smallGhostBtn}
                        style={{ padding: '2px 6px' }}
                        onClick={() => removeStagedFile(item.localId)}
                      >
                        ×
                      </button>
                    </div>
                  ))}

                  {attachedDocs.map(d => (
                    <div key={d.docId} className={styles.binItemCard}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontWeight: 600,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {d.title}
                        </div>
                        <div style={{ fontSize: 11, color: '#5B31A6' }}>
                          InkWise Doc Attached
                        </div>
                      </div>
                      <button
                        type="button"
                        className={styles.smallGhostBtn}
                        style={{ padding: '2px 6px' }}
                        onClick={() =>
                          setAttachedDocs(prev =>
                            prev.filter(x => x.docId !== d.docId)
                          )
                        }
                      >
                        ×
                      </button>
                    </div>
                  ))}

                  {(journal?.media ?? []).map(m => (
                    <div key={m.id} className={styles.binItemCard}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontWeight: 600,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {m.originalFilename}
                        </div>
                        <div style={{ fontSize: 11, color: '#52525B' }}>
                          {m.fileType} · {m.placementStatus}
                        </div>
                      </div>
                      <span className={styles.binBadge}>Saved</span>
                    </div>
                  ))}

                  {/* Workspace Docs Picker */}
                  {docsService ? (
                    <>
                      <div className={studioStyles.treeSectionHeader}>
                        <span>Add InkWise Docs</span>
                      </div>
                      <input
                        className={styles.studioInput}
                        placeholder="Filter workspace docs..."
                        value={docSearchQuery}
                        onChange={e => setDocSearchQuery(e.target.value)}
                      />
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 3,
                          marginTop: 4,
                        }}
                      >
                        {filteredWorkspaceDocs.map(doc => {
                          const docTitle = doc.meta$.value?.title || 'Untitled';
                          const attached = attachedDocs.some(
                            d => d.docId === doc.id
                          );
                          return (
                            <button
                              key={doc.id}
                              type="button"
                              className={studioStyles.treeRow}
                              style={{
                                border: 'none',
                                background: attached
                                  ? '#F0EAFE'
                                  : 'transparent',
                                justifyContent: 'space-between',
                                textAlign: 'left',
                              }}
                              onClick={() =>
                                void handleAttachWorkspaceDoc(doc.id, docTitle)
                              }
                            >
                              <span
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 6,
                                  minWidth: 0,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                <PageIcon />
                                {docTitle}
                              </span>
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  color: attached ? '#5B31A6' : '#52525B',
                                }}
                              >
                                {attached ? 'Added' : '+ Add'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : null}

                  {/* Saved Journals Explorer */}
                  <div className={studioStyles.treeSectionHeader}>
                    <span>Your Journals ({savedJournals.length})</span>
                  </div>
                  {savedJournals.map(j => (
                    <button
                      key={j.id}
                      type="button"
                      className={studioStyles.treeRow}
                      data-active={journal?.id === j.id}
                      style={{ border: 'none', textAlign: 'left' }}
                      onClick={() => workbench.open(`/lifepages/${j.id}`)}
                    >
                      <FolderIcon />
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          flex: 1,
                        }}
                      >
                        {j.title}
                      </span>
                    </button>
                  ))}
                </div>
              </aside>
            ) : null}

            {/* -------- CENTER PAPER CANVAS -------- */}
            <main
              className={studioStyles.paperCanvasScroll}
              onDragOver={e => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
            >
              {error ? (
                <div
                  className={styles.sectionCard}
                  style={{
                    maxWidth: 820,
                    margin: '0 auto 14px',
                    borderColor: '#FCA5A5',
                    color: '#B91C1C',
                  }}
                >
                  {error}
                </div>
              ) : null}

              {notice ? (
                <div
                  className={styles.sectionCard}
                  style={{
                    maxWidth: 820,
                    margin: '0 auto 14px',
                    borderColor: '#C4B5FD',
                    color: '#5B31A6',
                  }}
                >
                  {notice}
                </div>
              ) : null}

              {/* TAB 1: JOURNAL BIN & NOTES (PAPER DUMP) */}
              {activeTab === 'dump' ? (
                <div className={studioStyles.paperSheet}>
                  <textarea
                    rows={1}
                    className={studioStyles.paperTitleTextarea}
                    placeholder="Untitled Journal Memory"
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                  />

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns:
                        'repeat(auto-fit, minmax(165px, 1fr))',
                      gap: 8,
                      paddingBottom: 12,
                      borderBottom: '1px solid #EAEAEF',
                    }}
                  >
                    <input
                      type="date"
                      className={styles.studioInput}
                      aria-label="Date"
                      value={journalDate}
                      onChange={e => setJournalDate(e.target.value)}
                    />
                    <input
                      type="date"
                      className={styles.studioInput}
                      aria-label="End Date"
                      value={endDate}
                      onChange={e => setEndDate(e.target.value)}
                    />
                    <input
                      className={styles.studioInput}
                      placeholder="Location (optional)"
                      value={locationText}
                      onChange={e => setLocationText(e.target.value)}
                    />
                    <input
                      className={styles.studioInput}
                      placeholder="Tags (comma-separated)"
                      value={tagsRaw}
                      onChange={e => setTagsRaw(e.target.value)}
                    />
                  </div>

                  <textarea
                    className={styles.dumpPaperTextarea}
                    placeholder="Start writing your thoughts…"
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                  />

                  {/* Visual Previews of Attached Docs/Photos/Audio right on paper */}
                  {stagedFiles.length > 0 || attachedDocs.length > 0 ? (
                    <div
                      style={{
                        borderTop: '1px solid #EAEAEF',
                        paddingTop: 14,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      <strong style={{ fontSize: 13.5, color: '#171717' }}>
                        Collected Material Ready to Organize (
                        {stagedFiles.length + attachedDocs.length})
                      </strong>
                      <div className={styles.mediaGalleryGrid}>
                        {stagedFiles.map(item => (
                          <div key={item.localId} className={styles.mediaCard}>
                            {item.kind === 'image' && item.previewUrl ? (
                              <img
                                src={item.previewUrl}
                                alt={item.file.name}
                                style={{
                                  width: '100%',
                                  height: 115,
                                  objectFit: 'cover',
                                  borderRadius: 6,
                                }}
                              />
                            ) : item.kind === 'audio' && item.previewUrl ? (
                              <audio
                                controls
                                src={item.previewUrl}
                                style={{ width: '100%' }}
                              />
                            ) : (
                              <div
                                style={{
                                  padding: 12,
                                  borderRadius: 6,
                                  background: '#FFFFFF',
                                  border: '1px solid #E5E5EA',
                                  fontSize: 12,
                                  fontWeight: 600,
                                }}
                              >
                                {item.file.name}
                              </div>
                            )}
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                              }}
                            >
                              <span className={styles.subtleChip}>
                                {item.kind} · {formatBytes(item.file.size)}
                              </span>
                              <button
                                type="button"
                                className={styles.smallGhostBtn}
                                onClick={() => removeStagedFile(item.localId)}
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ))}
                        {attachedDocs.map(doc => (
                          <div key={doc.docId} className={styles.mediaCard}>
                            <strong style={{ fontSize: 12.5 }}>
                              {doc.title}
                            </strong>
                            <div style={{ fontSize: 11.5, color: '#52525B' }}>
                              {doc.extractedText.slice(0, 120)}
                              {doc.extractedText.length > 120 ? '…' : ''}
                            </div>
                            <span className={styles.binBadge}>
                              InkWise Workspace Doc
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {/* Optional Skippable AI Companion */}
                  {companionQuestions.length > 0 && !companionDismissed ? (
                    <div className={studioStyles.paperAbstractBox}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <strong style={{ fontSize: 13 }}>
                          Optional Reflection Prompts
                        </strong>
                        <button
                          type="button"
                          className={styles.smallGhostBtn}
                          onClick={() => setCompanionDismissed(true)}
                        >
                          Skip Companion
                        </button>
                      </div>
                      {companionQuestions.map((q, idx) => (
                        <label
                          key={idx}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 4,
                          }}
                        >
                          <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                            {idx + 1}. {q}
                          </span>
                          <input
                            className={styles.studioInput}
                            placeholder="Optional detail..."
                            value={companionAnswers[idx] ?? ''}
                            onChange={e =>
                              setCompanionAnswers(prev => ({
                                ...prev,
                                [idx]: e.target.value,
                              }))
                            }
                          />
                        </label>
                      ))}
                    </div>
                  ) : null}

                  {/* Footer bar with single Organize Journal action */}
                  <div
                    style={{
                      borderTop: '1px solid #EAEAEF',
                      paddingTop: 14,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className={styles.smallGhostBtn}
                        onClick={() => multiFileInputRef.current?.click()}
                      >
                        <PlusIcon /> Upload Files
                      </button>
                      <button
                        type="button"
                        className={styles.smallGhostBtn}
                        disabled={Boolean(busyLabel)}
                        onClick={() => void handleAskCompanion()}
                      >
                        Ask AI Companion (Optional)
                      </button>
                    </div>

                    <button
                      type="button"
                      className={styles.organizePrimaryBtn}
                      disabled={Boolean(busyLabel)}
                      onClick={() => void handleOrganizeJournal()}
                    >
                      {busyLabel ? busyLabel : 'Organize Journal'}
                    </button>
                  </div>
                </div>
              ) : null}

              {/* TAB 2: ORGANIZED CHRONOLOGICAL JOURNAL PAPER */}
              {activeTab === 'organized' ? (
                !journal || !payload ? (
                  <div className={studioStyles.paperSheet}>
                    <div
                      style={{
                        textAlign: 'center',
                        padding: '32px 12px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 12,
                      }}
                    >
                      <strong style={{ fontSize: 17 }}>
                        Nothing organized yet
                      </strong>
                      <div
                        style={{
                          fontSize: 13.5,
                          color: '#52525B',
                          maxWidth: 460,
                        }}
                      >
                        Drop your notes, photos, receipts, voice recordings, and
                        workspace docs into the Journal Bin, then click{' '}
                        <strong>Organize Journal</strong>.
                      </div>
                      <button
                        type="button"
                        className={styles.smallGhostBtn}
                        onClick={() => setActiveTab('dump')}
                      >
                        Go to Journal Bin &amp; Notes
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className={studioStyles.paperSheet}>
                    {coverMediaId ? (
                      <div
                        style={{
                          height: 220,
                          borderRadius: 8,
                          overflow: 'hidden',
                        }}
                      >
                        <img
                          src={lifepages.getMediaFileUrl(
                            journal.id,
                            coverMediaId
                          )}
                          alt={title}
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                          }}
                        />
                      </div>
                    ) : null}

                    <textarea
                      rows={1}
                      className={studioStyles.paperTitleTextarea}
                      placeholder="Journal Title"
                      value={title}
                      onChange={e => setTitle(e.target.value)}
                    />

                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'center',
                        gap: 8,
                        fontSize: 12,
                        color: '#52525B',
                        paddingBottom: 10,
                        borderBottom: '1px solid #EAEAEF',
                      }}
                    >
                      {journalDate ? (
                        <span className={styles.subtleChip}>
                          {journalDate}
                          {endDate ? ` → ${endDate}` : ''}
                        </span>
                      ) : null}
                      {locationText ? (
                        <span className={styles.subtleChip}>
                          {locationText}
                        </span>
                      ) : null}
                      {payload.chapter_title ? (
                        <span className={styles.binBadge}>
                          {payload.chapter_title}
                        </span>
                      ) : null}
                      {payload.fallback_used ? (
                        <span className={styles.subtleChip}>
                          Structured Fallback Mode
                        </span>
                      ) : null}
                    </div>

                    <div className={studioStyles.paperAbstractBox}>
                      <div className={studioStyles.paperSectionBadge}>
                        Introduction
                      </div>
                      <textarea
                        className={styles.studioTextarea}
                        style={{ minHeight: 72 }}
                        value={payload.introduction}
                        onChange={e =>
                          setPayload(prev =>
                            prev
                              ? { ...prev, introduction: e.target.value }
                              : prev
                          )
                        }
                      />
                    </div>

                    {/* Chronological Sections */}
                    {payload.sections.map((section, idx) => {
                      const secMedia = mediaBySection.map.get(section.id) ?? [];
                      const galleryMedia = secMedia.filter(
                        m =>
                          m.fileType === 'image' &&
                          m.placementMode === 'gallery'
                      );
                      const otherMedia = secMedia.filter(
                        m =>
                          !(
                            m.fileType === 'image' &&
                            m.placementMode === 'gallery'
                          )
                      );

                      return (
                        <section
                          key={section.id}
                          id={`lp-sec-${section.id}`}
                          className={styles.sectionCard}
                          draggable
                          onDragStart={() => setDragSectionId(section.id)}
                          onDragOver={e => e.preventDefault()}
                          onDrop={() => {
                            if (dragSectionId) {
                              reorderSections(dragSectionId, section.id);
                            }
                            setDragSectionId(null);
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 8,
                              flexWrap: 'wrap',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                gap: 6,
                                flexWrap: 'wrap',
                              }}
                            >
                              <span className={styles.binBadge}>
                                Section {idx + 1}
                              </span>
                              {section.time_label ? (
                                <span className={styles.subtleChip}>
                                  {section.time_label}
                                </span>
                              ) : null}
                              {section.uncertain_timing ? (
                                <span className={styles.subtleChip}>
                                  Approx. Timing
                                </span>
                              ) : null}
                            </div>
                            <div style={{ display: 'flex', gap: 5 }}>
                              <button
                                type="button"
                                className={styles.smallGhostBtn}
                                disabled={idx === 0}
                                onClick={() =>
                                  moveSectionByOffset(section.id, -1)
                                }
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                className={styles.smallGhostBtn}
                                disabled={idx === payload.sections.length - 1}
                                onClick={() =>
                                  moveSectionByOffset(section.id, 1)
                                }
                              >
                                ↓
                              </button>
                            </div>
                          </div>

                          <input
                            className={styles.studioInput}
                            style={{ fontWeight: 700, fontSize: 15 }}
                            value={section.heading}
                            onChange={e =>
                              updateSection(section.id, {
                                heading: e.target.value,
                              })
                            }
                          />

                          <textarea
                            className={styles.studioTextarea}
                            value={section.content}
                            onChange={e =>
                              updateSection(section.id, {
                                content: e.target.value,
                              })
                            }
                          />

                          {galleryMedia.length > 0 ? (
                            <div className={styles.mediaGalleryGrid}>
                              {galleryMedia.map(renderMediaCard)}
                            </div>
                          ) : null}

                          {otherMedia.length > 0 ? (
                            <div className={styles.mediaGalleryGrid}>
                              {otherMedia.map(renderMediaCard)}
                            </div>
                          ) : null}

                          <div
                            style={{
                              display: 'flex',
                              gap: 6,
                              alignItems: 'center',
                            }}
                          >
                            <input
                              className={styles.studioInput}
                              placeholder="Tweak instruction for this section..."
                              value={sectionInstruction[section.id] ?? ''}
                              onChange={e =>
                                setSectionInstruction(prev => ({
                                  ...prev,
                                  [section.id]: e.target.value,
                                }))
                              }
                            />
                            <button
                              type="button"
                              className={styles.smallGhostBtn}
                              disabled={Boolean(busyLabel)}
                              onClick={() =>
                                void handleRegenerateSection(section.id)
                              }
                            >
                              Regenerate
                            </button>
                          </div>
                        </section>
                      );
                    })}

                    {/* Unassigned Media Tray */}
                    {mediaBySection.unassigned.length > 0 ? (
                      <section className={styles.sectionCard}>
                        <strong style={{ fontSize: 14 }}>
                          Unassigned Media Tray (
                          {mediaBySection.unassigned.length})
                        </strong>
                        <div className={styles.mediaGalleryGrid}>
                          {mediaBySection.unassigned.map(renderMediaCard)}
                        </div>
                      </section>
                    ) : null}

                    {/* Reflections & Closing Summary */}
                    <div className={studioStyles.paperAbstractBox}>
                      <div className={studioStyles.paperSectionBadge}>
                        Personal Reflections
                      </div>
                      <textarea
                        className={styles.studioTextarea}
                        style={{ minHeight: 75 }}
                        value={payload.reflections}
                        onChange={e =>
                          setPayload(prev =>
                            prev
                              ? { ...prev, reflections: e.target.value }
                              : prev
                          )
                        }
                      />
                      <div className={studioStyles.paperSectionBadge}>
                        Closing Summary
                      </div>
                      <textarea
                        className={styles.studioTextarea}
                        style={{ minHeight: 65 }}
                        value={payload.closing_summary}
                        onChange={e =>
                          setPayload(prev =>
                            prev
                              ? { ...prev, closing_summary: e.target.value }
                              : prev
                          )
                        }
                      />
                    </div>

                    {/* Collapsible Original Notes Preserved */}
                    <div className={styles.sectionCard}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <strong style={{ fontSize: 13 }}>
                          Preserved Original Notes
                        </strong>
                        <button
                          type="button"
                          className={styles.smallGhostBtn}
                          onClick={() => setShowRawInOrganized(v => !v)}
                        >
                          {showRawInOrganized ? 'Hide' : 'Show'}
                        </button>
                      </div>
                      {showRawInOrganized ? (
                        <textarea
                          className={styles.studioTextarea}
                          value={notes}
                          onChange={e => setNotes(e.target.value)}
                        />
                      ) : null}
                    </div>
                  </div>
                )
              ) : null}

              {/* TAB 3: MEMORY HUB (DASHBOARD, SEARCH, TIMELINE, CALENDAR, COLLECTIONS) */}
              {activeTab === 'hub' ? (
                <div
                  className={studioStyles.paperSheet}
                  style={{ maxWidth: 940 }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 12,
                    }}
                  >
                    <div>
                      <h2 style={{ margin: 0, fontSize: 21, fontWeight: 700 }}>
                        Your Life, Beautifully Remembered.
                      </h2>
                      <div style={{ fontSize: 13, color: '#52525B' }}>
                        {dashboard?.stats.totalJournals ?? 0} journals ·{' '}
                        {dashboard?.stats.totalPhotos ?? 0} photos ·{' '}
                        {dashboard?.stats.totalDocuments ?? 0} docs ·{' '}
                        {dashboard?.stats.totalAudioNotes ?? 0} voice notes ·{' '}
                        {dashboard?.stats.uniqueLocations ?? 0} locations
                      </div>
                    </div>
                    <button
                      type="button"
                      className={styles.organizePrimaryBtn}
                      onClick={() => workbench.open('/lifepages/new')}
                    >
                      <PlusIcon /> New Journal
                    </button>
                  </div>

                  {/* Memory Search */}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <div
                      style={{
                        flex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <SearchIcon />
                      <input
                        className={styles.studioInput}
                        placeholder="Ask about memories, trips, people, or places..."
                        value={memoryQuery}
                        onChange={e => setMemoryQuery(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            handleMemorySearch().catch(() => undefined);
                          }
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      className={styles.smallGhostBtn}
                      onClick={() => void handleMemorySearch()}
                    >
                      Search Memories
                    </button>
                    {searchResults ? (
                      <button
                        type="button"
                        className={styles.smallGhostBtn}
                        onClick={() => {
                          setMemoryQuery('');
                          setSearchResults(null);
                        }}
                      >
                        Clear
                      </button>
                    ) : null}
                  </div>

                  {/* Hub View Sub-tabs */}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {(
                      [
                        ['cards', 'Recent Journals'],
                        ['timeline', 'Timeline'],
                        ['calendar', 'Calendar'],
                        ['collections', 'Collections & Summaries'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        className={styles.smallGhostBtn}
                        style={
                          hubSubTab === id
                            ? {
                                background: '#171717',
                                color: '#FFFFFF',
                                borderColor: '#171717',
                              }
                            : undefined
                        }
                        onClick={() => setHubSubTab(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {hubSubTab === 'cards' ? (
                    displayedHubJournals.length === 0 ? (
                      <div style={{ fontSize: 13.5, color: '#52525B' }}>
                        No journals matched. Click New Journal to start
                        capturing memories!
                      </div>
                    ) : (
                      <div className={styles.hubGrid}>
                        {displayedHubJournals.map(j => {
                          const coverId =
                            j.coverMediaId ??
                            j.media.find(m => m.fileType === 'image')?.id ??
                            null;
                          return (
                            <article
                              key={j.id}
                              className={styles.hubCard}
                              onClick={() =>
                                workbench.open(`/lifepages/${j.id}`)
                              }
                            >
                              {coverId ? (
                                <img
                                  src={lifepages.getMediaFileUrl(j.id, coverId)}
                                  alt={j.title}
                                  style={{
                                    width: '100%',
                                    height: 130,
                                    objectFit: 'cover',
                                  }}
                                />
                              ) : null}
                              <div
                                style={{
                                  padding: 12,
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: 6,
                                }}
                              >
                                <strong style={{ fontSize: 14.5 }}>
                                  {j.title}
                                </strong>
                                <div style={{ fontSize: 12, color: '#52525B' }}>
                                  {j.description || 'Open in studio'}
                                </div>
                                <div
                                  style={{
                                    display: 'flex',
                                    gap: 5,
                                    flexWrap: 'wrap',
                                  }}
                                >
                                  {j.location ? (
                                    <span className={styles.subtleChip}>
                                      {j.location}
                                    </span>
                                  ) : null}
                                  <span className={styles.binBadge}>
                                    {j.status}
                                  </span>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )
                  ) : null}

                  {hubSubTab === 'timeline' ? (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      {timeline.map(item => (
                        <div
                          key={item.journalId}
                          className={styles.timelineItem}
                        >
                          <div style={{ fontSize: 12, color: '#52525B' }}>
                            {item.dateLabel}
                            {item.location ? ` · ${item.location}` : ''}
                          </div>
                          <button
                            type="button"
                            style={{
                              border: 'none',
                              background: 'transparent',
                              textAlign: 'left',
                              padding: 0,
                              fontWeight: 700,
                              fontSize: 14.5,
                              cursor: 'pointer',
                              color: '#171717',
                            }}
                            onClick={() =>
                              workbench.open(`/lifepages/${item.journalId}`)
                            }
                          >
                            {item.title}
                          </button>
                          <div style={{ fontSize: 12.5, color: '#52525B' }}>
                            {item.description}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {hubSubTab === 'calendar' ? (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <button
                          type="button"
                          className={styles.smallGhostBtn}
                          onClick={() => setCalMonthOffset(m => m - 1)}
                        >
                          Prev
                        </button>
                        <strong>{calendarMeta.label}</strong>
                        <button
                          type="button"
                          className={styles.smallGhostBtn}
                          onClick={() => setCalMonthOffset(m => m + 1)}
                        >
                          Next
                        </button>
                      </div>
                      <div className={styles.calendarGrid}>
                        {calendarMeta.cells.map((cell, idx) => {
                          const cnt = cell.iso
                            ? (dashboard?.calendarDates[cell.iso] ?? 0)
                            : 0;
                          const hit = cell.iso
                            ? savedJournals.find(
                                j =>
                                  String(j.journalDate ?? j.createdAt).slice(
                                    0,
                                    10
                                  ) === cell.iso
                              )
                            : undefined;
                          return (
                            <div
                              key={idx}
                              className={styles.calendarCell}
                              style={
                                cnt > 0
                                  ? {
                                      borderColor: '#7040C8',
                                      cursor: 'pointer',
                                    }
                                  : undefined
                              }
                              onClick={() => {
                                if (hit) workbench.open(`/lifepages/${hit.id}`);
                              }}
                            >
                              <span>{cell.day ?? ''}</span>
                              {cnt > 0 ? (
                                <span className={styles.binBadge}>{cnt}</span>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {hubSubTab === 'collections' ? (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 12,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          gap: 8,
                          alignItems: 'center',
                        }}
                      >
                        <select
                          className={styles.studioInput}
                          style={{ width: 150 }}
                          value={summaryPeriod}
                          onChange={e =>
                            setSummaryPeriod(
                              e.target.value as 'monthly' | 'yearly'
                            )
                          }
                        >
                          <option value="monthly">Monthly Recap</option>
                          <option value="yearly">Yearly Recap</option>
                        </select>
                        <button
                          type="button"
                          className={styles.smallGhostBtn}
                          onClick={() => void handleLoadSummary()}
                        >
                          Generate Summary
                        </button>
                      </div>
                      {summaryText ? (
                        <div className={studioStyles.paperAbstractBox}>
                          <div style={{ fontSize: 13 }}>{summaryText}</div>
                          {summaryHighlights.map((h, i) => (
                            <div
                              key={i}
                              style={{ fontSize: 12, color: '#52525B' }}
                            >
                              • {h}
                            </div>
                          ))}
                        </div>
                      ) : null}
                      <div
                        style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}
                      >
                        {(dashboard?.collections ?? []).map(c => (
                          <span key={c.name} className={styles.subtleChip}>
                            <TodayIcon /> {c.name} ({c.count})
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </main>

            {/* -------- RIGHT SIDEBAR: ORGANIZER & INSPECTOR -------- */}
            {rightOpen ? (
              <aside
                className={studioStyles.rightSidebar}
                style={{ width: 288 }}
              >
                <div className={studioStyles.sidebarHeader}>
                  <span className={studioStyles.sidebarTitle}>
                    Organizer &amp; Details
                  </span>
                </div>

                <div className={studioStyles.sidebarScroll}>
                  <div className={styles.inspectorGroup}>
                    <strong style={{ fontSize: 12.5 }}>Journal Metadata</strong>
                    <input
                      type="date"
                      className={styles.studioInput}
                      value={journalDate}
                      onChange={e => setJournalDate(e.target.value)}
                    />
                    <input
                      className={styles.studioInput}
                      placeholder="Location"
                      value={locationText}
                      onChange={e => setLocationText(e.target.value)}
                    />
                    <input
                      className={styles.studioInput}
                      placeholder="Tags (comma-separated)"
                      value={tagsRaw}
                      onChange={e => setTagsRaw(e.target.value)}
                    />
                  </div>

                  {payload && payload.sections.length > 0 ? (
                    <div className={styles.inspectorGroup}>
                      <strong style={{ fontSize: 12.5 }}>
                        Chronological Outline ({payload.sections.length})
                      </strong>
                      {payload.sections.map((sec, idx) => {
                        const cnt = mediaBySection.map.get(sec.id)?.length ?? 0;
                        return (
                          <button
                            key={sec.id}
                            type="button"
                            className={styles.smallGhostBtn}
                            style={{
                              justifyContent: 'space-between',
                              width: '100%',
                              textAlign: 'left',
                            }}
                            onClick={() => {
                              setActiveTab('organized');
                              window.setTimeout(() => {
                                document
                                  .getElementById(`lp-sec-${sec.id}`)
                                  ?.scrollIntoView({ behavior: 'smooth' });
                              }, 50);
                            }}
                          >
                            <span
                              style={{
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {idx + 1}. {sec.heading}
                            </span>
                            {cnt > 0 ? (
                              <span className={styles.binBadge}>{cnt}</span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  {connections.length > 0 ? (
                    <div className={styles.inspectorGroup}>
                      <strong style={{ fontSize: 12.5 }}>
                        Connected Memories
                      </strong>
                      {connections.map(conn => (
                        <div
                          key={conn.label}
                          style={{ fontSize: 12, color: '#52525B' }}
                        >
                          <div style={{ fontWeight: 600, color: '#171717' }}>
                            {conn.label}
                          </div>
                          <div>{conn.reason}</div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {journal ? (
                    <div className={styles.inspectorGroup}>
                      <strong style={{ fontSize: 12.5 }}>Actions</strong>
                      {confirmDelete ? (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className={styles.smallGhostBtn}
                            style={{
                              color: '#DC2626',
                              borderColor: '#DC2626',
                              flex: 1,
                            }}
                            onClick={() => void handleDeleteJournal()}
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            className={styles.smallGhostBtn}
                            onClick={() => setConfirmDelete(false)}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className={styles.smallGhostBtn}
                          style={{ color: '#DC2626' }}
                          onClick={() => setConfirmDelete(true)}
                        >
                          <DeleteIcon /> Delete Journal
                        </button>
                      )}
                    </div>
                  ) : null}
                </div>
              </aside>
            ) : null}
          </div>
        </div>
      </ViewBody>
    </>
  );
};
