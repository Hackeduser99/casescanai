// Types and constants for local demo data. Nothing here represents real
// court records - every page using these must label them as samples.

export type CaseStatus =
  | 'Pending'
  | 'Admitted'
  | 'Disposed'
  | 'Listed for Hearing'
  | 'Reserved for Orders';

export interface CaseRecord {
  id: string;
  caseNumber: string;
  petitioner: string;
  respondent: string;
  advocate: string;
  nextHearing: string | null;
  status: CaseStatus;
}

export interface Abbreviation {
  id: string;
  abbreviation: string;
  fullName: string;
  createdAt: string;
}

export interface CauseListEntry {
  id: string;
  filename: string;
  uploadedAt: string;
  status: 'Queued' | 'Scanning' | 'Awaiting Review' | 'Completed';
}

export const SAMPLE_CASES: CaseRecord[] = [
  {
    id: 'demo-case-1',
    caseNumber: 'WP(C) 0000/2024',
    petitioner: 'Sample Petitioner A',
    respondent: 'Sample Respondent B',
    advocate: 'A. Kumar',
    nextHearing: null,
    status: 'Pending',
  },
  {
    id: 'demo-case-2',
    caseNumber: 'CRL.A. 000/2024',
    petitioner: 'Sample Petitioner C',
    respondent: 'Sample Respondent D',
    advocate: 'R. Sharma',
    nextHearing: null,
    status: 'Admitted',
  },
  {
    id: 'demo-case-3',
    caseNumber: 'FAO 000/2024',
    petitioner: 'Sample Petitioner E',
    respondent: 'Sample Respondent F',
    advocate: 'A. Kumar',
    nextHearing: null,
    status: 'Listed for Hearing',
  },
];

export const SAMPLE_CAUSE_LISTS: CauseListEntry[] = [
  {
    id: 'demo-cl-1',
    filename: 'sample-cause-list-01.pdf',
    uploadedAt: '2025-01-10',
    status: 'Awaiting Review',
  },
  {
    id: 'demo-cl-2',
    filename: 'sample-cause-list-02.pdf',
    uploadedAt: '2025-01-09',
    status: 'Completed',
  },
];

export const CASE_STATUS_STYLES: Record<CaseStatus, string> = {
  Pending: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400',
  Admitted: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400',
  Disposed: 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400',
  'Listed for Hearing': 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400',
  'Reserved for Orders': 'bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-400',
};
