import {
  ARCHITECT_MAX_RAW_CHARS,
  type ArchitectDocumentType,
  type ArchitectDocumentTypeCatalogItem,
  type ArchitectMode,
  type ArchitectSuggestionCategory,
  type ArchitectTemplateConfig,
  type ArchitectTemplateId,
  CitationStyleType,
  ResearchService,
  ResearchTemplateType,
} from '@affine/core/modules/research';
import {
  ViewBody,
  ViewHeader,
  ViewIcon,
  ViewTitle,
  WorkbenchService,
} from '@affine/core/modules/workbench';
import {
  PageIcon,
  RightSidebarIcon,
  SidebarIcon,
  UploadIcon,
} from '@blocksuite/icons/rc';
import { useService } from '@toeverything/infra';
import {
  type ChangeEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import * as styles from './architect.css';
import { ArchitectAssistantPanel } from './architect-assistant-panel';
import { ArchitectPreview } from './architect-preview';
import { useArchitectState } from './use-architect-state';

const CATEGORY_ORDER = [
  'academic',
  'professional',
  'educational',
  'technical',
  'creative',
] as const;

export const DocumentArchitectPage = () => {
  const researchService = useService(ResearchService);
  const workbench = useService(WorkbenchService).workbench;
  const state = useArchitectState();

  const [catalogTypes, setCatalogTypes] = useState<
    ArchitectDocumentTypeCatalogItem[]
  >([]);
  const [catalogTemplates, setCatalogTemplates] = useState<
    ArchitectTemplateConfig[]
  >([]);

  const [mode, setMode] = useState<ArchitectMode>('format');
  const [rawText, setRawText] = useState('');
  const [titleHint, setTitleHint] = useState('');
  const [selectionMode, setSelectionMode] = useState<'manual' | 'auto_detect'>(
    'manual'
  );
  const [selectedDocType, setSelectedDocType] =
    useState<ArchitectDocumentType>('research_paper');
  const [selectedTemplate, setSelectedTemplate] =
    useState<ArchitectTemplateId>('ieee');

  const [pendingRecommendation, setPendingRecommendation] = useState<{
    document_type: ArchitectDocumentType;
    label: string;
    confidence: 'high' | 'medium' | 'low';
    reason: string;
    suggested_template: ArchitectTemplateId;
  } | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [validating, setValidating] = useState(false);
  const [exporting, setExporting] = useState<'pdf' | 'docx' | 'md' | null>(
    null
  );
  const [savingToDocs, setSavingToDocs] = useState(false);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const analyzeAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    researchService
      .getArchitectTemplates(ctrl.signal)
      .then(res => {
        if (ctrl.signal.aborted) return;
        setCatalogTypes(res.document_types);
        setCatalogTemplates(res.templates);
      })
      .catch(err => {
        if (
          ctrl.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }
        setErrorMsg(
          err instanceof Error ? err.message : 'Failed to load templates.'
        );
      });
    return () => ctrl.abort();
  }, [researchService]);

  const groupedDocTypes = useMemo(() => {
    const groups = new Map<
      string,
      { label: string; items: ArchitectDocumentTypeCatalogItem[] }
    >();
    for (const item of catalogTypes) {
      let group = groups.get(item.category);
      if (!group) {
        group = { label: item.categoryLabel, items: [] };
        groups.set(item.category, group);
      }
      group.items.push(item);
    }
    return CATEGORY_ORDER.map(cat => groups.get(cat)).filter(
      (g): g is { label: string; items: ArchitectDocumentTypeCatalogItem[] } =>
        Boolean(g)
    );
  }, [catalogTypes]);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.pdf') || lower.endsWith('.docx')) {
      setErrorMsg(
        'Direct binary .pdf/.docx parsing in browser is limited; upload .txt, .md, .tex, .csv, or paste the document text directly.'
      );
      return;
    }
    try {
      const text = await file.text();
      if (text.length > ARCHITECT_MAX_RAW_CHARS) {
        setErrorMsg(
          `Uploaded file (${text.length.toLocaleString()} chars) exceeds limit of ${ARCHITECT_MAX_RAW_CHARS.toLocaleString()} chars.`
        );
        return;
      }
      setRawText(text);
      if (!titleHint.trim()) {
        setTitleHint(file.name.replace(/\.[^.]+$/, ''));
      }
      setStatusMsg(
        `Loaded "${file.name}" (${text.length.toLocaleString()} chars).`
      );
    } catch {
      setErrorMsg('Failed to read uploaded text file.');
    }
  };

  const handleAnalyze = useCallback(async () => {
    if (analyzing) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setPendingRecommendation(null);

    const ctrl = new AbortController();
    analyzeAbortRef.current?.abort();
    analyzeAbortRef.current = ctrl;
    setAnalyzing(true);

    try {
      const res = await researchService.analyzeArchitectContent(
        {
          raw_text: rawText,
          mode,
          selection_mode: selectionMode,
          document_type:
            selectionMode === 'manual' ? selectedDocType : undefined,
          template: selectedTemplate,
          title_hint: titleHint.trim() || undefined,
        },
        ctrl.signal
      );
      if (ctrl.signal.aborted) return;

      state.loadDocument(
        res.document,
        res.validation.template_config,
        res.validation.formatting_warnings
      );
      state.setSuggestions([]);

      if (res.requires_type_approval) {
        setPendingRecommendation(res.recommendation);
        setStatusMsg(
          `AI recommends "${res.recommendation.label}" (${res.recommendation.confidence} confidence). Approve below or choose manually.`
        );
      } else {
        setStatusMsg(
          `Structured ${res.document.sections.length} section(s) from ${res.understanding.unit_count} author unit(s) without altering your wording.`
        );
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Document analysis failed.'
        );
      }
    } finally {
      if (analyzeAbortRef.current === ctrl) {
        analyzeAbortRef.current = null;
        setAnalyzing(false);
      }
    }
  }, [
    analyzing,
    mode,
    rawText,
    researchService,
    selectedDocType,
    selectedTemplate,
    selectionMode,
    state,
    titleHint,
  ]);

  const handleCancelAnalyze = () => {
    analyzeAbortRef.current?.abort();
    analyzeAbortRef.current = null;
    setAnalyzing(false);
    setStatusMsg('Analysis canceled.');
  };

  const handleApproveRecommendation = async () => {
    if (!pendingRecommendation || !state.document) return;
    setSelectedDocType(pendingRecommendation.document_type);
    setSelectedTemplate(pendingRecommendation.suggested_template);
    setSelectionMode('manual');
    const approvedType = pendingRecommendation.document_type;
    const approvedTpl = pendingRecommendation.suggested_template;
    setPendingRecommendation(null);
    try {
      const res = await researchService.structureArchitectDocument({
        document: state.document,
        document_type: approvedType,
        template: approvedTpl,
      });
      state.loadDocument(
        res.document,
        res.validation.template_config,
        res.validation.formatting_warnings
      );
      setStatusMsg(
        `Approved "${getTypeLabel(approvedType, catalogTypes)}" with ${approvedTpl} template.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to apply type.');
    }
  };

  const handleTemplateChange = async (nextTpl: ArchitectTemplateId) => {
    setSelectedTemplate(nextTpl);
    if (!state.document) return;
    try {
      const res = await researchService.formatArchitectDocument(
        state.document,
        nextTpl
      );
      state.applyDeterministicFormat(
        nextTpl,
        res.template_config,
        res.validation.formatting_warnings
      );
      setStatusMsg(
        `Applied deterministic "${res.template_config.name}" formatting (wording preserved).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to apply template.'
      );
    }
  };

  const handleGenerateSuggestions = async (
    focus: 'all' | ArchitectSuggestionCategory = 'all'
  ) => {
    if (!state.document || loadingSuggestions) return;
    setErrorMsg(null);
    setLoadingSuggestions(true);
    try {
      const res = await researchService.generateArchitectSuggestions({
        document: state.document,
        focus,
      });
      state.setSuggestions(res.suggestions);
      setStatusMsg(
        `Generated ${res.suggestions.length} optional suggestion(s).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to generate suggestions.'
      );
    } finally {
      setLoadingSuggestions(false);
    }
  };

  const handleRevalidate = async () => {
    if (!state.document || validating) return;
    setValidating(true);
    setErrorMsg(null);
    try {
      const res = await researchService.validateArchitectDocument(
        state.document
      );
      state.setFormattingWarnings(res.formatting_warnings);
      state.setDocumentState(prev =>
        prev ? { ...prev, completeness: res.completeness } : prev
      );
      setStatusMsg('Updated completeness and formatting checks.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Validation failed.');
    } finally {
      setValidating(false);
    }
  };

  const handleApplyMissingAnswers = async (
    answers: Array<{ question_id: string; section: string; answer: string }>
  ) => {
    if (!state.document) return;
    setErrorMsg(null);
    try {
      const res = await researchService.structureArchitectDocument({
        document: state.document,
        user_answers: answers,
      });
      state.loadDocument(
        res.document,
        res.validation.template_config,
        res.validation.formatting_warnings
      );
      setStatusMsg('Added your author-provided details to the document.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to merge your answers.'
      );
    }
  };

  const handleExport = async (format: 'pdf' | 'docx' | 'md') => {
    if (!state.document || exporting) return;
    setExporting(format);
    setErrorMsg(null);
    try {
      const { blob, fileName } = await researchService.exportArchitectDocument(
        state.document,
        format
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.append(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatusMsg(`Exported approved document as ${fileName}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : `Failed to export ${format}.`
      );
    } finally {
      setExporting(null);
    }
  };

  const handleSaveToInkWiseDocs = async () => {
    if (!state.document || savingToDocs) return;
    setSavingToDocs(true);
    setErrorMsg(null);
    try {
      const doc = state.document;
      const mappedTemplate =
        doc.template === 'ieee'
          ? ResearchTemplateType.ieee_conference
          : ResearchTemplateType.generic_academic;
      const mappedCitation =
        doc.template === 'apa_7'
          ? CitationStyleType.apa
          : doc.template === 'mla_9'
            ? CitationStyleType.mla
            : doc.template === 'chicago'
              ? CitationStyleType.chicago
              : CitationStyleType.ieee;

      const created = await researchService.createDocument({
        title: doc.title || 'Untitled Document',
        templateType: mappedTemplate,
        citationStyle: mappedCitation,
        structuredContent: {
          title: doc.title,
          authors: doc.authors.map(name => ({ name })),
          abstract: doc.abstract ?? '',
          indexTerms: doc.keywords,
          sections: doc.sections.map(s => ({
            id: s.section_id,
            heading: s.heading,
            level: s.level,
            body: s.blocks.map(b => b.current_text).join('\n\n'),
          })),
          figures: [],
          tables: [],
          equations: [],
          acknowledgment: '',
          references: doc.references,
        } as any,
      });
      await researchService.syncStructuredContentToBlockSuiteDoc(
        created.docId,
        created.structuredContent as any,
        { bodyOnly: true }
      );
      workbench.openDoc(created.docId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not save to InkWise docs.'
      );
    } finally {
      setSavingToDocs(false);
    }
  };

  return (
    <>
      <ViewTitle title="AI Document Architect" />
      <ViewIcon icon="ai" />
      <ViewHeader>
        <header className={styles.topBar}>
          <div className={styles.topBarLeft}>
            <button
              type="button"
              className={styles.iconToggleBtn}
              data-active={leftOpen}
              onClick={() => setLeftOpen(o => !o)}
              title={leftOpen ? 'Hide Input Panel' : 'Show Input Panel'}
              aria-label="Toggle Document Input Panel"
            >
              <SidebarIcon />
            </button>
            <span className={styles.topBarDivider} />
            <PageIcon style={{ fontSize: 16, opacity: 0.75 }} />
            <h1 className={styles.titleHeading}>Document Architect</h1>
            <span className={styles.topBarDivider} />
            <span className={styles.subtitlePill}>
              Author-in-Control · Non-Destructive
            </span>
          </div>
          <div className={styles.topBarActions}>
            {statusMsg ? (
              <span className={styles.statusText} title={statusMsg}>
                {statusMsg}
              </span>
            ) : null}
            <button
              type="button"
              className={styles.iconToggleBtn}
              data-active={rightOpen}
              onClick={() => setRightOpen(o => !o)}
              title={
                rightOpen ? 'Hide Audit Inspector' : 'Show Audit Inspector'
              }
              aria-label="Toggle Architect Inspector"
            >
              <RightSidebarIcon />
            </button>
          </div>
        </header>
      </ViewHeader>
      <ViewBody>
        <div className={styles.pageRoot}>
          {errorMsg ? (
            <div style={{ padding: '8px 16px 0' }}>
              <div className={styles.errorBanner}>{errorMsg}</div>
            </div>
          ) : null}

          <div className={styles.threePanelShell}>
            {/* LEFT PANEL: DOCUMENT INPUT */}
            {leftOpen ? (
              <aside className={styles.leftPanel} aria-label="Document Input">
                <div className={styles.panelScroll}>
                  <div className={styles.panelSection}>
                    <span className={styles.fieldLabel}>Workflow Mode</span>
                    <div className={styles.modeToggle}>
                      <button
                        type="button"
                        className={styles.modeBtn}
                        data-active={mode === 'format'}
                        onClick={() => setMode('format')}
                      >
                        Format My Content
                      </button>
                      <button
                        type="button"
                        className={styles.modeBtn}
                        data-active={mode === 'build'}
                        onClick={() => setMode('build')}
                      >
                        Build My Document
                      </button>
                    </div>
                  </div>

                  <div className={styles.panelSection}>
                    <span className={styles.fieldLabel}>Document Title</span>
                    <input
                      className={styles.inputControl}
                      placeholder="Optional — auto-detected from content"
                      value={titleHint}
                      onChange={e => setTitleHint(e.target.value)}
                    />
                  </div>

                  <div className={styles.panelSection}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span className={styles.fieldLabel}>
                        {mode === 'format'
                          ? 'Source Content'
                          : 'Rough Notes & Key Points'}
                      </span>
                      <button
                        type="button"
                        className={styles.compactBtn}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <UploadIcon /> Upload File
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".txt,.md,.tex,.csv,.json"
                        style={{ display: 'none' }}
                        onChange={e => void handleFileUpload(e)}
                      />
                    </div>
                    <div className={styles.inputCard}>
                      <textarea
                        className={styles.rawTextarea}
                        placeholder={
                          mode === 'format'
                            ? 'Paste draft paragraphs, section headings, markdown tables, or references.\nStructure is normalized cleanly while preserving every word.'
                            : 'Enter scattered notes, bullet ideas, hypotheses, or partial findings.\nOrganized into structured sections without fabricating facts or citations.'
                        }
                        value={rawText}
                        onChange={e => setRawText(e.target.value)}
                      />
                      <div className={styles.composerFooter}>
                        <span>
                          {rawText.length.toLocaleString()} /{' '}
                          {ARCHITECT_MAX_RAW_CHARS.toLocaleString()} chars
                        </span>
                        <span>Wording preserved</span>
                      </div>
                    </div>
                  </div>

                  <div className={styles.panelSection}>
                    <span className={styles.fieldLabel}>
                      Document Type Selection
                    </span>
                    <div className={styles.modeToggle}>
                      <button
                        type="button"
                        className={styles.modeBtn}
                        data-active={selectionMode === 'manual'}
                        onClick={() => setSelectionMode('manual')}
                      >
                        Manual Select
                      </button>
                      <button
                        type="button"
                        className={styles.modeBtn}
                        data-active={selectionMode === 'auto_detect'}
                        onClick={() => setSelectionMode('auto_detect')}
                      >
                        Auto Detect
                      </button>
                    </div>

                    {selectionMode === 'manual' ? (
                      <select
                        className={styles.inputControl}
                        value={selectedDocType}
                        onChange={e => {
                          const nextType = e.target
                            .value as ArchitectDocumentType;
                          setSelectedDocType(nextType);
                          const match = catalogTypes.find(
                            c => c.type === nextType
                          );
                          if (match) {
                            setSelectedTemplate(match.defaultTemplate);
                          }
                        }}
                      >
                        {groupedDocTypes.map(group => (
                          <optgroup key={group.label} label={group.label}>
                            {group.items.map(item => (
                              <option key={item.type} value={item.type}>
                                {item.label}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    ) : (
                      <div style={{ fontSize: 11.5, opacity: 0.78 }}>
                        AI will recommend the best matching category & await
                        your approval before applying.
                      </div>
                    )}
                  </div>

                  {pendingRecommendation ? (
                    <div className={styles.approvalBanner}>
                      <strong>
                        Recommended Type: {pendingRecommendation.label} (
                        {pendingRecommendation.confidence})
                      </strong>
                      <span>{pendingRecommendation.reason}</span>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className={styles.primaryBtn}
                          style={{ padding: '4px 9px', fontSize: 11 }}
                          onClick={() => void handleApproveRecommendation()}
                        >
                          Approve Recommendation
                        </button>
                        <button
                          type="button"
                          className={styles.compactBtn}
                          onClick={() => {
                            setPendingRecommendation(null);
                            setSelectionMode('manual');
                          }}
                        >
                          Choose Manually
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <div className={styles.panelSection}>
                    <span className={styles.fieldLabel}>
                      Formatting Template
                    </span>
                    <select
                      className={styles.inputControl}
                      value={selectedTemplate}
                      onChange={e =>
                        void handleTemplateChange(
                          e.target.value as ArchitectTemplateId
                        )
                      }
                    >
                      {catalogTemplates.map(tpl => (
                        <option key={tpl.template_id} value={tpl.template_id}>
                          {tpl.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      style={{ flex: 1 }}
                      disabled={analyzing || !rawText.trim()}
                      onClick={() => void handleAnalyze()}
                    >
                      {analyzing ? 'Analyzing...' : 'Analyze & Architect'}
                    </button>
                    {analyzing ? (
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        onClick={handleCancelAnalyze}
                      >
                        Cancel
                      </button>
                    ) : null}
                  </div>
                </div>
              </aside>
            ) : null}

            {/* CENTER PANEL: INTERACTIVE DETERMINISTIC PREVIEW */}
            <ArchitectPreview
              state={state}
              exporting={exporting}
              savingToDocs={savingToDocs}
              onExport={fmt => void handleExport(fmt)}
              onSaveToDocs={() => void handleSaveToInkWiseDocs()}
            />

            {/* RIGHT PANEL: 5-TAB AI ASSISTANT */}
            {rightOpen ? (
              <ArchitectAssistantPanel
                state={state}
                loadingSuggestions={loadingSuggestions}
                validating={validating}
                onGenerateSuggestions={focus =>
                  void handleGenerateSuggestions(focus)
                }
                onRevalidate={() => void handleRevalidate()}
                onApplyMissingAnswers={ans =>
                  void handleApplyMissingAnswers(ans)
                }
              />
            ) : null}
          </div>
        </div>
      </ViewBody>
    </>
  );
};

function getTypeLabel(
  docType: ArchitectDocumentType,
  catalog: ArchitectDocumentTypeCatalogItem[]
): string {
  return catalog.find(c => c.type === docType)?.label ?? docType;
}

export const Component = DocumentArchitectPage;
