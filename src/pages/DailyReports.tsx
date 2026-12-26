import { useState } from 'react';
import { FileText, Download, CalendarDays } from 'lucide-react';
import { PageHeader, EmptyState, DemoDataNotice, FeatureUnavailableNotice } from '../components/ui/Primitives';

const SAMPLE_HISTORY = [
  { id: 'demo-rpt-1', label: 'Today (sample)', detail: 'No report generated yet' },
  { id: 'demo-rpt-2', label: 'Yesterday (sample)', detail: 'No report generated yet' },
  { id: 'demo-rpt-3', label: '2 days ago (sample)', detail: 'No report generated yet' },
];

function toInputDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export default function DailyReports() {
  const [date, setDate] = useState(toInputDate(new Date()));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily Reports"
        description="A daily summary of hearings, listings and updates for your cases."
      />
      <DemoDataNotice />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Date selector + report preview */}
        <div className="card space-y-5 p-5 lg:col-span-2">
          <div>
            <label htmlFor="report-date" className="mb-1.5 block text-sm font-medium text-neutral-700 dark:text-neutral-300">
              Report date
            </label>
            <input
              id="report-date"
              type="date"
              className="input sm:max-w-xs"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div className="rounded-lg border border-neutral-200 p-5 dark:border-neutral-800">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                Report for {date}
              </h3>
              <span className="badge bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">
                Preview only
              </span>
            </div>
            <div className="mt-4">
              <EmptyState
                icon={<CalendarDays className="h-6 w-6" />}
                title="No report exists for this date"
                description="Daily reports will be generated automatically once the backend processes your cause lists and hearings."
              />
            </div>
          </div>

          <div>
            <FeatureUnavailableNotice>
              Report generation and downloads are not implemented in this frontend-only phase.
            </FeatureUnavailableNotice>
            <button className="btn-primary mt-4" disabled title="Reports are not generated yet">
              <Download className="h-4 w-4" /> Download Report
            </button>
          </div>
        </div>

        {/* History */}
        <div className="card">
          <div className="border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              Report History
            </h2>
          </div>
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {SAMPLE_HISTORY.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <FileText className="h-5 w-5 shrink-0 text-neutral-400" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
                      {r.label}
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">{r.detail}</p>
                  </div>
                </div>
                <button
                  className="btn-secondary shrink-0 px-2.5 py-1.5"
                  disabled
                  title="Download is unavailable until real reports exist"
                  aria-label={`Download ${r.label}`}
                >
                  <Download className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <div className="border-t border-neutral-200 px-5 py-3 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
            History entries are samples for layout only.
          </div>
        </div>
      </div>
    </div>
  );
}
