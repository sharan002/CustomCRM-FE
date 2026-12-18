import React, { useState } from 'react';
import { api } from '../lib/api';
import { Spinner } from '../components/ui';
import { AuthLayout, go, usePublicBrand } from './auth/AuthLayout';
import type { Settings, User } from '../types';

// Sign in with email (or username) + password. The server finds the workspace from the email; when the same email
// and password open several workspaces, the user picks one.
export const Login: React.FC<{ onLogin: (token: string, user: User, settings: Settings) => void; notice?: string }> = ({ onLogin, notice }) => {
  const brand = usePublicBrand();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [choices, setChoices] = useState<{ slug: string; name: string }[] | null>(null);

  const signIn = async (workspace?: string) => {
    setBusy(true); setError('');
    const r = await api.login(username.trim(), password, workspace);
    setBusy(false);
    if (r.success) { onLogin(r.accessToken, r.user, r.settings); return; }
    if (r.chooseWorkspace) { setChoices(r.workspaces || []); return; }
    setChoices(null);
    setError(r.message || 'Login failed');
  };
  const submit = (e: React.FormEvent) => { e.preventDefault(); signIn(); };

  if (choices) {
    return (
      <AuthLayout title="Choose a workspace" subtitle={<>Your email belongs to {choices.length} workspaces.</>}>
        <div className="space-y-2">
          {choices.map((w) => (
            <button key={w.slug} disabled={busy} onClick={() => signIn(w.slug)} className="flex w-full items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-left transition hover:border-brand-500 hover:bg-brand-50">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">{(w.name || '?')[0]}</span>
              <span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-800">{w.name}</span><span className="block truncate text-xs text-slate-400">{w.slug}</span></span>
            </button>
          ))}
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button className="btn-ghost w-full" onClick={() => setChoices(null)}>Back</button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={brand?.platform?.name || brand?.name || 'CRM'} subtitle={brand?.tagline || 'Sign in to your workspace'}>
      <form onSubmit={submit} className="space-y-3.5">
        {notice && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{notice}</p>}
        <div><label className="label">Email</label><input className="input" autoFocus autoComplete="username" placeholder="you@company.com" value={username} onChange={(e) => setUsername(e.target.value)} /></div>
        <div>
          <div className="flex items-center justify-between"><label className="label">Password</label><button type="button" onClick={() => go('/forgot-password')} className="mb-1 text-xs font-medium text-brand-600 hover:underline">Forgot password?</button></div>
          <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button className="btn-primary w-full py-2.5" disabled={busy || !username || !password}>{busy ? <Spinner className="h-4 w-4 !text-white" /> : 'Sign in'}</button>
        {brand?.platform?.signupEnabled && (
          <p className="pt-1 text-center text-sm text-slate-500">New here? <button type="button" onClick={() => go('/signup')} className="font-semibold text-brand-600 hover:underline">Create your Own CRM</button></p>
        )}
      </form>
    </AuthLayout>
  );
};
