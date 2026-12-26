import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, CalendarDays, RefreshCw } from 'lucide-react';
import { PageHeader, EmptyState } from '../components/ui/Primitives';
import { supabase } from '../lib/supabase';

interface Hearing { id: string; case_number: string; petitioner: string | null; respondent: string | null; advocate_abbreviation: string; next_hearing_date: string; hearing_date_source_page: number | null; }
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
export default function HearingCalendar() {
  const today = new Date();
  const [view,setView]=useState({year:today.getFullYear(),month:today.getMonth()});
  const [hearings,setHearings]=useState<Hearing[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [selected,setSelected]=useState('');
  async function load(){if(!supabase){setError('Database connection is not configured.');setLoading(false);return;}
    setLoading(true); const {data,error:err}=await supabase.from('cases').select('id,case_number,petitioner,respondent,advocate_abbreviation,next_hearing_date,hearing_date_source_page').not('next_hearing_date','is',null).order('next_hearing_date');
    if(err)setError(err.message);else{setHearings((data??[]) as Hearing[]);setError('');}setLoading(false);}
  useEffect(()=>{void load();},[]);
  const rows=useMemo(()=>buildMonthMatrix(view.year,view.month),[view]);
  const grouped=useMemo(()=>hearings.reduce<Record<string,Hearing[]>>((acc,h)=>{(acc[h.next_hearing_date]??=[]).push(h);return acc;},{}),[hearings]);
  const selectedHearings=grouped[selected]??[];
  const prev=()=>setView(v=>v.month===0?{year:v.year-1,month:11}:{year:v.year,month:v.month-1});
  const next=()=>setView(v=>v.month===11?{year:v.year+1,month:0}:{year:v.year,month:v.month+1});
  return <div className="space-y-6">
    <PageHeader title="Hearing Calendar" description="Upcoming hearing dates recorded from verified cause-list pages." actions={<button className="btn-secondary" onClick={()=>void load()} disabled={loading}><RefreshCw className="h-4 w-4"/> Refresh</button>}/>
    {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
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
        {loading?<p className="text-sm text-neutral-500">Loading hearings…</p>:selected?<><h3 className="mb-3 text-sm font-semibold">Hearings on {selected}</h3>{selectedHearings.length?selectedHearings.map(h=><div key={h.id} className="border-b py-3 last:border-0 dark:border-neutral-800"><p className="font-medium">{h.case_number}</p><p className="text-sm text-neutral-600 dark:text-neutral-400">{h.petitioner||'Unknown petitioner'} v. {h.respondent||'Unknown respondent'}</p><p className="text-xs text-neutral-500">Advocate {h.advocate_abbreviation} · Source PDF page {h.hearing_date_source_page??'not recorded'}</p></div>):<p className="text-sm text-neutral-500">No saved hearings on this date.</p>}</>:<EmptyState icon={<CalendarDays className="h-6 w-6"/>} title={hearings.length?'Select a date':'No verified hearing dates yet'} description={hearings.length?'Select a highlighted date to see client and case details.':'Add a next hearing date to a case in My Cases after checking its official cause-list PDF.'}/>}
      </div>
    </div>
    <p className="text-xs text-neutral-500">Only manually recorded, source-backed dates appear here. Archive judgment dates are not treated as future hearings.</p>
  </div>;
}
