import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../../lib/api';
import { Icons } from '../../components/Icons';
import { Spinner } from '../../components/ui';
import { AuthLayout, go } from './AuthLayout';
import type { SaasConfig, SaasPlan, Settings, User } from '../../types';

const FEATURE_LABELS: Record<string, string> = {
  whatsapp: 'Full CRM & WhatsApp inbox',
  metaAds: 'Meta Ads lead sync',
  ai: 'AI replies, mentor & sales training',
  attendance: 'Owner pulse & attendance',
  hr: 'HR portal & add-on modules',
};
const money = (p: SaasPlan) => (p.price === 0 ? 'Free' : `${p.currency === 'INR' ? '₹' : p.currency === 'USD' ? '$' : p.currency === 'EUR' ? '€' : `${p.currency} `}${p.price.toLocaleString()}/${p.interval === 'year' ? 'yr' : 'mo'}`);
const limit = (n: number, what: string) => (n ? `Up to ${n.toLocaleString()} ${what}` : `Unlimited ${what}`);

// Public sign-up: a new company gets its own CRM workspace and is signed in straight away.
export const Signup: React.FC<{ onLogin: (token: string, user: User, settings: Settings) => void }> = ({ onLogin }) => {
  const [cfg, setCfg] = useState<SaasConfig | null>(null);
  const [cfgError, setCfgError] = useState('');
  const [f, setF] = useState({ companyName: '', name: '', email: '', password: '', phone: '', companyWebsite: '', plan: '', website: '' });
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  useEffect(() => {
    api.saasConfig().then((c) => { setCfg(c); setF((x) => ({ ...x, plan: x.plan || c.defaultPlan || c.plans[0]?.key || '' })); }).catch((e) => setCfgError(e.message));
  }, []);
  const plan = useMemo(() => cfg?.plans.find((p) => p.key === f.plan) || null, [cfg, f.plan]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    const r = await api.signup({ ...f, phone: f.phone.trim() });
    setBusy(false);
    if (r.success && r.accessToken) { window.location.hash = '/dashboard'; onLogin(r.accessToken, r.user, r.settings); return; }
    if (r.success && r.verificationRequired) { setSent(r.message); return; }
    setError(r.message || 'Could not create your workspace');
  };

  if (cfgError) return <AuthLayout title="Sign up"><p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{cfgError}</p></AuthLayout>;
  if (!cfg) return <AuthLayout title="Create your OwnCRM"><div className="flex justify-center py-6"><Spinner /></div></AuthLayout>;
  if (!cfg.signupEnabled) {
    return (
      <AuthLayout title="Sign-ups are closed" subtitle="New workspaces cannot be created right now.">
        {cfg.supportEmail && <p className="mb-4 text-center text-sm text-slate-600">Contact <a className="font-semibold text-brand-600" href={`mailto:${cfg.supportEmail}`}>{cfg.supportEmail}</a> for access.</p>}
        <button className="btn-secondary w-full" onClick={() => go('/')}>Back to sign in</button>
      </AuthLayout>
    );
  }
  if (sent) {
    return (
      <AuthLayout title="Check your inbox" subtitle={sent}>
        <div className="mb-5 flex justify-center"><span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600"><Icons.Send className="h-6 w-6" /></span></div>
        <button className="btn-primary w-full" onClick={() => go('/')}>Go to sign in</button>
      </AuthLayout>
    );
  }

  const aside = (
    <div className="flex h-full flex-col">
      <h2 className="text-2xl font-bold leading-tight">Your own CRM,<br />ready in seconds.</h2>
      <p className="mt-2 text-sm text-white/80">{cfg.trialDays > 0 ? `Start free for ${cfg.trialDays} days — no card needed.` : 'Get started in under a minute.'}</p>
      <div className="mt-6 space-y-2">
        {cfg.plans.map((p) => (
          <button type="button" key={p.key} onClick={() => setF((x) => ({ ...x, plan: p.key }))}
            className={`w-full rounded-xl border px-4 py-3 text-left transition ${f.plan === p.key ? 'border-white bg-white/15' : 'border-white/25 hover:bg-white/10'}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold">{p.name}</span>
                {p.key === 'growth' && <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Most Popular</span>}
              </div>
              <span className="text-sm font-semibold">{money(p)}</span>
            </div>
            {p.description && <p className="mt-0.5 text-xs text-white/75">{p.description}</p>}
          </button>
        ))}
      </div>
      {plan && (
        <ul className="mt-5 space-y-1.5 text-sm text-white/90">
          <li className="flex items-center gap-2"><Icons.Check className="h-4 w-4" />{limit(plan.maxUsers, 'users')}</li>
          <li className="flex items-center gap-2"><Icons.Check className="h-4 w-4" />{limit(plan.maxLeads, 'leads')}</li>
          <li className="flex items-center gap-2"><Icons.Check className="h-4 w-4" />Pipelines, custom fields & reports</li>
          {Object.entries(plan.features).filter(([, on]) => on).map(([k]) => <li key={k} className="flex items-center gap-2"><Icons.Check className="h-4 w-4" />{FEATURE_LABELS[k] || k}</li>)}
        </ul>
      )}
    </div>
  );

  return (
    <AuthLayout title="Create your Own CRM" subtitle="Sign up with your work email" wide aside={aside}>
      <form onSubmit={submit} className="space-y-3.5">
        <div><label className="label">Admin Name</label><input className="input" autoFocus required maxLength={60} autoComplete="name" value={f.name} onChange={set('name')} /></div>
        <div><label className="label">Mobile No</label><input className="input" type="tel" required autoComplete="tel" value={f.phone} onChange={set('phone')} placeholder="+91 98765 43210" /></div>
        <div><label className="label">Email</label><input className="input" type="email" required autoComplete="email" value={f.email} onChange={set('email')} placeholder="you@company.com" /></div>
        <div>
          <label className="label">Password</label>
          <div className="relative">
            <input className="input pr-10" type={showPw ? 'text' : 'password'} required minLength={8} autoComplete="new-password" value={f.password} onChange={set('password')} placeholder="At least 8 characters" />
            <button type="button" onClick={() => setShowPw((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600" title={showPw ? 'Hide' : 'Show'}><Icons.Eye className="h-4 w-4" /></button>
          </div>
        </div>
        <div><label className="label">Company name</label><input className="input" required maxLength={80} value={f.companyName} onChange={set('companyName')} placeholder="Acme Pvt Ltd" /></div>
        <div><label className="label">Website</label><input className="input" type="url" required autoComplete="url" value={f.companyWebsite} onChange={set('companyWebsite')} placeholder="https://company.com" /></div>
        <div className="md:hidden">
          <label className="label">Plan</label>
          <select className="input" value={f.plan} onChange={(e) => setF((x) => ({ ...x, plan: e.target.value }))}>{cfg.plans.map((p) => <option key={p.key} value={p.key}>{p.name} — {money(p)}</option>)}</select>
        </div>
        {/* honeypot: hidden from people, filled in by bots */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} className="hidden" aria-hidden="true" />
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? <Spinner className="h-4 w-4 !text-white" /> : plan && plan.price > 0 && cfg.trialDays > 0 ? `Start ${cfg.trialDays}-day free trial` : 'Create my CRM'}</button>
        <p className="text-center text-sm text-slate-500">Already have an account? <button type="button" onClick={() => go('/')} className="font-semibold text-brand-600 hover:underline">Sign in</button></p>
      </form>
    </AuthLayout>
  );
};
