import { useEffect, useState } from 'react';
import { CalendarDays, RefreshCw, FileText } from 'lucide-react';
import { PageHeader, EmptyState } from '../components/ui/Primitives';
import { supabase } from '../lib/supabase';
interface Hearing { id:string; case_number:string; petitioner:string|null; respondent:string|null; advocate_abbreviation:string; next_hearing_date:string; hearing_date_source_page:number|null; }
function todayLocal(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
export default function DailyReports(){
 const [date,setDate]=useState(todayLocal());const [hearings,setHearings]=useState<Hearing[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState('');
 async function load(){if(!supabase){setError('Database connection is not configured.');setLoading(false);return;}setLoading(true);
 const {data,error:err}=await supabase.from('cases').select('id,case_number,petitioner,respondent,advocate_abbreviation,next_hearing_date,hearing_date_source_page').eq('next_hearing_date',date).order('case_number');
 if(err)setError(err.message);else{setHearings((data??[]) as Hearing[]);setError('');}setLoading(false);}
 useEffect(()=>{void load();},[date]);
 return <div className="space-y-6">
  <PageHeader title="Daily Reports" description="A date-wise list of cases scheduled for hearing, with client names and source-page traceability." actions={<button className="btn-secondary" onClick={()=>void load()} disabled={loading}><RefreshCw className="h-4 w-4"/> Refresh</button>}/>
  <div className="card space-y-4 p-5"><label className="block text-sm font-medium">Report date<input type="date" className="input mt-1 sm:max-w-xs" value={date} onChange={e=>setDate(e.target.value)}/></label>
   <div className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800"><div className="flex items-center justify-between gap-2"><h2 className="font-semibold">Hearings for {date}</h2><span className="text-xs text-neutral-500">{hearings.length} case{hearings.length===1?'':'s'}</span></div>
    {error&&<p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    {loading?<p className="py-6 text-sm text-neutral-500">Loading report…</p>:hearings.length===0?<div className="py-6"><EmptyState icon={<CalendarDays className="h-6 w-6"/>} title="No verified hearings for this date" description="Once a next hearing date is recorded in My Cases from an official cause list, the case will appear here."/></div>:
    <div className="mt-3 divide-y dark:divide-neutral-800">{hearings.map(h=><div key={h.id} className="py-3"><p className="font-semibold">{h.petitioner||'Unknown client'} <span className="font-normal text-neutral-400">v.</span> {h.respondent||'Unknown respondent'}</p><p className="mt-1 text-sm">{h.case_number}</p><p className="text-xs text-neutral-500">Advocate {h.advocate_abbreviation} · Source PDF page {h.hearing_date_source_page??'not recorded'}</p></div>)}</div>}
   </div>
   <p className="text-xs text-neutral-500">This report uses only saved next-hearing dates. It does not infer dates from old judgments or missing cause-list entries.</p>
  </div>
  <div className="text-xs text-neutral-500"><FileText className="mr-1 inline h-3.5 w-3.5"/>Report preview is live from your case register; PDF export and automatic 18:00 delivery are not enabled yet.</div>
 </div>;
}
