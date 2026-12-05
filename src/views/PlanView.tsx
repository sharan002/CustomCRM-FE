import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Icons } from '../components/Icons';
import { Card, ErrorBox, Loading, PageHeader, toast } from '../components/ui';
import type { SaasPlan, WorkspaceInfo } from '../types';

const FEATURES: [keyof SaasPlan['features'], string][] = [['whatsapp', 'WhatsApp'], ['ai', 'AI included'], ['metaAds', 'Meta Ads'], ['hr', 'HR portal'], ['attendance', 'Attendance']];
const price = (p: { price: number; currency: string; interval?: string }) => (p.price === 0 ? 'Free' : `${p.currency} ${p.price.toLocaleString()}${p.interval ? `/${p.interval === 'year' ? 'yr' : 'mo'}` : ''}`);
const fmtDate = (d: string | null) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

const Meter: React.FC<{ label: string; used: number; max: number }> = ({ label, used, max }) => {
  const pct = max ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm"><span className="font-medium text-slate-700">{label}</span><span className="text-slate-500">{used.toLocaleString()} {max ? `of ${max.toLocaleString()}` : '· unlimited'}</span></div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${pct >= 90 ? 'bg-red-500' : pct >= 75 ? 'bg-amber-500' : 'bg-brand-600'}`} style={{ width: `${max ? Math.max(2, pct) : 4}%` }} /></div>
    </div>
  );
};

// Settings → Plan & usage: the workspace's subscription, limits and what other plans include.
export const PlanView: React.FC = () => {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.accountWorkspace>> | null>(null);
  const [error, setError] = useState('');
  const load = () => api.accountWorkspace().then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  if (error) return <ErrorBox message={error} onRetry={load} />;
  if (!data) return <Loading />;
  const w: WorkspaceInfo = data.workspace;
  const contact = data.supportEmail ? `mailto:${data.supportEmail}?subject=${encodeURIComponent(`Plan change for ${w.name} (${w.slug})`)}` : '';

  if (w.legacy) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title="Plan & usage" subtitle="This is the platform's main workspace." />
        <Card><p className="text-sm text-slate-600">The main workspace has every feature and no limits. Manage customer workspaces, plans and sign-ups in the <a href="#/admin" className="font-semibold text-brand-600 hover:underline">admin panel</a>.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2"><Meter label="Users" used={data.usage.users} max={0} /><Meter label="Leads" used={data.usage.leads} max={0} /></div></Card>
      </div>
    );
  }

  const status = w.access.status;
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title="Plan & usage" subtitle={`Workspace address: ${w.slug}`} />
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current plan</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{w.plan?.name || '—'} <span className="text-base font-medium text-slate-500">{w.plan ? price(w.plan) : ''}</span></p>
            <p className="mt-1 text-sm">
              {status === 'trial' && <span className="font-medium text-amber-700">Free trial — {w.access.daysLeft} day{w.access.daysLeft === 1 ? '' : 's'} left (ends {fmtDate(w.access.trialEndsAt)})</span>}
              {status === 'active' && <span className="font-medium text-emerald-700">Active{w.access.paidUntil ? ` · paid until ${fmtDate(w.access.paidUntil)}` : ''}</span>}
              {status === 'expired' && <span className="font-medium text-red-700">Expired — choose a plan to keep using the CRM</span>}
            </p>
          </div>
          {contact && <a href={contact} className="btn-primary"><Icons.Send className="h-4 w-4" /> {status === 'active' ? 'Change plan' : 'Upgrade now'}</a>}
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2"><Meter label="Users (sign-in accounts)" used={data.usage.users} max={w.limits.maxUsers} /><Meter label="Leads" used={data.usage.leads} max={w.limits.maxLeads} /></div>
        <div className="mt-5 flex flex-wrap gap-2">
          {FEATURES.map(([k, label]) => (
            <span key={k} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${w.features[k] ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400 line-through'}`}>{w.features[k] ? <Icons.Check className="h-3 w-3" /> : <Icons.X className="h-3 w-3" />}{label}</span>
          ))}
        </div>
        {data.ownerEmail && !data.emailVerified && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <span>Please confirm your email address ({data.ownerEmail}).</span>
            <button className="btn-secondary btn-sm" onClick={() => api.resendVerification().then((r) => toast(r.message || 'Sent')).catch((e) => toast.error(e.message))}>Resend email</button>
          </div>
        )}
      </Card>

      {data.plans.length > 0 && (
        <div>
          <h2 className="mb-3 text-sm font-bold text-slate-800">Plans</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {data.plans.map((p) => {
              const current = p.key === w.plan?.key;
              return (
                <div key={p.key} className={`card flex flex-col p-5 ${current ? 'ring-2 ring-brand-500' : ''}`}>
                  <div className="flex items-center justify-between"><p className="font-bold text-slate-900">{p.name}</p>{current && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">Current</span>}</div>
                  <p className="mt-1 text-xl font-bold text-slate-900">{price(p)}</p>
                  {p.description && <p className="mt-1 text-xs text-slate-500">{p.description}</p>}
                  <ul className="mt-3 flex-1 space-y-1 text-sm text-slate-600">
                    <li>{p.maxUsers ? `${p.maxUsers} users` : 'Unlimited users'}</li>
                    <li>{p.maxLeads ? `${p.maxLeads.toLocaleString()} leads` : 'Unlimited leads'}</li>
                    {FEATURES.filter(([k]) => p.features[k]).map(([k, l]) => <li key={k} className="flex items-center gap-1.5"><Icons.Check className="h-3.5 w-3.5 text-emerald-600" />{l}</li>)}
                  </ul>
                  {!current && contact && <a href={`${contact}&body=${encodeURIComponent(`Please move our workspace to the ${p.name} plan.`)}`} className="btn-secondary mt-4">Switch to {p.name}</a>}
                </div>
              );
            })}
          </div>
          {!contact && <p className="mt-3 text-xs text-slate-400">To change your plan, contact the platform administrator.</p>}
        </div>
      )}
    </div>
  );
};

/** Thin banners above every CRM screen: trial countdown and "signed in by support". */
export const WorkspaceBanners: React.FC<{ workspace?: WorkspaceInfo | null; isAdmin: boolean; impersonatedBy?: string | null; onOpenPlan: () => void }> = ({ workspace, isAdmin, impersonatedBy, onOpenPlan }) => (
  <>
    {impersonatedBy && (
      <div className="flex items-center justify-center gap-2 bg-violet-600 px-4 py-1.5 text-xs font-medium text-white">
        <Icons.ShieldCheck className="h-3.5 w-3.5" /> Support session — signed in by {impersonatedBy}. Actions are recorded.
      </div>
    )}
    {workspace && !workspace.legacy && workspace.access.status === 'trial' && isAdmin && (
      <div className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-1.5 text-xs font-medium ${(workspace.access.daysLeft ?? 0) <= 3 ? 'bg-amber-100 text-amber-900' : 'bg-brand-50 text-brand-700'}`}>
        <span>Free trial of {workspace.plan?.name}: {workspace.access.daysLeft} day{workspace.access.daysLeft === 1 ? '' : 's'} left</span>
        <button onClick={onOpenPlan} className="underline underline-offset-2">See plans</button>
      </div>
    )}
  </>
);

/** Full-screen notice once a trial has ended (the data is kept; the CRM unlocks when a plan is active). */
export const TrialEnded: React.FC<{ workspaceName: string; isAdmin: boolean; onLogout: () => void }> = ({ workspaceName, isAdmin, onLogout }) => {
  const [info, setInfo] = useState<{ supportEmail: string; platformName: string } | null>(null);
  useEffect(() => { api.saasConfig().then((c) => setInfo({ supportEmail: c.supportEmail, platformName: c.platformName })).catch(() => {}); }, []);
  return (
    <div className="flex min-h-full items-center justify-center bg-gradient-to-br from-brand-50 via-white to-slate-100 p-4">
      <div className="card w-full max-w-md p-7 text-center">
        <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700"><Icons.Hourglass className="h-6 w-6" /></span>
        <h1 className="text-xl font-bold text-slate-900">Your free trial has ended</h1>
        <p className="mt-2 text-sm text-slate-600">{workspaceName}'s data is safe. {isAdmin ? 'Choose a plan to unlock the CRM again.' : 'Ask your administrator to choose a plan.'}</p>
        {isAdmin && info?.supportEmail && <a className="btn-primary mt-5 w-full" href={`mailto:${info.supportEmail}?subject=${encodeURIComponent(`Activate ${workspaceName}`)}`}>Contact {info.platformName || 'us'} to upgrade</a>}
        <button className="btn-ghost mt-2 w-full" onClick={onLogout}>Sign out</button>
      </div>
    </div>
  );
};
