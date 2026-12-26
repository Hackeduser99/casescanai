import { useState } from 'react';
import { ShieldCheck, ThumbsUp, ThumbsDown, FileText, Link2, Gauge, RotateCcw } from 'lucide-react';
import { PageHeader, DemoDataNotice, FeatureUnavailableNotice, EmptyState } from '../components/ui/Primitives';

// Clearly-labelled sample extraction preview. No real extraction has occurred.
const SAMPLE_EXTRACTION = {
  source: 'sample-cause-list-01.pdf',
  pageRef: 'Page 12, Item 3 (sample)',
  fields: [
    { label: 'Case Number', value: 'WP(C) 0000/2024', confidence: 'High' },
    { label: 'Petitioner', value: 'Sample Petitioner A', confidence: 'High' },
    { label: 'Respondent', value: 'Sample Respondent B', confidence: 'Medium' },
    { label: 'Advocate', value: 'A. Kumar', confidence: 'Medium' },
    { label: 'Next Hearing', value: 'Not extracted', confidence: 'None' },
    { label: 'Case Status', value: 'Pending', confidence: 'Low' },
  ] as { label: string; value: string; confidence: 'High' | 'Medium' | 'Low' | 'None' }[],
};

const CONFIDENCE_STYLES: Record<string, string> = {
  High: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400',
  Medium: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400',
  Low: 'bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-400',
  None: 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400',
};

type Decision = 'approved' | 'rejected' | null;

export default function VerificationQueue() {
  const [decision, setDecision] = useState<Decision>(null);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Verification Queue"
        description="Review information extracted from cause lists before it is saved to your cases."
      />
      <DemoDataNotice />

      {decision ? (
        <div className="card p-8">
          <EmptyState
            icon={<RotateCcw className="h-6 w-6" />}
            title={decision === 'approved' ? 'Sample entry approved' : 'Sample entry rejected'}
            description={
              decision === 'approved'
                ? 'In the finished product this would save the verified case details to your account. Nothing was saved in this frontend-only preview.'
                : 'In the finished product this would flag the extraction for re-scanning. Nothing was changed in this frontend-only preview.'
            }
            action={
              <button className="btn-secondary" onClick={() => setDecision(null)}>
                <RotateCcw className="h-4 w-4" /> Back to queue
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Extracted fields */}
          <div className="card lg:col-span-2">
            <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
              <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                Extracted case information
              </h2>
              <span className="badge bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">
                Sample preview
              </span>
            </div>
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {SAMPLE_EXTRACTION.fields.map((f) => (
                <div key={f.label} className="flex items-center justify-between gap-4 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">{f.label}</p>
                    <p className="mt-0.5 truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
                      {f.value}
                    </p>
                  </div>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <Gauge className="h-3.5 w-3.5 text-neutral-400" />
                    <span
                      className={`badge ${CONFIDENCE_STYLES[f.confidence]}`}
                      title="Confidence indicator placeholder"
                    >
                      {f.confidence === 'None' ? 'No signal' : `${f.confidence} confidence`}
                    </span>
                  </span>
                </div>
              ))}
            </div>
            <div className="border-t border-neutral-200 px-5 py-4 dark:border-neutral-800">
              <FeatureUnavailableNotice>
                This is illustrative sample data only. No real extraction has been performed.
              </FeatureUnavailableNotice>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  className="btn-primary"
                  onClick={() => setDecision('approved')}
                  title="Approve the sample preview"
                >
                  <ThumbsUp className="h-4 w-4" /> Approve
                </button>
                <button className="btn-danger" onClick={() => setDecision('rejected')}>
                  <ThumbsDown className="h-4 w-4" /> Reject
                </button>
              </div>
            </div>
          </div>

          {/* Source reference */}
          <div className="card p-5">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              Source reference
            </h2>
            <div className="mt-4 space-y-3">
              <div className="flex items-start gap-3 rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
                <div>
                  <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                    {SAMPLE_EXTRACTION.source}
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Sample document, not in archive
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
                <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
                <div>
                  <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                    {SAMPLE_EXTRACTION.pageRef}
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    In-product, this would scroll to the exact PDF location
                  </p>
                </div>
              </div>
              <div className="rounded-lg bg-neutral-50 p-3 text-xs text-neutral-500 dark:bg-neutral-800/60 dark:text-neutral-400">
                <ShieldCheck className="mb-1 h-4 w-4" />
                The verification workflow is described here for demonstration. PDF scanning will be
                built in a later phase.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
