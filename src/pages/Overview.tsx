import { Link } from 'react-router-dom';
import {
  FolderOpen,
  CalendarDays,
  ShieldCheck,
  FileStack,
  Upload,
  Plus,
  FileText,
  Clock,
  ArrowRight,
  Inbox,
} from 'lucide-react';
import { PageHeader, EmptyState, DemoDataNotice } from '../components/ui/Primitives';
import { SAMPLE_CAUSE_LISTS } from '../data/demoData';

const STATS = [
  { label: 'Total Cases', value: '0', icon: FolderOpen, to: '/cases' },
  { label: 'Upcoming Hearings', value: '0', icon: CalendarDays, to: '/calendar' },
  { label: 'Pending Verification', value: '0', icon: ShieldCheck, to: '/verification' },
  { label: 'Cause Lists Processed', value: '0', icon: FileStack, to: '/archive' },
];

const QUICK_ACTIONS = [
  { label: 'Upload Cause List', description: 'Send a court PDF for scanning', icon: Upload, to: '/upload' },
  { label: 'Browse My Cases', description: 'Search and filter your matters', icon: FolderOpen, to: '/cases' },
  { label: 'Review Verifications', description: 'Confirm extracted case details', icon: ShieldCheck, to: '/verification' },
  { label: 'Add Abbreviation', description: 'Map advocate short codes', icon: FileText, to: '/abbreviations' },
];

export default function Overview() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="A summary of your case activity. Nothing is tracked yet - connect a backend to begin."
      />
      <DemoDataNotice />

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STATS.map(({ label, value, icon: Icon, to }) => (
          <Link key={label} to={to} className="card group p-5 transition-shadow hover:shadow-md">
            <div className="flex items-center justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                <Icon className="h-5 w-5" />
              </span>
              <ArrowRight className="h-4 w-4 text-neutral-300 transition-transform group-hover:translate-x-0.5 dark:text-neutral-600" />
            </div>
            <p className="mt-4 text-3xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
              {value}
            </p>
            <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{label}</p>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Upcoming Hearings */}
        <section className="card xl:col-span-2">
          <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              Upcoming Hearings
            </h2>
            <Link
              to="/calendar"
              className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              View calendar
            </Link>
          </div>
          <EmptyState
            icon={<CalendarDays className="h-6 w-6" />}
            title="No hearings scheduled"
            description="Once cause lists are uploaded and processed, upcoming hearing dates for your cases will appear here."
          />
        </section>

        {/* Quick Actions */}
        <section className="card p-5">
          <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            Quick Actions
          </h2>
          <div className="mt-4 space-y-2">
            {QUICK_ACTIONS.map(({ label, description, icon: Icon, to }) => (
              <Link
                key={label}
                to={to}
                className="flex items-center gap-3 rounded-lg border border-transparent px-3 py-2.5 transition-colors hover:border-neutral-200 hover:bg-neutral-50 dark:hover:border-neutral-800 dark:hover:bg-neutral-800/60"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                  <Icon className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-medium text-neutral-900 dark:text-neutral-100">
                    {label}
                  </span>
                  <span className="block text-xs text-neutral-500 dark:text-neutral-400">
                    {description}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Recent Activity */}
        <section className="card">
          <div className="border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              Recent Activity
            </h2>
          </div>
          <EmptyState
            icon={<Clock className="h-6 w-6" />}
            title="No activity yet"
            description="Actions such as uploads, verifications and edits will be logged here."
          />
        </section>

        {/* Recent Cause Lists */}
        <section className="card">
          <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              Recent Cause Lists
            </h2>
            <Link
              to="/archive"
              className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              View archive
            </Link>
          </div>
          {SAMPLE_CAUSE_LISTS.length === 0 ? (
            <EmptyState
              icon={<Inbox className="h-6 w-6" />}
              title="Nothing uploaded"
              description="Uploaded cause list PDFs will appear here."
              action={
                <Link to="/upload" className="btn-primary">
                  <Upload className="h-4 w-4" /> Upload a PDF
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {SAMPLE_CAUSE_LISTS.map((cl) => (
                <li key={cl.id} className="flex items-center justify-between px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <FileText className="h-5 w-5 shrink-0 text-neutral-400" />
                    <div>
                      <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                        {cl.filename}
                      </p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        Sample entry, uploaded {cl.uploadedAt}
                      </p>
                    </div>
                  </div>
                  <span className="badge bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400">
                    {cl.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-neutral-200 px-5 py-3 dark:border-neutral-800">
            <Link
              to="/upload"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              <Plus className="h-3.5 w-3.5" /> Upload a cause list
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
