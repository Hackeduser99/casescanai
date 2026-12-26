import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldCheck, ThumbsDown, ThumbsUp, FileText } from 'lucide-react';
import { PageHeader, EmptyState, Badge } from '../components/ui/Primitives';
import { supabase } from '../lib/supabase';

interface Candidate {
  id: string;
  document_id: string;
  page_id: string;
  advocate_abbreviation_id: string | null;
  advocate_abbreviation: string;
  case_number: string | null;
  petitioner: string | null;
  respondent: string | null;
  extracted_attributes: Record<string, unknown> | null;
  advocate_text: string | null;
  evidence_text: string;
  page_number: number;
  confidence: number;
  match_reason: string;
  review_status: 'pending_review' | 'approved' | 'rejected';
}
type EditState = { caseNumber: string; petitioner: string; respondent: string };
export default function VerificationQueue() {
  const [items, setItems] = useState<Candidate[]>([]);
  const [edits, setEdits] = useState<Record<string, EditState>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadItems = useCallback(async () => {
    if (!supabase) { setError('Database connection is not configured.'); setLoading(false); return; }
    setLoading(true);
    const { data, error: loadError } = await supabase.from('cause_list_case_candidates')
      .select('id, document_id, page_id, advocate_abbreviation_id, advocate_abbreviation, case_number, petitioner, respondent, extracted_attributes, advocate_text, evidence_text, page_number, confidence, match_reason, review_status')
      .eq('review_status', 'pending_review').order('created_at', { ascending: false });
    if (loadError) setError(loadError.message);
    else {
      const rows = (data ?? []) as Candidate[];
      setItems(rows);
      setEdits(Object.fromEntries(rows.map((row) => [row.id, {
        caseNumber: row.case_number ?? '', petitioner: row.petitioner ?? '', respondent: row.respondent ?? '',
      }])));
      setError('');
    }
    setLoading(false);
  }, []);
  useEffect(() => { void loadItems(); }, [loadItems]);

  async function decide(item: Candidate, decision: 'approved' | 'rejected') {
    if (!supabase) return;
    setBusyId(item.id); setError(''); setNotice('');
    try {
      if (decision === 'approved') {
        const edit = edits[item.id];
        const caseNumber = edit?.caseNumber.trim() ?? '';
        if (!caseNumber) throw new Error('Enter and verify the case number from the source PDF before approving.');
        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError || !userData.user) throw new Error('Please sign in again.');
        const { data: savedCase, error: caseError } = await supabase.from('cases').upsert({
          user_id: userData.user.id,
          case_number: caseNumber,
          petitioner: edit.petitioner.trim() || null,
          respondent: edit.respondent.trim() || null,
          extracted_attributes: item.extracted_attributes ?? {},
          advocate_abbreviation: item.advocate_abbreviation,
          advocate_abbreviation_id: item.advocate_abbreviation_id,
          source_document_id: item.document_id,
          source_page_number: item.page_number,
          source_evidence: item.evidence_text,
          last_seen_at: new Date().toISOString(),
          case_status: 'unverified',
        }, { onConflict: 'user_id,case_number' }).select('id').single();
        if (caseError || !savedCase) throw new Error(caseError?.message ?? 'Could not save the case.');
        const { error: updateError } = await supabase.from('cause_list_case_candidates')
          .update({ review_status: 'approved', case_id: savedCase.id, reviewer_note: 'Approved by user after source review.' }).eq('id', item.id);
        if (updateError) throw updateError;
        setNotice('Verified case saved to My Cases. Its court status remains unverified until an official source confirms it.');
      } else {
        const { error: updateError } = await supabase.from('cause_list_case_candidates')
          .update({ review_status: 'rejected', reviewer_note: 'Rejected by user after source review.' }).eq('id', item.id);
        if (updateError) throw updateError;
        setNotice('Candidate rejected. It will not be added to My Cases.');
      }
      await loadItems();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update this candidate.');
    } finally { setBusyId(null); }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Verification Queue" description="Every candidate is linked to its source PDF page. Check the evidence before saving a case."
        actions={<button className="btn-secondary" onClick={() => void loadItems()} disabled={loading}><RefreshCw className="h-4 w-4" /> Refresh</button>} />
      <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
        Automated matching is a suggestion, not proof. Confirm the case number and advocate against the original PDF. A case absent from a later cause list is not automatically disposed.
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:bg-blue-950/40 dark:text-blue-300">{notice}</p>}
      {loading ? <div className="card p-8 text-center text-sm text-neutral-500">Loading review candidates…</div> :
        items.length === 0 ? <div className="card"><EmptyState icon={<ShieldCheck className="h-6 w-6" />} title="No candidates awaiting review" description="Run AI Scan PDF from an archived cause list. Gemini-identified case rows and their extracted attributes will appear here for manual verification." /></div> :
        <div className="space-y-4">{items.map((item) => {
          const edit = edits[item.id] ?? { caseNumber: item.case_number ?? '', petitioner: '', respondent: '' };
          return <div className="card p-5" key={item.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">Advocate: {item.advocate_abbreviation}</p>
                <p className="mt-1 text-xs text-neutral-500">Source page {item.page_number} · Candidate confidence {(Number(item.confidence) * 100).toFixed(0)}%</p></div>
              <Badge className="bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">Needs verification</Badge>
            </div>
            <p className="mt-3 text-xs text-neutral-600 dark:text-neutral-400">{item.match_reason}</p>
            {item.extracted_attributes && Object.entries(item.extracted_attributes).some(([, value]) => value !== null && value !== '' && !(Array.isArray(value) && value.length === 0)) && (
              <div className="mt-3 rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
                <p className="mb-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">Gemini-extracted case attributes</p>
                <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {Object.entries(item.extracted_attributes).filter(([, value]) => value !== null && value !== '' && !(Array.isArray(value) && value.length === 0)).map(([key, value]) => (
                    <div key={key} className="min-w-0">
                      <dt className="text-[11px] font-medium capitalize text-neutral-500">{key.replaceAll('_', ' ')}</dt>
                      <dd className="break-words text-xs text-neutral-800 dark:text-neutral-200">{Array.isArray(value) ? value.join(', ') : typeof value === 'object' ? JSON.stringify(value) : String(value)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
            <div className="mt-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-900">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold"><FileText className="h-4 w-4" /> Evidence from page {item.page_number}</div>
              <p className="whitespace-pre-wrap break-words text-xs leading-5 text-neutral-700 dark:text-neutral-300">{item.evidence_text}</p>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="text-xs font-medium">Case number *
                <input className="input mt-1" value={edit.caseNumber} onChange={(e) => setEdits((v) => ({ ...v, [item.id]: { ...edit, caseNumber: e.target.value } }))} placeholder="Verify from PDF" /></label>
              <label className="text-xs font-medium">Petitioner (optional)
                <input className="input mt-1" value={edit.petitioner} onChange={(e) => setEdits((v) => ({ ...v, [item.id]: { ...edit, petitioner: e.target.value } }))} /></label>
              <label className="text-xs font-medium">Respondent (optional)
                <input className="input mt-1" value={edit.respondent} onChange={(e) => setEdits((v) => ({ ...v, [item.id]: { ...edit, respondent: e.target.value } }))} /></label>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button className="btn-primary" disabled={busyId === item.id} onClick={() => void decide(item, 'approved')}><CheckCircle2 className="h-4 w-4" /> Approve case</button>
              <button className="btn-danger" disabled={busyId === item.id} onClick={() => void decide(item, 'rejected')}><ThumbsDown className="h-4 w-4" /> Reject</button>
            </div>
          </div>;
        })}</div>}
    </div>
  );
}
