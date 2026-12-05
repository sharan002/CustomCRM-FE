import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { Spinner } from '../../components/ui';
import { AuthLayout, go, hashParam } from './AuthLayout';

export const ForgotPassword: React.FC = () => {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { setDone((await api.forgotPassword(email.trim())).message); } catch (err: any) { setError(err.message); }
    setBusy(false);
  };
  return (
    <AuthLayout title="Forgot your password?" subtitle={done ? undefined : "Enter your email and we'll send you a reset link."}>
      {done ? (
        <div className="space-y-4">
          <p className="rounded-lg bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">{done}</p>
          <button className="btn-secondary w-full" onClick={() => go('/')}>Back to sign in</button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3.5">
          <div><label className="label">Email</label><input className="input" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button className="btn-primary w-full py-2.5" disabled={busy || !email}>{busy ? <Spinner className="h-4 w-4 !text-white" /> : 'Send reset link'}</button>
          <button type="button" className="btn-ghost w-full" onClick={() => go('/')}>Back to sign in</button>
        </form>
      )}
    </AuthLayout>
  );
};

export const ResetPassword: React.FC = () => {
  const token = hashParam('token');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw !== pw2) { setError('The two passwords do not match.'); return; }
    setBusy(true); setError('');
    try { setDone((await api.resetPassword(token, pw)).message); } catch (err: any) { setError(err.message); }
    setBusy(false);
  };
  if (!token) return <AuthLayout title="Reset password"><p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">This link is incomplete. Open the link from your email again.</p><button className="btn-secondary w-full" onClick={() => go('/forgot-password')}>Ask for a new link</button></AuthLayout>;
  return (
    <AuthLayout title="Choose a new password">
      {done ? (
        <div className="space-y-4">
          <p className="rounded-lg bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">{done}</p>
          <button className="btn-primary w-full" onClick={() => go('/')}>Sign in</button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3.5">
          <div><label className="label">New password</label><input className="input" type="password" required minLength={8} autoFocus autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
          <div><label className="label">Repeat password</label><input className="input" type="password" required minLength={8} autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button className="btn-primary w-full py-2.5" disabled={busy || !pw || !pw2}>{busy ? <Spinner className="h-4 w-4 !text-white" /> : 'Save password'}</button>
          {/expired|invalid/i.test(error) && <button type="button" className="btn-ghost w-full" onClick={() => go('/forgot-password')}>Ask for a new link</button>}
        </form>
      )}
    </AuthLayout>
  );
};

export const VerifyEmail: React.FC<{ signedIn: boolean }> = ({ signedIn }) => {
  const token = hashParam('token');
  const [state, setState] = useState<{ ok: boolean; message: string } | null>(null);
  useEffect(() => {
    if (!token) { setState({ ok: false, message: 'This link is incomplete. Open the link from your email again.' }); return; }
    api.verifyEmail(token).then((r) => setState({ ok: true, message: r.message })).catch((e) => setState({ ok: false, message: e.message }));
  }, [token]);
  return (
    <AuthLayout title="Confirm your email">
      {!state ? <div className="flex justify-center py-4"><Spinner /></div> : (
        <div className="space-y-4">
          <p className={`rounded-lg px-3 py-2.5 text-sm ${state.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{state.message}</p>
          <button className="btn-primary w-full" onClick={() => go(signedIn ? '/dashboard' : '/')}>{signedIn ? 'Open my CRM' : 'Sign in'}</button>
        </div>
      )}
    </AuthLayout>
  );
};
