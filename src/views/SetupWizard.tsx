import React, { useState } from 'react';
import { api } from '../lib/api';
import { Spinner } from '../components/ui';
import { Icons } from '../components/Icons';
import type { ConnectorTestResult, Settings, SetupDbResult, SetupStatus, User } from '../types';

type Auth = { token: string; user: User; settings: Settings };
type Owner = { email: string; name: string };
type Step = 'db' | 'admin' | 'done';

const Steps: React.FC<{ step: Step }> = ({ step }) => {
  const items: { id: Step; label: string }[] = [{ id: 'db', label: 'Database' }, { id: 'admin', label: 'Platform owner' }, { id: 'done', label: 'Ready' }];
  const at = items.findIndex((i) => i.id === step);
  return (
    <ol className="mb-6 flex items-center justify-center gap-2 text-xs font-semibold">
      {items.map((it, i) => (
        <React.Fragment key={it.id}>
          {i > 0 && <li aria-hidden className={`h-px w-8 ${i <= at ? 'bg-brand-500' : 'bg-slate-200'}`} />}
          <li className={`flex items-center gap-1.5 ${i <= at ? 'text-brand-700' : 'text-slate-400'}`} aria-current={i === at ? 'step' : undefined}>
            <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${i < at ? 'bg-brand-600 text-white' : i === at ? 'border-2 border-brand-600 text-brand-700' : 'border border-slate-300'}`}>{i < at ? <Icons.Check className="h-3 w-3" /> : i + 1}</span>
            {it.label}
          </li>
        </React.Fragment>
      ))}
    </ol>
  );
};

const Alert: React.FC<{ kind: 'error' | 'ok' | 'warn' | 'info'; children: React.ReactNode }> = ({ kind, children }) => {
  const c = { error: 'bg-red-50 text-red-700', ok: 'bg-emerald-50 text-emerald-800', warn: 'bg-amber-50 text-amber-800', info: 'bg-slate-50 text-slate-600' }[kind];
  return <div role={kind === 'error' ? 'alert' : undefined} className={`rounded-lg px-3 py-2 text-sm ${c}`}>{children}</div>;
};

const Secret: React.FC<{ value: string; onChange: (v: string) => void; placeholder?: string; autoComplete?: string; id?: string; autoFocus?: boolean }> = ({ value, onChange, placeholder, autoComplete = 'off', id, autoFocus }) => {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} className="input pr-16" type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete={autoComplete} autoFocus={autoFocus} spellCheck={false} />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-2 my-auto h-7 rounded px-2 text-xs font-semibold text-slate-500 hover:bg-slate-100">{show ? 'Hide' : 'Show'}</button>
    </div>
  );
};

// First run of the SaaS platform: connect the database, then create the platform OWNER (admin panel account).
// Customers then create their own CRM workspaces themselves at #/signup.
export const SetupWizard: React.FC<{
  status: SetupStatus;
  onDone?: (auth: Auth, goTo?: string) => void;   // (kept for compatibility)
  onReady: () => void;                             // setup finished / existing installation → leave the wizard
}> = ({ status, onReady }) => {
  const [step, setStep] = useState<Step>(status.needsAdmin ? 'admin' : 'db');
  const [code, setCode] = useState('');
  const [uri, setUri] = useState('');
  const [tested, setTested] = useState<{ uri: string; r: ConnectorTestResult } | null>(null);
  const [db, setDb] = useState<SetupDbResult | null>(null);
  const [form, setForm] = useState({ companyName: '', username: '', email: '', phone: '', password: '', confirm: '' });
  const [owner, setOwner] = useState<Owner | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const trimmed = uri.trim();
  const testedOk = !!tested && tested.uri === trimmed && tested.r.ok;
  const needCode = !!status.codeRequired;
  const codeMissing = needCode && !code.trim();

  const wrap = async (fn: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await fn(); } catch (e: any) { setError(e?.message || 'Something went wrong'); } finally { setBusy(false); }
  };

  const testDb = () => wrap(async () => { setTested({ uri: trimmed, r: await api.setupTestDb(trimmed, code.trim()) }); });
  const saveDb = () => wrap(async () => {
    const r = await api.setupDb(trimmed, code.trim());
    setDb(r);
    if (r.phase === 'ready') return; // existing workspace → the "sign in" panel below
    setStep('admin');
  });

  const pwMismatch = form.confirm.length > 0 && form.password !== form.confirm;
  const adminReady = form.username.trim().length >= 3 && /\S+@\S+\.\S+/.test(form.email) && form.password.length >= 8 && form.password === form.confirm && !codeMissing;
  const createAdmin = () => wrap(async () => {
    const r = await api.setupAdmin({ code: code.trim(), companyName: form.companyName.trim(), username: form.username.trim(), email: form.email.trim(), phone: '', password: form.password });
    localStorage.setItem('platform_token', r.platformToken); // signed in to the admin panel
    setOwner({ email: r.admin.email, name: r.admin.name });
    setStep('done');
  });

  const shell = (children: React.ReactNode) => (
    <div className="flex min-h-full items-center justify-center bg-gradient-to-br from-brand-50 via-white to-slate-100 p-4">
      <div className="card w-full max-w-lg p-7">
        <div className="mb-5 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-white"><Icons.Sparkles className="h-6 w-6" /></div>
          <h1 className="text-xl font-bold text-slate-900">Welcome — let’s set up your CRM platform</h1>
          <p className="mt-1 text-sm text-slate-500">Two quick steps. Everything else is managed later in the admin panel.</p>
        </div>
        <Steps step={step} />
        {children}
      </div>
    </div>
  );

  // ── Existing workspace found in that database ──
  if (db && db.phase === 'ready') {
    return shell(
      <div className="space-y-4">
        <Alert kind="ok">Connected — this database already has a platform owner or a CRM, so there is nothing to create.</Alert>
        <button className="btn-primary w-full py-2.5" onClick={onReady}>Continue to sign in</button>
      </div>,
    );
  }

  if (step === 'db') {
    return shell(
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (busy || !trimmed || codeMissing) return; testedOk ? saveDb() : testDb(); }}>
        <div>
          <h2 className="text-base font-bold text-slate-900">1 · Connect your database</h2>
          <p className="mt-1 text-sm text-slate-500">The platform and every customer workspace (each in its own database) live on this MongoDB server. Paste its connection string.</p>
        </div>
        {needCode && (
          <div>
            <label className="label" htmlFor="setup-code">Setup code</label>
            <input id="setup-code" className="input font-mono uppercase tracking-wider" value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX" autoComplete="off" autoFocus />
            <p className="mt-1 text-xs text-slate-400">Printed in the console where the CRM server is running (or the <code>SETUP_CODE</code> you configured). It stops strangers from setting up your server.</p>
          </div>
        )}
        <div>
          <label className="label" htmlFor="setup-uri">MongoDB connection string</label>
          <Secret id="setup-uri" value={uri} onChange={(v) => { setUri(v); setError(''); }} placeholder="mongodb+srv://user:password@cluster0.xxxxx.mongodb.net/my_crm?retryWrites=true" autoFocus={!needCode} />
          <details className="mt-2 text-xs text-slate-500">
            <summary className="cursor-pointer font-semibold text-slate-600">Where do I find it?</summary>
            <ul className="mt-1.5 list-disc space-y-1 pl-5">
              <li><b>MongoDB Atlas:</b> Database → <i>Connect</i> → <i>Drivers</i> → copy the string and replace <code>&lt;password&gt;</code> with your database user’s password.</li>
              <li>Put a database name right after the host, e.g. <code>…mongodb.net/<b>my_crm</b>?retryWrites…</code>.</li>
              <li>Atlas → <i>Network Access</i>: allow this server’s IP address.</li>
              <li>Password has special characters (<code>@ : / #</code>)? URL-encode them.</li>
            </ul>
          </details>
        </div>
        {status.canWriteEnv === false && <Alert kind="warn">This server is not allowed to write its <code>.env</code> file, so it cannot remember the connection. Set <code>MONGO_URI</code> in your hosting environment variables and restart instead.</Alert>}
        {tested && tested.uri === trimmed && (
          <div className="space-y-2">
            <Alert kind={tested.r.ok ? 'ok' : 'error'}>{tested.r.ok ? '✓ ' : ''}{tested.r.message}</Alert>
            {tested.r.ok && tested.r.warnings.map((w, i) => <Alert key={i} kind="warn">{w}</Alert>)}
          </div>
        )}
        {error && <Alert kind="error">{error}</Alert>}
        <button className="btn-primary w-full py-2.5" disabled={busy || !trimmed || codeMissing}>
          {busy ? <Spinner className="h-4 w-4 !text-white" /> : testedOk ? 'Save & continue' : 'Test connection'}
        </button>
        {testedOk && <p className="text-center text-xs text-slate-400">A secure login key and an encryption key for your saved credentials are generated and stored in the server’s <code>.env</code> file.</p>}
      </form>,
    );
  }

  if (step === 'admin') {
    return shell(
      <form className="space-y-3.5" onSubmit={(e) => { e.preventDefault(); if (!busy && adminReady) createAdmin(); }}>
        <div>
          <h2 className="text-base font-bold text-slate-900">2 · Create the platform owner</h2>
          <p className="mt-1 text-sm text-slate-500">This account runs the admin panel: customer workspaces, plans, sign-ups and the WhatsApp/Meta app. Customers create their own CRM accounts.</p>
        </div>
        {!db && <Alert kind="ok">✓ Database connected.</Alert>}
        {needCode && status.needsAdmin && (
          <div>
            <label className="label" htmlFor="setup-code2">Setup code</label>
            <input id="setup-code2" className="input font-mono uppercase tracking-wider" value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX" autoComplete="off" />
          </div>
        )}
        <div><label className="label" htmlFor="s-company">Platform name</label><input id="s-company" className="input" value={form.companyName} onChange={(e) => set('companyName')(e.target.value)} placeholder="e.g. Botkovai CRM" autoFocus maxLength={60} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="s-user">Your name</label><input id="s-user" className="input" value={form.username} onChange={(e) => set('username')(e.target.value)} autoComplete="name" /></div>
          <div><label className="label" htmlFor="s-email">Email</label><input id="s-email" className="input" type="email" value={form.email} onChange={(e) => set('email')(e.target.value)} autoComplete="email" placeholder="you@company.com" /></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="s-pw">Password</label><Secret id="s-pw" value={form.password} onChange={set('password')} autoComplete="new-password" placeholder="At least 8 characters" /></div>
          <div><label className="label" htmlFor="s-pw2">Confirm password</label><Secret id="s-pw2" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" /></div>
        </div>
        {pwMismatch && <p className="text-xs text-red-600">The two passwords do not match.</p>}
        {error && <Alert kind="error">{error}</Alert>}
        <button className="btn-primary w-full py-2.5" disabled={busy || !adminReady}>{busy ? <Spinner className="h-4 w-4 !text-white" /> : 'Create owner & finish'}</button>
      </form>,
    );
  }

  // ── done ──
  const generated = db?.generated || [];
  const signupLink = `${window.location.origin}${window.location.pathname}#/signup`;
  return shell(
    <div className="space-y-4">
      <div className="text-center">
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600"><Icons.Check className="h-6 w-6" /></div>
        <h2 className="text-lg font-bold text-slate-900">{form.companyName.trim() ? `${form.companyName.trim()} is ready` : 'Your platform is ready'}</h2>
        <p className="mt-1 text-sm text-slate-500">You are signed in to the admin panel as <b>{owner?.email}</b>.</p>
      </div>
      <ul className="space-y-1.5 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
        <li>✓ Database connected and saved</li>
        <li>✓ Platform owner created</li>
        {generated.length > 0 && <li>✓ Secure keys generated ({generated.join(', ')})</li>}
        <li className="text-slate-500">Next, in the admin panel → Platform settings: your domain, email, AI key and the Meta app for one-click WhatsApp.</li>
      </ul>
      <div className="rounded-lg border border-slate-200 p-3 text-sm">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Customers sign up here</p>
        <code className="block truncate text-xs text-slate-700">{signupLink}</code>
      </div>
      {generated.includes('CONNECTORS_ENC_KEY') && <Alert kind="warn"><b>Back up the server’s <code>.env</code> file.</b> It holds the key that decrypts the credentials saved by you and your customers — without it they would have to be entered again.</Alert>}
      <button className="btn-primary w-full py-2.5" onClick={() => { window.location.hash = '/admin'; onReady(); }}>Open the admin panel</button>
    </div>,
  );
};

export default SetupWizard;
