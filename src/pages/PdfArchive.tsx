import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, FileArchive, FileText, Download, Trash2, RefreshCw, ScanText, ChevronDown, ChevronUp, AlertTriangle } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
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
  extraction_method: 'pdfjs_text_layer' | 'ocr' | 'none';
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
      .select('id, original_filename, storage_path, file_size_bytes, page_count, advocate_abbreviation, status, extraction_status, pages_processed, pages_needing_ocr, extraction_error, uploaded_at')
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
      if (!Number.isInteger(totalPages) || totalPages < 1) throw new Error('The PDF has no readable pages.');

      const { error: countError } = await supabase.from('cause_list_documents').update({ page_count: totalPages }).eq('id', document.id);
      if (countError) throw countError;

      const extracted: ExtractedPage[] = [];
      let failedPages = 0;
      let ocrPages = 0;

      for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
        let pageRecord: Omit<ExtractedPage, 'id'>;
        try {
          const page = await pdf.getPage(pageNumber);
          const textContent = await page.getTextContent();
          const text = textContent.items
            .map((item) => ('str' in item ? item.str : ''))
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (text.length === 0) {
            ocrPages += 1;
            pageRecord = {
              page_number: pageNumber,
              extracted_text: '',
              character_count: 0,
              extraction_method: 'none',
              extraction_status: 'needs_ocr',
            };
          } else {
            pageRecord = {
              page_number: pageNumber,
              extracted_text: text,
              character_count: text.length,
              extraction_method: 'pdfjs_text_layer',
              extraction_status: 'text_extracted',
            };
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

        if (saveError || !savedPage) throw new Error(`Could not save page ${pageNumber}: ${saveError?.message ?? 'unknown database error'}`);
        extracted.push(savedPage as ExtractedPage);

        const { error: progressError } = await supabase.from('cause_list_documents').update({
          pages_processed: pageNumber,
          pages_needing_ocr: ocrPages,
        }).eq('id', document.id);
        if (progressError) throw new Error(`Page ${pageNumber} was extracted but progress could not be saved: ${progressError.message}`);
      }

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
      setMessageForDocument(document.id, incomplete
        ? `All ${totalPages} pages were accounted for. ${ocrPages} page(s) need OCR and ${failedPages} page(s) failed text extraction.`
        : `Text extracted from all ${totalPages} pages. Review extracted text before case matching.`);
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
                  <button className="btn-secondary px-2.5 py-1.5" onClick={() => void extractDocument(document)} disabled={busyId === document.id} title="Extract text from every PDF page"><ScanText className="h-4 w-4" />{busyId === document.id ? 'Extracting…' : 'Extract text'}</button>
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
      <p className="text-xs text-neutral-500 dark:text-neutral-400">Text extraction runs in your browser and saves page-level results to your private account. Image-only pages are marked “Needs OCR”; no page is silently skipped. This stage does not yet identify cases or verify court data.</p>
    </div>
  );
}
