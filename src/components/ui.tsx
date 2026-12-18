import React, { useEffect, useId, useRef, useState } from 'react';
import { Icons } from './Icons';
import { initials } from '../lib/format';
import { addChip, moveChip, removeChip, updateChip } from '../lib/onboardingChips';

// ── Toasts & confirm dialog (imperative, usable from anywhere) ────────────────
type ToastKind = 'success' | 'error' | 'info';
export const toast = (message: string, kind: ToastKind = 'info') => window.dispatchEvent(new CustomEvent('crm:toast', { detail: { message, kind } }));
toast.success = (m: string) => toast(m, 'success');
toast.error = (m: string) => toast(m, 'error');

export const confirmDialog = (opts: { title: string; message?: string; confirmLabel?: string; danger?: boolean }) =>
  new Promise<boolean>((resolve) => window.dispatchEvent(new CustomEvent('crm:confirm', { detail: { ...opts, resolve } })));

export const Overlays: React.FC = () => {
  const [toasts, setToasts] = useState<{ id: number; message: string; kind: ToastKind }[]>([]);
  const [confirm, setConfirm] = useState<any>(null);
  useEffect(() => {
    let id = 0;
    const onToast = (e: any) => {
      const t = { id: ++id, ...e.detail };
      setToasts((x) => [...x, t]);
      setTimeout(() => setToasts((x) => x.filter((y) => y.id !== t.id)), 4500);
    };
    const onConfirm = (e: any) => setConfirm(e.detail);
    window.addEventListener('crm:toast', onToast);
    window.addEventListener('crm:confirm', onConfirm);
    return () => { window.removeEventListener('crm:toast', onToast); window.removeEventListener('crm:confirm', onConfirm); };
  }, []);
  const close = (v: boolean) => { confirm?.resolve(v); setConfirm(null); };
  return (
    <>
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`max-w-sm rounded-lg px-4 py-3 text-sm font-medium shadow-lg text-white ${t.kind === 'success' ? 'bg-emerald-600' : t.kind === 'error' ? 'bg-red-600' : 'bg-slate-800'}`}>{t.message}</div>
        ))}
      </div>
      {confirm && (
        <Modal title={confirm.title} onClose={() => close(false)} size="sm"
          footer={<><button className="btn-secondary" onClick={() => close(false)}>Cancel</button><button className={confirm.danger ? 'btn-danger' : 'btn-primary'} onClick={() => close(true)}>{confirm.confirmLabel || 'Confirm'}</button></>}>
          {confirm.message && <p className="text-sm text-slate-600">{confirm.message}</p>}
        </Modal>
      )}
    </>
  );
};

// ── Layout primitives ────────────────────────────────────────────────────────
export const Modal: React.FC<{ title: React.ReactNode; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl' }> = ({ title, onClose, children, footer, size = 'md' }) => {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  const w = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }[size];
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-900/50" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`flex max-h-[92vh] w-full ${w} flex-col rounded-2xl bg-white shadow-2xl`}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h3 className="text-base font-bold text-slate-800">{title}</h3>
          <button onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"><Icons.X className="h-5 w-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
};

export const Drawer: React.FC<{ onClose: () => void; children: React.ReactNode; width?: string }> = ({ onClose, children, width = 'max-w-3xl' }) => {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[80] flex justify-end bg-slate-900/40" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`h-full w-full ${width} overflow-y-auto bg-slate-50 shadow-2xl`}>{children}</div>
    </div>
  );
};

export const PageHeader: React.FC<{ title: string; subtitle?: string; actions?: React.ReactNode }> = ({ title, subtitle, actions }) => (
  <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
    <div>
      <h1 className="text-xl font-bold text-slate-900">{title}</h1>
      {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const Spinner: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg className={`animate-spin text-brand-600 ${className}`} viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.2" /><path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
);

export const Loading: React.FC<{ label?: string }> = ({ label = 'Loading…' }) => (
  <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Spinner /> {label}</div>
);

export const Empty: React.FC<{ title: string; hint?: string; action?: React.ReactNode }> = ({ title, hint, action }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white px-6 py-14 text-center">
    <p className="text-sm font-semibold text-slate-700">{title}</p>
    {hint && <p className="mt-1 max-w-sm text-sm text-slate-500">{hint}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorBox: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
    <span>{message}</span>
    {onRetry && <button className="btn-secondary btn-sm" onClick={onRetry}>Retry</button>}
  </div>
);

export const Badge: React.FC<{ color?: string; children: React.ReactNode; className?: string }> = ({ color = '#64748b', children, className = '' }) => (
  <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${className}`} style={{ backgroundColor: `${color}1f`, color }}>
    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />{children}
  </span>
);

export const Avatar: React.FC<{ name?: string; size?: number }> = ({ name = '', size = 32 }) => (
  <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-700" style={{ width: size, height: size, fontSize: size * 0.38 }}>{initials(name)}</span>
);

export const StatCard: React.FC<{ label: string; value: React.ReactNode; hint?: string; tone?: 'default' | 'good' | 'warn' | 'bad'; onClick?: () => void }> = ({ label, value, hint, tone = 'default', onClick }) => {
  const c = { default: 'text-slate-900', good: 'text-emerald-600', warn: 'text-amber-600', bad: 'text-red-600' }[tone];
  return (
    <div onClick={onClick} className={`card p-4 ${onClick ? 'cursor-pointer transition hover:border-brand-200 hover:shadow' : ''}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1.5 text-2xl font-bold ${c}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
    </div>
  );
};

export const Tabs: React.FC<{ tabs: { id: string; label: React.ReactNode }[]; active: string; onChange: (id: string) => void; className?: string }> = ({ tabs, active, onChange, className = '' }) => (
  <div className={`flex gap-1 overflow-x-auto border-b border-slate-200 ${className}`}>
    {tabs.map((t) => (
      <button key={t.id} onClick={() => onChange(t.id)} className={`whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-semibold transition ${active === t.id ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>{t.label}</button>
    ))}
  </div>
);

export const Pagination: React.FC<{ page: number; pages: number; total: number; limit: number; onPage: (p: number) => void }> = ({ page, pages, total, limit, onPage }) => (
  <div className="flex items-center justify-between px-1 py-3 text-sm text-slate-500">
    <span>{total === 0 ? 'No results' : `${(page - 1) * limit + 1}–${Math.min(page * limit, total)} of ${total}`}</span>
    <div className="flex items-center gap-1">
      <button className="btn-secondary btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      <span className="px-2 text-xs">Page {page} / {pages}</span>
      <button className="btn-secondary btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  </div>
);

// ── Form controls ───────────────────────────────────────────────────────────
export const Field: React.FC<{ label?: string; hint?: string; required?: boolean; children: React.ReactNode; className?: string }> = ({ label, hint, required, children, className = '' }) => (
  <div className={className}>
    {label && <label className="label">{label}{required && <span className="text-red-500"> *</span>}</label>}
    {children}
    {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
  </div>
);

export const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }> = ({ checked, onChange, label, disabled }) => (
  <label className={`inline-flex items-center gap-2 ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>
    <button type="button" disabled={disabled} onClick={() => onChange(!checked)} className={`relative h-5 w-9 rounded-full transition ${checked ? 'bg-brand-600' : 'bg-slate-300'}`}>
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${checked ? 'left-[18px]' : 'left-0.5'}`} />
    </button>
    {label && <span className="text-sm text-slate-700">{label}</span>}
  </label>
);

/** Checkbox-list dropdown for picking several values. */
export const MultiSelect: React.FC<{ options: { value: string; label: string; color?: string }[]; value: string[]; onChange: (v: string[]) => void; placeholder?: string }> = ({ options, value, onChange, placeholder = 'Any' }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  const label = value.length === 0 ? placeholder : value.length <= 2 ? options.filter((o) => value.includes(o.value)).map((o) => o.label).join(', ') : `${value.length} selected`;
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="input flex items-center justify-between text-left">
        <span className={`truncate ${value.length ? 'text-slate-800' : 'text-slate-400'}`}>{label}</span>
        <Icons.ChevronDown className="ml-2 h-4 w-4 shrink-0 text-slate-400" />
      </button>
      {open && (
        <div className="absolute z-30 mt-1 max-h-60 w-full min-w-[12rem] overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
          {options.length === 0 && <p className="px-3 py-2 text-xs text-slate-400">No options</p>}
          {options.map((o) => (
            <label key={o.value} className="flex cursor-pointer items-center gap-2 rounded px-2.5 py-1.5 text-sm hover:bg-slate-50">
              <input type="checkbox" checked={value.includes(o.value)} onChange={() => onChange(value.includes(o.value) ? value.filter((v) => v !== o.value) : [...value, o.value])} />
              {o.color && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: o.color }} />}
              <span className="truncate">{o.label}</span>
            </label>
          ))}
          {value.length > 0 && <button className="w-full px-2.5 py-1.5 text-left text-xs font-semibold text-brand-700 hover:bg-slate-50" onClick={() => onChange([])}>Clear</button>}
        </div>
      )}
    </div>
  );
};

export interface TagInputProps {
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  suggestions?: string[];
  allowEdit?: boolean;
  allowReorder?: boolean;
  maxLength?: number;
  addButtonLabel?: string;
  ariaLabelPrefix?: string;
}

export const TagInput: React.FC<TagInputProps> = ({
  value,
  onChange,
  placeholder = 'Type and press Enter',
  suggestions = [],
  allowEdit = false,
  allowReorder = false,
  maxLength,
  addButtonLabel,
  ariaLabelPrefix,
}) => {
  const [text, setText] = useState('');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editText, setEditText] = useState('');
  const listId = useId();

  useEffect(() => {
    if (editingIndex !== null && editingIndex >= value.length) {
      setEditingIndex(null);
      setEditText('');
    }
  }, [value.length, editingIndex]);

  const labelFor = (action: string, item: string, suffix = '') => {
    const prefix = ariaLabelPrefix ? `${ariaLabelPrefix} ` : '';
    return `${action} ${prefix}${item}${suffix}`.trim();
  };

  const add = (raw: string) => {
    const next = addChip(value, raw, maxLength);
    if (next.length !== value.length || next.some((v, i) => v !== value[i])) {
      onChange(next);
    }
    setText('');
  };

  const startEdit = (idx: number, current: string) => {
    if (!allowEdit) return;
    if (editingIndex !== null && editingIndex !== idx) {
      const updated = updateChip(value, editingIndex, editText, maxLength);
      if (updated.some((v, i) => v !== value[i])) {
        onChange(updated);
      }
    }
    setEditingIndex(idx);
    setEditText(current);
  };

  const commitEdit = () => {
    if (editingIndex === null) return;
    const updated = updateChip(value, editingIndex, editText, maxLength);
    if (updated.some((v, i) => v !== value[i])) {
      onChange(updated);
    }
    setEditingIndex(null);
    setEditText('');
  };

  const cancelEdit = () => {
    setEditingIndex(null);
    setEditText('');
  };

  const lowerSet = new Set(value.map((v) => v.toLowerCase()));

  return (
    <div className="flex min-h-[2.5rem] flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 focus-within:ring-2 focus-within:ring-brand-500/40">
      {value.map((t, idx) => (
        <span key={`${t}-${idx}`} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
          {editingIndex === idx ? (
            <input
              type="text"
              autoFocus
              value={editText}
              maxLength={maxLength}
              aria-label={labelFor('Edit', t)}
              onChange={(e) => setEditText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitEdit();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  cancelEdit();
                }
              }}
              onBlur={commitEdit}
              className="w-28 rounded border border-brand-400 bg-white px-1 py-0 text-xs font-semibold text-slate-800 outline-none"
            />
          ) : (
            <>
              {allowReorder && (
                <button
                  type="button"
                  disabled={idx === 0}
                  aria-label={labelFor('Move', t, ' earlier')}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { setEditingIndex(null); onChange(moveChip(value, idx, -1)); }}
                  className="px-0.5 text-slate-400 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  ‹
                </button>
              )}
              {allowEdit ? (
                <button
                  type="button"
                  aria-label={labelFor('Edit', t)}
                  title="Click to edit"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => startEdit(idx, t)}
                  className="cursor-text text-left hover:text-brand-700"
                >
                  {t}
                </button>
              ) : (
                <span>{t}</span>
              )}
              {allowReorder && (
                <button
                  type="button"
                  disabled={idx === value.length - 1}
                  aria-label={labelFor('Move', t, ' later')}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { setEditingIndex(null); onChange(moveChip(value, idx, 1)); }}
                  className="px-0.5 text-slate-400 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  ›
                </button>
              )}
              <button
                type="button"
                aria-label={labelFor('Remove', t)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { setEditingIndex(null); onChange(removeChip(value, idx)); }}
                className="text-slate-400 hover:text-red-500"
              >
                ×
              </button>
            </>
          )}
        </span>
      ))}
      <div className="flex min-w-[8rem] flex-1 items-center gap-1">
        <input
          list={listId}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={value.length ? '' : placeholder}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add(text);
            } else if (e.key === 'Backspace' && !text && value.length) {
              onChange(removeChip(value, value.length - 1));
            }
          }}
          onBlur={() => add(text)}
          className="min-w-0 flex-1 border-0 bg-transparent p-0.5 text-sm outline-none"
        />
        {addButtonLabel && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => add(text)}
            disabled={!text.trim()}
            className="shrink-0 rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-40"
          >
            {addButtonLabel}
          </button>
        )}
      </div>
      <datalist id={listId}>
        {suggestions.filter((s) => !lowerSet.has(s.toLowerCase())).map((s) => <option key={s} value={s} />)}
      </datalist>
    </div>
  );
};

export const Segmented: React.FC<{ options: { value: string; label: string }[]; value: string; onChange: (v: string) => void }> = ({ options, value, onChange }) => (
  <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
    {options.map((o) => (
      <button key={o.value} onClick={() => onChange(o.value)} className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${value === o.value ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`}>{o.label}</button>
    ))}
  </div>
);

// ── Tiny SVG charts (no chart library needed) ────────────────────────────────
export const BarList: React.FC<{ rows: { label: string; value: number; color?: string; right?: string }[]; max?: number }> = ({ rows, max }) => {
  const m = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="mb-1 flex justify-between text-xs"><span className="truncate font-medium text-slate-700">{r.label}</span><span className="text-slate-500">{r.right ?? r.value}</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${Math.max(2, (r.value / m) * 100)}%`, backgroundColor: r.color || 'rgb(var(--brand-600))' }} /></div>
        </div>
      ))}
    </div>
  );
};

export const LineChart: React.FC<{ series: { name: string; color: string; points: number[] }[]; labels: string[]; height?: number }> = ({ series, labels, height = 180 }) => {
  const w = 600, h = height, pad = 24;
  const max = Math.max(1, ...series.flatMap((s) => s.points));
  const n = Math.max(1, labels.length - 1);
  const x = (i: number) => pad + (i / n) * (w - pad * 2);
  const y = (v: number) => h - pad - (v / max) * (h - pad * 2);
  const step = Math.ceil(labels.length / 8);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full">
      {[0, 0.5, 1].map((t) => <g key={t}><line x1={pad} x2={w - pad} y1={y(max * t)} y2={y(max * t)} stroke="#e2e8f0" /><text x={4} y={y(max * t) + 3} fontSize="9" fill="#94a3b8">{Math.round(max * t)}</text></g>)}
      {series.map((s) => (
        <g key={s.name}>
          <polyline fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" points={s.points.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
          {s.points.length <= 31 && s.points.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r="2.5" fill={s.color}><title>{`${s.name} · ${labels[i]}: ${v}`}</title></circle>)}
        </g>
      ))}
      {labels.map((l, i) => (i % step === 0 ? <text key={i} x={x(i)} y={h - 6} fontSize="9" textAnchor="middle" fill="#94a3b8">{l.slice(5)}</text> : null))}
    </svg>
  );
};

export const Legend: React.FC<{ items: { label: string; color: string }[] }> = ({ items }) => (
  <div className="flex flex-wrap gap-3 text-xs text-slate-500">{items.map((i) => <span key={i.label} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: i.color }} />{i.label}</span>)}</div>
);

export const Card: React.FC<{ title?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean }> = ({ title, actions, children, className = '', pad = true }) => (
  <div className={`card ${className}`}>
    {(title || actions) && <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3"><h3 className="text-sm font-bold text-slate-800">{title}</h3>{actions}</div>}
    <div className={pad ? 'p-4' : ''}>{children}</div>
  </div>
);
