import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Filter, FolderOpen, RefreshCw } from 'lucide-react';
import { PageHeader, EmptyState, Badge } from '../components/ui/Primitives';
import { supabase } from '../lib/supabase';

interface CaseRow {
  id: string; case_number: string; petitioner: string | null; respondent: string | null;
  advocate_abbreviation: string; case_status: 'unverified' | 'pending' | 'disposed' | 'unknown';
  last_seen_at: string;
}
const STATUS_OPTIONS = ['All statuses', 'unverified', 'pending', 'disposed', 'unknown'] as const;
const STATUS_STYLES: Record<string, string> = {
  unverified: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  pending: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300',
  disposed: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  unknown: 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400',
};
export default function MyCases() {
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<string>(STATUS_OPTIONS[0]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const loadCases = useCallback(async () => {
    if (!supabase) { setError('Database connection is not configured.'); setLoading(false); return; }
    setLoading(true);
    const { data, error: loadError } = await supabase.from('cases')
      .select('id, case_number, petitioner, respondent, advocate_abbreviation, case_status, last_seen_at')
      .order('last_seen_at', { ascending: false });
    if (loadError) setError(loadError.message);
    else { setCases((data ?? []) as CaseRow[]); setError(''); }
    setLoading(false);
  }, []);
  useEffect(() => { void loadCases(); }, [loadCases]);
  const filtered = useMemo(() => cases.filter((item) => {
    const q = query.trim().toLowerCase();
    const matches = !q || [item.case_number, item.petitioner ?? '', item.respondent ?? '', item.advocate_abbreviation].some((v) => v.toLowerCase().includes(q));
    return matches && (status === STATUS_OPTIONS[0] || item.case_status === status);
  }), [cases, query, status]);
  return <div className="space-y-6">
    <PageHeader title="My Cases" description="Your verified case register, with the source appearance date and current verification state."
      actions={<button className="btn-secondary" onClick={() => void loadCases()} disabled={loading}><RefreshCw className="h-4 w-4" /> Refresh</button>} />
    {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p>}
    <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
        <input type="search" className="input pl-9" placeholder="Search case number, party or advocate…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search cases" /></div>
      <div className="flex items-center gap-2"><Filter className="h-4 w-4 text-neutral-400" /><select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">{STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s === 'All statuses' ? s : s[0].toUpperCase() + s.slice(1)}</option>)}</select></div>
    </div>
    {loading ? <div className="card p-8 text-center text-sm text-neutral-500">Loading your cases…</div> :
      filtered.length === 0 ? <div className="card"><EmptyState icon={<FolderOpen className="h-6 w-6" />} title="No cases found" description={cases.length ? 'No cases match your search or filter.' : 'Approved cases from the Verification Queue will appear here.'} /></div> :
      <div className="card overflow-hidden"><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm">
        <thead className="border-b border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-800/50"><tr>
          <th className="table-head px-5 py-3">Case Number</th><th className="table-head px-5 py-3">Petitioner</th><th className="table-head px-5 py-3">Respondent</th><th className="table-head px-5 py-3">Advocate</th><th className="table-head px-5 py-3">Last Seen</th><th className="table-head px-5 py-3">Status</th>
        </tr></thead><tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">{filtered.map((item) => <tr key={item.id}>
          <td className="px-5 py-3.5 font-medium">{item.case_number}</td><td className="px-5 py-3.5">{item.petitioner || '—'}</td><td className="px-5 py-3.5">{item.respondent || '—'}</td><td className="px-5 py-3.5">{item.advocate_abbreviation}</td><td className="px-5 py-3.5">{new Date(item.last_seen_at).toLocaleDateString()}</td>
          <td className="px-5 py-3.5"><Badge className={STATUS_STYLES[item.case_status]}>{item.case_status}</Badge></td>
        </tr>)}</tbody></table></div><div className="border-t border-neutral-200 px-5 py-3 text-xs text-neutral-500">Showing {filtered.length} of {cases.length} saved cases. Court status is not yet connected to an official source.</div></div>}
  </div>;
}
