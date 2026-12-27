import { useEffect, useState } from 'react';
import { CalendarDays, RefreshCw, FileText } from 'lucide-react';
import { PageHeader, EmptyState, Badge } from '../components/ui/Primitives';
import { supabase } from '../lib/supabase';
interface Hearing { id:string; hearing_date:string; verification_status:string; source_type:string; source_page:number|null; source_checked_at:string|null; cases:{case_number:string;petitioner:string|null;respondent:string|null;advocate_abbreviation:string}; }
function todayLocal(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
export default function DailyReports(){
 const [date,setDate]=useState(todayLocal());const [hearings,setHearings]=useState<Hearing[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState('');
 async function load(){if(!supabase){setError('Database connection is not configured.');setLoading(false);return;}setLoading(true);
 const {data,error:err}=await supabase.from('hearings').select('id,hearing_date,verification_status,source_type,source_page,source_checked_at,cases!inner(case_number,petitioner,respondent,advocate_abbreviation)').eq('is_current',true).eq('hearing_date',date).neq('verification_status','superseded').order('hearing_date');
 if(err)setError(err.message);else{setHearings((data??[]) as unknown as Hearing[]);setError('');}setLoading(false);}
 useEffect(()=>{void load();},[date]);
 return <div className="space-y-6">
  <PageHeader title="Daily Reports" description="Cases listed for a selected date, with source and verification freshness." actions={<button className="btn-secondary" onClick={()=>void load()} disabled={loading}><RefreshCw className="h-4 w-4"/> Refresh</button>}/>
  <div className="card space-y-4 p-5"><label className="block text-sm font-medium">Report date<input type="date" className="input mt-1 sm:max-w-xs" value={date} onChange={e=>setDate(e.target.value)}/></label>
   <div className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800"><div className="flex items-center justify-between gap-2"><h2 className="font-semibold">Hearings for {date}</h2><span className="text-xs text-neutral-500">{hearings.length} case{hearings.length===1?'':'s'}</span></div>
    {error&&<p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    {loading?<p className="py-6 text-sm text-neutral-500">Loading report…</p>:hearings.length===0?<div className="py-6"><EmptyState icon={<CalendarDays className="h-6 w-6"/>} title="No hearing records for this date" description="No matching records are currently stored in the hearing register. This does not prove that the court has no listings."/></div>:
    <div className="mt-3 divide-y dark:divide-neutral-800">{hearings.map(h=><div key={h.id} className="py-3"><p className="font-semibold">{h.cases.petitioner||'Unknown client'} <span className="font-normal text-neutral-400">v.</span> {h.cases.respondent||'Unknown respondent'}</p><p className="mt-1 text-sm">{h.cases.case_number}</p><p className="text-xs text-neutral-500">Advocate {h.cases.advocate_abbreviation} · {h.source_type.replaceAll('_',' ')}{h.source_page?` · page ${h.source_page}`:''}</p><div className="mt-2 flex flex-wrap items-center gap-2"><Badge className={h.verification_status==='verified'?'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300':h.verification_status==='unverified_cache'?'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400':'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'}>{h.verification_status.replaceAll('_',' ')}</Badge>{h.source_checked_at&&<span className="text-[11px] text-neutral-500">Checked {new Date(h.source_checked_at).toLocaleString()}</span>}</div></div>)}</div>}
   </div>
   <p className="text-xs text-neutral-500">This report reads from the hearings register. Failed refreshes do not erase cached hearing dates or imply that a case was not listed.</p>
  </div>
  <div className="text-xs text-neutral-500"><FileText className="mr-1 inline h-3.5 w-3.5"/>Report preview is live from the hearing register; PDF export and automatic 18:00 delivery remain separate tasks.</div>
 </div>;
}
