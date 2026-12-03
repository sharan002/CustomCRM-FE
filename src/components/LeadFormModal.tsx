import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Field, Modal, TagInput, toast } from './ui';
import { CustomFieldInput } from './CustomFieldInput';
import { toLocalInput } from '../lib/format';
import type { Lead } from '../types';

/** Create a lead. Core fields + every custom field configured in Settings. */
export const LeadFormModal: React.FC<{ onClose: () => void; onCreated: (lead: Lead) => void }> = ({ onClose, onCreated }) => {
  const { settings, isAdmin, user } = useApp();
  const [f, setF] = useState<any>({ name: '', phone: '', email: '', company: '', city: '', source: '', product: '', pipeline: settings.stages.find((s) => s.type === 'open')?.key, temperature: '', assignedTo: '', remark: '', reminder: '', tags: [] as string[] });
  const [cf, setCf] = useState<Record<string, any>>({});
  const [reps, setReps] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { if (isAdmin) api.users().then((r) => setReps(r.users.filter((u) => u.role === 'user').map((u) => u.username))).catch(() => {}); }, [isAdmin]);
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  const sections = useMemo(() => {
    const m = new Map<string, typeof settings.customFields>();
    for (const c of settings.customFields) { const s = c.section || 'Additional details'; m.set(s, [...(m.get(s) || []), c]); }
    return [...m.entries()];
  }, [settings.customFields]);

  const submit = async () => {
    setError('');
    if (!f.phone.trim()) return setError('Phone number is required');
    const missing = settings.customFields.filter((c) => c.required && (cf[c.key] === undefined || cf[c.key] === null || cf[c.key] === '')).map((c) => c.label);
    if (missing.length) return setError(`Please fill: ${missing.join(', ')}`);
    setBusy(true);
    try {
      const r = await api.createLead({ ...f, reminder: f.reminder ? new Date(f.reminder).toISOString() : null, assignedTo: isAdmin ? f.assignedTo : user.username, customFields: cf });
      toast.success(`${settings.labels.lead} added`);
      onCreated(r.lead);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title={`Add ${settings.labels.lead}`} onClose={onClose} size="lg"
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={submit} disabled={busy}>{busy ? 'Saving…' : `Add ${settings.labels.lead}`}</button></>}>
      {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name"><input className="input" value={f.name} onChange={(e) => set('name', e.target.value)} autoFocus /></Field>
        <Field label="Phone (WhatsApp)" required hint="Include the country code, or we'll use the default."><input className="input" value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
        <Field label="Email"><input className="input" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
        <Field label="Company"><input className="input" value={f.company} onChange={(e) => set('company', e.target.value)} /></Field>
        <Field label="City"><input className="input" value={f.city} onChange={(e) => set('city', e.target.value)} /></Field>
        <Field label="Source">
          <select className="input" value={f.source} onChange={(e) => set('source', e.target.value)}><option value="">—</option>{settings.sources.map((s) => <option key={s}>{s}</option>)}</select>
        </Field>
        <Field label={settings.labels.product}>
          <input className="input" list="crm-products" value={f.product} onChange={(e) => set('product', e.target.value)} />
          <datalist id="crm-products">{settings.products.map((p) => <option key={p} value={p} />)}</datalist>
        </Field>
        <Field label="Stage"><select className="input" value={f.pipeline} onChange={(e) => set('pipeline', e.target.value)}>{settings.stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></Field>
        <Field label="Temperature"><select className="input" value={f.temperature} onChange={(e) => set('temperature', e.target.value)}><option value="">—</option>{settings.temperatures.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select></Field>
        {isAdmin && (
          <Field label={`Assign to ${settings.labels.rep}`} hint={settings.assignment.autoAssign ? 'Leave blank to auto-assign (round-robin).' : 'Leave blank to keep unassigned.'}>
            <select className="input" value={f.assignedTo} onChange={(e) => set('assignedTo', e.target.value)}><option value="">Auto</option>{reps.map((r) => <option key={r}>{r}</option>)}</select>
          </Field>
        )}
        <Field label="Follow-up reminder"><input className="input" type="datetime-local" value={f.reminder} onChange={(e) => set('reminder', e.target.value)} /></Field>
        <Field label="Tags" className="sm:col-span-2"><TagInput value={f.tags} onChange={(v) => set('tags', v)} /></Field>
        <Field label="First remark" className="sm:col-span-2"><textarea className="input h-16" value={f.remark} onChange={(e) => set('remark', e.target.value)} /></Field>
      </div>
      {sections.map(([title, fields]) => (
        <div key={title} className="mt-5">
          <h4 className="mb-2 border-b border-slate-100 pb-1 text-xs font-bold uppercase tracking-wide text-slate-500">{title}</h4>
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map((c) => <Field key={c.key} label={c.label} required={c.required} hint={c.helpText} className={c.type === 'textarea' ? 'sm:col-span-2' : ''}><CustomFieldInput field={c} value={cf[c.key]} onChange={(v) => setCf((x) => ({ ...x, [c.key]: v }))} /></Field>)}
          </div>
        </div>
      ))}
    </Modal>
  );
};

export { toLocalInput };
