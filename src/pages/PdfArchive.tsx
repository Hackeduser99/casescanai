import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, FileArchive, FileText, Download, Trash2, RefreshCw } from 'lucide-react';
import { PageHeader, EmptyState, Badge } from '../components/ui/Primitives';
import { supabase } from '../lib/supabase';

interface CauseListDocument {
  id: string;
  original_filename: string;
  storage_path: string;
  file_size_bytes: number;
  page_count: number | null;
  advocate_abbreviation: string | null;
  status: 'uploaded' | 'queued' | 'processing' | 'needs_review' | 'completed' | 'failed';
  uploaded_at: string;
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

  const loadDocuments = useCallback(async () => {
    if (!supabase) {
      setError('Database connection is not configured.');
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error: loadError } = await supabase
      .from('cause_list_documents')
      .select('id, original_filename, storage_path, file_size_bytes, page_count, advocate_abbreviation, status, uploaded_at')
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

  async function deleteDocument(document: CauseListDocument) {
    if (!supabase || !window.confirm(`Delete "${document.original_filename}" from your archive? This cannot be undone.`)) return;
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
      <PageHeader title="PDF Archive" description="Your privately stored cause-list PDFs and their processing status."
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
            <div key={document.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-500 dark:bg-red-950/50 dark:text-red-400"><FileText className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">{document.original_filename}</p>
                  <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                    {formatSize(Number(document.file_size_bytes))} · {document.advocate_abbreviation ? `Advocate: ${document.advocate_abbreviation} · ` : ''}{new Date(document.uploaded_at).toLocaleString()}
                    {document.page_count ? ` · ${document.page_count} pages` : ' · Page count pending'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 sm:justify-end">
                <Badge className={STATUS_STYLES[document.status]}>{STATUS_LABELS[document.status]}</Badge>
                <button className="btn-secondary px-2.5 py-1.5" onClick={() => void downloadDocument(document)} disabled={busyId === document.id} title="Create a short-lived private download link" aria-label="Download PDF"><Download className="h-4 w-4" /></button>
                <button className="btn-secondary px-2.5 py-1.5 hover:text-red-600" onClick={() => void deleteDocument(document)} disabled={busyId === document.id} title="Delete PDF" aria-label="Delete PDF"><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-neutral-500 dark:text-neutral-400">Files remain private. Download links expire after 60 seconds. Status “Uploaded” means saved successfully; extraction has not run yet.</p>
    </div>
  );
}
