import { useCallback, useEffect, useRef, useState } from 'react';
import { UploadCloud, FileText, Trash2, Info, CheckCircle2 } from 'lucide-react';
import { PageHeader } from '../components/ui/Primitives';
import { supabase } from '../lib/supabase';

interface AdvocateOption {
  id: string;
  abbreviation: string;
  full_name: string;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function UploadCauseList() {
  const [selected, setSelected] = useState<File | null>(null);
  const [advocates, setAdvocates] = useState<AdvocateOption[]>([]);
  const [advocateId, setAdvocateId] = useState('');
  const [dragging, setDragging] = useState(false);
  const [loadingAdvocates, setLoadingAdvocates] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    async function loadAdvocates() {
      if (!supabase) {
        setError('Database connection is not configured.');
        setLoadingAdvocates(false);
        return;
      }
      const { data, error: loadError } = await supabase
        .from('advocate_abbreviations')
        .select('id, abbreviation, full_name')
        .order('abbreviation');
      if (!active) return;
      if (loadError) setError(loadError.message);
      else {
        const options = data ?? [];
        setAdvocates(options);
        if (options.length) setAdvocateId(options[0].id);
      }
      setLoadingAdvocates(false);
    }
    void loadAdvocates();
    return () => { active = false; };
  }, []);

  const acceptFile = useCallback((file: File | undefined) => {
    setError('');
    setMessage('');
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setError('Only PDF files are accepted.');
      return;
    }
    if (file.size <= 0 || file.size > 25 * 1024 * 1024) {
      setError('The PDF must be between 1 byte and 25 MB.');
      return;
    }
    setSelected(file);
  }, []);

  const onDrop = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    setDragging(false);
    acceptFile(event.dataTransfer.files[0]);
  }, [acceptFile]);

  async function uploadFile() {
    if (!supabase || !selected || !advocateId) return;
    setUploading(true);
    setError('');
    setMessage('');
    let storagePath = '';
    try {
      const header = new Uint8Array(await selected.slice(0, 5).arrayBuffer());
      const signature = new TextDecoder().decode(header);
      if (signature !== '%PDF-') {
        throw new Error('This file does not have a valid PDF signature. Please choose a genuine PDF.');
      }

      const { data: userResult, error: userError } = await supabase.auth.getUser();
      if (userError || !userResult.user) throw new Error('Your login session could not be verified. Please sign in again.');

      const advocate = advocates.find((item) => item.id === advocateId);
      if (!advocate) throw new Error('Choose a saved advocate abbreviation first.');

      const safeName = selected.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-120);
      storagePath = `${userResult.user.id}/${crypto.randomUUID()}-${safeName}`;

      const { error: storageError } = await supabase.storage
        .from('cause-lists')
        .upload(storagePath, selected, {
          contentType: 'application/pdf',
          cacheControl: '3600',
          upsert: false,
        });
      if (storageError) throw storageError;

      const { error: recordError } = await supabase.from('cause_list_documents').insert({
        user_id: userResult.user.id,
        original_filename: selected.name,
        storage_path: storagePath,
        file_size_bytes: selected.size,
        mime_type: 'application/pdf',
        advocate_abbreviation_id: advocate.id,
        advocate_abbreviation: advocate.abbreviation,
        status: 'uploaded',
      });

      if (recordError) {
        await supabase.storage.from('cause-lists').remove([storagePath]);
        storagePath = '';
        throw recordError;
      }

      setMessage('PDF securely uploaded and added to your archive. Next, open PDF Archive and select Extract + match to run text extraction, English OCR and advocate matching.');
      setSelected(null);
      if (inputRef.current) inputRef.current.value = '';
    } catch (caught) {
      const messageText = caught instanceof Error ? caught.message : 'Upload failed. Please try again.';
      setError(messageText);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Upload Cause List"
        description="Upload a court cause-list PDF to your private workspace."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors ${dragging
              ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
              : 'border-neutral-300 bg-white hover:border-blue-400 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:hover:border-blue-500 dark:hover:bg-neutral-800/50'}`}
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <UploadCloud className="h-7 w-7" />
            </span>
            <p className="mt-4 text-sm font-medium text-neutral-900 dark:text-neutral-100">Drag and drop your PDF here</p>
            <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">or <span className="font-medium text-blue-600 dark:text-blue-400">browse your files</span></p>
            <p className="mt-3 text-xs text-neutral-400 dark:text-neutral-500">PDF only · Up to 25 MB · Private storage</p>
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(event) => { acceptFile(event.target.files?.[0]); event.target.value = ''; }}
              aria-label="Choose PDF file"
            />
          </div>

          {selected && (
            <div className="card flex items-center justify-between gap-3 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-500 dark:bg-red-950/50 dark:text-red-400"><FileText className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">{selected.name}</p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">{formatSize(selected.size)} · PDF</p>
                </div>
              </div>
              <button onClick={() => setSelected(null)} disabled={uploading} className="btn-secondary shrink-0 px-2.5 py-1.5" aria-label="Remove selected file"><Trash2 className="h-4 w-4" /><span className="hidden sm:inline">Remove</span></button>
            </div>
          )}
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p>}
          {message && <p role="status" className="flex items-start gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{message}</p>}
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">Advocate abbreviation</h2>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">Choose the advocate to track in this cause list.</p>
            {loadingAdvocates ? (
              <p className="mt-4 text-sm text-neutral-500">Loading your saved abbreviations…</p>
            ) : advocates.length === 0 ? (
              <div className="mt-4 space-y-2">
                <p className="text-sm text-amber-700 dark:text-amber-300">Add an advocate abbreviation before uploading.</p>
                <a href="/abbreviations" className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">Go to Abbreviations</a>
              </div>
            ) : (
              <select className="input mt-4 w-full" value={advocateId} onChange={(event) => setAdvocateId(event.target.value)}>
                {advocates.map((item) => <option key={item.id} value={item.id}>{item.abbreviation} — {item.full_name}</option>)}
              </select>
            )}
            <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400">Manage entries on the <a href="/abbreviations" className="text-blue-600 hover:underline dark:text-blue-400">Abbreviations</a> page.</p>
          </div>

          <div className="card p-5">
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
              <p className="text-xs text-neutral-600 dark:text-neutral-400">Your PDF is stored in a private bucket. Only your signed-in account can list or download files in its folder.</p>
            </div>
            <button className="btn-primary mt-4 w-full justify-center" onClick={() => void uploadFile()} disabled={!selected || !advocateId || uploading || loadingAdvocates}>
              <UploadCloud className="h-4 w-4" />{uploading ? 'Uploading securely…' : 'Upload PDF'}
            </button>
            <p className="mt-2 text-center text-xs text-neutral-500 dark:text-neutral-400">Upload is live. Extraction, English OCR and advocate matching run from PDF Archive.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
