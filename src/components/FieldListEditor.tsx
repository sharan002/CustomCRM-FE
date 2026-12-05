import React from 'react';
import { TagInput } from './ui';
import { Icons } from './Icons';
import type { CustomField, FieldType } from '../types';

export const FIELD_TYPES: FieldType[] = ['text', 'textarea', 'number', 'currency', 'date', 'select', 'multiselect', 'checkbox', 'email', 'phone', 'url'];

/** Editor for a list of field definitions — lead custom fields and the fields of a custom module. */
export const FieldListEditor: React.FC<{ fields: CustomField[]; onChange: (f: CustomField[]) => void; showFilterable?: boolean; addLabel?: string }> = ({ fields, onChange, showFilterable = true, addLabel = 'Add field' }) => {
  const upd = (i: number, p: Partial<CustomField>) => onChange(fields.map((f, k) => (k === i ? { ...f, ...p } : f)));
  const move = (i: number, dir: -1 | 1) => { const a = [...fields]; const j = i + dir; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; onChange(a); };
  const add = () => onChange([...fields, { key: '', label: '', type: 'text', options: [], required: false, showInList: false, filterable: true, section: '', helpText: '' }]);
  return (
    <div className="space-y-2">
      {fields.length === 0 && <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No fields yet.</p>}
      {fields.map((f, i) => (
        <div key={f.key || `n${i}`} className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-col">
              <button type="button" className="text-slate-300 hover:text-slate-600 disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><Icons.ChevronDown className="h-3.5 w-3.5 rotate-180" /></button>
              <button type="button" className="text-slate-300 hover:text-slate-600 disabled:opacity-30" disabled={i === fields.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><Icons.ChevronDown className="h-3.5 w-3.5" /></button>
            </div>
            <input className="input !w-48" placeholder="Field label" value={f.label} onChange={(e) => upd(i, { label: e.target.value })} />
            <select className="input !w-36" value={f.type} onChange={(e) => upd(i, { type: e.target.value as FieldType })}>{FIELD_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
            <input className="input !w-44" placeholder="Section (optional)" value={f.section || ''} onChange={(e) => upd(i, { section: e.target.value })} />
            <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={f.required} onChange={(e) => upd(i, { required: e.target.checked })} /> Required</label>
            <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={f.showInList} onChange={(e) => upd(i, { showInList: e.target.checked })} /> Show in list</label>
            {showFilterable && <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={f.filterable} onChange={(e) => upd(i, { filterable: e.target.checked })} /> Filterable</label>}
            {f.key && <span className="text-[10px] text-slate-400" title="Internal key (can't change)">{f.key}</span>}
            <button type="button" className="ml-auto p-1.5 text-slate-300 hover:text-red-600" onClick={() => onChange(fields.filter((_, k) => k !== i))} aria-label="Remove field"><Icons.Trash className="h-4 w-4" /></button>
          </div>
          {(f.type === 'select' || f.type === 'multiselect') && <div className="mt-2"><TagInput value={f.options} onChange={(o) => upd(i, { options: o })} placeholder="Add options and press Enter" /></div>}
        </div>
      ))}
      <button type="button" className="btn-secondary" onClick={add}><Icons.Plus className="h-4 w-4" /> {addLabel}</button>
    </div>
  );
};
