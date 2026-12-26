import { useMemo, useState } from 'react';
import { Search, FileArchive, FileText, Download, Eye, Filter } from 'lucide-react';
import { PageHeader, EmptyState, DemoDataNotice, Badge, FeatureUnavailableNotice } from '../components/ui/Primitives';
import { SAMPLE_CAUSE_LISTS } from '../data/demoData';

const STATUS_STYLES: Record<string, string> = {
  Queued: 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400',
  Scanning: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400',
  'Awaiting Review': 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400',
  Completed: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400',
};

export default function PdfArchive() {
  const [query, setQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SAMPLE_CAUSE_LISTS.filter(
      (f) => (!q || f.filename.toLowerCase().includes(q)) && (!dateFilter || f.uploadedAt === dateFilter)
    );
  }, [query, dateFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="PDF Archive"
        description="Every cause list PDF you have uploaded, with its processing status."
      />
      <DemoDataNotice />

      {/* Controls */}
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            className="input pl-9"
            placeholder="Search by filename..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search archive"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 shrink-0 text-neutral-400" />
          <input
            type="date"
            className="input w-auto"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter by upload date"
          />
          {dateFilter && (
            <button className="btn-secondary" onClick={() => setDateFilter('')}>
              Clear
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<FileArchive className="h-6 w-6" />}
            title={query || dateFilter ? 'No matching files' : 'No PDFs archived yet'}
            description={
              query || dateFilter
                ? 'No archived files match your search or date filter.'
                : 'Files you upload on the Upload Cause List page will be archived here with their processing status.'
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((f) => (
            <div
              key={f.id}
              className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-500 dark:bg-red-950/50 dark:text-red-400">
                  <FileText className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
                    {f.filename}
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Sample entry - uploaded {f.uploadedAt}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 sm:justify-end">
                <Badge className={STATUS_STYLES[f.status]}>{f.status} (placeholder)</Badge>
                <button
                  className="btn-secondary px-2.5 py-1.5"
                  disabled
                  title="Preview is not available in this phase"
                  aria-label="Preview file"
                >
                  <Eye className="h-4 w-4" />
                </button>
                <button
                  className="btn-secondary px-2.5 py-1.5"
                  disabled
                  title="Download is not available in this phase"
                  aria-label="Download file"
                >
                  <Download className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
          <FeatureUnavailableNotice>
            File storage, preview and download will be enabled once the backend is connected.
          </FeatureUnavailableNotice>
        </div>
      )}
    </div>
  );
}
