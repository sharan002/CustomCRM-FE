import React from 'react';
import type { CustomField } from '../types';
import { MultiSelect } from './ui';

/** Renders the right input for a configured custom field (Settings → Custom fields). */
export const CustomFieldInput: React.FC<{ field: CustomField; value: any; onChange: (v: any) => void; disabled?: boolean }> = ({ field, value, onChange, disabled }) => {
  const v = value ?? '';
  switch (field.type) {
    case 'textarea': return <textarea className="input h-20" value={v} disabled={disabled} onChange={(e) => onChange(e.target.value)} />;
    case 'number': case 'currency': return <input className="input" type="number" value={v} disabled={disabled} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} />;
    case 'date': return <input className="input" type="date" value={v} disabled={disabled} onChange={(e) => onChange(e.target.value || null)} />;
    case 'email': return <input className="input" type="email" value={v} disabled={disabled} onChange={(e) => onChange(e.target.value)} />;
    case 'phone': return <input className="input" type="tel" value={v} disabled={disabled} onChange={(e) => onChange(e.target.value)} />;
    case 'url': return <input className="input" type="url" placeholder="https://" value={v} disabled={disabled} onChange={(e) => onChange(e.target.value)} />;
    case 'checkbox': return <label className="flex items-center gap-2 py-2 text-sm"><input type="checkbox" checked={!!value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /> Yes</label>;
    case 'select': return (
      <select className="input" value={v} disabled={disabled} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">—</option>{field.options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
    case 'multiselect': return <MultiSelect options={field.options.map((o) => ({ value: o, label: o }))} value={Array.isArray(value) ? value : []} onChange={onChange} placeholder="Select…" />;
    default: return <input className="input" value={v} disabled={disabled} onChange={(e) => onChange(e.target.value)} />;
  }
};

export function formatFieldValue(field: CustomField, value: any, money: (n: number) => string): string {
  if (value === null || value === undefined || value === '') return '—';
  if (field.type === 'checkbox') return value ? 'Yes' : 'No';
  if (field.type === 'currency') return money(Number(value));
  if (Array.isArray(value)) return value.join(', ');
  if (field.type === 'date') return new Date(value).toLocaleDateString();
  return String(value);
}
