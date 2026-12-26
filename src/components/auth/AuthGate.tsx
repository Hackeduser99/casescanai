import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Outlet } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { LockKeyhole } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

export default function AuthGate() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (alive) {
        setSession(data.session);
        setLoading(false);
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
    });
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage('');
    const result = mode === 'signup'
      ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/` } })
      : await supabase.auth.signInWithPassword({ email, password });
    if (result.error) setMessage(result.error.message);
    else if (mode === 'signup' && !result.data.session) {
      setMessage('Account created. Check your email to confirm your address, then sign in.');
    }
    setBusy(false);
  }

  if (loading) return <div className="grid min-h-screen place-items-center text-sm text-neutral-500">Loading CaseScan AI…</div>;

  if (!isSupabaseConfigured) {
    return <div className="grid min-h-screen place-items-center bg-neutral-50 p-6 dark:bg-neutral-950">
      <div className="card max-w-lg p-6 text-center">
        <h1 className="text-xl font-bold text-neutral-900 dark:text-white">Connect CaseScan AI</h1>
        <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-300">Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to your Bolt project environment variables, then restart the app.</p>
      </div>
    </div>;
  }

  if (!session) {
    return <main className="grid min-h-screen place-items-center bg-neutral-50 px-4 py-10 dark:bg-neutral-950">
      <form onSubmit={submit} className="card w-full max-w-md space-y-5 p-7">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300"><LockKeyhole /></div>
        <div className="text-center">
          <h1 className="text-2xl font-bold text-neutral-900 dark:text-white">CaseScan AI</h1>
          <p className="mt-1 text-sm text-neutral-500">{mode === 'login' ? 'Sign in to your private workspace' : 'Create your private workspace account'}</p>
        </div>
        <div>
          <label htmlFor="auth-email" className="mb-1.5 block text-sm font-medium">Email</label>
          <input id="auth-email" className="input w-full" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
        </div>
        <div>
          <label htmlFor="auth-password" className="mb-1.5 block text-sm font-medium">Password</label>
          <input id="auth-password" className="input w-full" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} required value={password} onChange={e => setPassword(e.target.value)} />
        </div>
        {message && <p role="status" className="text-sm text-amber-700 dark:text-amber-300">{message}</p>}
        <button className="btn-primary w-full justify-center" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
        <button type="button" className="w-full text-sm text-blue-700 hover:underline dark:text-blue-300" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setMessage(''); }}>
          {mode === 'login' ? 'New here? Create an account' : 'Already have an account? Sign in'}
        </button>
      </form>
    </main>;
  }

  return <Outlet />;
}
