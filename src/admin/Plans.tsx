import React, { useEffect, useState } from 'react';
import { Icons } from '../components/Icons';
import { ErrorBox, Field, Loading, Modal, PageHeader, Toggle, confirmDialog, toast } from '../components/ui';
import { FEATURE_LABELS, money, papi, type PPlan } from './api';
import type { WorkspaceFeature } from '../types';

const EMPTY: PPlan = { key: '', name: '', description: '', price: 0, currency: 'INR', interval: 'month', maxUsers: 5, maxLeads: 5000, features: { ai: true, whatsapp: true, metaAds: false, hr: false, attendance: false, studio: false }, public: true, active: true, sort: 10 };

const Plans: React.FC = () => {
  const [plans, setPlans] = useState<PPlan[] | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<{ plan: PPlan; isNew: boolean } | null>(null);
  const load = () => papi.plans().then((r) => setPlans(r.plans)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const remove = async (p: PPlan) => {
    if (!(await confirmDialog({ title: `Delete the ${p.name} plan?`, message: 'Only plans with no workspaces can be deleted. To stop offering a plan, untick “Available for new workspaces” instead.', confirmLabel: 'Delete', danger: true }))) return;
    try { await papi.deletePlan(p.key); toast.success('Plan deleted'); load(); } catch (e: any) { toast.error(e.message); }
  };

  if (error) return <ErrorBox message={error} onRetry={load} />;
  if (!plans) return <Loading />;
  return (
    <div className="space-y-4">
      <PageHeader title="Plans" subtitle="What each workspace gets: price, limits and features" actions={<button className="btn-primary" onClick={() => setEditing({ plan: { ...EMPTY, features: { ...EMPTY.features } }, isNew: true })}><Icons.Plus className="h-4 w-4" />New plan</button>} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((p) => (
          <div key={p.key} className={`card flex flex-col p-5 ${p.active ? '' : 'opacity-60'}`}>
            <div className="flex items-start justify-between gap-2">
              <div><p className="text-lg font-bold text-slate-900">{p.name}</p><p className="text-xs text-slate-400">{p.key}{!p.public && ' · hidden from sign-up'}{!p.active && ' · inactive'}</p></div>
              <p className="text-right"><span className="text-xl font-bold text-slate-900">{p.price ? money(p.price, p.currency) : 'Free'}</span>{p.price > 0 && <span className="text-xs text-slate-500">/{p.interval === 'year' ? 'yr' : 'mo'}</span>}</p>
            </div>
            {p.description && <p className="mt-1 text-sm text-slate-500">{p.description}</p>}
            <ul className="mt-3 flex-1 space-y-1 text-sm text-slate-600">
              <li>{p.maxUsers ? `${p.maxUsers} users` : 'Unlimited users'} · {p.maxLeads ? `${p.maxLeads.toLocaleString()} leads` : 'unlimited leads'}</li>
              {(Object.keys(FEATURE_LABELS) as WorkspaceFeature[]).map((k) => <li key={k} className={`flex items-center gap-1.5 ${p.features[k] ? '' : 'text-slate-300 line-through'}`}>{p.features[k] ? <Icons.Check className="h-3.5 w-3.5 text-emerald-600" /> : <Icons.X className="h-3.5 w-3.5" />}{FEATURE_LABELS[k]}</li>)}
            </ul>
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="text-xs text-slate-500">{p.workspaces || 0} workspace{p.workspaces === 1 ? '' : 's'}</span>
              <div className="flex gap-1"><button className="btn-ghost btn-sm" onClick={() => setEditing({ plan: { ...p, features: { ...p.features } }, isNew: false })}><Icons.Edit className="h-3.5 w-3.5" />Edit</button><button className="btn-ghost btn-sm text-red-600" onClick={() => remove(p)}><Icons.Trash className="h-3.5 w-3.5" /></button></div>
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-400">Prices are informational — mark a workspace as paid in Workspaces → “Paid until”. Free plans (price 0) never expire; paid plans start with the trial set in Platform settings.</p>
      {editing && <PlanEditor {...editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
};

const PlanEditor: React.FC<{ plan: PPlan; isNew: boolean; onClose: () => void; onSaved: () => void }> = ({ plan, isNew, onClose, onSaved }) => {
  const [p, setP] = useState<PPlan>(plan);
  const [busy, setBusy] = useState(false);
  const num = (k: 'price' | 'maxUsers' | 'maxLeads' | 'sort') => (e: React.ChangeEvent<HTMLInputElement>) => setP({ ...p, [k]: Number(e.target.value) });
  const save = async () => {
    setBusy(true);
    try { if (isNew) await papi.createPlan(p); else await papi.updatePlan(p.key, p); toast.success('Plan saved'); onSaved(); } catch (e: any) { toast.error(e.message); }
    setBusy(false);
  };
  return (
    <Modal title={isNew ? 'New plan' : `Edit ${plan.name}`} onClose={onClose} footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy || !p.name} onClick={save}>Save plan</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" required><input className="input" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
        <Field label="Key" hint={isNew ? 'Permanent id, made from the name if empty' : 'Cannot be changed'}><input className="input" disabled={!isNew} value={p.key} onChange={(e) => setP({ ...p, key: e.target.value })} /></Field>
        <Field label="Description" className="sm:col-span-2"><input className="input" value={p.description} onChange={(e) => setP({ ...p, description: e.target.value })} /></Field>
        <Field label="Price" hint="0 = free forever"><input className="input" type="number" min={0} value={p.price} onChange={num('price')} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Currency"><input className="input uppercase" maxLength={3} value={p.currency} onChange={(e) => setP({ ...p, currency: e.target.value.toUpperCase() })} /></Field>
          <Field label="Per"><select className="input" value={p.interval} onChange={(e) => setP({ ...p, interval: e.target.value as any })}><option value="month">month</option><option value="year">year</option></select></Field>
        </div>
        <Field label="Max users" hint="Sign-in accounts. 0 = unlimited"><input className="input" type="number" min={0} value={p.maxUsers} onChange={num('maxUsers')} /></Field>
        <Field label="Max leads" hint="0 = unlimited"><input className="input" type="number" min={0} value={p.maxLeads} onChange={num('maxLeads')} /></Field>
        <div className="sm:col-span-2">
          <p className="label">Features</p>
          <div className="grid gap-2 sm:grid-cols-2">{(Object.keys(FEATURE_LABELS) as WorkspaceFeature[]).map((k) => <Toggle key={k} checked={!!p.features[k]} onChange={(v) => setP({ ...p, features: { ...p.features, [k]: v } })} label={FEATURE_LABELS[k]} />)}</div>
          <p className="mt-1.5 text-xs text-slate-400">“AI (platform key)” lets the workspace use your OpenAI key. Without it, a workspace can still add its own key in Connectors.</p>
        </div>
        <Toggle checked={p.public} onChange={(v) => setP({ ...p, public: v })} label="Show on the sign-up page" />
        <Toggle checked={p.active} onChange={(v) => setP({ ...p, active: v })} label="Available for new workspaces" />
        <Field label="Sort order"><input className="input" type="number" value={p.sort} onChange={num('sort')} /></Field>
      </div>
    </Modal>
  );
};

export default Plans;
