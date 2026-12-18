import React, { useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Badge, Card, Field, Loading, Modal, PageHeader, Tabs, TagInput, Toggle, toast } from '../components/ui';
import { PromptEditor } from '../components/PromptEditor';
import { AiCustomizer } from '../components/AiCustomizer';
import { Icons } from '../components/Icons';
import type { CustomField, FieldType, Settings, Stage, StageType, Temperature } from '../types';

const META_EVENTS = ['', 'Lead', 'Contact', 'Schedule', 'SubmitApplication', 'CompleteRegistration', 'InitiateCheckout', 'AddToCart', 'ViewContent', 'Subscribe', 'StartTrial', 'Purchase'];
const STAGE_TYPES: { v: StageType; l: string; help: string }[] = [
  { v: 'open', l: 'Open', help: 'Still being worked' }, { v: 'won', l: 'Won', help: 'Counts as a sale / purchase' },
  { v: 'lost', l: 'Lost', help: 'Deal fell through (asks for a reason)' }, { v: 'junk', l: 'Junk', help: 'Not a real lead' },
];
const FIELD_TYPES: FieldType[] = ['text', 'textarea', 'number', 'currency', 'date', 'select', 'multiselect', 'checkbox', 'email', 'phone', 'url'];
const PALETTE = ['#3b82f6', '#06b6d4', '#8b5cf6', '#f59e0b', '#f97316', '#10b981', '#ef4444', '#94a3b8', '#ec4899', '#14b8a6'];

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

  const tabs = [{ id: 'customize', label: 'Customize with AI' }, { id: 'general', label: 'General' }, { id: 'pipeline', label: 'Pipeline' }, { id: 'fields', label: 'Custom fields' }, { id: 'lists', label: 'Lists' }, { id: 'assignment', label: 'Assignment' }, { id: 'integrations', label: 'Integrations' }, { id: 'ai', label: 'AI' }];

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <PageHeader title="Settings" subtitle="Everything here applies to the whole workspace immediately" />
      <Tabs tabs={tabs} active={tab} onChange={setTab} />

      {tab === 'customize' && <AiCustomizer />}

      {tab === 'general' && (
        <div className="space-y-4">
          <Card title="Brand">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Company name"><input className="input" value={d.brand.name} onChange={(e) => set('brand', { ...d.brand, name: e.target.value })} /></Field>
              <Field label="Tagline"><input className="input" value={d.brand.tagline} onChange={(e) => set('brand', { ...d.brand, tagline: e.target.value })} /></Field>
              <Field label="Industry" hint="Used by the AI mentor and prompts, e.g. “digital marketing”."><input className="input" value={d.brand.industry} onChange={(e) => set('brand', { ...d.brand, industry: e.target.value })} /></Field>
              <Field label="Logo URL"><input className="input" placeholder="https://…/logo.png" value={d.brand.logoUrl} onChange={(e) => set('brand', { ...d.brand, logoUrl: e.target.value })} /></Field>
              <Field label="Brand colour"><div className="flex items-center gap-2"><input type="color" className="h-10 w-14 cursor-pointer rounded border border-slate-200" value={d.brand.primaryColor} onChange={(e) => set('brand', { ...d.brand, primaryColor: e.target.value })} /><input className="input" value={d.brand.primaryColor} onChange={(e) => set('brand', { ...d.brand, primaryColor: e.target.value })} /></div></Field>
              <div className="grid grid-cols-2 gap-3"><Field label="Currency code"><input className="input" value={d.brand.currency} onChange={(e) => set('brand', { ...d.brand, currency: e.target.value.toUpperCase() })} /></Field><Field label="Symbol"><input className="input" value={d.brand.currencySymbol} onChange={(e) => set('brand', { ...d.brand, currencySymbol: e.target.value })} /></Field></div>
            </div>
          </Card>
          <Card title="Wording" actions={<span className="text-xs text-slate-400">Rename things to match how your team talks</span>}>
            <div className="grid gap-3 sm:grid-cols-3">
              {([['lead', 'A lead is called (singular)'], ['leads', 'Leads (plural)'], ['product', 'Product / service is called'], ['purchased', 'Won deals are called'], ['rep', 'Sales person is called']] as const).map(([k, l]) => (
                <Field key={k} label={l}><input className="input" value={d.labels[k]} onChange={(e) => set('labels', { ...d.labels, [k]: e.target.value })} /></Field>
              ))}
            </div>
          </Card>
          <Card title="Revenue tracking">
            <div className="flex flex-wrap items-center gap-6"><Toggle checked={d.revenue.enabled} onChange={(v) => set('revenue', { ...d.revenue, enabled: v })} label="Track deal value & installments" />
              <Field label="Default installments"><input type="number" min={1} max={36} className="input !w-24" value={d.revenue.defaultInstallments} onChange={(e) => set('revenue', { ...d.revenue, defaultInstallments: Number(e.target.value) })} /></Field></div>
          </Card>
          <div className="flex justify-end"><button className="btn-primary" disabled={busy} onClick={() => save({ brand: d.brand, labels: d.labels, revenue: d.revenue })}>Save</button></div>
        </div>
      )}

      {tab === 'pipeline' && <PipelineTab d={d} set={set} busy={busy} onSave={() => save({ stages: d.stages })} />}
      {tab === 'fields' && <FieldsTab fields={d.customFields} onChange={(f) => set('customFields', f)} busy={busy} onSave={() => save({ customFields: d.customFields }, 'Custom fields saved')} />}

      {tab === 'lists' && (
        <div className="space-y-4">
          <Card title="Temperatures" actions={<span className="text-xs text-slate-400">How warm a lead is — the AI can set this automatically</span>}>
            <div className="space-y-2">{d.temperatures.map((t, i) => (
              <div key={i} className="flex items-center gap-2"><input type="color" className="h-9 w-10 rounded border border-slate-200" value={t.color} onChange={(e) => set('temperatures', d.temperatures.map((x, k) => (k === i ? { ...x, color: e.target.value } : x)))} />
                <input className="input" value={t.label} onChange={(e) => set('temperatures', d.temperatures.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} />
                <button className="p-2 text-slate-400 hover:text-red-600" onClick={() => set('temperatures', d.temperatures.filter((_, k) => k !== i))}><Icons.X className="h-4 w-4" /></button></div>
            ))}</div>
            <button className="btn-ghost btn-sm mt-2" onClick={() => set('temperatures', [...d.temperatures, { key: '', label: '', color: '#64748b' } as Temperature])}><Icons.Plus className="h-3.5 w-3.5" /> Add</button>
          </Card>
          <Card title="Lead sources"><TagInput value={d.sources} onChange={(v) => set('sources', v)} placeholder="Add a source and press Enter" /></Card>
          <Card title={`${d.labels.product}s`}><TagInput value={d.products} onChange={(v) => set('products', v)} placeholder="Add and press Enter" /></Card>
          <Card title="Lost reasons" actions={<span className="text-xs text-slate-400">Asked when a lead moves to a “lost” stage</span>}><TagInput value={d.lostReasons} onChange={(v) => set('lostReasons', v)} placeholder="Add a reason and press Enter" /></Card>
          <div className="flex justify-end"><button className="btn-primary" disabled={busy} onClick={() => save({ temperatures: d.temperatures, sources: d.sources, products: d.products, lostReasons: d.lostReasons })}>Save lists</button></div>
        </div>
      )}

      {tab === 'assignment' && <AssignmentTab d={d} set={set} busy={busy} onSave={() => save({ assignment: d.assignment, notifications: d.notifications })} />}
      {tab === 'integrations' && <IntegrationsTab />}
      {tab === 'ai' && (
        <div className="space-y-4">
          <Card title="AI features"><p className="text-sm text-slate-600">Every AI screen has its own prompt editor right on the page (Review Meeting, Sales Training, AI Mentor, Statistics, Daily Report, Lead assistant). Lead scoring is configured here.</p>
            <div className="mt-3"><Toggle checked={(d.ai as any).autoScore !== false} onChange={(v) => set('ai', { ...d.ai, autoScore: v } as any)} label="Automatically rate lead temperature from conversations and remarks" /></div>
            <div className="mt-3 flex justify-end"><button className="btn-primary btn-sm" disabled={busy} onClick={() => save({ ai: { autoScore: (d.ai as any).autoScore !== false } })}>Save</button></div>
          </Card>
          <Card title="Lead scoring prompt"><PromptEditor keys={['leadScoring']} title="Lead scoring prompt" defaultOpen /></Card>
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
    <div className="space-y-4">
      <p className="text-sm text-slate-600">Your pipeline is the ordered list of stages a lead moves through. Mark which stages mean <b>won</b> (a sale), <b>lost</b> or <b>junk</b> — reports, revenue and the Purchased page follow those types.</p>
      <div className="space-y-2">
        {d.stages.map((s, i) => (
          <div key={s.key || `n${i}`} className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-col"><button className="text-slate-300 hover:text-slate-700" onClick={() => move(i, -1)} disabled={i === 0}>▲</button><button className="text-slate-300 hover:text-slate-700" onClick={() => move(i, 1)} disabled={i === d.stages.length - 1}>▼</button></div>
              <input type="color" className="h-9 w-10 rounded border border-slate-200" value={s.color} onChange={(e) => upd(i, { color: e.target.value })} />
              <input className="input !w-48" placeholder="Stage name" value={s.label} onChange={(e) => upd(i, { label: e.target.value })} />
              <select className="input !w-32" value={s.type} onChange={(e) => upd(i, { type: e.target.value as StageType })}>{STAGE_TYPES.map((t) => <option key={t.v} value={t.v} title={t.help}>{t.l}</option>)}</select>
              <select className="input !w-44" value={s.metaEvent} onChange={(e) => upd(i, { metaEvent: e.target.value })} title="Event sent to Meta Conversions API when a lead enters this stage"><option value="">No Meta event</option>{META_EVENTS.filter(Boolean).map((m) => <option key={m} value={m}>Meta: {m}</option>)}</select>
              <label className="flex items-center gap-1.5 text-xs text-slate-600" title="WhatsApp the team / lead when a lead enters this stage (needs approved templates)"><input type="checkbox" checked={s.notify} onChange={(e) => upd(i, { notify: e.target.checked })} /> Notify</label>
              <button className="ml-auto p-1.5 text-slate-300 hover:text-red-600" onClick={() => set('stages', d.stages.filter((_, k) => k !== i))} title="Remove stage"><Icons.Trash className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between"><button className="btn-secondary" onClick={add}><Icons.Plus className="h-4 w-4" /> Add stage</button><button className="btn-primary" disabled={busy} onClick={onSave}>Save pipeline</button></div>
      <p className="text-xs text-slate-400">Notifications are opt-in per stage — nothing is sent for a stage unless “Notify” is ticked. Removing a stage that still has leads will ask you where to move them.</p>
    </div>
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
    <Modal title="Move leads first" onClose={onClose} size="sm" footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={run}>Move & save</button></>}>
      <p className="mb-3 text-sm text-slate-600">These stages still contain leads. Pick where they should go, then your pipeline changes will be saved.</p>
      <div className="space-y-3">{blocked.map((b) => (
        <Field key={b.key} label={`${stages.find((s) => s.key === b.key)?.label || b.key} (${b.n} leads) →`}><select className="input" value={to[b.key] || ''} onChange={(e) => setTo({ ...to, [b.key]: e.target.value })}><option value="">Choose a stage…</option>{targets(b.key).map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></Field>
      ))}</div>
    </Modal>
  );
};

// ─── Custom fields ──────────────────────────────────────────────────────────
const FieldsTab: React.FC<{ fields: CustomField[]; onChange: (f: CustomField[]) => void; busy: boolean; onSave: () => void }> = ({ fields, onChange, busy, onSave }) => {
  const upd = (i: number, p: Partial<CustomField>) => onChange(fields.map((f, k) => (k === i ? { ...f, ...p } : f)));
  const add = () => onChange([...fields, { key: '', label: '', type: 'text', options: [], required: false, showInList: false, filterable: true, section: '', helpText: '' }]);
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">Add the fields your business needs — budget, ad spend, website, service interest… They show on the lead form and drawer, can appear as list columns, and can be used in custom filters.</p>
      {fields.length === 0 && <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No custom fields yet.</p>}
      <div className="space-y-2">{fields.map((f, i) => (
        <div key={f.key || `n${i}`} className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center gap-2">
            <input className="input !w-48" placeholder="Field label" value={f.label} onChange={(e) => upd(i, { label: e.target.value })} />
            <select className="input !w-36" value={f.type} onChange={(e) => upd(i, { type: e.target.value as FieldType })}>{FIELD_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
            <input className="input !w-44" placeholder="Section (optional)" value={f.section || ''} onChange={(e) => upd(i, { section: e.target.value })} />
            <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={f.required} onChange={(e) => upd(i, { required: e.target.checked })} /> Required</label>
            <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={f.showInList} onChange={(e) => upd(i, { showInList: e.target.checked })} /> Show in list</label>
            <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={f.filterable} onChange={(e) => upd(i, { filterable: e.target.checked })} /> Filterable</label>
            {f.key && <span className="text-[10px] text-slate-400" title="Internal key (can't change)">{f.key}</span>}
            <button className="ml-auto p-1.5 text-slate-300 hover:text-red-600" onClick={() => onChange(fields.filter((_, k) => k !== i))}><Icons.Trash className="h-4 w-4" /></button>
          </div>
          {(f.type === 'select' || f.type === 'multiselect') && <div className="mt-2"><TagInput value={f.options} onChange={(o) => upd(i, { options: o })} placeholder="Add options and press Enter" /></div>}
        </div>
      ))}</div>
      <div className="flex items-center justify-between"><button className="btn-secondary" onClick={add}><Icons.Plus className="h-4 w-4" /> Add field</button><button className="btn-primary" disabled={busy} onClick={onSave}>Save fields</button></div>
      <p className="text-xs text-slate-400">Deleting a field hides it but keeps existing values on leads.</p>
    </div>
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
      <Card title="Lead assignment">
        <Toggle checked={d.assignment.autoAssign} onChange={(v) => set('assignment', { ...d.assignment, autoAssign: v })} label="Automatically assign new leads round-robin" />
        <Field label="Exclude from rotation" className="mt-4" hint="These people never receive auto-assigned leads."><TagInput value={d.assignment.excludedUsers} suggestions={reps} onChange={(v) => set('assignment', { ...d.assignment, excludedUsers: v })} placeholder="Type a username" /></Field>
      </Card>
      <Card title="Notifications" actions={<span className="text-xs text-slate-400">WhatsApp templates must be approved in WhatsApp Manager</span>}>
        <Toggle checked={n.notifyAssigneeInApp !== false} onChange={(v) => set('notifications', { ...n, notifyAssigneeInApp: v })} label="In-app alert when a lead is assigned" />
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {([['staffTemplate', 'Team alert template', 'Sent to a team member when a lead is assigned / a stage notifies'], ['newLeadTemplate', 'New lead → lead template', 'Optional welcome message to a new lead'], ['stageTemplate', 'Stage change → lead template', 'Optional message when a notifying stage is reached']] as const).map(([k, l, h]) => (
            <div key={k} className="space-y-2 rounded-lg bg-slate-50 p-3"><p className="text-xs font-bold text-slate-700">{l}</p><p className="text-[11px] text-slate-500">{h}</p>
              <input className="input" placeholder="template_name" value={tpl(k).name} onChange={(e) => setTpl(k, { name: e.target.value })} /><input className="input" placeholder="language (en)" value={tpl(k).language} onChange={(e) => setTpl(k, { language: e.target.value })} /></div>
          ))}
        </div>
      </Card>
      <div className="flex justify-end"><button className="btn-primary" disabled={busy} onClick={onSave}>Save</button></div>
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
      <Card title="Webhook URL">
        <p className="mb-2 text-sm text-slate-600">In Meta for Developers → your app → Webhooks, set the callback URL below for <b>WhatsApp Business Account</b> and <b>Page</b> (leadgen), with the verify token from Connectors → WhatsApp Cloud API.</p>
        <div className="flex gap-2"><input readOnly className="input font-mono text-xs" value={d.webhookUrl} onFocus={(e) => e.target.select()} /><button className="btn-secondary" onClick={() => { navigator.clipboard.writeText(d.webhookUrl); toast.success('Copied'); }}><Icons.Copy className="h-4 w-4" /></button></div>
        {!/^https:/.test(d.webhookUrl) && <p className="mt-2 text-xs text-amber-600">Set the <b>Public backend URL</b> (Connectors → Domain & server) to your public https address so this URL is correct.</p>}
      </Card>
      <Card title="Connection status" pad={false}>
        <ul className="divide-y divide-slate-100">{rows.map(([k, label, env]) => (
          <li key={k} className="flex items-center justify-between gap-3 px-5 py-3"><div><p className="text-sm font-semibold text-slate-800">{label}</p><p className="text-xs text-slate-400">{env}</p></div><Badge color={d.integrations[k] ? '#10b981' : '#94a3b8'}>{d.integrations[k] ? 'Connected' : 'Not set'}</Badge></li>
        ))}</ul>
      </Card>
      <p className="text-xs text-slate-400">Add or change credentials in <b>Connectors</b> (sidebar). Secrets are stored encrypted, applied instantly and never shown again after saving.</p>
    </div>
  );
};

export default SettingsView;
