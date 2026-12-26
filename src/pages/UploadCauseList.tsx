import { useCallback, useRef, useState } from 'react';
import { UploadCloud, FileText, Trash2, Info } from 'lucide-react';
import { PageHeader, FeatureUnavailableNotice } from '../components/ui/Primitives';

interface SelectedFile {
  file: File;
}

const ADVOCATES = ['A. Kumar', 'R. Sharma'];

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function UploadCauseList() {
  const [selected, setSelected] = useState<SelectedFile | null>(null);
  const [advocate, setAdvocate] = useState(ADVOCATES[0]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const acceptFile = useCallback((file: File | undefined) => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) return;
    setSelected({ file });
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      acceptFile(e.dataTransfer.files[0]);
    },
    [acceptFile]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Upload Cause List"
        description="Upload a court cause list PDF to have its hearings extracted and tracked."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Dropzone */}
        <div className="space-y-4 lg:col-span-2">
          <div
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors ${
              dragging
                ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
                : 'border-neutral-300 bg-white hover:border-blue-400 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:hover:border-blue-500 dark:hover:bg-neutral-800/50'
            }`}
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <UploadCloud className="h-7 w-7" />
            </span>
            <p className="mt-4 text-sm font-medium text-neutral-900 dark:text-neutral-100">
              Drag and drop your PDF here
            </p>
            <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
              or{' '}
              <span className="font-medium text-blue-600 dark:text-blue-400">
                browse your files
              </span>
            </p>
            <p className="mt-3 text-xs text-neutral-400 dark:text-neutral-500">
              PDF files only, up to 25 MB
            </p>
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                acceptFile(e.target.files?.[0]);
                e.target.value = '';
              }}
              aria-label="Choose PDF file"
            />
          </div>

          {selected && (
            <div className="card flex items-center justify-between p-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-500 dark:bg-red-950/50 dark:text-red-400">
                  <FileText className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
                    {selected.file.name}
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {formatSize(selected.file.size)} - PDF
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="btn-secondary shrink-0 px-2.5 py-1.5"
                aria-label="Remove selected file"
              >
                <Trash2 className="h-4 w-4" />
                <span className="hidden sm:inline">Remove</span>
              </button>
            </div>
          )}
        </div>

        {/* Options */}
        <div className="space-y-4">
          <div className="card p-5">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              Advocate abbreviation
            </h2>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Choose which advocate this cause list belongs to.
            </p>
            <div className="mt-4 space-y-2">
              {ADVOCATES.map((a) => (
                <label
                  key={a}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors ${
                    advocate === a
                      ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-300'
                      : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800/60'
                  }`}
                >
                  <input
                    type="radio"
                    name="advocate"
                    value={a}
                    checked={advocate === a}
                    onChange={() => setAdvocate(a)}
                    className="h-4 w-4 accent-blue-600"
                  />
                  {a}
                </label>
              ))}
              <p className="pt-1 text-xs text-neutral-500 dark:text-neutral-400">
                Manage abbreviations on the{' '}
                <a href="/abbreviations" className="text-blue-600 hover:underline dark:text-blue-400">
                  Abbreviations
                </a>{' '}
                page.
              </p>
            </div>
          </div>

          <div className="card p-5">
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                PDF processing is not available in this frontend-only phase. Uploading will not
                scan, extract or store anything yet.
              </p>
            </div>
            <FeatureUnavailableNotice className="mt-4" />
            <button
              className="btn-primary mt-4 w-full"
              disabled={!selected}
              title={selected ? 'Processing is not available in this phase' : 'Select a PDF first'}
            >
              <UploadCloud className="h-4 w-4" /> Upload &amp; Process
            </button>
            {selected && (
              <p className="mt-2 text-center text-xs text-neutral-500 dark:text-neutral-400">
                Button stays disabled because processing is not implemented yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
