import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Icons } from '../components/Icons';
import { Avatar, Loading, Modal, Spinner, toast } from '../components/ui';
import { applyBrand } from '../lib/theme';
import { papi, getPlatformToken, setPlatformToken, type PAdmin } from './api';

const Dashboard = lazy(() => import('./Dashboard'));
const Workspaces = lazy(() => import('./Workspaces'));
const Plans = lazy(() => import('./Plans'));
const PlatformSettings = lazy(() => import('./PlatformSettings'));
const Admins = lazy(() => import('./Admins'));
const AuditLog = lazy(() => import('./AuditLog'));

const SECTIONS: { id: string; label: string; icon: keyof typeof Icons }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'LayoutGrid' },
  { id: 'workspaces', label: 'Workspaces', icon: 'Layers' },
  { id: 'plans', label: 'Plans', icon: 'Crown' },
  { id: 'settings', label: 'Platform settings', icon: 'Settings' },
  { id: 'admins', label: 'Admin users', icon: 'ShieldCheck' },
  { id: 'audit', label: 'Audit log', icon: 'FileText' },
];
const section = () => window.location.hash.replace(/^#\/?admin\/?/, '').split(/[/?]/)[0] || 'dashboard';

/** SaaS admin panel (#/admin): workspaces, plans, sign-up & email settings, admin users, audit log. */
const AdminApp: React.FC = () => {
  const [admin, setAdmin] = useState<PAdmin | null>(null);
  const [booting, setBooting] = useState(true);
  const [status, setStatus] = useState<{ hasOwner: boolean; codeRequired: boolean } | null>(null);
  const [active, setActive] = useState(section());
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);

  useEffect(() => { applyBrand('#4f46e5'); document.title = 'Admin panel'; }, []);
  useEffect(() => { const h = () => setActive(section()); window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h); }, []);

  const signOut = useCallback(() => { setPlatformToken(null); setAdmin(null); }, []);
  useEffect(() => { window.addEventListener('platform:unauthorized', signOut); return () => window.removeEventListener('platform:unauthorized', signOut); }, [signOut]);

  useEffect(() => {
    (async () => {
      try {
        if (getPlatformToken()) { try { setAdmin((await papi.me()).admin); return; } catch { setPlatformToken(null); } }
        setStatus(await papi.status());
      } catch (e: any) { setStatus({ hasOwner: true, codeRequired: false }); toast.error(e.message); }
      finally { setBooting(false); }
    })();
  }, []);

  const signedIn = (token: string, a: PAdmin) => { setPlatformToken(token); setAdmin({ ...a, id: a.id || a._id }); };
  const go = (id: string) => { window.location.hash = `/admin/${id}`; setMobileOpen(false); };

  if (booting) return <div className="flex h-full items-center justify-center"><Loading label="Opening admin panel…" /></div>;
  if (!admin) return <AdminSignIn status={status} onSignedIn={signedIn} />;

  const sidebar = (
    <aside className="flex h-full w-60 flex-col bg-slate-900 text-slate-300">
      <div className="flex h-16 items-center gap-2.5 border-b border-white/10 px-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white"><Icons.Shield className="h-4 w-4" /></div>
        <div><p className="text-sm font-bold text-white">Admin panel</p><p className="text-[11px] text-slate-400">SaaS platform</p></div>
      </div>
      <nav className="flex-1 space-y-0.5 p-3">
        {SECTIONS.map((s) => {
          const I = Icons[s.icon] as any;
          return (
            <button key={s.id} onClick={() => go(s.id)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition ${active === s.id ? 'bg-white/10 text-white' : 'hover:bg-white/5 hover:text-white'}`}>
              <I className="h-[18px] w-[18px]" />{s.label}
            </button>
          );
        })}
        <a href="#/" className="mt-3 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium hover:bg-white/5 hover:text-white"><Icons.LayoutGrid className="h-[18px] w-[18px]" />Open CRM</a>
      </nav>
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-2.5">
          <Avatar name={admin.name || admin.email} />
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-white">{admin.name || admin.email}</p><p className="text-xs capitalize text-slate-400">{admin.role}</p></div>
          <button onClick={() => setPwOpen(true)} title="Change password" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"><Icons.Lock className="h-4 w-4" /></button>
          <button onClick={signOut} title="Sign out" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-red-400"><Icons.LogOut className="h-4 w-4" /></button>
        </div>
      </div>
    </aside>
  );

  const body = (() => {
    switch (active) {
      case 'workspaces': return <Workspaces admin={admin} />;
      case 'plans': return <Plans />;
      case 'settings': return <PlatformSettings />;
      case 'admins': return <Admins admin={admin} />;
      case 'audit': return <AuditLog />;
      default: return <Dashboard onOpen={go} />;
    }
  })();

  return (
    <div className="flex h-full">
      <div className="hidden lg:block">{sidebar}</div>
      {mobileOpen && <div className="fixed inset-0 z-50 flex lg:hidden"><div className="h-full">{sidebar}</div><div className="flex-1 bg-slate-900/40" onClick={() => setMobileOpen(false)} /></div>}
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center gap-3 border-b border-slate-200 bg-white px-4 lg:hidden">
          <button onClick={() => setMobileOpen(true)} className="rounded p-1.5 text-slate-600 hover:bg-slate-100"><Icons.Menu className="h-5 w-5" /></button>
          <span className="text-sm font-bold">Admin panel</span>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6"><Suspense fallback={<Loading />}><div key={active}>{body}</div></Suspense></div>
      </main>
      {pwOpen && <ChangePassword onClose={() => setPwOpen(false)} />}
    </div>
  );
};

const AdminSignIn: React.FC<{ status: { hasOwner: boolean; codeRequired: boolean } | null; onSignedIn: (t: string, a: PAdmin) => void }> = ({ status, onSignedIn }) => {
  const claim = status && !status.hasOwner;
  const [f, setF] = useState({ email: '', name: '', password: '', code: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const r = claim ? await papi.claim(f) : await papi.login(f.email.trim(), f.password);
      onSignedIn(r.token, r.admin);
    } catch (err: any) { setError(err.message); }
    setBusy(false);
  };
  return (
    <div className="flex min-h-full items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-900 p-4">
      <form onSubmit={submit} className="card w-full max-w-sm p-7">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-white"><Icons.Shield className="h-6 w-6" /></div>
          <h1 className="text-xl font-bold text-slate-900">{claim ? 'Create the platform owner' : 'Admin panel'}</h1>
          <p className="mt-1 text-sm text-slate-500">{claim ? 'This account manages every workspace, plan and sign-up.' : 'Sign in to manage your SaaS platform.'}</p>
        </div>
        <div className="space-y-3.5">
          {claim && <div><label className="label">Your name</label><input className="input" value={f.name} onChange={set('name')} /></div>}
          <div><label className="label">Email</label><input className="input" type="email" required autoFocus autoComplete="username" value={f.email} onChange={set('email')} /></div>
          <div><label className="label">Password</label><input className="input" type="password" required minLength={claim ? 8 : 1} autoComplete={claim ? 'new-password' : 'current-password'} value={f.password} onChange={set('password')} /></div>
          {claim && status?.codeRequired && <div><label className="label">Setup code</label><input className="input font-mono uppercase" required value={f.code} onChange={set('code')} placeholder="XXXX-XXXX" /><p className="mt-1 text-xs text-slate-400">Printed in the backend console when it starts.</p></div>}
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? <Spinner className="h-4 w-4 !text-white" /> : claim ? 'Create owner account' : 'Sign in'}</button>
          <a href="#/" className="block text-center text-xs text-slate-400 hover:text-slate-600">← Back to the CRM</a>
        </div>
      </form>
    </div>
  );
};

const ChangePassword: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await papi.changePassword(cur, next); toast.success('Password changed'); onClose(); } catch (e: any) { toast.error(e.message); }
    setBusy(false);
  };
  return (
    <Modal title="Change password" size="sm" onClose={onClose} footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy || !cur || next.length < 8} onClick={save}>Save</button></>}>
      <div className="space-y-3">
        <div><label className="label">Current password</label><input className="input" type="password" value={cur} onChange={(e) => setCur(e.target.value)} /></div>
        <div><label className="label">New password</label><input className="input" type="password" value={next} onChange={(e) => setNext(e.target.value)} /></div>
      </div>
    </Modal>
  );
};

export default AdminApp;
