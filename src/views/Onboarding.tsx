import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { buildOnboardingPayload, parsePipelineText } from '../lib/onboardingChips';
import { ErrorBox, Field, Loading, Spinner, TagInput, toast } from '../components/ui';
import { SetupPreview } from '../components/AiSetupParts';
import { Icons } from '../components/Icons';
import type {
  AnalyzeWebsiteInput,
  OnboardingAnswers,
  OnboardingPreview,
  OnboardingQuestions,
  Settings,
  WebsiteSuggestions,
} from '../types';

type Step = 'business' | 'sales' | 'building' | 'preview';
type DirtyField =
  | 'websiteUrl'
  | 'industry'
  | 'industryOther'
  | 'businessType'
  | 'sources'
  | 'pipelineStages'
  | 'services'
  | 'products'
  | 'mustCapture';

const EMPTY: OnboardingAnswers = {
  industry: '',
  industryOther: '',
  businessType: 'b2c',
  offering: '',
  sources: [],
  pipelineStages: [],
  salesProcess: '',
  mustCapture: '',
  teamSize: '2-5',
  currency: '',
};

const Choice: React.FC<{ active: boolean; onClick: () => void; children: React.ReactNode }> = ({ active, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={`rounded-lg border px-3 py-1.5 text-sm font-semibold transition ${active ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
  >
    {children}
  </button>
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
  const [pipelineStages, setPipelineStages] = useState<string[]>([]);
  const [services, setServices] = useState('');
  const [products, setProducts] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [businessNeeds, setBusinessNeeds] = useState('');
  const [step, setStep] = useState<Step>('business');
  const [preview, setPreview] = useState<OnboardingPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');

  const analyzeSeqRef = useRef(0);
  const dirtyRef = useRef<Set<DirtyField>>(new Set());
  const markDirty = (field: DirtyField) => { dirtyRef.current.add(field); };

  const set = <K extends keyof OnboardingAnswers>(k: K, v: OnboardingAnswers[K]) => setA((x) => ({ ...x, [k]: v }));

  const applySuggestions = (
    s: WebsiteSuggestions | null,
    industries: OnboardingQuestions['industries'],
    force: boolean,
  ) => {
    if (!s) return;
    const dirty = dirtyRef.current;
    const parsedStages = s.pipelineStages?.length
      ? s.pipelineStages
      : parsePipelineText(s.pipelines || '');

    setA((x) => {
      const next = { ...x };
      if ((force || !dirty.has('sources')) && s.sources?.length) {
        next.sources = s.sources;
      }
      if ((force || !dirty.has('pipelineStages')) && parsedStages.length) {
        next.pipelineStages = parsedStages;
        next.salesProcess = s.pipelines || parsedStages.join(' → ');
      }
      if ((force || !dirty.has('industry')) && s.industry && industries.some((i) => i.key === s.industry)) {
        next.industry = s.industry;
      }
      if ((force || !dirty.has('industryOther')) && s.aboutCompany) {
        next.industryOther = s.aboutCompany;
      }
      if ((force || !dirty.has('businessType')) && s.businessType) {
        next.businessType = s.businessType;
      }
      if ((force || !dirty.has('mustCapture')) && s.mustCapture) {
        next.mustCapture = s.mustCapture;
      }
      return next;
    });

    if ((force || !dirty.has('pipelineStages')) && parsedStages.length) {
      setPipelineStages(parsedStages);
    }
    if (s.businessNeeds) {
      setBusinessNeeds(s.businessNeeds);
    } else if (force) {
      setBusinessNeeds('');
    }
    if ((force || !dirty.has('services')) && s.services) {
      setServices(s.services);
    }
    if ((force || !dirty.has('products')) && s.products) {
      setProducts(s.products);
    }
  };

  const runAnalyze = (
    input: AnalyzeWebsiteInput | undefined,
    opts: { force: boolean; industries: OnboardingQuestions['industries'] },
  ) => {
    const seq = ++analyzeSeqRef.current;
    setAnalyzing(true);
    api.analyzeWebsite(input)
      .then((res) => {
        if (seq !== analyzeSeqRef.current) return;
        const s = res?.suggestions || null;
        if (!s) {
          if (opts.force) {
            setError('Could not analyze that website URL. Check the URL or fill in your details below.');
          }
          return;
        }
        applySuggestions(s, opts.industries, opts.force);
      })
      .catch((e: any) => {
        if (seq !== analyzeSeqRef.current) return;
        if (opts.force) setError(e?.message || 'Website analysis failed.');
      })
      .finally(() => {
        if (seq === analyzeSeqRef.current) setAnalyzing(false);
      });
  };

  const load = () => {
    setLoadError('');
    dirtyRef.current.clear();
    api.onboarding().then((r) => {
      setQ(r);
      setWebsiteUrl(r.website || '');
      if (r.answers) {
        const restoredStages = r.answers.pipelineStages?.length
          ? r.answers.pipelineStages
          : parsePipelineText(r.answers.salesProcess || '');
        setA({ ...EMPTY, ...r.answers, pipelineStages: restoredStages });
        setPipelineStages(restoredStages);
        if (r.answers.offering) {
          const svcMatch = r.answers.offering.match(/^Services:\s*(.+)$/m);
          const prodMatch = r.answers.offering.match(/^Products:\s*(.+)$/m);
          if (svcMatch) setServices(svcMatch[1].trim());
          if (prodMatch) setProducts(prodMatch[1].trim());
        }
      } else {
        setA({ ...EMPTY, currency: r.currencies.includes(r.currency) ? r.currency : '' });
        setPipelineStages([]);
        runAnalyze(undefined, { force: false, industries: r.industries });
      }
    }).catch((e) => setLoadError(e.message));
  };
  useEffect(load, []);

  const industry = useMemo(() => q?.industries.find((i) => i.key === a.industry) || null, [q, a.industry]);

  const handleSourcesChange = (v: string[]) => {
    markDirty('sources');
    set('sources', v);
  };

  const handleStagesChange = (v: string[]) => {
    markDirty('pipelineStages');
    setPipelineStages(v);
    setA((x) => ({ ...x, pipelineStages: v, salesProcess: v.join(' → ') }));
    if (v.length === 0 || v.length >= 3) setError('');
  };

  const toSales = () => {
    setError('');
    if (!a.sources.length && !dirtyRef.current.has('sources') && industry) {
      set('sources', industry.sources.slice(0, 6));
    }
    setStep('sales');
  };

  const build = async () => {
    if (pipelineStages.length > 0 && pipelineStages.length < 3) {
      setError('Please include at least 3 pipeline stages (or clear all stages to use the default pipeline).');
      return;
    }
    const payload = buildOnboardingPayload(a, { services, products, pipelineStages });
    setStep('building');
    setError('');
    try {
      setPreview(await api.onboardingPreview(payload));
      setStep('preview');
    } catch (e: any) {
      setError(e.message);
      setStep('business');
    }
  };

  const apply = async () => {
    if (!preview) return;
    setBusy(true);
    setError('');
    try {
      const r = await api.onboardingApply(preview.proposalId);
      toast.success('Your CRM is ready');
      onDone(r.settings);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const skip = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await api.onboardingSkip();
      onDone(r.settings);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const shell = (children: React.ReactNode) => embedded ? <div>{children}</div> : (
    <div className="min-h-full bg-slate-50">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-brand-600"><Icons.Sparkles className="h-4 w-4" />Set up your CRM</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Let's shape {q?.company || 'your CRM'} around your business</h1>
            <p className="mt-1 text-sm text-slate-500">A few questions, then you'll see the pipeline, fields and wording we suggest before anything is saved.</p>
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
    {analyzing && (
      <div className="mb-4 flex items-center gap-2 rounded-lg border border-brand-100 bg-brand-50/60 px-3 py-2 text-xs font-medium text-brand-700">
        <Spinner className="h-3.5 w-3.5 shrink-0" />
        <span>Analyzing your website to pre-fill your CRM setup...</span>
      </div>
    )}
    <div className="space-y-5">
      <Field label="Website URL" hint="Paste your business website to infer your business needs, lead sources, and pipeline stages.">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="url"
            className="input flex-1"
            value={websiteUrl}
            onChange={(e) => { markDirty('websiteUrl'); setWebsiteUrl(e.target.value); }}
            placeholder="https://yourcompany.com"
          />
          <button
            type="button"
            className="btn-secondary shrink-0"
            disabled={analyzing || busy}
            onClick={() => {
              setError('');
              runAnalyze({
                url: websiteUrl.trim(),
                companyName: q.company,
                industry: a.industry,
                businessType: a.businessType,
                services,
                products,
                aboutCompany: a.industryOther,
              }, { force: true, industries: q.industries });
            }}
          >
            {analyzing ? <Spinner className="h-4 w-4" /> : <Icons.Sparkles className="h-4 w-4" />}
            Analyze website
          </button>
        </div>
      </Field>

      {businessNeeds && (
        <div className="rounded-xl border border-brand-100 bg-brand-50/70 px-4 py-3 text-sm text-slate-700">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-brand-700">
            <Icons.Sparkles className="h-3.5 w-3.5" />AI Business Needs Analysis
          </p>
          <p className="mt-1">{businessNeeds}</p>
        </div>
      )}

      <Field label="Industry" hint={industry?.description}>
        <select
          className="input"
          value={a.industry}
          onChange={(e) => { markDirty('industry'); set('industry', e.target.value); }}
        >
          <option value="">Select your industry</option>
          {q.industries.map((ind) => (
            <option key={ind.key} value={ind.key}>{ind.label}</option>
          ))}
        </select>
      </Field>

      <Field label="Lead Sources" hint="Click a chip to edit, or type your own channel and click Add.">
        <TagInput
          value={a.sources}
          onChange={handleSourcesChange}
          suggestions={industry?.sources || []}
          placeholder="e.g. WhatsApp, Meta Ads, Google Ads, Walk-in"
          allowEdit
          addButtonLabel="Add"
        />
      </Field>

      <Field label="Pipeline Stages" hint="Ordered stages from first enquiry to outcome. Click a chip to edit or use ‹ › to reorder.">
        <TagInput
          value={pipelineStages}
          onChange={handleStagesChange}
          placeholder="e.g. New, RNR, Contacted, Demo Scheduled, Enrolled"
          allowEdit
          allowReorder
          maxLength={40}
          addButtonLabel="Add"
        />
      </Field>

      <Field label="Services">
        <textarea
          className="input min-h-[70px]"
          maxLength={300}
          value={services}
          onChange={(e) => { markDirty('services'); setServices(e.target.value); }}
          placeholder="e.g. Consulting, installation, maintenance"
        />
      </Field>
      <Field label="Products">
        <textarea
          className="input min-h-[70px]"
          maxLength={300}
          value={products}
          onChange={(e) => { markDirty('products'); setProducts(e.target.value); }}
          placeholder="e.g. CRM software, hardware kits"
        />
      </Field>
      <Field label="About Company">
        <textarea
          className="input min-h-[80px]"
          maxLength={600}
          value={a.industryOther}
          onChange={(e) => { markDirty('industryOther'); set('industryOther', e.target.value); }}
          placeholder="Tell us a bit about your company"
        />
      </Field>
      <Field label="Who do you sell to?">
        <div className="flex flex-wrap gap-2">
          {q.businessTypes.map((b) => (
            <Choice
              key={b.key}
              active={a.businessType === b.key}
              onClick={() => { markDirty('businessType'); set('businessType', b.key); }}
            >
              {b.label}
            </Choice>
          ))}
        </div>
      </Field>
    </div>
    {error && <div className="mt-4"><ErrorBox message={error} /></div>}
    <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
      {embedded ? <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button> : <button type="button" className="btn-ghost" disabled={busy} onClick={skip}>Skip — use the standard setup</button>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-secondary" disabled={busy} onClick={toSales}>Next</button>
        <button type="button" className="btn-primary" disabled={busy} onClick={build}><Icons.Sparkles className="h-4 w-4" />Build my CRM</button>
      </div>
    </div>
  </>);

  if (step === 'sales') return shell(<>
    {header}
    <div className="space-y-5">
      <Field label="Lead Sources" hint="Click a chip to edit, or type your own channel and click Add.">
        <TagInput
          value={a.sources}
          onChange={handleSourcesChange}
          suggestions={industry?.sources || []}
          placeholder="e.g. Website, Referral"
          allowEdit
          addButtonLabel="Add"
        />
      </Field>
      <Field label="Pipeline Stages" hint="Ordered stages from first enquiry to outcome. Click a chip to edit or use ‹ › to reorder.">
        <TagInput
          value={pipelineStages}
          onChange={handleStagesChange}
          placeholder="e.g. New, RNR, Contacted, Demo Scheduled, Enrolled"
          allowEdit
          allowReorder
          maxLength={40}
          addButtonLabel="Add"
        />
      </Field>
      <Field label="What must you record about every enquiry?">
        <textarea
          className="input min-h-[70px]"
          maxLength={600}
          value={a.mustCapture}
          onChange={(e) => { markDirty('mustCapture'); set('mustCapture', e.target.value); }}
          placeholder="e.g. patient age, condition, type of care, shift, start date, area"
        />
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
      <button type="button" className="btn-secondary" onClick={() => { setError(''); setStep('business'); }}>Back</button>
      <button type="button" className="btn-primary" disabled={busy} onClick={build}><Icons.Sparkles className="h-4 w-4" />Build my CRM</button>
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
      {embedded && <p className="mb-4 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">Applying replaces your current pipeline, custom fields and lists with this setup. Stages that still hold leads can't be removed, and you can undo the change from Settings → Customize with AI.</p>}
      <SetupPreview setup={preview.preview} />
    </>}
    {error && <div className="mt-4"><ErrorBox message={error} /></div>}
    <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => { setError(''); setStep('business'); }}>Change my answers</button>
      <div className="flex flex-wrap gap-2">
        {!embedded && <button type="button" className="btn-ghost" disabled={busy} onClick={skip}>Skip</button>}
        <button type="button" className="btn-primary" disabled={busy || !preview} onClick={apply}>{busy ? <Spinner className="h-4 w-4 !text-white" /> : <Icons.Check className="h-4 w-4" />}Use this setup</button>
      </div>
    </div>
  </>);
};

export default Onboarding;
