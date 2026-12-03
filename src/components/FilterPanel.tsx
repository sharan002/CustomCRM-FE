import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Icons } from './Icons';
import { Field, MultiSelect, Toggle } from './ui';
import type { Condition, CustomField, LeadFilters } from '../types';

// Condition builder — the "custom filter" of the CRM. Fields = core fields + every configured custom field.
type FType = 'text' | 'number' | 'date' | 'select' | 'checkbox';
interface FieldDef { id: string; label: string; type: FType; options?: string[] }

const OPS: Record<FType, { v: string; l: string; noValue?: boolean; two?: boolean }[]> = {
  text: [{ v: 'contains', l: 'contains' }, { v: 'is', l: 'is' }, { v: 'isNot', l: 'is not' }, { v: 'notContains', l: 'does not contain' }, { v: 'startsWith', l: 'starts with' }, { v: 'isEmpty', l: 'is empty', noValue: true }, { v: 'isNotEmpty', l: 'is not empty', noValue: true }],
  select: [{ v: 'in', l: 'is any of' }, { v: 'notIn', l: 'is none of' }, { v: 'isEmpty', l: 'is empty', noValue: true }, { v: 'isNotEmpty', l: 'is not empty', noValue: true }],
  number: [{ v: 'gte', l: '≥' }, { v: 'lte', l: '≤' }, { v: 'gt', l: '>' }, { v: 'lt', l: '<' }, { v: 'is', l: '=' }, { v: 'isNot', l: '≠' }, { v: 'between', l: 'between', two: true }, { v: 'isEmpty', l: 'is empty', noValue: true }, { v: 'isNotEmpty', l: 'is not empty', noValue: true }],
  date: [{ v: 'last7', l: 'in the last 7 days', noValue: true }, { v: 'last30', l: 'in the last 30 days', noValue: true }, { v: 'thisMonth', l: 'this month', noValue: true }, { v: 'today', l: 'today', noValue: true }, { v: 'is', l: 'on' }, { v: 'before', l: 'before' }, { v: 'after', l: 'after' }, { v: 'between', l: 'between', two: true }, { v: 'isEmpty', l: 'is empty', noValue: true }, { v: 'isNotEmpty', l: 'is not empty', noValue: true }],
  checkbox: [{ v: 'is', l: 'is checked', noValue: true }, { v: 'isNot', l: 'is not checked', noValue: true }],
};

const cfType = (f: CustomField): FType => (f.type === 'number' || f.type === 'currency' ? 'number' : f.type === 'date' ? 'date' : f.type === 'checkbox' ? 'checkbox' : f.type === 'select' || f.type === 'multiselect' ? 'select' : 'text');

export function useFilterFields(): FieldDef[] {
  const { settings } = useApp();
  return [
    { id: 'name', label: 'Name', type: 'text' }, { id: 'phone', label: 'Phone', type: 'text' }, { id: 'email', label: 'Email', type: 'text' },
    { id: 'company', label: 'Company', type: 'text' }, { id: 'designation', label: 'Designation', type: 'text' }, { id: 'city', label: 'City', type: 'text' },
    { id: 'source', label: 'Source', type: 'select', options: settings.sources }, { id: 'product', label: settings.labels.product, type: 'select', options: settings.products },
    { id: 'campaign', label: 'Campaign', type: 'text' }, { id: 'tags', label: 'Tags', type: 'text' },
    { id: 'pipeline', label: 'Stage', type: 'select', options: settings.stages.map((s) => s.key) },
    { id: 'temperature', label: 'Temperature', type: 'select', options: settings.temperatures.map((t) => t.key) },
    { id: 'lostReason', label: 'Lost reason', type: 'select', options: settings.lostReasons },
    { id: 'assignedTo', label: settings.labels.rep, type: 'text' },
    { id: 'score', label: 'Score', type: 'number' }, { id: 'deal.value', label: 'Deal value', type: 'number' },
    { id: 'createdAt', label: 'Created', type: 'date' }, { id: 'reminder', label: 'Follow-up date', type: 'date' }, { id: 'pipelineChangedAt', label: 'Last stage change', type: 'date' },
    { id: 'lastInteracted', label: 'Last interaction', type: 'date' }, { id: 'wonAt', label: 'Won date', type: 'date' },
    ...settings.customFields.filter((f) => f.filterable).map((f): FieldDef => ({ id: `cf.${f.key}`, label: f.label, type: cfType(f), options: f.options })),
  ];
}

export const ConditionBuilder: React.FC<{ conditions: Condition[]; logic: 'and' | 'or'; onChange: (c: Condition[], logic: 'and' | 'or') => void }> = ({ conditions, logic, onChange }) => {
  const fields = useFilterFields();
  const def = (id: string) => fields.find((f) => f.id === id) || fields[0];
  const set = (i: number, patch: Partial<Condition>) => onChange(conditions.map((c, idx) => (idx === i ? { ...c, ...patch } : c)), logic);
  const add = () => onChange([...conditions, { field: fields[0].id, op: OPS[fields[0].type][0].v, value: '' }], logic);

  return (
    <div className="space-y-2">
      {conditions.length > 1 && (
        <div className="flex items-center gap-2 text-xs text-slate-500">Match
          <select className="rounded border border-slate-200 px-1.5 py-1 text-xs font-semibold" value={logic} onChange={(e) => onChange(conditions, e.target.value as any)}><option value="and">ALL conditions</option><option value="or">ANY condition</option></select>
        </div>
      )}
      {conditions.map((c, i) => {
        const fd = def(c.field); const ops = OPS[fd.type]; const op = ops.find((o) => o.v === c.op) || ops[0];
        return (
          <div key={i} className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2">
            <div className="flex gap-1.5">
              <select className="input !py-1.5 text-xs" value={c.field} onChange={(e) => { const nf = def(e.target.value); set(i, { field: nf.id, op: OPS[nf.type][0].v, value: '', value2: '' }); }}>
                {fields.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
              <button onClick={() => onChange(conditions.filter((_, x) => x !== i), logic)} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"><Icons.X className="h-4 w-4" /></button>
            </div>
            <div className="flex gap-1.5">
              <select className="input !py-1.5 text-xs" value={op.v} onChange={(e) => set(i, { op: e.target.value })}>{ops.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select>
              {!op.noValue && (fd.type === 'select' && fd.options?.length && (op.v === 'in' || op.v === 'notIn')
                ? <div className="min-w-0 flex-1"><MultiSelect options={fd.options.map((o) => ({ value: o, label: o }))} value={Array.isArray(c.value) ? c.value : c.value ? [c.value] : []} onChange={(v) => set(i, { value: v })} placeholder="Choose…" /></div>
                : <input className="input !py-1.5 text-xs" type={fd.type === 'number' ? 'number' : fd.type === 'date' ? 'date' : 'text'} value={Array.isArray(c.value) ? c.value.join(',') : c.value ?? ''} onChange={(e) => set(i, { value: e.target.value })} />)}
              {op.two && <input className="input !py-1.5 text-xs" type={fd.type === 'number' ? 'number' : 'date'} value={c.value2 ?? ''} onChange={(e) => set(i, { value2: e.target.value })} />}
            </div>
          </div>
        );
      })}
      <button onClick={add} className="btn-secondary btn-sm w-full"><Icons.Plus className="h-3.5 w-3.5" /> Add condition</button>
    </div>
  );
};

interface Props { open: boolean; filters: LeadFilters; onApply: (f: LeadFilters) => void; onClose: () => void; onSaveView?: (name: string, shared: boolean, f: LeadFilters) => void; hideStage?: boolean }

export const FilterPanel: React.FC<Props> = ({ open, filters, onApply, onClose, onSaveView, hideStage }) => {
  const { settings, isAdmin } = useApp();
  const [draft, setDraft] = useState<LeadFilters>(filters);
  const [opts, setOpts] = useState<{ cities: string[]; campaigns: string[]; tags: string[]; sources: string[]; products: string[] }>({ cities: [], campaigns: [], tags: [], sources: [], products: [] });
  const [reps, setReps] = useState<string[]>([]);
  const [viewName, setViewName] = useState('');
  const [shared, setShared] = useState(false);

  useEffect(() => { setDraft(filters); }, [filters, open]);
  useEffect(() => {
    if (!open) return;
    api.leadOptions().then(setOpts).catch(() => {});
    if (isAdmin) api.users().then((r) => setReps(r.users.filter((u) => u.role === 'user' || u.role === 'admin').map((u) => u.username))).catch(() => {});
  }, [open, isAdmin]);

  if (!open) return null;
  const set = (patch: Partial<LeadFilters>) => setDraft((d) => ({ ...d, ...patch }));
  const strs = (a: string[]) => a.map((x) => ({ value: x, label: x }));

  return (
    <div className="fixed inset-0 z-[85] flex justify-end bg-slate-900/40" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><h2 className="text-base font-bold">Filters</h2><button onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"><Icons.X className="h-5 w-5" /></button></div>
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {!hideStage && <Field label="Stage"><MultiSelect options={settings.stages.map((s) => ({ value: s.key, label: s.label, color: s.color }))} value={draft.stages || []} onChange={(v) => set({ stages: v })} /></Field>}
          <Field label="Temperature"><MultiSelect options={settings.temperatures.map((t) => ({ value: t.key, label: t.label, color: t.color }))} value={draft.temperatures || []} onChange={(v) => set({ temperatures: v })} /></Field>
          <Field label="Source"><MultiSelect options={strs(opts.sources)} value={draft.sources || []} onChange={(v) => set({ sources: v })} /></Field>
          <Field label={settings.labels.product}><MultiSelect options={strs(opts.products)} value={draft.products || []} onChange={(v) => set({ products: v })} /></Field>
          {isAdmin && <Field label={`Assigned ${settings.labels.rep}`}><MultiSelect options={strs(reps)} value={draft.assignees || []} onChange={(v) => set({ assignees: v })} /></Field>}
          <div className="grid grid-cols-2 gap-3">
            <Field label="City"><MultiSelect options={strs(opts.cities)} value={draft.cities || []} onChange={(v) => set({ cities: v })} /></Field>
            <Field label="Campaign"><MultiSelect options={strs(opts.campaigns)} value={draft.campaigns || []} onChange={(v) => set({ campaigns: v })} /></Field>
          </div>
          <Field label="Tags"><MultiSelect options={strs(opts.tags)} value={draft.tags || []} onChange={(v) => set({ tags: v })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Created from"><input type="date" className="input" value={draft.createdFrom || ''} onChange={(e) => set({ createdFrom: e.target.value })} /></Field>
            <Field label="Created to"><input type="date" className="input" value={draft.createdTo || ''} onChange={(e) => set({ createdTo: e.target.value })} /></Field>
            <Field label="Follow-up from"><input type="date" className="input" value={draft.reminderFrom || ''} onChange={(e) => set({ reminderFrom: e.target.value })} /></Field>
            <Field label="Follow-up to"><input type="date" className="input" value={draft.reminderTo || ''} onChange={(e) => set({ reminderTo: e.target.value })} /></Field>
          </div>
          <div className="space-y-2.5 rounded-lg bg-slate-50 p-3">
            <Toggle checked={!!draft.reminderOverdue} onChange={(v) => set({ reminderOverdue: v })} label="Follow-up overdue" />
            <Toggle checked={!!draft.noRemarks} onChange={(v) => set({ noRemarks: v })} label="No remarks yet" />
            <Toggle checked={!!draft.unassigned} onChange={(v) => set({ unassigned: v })} label="Unassigned" />
            <div className="flex items-center gap-2 text-sm text-slate-700"><span>No activity for</span><input type="number" min={0} className="input !w-20 !py-1" value={draft.staleDays || ''} onChange={(e) => set({ staleDays: Number(e.target.value) || undefined })} /><span>days</span></div>
          </div>
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Custom filter</h3>
            <ConditionBuilder conditions={draft.conditions || []} logic={draft.logic || 'and'} onChange={(c, l) => set({ conditions: c, logic: l })} />
          </div>
          {onSaveView && (
            <div className="rounded-lg border border-slate-200 p-3">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Save as view</h3>
              <div className="flex gap-2"><input className="input" placeholder="View name, e.g. Hot leads this week" value={viewName} onChange={(e) => setViewName(e.target.value)} /><button className="btn-secondary" disabled={!viewName.trim()} onClick={() => { onSaveView(viewName.trim(), shared, draft); setViewName(''); }}>Save</button></div>
              {isAdmin && <div className="mt-2"><Toggle checked={shared} onChange={setShared} label="Share with the whole team" /></div>}
            </div>
          )}
        </div>
        <div className="flex gap-2 border-t border-slate-100 p-4">
          <button className="btn-secondary flex-1" onClick={() => { setDraft({}); onApply({}); }}>Reset</button>
          <button className="btn-primary flex-1" onClick={() => { onApply(draft); onClose(); }}>Apply filters</button>
        </div>
      </div>
    </div>
  );
};

export const countActiveFilters = (f: LeadFilters) =>
  ['stages', 'temperatures', 'sources', 'products', 'assignees', 'cities', 'campaigns', 'tags'].reduce((n, k) => n + ((f as any)[k]?.length ? 1 : 0), 0) +
  (f.createdFrom || f.createdTo ? 1 : 0) + (f.reminderFrom || f.reminderTo ? 1 : 0) + (f.reminderOverdue ? 1 : 0) + (f.noRemarks ? 1 : 0) + (f.unassigned ? 1 : 0) + (f.staleDays ? 1 : 0) + (f.conditions?.length || 0);
