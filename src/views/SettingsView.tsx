import React, { useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Badge, Field, Loading, Modal, TagInput, Toggle, toast } from '../components/ui';
import { PromptEditor } from '../components/PromptEditor';
import { AiCustomizer } from '../components/AiCustomizer';
import { Icons } from '../components/Icons';
import type { CustomField, FieldType, Settings, Stage, StageType } from '../types';

const META_EVENTS = ['', 'Lead', 'Contact', 'Schedule', 'SubmitApplication', 'CompleteRegistration', 'InitiateCheckout', 'AddToCart', 'ViewContent', 'Subscribe', 'StartTrial', 'Purchase'];
const STAGE_TYPES: { v: StageType; l: string; help: string }[] = [
  { v: 'open', l: 'Open', help: 'Still being worked' }, { v: 'won', l: 'Won', help: 'Counts as a sale / purchase' },
  { v: 'lost', l: 'Lost', help: 'Deal fell through (asks for a reason)' }, { v: 'junk', l: 'Junk', help: 'Not a real lead' },
];
const FIELD_TYPES: FieldType[] = ['text', 'textarea', 'number', 'currency', 'date', 'select', 'multiselect', 'checkbox', 'email', 'phone', 'url'];
const PALETTE = ['#3b82f6', '#06b6d4', '#8b5cf6', '#f59e0b', '#f97316', '#10b981', '#ef4444', '#94a3b8', '#ec4899', '#14b8a6'];

const SectionCard: React.FC<{ title: string; subtitle?: string; actions?: React.ReactNode; pad?: boolean; children: React.ReactNode }> = ({
  title,
  subtitle,
  actions,
  pad = true,
  children,
}) => (
  <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
      <div>
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
    <div className={pad ? 'p-5' : ''}>{children}</div>
  </div>
);

export const SettingsView: React.FC = () => {
  const { settings, refreshSettings } = useApp();
  const [tab, setTab] = useState('general');
  const [d, setD] = useState<Settings>(() => structuredClone(settings));
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState<{ key: string; n: number }[] | null>(null);
  useEffect(() => { setD(structuredClone(settings)); }, [settings]);

  const save = async (patch: Record<string, any>, ok = 'Settings saved') => {
    setBusy(true);
    try { await api.saveSettings(patch); await refreshSettings(); toast.success(ok); return true; }
    catch (e: any) {
      if (e instanceof ApiError && e.status === 409 && e.data?.stagesInUse) { setBlocked(e.data.stagesInUse.map((u: any) => ({ key: u._id, n: u.n }))); return false; }
      toast.error(e.message); return false;
    } finally { setBusy(false); }
  };
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setD((x) => ({ ...x, [k]: v }));

  const tabs = [
    { id: 'customize', label: 'Customize with AI', icon: <Icons.Sparkles className="h-3.5 w-3.5" /> },
    { id: 'general', label: 'General', icon: <Icons.Settings className="h-3.5 w-3.5" /> },
    { id: 'pipeline', label: 'Pipeline', icon: <Icons.Filter className="h-3.5 w-3.5" /> },
    { id: 'fields', label: 'Custom fields', icon: <Icons.Edit className="h-3.5 w-3.5" /> },
    { id: 'lists', label: 'Lists', icon: <Icons.Menu className="h-3.5 w-3.5" /> },
    { id: 'assignment', label: 'Assignment', icon: <Icons.User className="h-3.5 w-3.5" /> },
    { id: 'integrations', label: 'Integrations', icon: <Icons.CheckCircle className="h-3.5 w-3.5" /> },
    { id: 'ai', label: 'AI', icon: <Icons.Bot className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-6 py-4 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
            <Icons.Settings className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">Workspace Settings</h1>
            <p className="text-xs text-slate-500">Everything here applies to the whole workspace immediately</p>
          </div>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-50 p-1">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? 'bg-white text-blue-600 shadow-sm ring-1 ring-slate-200/70'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
                }`}
              >
                <span className={active ? 'text-blue-600' : 'text-slate-400'}>{t.icon}</span>
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'customize' && <AiCustomizer />}

      {tab === 'general' && (
        <div className="space-y-4">
          <SectionCard title="Brand" subtitle="Company identity, colour theme, and currency format">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Company name"><input className="input !rounded-xl" value={d.brand.name} onChange={(e) => set('brand', { ...d.brand, name: e.target.value })} /></Field>
              <Field label="Industry" hint="Used by the AI mentor and prompts, e.g. “digital marketing”."><input className="input !rounded-xl" value={d.brand.industry} onChange={(e) => set('brand', { ...d.brand, industry: e.target.value })} /></Field>
              <Field label="Logo URL"><input className="input !rounded-xl" placeholder="https://…/logo.png" value={d.brand.logoUrl} onChange={(e) => set('brand', { ...d.brand, logoUrl: e.target.value })} /></Field>
              <Field label="Brand colour">
                <div className="flex items-center gap-2">
                  <input type="color" className="h-10 w-14 cursor-pointer rounded-xl border border-slate-200 bg-white p-1" value={d.brand.primaryColor} onChange={(e) => set('brand', { ...d.brand, primaryColor: e.target.value })} />
                  <input className="input !rounded-xl font-mono text-xs" value={d.brand.primaryColor} onChange={(e) => set('brand', { ...d.brand, primaryColor: e.target.value })} />
                </div>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Currency code"><input className="input !rounded-xl" value={d.brand.currency} onChange={(e) => set('brand', { ...d.brand, currency: e.target.value.toUpperCase() })} /></Field>
                <Field label="Symbol"><input className="input !rounded-xl" value={d.brand.currencySymbol} onChange={(e) => set('brand', { ...d.brand, currencySymbol: e.target.value })} /></Field>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Wording" subtitle="Rename things to match how your team talks">
            <div className="grid gap-4 sm:grid-cols-3">
              {([['lead', 'A lead is called (singular)'], ['leads', 'Leads (plural)'], ['product', 'Product / service is called'], ['purchased', 'Won deals are called'], ['rep', 'Sales person is called']] as const).map(([k, l]) => (
                <Field key={k} label={l}><input className="input !rounded-xl" value={d.labels[k]} onChange={(e) => set('labels', { ...d.labels, [k]: e.target.value })} /></Field>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Revenue tracking" subtitle="Configure deal values and payment installments">
            <div className="flex flex-wrap items-center gap-6">
              <Toggle checked={d.revenue.enabled} onChange={(v) => set('revenue', { ...d.revenue, enabled: v })} label="Track deal value & installments" />
              <Field label="Default installments">
                <input type="number" min={1} max={36} className="input !w-24 !rounded-xl" value={d.revenue.defaultInstallments} onChange={(e) => set('revenue', { ...d.revenue, defaultInstallments: Number(e.target.value) })} />
              </Field>
            </div>
          </SectionCard>

          <div className="flex justify-end">
            <button className="btn-primary !rounded-xl px-5 shadow-sm" disabled={busy} onClick={() => save({ brand: d.brand, labels: d.labels, revenue: d.revenue })}>Save changes</button>
          </div>
        </div>
      )}

      {tab === 'pipeline' && <PipelineTab d={d} set={set} busy={busy} onSave={() => save({ stages: d.stages })} />}
      {tab === 'fields' && <FieldsTab fields={d.customFields} onChange={(f) => set('customFields', f)} busy={busy} onSave={() => save({ customFields: d.customFields }, 'Custom fields saved')} />}

      {tab === 'lists' && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard title="Lead sources"><TagInput value={d.sources} onChange={(v) => set('sources', v)} placeholder="Add a source and press Enter" /></SectionCard>
            <SectionCard title={`${d.labels.product}s`}><TagInput value={d.products} onChange={(v) => set('products', v)} placeholder="Add and press Enter" /></SectionCard>
          </div>

          <SectionCard title="Lost reasons" subtitle="Asked when a lead moves to a “lost” stage">
            <TagInput value={d.lostReasons} onChange={(v) => set('lostReasons', v)} placeholder="Add a reason and press Enter" />
          </SectionCard>

          <div className="flex justify-end">
            <button className="btn-primary !rounded-xl px-5 shadow-sm" disabled={busy} onClick={() => save({ sources: d.sources, products: d.products, lostReasons: d.lostReasons })}>Save lists</button>
          </div>
        </div>
      )}

      {tab === 'assignment' && <AssignmentTab d={d} set={set} busy={busy} onSave={() => save({ assignment: d.assignment, notifications: d.notifications })} />}
      {tab === 'integrations' && <IntegrationsTab />}
      {tab === 'ai' && (
        <div className="space-y-4">
          <SectionCard title="AI features" subtitle="Every AI screen has its own prompt editor right on the page (Review Meeting, Sales Training, AI Mentor, Statistics, Daily Report, Lead assistant). Lead scoring is configured here.">
            <Toggle checked={(d.ai as any).autoScore !== false} onChange={(v) => set('ai', { ...d.ai, autoScore: v } as any)} label="Automatically rate lead temperature from conversations and remarks" />
            <div className="mt-4 flex justify-end">
              <button className="btn-primary btn-sm !rounded-xl px-4 shadow-sm" disabled={busy} onClick={() => save({ ai: { autoScore: (d.ai as any).autoScore !== false } })}>Save AI settings</button>
            </div>
          </SectionCard>
          <SectionCard title="Lead scoring prompt">
            <PromptEditor keys={['leadScoring']} title="Lead scoring prompt" defaultOpen />
          </SectionCard>
        </div>
      )}

      {blocked && <MoveLeadsModal blocked={blocked} stages={settings.stages} onClose={() => setBlocked(null)} onDone={async () => { setBlocked(null); await save({ stages: d.stages }); }} />}
    </div>
  );
};

// ─── Pipeline ───────────────────────────────────────────────────────────────
const PipelineTab: React.FC<{ d: Settings; set: any; busy: boolean; onSave: () => void }> = ({ d, set, busy, onSave }) => {
  const upd = (i: number, p: Partial<Stage>) => set('stages', d.stages.map((s, k) => (k === i ? { ...s, ...p } : s)));
  const move = (i: number, dir: -1 | 1) => { const a = [...d.stages]; const j = i + dir; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; set('stages', a); };
  const add = () => set('stages', [...d.stages, { key: '', label: '', color: PALETTE[d.stages.length % PALETTE.length], type: 'open', metaEvent: '', notify: false } as Stage]);
  return (
    <SectionCard
      title="Pipeline stages"
      subtitle="Your pipeline is the ordered list of stages a lead moves through. Mark which stages mean won (a sale), lost, or junk."
      actions={<button className="btn-secondary btn-sm !rounded-xl" onClick={add}><Icons.Plus className="h-3.5 w-3.5" /> Add stage</button>}
    >
      <div className="space-y-2.5">
        {d.stages.map((s, i) => (
          <div key={s.key || `n${i}`} className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3 transition-colors hover:bg-slate-50/80">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex flex-col text-xs leading-none">
                <button className="text-slate-400 hover:text-slate-700 disabled:opacity-30" onClick={() => move(i, -1)} disabled={i === 0}>▲</button>
                <button className="text-slate-400 hover:text-slate-700 disabled:opacity-30" onClick={() => move(i, 1)} disabled={i === d.stages.length - 1}>▼</button>
              </div>
              <input type="color" className="h-9 w-10 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5" value={s.color} onChange={(e) => upd(i, { color: e.target.value })} />
              <input className="input !w-48 !rounded-xl bg-white" placeholder="Stage name" value={s.label} onChange={(e) => upd(i, { label: e.target.value })} />
              <select className="input !w-32 !rounded-xl bg-white" value={s.type} onChange={(e) => upd(i, { type: e.target.value as StageType })}>{STAGE_TYPES.map((t) => <option key={t.v} value={t.v} title={t.help}>{t.l}</option>)}</select>
              <select className="input !w-44 !rounded-xl bg-white" value={s.metaEvent} onChange={(e) => upd(i, { metaEvent: e.target.value })} title="Event sent to Meta Conversions API when a lead enters this stage"><option value="">No Meta event</option>{META_EVENTS.filter(Boolean).map((m) => <option key={m} value={m}>Meta: {m}</option>)}</select>
              <label className="flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600" title="WhatsApp the team / lead when a lead enters this stage (needs approved templates)">
                <input type="checkbox" checked={s.notify} onChange={(e) => upd(i, { notify: e.target.checked })} /> Notify
              </label>
              <button className="ml-auto rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600" onClick={() => set('stages', d.stages.filter((_, k) => k !== i))} title="Remove stage"><Icons.Trash className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <p className="text-xs text-slate-400">Notifications are opt-in per stage — nothing is sent unless “Notify” is ticked. Removing a stage with leads asks where to move them.</p>
        <button className="btn-primary !rounded-xl px-5 shadow-sm" disabled={busy} onClick={onSave}>Save pipeline</button>
      </div>
    </SectionCard>
  );
};

const MoveLeadsModal: React.FC<{ blocked: { key: string; n: number }[]; stages: Stage[]; onClose: () => void; onDone: () => void }> = ({ blocked, stages, onClose, onDone }) => {
  const [to, setTo] = useState<Record<string, string>>({});
  const targets = (from: string) => stages.filter((s) => s.key !== from && !blocked.some((b) => b.key === s.key));
  const run = async () => {
    try { for (const b of blocked) { if (!to[b.key]) return toast.error('Choose a destination for each stage'); await api.moveStageLeads(b.key, to[b.key]); } toast.success('Leads moved'); onDone(); }
    catch (e: any) { toast.error(e.message); }
  };
  return (
    <Modal title="Move leads first" onClose={onClose} size="sm" footer={<><button className="btn-secondary !rounded-xl" onClick={onClose}>Cancel</button><button className="btn-primary !rounded-xl" onClick={run}>Move & save</button></>}>
      <p className="mb-3 text-sm text-slate-600">These stages still contain leads. Pick where they should go, then your pipeline changes will be saved.</p>
      <div className="space-y-3">{blocked.map((b) => (
        <Field key={b.key} label={`${stages.find((s) => s.key === b.key)?.label || b.key} (${b.n} leads) →`}><select className="input !rounded-xl" value={to[b.key] || ''} onChange={(e) => setTo({ ...to, [b.key]: e.target.value })}><option value="">Choose a stage…</option>{targets(b.key).map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></Field>
      ))}</div>
    </Modal>
  );
};

// ─── Custom fields ──────────────────────────────────────────────────────────
const FieldsTab: React.FC<{ fields: CustomField[]; onChange: (f: CustomField[]) => void; busy: boolean; onSave: () => void }> = ({ fields, onChange, busy, onSave }) => {
  const upd = (i: number, p: Partial<CustomField>) => onChange(fields.map((f, k) => (k === i ? { ...f, ...p } : f)));
  const add = () => onChange([...fields, { key: '', label: '', type: 'text', options: [], required: false, showInList: false, filterable: true, section: '', helpText: '' }]);
  return (
    <SectionCard
      title="Custom fields"
      subtitle="Add the fields your business needs — budget, ad spend, website, service interest… They show on the lead form, drawer, list columns, and filters."
      actions={<button className="btn-secondary btn-sm !rounded-xl" onClick={add}><Icons.Plus className="h-3.5 w-3.5" /> Add field</button>}
    >
      {fields.length === 0 && <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center text-sm text-slate-500">No custom fields yet. Click “Add field” to create one.</p>}
      <div className="space-y-2.5">{fields.map((f, i) => (
        <div key={f.key || `n${i}`} className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <input className="input !w-48 !rounded-xl bg-white" placeholder="Field label" value={f.label} onChange={(e) => upd(i, { label: e.target.value })} />
            <select className="input !w-36 !rounded-xl bg-white" value={f.type} onChange={(e) => upd(i, { type: e.target.value as FieldType })}>{FIELD_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
            <input className="input !w-44 !rounded-xl bg-white" placeholder="Section (optional)" value={f.section || ''} onChange={(e) => upd(i, { section: e.target.value })} />
            <label className="flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600"><input type="checkbox" checked={f.required} onChange={(e) => upd(i, { required: e.target.checked })} /> Required</label>
            <label className="flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600"><input type="checkbox" checked={f.showInList} onChange={(e) => upd(i, { showInList: e.target.checked })} /> Show in list</label>
            <label className="flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600"><input type="checkbox" checked={f.filterable} onChange={(e) => upd(i, { filterable: e.target.checked })} /> Filterable</label>
            {f.key && <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500" title="Internal key (can't change)">{f.key}</span>}
            <button className="ml-auto rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600" onClick={() => onChange(fields.filter((_, k) => k !== i))}><Icons.Trash className="h-4 w-4" /></button>
          </div>
          {(f.type === 'select' || f.type === 'multiselect') && <div className="mt-2.5"><TagInput value={f.options} onChange={(o) => upd(i, { options: o })} placeholder="Add options and press Enter" /></div>}
        </div>
      ))}</div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <p className="text-xs text-slate-400">Deleting a field hides it but keeps existing values on leads.</p>
        <button className="btn-primary !rounded-xl px-5 shadow-sm" disabled={busy} onClick={onSave}>Save fields</button>
      </div>
    </SectionCard>
  );
};

// ─── Assignment & notifications ─────────────────────────────────────────────
const AssignmentTab: React.FC<{ d: Settings; set: any; busy: boolean; onSave: () => void }> = ({ d, set, busy, onSave }) => {
  const [reps, setReps] = useState<string[]>([]);
  useEffect(() => { api.users().then((r) => setReps(r.users.filter((u) => u.role === 'user').map((u) => u.username))).catch(() => {}); }, []);
  const n = d.notifications || {};
  const tpl = (k: 'newLeadTemplate' | 'stageTemplate' | 'staffTemplate') => ({ name: n[k]?.name || '', language: n[k]?.language || 'en' });
  const setTpl = (k: string, p: any) => set('notifications', { ...n, [k]: { ...tpl(k as any), ...p } });
  return (
    <div className="space-y-4">
      <SectionCard title="Lead assignment" subtitle="Control round-robin distribution for new incoming leads">
        <Toggle checked={d.assignment.autoAssign} onChange={(v) => set('assignment', { ...d.assignment, autoAssign: v })} label="Automatically assign new leads round-robin" />
        <Field label="Exclude from rotation" className="mt-4" hint="These people never receive auto-assigned leads."><TagInput value={d.assignment.excludedUsers} suggestions={reps} onChange={(v) => set('assignment', { ...d.assignment, excludedUsers: v })} placeholder="Type a username" /></Field>
      </SectionCard>
      <SectionCard title="Notifications" subtitle="WhatsApp templates must be approved in WhatsApp Manager">
        <Toggle checked={n.notifyAssigneeInApp !== false} onChange={(v) => set('notifications', { ...n, notifyAssigneeInApp: v })} label="In-app alert when a lead is assigned" />
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {([['staffTemplate', 'Team alert template', 'Sent to a team member when a lead is assigned / a stage notifies'], ['newLeadTemplate', 'New lead → lead template', 'Optional welcome message to a new lead'], ['stageTemplate', 'Stage change → lead template', 'Optional message when a notifying stage is reached']] as const).map(([k, l, h]) => (
            <div key={k} className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <p className="text-xs font-bold text-slate-800">{l}</p>
              <p className="text-[11px] leading-relaxed text-slate-500">{h}</p>
              <input className="input !rounded-xl bg-white" placeholder="template_name" value={tpl(k).name} onChange={(e) => setTpl(k, { name: e.target.value })} />
              <input className="input !rounded-xl bg-white" placeholder="language (en)" value={tpl(k).language} onChange={(e) => setTpl(k, { language: e.target.value })} />
            </div>
          ))}
        </div>
      </SectionCard>
      <div className="flex justify-end"><button className="btn-primary !rounded-xl px-5 shadow-sm" disabled={busy} onClick={onSave}>Save changes</button></div>
    </div>
  );
};

// ─── Integrations status ────────────────────────────────────────────────────
const IntegrationsTab: React.FC = () => {
  const [d, setD] = useState<{ integrations: Record<string, boolean>; webhookUrl: string } | null>(null);
  const loadAll = () => {
    api.integrations().then(setD).catch((e) => toast.error(e.message));
  };

  useEffect(() => { loadAll(); }, []);

  const rows = useMemo(() => [
    ['ai', 'AI (OpenAI-compatible)', 'OPENAI_API_KEY'], ['whatsapp', 'WhatsApp messaging', 'WHATSAPP_TOKEN, WA_PHONE_NUMBER_ID'], ['whatsappTemplates', 'WhatsApp templates & billing', 'WHATSAPP_TOKEN, WABA_ID'],
    ['metaLeadAds', 'Meta Lead Ads (instant forms)', 'META_PAGE_ACCESS_TOKEN'], ['metaAds', 'Meta Ads Manager (CTWA)', 'META_ADS_ACCESS_TOKEN, META_AD_ACCOUNT_ID'],
    ['metaCapi', 'Meta Conversions API', 'META_CAPI_DATASET_ID, META_CAPI_ACCESS_TOKEN'], ['publicLeadApi', 'Public lead API (website forms)', 'LEAD_API_KEY'], ['s3', 'File storage for HR documents', 'USE_S3, S3_BUCKET, AWS keys'],
  ] as const, []);
  if (!d) return <Loading />;
  return (
    <div className="space-y-4">
      <SectionCard title="Webhook URL" subtitle="Meta for Developers → Webhooks callback URL">
        <p className="mb-3 text-sm text-slate-600">Set the callback URL below for <b>WhatsApp Business Account</b> and <b>Page</b> (leadgen), with the verify token from Connectors → WhatsApp Cloud API.</p>
        <div className="flex gap-2">
          <input readOnly className="input !rounded-xl bg-slate-50 font-mono text-xs" value={d.webhookUrl} onFocus={(e) => e.target.select()} />
          <button className="btn-secondary !rounded-xl" onClick={() => { navigator.clipboard.writeText(d.webhookUrl); toast.success('Copied'); }}><Icons.Copy className="h-4 w-4" /></button>
        </div>
        {!/^https:/.test(d.webhookUrl) && <p className="mt-2 text-xs text-amber-600">Set the <b>Public backend URL</b> (Connectors → Domain & server) to your public https address so this URL is correct.</p>}
      </SectionCard>
      <SectionCard title="Connection status" pad={false}>
        <ul className="divide-y divide-slate-100">{rows.map(([k, label, env]) => (
          <li key={k} className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/60">
            <div>
              <p className="text-sm font-semibold text-slate-800">{label}</p>
              <p className="font-mono text-[11px] text-slate-400">{env}</p>
            </div>
            <Badge color={d.integrations[k] ? '#10b981' : '#94a3b8'}>{d.integrations[k] ? 'Connected' : 'Not set'}</Badge>
          </li>
        ))}</ul>
      </SectionCard>
      <p className="text-xs text-slate-400">Add or change credentials in <b>Connectors</b> (sidebar). Secrets are stored encrypted, applied instantly and never shown again after saving.</p>
    </div>
  );
};

export default SettingsView;
