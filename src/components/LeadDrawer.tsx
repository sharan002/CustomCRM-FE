import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Avatar, Badge, Drawer, Empty, Field, Loading, Tabs, TagInput, confirmDialog, toast, Spinner } from './ui';
import { CustomFieldInput } from './CustomFieldInput';
import { PromptEditor } from './PromptEditor';
import { Icons } from './Icons';
import { fmtDate, timeAgo, toLocalInput } from '../lib/format';
import type { ActivityItem, AiMessage, Installment, Lead } from '../types';

interface Props { leadId: string; onClose: () => void; onChanged: (lead?: Lead) => void }

/** Right-hand lead panel: details, activity, deal, WhatsApp, AI. */
export const LeadDrawer: React.FC<Props> = ({ leadId, onClose, onChanged }) => {
  const { settings, isAdmin, stageOf, tempOf } = useApp();
  const [lead, setLead] = useState<Lead | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('details');

  const load = useCallback(async () => {
    try { const r = await api.lead(leadId); setLead(r.lead); setError(''); } catch (e: any) { setError(e.message); }
  }, [leadId]);
  useEffect(() => { setLead(null); setTab('details'); load(); }, [load]);

  const patch = (l: Lead) => { setLead(l); onChanged(l); };
  const stage = stageOf(lead?.pipeline);
  const showDeal = settings.revenue.enabled;
  const tabs = [
    { id: 'details', label: 'Details' }, { id: 'activity', label: 'Activity' },
    ...(showDeal ? [{ id: 'deal', label: 'Deal' }] : []),
    { id: 'whatsapp', label: 'WhatsApp' }, { id: 'ai', label: 'AI' },
  ];

  return (
    <Drawer onClose={onClose}>
      {!lead ? (error ? <div className="p-6 text-sm text-red-600">{error}</div> : <Loading />) : (
        <div className="flex h-full flex-col">
          <div className="border-b border-slate-100 p-5">
            <div className="flex items-start gap-3">
              <Avatar name={lead.name || lead.phone} size={44} />
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-bold text-slate-900">{lead.name || lead.phone}</h2>
                <p className="text-sm text-slate-500">{lead.phone}{lead.company ? ` · ${lead.company}` : ''}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {stage && <Badge color={stage.color}>{stage.label}</Badge>}
                  {lead.temperature && tempOf(lead.temperature) && <Badge color={tempOf(lead.temperature)!.color}>{tempOf(lead.temperature)!.label}</Badge>}
                  {lead.assignedTo ? <span className="text-xs text-slate-500">→ {lead.assignedTo}</span> : <span className="text-xs text-amber-600">Unassigned</span>}
                </div>
              </div>
              <button onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"><Icons.X className="h-5 w-5" /></button>
            </div>
            <Tabs tabs={tabs} active={tab} onChange={setTab} className="mt-4" />
          </div>
          <div className="flex-1 overflow-y-auto p-5">
            {tab === 'details' && <DetailsTab lead={lead} onSaved={patch} onDeleted={() => { onChanged(); onClose(); }} />}
            {tab === 'activity' && <ActivityTab lead={lead} onSaved={patch} />}
            {tab === 'deal' && <DealTab lead={lead} onSaved={patch} />}
            {tab === 'whatsapp' && <WhatsAppTab lead={lead} onSent={load} />}
            {tab === 'ai' && <AiTab lead={lead} onSummary={load} />}
          </div>
        </div>
      )}
    </Drawer>
  );
};

// ─── Details ────────────────────────────────────────────────────────────────
const DetailsTab: React.FC<{ lead: Lead; onSaved: (l: Lead) => void; onDeleted: () => void }> = ({ lead, onSaved, onDeleted }) => {
  const { settings, isAdmin } = useApp();
  const [f, setF] = useState<any>(null);
  const [cf, setCf] = useState<Record<string, any>>({});
  const [reps, setReps] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [lostReason, setLostReason] = useState('');

  useEffect(() => {
    setF({ name: lead.name || '', phone: lead.phone, email: lead.email || '', company: lead.company || '', designation: lead.designation || '', city: lead.city || '', source: lead.source || '', product: lead.product || '', campaign: lead.campaign || '', pipeline: lead.pipeline, temperature: lead.temperature || '', assignedTo: lead.assignedTo || '', tags: lead.tags || [], reminder: toLocalInput(lead.reminder), reminderNote: lead.reminderNote || '' });
    setCf(lead.customFields || {}); setLostReason(lead.lostReason || '');
  }, [lead]);
  useEffect(() => { if (isAdmin) api.users().then((r) => setReps(r.users.filter((u) => u.role === 'user' || u.role === 'admin').map((u) => u.username))).catch(() => {}); }, [isAdmin]);
  const sections = useMemo(() => {
    const m = new Map<string, typeof settings.customFields>();
    for (const c of settings.customFields) { const s = c.section || 'Additional details'; m.set(s, [...(m.get(s) || []), c]); }
    return [...m.entries()];
  }, [settings.customFields]);
  if (!f) return null;
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  const targetStage = settings.stages.find((s) => s.key === f.pipeline);

  const save = async () => {
    if (targetStage?.type === 'lost' && f.pipeline !== lead.pipeline && settings.lostReasons.length && !lostReason) return toast.error('Pick a lost reason');
    setBusy(true);
    try {
      const body: any = { ...f, reminder: f.reminder ? new Date(f.reminder).toISOString() : null, customFields: cf, lostReason };
      if (!isAdmin) delete body.assignedTo;
      const r = await api.updateLead(lead._id, body);
      toast.success('Saved'); onSaved(r.lead);
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!(await confirmDialog({ title: `Delete this ${settings.labels.lead.toLowerCase()}?`, message: 'This also removes its remarks and deal. It cannot be undone.', confirmLabel: 'Delete', danger: true }))) return;
    try { await api.deleteLead(lead._id); toast.success('Deleted'); onDeleted(); } catch (e: any) { toast.error(e.message); }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name"><input className="input" value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="Phone"><input className="input" value={f.phone} disabled={!isAdmin && settings.developerConfig?.permissions?.allowEditPhone === false} onChange={(e) => set('phone', e.target.value)} /></Field>
        <Field label="Email"><input className="input" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
        <Field label="Company"><input className="input" value={f.company} onChange={(e) => set('company', e.target.value)} /></Field>
        <Field label="Designation"><input className="input" value={f.designation} onChange={(e) => set('designation', e.target.value)} /></Field>
        <Field label="City"><input className="input" value={f.city} onChange={(e) => set('city', e.target.value)} /></Field>
        <Field label="Source"><select className="input" value={f.source} onChange={(e) => set('source', e.target.value)}><option value="">—</option>{[...new Set([...settings.sources, f.source].filter(Boolean))].map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label={settings.labels.product}><input className="input" list="drawer-products" value={f.product} onChange={(e) => set('product', e.target.value)} /><datalist id="drawer-products">{settings.products.map((p) => <option key={p} value={p} />)}</datalist></Field>
        <Field label="Campaign"><input className="input" value={f.campaign} onChange={(e) => set('campaign', e.target.value)} /></Field>
        <Field label="Stage"><select className="input" value={f.pipeline} onChange={(e) => set('pipeline', e.target.value)}>{settings.stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></Field>
        {targetStage?.type === 'lost' && (
          <Field label="Lost reason"><select className="input" value={lostReason} onChange={(e) => setLostReason(e.target.value)}><option value="">—</option>{settings.lostReasons.map((r) => <option key={r}>{r}</option>)}</select></Field>
        )}
        <Field label="Temperature (AI)" hint="Automatically classified by AI from remarks">
          <div className="flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-600">
            {(() => {
              const temp = settings.temperatures.find((t) => t.key === lead.temperature);
              return temp
                ? <Badge color={temp.color}>{temp.label}</Badge>
                : <span className="text-slate-400">Pending AI analysis (add a remark)</span>;
            })()}
          </div>
        </Field>
        {isAdmin && <Field label={settings.labels.rep}><select className="input" value={f.assignedTo} onChange={(e) => set('assignedTo', e.target.value)}><option value="">Unassigned</option>{reps.map((r) => <option key={r}>{r}</option>)}</select></Field>}
        <Field label="Next follow-up"><input type="datetime-local" className="input" value={f.reminder} onChange={(e) => set('reminder', e.target.value)} /></Field>
        <Field label="Follow-up note"><input className="input" value={f.reminderNote} onChange={(e) => set('reminderNote', e.target.value)} /></Field>
        <Field label="Tags" className="sm:col-span-2"><TagInput value={f.tags} onChange={(v) => set('tags', v)} /></Field>
      </div>
      {sections.map(([title, fields]) => (
        <div key={title}>
          <h4 className="mb-2 border-b border-slate-100 pb-1 text-xs font-bold uppercase tracking-wide text-slate-500">{title}</h4>
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map((c) => <Field key={c.key} label={c.label} required={c.required} hint={c.helpText} className={c.type === 'textarea' ? 'sm:col-span-2' : ''}><CustomFieldInput field={c} value={cf[c.key]} onChange={(v) => setCf((x) => ({ ...x, [c.key]: v }))} /></Field>)}
          </div>
        </div>
      ))}
      {lead.ctwa?.adId && <p className="rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-800">Came from a Click-to-WhatsApp ad{lead.ctwa.headline ? `: “${lead.ctwa.headline}”` : ''}.</p>}
      <p className="text-xs text-slate-400">Created {fmtDate(lead.createdAt, true)}{lead.createdBy ? ` by ${lead.createdBy}` : ''}</p>
      <div className="sticky bottom-0 -mx-5 flex items-center justify-between gap-2 border-t border-slate-100 bg-white px-5 py-3">
        {isAdmin ? <button className="btn-ghost text-red-600" onClick={remove}><Icons.Trash className="h-4 w-4" /> Delete</button> : <span />}
        <button className="btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </div>
    </div>
  );
};

// ─── Activity (remarks + timeline) ──────────────────────────────────────────
const ActivityTab: React.FC<{ lead: Lead; onSaved: (l: Lead) => void }> = ({ lead, onSaved }) => {
  const { settings, isAdmin } = useApp();
  const [text, setText] = useState('');
  const [reminder, setReminder] = useState('');
  const [stage, setStage] = useState('');
  const [lostReason, setLostReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [timeline, setTimeline] = useState<ActivityItem[] | null>(null);
  const target = settings.stages.find((s) => s.key === stage);

  const loadTl = useCallback(() => { api.timeline(lead._id).then((r) => setTimeline(r.timeline)).catch(() => setTimeline([])); }, [lead._id]);
  useEffect(loadTl, [loadTl, lead.updatedAt]);

  const add = async () => {
    if (!text.trim()) return;
    if (target?.type === 'lost' && settings.lostReasons.length && !lostReason) return toast.error('Pick a lost reason');
    setBusy(true);
    try {
      const r = await api.addRemark(lead._id, { remark: text.trim(), reminder: reminder ? new Date(reminder).toISOString() : null, pipeline: stage || undefined, lostReason: lostReason || undefined });
      setText(''); setReminder(''); setStage(''); setLostReason(''); onSaved(r.lead); loadTl();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const delRemark = async (rid?: string) => {
    if (!rid || !(await confirmDialog({ title: 'Delete this remark?', danger: true, confirmLabel: 'Delete' }))) return;
    try { await api.deleteRemark(lead._id, rid); onSaved((await api.lead(lead._id)).lead); } catch (e: any) { toast.error(e.message); }
  };

  const remarks = [...(lead.remarks || [])].reverse();
  const describe = (a: ActivityItem) => {
    switch (a.type) {
      case 'stage': return `moved stage ${a.from ? `${settings.stages.find((s) => s.key === a.from)?.label || a.from} → ` : '→ '}${settings.stages.find((s) => s.key === a.to)?.label || a.to}`;
      case 'assign': return `assigned to ${a.to || 'nobody'}`;
      case 'temperature': return `temperature ${a.from || '—'} → ${a.to || '—'}`;
      case 'reminder': return `follow-up ${a.to === 'cleared' ? 'cleared' : `set for ${fmtDate(a.to, true)}`}`;
      case 'remark': return 'added a remark';
      case 'message': return `sent a message${a.note ? `: ${a.note}` : ''}`;
      case 'field_update': return `edited ${a.note}`;
      case 'revenue': return `updated deal (${a.to})`;
      case 'created': return 'created the lead';
      default: return `${a.type}${a.note ? `: ${a.note}` : ''}`;
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2 rounded-xl border border-slate-200 p-3">
        <textarea className="input h-20" placeholder="Write a remark — what happened, what's next…" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="grid gap-2 sm:grid-cols-2">
          <select className="input" value={stage} onChange={(e) => setStage(e.target.value)}><option value="">Keep stage ({settings.stages.find((s) => s.key === lead.pipeline)?.label})</option>{settings.stages.filter((s) => s.key !== lead.pipeline).map((s) => <option key={s.key} value={s.key}>→ {s.label}</option>)}</select>
          <input type="datetime-local" className="input" value={reminder} onChange={(e) => setReminder(e.target.value)} title="Next follow-up" />
          {target?.type === 'lost' && <select className="input sm:col-span-2" value={lostReason} onChange={(e) => setLostReason(e.target.value)}><option value="">Lost reason…</option>{settings.lostReasons.map((r) => <option key={r}>{r}</option>)}</select>}
        </div>
        <div className="flex justify-end"><button className="btn-primary" onClick={add} disabled={busy || !text.trim()}>{busy ? 'Saving…' : 'Add remark'}</button></div>
      </div>

      <div>
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Remarks ({remarks.length})</h4>
        {remarks.length === 0 ? <p className="text-sm text-slate-400">No remarks yet.</p> : (
          <ul className="space-y-2">{remarks.map((r, i) => (
            <li key={r._id || i} className="group rounded-lg bg-slate-50 p-3 text-sm">
              <p className="whitespace-pre-wrap text-slate-800">{r.remark}</p>
              <div className="mt-1 flex items-center justify-between text-xs text-slate-400"><span>{r.by || 'system'} · {fmtDate(r.timestamp, true)}</span>{isAdmin && <button className="opacity-0 transition group-hover:opacity-100 hover:text-red-600" onClick={() => delRemark(r._id)}>Delete</button>}</div>
            </li>
          ))}</ul>
        )}
      </div>

      <div>
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Timeline</h4>
        {timeline === null ? <Loading /> : timeline.length === 0 ? <p className="text-sm text-slate-400">Nothing yet.</p> : (
          <ol className="relative space-y-3 border-l border-slate-200 pl-4">{timeline.map((a) => (
            <li key={a._id} className="relative text-sm"><span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-brand-500 ring-4 ring-white" />
              <span className="font-semibold text-slate-800">{a.user || 'System'}</span> <span className="text-slate-600">{describe(a)}</span>
              <div className="text-xs text-slate-400">{timeAgo(a.at)}</div></li>
          ))}</ol>
        )}
      </div>
    </div>
  );
};

// ─── Deal ───────────────────────────────────────────────────────────────────
const DealTab: React.FC<{ lead: Lead; onSaved: (l: Lead) => void }> = ({ lead, onSaved }) => {
  const { settings, money, isAdmin } = useApp();
  const [value, setValue] = useState<number | ''>(lead.deal?.value ?? '');
  const [inst, setInst] = useState<Installment[]>(lead.deal?.installments || []);
  const [notes, setNotes] = useState(lead.deal?.notes || '');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setValue(lead.deal?.value ?? ''); setInst(lead.deal?.installments || []); setNotes(lead.deal?.notes || ''); }, [lead.deal]);

  const paid = inst.filter((i) => i.status === 'Paid').reduce((a, i) => a + Number(i.amount || 0), 0);
  const upd = (idx: number, p: Partial<Installment>) => setInst((a) => a.map((x, i) => (i === idx ? { ...x, ...p } : x)));
  const split = () => {
    const n = settings.revenue.defaultInstallments || 1; const v = Number(value) || 0;
    if (!v) return toast.error('Enter the deal value first');
    const each = Math.floor((v / n) * 100) / 100; const now = new Date();
    setInst(Array.from({ length: n }, (_, i) => { const d = new Date(now); d.setMonth(d.getMonth() + i); return { dueDate: d.toISOString().slice(0, 10), amount: i === n - 1 ? Math.round((v - each * (n - 1)) * 100) / 100 : each, status: 'Pending' as const }; }));
  };
  const save = async () => {
    setBusy(true);
    try { const r = await api.saveDeal(lead._id, { value: Number(value) || 0, installments: inst, notes }); toast.success('Deal saved'); onSaved(r.lead); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const toggle = async (i: Installment) => {
    if (!i._id) return toast.error('Save the deal first');
    try { const r = i.status === 'Paid' ? await api.unpayInstallment(lead._id, i._id) : await api.payInstallment(lead._id, i._id, {}); onSaved(r.lead); } catch (e: any) { toast.error(e.message); }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Deal value</p><p className="text-lg font-bold">{money(Number(value) || 0)}</p></div>
        <div className="rounded-lg bg-emerald-50 p-3"><p className="text-xs text-emerald-700">Collected</p><p className="text-lg font-bold text-emerald-700">{money(paid)}</p></div>
        <div className="rounded-lg bg-amber-50 p-3"><p className="text-xs text-amber-700">Pending</p><p className="text-lg font-bold text-amber-700">{money(Math.max(0, (Number(value) || 0) - paid))}</p></div>
      </div>
      <Field label={`Deal value (${settings.brand.currencySymbol})`}><input type="number" min={0} className="input" value={value} onChange={(e) => setValue(e.target.value === '' ? '' : Number(e.target.value))} /></Field>
      <div>
        <div className="mb-2 flex items-center justify-between"><h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Installments</h4>
          <div className="flex gap-2"><button className="btn-ghost btn-sm" onClick={split}>Split evenly ({settings.revenue.defaultInstallments})</button><button className="btn-secondary btn-sm" onClick={() => setInst((a) => [...a, { dueDate: new Date().toISOString().slice(0, 10), amount: 0, status: 'Pending' }])}><Icons.Plus className="h-3.5 w-3.5" /> Add</button></div></div>
        {inst.length === 0 ? <p className="text-sm text-slate-400">No installments — the full value is treated as one payment once you add one.</p> : (
          <ul className="space-y-2">{inst.map((i, idx) => (
            <li key={i._id || idx} className={`flex items-center gap-2 rounded-lg border p-2 ${i.status === 'Paid' ? 'border-emerald-200 bg-emerald-50/50' : 'border-slate-200'}`}>
              <span className="w-5 text-xs text-slate-400">{idx + 1}</span>
              <input type="date" className="input !w-36 !py-1.5" value={(i.dueDate || '').slice(0, 10)} disabled={i.status === 'Paid'} onChange={(e) => upd(idx, { dueDate: e.target.value })} />
              <input type="number" className="input !w-28 !py-1.5" value={i.amount} disabled={i.status === 'Paid'} onChange={(e) => upd(idx, { amount: Number(e.target.value) })} />
              <button className={`btn-sm ${i.status === 'Paid' ? 'btn-secondary' : 'btn-primary'}`} onClick={() => toggle(i)}>{i.status === 'Paid' ? 'Paid ✓' : 'Mark paid'}</button>
              {i.status !== 'Paid' && <button className="ml-auto p-1 text-slate-400 hover:text-red-600" onClick={() => setInst((a) => a.filter((_, k) => k !== idx))}><Icons.X className="h-4 w-4" /></button>}
            </li>
          ))}</ul>
        )}
      </div>
      <Field label="Notes"><textarea className="input h-16" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <div className="flex justify-end"><button className="btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save deal'}</button></div>
    </div>
  );
};

// ─── WhatsApp ───────────────────────────────────────────────────────────────
const WhatsAppTab: React.FC<{ lead: Lead; onSent: () => void }> = ({ lead, onSent }) => {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [tpls, setTpls] = useState<{ name: string; language: string }[]>([]);
  const [tpl, setTpl] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { api.get<{ templates: any[] }>('/whatsapp/templates?status=APPROVED&limit=100').then((r) => setTpls((r.templates || []).map((t) => ({ name: t.name, language: t.language })))).catch(() => {}); }, []);
  useEffect(() => { end.current?.scrollIntoView(); }, [lead.conversations?.length]);

  const send = async () => {
    setBusy(true);
    try {
      if (tpl) { const t = tpls.find((x) => x.name === tpl)!; await api.sendLeadMessage(lead._id, { template: { name: t.name, language: t.language, components: [{ type: 'body', parameters: [{ type: 'text', text: lead.name || 'there' }] }] } }); }
      else await api.sendLeadMessage(lead._id, { text });
      setText(''); setTpl(''); onSent();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const convo = lead.conversations || [];

  return (
    <div className="flex h-full min-h-[420px] flex-col">
      <div className="flex-1 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3">
        {convo.length === 0 && <Empty title="No messages yet" hint="Messages you send here and replies from the lead appear in this thread." />}
        {convo.map((c, i) => {
          const out = c.direction === 'out';
          return (<div key={i} className={`flex ${out ? 'justify-end' : 'justify-start'}`}><div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${out ? 'bg-brand-600 text-white' : 'bg-white text-slate-800 shadow-sm'}`}><p className="whitespace-pre-wrap">{out ? c.botReply : c.userMsg}</p><p className={`mt-0.5 text-[10px] ${out ? 'text-white/70' : 'text-slate-400'}`}>{timeAgo(c.timestamp)}</p></div></div>);
        })}
        <div ref={end} />
      </div>
      <div className="mt-3 space-y-2">
        {tpls.length > 0 && <select className="input" value={tpl} onChange={(e) => setTpl(e.target.value)}><option value="">Free text (24-hour window)</option>{tpls.map((t) => <option key={t.name} value={t.name}>Template: {t.name}</option>)}</select>}
        {!tpl && <textarea className="input h-20" placeholder="Type a WhatsApp message…" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && text.trim()) send(); }} />}
        <div className="flex justify-end"><button className="btn-primary" onClick={send} disabled={busy || (!tpl && !text.trim())}><Icons.Send className="h-4 w-4" /> {busy ? 'Sending…' : 'Send'}</button></div>
      </div>
    </div>
  );
};

// ─── AI ─────────────────────────────────────────────────────────────────────
const AiTab: React.FC<{ lead: Lead; onSummary: () => void }> = ({ lead, onSummary }) => {
  const { isAdmin } = useApp();
  const [msgs, setMsgs] = useState<AiMessage[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [sumBusy, setSumBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs]);

  const ask = async (question: string) => {
    if (!question.trim()) return;
    const history = msgs; setMsgs([...history, { role: 'user', content: question }]); setQ(''); setBusy(true);
    try { const r = await api.leadAssistant(lead._id, question, history); setMsgs((m) => [...m, { role: 'assistant', content: r.answer }]); }
    catch (e: any) { setMsgs((m) => [...m, { role: 'assistant', content: `⚠ ${e.message}` }]); } finally { setBusy(false); }
  };
  const summarize = async () => { setSumBusy(true); try { await api.summarizeLead(lead._id); onSummary(); } catch (e: any) { toast.error(e.message); } finally { setSumBusy(false); } };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 p-3">
        <div className="mb-1 flex items-center justify-between"><h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">AI summary</h4><button className="btn-ghost btn-sm" onClick={summarize} disabled={sumBusy}>{sumBusy ? <Spinner className="h-3.5 w-3.5" /> : <Icons.Sparkles className="h-3.5 w-3.5" />} {lead.aiSummary ? 'Refresh' : 'Generate'}</button></div>
        <p className="whitespace-pre-wrap text-sm text-slate-700">{lead.aiSummary || 'Summarise this lead’s history and conversation in one click.'}</p>
      </div>
      <div>
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Ask the assistant</h4>
        <div className="mb-2 flex flex-wrap gap-2">{['What should I say next?', 'Draft a follow-up WhatsApp message', 'What objections has this lead raised?'].map((s) => <button key={s} className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:bg-slate-50" onClick={() => ask(s)}>{s}</button>)}</div>
        <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3">
          {msgs.length === 0 && <p className="text-sm text-slate-400">Ask anything about this lead.</p>}
          {msgs.map((m, i) => <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : ''}`}><div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${m.role === 'user' ? 'bg-brand-600 text-white' : 'bg-white shadow-sm'}`}>{m.content}</div></div>)}
          {busy && <div className="flex"><Spinner /></div>}
          <div ref={end} />
        </div>
        <div className="mt-2 flex gap-2"><input className="input" placeholder="Ask about this lead…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask(q)} /><button className="btn-primary" onClick={() => ask(q)} disabled={busy || !q.trim()}>Ask</button></div>
      </div>
      {isAdmin && <PromptEditor keys={['leadAssistant']} title="Lead assistant prompt" />}
    </div>
  );
};
