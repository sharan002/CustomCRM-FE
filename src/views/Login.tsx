import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { applyBrand } from '../lib/theme';
import { Spinner } from '../components/ui';
import type { Settings, User } from '../types';

export const Login: React.FC<{ onLogin: (token: string, user: User, settings: Settings) => void }> = ({ onLogin }) => {
  const [brand, setBrand] = useState<{ name: string; tagline: string; logoUrl: string; primaryColor: string } | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/public/brand').then((r) => { setBrand(r.brand); applyBrand(r.brand.primaryColor); document.title = r.brand.name; }).catch(() => {});
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    const r = await api.login(username.trim(), password);
    setBusy(false);
    if (r.success) onLogin(r.accessToken, r.user, r.settings);
    else setError(r.message || 'Login failed');
  };

  return (
    <div className="flex min-h-full items-center justify-center bg-gradient-to-br from-brand-50 via-white to-slate-100 p-4">
      <form onSubmit={submit} className="card w-full max-w-sm p-7">
        <div className="mb-6 text-center">
          {brand?.logoUrl ? <img src={brand.logoUrl} alt="" className="mx-auto mb-3 h-12 object-contain" /> : <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-xl font-bold text-white">{(brand?.name || 'C')[0]}</div>}
          <h1 className="text-xl font-bold text-slate-900">{brand?.name || 'CRM'}</h1>
          <p className="mt-1 text-sm text-slate-500">{brand?.tagline || 'Sign in to continue'}</p>
        </div>
        <div className="space-y-3.5">
          <div><label className="label">Username or email</label><input className="input" autoFocus autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} /></div>
          <div><label className="label">Password</label><input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button className="btn-primary w-full py-2.5" disabled={busy || !username || !password}>{busy ? <Spinner className="h-4 w-4 !text-white" /> : 'Sign in'}</button>
        </div>
      </form>
    </div>
  );
};
