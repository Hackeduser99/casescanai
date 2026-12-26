import { useMemo, useState } from 'react';
import { Search, Filter, FolderOpen, Plus } from 'lucide-react';
import { PageHeader, EmptyState, DemoDataNotice, Badge } from '../components/ui/Primitives';
import { SAMPLE_CASES, CASE_STATUS_STYLES, type CaseRecord } from '../data/demoData';

const STATUS_OPTIONS = ['All statuses', 'Pending', 'Admitted', 'Disposed', 'Listed for Hearing', 'Reserved for Orders'] as const;
const ADVOCATE_OPTIONS = ['All advocates', 'A. Kumar', 'R. Sharma'] as const;

export default function MyCases() {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<string>(STATUS_OPTIONS[0]);
  const [advocate, setAdvocate] = useState<string>(ADVOCATE_OPTIONS[0]);

  const filtered: CaseRecord[] = useMemo(() => {
    return SAMPLE_CASES.filter((c) => {
      const q = query.trim().toLowerCase();
      const matchesQuery =
        !q ||
        c.caseNumber.toLowerCase().includes(q) ||
        c.petitioner.toLowerCase().includes(q) ||
        c.respondent.toLowerCase().includes(q) ||
        c.advocate.toLowerCase().includes(q);
      const matchesStatus = status === STATUS_OPTIONS[0] || c.status === status;
      const matchesAdvocate = advocate === ADVOCATE_OPTIONS[0] || c.advocate === advocate;
      return matchesQuery && matchesStatus && matchesAdvocate;
    });
  }, [query, status, advocate]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Cases"
        description="Search and manage the cases assigned to you."
        actions={
          <button className="btn-primary" disabled title="Adding cases requires a backend">
            <Plus className="h-4 w-4" /> Add Case
          </button>
        }
      />
      <DemoDataNotice />

      {/* Controls */}
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            className="input pl-9"
            placeholder="Search by case number, party or advocate..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search cases"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 shrink-0 text-neutral-400" />
          <select
            className="input w-auto min-w-0 flex-1 sm:flex-none"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Filter by status"
          >
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            className="input w-auto min-w-0 flex-1 sm:flex-none"
            value={advocate}
            onChange={(e) => setAdvocate(e.target.value)}
            aria-label="Filter by advocate"
          >
            {ADVOCATE_OPTIONS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<FolderOpen className="h-6 w-6" />}
            title="No cases found"
            description={
              query || status !== STATUS_OPTIONS[0] || advocate !== ADVOCATE_OPTIONS[0]
                ? 'No cases match your search or filters. Try clearing them.'
                : 'Your case list is empty. Cases will appear here once they are added or extracted from cause lists.'
            }
            action={
              (query || status !== STATUS_OPTIONS[0] || advocate !== ADVOCATE_OPTIONS[0]) && (
                <button
                  className="btn-secondary"
                  onClick={() => {
                    setQuery('');
                    setStatus(STATUS_OPTIONS[0]);
                    setAdvocate(ADVOCATE_OPTIONS[0]);
                  }}
                >
                  Clear filters
                </button>
              )
            }
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="border-b border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-800/50">
                <tr>
                  <th className="table-head px-5 py-3">Case Number</th>
                  <th className="table-head px-5 py-3">Petitioner</th>
                  <th className="table-head px-5 py-3">Respondent</th>
                  <th className="table-head px-5 py-3">Advocate</th>
                  <th className="table-head px-5 py-3">Next Hearing</th>
                  <th className="table-head px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {filtered.map((c) => (
                  <tr key={c.id} className="transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
                    <td className="px-5 py-3.5 font-medium text-neutral-900 dark:text-neutral-100">
                      {c.caseNumber}
                    </td>
                    <td className="px-5 py-3.5 text-neutral-700 dark:text-neutral-300">{c.petitioner}</td>
                    <td className="px-5 py-3.5 text-neutral-700 dark:text-neutral-300">{c.respondent}</td>
                    <td className="px-5 py-3.5 text-neutral-700 dark:text-neutral-300">{c.advocate}</td>
                    <td className="px-5 py-3.5 text-neutral-500 dark:text-neutral-400">
                      {c.nextHearing ?? 'Not scheduled'}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge className={CASE_STATUS_STYLES[c.status]}>{c.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-neutral-200 px-5 py-3 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
            Showing {filtered.length} of {SAMPLE_CASES.length} sample cases (demo data)
          </div>
        </div>
      )}
    </div>
  );
}
