import { useCallback, useEffect, useState } from 'react';
import { BookMarked, Plus, Pencil, Trash2, X, Database } from 'lucide-react';
import { PageHeader, EmptyState } from '../components/ui/Primitives';
import { supabase } from '../lib/supabase';

interface AbbreviationRow {
  id: string;
  abbreviation: string;
  full_name: string;
  created_at: string;
}
interface FormState { abbreviation: string; fullName: string; }
const EMPTY_FORM: FormState = { abbreviation: '', fullName: '' };

export default function Abbreviations() {
  const [items, setItems] = useState<AbbreviationRow[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadItems = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    const { data, error: loadError } = await supabase
      .from('advocate_abbreviations')
      .select('id, abbreviation, full_name, created_at')
      .order('created_at', { ascending: false });
    if (loadError) setError(loadError.message);
    else setItems(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { void loadItems(); }, [loadItems]);

  const startAdd = () => { setEditingId('new'); setForm(EMPTY_FORM); setError(''); };
  const startEdit = (item: AbbreviationRow) => {
    setEditingId(item.id);
    setForm({ abbreviation: item.abbreviation, fullName: item.full_name });
    setError('');
  };
  const cancel = () => { setEditingId(null); setForm(EMPTY_FORM); setError(''); };

  const save = async () => {
    if (!supabase) return;
    const abbreviation = form.abbreviation.trim();
    const fullName = form.fullName.trim();
    if (!abbreviation || !fullName) { setError('Both abbreviation and full name are required.'); return; }
    setSaving(true);
    setError('');
    let result;
    if (editingId === 'new') {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        setError('Your session could not be verified. Please sign in again.');
        setSaving(false);
        return;
      }
      result = await supabase.from('advocate_abbreviations').insert({
        user_id: userData.user.id, abbreviation, full_name: fullName,
      });
    } else if (editingId) {
      result = await supabase.from('advocate_abbreviations')
        .update({ abbreviation, full_name: fullName }).eq('id', editingId);
    }
    if (result?.error) setError(result.error.code === '23505' ? 'That abbreviation already exists in your workspace.' : result.error.message);
    else { cancel(); await loadItems(); }
    setSaving(false);
  };

  const remove = async (id: string) => {
    if (!supabase) return;
    const { error: deleteError } = await supabase.from('advocate_abbreviations').delete().eq('id', id);
    if (deleteError) setError(deleteError.message);
    else { if (editingId === id) cancel(); await loadItems(); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Abbreviations" description="Map advocate abbreviations used in cause lists to their full names."
        actions={editingId === null && <button className="btn-primary" onClick={startAdd}><Plus className="h-4 w-4" /> Add Abbreviation</button>} />
      {editingId !== null && (
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">{editingId === 'new' ? 'New abbreviation' : 'Edit abbreviation'}</h2>
            <button onClick={cancel} className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800" aria-label="Cancel"><X className="h-4 w-4" /></button>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div><label htmlFor="abbr" className="mb-1.5 block text-sm font-medium">Abbreviation</label>
              <input id="abbr" className="input" placeholder="e.g. AK" value={form.abbreviation} onChange={e => setForm(f => ({ ...f, abbreviation: e.target.value }))} maxLength={12} /></div>
            <div><label htmlFor="full" className="mb-1.5 block text-sm font-medium">Full name</label>
              <input id="full" className="input" placeholder="e.g. Aditya Kumar" value={form.fullName} onChange={e => setForm(f => ({ ...f, fullName: e.target.value }))} maxLength={80} /></div>
          </div>
          {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}
          <div className="mt-4 flex gap-2">
            <button className="btn-primary" onClick={() => void save()} disabled={saving}>{saving ? 'Saving…' : editingId === 'new' ? 'Add' : 'Save changes'}</button>
            <button className="btn-secondary" onClick={cancel} disabled={saving}>Cancel</button>
          </div>
        </div>
      )}
      {error && editingId === null && <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}
      {loading ? <div className="card p-8 text-center text-sm text-neutral-500">Loading saved abbreviations…</div> :
        items.length === 0 ? <div className="card"><EmptyState icon={<BookMarked className="h-6 w-6" />} title="No abbreviations saved" description="Add an advocate abbreviation. It will be stored securely in your account." action={editingId === null && <button className="btn-primary" onClick={startAdd}><Plus className="h-4 w-4" /> Add Abbreviation</button>} /></div> :
        <div className="card overflow-hidden">
          <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm">
            <thead className="border-b border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-800/50"><tr>
              <th className="table-head px-5 py-3">Abbreviation</th><th className="table-head px-5 py-3">Full Name</th><th className="table-head px-5 py-3">Added</th><th className="table-head px-5 py-3 text-right">Actions</th>
            </tr></thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">{items.map(item => <tr key={item.id} className="transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
              <td className="px-5 py-3.5"><span className="badge bg-blue-50 font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">{item.abbreviation}</span></td>
              <td className="px-5 py-3.5 text-neutral-900 dark:text-neutral-100">{item.full_name}</td>
              <td className="px-5 py-3.5 text-neutral-500 dark:text-neutral-400">{new Date(item.created_at).toLocaleDateString()}</td>
              <td className="px-5 py-3.5"><div className="flex justify-end gap-1">
                <button onClick={() => startEdit(item)} className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800" aria-label={`Edit ${item.abbreviation}`}><Pencil className="h-4 w-4" /></button>
                <button onClick={() => void remove(item.id)} className="rounded-lg p-2 text-neutral-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50" aria-label={`Delete ${item.abbreviation}`}><Trash2 className="h-4 w-4" /></button>
              </div></td>
            </tr>)}</tbody>
          </table></div>
          <div className="flex items-center gap-2 border-t border-neutral-200 px-5 py-3 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400"><Database className="h-3.5 w-3.5 shrink-0" /> Saved securely in your CaseScan AI database.</div>
        </div>}
    </div>
  );
}
