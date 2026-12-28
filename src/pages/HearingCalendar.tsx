import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, CalendarDays, RefreshCw } from 'lucide-react';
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


interface Hearing {
  id: string; hearing_date: string; verification_status: string; source_type: string;
  source_page: number | null; source_checked_at: string | null; source_reference: string | null; source_url: string | null;
  cases: { id: string; case_number: string; petitioner: string | null; respondent: string | null; advocate_abbreviation: string; };
}
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
function buildMonthMatrix(year: number, month: number): (number | null)[][] {
  const start = new Date(year, month, 1).getDay(); const total = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(start).fill(null)];
  for (let d=1;d<=total;d++) cells.push(d);
  while(cells.length%7) cells.push(null);
  return Array.from({length:cells.length/7},(_,i)=>cells.slice(i*7,i*7+7));
}
function localDateKey(year:number,month:number,day:number){return `${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;}
function sourceLabel(source:string){return ({provider_case_detail:'Case detail provider',official_cause_list:'Board-listed',email_notice:'Email notice',sms_notice:'SMS notice',manual_verified:'Manually verified',uploaded_pdf:'Uploaded PDF',legacy_import:'Previously saved date'} as Record<string,string>)[source]??source;}
export default function HearingCalendar() {
  const today = new Date();
  const [view,setView]=useState({year:today.getFullYear(),month:today.getMonth()});
  const [hearings,setHearings]=useState<Hearing[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [selected,setSelected]=useState('');
  const [officialSyncing,setOfficialSyncing]=useState(false);
  const [officialSyncMessage,setOfficialSyncMessage]=useState('');
  async function load(){if(!supabase){setError('Database connection is not configured.');setLoading(false);return;}
    setLoading(true);
    const {data,error:err}=await supabase.from('hearings').select('id,hearing_date,verification_status,source_type,source_page,source_checked_at,source_reference,source_url,cases!inner(id,case_number,petitioner,respondent,advocate_abbreviation)').eq('is_current',true).neq('verification_status','superseded').order('hearing_date');
    if(err)setError(err.message);else{setHearings((data??[]) as unknown as Hearing[]);setError('');}setLoading(false);}
  async function runOfficialListSync(force = false) {
    if (!supabase) return;
    setOfficialSyncing(true);
    setOfficialSyncMessage('');
    try {
      const result = await refreshOfficialCauseLists(supabase, force);
      const count = result.updated_count ?? 0;
      setOfficialSyncMessage(formatOfficialRefreshMessage(result));
      if (count > 0) await load();
    } catch (caught) {
      setOfficialSyncMessage(caught instanceof Error ? caught.message : 'Official cause-list refresh failed.');
    } finally {
      setOfficialSyncing(false);
    }
  }
  useEffect(()=>{void load();void runOfficialListSync(false);},[]);
  const rows=useMemo(()=>buildMonthMatrix(view.year,view.month),[view]);
  const grouped=useMemo(()=>hearings.reduce<Record<string,Hearing[]>>((acc,h)=>{(acc[h.hearing_date]??=[]).push(h);return acc;},{}),[hearings]);
  const selectedHearings=grouped[selected]??[];
  const prev=()=>setView(v=>v.month===0?{year:v.year-1,month:11}:{year:v.year,month:v.month-1});
  const next=()=>setView(v=>v.month===11?{year:v.year+1,month:0}:{year:v.year,month:v.month+1});
  return <div className="space-y-6">
    <PageHeader title="Hearing Calendar" description="Upcoming hearings, including source-backed dates found on official court boards." actions={<div className="flex flex-wrap gap-2"><button className="btn-secondary" onClick={()=>void load()} disabled={loading}><RefreshCw className="h-4 w-4"/> Refresh calendar</button><button className="btn-primary" onClick={()=>void runOfficialListSync(true)} disabled={officialSyncing}><RefreshCw className={`h-4 w-4 ${officialSyncing?'animate-spin':''}`}/>{officialSyncing?'Checking lists…':'Sync official lists'}</button></div>}/>
    {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
    {officialSyncMessage&&<p role="status" className="rounded-lg bg-neutral-50 px-3 py-2 text-sm text-neutral-600 dark:bg-neutral-900 dark:text-neutral-300">{officialSyncMessage}</p>}
    <p className="text-xs text-neutral-500">Automatic checks run when this calendar or My Cases is opened, at most once every four hours per browser. No background check runs while the app is closed.</p>
    <div className="card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
        <h2 className="font-semibold">{MONTHS[view.month]} {view.year}</h2>
        <div className="flex gap-2"><button className="btn-secondary" onClick={prev}><ChevronLeft className="h-4 w-4"/></button><button className="btn-secondary" onClick={()=>{setView({year:today.getFullYear(),month:today.getMonth()});setSelected('');}}>Today</button><button className="btn-secondary" onClick={next}><ChevronRight className="h-4 w-4"/></button></div>
      </div>
      <div className="grid grid-cols-7 border-b border-neutral-200 dark:border-neutral-800">{WEEKDAYS.map(d=><div key={d} className="px-1 py-2 text-center text-xs text-neutral-500">{d}</div>)}</div>
      <div className="grid grid-cols-7">{rows.flat().map((day,i)=>{const key=day?localDateKey(view.year,view.month,day):'';const count=grouped[key]?.length??0;return <button key={i} disabled={!day} onClick={()=>setSelected(key)} className={`min-h-16 border-b border-r p-2 text-left text-sm dark:border-neutral-800 ${selected===key?'bg-blue-50 dark:bg-blue-950/30':''}`}>
        {day&&<><span className={key===localDateKey(today.getFullYear(),today.getMonth(),today.getDate())?'font-bold text-blue-600':''}>{day}</span>{count>0&&<span className="mt-1 block rounded bg-blue-100 px-1 text-[10px] text-blue-800 dark:bg-blue-900 dark:text-blue-200">{count} hearing{count===1?'':'s'}</span>}</>}
      </button>;})}</div>
      <div className="border-t border-neutral-200 p-4 dark:border-neutral-800">
        {loading?<p className="text-sm text-neutral-500">Loading hearings…</p>:selected?<><h3 className="mb-3 text-sm font-semibold">Hearings on {selected}</h3>{selectedHearings.length?selectedHearings.map(h=><div key={h.id} className="border-b py-3 last:border-0 dark:border-neutral-800"><p className="font-medium">{h.cases.case_number}</p><p className="text-sm text-neutral-600 dark:text-neutral-400">{h.cases.petitioner||'Unknown petitioner'} v. {h.cases.respondent||'Unknown respondent'}</p><p className="text-xs text-neutral-500">Advocate {h.cases.advocate_abbreviation} · {sourceLabel(h.source_type)}{h.source_type==='official_cause_list'&&h.source_reference?` · ${h.source_reference.split('|')[1]?.trim()||'Cause list'}`:''}{h.source_page? ` · page ${h.source_page}`:''}</p><div className="mt-2 flex flex-wrap items-center gap-2"><Badge className={h.verification_status==='verified'?'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300':h.verification_status==='unverified_cache'?'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400':'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'}>{h.verification_status.replaceAll('_',' ')}</Badge>{h.source_checked_at&&<span className="text-[11px] text-neutral-500">Checked {new Date(h.source_checked_at).toLocaleString()}</span>}{h.source_url&&<a className="text-[11px] text-blue-600 underline dark:text-blue-400" href={h.source_url} target="_blank" rel="noreferrer">View source PDF</a>}</div></div>):<p className="text-sm text-neutral-500">No saved hearings on this date.</p>}</>:<EmptyState icon={<CalendarDays className="h-6 w-6"/>} title={hearings.length?'Select a date':'No hearing records yet'} description={hearings.length?'Select a highlighted date to see client and case details.':'Verified and source-backed hearing records will appear here.'}/>}
      </div>
    </div>
    <p className="text-xs text-neutral-500">Official list matches are labelled Board-listed and remain source-backed, not independently verified. Historical archive judgment dates are never used as future hearings.</p>
  </div>;
}
