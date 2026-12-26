import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';
import { PageHeader, DemoDataNotice, EmptyState } from '../components/ui/Primitives';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function buildMonthMatrix(year: number, month: number): (number | null)[][] {
  const first = new Date(year, month, 1);
  const startDay = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = Array(startDay).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  const rows: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

export default function HearingCalendar() {
  const today = new Date();
  const [view, setView] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const [hasHearings] = useState(false); // No hearing data exists in frontend-only phase

  const rows = useMemo(() => buildMonthMatrix(view.year, view.month), [view]);
  const isCurrentMonth = view.year === today.getFullYear() && view.month === today.getMonth();

  const goToPrev = () =>
    setView(({ year, month }) =>
      month === 0 ? { year: year - 1, month: 11 } : { year, month: month - 1 }
    );
  const goToNext = () =>
    setView(({ year, month }) =>
      month === 11 ? { year: year + 1, month: 0 } : { year, month: month + 1 }
    );
  const goToToday = () => setView({ year: today.getFullYear(), month: today.getMonth() });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hearing Calendar"
        description="Hearing dates extracted from cause lists will appear on this calendar."
      />
      <DemoDataNotice />

      <div className="card">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3 dark:border-neutral-800 sm:px-5">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            {MONTHS[view.month]} {view.year}
          </h2>
          <div className="flex items-center gap-2">
            <button
              onClick={goToPrev}
              className="btn-secondary px-2.5 py-1.5"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button onClick={goToToday} className="btn-secondary">
              Today
            </button>
            <button onClick={goToNext} className="btn-secondary px-2.5 py-1.5" aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {hasHearings ? (
          <div className="p-4" />
        ) : (
          <>
            {/* Grid */}
            <div className="grid grid-cols-7 border-b border-neutral-200 dark:border-neutral-800">
              {WEEKDAYS.map((d) => (
                <div
                  key={d}
                  className="table-head px-2 py-2.5 text-center"
                >
                  <span className="hidden sm:inline">{d}</span>
                  <span className="sm:hidden">{d.charAt(0)}</span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {rows.flat().map((day, i) => {
                const isToday =
                  isCurrentMonth && day === today.getDate();
                return (
                  <div
                    key={i}
                    className={`min-h-[72px] border-b border-r border-neutral-100 p-1.5 dark:border-neutral-800/70 sm:min-h-[96px] sm:p-2 ${
                      (i + 1) % 7 === 0 ? 'border-r-0' : ''
                    }`}
                  >
                    {day && (
                      <span
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium ${
                          isToday
                            ? 'bg-blue-600 text-white'
                            : 'text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        {day}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {!hasHearings && (
          <div className="border-t border-neutral-200 dark:border-neutral-800">
            <EmptyState
              icon={<CalendarDays className="h-6 w-6" />}
              title="No hearings on the calendar"
              description="No hearing dates exist yet. Once you upload and process a cause list, hearings extracted from it will be plotted here. This is a frontend-only preview, so no dates are shown."
            />
          </div>
        )}
      </div>
    </div>
  );
}
