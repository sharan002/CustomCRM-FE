import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { ErrorBox, Field, Loading, Spinner, TagInput, toast } from '../components/ui';
import { SetupPreview } from '../components/AiSetupParts';
import { Icons } from '../components/Icons';
import type { OnboardingAnswers, OnboardingPreview, OnboardingQuestions, Settings } from '../types';

type Step = 'business' | 'sales' | 'building' | 'preview';

const EMPTY: OnboardingAnswers = { industry: '', industryOther: '', businessType: 'b2c', offering: '', sources: [], salesProcess: '', mustCapture: '', teamSize: '2-5', currency: '' };

const Choice: React.FC<{ active: boolean; onClick: () => void; children: React.ReactNode }> = ({ active, onClick, children }) => (
  <button type="button" onClick={onClick} aria-pressed={active}
    className={`rounded-lg border px-3 py-1.5 text-sm font-semibold transition ${active ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{children}</button>
);

/**
 * Setup questions → a CRM tailored to the business (industry template, refined by AI when the workspace has AI).
 * Shown full-screen to the admin right after sign-up, or inside Settings → Customize with AI (`embedded`).
 */
export const Onboarding: React.FC<{ onDone: (settings: Settings) => void; embedded?: boolean; onCancel?: () => void }> = ({ onDone, embedded, onCancel }) => {
  const { logout } = useApp();
  const [q, setQ] = useState<OnboardingQuestions | null>(null);
  const [loadError, setLoadError] = useState('');
  const [a, setA] = useState<OnboardingAnswers>(EMPTY);
  const [step, setStep] = useState<Step>('business');
  const [preview, setPreview] = useState<OnboardingPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = <K extends keyof OnboardingAnswers>(k: K, v: OnboardingAnswers[K]) => setA((x) => ({ ...x, [k]: v }));

  const load = () => {
    setLoadError('');
    api.onboarding().then((r) => {
      setQ(r);
      setA(r.answers ? { ...EMPTY, ...r.answers } : { ...EMPTY, currency: r.currencies.includes(r.currency) ? r.currency : '' });
    }).catch((e) => setLoadError(e.message));
  };
  useEffect(load, []);

  const industry = useMemo(() => q?.industries.find((i) => i.key === a.industry) || null, [q, a.industry]);
  const businessOk = !!a.industry && (a.industry !== 'other' || a.industryOther.trim().length > 1);

  const toSales = () => {
    if (!a.sources.length && industry) set('sources', industry.sources.slice(0, 6));
    setStep('sales');
  };

  const build = async () => {
    setStep('building'); setError('');
    try { setPreview(await api.onboardingPreview(a)); setStep('preview'); }
    catch (e: any) { setError(e.message); setStep('sales'); }
  };

  const apply = async () => {
    if (!preview) return;
    setBusy(true); setError('');
    try { const r = await api.onboardingApply(preview.proposalId); toast.success('Your CRM is ready'); onDone(r.settings); }
    catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  };

  const skip = async () => {
    setBusy(true); setError('');
    try { const r = await api.onboardingSkip(); onDone(r.settings); }
    catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  };

  const shell = (children: React.ReactNode) => embedded ? <div>{children}</div> : (
    <div className="min-h-full bg-slate-50">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-brand-600"><Icons.Sparkles className="h-4 w-4" />Set up your CRM</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Let's shape {q?.company || 'your CRM'} around your business</h1>
            <p className="mt-1 text-sm text-slate-500">A few questions, then you'll see the menus, modules, pipeline, fields and wording we suggest before anything is saved.</p>
          </div>
          <button onClick={logout} className="shrink-0 text-sm font-semibold text-slate-400 hover:text-slate-700">Sign out</button>
        </div>
        <div className="card p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );

  if (loadError) return shell(<ErrorBox message={loadError} onRetry={load} />);
  if (!q) return shell(<Loading />);

  const stepNo = { business: 1, sales: 2, building: 3, preview: 3 }[step];
  const header = (
    <p className="mb-4 text-xs font-semibold text-slate-400">Step {stepNo} of 3 · {step === 'business' ? 'Your business' : step === 'sales' ? 'How you sell' : 'Your CRM'}</p>
  );

  if (step === 'business') return shell(<>
    {header}
    <div className="space-y-5">
      <div>
        <label className="label">Which industry are you in?</label>
        <div className="grid gap-2 sm:grid-cols-2">
          {q.industries.map((i) => (
            <button key={i.key} type="button" onClick={() => set('industry', i.key)} aria-pressed={a.industry === i.key}
              className={`rounded-xl border px-3.5 py-2.5 text-left transition ${a.industry === i.key ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-slate-200 hover:bg-slate-50'}`}>
              <p className="text-sm font-semibold text-slate-800">{i.label}</p>
              <p className="text-xs text-slate-500">{i.description}</p>
              {i.modules.length > 0 && <p className="mt-1 text-[11px] font-medium text-brand-700">Includes: {i.modules.join(', ')}</p>}
            </button>
          ))}
        </div>
      </div>
      <Field label={a.industry === 'other' ? 'What kind of business is it?' : 'Anything specific about your business? (optional)'} required={a.industry === 'other'}>
        <input className="input" maxLength={120} value={a.industryOther} onChange={(e) => set('industryOther', e.target.value)}
          placeholder={a.industry === 'other' ? 'e.g. Solar panel installation' : 'e.g. We focus on elderly care in Pune'} />
      </Field>
      <Field label="Who do you sell to?">
        <div className="flex flex-wrap gap-2">{q.businessTypes.map((b) => <Choice key={b.key} active={a.businessType === b.key} onClick={() => set('businessType', b.key)}>{b.label}</Choice>)}</div>
      </Field>
      <Field label="What do you sell?" hint="Your main products or services, in your own words.">
        <textarea className="input min-h-[80px]" maxLength={600} value={a.offering} onChange={(e) => set('offering', e.target.value)} placeholder="e.g. 24-hour home ICU nursing, elderly attendants, physiotherapy visits" />
      </Field>
    </div>
    {error && <div className="mt-4"><ErrorBox message={error} /></div>}
    <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
      {embedded ? <button className="btn-ghost" onClick={onCancel}>Cancel</button> : <button className="btn-ghost" disabled={busy} onClick={skip}>Skip — use the standard setup</button>}
      <button className="btn-primary" disabled={!businessOk} onClick={toSales}>Next</button>
    </div>
  </>);

  if (step === 'sales') return shell(<>
    {header}
    <div className="space-y-5">
      <Field label="Where do your leads come from?" hint="Pick from the suggestions or type your own and press Enter.">
        <TagInput value={a.sources} onChange={(v) => set('sources', v)} suggestions={industry?.sources || []} placeholder="e.g. Website, Referral" />
      </Field>
      <Field label="What are your sales steps, from first enquiry to a sale?">
        <textarea className="input min-h-[70px]" maxLength={600} value={a.salesProcess} onChange={(e) => set('salesProcess', e.target.value)} placeholder="e.g. enquiry → call → home assessment → quote → admission" />
      </Field>
      <Field label="What must you record about every enquiry?">
        <textarea className="input min-h-[70px]" maxLength={600} value={a.mustCapture} onChange={(e) => set('mustCapture', e.target.value)} placeholder="e.g. patient age, condition, type of care, shift, start date, area" />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Team size">
          <div className="flex flex-wrap gap-2">{q.teamSizes.map((t) => <Choice key={t} active={a.teamSize === t} onClick={() => set('teamSize', t)}>{t === '1' ? 'Just me' : t}</Choice>)}</div>
        </Field>
        <Field label="Currency">
          <select className="input" value={a.currency} onChange={(e) => set('currency', e.target.value)}>
            <option value="">Keep current ({q.currency})</option>
            {q.currencies.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
      </div>
      {!q.aiAvailable && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">AI isn't set up for this workspace yet, so you'll get the standard setup for your industry. You can change everything later in Settings.</p>}
    </div>
    {error && <div className="mt-4"><ErrorBox message={error} /></div>}
    <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
      <button className="btn-secondary" onClick={() => setStep('business')}>Back</button>
      <button className="btn-primary" onClick={build}><Icons.Sparkles className="h-4 w-4" />Build my CRM</button>
    </div>
  </>);

  if (step === 'building') return shell(
    <div className="flex flex-col items-center py-12 text-center" role="status">
      <Spinner className="h-8 w-8" />
      <p className="mt-4 font-semibold text-slate-800">Designing your CRM…</p>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{q.aiAvailable ? 'The AI is choosing your pipeline, fields and wording. This can take up to a minute.' : 'Preparing the setup for your industry.'}</p>
    </div>,
  );

  // preview
  return shell(<>
    {header}
    {preview && <>
      <div className="mb-5 rounded-xl bg-brand-50 px-4 py-3">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-brand-800"><Icons.Sparkles className="h-4 w-4" />{preview.source === 'ai' ? 'Designed for you by AI' : 'Standard setup for your industry'}</p>
        <p className="mt-1 text-sm text-slate-700">{preview.summary}</p>
      </div>
      {preview.notice && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{preview.notice}</p>}
      {embedded && <p className="mb-4 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">Applying replaces your current sidebar, modules, pipeline, custom fields and lists with this setup. Stages that still hold leads can't be removed, modules that already have records are kept, and you can undo the change from Settings → Customize with AI.</p>}
      <SetupPreview setup={preview.preview} />
    </>}
    {error && <div className="mt-4"><ErrorBox message={error} /></div>}
    <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
      <button className="btn-secondary" disabled={busy} onClick={() => setStep('sales')}>Change my answers</button>
      <div className="flex flex-wrap gap-2">
        {!embedded && <button className="btn-ghost" disabled={busy} onClick={skip}>Skip</button>}
        <button className="btn-primary" disabled={busy || !preview} onClick={apply}>{busy ? <Spinner className="h-4 w-4 !text-white" /> : <Icons.Check className="h-4 w-4" />}Use this setup</button>
      </div>
    </div>
  </>);
};

export default Onboarding;
