import type { SupabaseClient } from '@supabase/supabase-js';

export interface OfficialCauseListRefreshResult {
  skipped?: boolean;
  updated_count?: number;
  lists_discovered?: number;
  pdfs_parsed?: number;
  exact_case_matches?: number;
  preserved_count?: number;
  write_failure_count?: number;
  conflict_count?: number;
  date_window?: { from: string; through: string };
  source_failures?: Array<{ date?: string; filename?: string; reason: string }>;
  error?: string;
}

const REFRESH_INTERVAL_MS = 4 * 60 * 60 * 1000;

export async function refreshOfficialCauseLists(
  client: SupabaseClient,
  force = false,
): Promise<OfficialCauseListRefreshResult> {
  const { data, error } = await client.auth.getSession();
  const session = data.session;
  if (error || !session?.access_token || !session.user.id) {
    throw new Error('Your sign-in session could not be verified. Please sign in again.');
  }

  const storageKey = `casescan:official-cause-list-refresh:${session.user.id}`;
  const previous = Number(window.localStorage.getItem(storageKey) || 0);
  if (!force && previous > 0 && Date.now() - previous < REFRESH_INTERVAL_MS) {
    return { skipped: true };
  }

  const response = await fetch('/api/cause_list_sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ days_ahead: 7 }),
  });
  let result: OfficialCauseListRefreshResult;
  try {
    result = await response.json() as OfficialCauseListRefreshResult;
  } catch {
    throw new Error('The official cause-list refresh returned an unreadable response.');
  }
  if (!response.ok) {
    throw new Error(result.error || 'The official cause-list refresh failed.');
  }
  window.localStorage.setItem(storageKey, String(Date.now()));
  return result;
}
