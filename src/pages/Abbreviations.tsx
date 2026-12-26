import { useState } from 'react';
import { BookMarked, Plus, Pencil, Trash2, X, Database } from 'lucide-react';
import { PageHeader, EmptyState, DemoDataNotice } from '../components/ui/Primitives';
import type { Abbreviation } from '../data/demoData';

interface FormState {
  abbreviation: string;
  fullName: string;
}

const EMPTY_FORM: FormState = { abbreviation: '', fullName: '' };

export default function Abbreviations() {
  const [items, setItems] = useState<Abbreviation[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');

  const startAdd = () => {
    setEditingId('new');
    setForm(EMPTY_FORM);
    setError('');
  };

  const startEdit = (item: Abbreviation) => {
    setEditingId(item.id);
    setForm({ abbreviation: item.abbreviation, fullName: item.fullName });
    setError('');
  };

  const cancel = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError('');
  };

  const save = () => {
    const abbr = form.abbreviation.trim();
    const full = form.fullName.trim();
    if (!abbr || !full) {
      setError('Both abbreviation and full name are required.');
      return;
    }
    const duplicate = items.some(
      (i) => i.abbreviation.toLowerCase() === abbr.toLowerCase() && i.id !== editingId
    );
    if (duplicate) {
      setError('That abbreviation is already saved.');
      return;
    }
    if (editingId === 'new') {
      setItems((prev) => [
        ...prev,
        {
          id: `abbr-${Date.now()}`,
          abbreviation: abbr,
          fullName: full,
          createdAt: new Date().toISOString().slice(0, 10),
        },
      ]);
    } else if (editingId) {
      setItems((prev) =>
        prev.map((i) =>
          i.id === editingId ? { ...i, abbreviation: abbr, fullName: full } : i
        )
      );
    }
    cancel();
  };

  const remove = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    if (editingId === id) cancel();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Abbreviations"
        description="Map advocate abbreviations used in cause lists to their full names."
        actions={
          editingId === null && (
            <button className="btn-primary" onClick={startAdd}>
              <Plus className="h-4 w-4" /> Add Abbreviation
            </button>
          )
        }
      />
      <DemoDataNotice />

      {/* Form */}
      {editingId !== null && (
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              {editingId === 'new' ? 'New abbreviation' : 'Edit abbreviation'}
            </h2>
            <button
              onClick={cancel}
              className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              aria-label="Cancel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="abbr" className="mb-1.5 block text-sm font-medium text-neutral-700 dark:text-neutral-300">
                Abbreviation
              </label>
              <input
                id="abbr"
                className="input"
                placeholder="e.g. AK"
                value={form.abbreviation}
                onChange={(e) => setForm((f) => ({ ...f, abbreviation: e.target.value }))}
                maxLength={12}
              />
            </div>
            <div>
              <label htmlFor="full" className="mb-1.5 block text-sm font-medium text-neutral-700 dark:text-neutral-300">
                Full name
              </label>
              <input
                id="full"
                className="input"
                placeholder="e.g. Aditya Kumar"
                value={form.fullName}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                maxLength={80}
              />
            </div>
          </div>
          {error && (
            <p className="mt-3 text-sm text-red-600 dark:text-red-400" role="alert">
              {error}
            </p>
          )}
          <div className="mt-4 flex gap-2">
            <button className="btn-primary" onClick={save}>
              {editingId === 'new' ? 'Add' : 'Save changes'}
            </button>
            <button className="btn-secondary" onClick={cancel}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* List */}
      {items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<BookMarked className="h-6 w-6" />}
            title="No abbreviations saved"
            description="Abbreviations help identify advocates when cause lists are scanned. Add your first one to see it listed here."
            action={
              editingId === null && (
                <button className="btn-primary" onClick={startAdd}>
                  <Plus className="h-4 w-4" /> Add Abbreviation
                </button>
              )
            }
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="border-b border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-800/50">
                <tr>
                  <th className="table-head px-5 py-3">Abbreviation</th>
                  <th className="table-head px-5 py-3">Full Name</th>
                  <th className="table-head px-5 py-3">Added</th>
                  <th className="table-head px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {items.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
                    <td className="px-5 py-3.5">
                      <span className="badge bg-blue-50 font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
                        {item.abbreviation}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-neutral-900 dark:text-neutral-100">{item.fullName}</td>
                    <td className="px-5 py-3.5 text-neutral-500 dark:text-neutral-400">{item.createdAt}</td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => startEdit(item)}
                          className="rounded-lg p-2 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-300"
                          aria-label={`Edit ${item.abbreviation}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => remove(item.id)}
                          className="rounded-lg p-2 text-neutral-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          aria-label={`Delete ${item.abbreviation}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-2 border-t border-neutral-200 px-5 py-3 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
            <Database className="h-3.5 w-3.5 shrink-0" />
            Saved in this browser session only (local state). Records are not stored on a server and
            will reset when the page reloads.
          </div>
        </div>
      )}
    </div>
  );
}
