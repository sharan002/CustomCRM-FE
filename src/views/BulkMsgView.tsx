import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Card, Empty, Field, Segmented, Spinner, toast } from '../components/ui';
import { downloadCsv, timeAgo } from '../lib/format';
import type { User, WaTemplate } from '../types';

type Job = { total: number; done: number; success: number; failed: number; skipped: number; errors: string[]; finished: boolean };

/** Bulk WhatsApp campaigns: new contacts from a sheet (promoted to leads when they reply) or existing leads by stage. */
const BulkMsgView: React.FC<{ currentUser: User | null; embedded?: boolean }> = ({ embedded }) => {
  const { settings } = useApp();
  const [mode, setMode] = useState<'contacts' | 'leads'>('contacts');
  const [templates, setTemplates] = useState<WaTemplate[]>([]);
  const [tplName, setTplName] = useState('');
  const [params, setParams] = useState<string[]>([]);
  const [campaign, setCampaign] = useState('');
  const [contacts, setContacts] = useState<{ name: string; phone: string }[]>([]);
  const [fileName, setFileName] = useState('');
  const [stage, setStage] = useState('');
  const [job, setJob] = useState<Job | null>(null);
  const [starting, setStarting] = useState(false);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const timer = useRef<number | undefined>(undefined);

  const loadCampaigns = useCallback(() => api.bulkCampaigns().then((r) => setCampaigns(r.campaigns)).catch(() => {}), []);
  useEffect(() => {
    api.get<{ templates: WaTemplate[] }>('/whatsapp/templates?status=APPROVED&limit=200').then((r) => setTemplates(r.templates || [])).catch(() => {});
    loadCampaigns();
    return () => window.clearTimeout(timer.current);
  }, [loadCampaigns]);

  const tpl = templates.find((t) => t.name === tplName);
  const body = tpl?.components.find((c) => c.type === 'BODY')?.text || '';
  const varCount = useMemo(() => { const m = body.match(/\{\{\s*[\w]+\s*\}\}/g) || []; return new Set(m).size; }, [body]);
  useEffect(() => { setParams(Array.from({ length: varCount }, (_, i) => (i === 0 ? '{{name}}' : ''))); }, [tplName, varCount]);
  const preview = useMemo(() => { let i = 0; return body.replace(/\{\{\s*[\w]+\s*\}\}/g, () => params[i++] || '…').replace(/\{\{\s*name\s*\}\}/gi, 'Alex'); }, [body, params]);

  const onFile = async (f: File) => {
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    const rows = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
    const pick = (r: Record<string, any>, re: RegExp) => { const k = Object.keys(r).find((x) => re.test(x)); return k ? String(r[k]).trim() : ''; };
    const list = rows.map((r) => ({ name: pick(r, /name/i), phone: pick(r, /phone|mobile|whatsapp|contact|number/i) })).filter((r) => r.phone);
    setContacts(list); setFileName(f.name);
    if (!list.length) toast.error('No phone numbers found. The sheet needs a “phone” column (and optionally “name”).');
  };

  const poll = (id: string) => {
    api.bulkJob(id).then((r) => { setJob(r.job); if (!r.job.finished) timer.current = window.setTimeout(() => poll(id), 1500); else { loadCampaigns(); toast.success(`Campaign finished — ${r.job.success} sent, ${r.job.failed} failed`); } }).catch(() => {});
  };
  const send = async () => {
    if (!tpl) return toast.error('Choose an approved template');
    if (!campaign.trim()) return toast.error('Give the campaign a name');
    setStarting(true);
    try {
      const common = { templateName: tpl.name, templateLanguage: tpl.language, bodyParams: params, campaignName: campaign.trim() };
      const r = mode === 'contacts'
        ? await api.bulkWaContacts({ ...common, contacts })
        : await api.bulkWaLeads({ ...common, selectAll: true, view: stage ? `stage:${stage}` : 'all', filters: {}, search: '' });
      setJob({ total: r.total, done: 0, success: 0, failed: 0, skipped: 0, errors: [], finished: false }); poll(r.jobId);
    } catch (e: any) { toast.error(e.message); } finally { setStarting(false); }
  };

  const running = !!job && !job.finished;
  const ready = !!tpl && campaign.trim() && (mode === 'leads' || contacts.length > 0);

  return (
    <div className={embedded ? 'space-y-5' : 'mx-auto max-w-4xl space-y-5 p-4 sm:p-6'}>
      <div className="grid gap-5 lg:grid-cols-5">
        <Card title="1. Audience" className="lg:col-span-2">
          <Segmented value={mode} onChange={(v) => setMode(v as any)} options={[{ value: 'contacts', label: 'New contacts (sheet)' }, { value: 'leads', label: `Existing ${settings.labels.leads.toLowerCase()}` }]} />
          {mode === 'contacts' ? (
            <div className="mt-4 space-y-2">
              <input type="file" accept=".xlsx,.xls,.csv" className="text-sm" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
              <button className="btn-ghost btn-sm" onClick={() => downloadCsv('contacts-template.csv', [['name', 'phone'], ['Jane Doe', '+14155550100']])}>Download template</button>
              {contacts.length > 0 && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{contacts.length} contact(s) from {fileName}. Numbers that already exist as {settings.labels.leads.toLowerCase()} are skipped; people become {settings.labels.leads.toLowerCase()} when they reply.</p>}
            </div>
          ) : (
            <div className="mt-4 space-y-2">
              <Field label="Stage"><select className="input" value={stage} onChange={(e) => setStage(e.target.value)}><option value="">All {settings.labels.leads.toLowerCase()} I can see</option>{settings.stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></Field>
              <p className="text-xs text-slate-500">Up to 2,000 per campaign. Sent to everyone in the chosen stage.</p>
            </div>
          )}
        </Card>

        <Card title="2. Message" className="lg:col-span-3">
          {templates.length === 0 ? <Empty title="No approved templates" hint="Create one in the Template builder and wait for Meta’s approval." /> : (
            <div className="space-y-3">
              <Field label="Approved template"><select className="input" value={tplName} onChange={(e) => setTplName(e.target.value)}><option value="">Choose…</option>{templates.map((t) => <option key={t._id} value={t.name}>{t.name} ({t.language})</option>)}</select></Field>
              {tpl && <>
                <div className="whitespace-pre-wrap rounded-xl bg-emerald-50 p-3 text-sm text-slate-800">{preview || '(no body text)'}</div>
                {params.map((p, i) => <Field key={i} label={`Variable ${i + 1}`} hint={i === 0 ? 'Use {{name}} to insert each contact’s name.' : undefined}><input className="input" value={p} onChange={(e) => setParams((a) => a.map((x, k) => (k === i ? e.target.value : x)))} /></Field>)}
              </>}
              <Field label="Campaign name" hint="Tags replies so you can see which campaign produced which leads."><input className="input" value={campaign} onChange={(e) => setCampaign(e.target.value)} placeholder="e.g. Diwali offer" /></Field>
              <button className="btn-primary w-full" disabled={!ready || starting || running} onClick={send}>{starting ? 'Starting…' : running ? 'Sending…' : mode === 'contacts' ? `Send to ${contacts.length || 0} contacts` : 'Send campaign'}</button>
            </div>
          )}
        </Card>
      </div>

      {job && (
        <Card title="Progress">
          <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-brand-600 transition-all" style={{ width: `${job.total ? Math.round((job.done / job.total) * 100) : 100}%` }} /></div>
          <p className="mt-2 flex items-center gap-2 text-sm text-slate-600">{running && <Spinner className="h-4 w-4" />}{job.done}/{job.total} processed · <span className="text-emerald-700">{job.success} sent</span> · <span className={job.failed ? 'text-red-600' : ''}>{job.failed} failed</span>{job.skipped ? ` · ${job.skipped} skipped (already leads)` : ''}</p>
          {job.errors.length > 0 && <ul className="mt-2 max-h-32 list-disc overflow-y-auto pl-5 text-xs text-red-600">{job.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
        </Card>
      )}

      <Card title="Past campaigns" pad={false}>
        {campaigns.length === 0 ? <div className="p-5"><Empty title="No campaigns yet" /></div> : (
          <table className="w-full text-sm"><thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-2">Campaign</th><th className="px-4 py-2">Awaiting reply</th><th className="px-4 py-2">Became {settings.labels.leads.toLowerCase()}</th><th className="px-4 py-2">Failed</th><th className="px-4 py-2">Last sent</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{campaigns.map((c) => <tr key={c.name}><td className="px-4 py-2 font-semibold">{c.name}</td><td className="px-4 py-2">{c.awaitingReply}</td><td className="px-4 py-2 text-emerald-700">{c.leads}</td><td className={`px-4 py-2 ${c.failed ? 'text-red-600' : ''}`}>{c.failed}</td><td className="px-4 py-2 text-xs text-slate-500">{c.lastSent ? timeAgo(c.lastSent) : '—'}</td></tr>)}</tbody></table>
        )}
      </Card>
    </div>
  );
};

export default BulkMsgView;
