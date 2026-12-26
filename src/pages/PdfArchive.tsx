import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, FileArchive, FileText, Download, Trash2, RefreshCw, ScanText, Sparkles, ChevronDown, ChevronUp, AlertTriangle } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { createWorker } from 'tesseract.js';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PageHeader, EmptyState, Badge } from '../components/ui/Primitives';
import { supabase } from '../lib/supabase';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface CauseListDocument {
  id: string;
  original_filename: string;
  storage_path: string;
  file_size_bytes: number;
  page_count: number | null;
  advocate_abbreviation: string | null;
  advocate_abbreviation_id: string | null;
  status: 'uploaded' | 'queued' | 'processing' | 'needs_review' | 'completed' | 'failed';
  extraction_status: 'pending' | 'processing' | 'completed' | 'partial' | 'failed';
  pages_processed: number;
  pages_needing_ocr: number;
  extraction_error: string | null;
  uploaded_at: string;
}

interface ExtractedPage {
  id: string;
  page_number: number;
  extracted_text: string;
  character_count: number;
  extraction_method: 'pdfjs_text_layer' | 'ocr' | 'gemini_vision' | 'none';
  extraction_status: 'text_extracted' | 'needs_ocr' | 'failed';
}

const STATUS_LABELS: Record<CauseListDocument['status'], string> = {
  uploaded: 'Uploaded',
  queued: 'Queued',
  processing: 'Processing',
  needs_review: 'Needs review',
  completed: 'Completed',
  failed: 'Failed',
};

const STATUS_STYLES: Record<CauseListDocument['status'], string> = {
  uploaded: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400',
  queued: 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400',
  processing: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400',
  needs_review: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400',
  completed: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400',
  failed: 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-400',
};

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function PdfArchive() {
  const [documents, setDocuments] = useState<CauseListDocument[]>([]);
  const [query, setQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pageRows, setPageRows] = useState<ExtractedPage[]>([]);
  const [pageLoading, setPageLoading] = useState(false);

  const loadDocuments = useCallback(async () => {
    if (!supabase) {
      setError('Database connection is not configured.');
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error: loadError } = await supabase
      .from('cause_list_documents')
      .select('id, original_filename, storage_path, file_size_bytes, page_count, advocate_abbreviation_id, advocate_abbreviation, status, extraction_status, pages_processed, pages_needing_ocr, extraction_error, uploaded_at')
      .order('uploaded_at', { ascending: false });
    if (loadError) setError(loadError.message);
    else {
      setDocuments((data ?? []) as CauseListDocument[]);
      setError('');
    }
    setLoading(false);
  }, []);

  useEffect(() => { void loadDocuments(); }, [loadDocuments]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((document) => {
      const matchesName = !q || document.original_filename.toLowerCase().includes(q) || (document.advocate_abbreviation ?? '').toLowerCase().includes(q);
      const uploadedDate = new Date(document.uploaded_at).toLocaleDateString('en-CA');
      return matchesName && (!dateFilter || uploadedDate === dateFilter);
    });
  }, [documents, query, dateFilter]);

  async function downloadDocument(document: CauseListDocument) {
    if (!supabase) return;
    setBusyId(document.id);
    setError('');
    const { data, error: signedError } = await supabase.storage.from('cause-lists').createSignedUrl(document.storage_path, 60);
    if (signedError) setError(signedError.message);
    else if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    setBusyId(null);
  }

  async function extractDocument(document: CauseListDocument) {
    if (!supabase) return;
    setBusyId(document.id);
    setError('');
    setExpandedId(document.id);
    setPageRows([]);
    try {
      const { data: userResult, error: userError } = await supabase.auth.getUser();
      if (userError || !userResult.user) throw new Error('Your login session could not be verified. Sign in again.');

      await supabase.from('cause_list_documents').update({
        status: 'processing',
        extraction_status: 'processing',
        extraction_error: null,
        pages_processed: 0,
        pages_needing_ocr: 0,
      }).eq('id', document.id);

      const { data: blob, error: downloadError } = await supabase.storage.from('cause-lists').download(document.storage_path);
      if (downloadError || !blob) throw new Error(downloadError?.message ?? 'Could not download the private PDF.');

      const bytes = new Uint8Array(await blob.arrayBuffer());
      const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
      const totalPages = pdf.numPages;
      let abbreviation = document.advocate_abbreviation ?? '';
      let abbreviationFullName = '';
      if (document.advocate_abbreviation_id) {
        const { data: advocateRow } = await supabase.from('advocate_abbreviations').select('abbreviation, full_name').eq('id', document.advocate_abbreviation_id).maybeSingle();
        if (advocateRow) { abbreviation = advocateRow.abbreviation; abbreviationFullName = advocateRow.full_name; }
      }
      if (!abbreviation.trim()) throw new Error('No saved advocate abbreviation is linked to this PDF.');
      if (!Number.isInteger(totalPages) || totalPages < 1) throw new Error('The PDF has no readable pages.');

      const { error: countError } = await supabase.from('cause_list_documents').update({ page_count: totalPages }).eq('id', document.id);
      if (countError) throw countError;

      const extracted: ExtractedPage[] = [];
      let failedPages = 0;
      let ocrPages = 0;
      let ocrCompleted = 0;
      let candidateCount = 0;
      let ocrWorker: Awaited<ReturnType<typeof createWorker>> | null = null;
      await supabase.from('cause_list_case_candidates').delete().eq('document_id', document.id);

      for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
        let pageRecord: Omit<ExtractedPage, 'id'>;
        try {
          const page = await pdf.getPage(pageNumber);
          const textContent = await page.getTextContent();
          // Keep PDF coordinates and reconstruct visual lines instead of
          // flattening every column into one long string.
          const positionedItems = textContent.items
            .filter((item): item is import('pdfjs-dist/types/src/display/api').TextItem => 'str' in item && Boolean(item.str.trim()))
            .map((item) => ({ text: item.str.trim(), x: item.transform[4], y: item.transform[5] }))
            .sort((a, b) => Math.abs(b.y - a.y) > 2.5 ? b.y - a.y : a.x - b.x);
          const lines: Array<{ y: number; items: typeof positionedItems }> = [];
          for (const item of positionedItems) {
            let line = lines.find((entry) => Math.abs(entry.y - item.y) <= 2.5);
            if (!line) { line = { y: item.y, items: [] }; lines.push(line); }
            line.items.push(item);
          }
          const layoutLines = lines
            .map((line) => line.items.sort((a, b) => a.x - b.x).map((item) => item.text).join('  '))
            .filter(Boolean);
          const text = layoutLines.join('\n').replace(/[ \t]+/g, ' ').trim();
          if (text.length === 0) {
            ocrPages += 1;
            if (!ocrWorker) ocrWorker = await createWorker('eng');
            const viewport = page.getViewport({ scale: 2 });
            const canvas = window.document.createElement('canvas');
            canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
            const context = canvas.getContext('2d');
            if (!context) throw new Error('Could not prepare page for OCR.');
            await page.render({ canvasContext: context, viewport }).promise;
            const result = await ocrWorker.recognize(canvas);
            const ocrText = (result.data.text ?? '').trim();
            canvas.width = 0; canvas.height = 0;
            if (ocrText.length > 0) {
              ocrCompleted += 1; ocrPages -= 1;
              pageRecord = { page_number: pageNumber, extracted_text: ocrText, character_count: ocrText.length, extraction_method: 'ocr', extraction_status: 'text_extracted' };
            } else {
              pageRecord = { page_number: pageNumber, extracted_text: '', character_count: 0, extraction_method: 'none', extraction_status: 'needs_ocr' };
            }
          } else {
            pageRecord = { page_number: pageNumber, extracted_text: text, character_count: text.length, extraction_method: 'pdfjs_text_layer', extraction_status: 'text_extracted' };
          }
        } catch (pageError) {
          failedPages += 1;
          pageRecord = {
            page_number: pageNumber,
            extracted_text: '',
            character_count: 0,
            extraction_method: 'none',
            extraction_status: 'failed',
          };
        }

        const { data: savedPage, error: saveError } = await supabase
          .from('cause_list_pages')
          .upsert({
            ...pageRecord,
            document_id: document.id,
            user_id: userResult.user.id,
          }, { onConflict: 'document_id,page_number' })
          .select('id, page_number, extracted_text, character_count, extraction_method, extraction_status')
          .single();

        if (saveError || !savedPage) throw new Error('Could not save page ' + pageNumber + ': ' + (saveError?.message ?? 'unknown database error'));
        extracted.push(savedPage as ExtractedPage);
        if (pageRecord.extraction_status === 'text_extracted' && pageRecord.extracted_text) {
          const regexSpecial = new Set(['.', '*', '+', '?', '^', '$', '{', '}', '(', ')', '|', '[', ']', String.fromCharCode(92)]);
          const safeAbbr = abbreviation.trim().split('').map((ch) => regexSpecial.has(ch) ? String.fromCharCode(92) + ch : ch).join('');
          const pattern = new RegExp('(^|[^A-Za-z0-9])' + safeAbbr + '(?=$|[^A-Za-z0-9])', 'i');
          const casePattern = /\b(?:WP|W\.?P\.?|PIL|CRA|CR|FA|SA|AO|RCS|SCS|LPA|COMAP|MCA|REV|ARB|IA|CA|CP|APL|APPL)[\s()./-]*[A-Z]{0,5}[\s/-]*\d{1,6}\s*(?:OF|\/)\s*\d{2,4}\b/gi;
          // One candidate per reconstructed visual line keeps the advocate hit tied to its row.
          const candidateLines = pageRecord.extracted_text.split(/\r?\n/).map((line) => line.trim()).filter((line) => pattern.test(line));
          for (const line of candidateLines) {
            const caseNumber = line.match(casePattern)?.[0] ?? null;
            const fullNameSeen = abbreviationFullName.length > 3 && line.toLowerCase().includes(abbreviationFullName.toLowerCase());
            const confidence = fullNameSeen && caseNumber ? 0.82 : caseNumber ? 0.68 : 0.45;
            const { error: candidateError } = await supabase.from('cause_list_case_candidates').insert({
              document_id: document.id, page_id: savedPage.id, user_id: userResult.user.id,
              advocate_abbreviation_id: document.advocate_abbreviation_id, advocate_abbreviation: abbreviation,
              case_number: caseNumber, advocate_text: abbreviationFullName || abbreviation,
              evidence_text: line, page_number: pageNumber, confidence,
              match_reason: 'Advocate abbreviation found on the same extracted visual line. Check the original PDF row and correct case details before approval.',
            });
            if (candidateError) throw new Error('Could not save page ' + pageNumber + ' match: ' + candidateError.message);
            candidateCount += 1;
          }
        }

        const { error: progressError } = await supabase.from('cause_list_documents').update({
          pages_processed: pageNumber,
          pages_needing_ocr: ocrPages,
        }).eq('id', document.id);
        if (progressError) throw new Error(`Page ${pageNumber} was extracted but progress could not be saved: ${progressError.message}`);
      }

      if (ocrWorker) await ocrWorker.terminate();
      await pdf.destroy();
      const incomplete = ocrPages > 0 || failedPages > 0;
      const extractionStatus = failedPages > 0 ? 'partial' : (ocrPages > 0 ? 'partial' : 'completed');
      const finalStatus = incomplete ? 'needs_review' : 'needs_review';
      const { error: finishError } = await supabase.from('cause_list_documents').update({
        status: finalStatus,
        extraction_status: extractionStatus,
        pages_processed: extracted.length,
        pages_needing_ocr: ocrPages,
        extraction_error: failedPages ? `${failedPages} page(s) could not be read; check the page list.` : null,
      }).eq('id', document.id);
      if (finishError) throw finishError;

      setPageRows(extracted);
      setMessageForDocument(document.id, 'All ' + totalPages + ' pages accounted for. OCR completed on ' + ocrCompleted + ' page(s); ' + ocrPages + ' still need OCR; ' + failedPages + ' failed. Found ' + candidateCount + ' advocate match candidate(s) for review.');
      await loadDocuments();
    } catch (caught) {
      const messageText = caught instanceof Error ? caught.message : 'PDF extraction failed.';
      setError(messageText);
      await supabase.from('cause_list_documents').update({
        status: 'failed',
        extraction_status: 'failed',
        extraction_error: messageText,
      }).eq('id', document.id);
      await loadDocuments();
    } finally {
      setBusyId(null);
    }
  }

  const [documentMessages, setDocumentMessages] = useState<Record<string, string>>({});
  function setMessageForDocument(id: string, message: string) {
    setDocumentMessages((current) => ({ ...current, [id]: message }));
  }

  async function aiScanDocument(document: CauseListDocument) {
    if (!supabase) return;
    setBusyId(document.id);
    setError('');
    setExpandedId(document.id);
    setPageRows([]);
    setMessageForDocument(document.id, 'Gemini is reading the PDF layout and checking advocate-linked case rows. This may take a little while.');
    try {
      const { data: pdfBlob, error: pdfError } = await supabase.storage.from('cause-lists').download(document.storage_path);
      if (pdfError || !pdfBlob) throw new Error(pdfError?.message ?? 'Could not read the private PDF to verify its page count.');
      const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await pdfBlob.arrayBuffer()) }).promise;
      const expectedPages = pdf.numPages;
      await pdf.destroy();
      const { data, error: scanError } = await supabase.functions.invoke('ai-scan-cause-list', {
        body: { documentId: document.id, expectedPages },
      });
      if (scanError) {
        let detail = scanError.message || 'AI scan failed.';
        try {
          const response = (scanError as unknown as { context?: Response }).context;
          if (response) {
            const payload = await response.clone().json();
            if (payload?.error) detail = payload.error;
          }
        } catch { /* keep the original function error */ }
        throw new Error(detail);
      }
      if (data?.error) throw new Error(data.error);
      setMessageForDocument(document.id, 'AI scan complete: ' + data.pagesProcessed + ' page(s) processed; Gemini identified ' + (data.modelCaseRows ?? 0) + ' case row(s), and ' + data.candidatesCreated + ' candidate(s) sent to Verification Queue. ' + (data.note ?? ''));
      const { data: pages, error: pagesError } = await supabase.from('cause_list_pages')
        .select('id, page_number, extracted_text, character_count, extraction_method, extraction_status')
        .eq('document_id', document.id).order('page_number');
      if (pagesError) throw pagesError;
      setPageRows((pages ?? []) as ExtractedPage[]);
      await loadDocuments();
    } catch (caught) {
      const messageText = caught instanceof Error ? caught.message : 'AI scan failed.';
      setError(messageText);
      setMessageForDocument(document.id, 'AI scan did not finish. You can retry or use Extract + match.');
      await loadDocuments();
    } finally {
      setBusyId(null);
    }
  }

  async function togglePages(document: CauseListDocument) {
    if (expandedId === document.id) {
      setExpandedId(null);
      setPageRows([]);
      return;
    }
    if (!supabase) return;
    setExpandedId(document.id);
    setPageLoading(true);
    const { data, error: pageError } = await supabase.from('cause_list_pages')
      .select('id, page_number, extracted_text, character_count, extraction_method, extraction_status')
      .eq('document_id', document.id)
      .order('page_number');
    if (pageError) setError(pageError.message);
    else setPageRows((data ?? []) as ExtractedPage[]);
    setPageLoading(false);
  }

  async function deleteDocument(document: CauseListDocument) {
    if (!supabase || !window.confirm(`Delete "${document.original_filename}" and all extracted page text? This cannot be undone.`)) return;
    setBusyId(document.id);
    setError('');
    const { error: storageError } = await supabase.storage.from('cause-lists').remove([document.storage_path]);
    if (storageError) {
      setError(storageError.message);
      setBusyId(null);
      return;
    }
    const { error: rowError } = await supabase.from('cause_list_documents').delete().eq('id', document.id);
    if (rowError) setError(`File deleted, but its archive record could not be removed: ${rowError.message}`);
    await loadDocuments();
    setBusyId(null);
  }

  return (
    <div className="space-y-6">
      <PageHeader title="PDF Archive" description="Private cause-list PDFs, page-level text extraction and processing status."
        actions={<button className="btn-secondary" onClick={() => void loadDocuments()} disabled={loading}><RefreshCw className="h-4 w-4" /> Refresh</button>} />

      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input type="search" className="input pl-9" placeholder="Search filename or advocate…" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search archive" />
        </div>
        <input type="date" className="input w-auto" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)} aria-label="Filter by upload date" />
        {dateFilter && <button className="btn-secondary" onClick={() => setDateFilter('')}>Clear date</button>}
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p>}
      {loading ? (
        <div className="card p-8 text-center text-sm text-neutral-500">Loading your private archive…</div>
      ) : filtered.length === 0 ? (
        <div className="card"><EmptyState icon={<FileArchive className="h-6 w-6" />} title={query || dateFilter ? 'No matching files' : 'No PDFs archived yet'} description={query || dateFilter ? 'No uploaded PDFs match your search or date filter.' : 'Upload a cause-list PDF to see it appear here.'} /></div>
      ) : (
        <div className="space-y-3">
          {filtered.map((document) => (
            <div key={document.id} className="card p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-500 dark:bg-red-950/50 dark:text-red-400"><FileText className="h-5 w-5" /></span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">{document.original_filename}</p>
                    <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                      {formatSize(Number(document.file_size_bytes))} · {document.advocate_abbreviation ? `Advocate: ${document.advocate_abbreviation} · ` : ''}{new Date(document.uploaded_at).toLocaleString()}
                      {document.page_count ? ` · ${document.pages_processed}/${document.page_count} pages accounted for` : ' · Page count pending'}
                    </p>
                    {document.extraction_status !== 'pending' && (
                      <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                        Extraction: {document.extraction_status} · {document.pages_needing_ocr} page(s) need OCR
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <Badge className={STATUS_STYLES[document.status]}>{STATUS_LABELS[document.status]}</Badge>
                  <button className="btn-primary px-2.5 py-1.5" onClick={() => void aiScanDocument(document)} disabled={busyId === document.id} title="Use Gemini to read the PDF layout and find advocate-linked case rows"><Sparkles className="h-4 w-4" />{busyId === document.id ? 'Processing…' : 'AI Scan PDF'}</button>
                  <button className="btn-secondary px-2.5 py-1.5" onClick={() => void extractDocument(document)} disabled={busyId === document.id} title="Fallback: extract selectable text and English OCR"><ScanText className="h-4 w-4" />Extract + match</button>
                  <button className="btn-secondary px-2.5 py-1.5" onClick={() => void togglePages(document)} title="View extracted page text">{expandedId === document.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}Pages</button>
                  <button className="btn-secondary px-2.5 py-1.5" onClick={() => void downloadDocument(document)} disabled={busyId === document.id} title="Create a short-lived private download link" aria-label="Download PDF"><Download className="h-4 w-4" /></button>
                  <button className="btn-secondary px-2.5 py-1.5 hover:text-red-600" onClick={() => void deleteDocument(document)} disabled={busyId === document.id} title="Delete PDF" aria-label="Delete PDF"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>

              {documentMessages[document.id] && <p role="status" className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800 dark:bg-blue-950/40 dark:text-blue-300">{documentMessages[document.id]}</p>}
              {document.extraction_error && <p className="mt-3 flex items-start gap-2 text-xs text-red-600 dark:text-red-400"><AlertTriangle className="h-4 w-4 shrink-0" />{document.extraction_error}</p>}

              {expandedId === document.id && (
                <div className="mt-4 space-y-3 border-t border-neutral-200 pt-4 dark:border-neutral-800">
                  <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">Page-by-page extraction</h3>
                  {pageLoading ? <p className="text-sm text-neutral-500">Loading extracted pages…</p> : pageRows.length === 0 ? (
                    <p className="text-sm text-neutral-500">No extracted page records yet. Select “Extract text” to process this PDF.</p>
                  ) : (
                    pageRows.map((page) => (
                      <div key={page.id} className="rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">Page {page.page_number} · {page.character_count} characters</p>
                          <Badge className={page.extraction_status === 'text_extracted' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400'}>{page.extraction_status === 'text_extracted' ? 'Text found' : page.extraction_status === 'needs_ocr' ? 'Needs OCR' : 'Failed'}</Badge>
                        </div>
                        {page.extracted_text ? <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-5 text-neutral-600 dark:text-neutral-400">{page.extracted_text.slice(0, 3000)}{page.extracted_text.length > 3000 ? '… [preview truncated]' : ''}</p> : <p className="mt-2 text-xs text-neutral-500">No selectable text was found on this page.</p>}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-neutral-500 dark:text-neutral-400">AI Scan PDF uses Gemini to interpret the PDF visually and create evidence-linked candidates. Extract + match remains available as a local fallback. AI results are suggestions only; candidates are not confirmed cases until reviewed.</p>
    </div>
  );
}
