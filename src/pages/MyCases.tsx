import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Filter, FolderOpen, RefreshCw, Landmark, CheckCircle2, XCircle, Save } from 'lucide-react';
import { PageHeader, EmptyState, Badge } from '../components/ui/Primitives';
import { supabase } from '../lib/supabase';
import { refreshOfficialCauseLists } from '../lib/causeListRefresh';
function formatOfficialRefreshMessage(result: Awaited<ReturnType<typeof refreshOfficialCauseLists>>) {
  if (result.skipped) return 'Official cause lists were checked recently. Use Sync official lists to force another check.';
  const lists = result.lists_discovered ?? 0;
  const pdfs = result.pdfs_parsed ?? 0;
  const matches = result.exact_case_matches ?? 0;
  const updated = result.updated_count ?? 0;
  const failures = result.source_failures?.length ?? 0;
  const conflicts = result.conflict_count ?? 0;
  const prefix = `Official source check: ${lists} list(s) found, ${pdfs} PDF(s) read, ${matches} exact case match(es).`;
  if (updated > 0) return `${prefix} Added/updated ${updated} Board-listed date(s). They are source-backed, not independently verified. ${conflicts ? `${conflicts} case(s) had conflicting board dates and were skipped. ` : ''}${failures ? `${failures} source/PDF request(s) failed.` : ''}`;
  if (failures > 0 && pdfs === 0) return `${prefix} The official source could not be fully reached or parsed (${failures} failure(s)). No dates were changed.`;
  if (lists === 0) return `${prefix} No eligible Daily Main or Daily Supplementary lists were returned for this date window. No dates were changed.`;
  return `${prefix} No new date was saved. ${result.preserved_count ?? 0} existing date(s) preserved; ${conflicts} case(s) had conflicting board dates and were skipped; ${result.write_failure_count ?? 0} database write failure(s). Absence from a list is not evidence that no hearing is scheduled.`;
}


interface CaseRow {
  id: string; case_number: string; petitioner: string | null; respondent: string | null;
  advocate_abbreviation: string; case_status: 'unverified' | 'pending' | 'disposed' | 'unknown';
  last_seen_at: string; next_hearing_date: string | null; source_document_id: string | null; source_page_number: number | null; hearing_date_source_page: number | null; hearing_date_source_type: string | null; hearing_date_source_url: string | null; hearing_date_source_list_type: string | null; hearing_date_source_checked_at: string | null;
}
interface ArchiveHit {
  title: string; case_id: string; cnr: string; court: string; decision_date: string;
  judges: string[]; citation: string; disposal_nature: string; source: string;
}
interface ArchiveResponse { results: ArchiveHit[]; note: string; error?: string; }
interface ArchiveReview {
  id: string; archive_case_id: string | null; archive_cnr: string | null; archive_title: string;
  decision_date: string | null; match_status: 'pending_review' | 'confirmed_same_case' | 'rejected_not_same_case';
}
const STATUS_OPTIONS = ['All statuses', 'unverified', 'pending', 'disposed', 'unknown'] as const;
const STATUS_STYLES: Record<string, string> = {
  unverified: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  pending: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300',
  disposed: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  unknown: 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400',
};
const REVIEW_LABELS: Record<ArchiveReview['match_status'], string> = {
  pending_review: 'Saved · awaiting review',
  confirmed_same_case: 'Confirmed same case',
  rejected_not_same_case: 'Rejected · different case',
};
function yearFromCaseNumber(value: string) {
  const match = value.match(/(?:19|20)\d{2}(?!.*(?:19|20)\d{2})/);
  return match?.[0] ?? '';
}
export default function MyCases() {
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<string>(STATUS_OPTIONS[0]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [officialSyncing, setOfficialSyncing] = useState(false);
  const [officialSyncMessage, setOfficialSyncMessage] = useState('');
  const [archiveYears, setArchiveYears] = useState<Record<string, string>>({});
  const [archiveBusy, setArchiveBusy] = useState<string | null>(null);
  const [archiveErrors, setArchiveErrors] = useState<Record<string, string>>({});
  const [archiveResults, setArchiveResults] = useState<Record<string, ArchiveResponse>>({});
  const [archiveReviews, setArchiveReviews] = useState<Record<string, ArchiveReview[]>>({});
  const [reviewBusy, setReviewBusy] = useState<string | null>(null);
  const [reviewErrors, setReviewErrors] = useState<Record<string, string>>({});
  const loadCases = useCallback(async () => {
    if (!supabase) { setError('Database connection is not configured.'); setLoading(false); return; }
    setLoading(true);
    const { data, error: loadError } = await supabase.from('cases')
      .select('id, case_number, petitioner, respondent, advocate_abbreviation, case_status, last_seen_at, next_hearing_date, source_document_id, source_page_number, hearing_date_source_page, hearing_date_source_type, hearing_date_source_url, hearing_date_source_list_type, hearing_date_source_checked_at')
      .order('last_seen_at', { ascending: false });
    if (loadError) setError(loadError.message);
    else { setCases((data ?? []) as CaseRow[]); setError(''); }
    setLoading(false);
  }, []);
  async function runOfficialListSync(force = false) {
    if (!supabase) return;
    setOfficialSyncing(true);
    setOfficialSyncMessage('');
    try {
      const result = await refreshOfficialCauseLists(supabase, force);
      const count = result.updated_count ?? 0;
      setOfficialSyncMessage(formatOfficialRefreshMessage(result));
      if (count > 0) await loadCases();
    } catch (caught) {
      setOfficialSyncMessage(caught instanceof Error ? caught.message : 'Official cause-list refresh failed.');
    } finally {
      setOfficialSyncing(false);
    }
  }

  useEffect(() => {
    void loadCases();
    void runOfficialListSync(false);
  }, [loadCases]);
  const filtered = useMemo(() => cases.filter((item) => {
    const q = query.trim().toLowerCase();
    const matches = !q || [item.case_number, item.petitioner ?? '', item.respondent ?? '', item.advocate_abbreviation].some((v) => v.toLowerCase().includes(q));
    return matches && (status === STATUS_OPTIONS[0] || item.case_status === status);
  }), [cases, query, status]);

  async function saveNextHearing(item: CaseRow, date: string, page: string) {
    if (!supabase) return;
    const pageNumber = Number(page);
    if (date && (!item.source_document_id || !Number.isInteger(pageNumber) || pageNumber < 1)) { setError('A valid source PDF page is required to save a hearing date.'); return; }
    const previousDate = item.next_hearing_date;
    const sourceType = date ? 'uploaded_pdf' : null;
    const now = new Date().toISOString();
    if (date) {
      const { data: existing, error: readError } = await supabase.from('hearings').select('id').eq('case_id', item.id).eq('is_current', true).maybeSingle();
      if (readError) { setError(readError.message); return; }
      const hearingPayload = { user_id: (await supabase.auth.getUser()).data.user?.id, case_id: item.id, hearing_date: date, source_type: sourceType, verification_status: 'source_backed', source_document_id: item.source_document_id, source_page: pageNumber, source_checked_at: now, updated_at: now, is_current: true };
      const result = existing
        ? await supabase.from('hearings').update(hearingPayload).eq('id', existing.id).select('id').single()
        : await supabase.from('hearings').insert(hearingPayload).select('id').single();
      if (result.error || !result.data) { setError(result.error?.message ?? 'Could not save hearing record.'); return; }
      const { error: eventError } = await supabase.from('hearing_events').insert({ user_id: hearingPayload.user_id, case_id: item.id, hearing_id: result.data.id, event_type: previousDate && previousDate !== date ? 'date_changed' : 'created', previous_date: previousDate, new_date: date, source_type: sourceType, verification_status: 'source_backed', details: { source: 'My Cases date editor' } });
      if (eventError) { setError(eventError.message); return; }
    } else {
      const { error: supersedeError } = await supabase.from('hearings').update({ is_current: false, verification_status: 'superseded', updated_at: now }).eq('case_id', item.id).eq('is_current', true);
      if (supersedeError) { setError(supersedeError.message); return; }
      if (previousDate) {
        const { data: userData } = await supabase.auth.getUser();
        const { error: eventError } = await supabase.from('hearing_events').insert({ user_id: userData.user?.id, case_id: item.id, event_type: 'superseded', previous_date: previousDate, details: { source: 'My Cases date editor' } });
        if (eventError) { setError(eventError.message); return; }
      }
    }
    const { error: updateError } = await supabase.from('cases').update({ next_hearing_date: date || null, hearing_date_source_document_id: date ? item.source_document_id : null, hearing_date_source_page: date ? pageNumber : null, hearing_date_verified_at: date ? null : null, hearing_date_source_type: sourceType, hearing_date_source_url: null, hearing_date_source_list_type: null, hearing_date_source_checked_at: date ? now : null }).eq('id', item.id);
    if (updateError) { setError(updateError.message); return; }
    setCases((rows) => rows.map((row) => row.id === item.id ? { ...row, next_hearing_date: date || null, hearing_date_source_page: date ? pageNumber : null } : row));
    setError('');
  }

  async function loadArchiveReviews(caseId: string) {
    if (!supabase) return;
    const { data, error: readError } = await supabase.from('case_archive_matches')
      .select('id, archive_case_id, archive_cnr, archive_title, decision_date, match_status')
      .eq('case_id', caseId).order('created_at', { ascending: false });
    if (readError) throw readError;
    setArchiveReviews((v) => ({ ...v, [caseId]: (data ?? []) as ArchiveReview[] }));
  }

  async function searchBharatCourts(item: CaseRow) {
    if (!supabase) return;
    setArchiveBusy(item.id);
    setArchiveErrors((v) => ({ ...v, [item.id]: '' }));
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (sessionError || !token) throw new Error('Please sign in again.');
      const year = (archiveYears[item.id] ?? yearFromCaseNumber(item.case_number)).trim();
      const parties = [item.petitioner, item.respondent].filter((name): name is string => Boolean(name?.trim()));
      const response = await fetch('/api/bharat_courts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ year, parties }),
      });
      const payload = await response.json() as ArchiveResponse;
      if (!response.ok) throw new Error(payload.error || 'Archive search failed.');
      setArchiveResults((v) => ({ ...v, [item.id]: payload }));
      await loadArchiveReviews(item.id);
    } catch (caught) {
      setArchiveErrors((v) => ({ ...v, [item.id]: caught instanceof Error ? caught.message : 'Archive search failed.' }));
    } finally { setArchiveBusy(null); }
  }

  async function saveArchiveMatch(item: CaseRow, hit: ArchiveHit) {
    if (!supabase) return;
    const key = `${item.id}:${hit.case_id || hit.title}`;
    setReviewBusy(key);
    setReviewErrors((v) => ({ ...v, [item.id]: '' }));
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const userId = sessionData.session?.user.id;
      if (sessionError || !userId) throw new Error('Please sign in again.');
      const { error: saveError } = await supabase.from('case_archive_matches').insert({
        user_id: userId, case_id: item.id, archive_source: 'bharat_courts',
        archive_case_id: hit.case_id || null, archive_cnr: hit.cnr || null,
        archive_title: hit.title || 'Untitled judgment', decision_date: hit.decision_date || null,
        archive_payload: hit, match_status: 'pending_review',
      });
      if (saveError) throw saveError;
      await loadArchiveReviews(item.id);
    } catch (caught) {
      setReviewErrors((v) => ({ ...v, [item.id]: caught instanceof Error ? caught.message : 'Could not save archive match.' }));
    } finally { setReviewBusy(null); }
  }

  async function reviewArchiveMatch(caseId: string, review: ArchiveReview, decision: ArchiveReview['match_status']) {
    if (!supabase) return;
    if (decision === 'confirmed_same_case' && !window.confirm('Confirm that this archived judgment is the same case? Check the case number and parties against an official court record first.')) return;
    setReviewBusy(review.id);
    setReviewErrors((v) => ({ ...v, [caseId]: '' }));
    try {
      const { error: updateError } = await supabase.from('case_archive_matches')
        .update({ match_status: decision, reviewed_at: new Date().toISOString() })
        .eq('id', review.id);
      if (updateError) throw updateError;
      await loadArchiveReviews(caseId);
    } catch (caught) {
      setReviewErrors((v) => ({ ...v, [caseId]: caught instanceof Error ? caught.message : 'Could not update review.' }));
    } finally { setReviewBusy(null); }
  }

  return <div className="space-y-6">
    <PageHeader title="My Cases" description="Your case register with automatic official cause-list date checks."
      actions={<div className="flex flex-wrap gap-2">
        <button className="btn-secondary" onClick={() => void loadCases()} disabled={loading}><RefreshCw className="h-4 w-4" /> Refresh cases</button>
        <button className="btn-primary" onClick={() => void runOfficialListSync(true)} disabled={officialSyncing}>
          <RefreshCw className={`h-4 w-4 ${officialSyncing ? 'animate-spin' : ''}`} /> {officialSyncing ? 'Checking official lists…' : 'Sync official lists'}
        </button>
      </div>} />
    {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p>}
    {officialSyncMessage && <p role="status" className="rounded-lg bg-neutral-50 px-3 py-2 text-sm text-neutral-600 dark:bg-neutral-900 dark:text-neutral-300">{officialSyncMessage}</p>}
    <p className="text-xs text-neutral-500">Automatic checks run when My Cases or Hearing Calendar is opened, at most once every four hours per browser. The app does not run a background check while closed.</p>
    <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
        <input type="search" className="input pl-9" placeholder="Search case number, party or advocate…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search cases" /></div>
      <div className="flex items-center gap-2"><Filter className="h-4 w-4 text-neutral-400" /><select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">{STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s === 'All statuses' ? s : s[0].toUpperCase() + s.slice(1)}</option>)}</select></div>
    </div>
    {loading ? <div className="card p-8 text-center text-sm text-neutral-500">Loading your cases…</div> :
      filtered.length === 0 ? <div className="card"><EmptyState icon={<FolderOpen className="h-6 w-6" />} title="No cases found" description={cases.length ? 'No cases match your search or filter.' : 'Approved cases from the Verification Queue will appear here.'} /></div> :
      <div className="space-y-4">{filtered.map((item) => <div className="card overflow-hidden" key={item.id}>
        <div className="flex flex-wrap items-start justify-between gap-3 p-5">
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-neutral-900 dark:text-neutral-100">{item.case_number}</p>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{item.petitioner || 'Unknown petitioner'} <span className="text-neutral-400">v.</span> {item.respondent || 'Unknown respondent'}</p>
            <p className="mt-2 text-xs text-neutral-500">Advocate {item.advocate_abbreviation} · Last seen {new Date(item.last_seen_at).toLocaleDateString()}</p>
            <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg bg-neutral-50 p-3 dark:bg-neutral-900">
              <label className="text-xs font-medium">{item.hearing_date_source_type === 'official_cause_list' ? 'Board-listed date' : 'Next hearing date'}
                <input type="date" className="input mt-1" value={item.next_hearing_date ?? ''} onChange={(e) => setCases((rows) => rows.map((row) => row.id === item.id ? { ...row, next_hearing_date: e.target.value || null } : row))} onBlur={(e) => void saveNextHearing(item, e.target.value, String(item.hearing_date_source_page ?? item.source_page_number ?? ''))} />
              </label>
              <span className="text-xs text-neutral-500">{item.hearing_date_source_type === 'official_cause_list' ? `Board-listed · ${item.hearing_date_source_list_type ?? 'Official cause list'}` : item.hearing_date_source_type === 'uploaded_pdf' ? `Uploaded PDF · page ${item.hearing_date_source_page ?? item.source_page_number ?? 'not recorded'}` : 'Source not recorded'}</span>{item.hearing_date_source_url && <a className="text-xs text-blue-600 underline" href={item.hearing_date_source_url} target="_blank" rel="noreferrer">View official source</a>}
            </div>
          </div>
          <Badge className={STATUS_STYLES[item.case_status]}>{item.case_status}</Badge>
        </div>
        <div className="border-t border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-medium text-neutral-600 dark:text-neutral-400">Case year
              <input className="input mt-1 w-28" inputMode="numeric" maxLength={4} placeholder="2024"
                value={archiveYears[item.id] ?? yearFromCaseNumber(item.case_number)}
                onChange={(e) => setArchiveYears((v) => ({ ...v, [item.id]: e.target.value.replace(/[^0-9]/g, '').slice(0, 4) }))} />
            </label>
            <button className="btn-secondary" disabled={archiveBusy === item.id} onClick={() => void searchBharatCourts(item)}>
              <Landmark className="h-4 w-4" /> {archiveBusy === item.id ? 'Searching archive…' : 'Search Bharat Courts archive'}
            </button>
          </div>
          {archiveErrors[item.id] && <p role="alert" className="mt-3 text-xs text-red-600 dark:text-red-400">{archiveErrors[item.id]}</p>}
          {archiveResults[item.id] && <div className="mt-4 space-y-3">
            <p className="text-xs text-neutral-500">{archiveResults[item.id].note}</p>
            {archiveResults[item.id].results.length === 0 ? <p className="rounded-lg bg-neutral-50 p-3 text-sm text-neutral-600 dark:bg-neutral-900 dark:text-neutral-400">No matching archived judgments found. This does not mean the case does not exist or is disposed.</p> :
              archiveResults[item.id].results.map((hit, index) => {
                const saved = (archiveReviews[item.id] ?? []).find((review) =>
                  review.archive_case_id ? review.archive_case_id === hit.case_id : review.archive_title === (hit.title || 'Untitled judgment'));
                const savingKey = `${item.id}:${hit.case_id || hit.title}`;
                return <div key={hit.case_id || `${hit.title}-${index}`} className="rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
                  <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">{hit.title || 'Untitled judgment'}</p>
                  <p className="mt-1 text-xs text-neutral-500">{hit.court} · {hit.decision_date || 'Date unavailable'}{hit.case_id ? ` · ${hit.case_id}` : ''}</p>
                  {hit.judges.length > 0 && <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">Bench: {hit.judges.join(', ')}</p>}
                  {hit.citation && <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">Citation: {hit.citation}</p>}
                  {hit.disposal_nature && <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">Outcome in archive: {hit.disposal_nature}</p>}
                  {hit.cnr && <p className="mt-1 text-xs text-neutral-500">CNR: {hit.cnr}</p>}
                  <p className="mt-2 text-[11px] text-neutral-500">Source: Bharat Courts · Indian High Court Judgments archive</p>
                  {saved ? <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Badge className={saved.match_status === 'confirmed_same_case' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : saved.match_status === 'rejected_not_same_case' ? 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'}>{REVIEW_LABELS[saved.match_status]}</Badge>
                    {saved.match_status === 'pending_review' && <>
                      <button className="btn-secondary text-xs" disabled={reviewBusy === saved.id} onClick={() => void reviewArchiveMatch(item.id, saved, 'confirmed_same_case')}><CheckCircle2 className="h-3.5 w-3.5" /> Confirm same case</button>
                      <button className="btn-secondary text-xs" disabled={reviewBusy === saved.id} onClick={() => void reviewArchiveMatch(item.id, saved, 'rejected_not_same_case')}><XCircle className="h-3.5 w-3.5" /> Not the same case</button>
                    </>}
                  </div> : <button className="btn-secondary mt-3 text-xs" disabled={reviewBusy === savingKey} onClick={() => void saveArchiveMatch(item, hit)}><Save className="h-3.5 w-3.5" /> {reviewBusy === savingKey ? 'Saving…' : 'Save for review'}</button>}
                </div>;
              })}
          </div>}
          {reviewErrors[item.id] && <p role="alert" className="mt-3 text-xs text-red-600 dark:text-red-400">{reviewErrors[item.id]}</p>}
          {archiveReviews[item.id]?.length ? <div className="mt-4 rounded-lg bg-neutral-50 p-3 dark:bg-neutral-900">
            <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">Saved archive review history</p>
            <div className="mt-2 space-y-1">{archiveReviews[item.id].map((review) => <p key={review.id} className="text-xs text-neutral-600 dark:text-neutral-400">{REVIEW_LABELS[review.match_status]} · {review.archive_title}</p>)}</div>
          </div> : null}
        </div>
      </div>)}
      <p className="text-xs text-neutral-500">Archive results are historical research leads, not live case status. Confirm only after checking the case number and parties against an official court record. Archive data may be delayed. Reviewing an archive match never changes the case status.</p></div>}
  </div>;
}
