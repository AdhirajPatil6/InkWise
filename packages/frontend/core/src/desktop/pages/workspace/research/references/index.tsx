import {
  CitationStyleType,
  type FormattedDocumentCitationsResult,
  type ReferenceAuditSummary,
  type ResearchReferenceObjectType,
  ResearchService,
} from '@affine/core/modules/research';
import {
  ViewBody,
  ViewHeader,
  ViewIcon,
  ViewTitle,
} from '@affine/core/modules/workbench';
import { PlusIcon, QuoteIcon, SearchIcon } from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import * as styles from '../research.css';

function formatCitationClient(
  ref: ResearchReferenceObjectType,
  style: CitationStyleType,
  idx: number
): string {
  const authors = Array.isArray(ref.authors)
    ? (ref.authors as unknown as string[]).filter(Boolean)
    : [];
  const yr = ref.publicationYear ? String(ref.publicationYear) : 'n.d.';
  const venue = ref.publication ?? '';
  if (style === CitationStyleType.apa) {
    return `${authors.join(', ') || 'Anonymous'} (${yr}). ${ref.title}. ${venue}${ref.doi ? ` https://doi.org/${ref.doi}` : ''}`.trim();
  }
  if (style === CitationStyleType.mla) {
    return `${authors.join(', ') || 'Anonymous'}. "${ref.title}." ${venue ? `${venue}, ` : ''}${yr}.`.trim();
  }
  if (style === CitationStyleType.chicago) {
    return `${authors.join(', ') || 'Anonymous'}. "${ref.title}." ${venue} (${yr}).`.trim();
  }
  return `[${idx + 1}] ${authors.join(', ') || 'Anonymous'}, "${ref.title}," ${venue ? `${venue}, ` : ''}${yr}.${ref.doi ? ` doi: ${ref.doi}.` : ''}`;
}

export const ResearchReferencesPage = () => {
  const researchService = useService(ResearchService);
  const [searchParams] = useSearchParams();
  const references = useLiveData(researchService.references$);
  const projects = useLiveData(researchService.projects$);

  const [query, setQuery] = useState('');
  const [projectId, setProjectId] = useState('');
  const [style, setStyle] = useState<CitationStyleType>(CitationStyleType.ieee);
  const [audit, setAudit] = useState<ReferenceAuditSummary | null>(null);

  const [modal, setModal] = useState<
    'none' | 'manual' | 'doi' | 'bibtex' | 'ris'
  >(searchParams.get('new') ? 'manual' : 'none');

  const [manual, setManual] = useState({
    title: '',
    authors: '',
    publicationYear: '',
    publication: '',
    doi: '',
    citeKey: '',
  });
  const [doiInput, setDoiInput] = useState('');
  const [importText, setImportText] = useState('');

  // In-text citation cross-check & auto-numbering tester
  const [sampleDocText, setSampleDocText] = useState('');
  const [crossCheckResult, setCrossCheckResult] =
    useState<FormattedDocumentCitationsResult | null>(null);

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadRefs = useCallback(async () => {
    setError(null);
    try {
      await Promise.all([
        researchService.listProjects(),
        researchService.listReferences(
          projectId || undefined,
          query.trim() || undefined
        ),
      ]);
      const auditData = await researchService.auditReferences(
        projectId || undefined
      );
      setAudit(auditData);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load references');
    }
  }, [projectId, query, researchService]);

  useEffect(() => {
    loadRefs().catch(() => undefined);
  }, [loadRefs]);

  const handleManualCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manual.title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await researchService.createReference({
        projectId: projectId || undefined,
        title: manual.title.trim(),
        authors: manual.authors
          .split(',')
          .map(s => s.trim())
          .filter(Boolean),
        publicationYear: manual.publicationYear
          ? Number(manual.publicationYear)
          : undefined,
        publication: manual.publication.trim() || undefined,
        doi: manual.doi.trim() || undefined,
        citeKey: manual.citeKey.trim() || undefined,
        citationStyle: style,
      });
      setManual({
        title: '',
        authors: '',
        publicationYear: '',
        publication: '',
        doi: '',
        citeKey: '',
      });
      setModal('none');
      setMsg('Reference added.');
      await loadRefs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create ref');
    } finally {
      setBusy(false);
    }
  };

  const handleImportDoi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doiInput.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await researchService.importReferenceByDoi(
        doiInput.trim(),
        projectId || undefined,
        style
      );
      setDoiInput('');
      setModal('none');
      setMsg('Imported reference metadata from DOI.');
      await loadRefs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'DOI import failed');
    } finally {
      setBusy(false);
    }
  };

  const handleImportBibOrRis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importText.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const imported =
        modal === 'bibtex'
          ? await researchService.importBibtex(
              importText,
              projectId || undefined
            )
          : await researchService.importRis(importText, projectId || undefined);
      setImportText('');
      setModal('none');
      setMsg(`Imported ${imported.length} reference(s).`);
      await loadRefs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRunCrossCheck = async () => {
    if (!sampleDocText.trim()) return;
    setError(null);
    try {
      const res = await researchService.formatDocumentCitations(
        sampleDocText,
        style,
        projectId || undefined
      );
      setCrossCheckResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cross-check failed');
    }
  };

  return (
    <>
      <ViewTitle title="Citation & Reference Manager — InkWise" />
      <ViewIcon icon="page" />
      <ViewHeader>
        <div className={styles.headerBar}>
          <div className={styles.headerTitleGroup}>
            <QuoteIcon />
            <span>Citation & Reference Manager</span>
          </div>
          <div className={styles.quickActionsRow}>
            <select
              className={styles.inputControl}
              value={style}
              onChange={e => setStyle(e.target.value as CitationStyleType)}
              aria-label="Citation style"
            >
              <option value={CitationStyleType.ieee}>IEEE (Priority)</option>
              <option value={CitationStyleType.apa}>APA 7th Edition</option>
              <option value={CitationStyleType.mla}>MLA 9th Edition</option>
              <option value={CitationStyleType.chicago}>Chicago</option>
            </select>
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={() => setModal('manual')}
            >
              <PlusIcon /> Add Reference
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setModal('doi')}
            >
              Import DOI
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setModal('bibtex')}
            >
              Import BibTeX
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setModal('ris')}
            >
              Import RIS
            </button>
          </div>
        </div>
      </ViewHeader>
      <ViewBody>
        <div className={styles.pageContainer}>
          <div className={styles.scrollBody}>
            <div className={styles.contentMax}>
              {msg ? <span className={styles.badgeSuccess}>{msg}</span> : null}
              {error ? <div className={styles.emptyBox}>{error}</div> : null}

              <div className={styles.filterToolbar}>
                <SearchIcon />
                <input
                  className={styles.inputControl}
                  style={{ flex: 1 }}
                  placeholder="Search references by title, author, citeKey, DOI, journal..."
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                />
                <select
                  className={styles.inputControl}
                  value={projectId}
                  onChange={e => setProjectId(e.target.value)}
                >
                  <option value="">All Projects</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.twoColumnGrid}>
                <div className={styles.panelCard}>
                  <div className={styles.panelHeader}>
                    <h2 className={styles.panelTitle}>
                      Bibliography ({references.length}) — {style.toUpperCase()}
                    </h2>
                  </div>
                  {references.length === 0 ? (
                    <div className={styles.emptyBox}>
                      No references stored yet. Add manually or import via DOI,
                      BibTeX, RIS, or Research Library.
                    </div>
                  ) : (
                    <div className={styles.listStack}>
                      {references.map((refItem, idx) => (
                        <div
                          key={refItem.id}
                          className={styles.panelCard}
                          style={{ padding: 12 }}
                        >
                          <div className={styles.panelHeader}>
                            <span className={styles.badgePrimary}>
                              @{refItem.citeKey}
                            </span>
                            <div className={styles.quickActionsRow}>
                              <button
                                type="button"
                                className={styles.secondaryBtn}
                                style={{ padding: '3px 8px', fontSize: 11 }}
                                onClick={() => {
                                  navigator.clipboard
                                    ?.writeText(`[@${refItem.citeKey}]`)
                                    .catch(() => undefined);
                                  setMsg(`Copied [@${refItem.citeKey}]`);
                                }}
                              >
                                Copy Cite Key
                              </button>
                              <button
                                type="button"
                                className={styles.secondaryBtn}
                                style={{ padding: '3px 8px', fontSize: 11 }}
                                onClick={() => {
                                  navigator.clipboard
                                    ?.writeText(
                                      formatCitationClient(refItem, style, idx)
                                    )
                                    .catch(() => undefined);
                                  setMsg('Copied formatted citation');
                                }}
                              >
                                Copy {style.toUpperCase()}
                              </button>
                              <button
                                type="button"
                                className={styles.dangerBtn}
                                style={{ padding: '3px 8px', fontSize: 11 }}
                                onClick={() =>
                                  void researchService
                                    .deleteReference(refItem.id)
                                    .then(() => loadRefs())
                                }
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                          <div style={{ fontSize: 13 }}>
                            {formatCitationClient(refItem, style, idx)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className={styles.listStack}>
                  <div className={styles.panelCard}>
                    <h2 className={styles.panelTitle}>
                      Reference Health & Audit
                    </h2>
                    {audit ? (
                      <>
                        <div className={styles.rowMeta}>
                          Duplicates Found:{' '}
                          {Array.isArray(audit.duplicateGroups)
                            ? audit.duplicateGroups.length
                            : 0}{' '}
                          · Incomplete Metadata:{' '}
                          {Array.isArray(audit.missingMetadata)
                            ? audit.missingMetadata.length
                            : 0}
                        </div>
                        {Array.isArray(audit.duplicateGroups) &&
                        (audit.duplicateGroups as unknown as any[]).length >
                          0 ? (
                          <div className={styles.listStack}>
                            {(audit.duplicateGroups as unknown as any[]).map(
                              (dup, idx) => (
                                <div key={idx} className={styles.badgeWarning}>
                                  {dup.reason} ({dup.titles?.length ?? 2}{' '}
                                  entries)
                                </div>
                              )
                            )}
                          </div>
                        ) : null}
                        {Array.isArray(audit.missingMetadata) &&
                        (audit.missingMetadata as unknown as any[]).length >
                          0 ? (
                          <div className={styles.listStack}>
                            {(audit.missingMetadata as unknown as any[])
                              .slice(0, 6)
                              .map((m, i) => (
                                <div key={i} className={styles.rowMeta}>
                                  <strong>[@{m.citeKey}]</strong> missing:{' '}
                                  {(m.missingFields ?? []).join(', ')}
                                </div>
                              ))}
                          </div>
                        ) : null}
                      </>
                    ) : null}
                  </div>

                  <div className={styles.panelCard}>
                    <h2 className={styles.panelTitle}>
                      IEEE Citation Renumbering & Cross-Check
                    </h2>
                    <p className={styles.rowMeta}>
                      Use <code>[@citeKey]</code> markers in manuscript text.
                      InkWise numbers them in order of appearance and checks for
                      missing keys or uncited bibliography entries.
                    </p>
                    <textarea
                      className={styles.textareaControl}
                      placeholder="Paste text with [@citeKey] markers to test auto-numbering & cross-check..."
                      value={sampleDocText}
                      onChange={e => setSampleDocText(e.target.value)}
                    />
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      onClick={() => void handleRunCrossCheck()}
                    >
                      Number Citations & Generate Bibliography
                    </button>
                    {crossCheckResult ? (
                      <div className={styles.listStack}>
                        {crossCheckResult.missingCitationKeys.length > 0 ? (
                          <span className={styles.badgeWarning}>
                            Missing Citation Keys:{' '}
                            {crossCheckResult.missingCitationKeys.join(', ')}
                          </span>
                        ) : null}
                        <strong style={{ fontSize: 12 }}>
                          Renumbered Text (
                          {crossCheckResult.style.toUpperCase()}):
                        </strong>
                        <div
                          style={{
                            fontSize: 12,
                            padding: 10,
                            background: 'rgba(148,163,184,0.1)',
                            borderRadius: 6,
                            whiteSpace: 'pre-wrap',
                          }}
                        >
                          {crossCheckResult.renumberedText}
                        </div>
                        <strong style={{ fontSize: 12 }}>
                          Generated Ordered Bibliography:
                        </strong>
                        <pre
                          style={{
                            margin: 0,
                            fontSize: 12,
                            whiteSpace: 'pre-wrap',
                          }}
                        >
                          {crossCheckResult.bibliographyText || '(none cited)'}
                        </pre>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {modal === 'manual' ? (
          <div
            className={styles.modalBackdrop}
            onClick={() => setModal('none')}
          >
            <form
              className={styles.modalCard}
              onClick={e => e.stopPropagation()}
              onSubmit={e => void handleManualCreate(e)}
            >
              <h3 style={{ margin: 0 }}>Add Reference Manually</h3>
              <label className={styles.formField}>
                Paper Title *
                <input
                  className={styles.inputControl}
                  required
                  value={manual.title}
                  onChange={e =>
                    setManual(m => ({ ...m, title: e.target.value }))
                  }
                />
              </label>
              <label className={styles.formField}>
                Authors (comma-separated)
                <input
                  className={styles.inputControl}
                  value={manual.authors}
                  onChange={e =>
                    setManual(m => ({ ...m, authors: e.target.value }))
                  }
                />
              </label>
              <div className={styles.quickActionsRow}>
                <label className={styles.formField} style={{ flex: 1 }}>
                  Year
                  <input
                    className={styles.inputControl}
                    type="number"
                    value={manual.publicationYear}
                    onChange={e =>
                      setManual(m => ({
                        ...m,
                        publicationYear: e.target.value,
                      }))
                    }
                  />
                </label>
                <label className={styles.formField} style={{ flex: 1 }}>
                  Cite Key (optional)
                  <input
                    className={styles.inputControl}
                    value={manual.citeKey}
                    onChange={e =>
                      setManual(m => ({ ...m, citeKey: e.target.value }))
                    }
                  />
                </label>
              </div>
              <label className={styles.formField}>
                Journal / Conference
                <input
                  className={styles.inputControl}
                  value={manual.publication}
                  onChange={e =>
                    setManual(m => ({ ...m, publication: e.target.value }))
                  }
                />
              </label>
              <label className={styles.formField}>
                DOI
                <input
                  className={styles.inputControl}
                  value={manual.doi}
                  onChange={e =>
                    setManual(m => ({ ...m, doi: e.target.value }))
                  }
                />
              </label>
              <div className={styles.panelHeader}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setModal('none')}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={busy}
                >
                  Save Reference
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {modal === 'doi' ? (
          <div
            className={styles.modalBackdrop}
            onClick={() => setModal('none')}
          >
            <form
              className={styles.modalCard}
              onClick={e => e.stopPropagation()}
              onSubmit={e => void handleImportDoi(e)}
            >
              <h3 style={{ margin: 0 }}>Import Reference by DOI</h3>
              <label className={styles.formField}>
                DOI
                <input
                  className={styles.inputControl}
                  required
                  value={doiInput}
                  onChange={e => setDoiInput(e.target.value)}
                  placeholder="10.1109/..."
                />
              </label>
              <div className={styles.panelHeader}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setModal('none')}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={busy}
                >
                  Fetch & Add Reference
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {modal === 'bibtex' || modal === 'ris' ? (
          <div
            className={styles.modalBackdrop}
            onClick={() => setModal('none')}
          >
            <form
              className={styles.modalCard}
              onClick={e => e.stopPropagation()}
              onSubmit={e => void handleImportBibOrRis(e)}
            >
              <h3 style={{ margin: 0 }}>
                Import {modal === 'bibtex' ? 'BibTeX (.bib)' : 'RIS (.ris)'}
              </h3>
              <input
                type="file"
                accept={modal === 'bibtex' ? '.bib,.txt' : '.ris,.txt'}
                onChange={e => {
                  const f = e.target.files?.[0];
                  if (f) {
                    f.text()
                      .then(txt => setImportText(txt))
                      .catch(() => undefined);
                  }
                }}
              />
              <textarea
                className={styles.textareaControl}
                style={{ minHeight: 160 }}
                required
                value={importText}
                onChange={e => setImportText(e.target.value)}
                placeholder={
                  modal === 'bibtex'
                    ? '@inproceedings{key2025, title={...}, author={...}, year={2025}}'
                    : 'TY  - JOUR\nTI  - ...\nAU  - ...\nER  -'
                }
              />
              <div className={styles.panelHeader}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setModal('none')}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.primaryBtn}
                  disabled={busy}
                >
                  Import References
                </button>
              </div>
            </form>
          </div>
        ) : null}
      </ViewBody>
    </>
  );
};

export const Component = ResearchReferencesPage;
