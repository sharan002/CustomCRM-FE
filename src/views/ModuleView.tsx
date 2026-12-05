import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { CustomFieldInput, formatFieldValue } from '../components/CustomFieldInput';
import { ErrorBox, Field, Loading, Modal, PageHeader, Pagination, Spinner, confirmDialog, toast } from '../components/ui';
import { Icons } from '../components/Icons';
import type { CustomField, CustomModule, ModuleRecord } from '../types';

const LIMIT = 25;
const isEmpty = (v: any) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);

/** Records of one custom module (Settings → Menus & modules): list, search, add, edit, delete. */
export const ModuleView: React.FC<{ moduleKey: string }> = ({ moduleKey }) => {
  const { settings, user, money } = useApp();
  const mod = (settings.modules || []).find((m) => m.key === moduleKey);
  const [rows, setRows] = useState<ModuleRecord[] | null>(null);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<ModuleRecord | 'new' | null>(null);

  // search as you type (debounced)
  useEffect(() => { const t = setTimeout(() => { setTerm(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const load = useCallback(() => {
    if (!mod) return;
    setError('');
    api.moduleRecords(mod.key, { q: term, page, limit: LIMIT })
      .then((r) => { setRows(r.records); setTotal(r.total); setPages(r.pages); })
      .catch((e) => setError(e.message));
  }, [mod, term, page]);
  useEffect(load, [load]);

  const columns = useMemo<CustomField[]>(() => {
    if (!mod) return [];
    const shown = mod.fields.filter((f) => f.showInList);
    return (shown.length ? shown : mod.fields.slice(0, 4)).slice(0, 6);
  }, [mod]);

  if (!mod) return <ErrorBox message="This module no longer exists. An admin may have removed it in Settings → Menus & modules." />;

  const cell = (f: CustomField, v: any) => {
    if (isEmpty(v)) return <span className="text-slate-300">—</span>;
    if (f.type === 'url' && /^https?:\/\//i.test(String(v))) return <a href={String(v)} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline" onClick={(e) => e.stopPropagation()}>Open</a>;
    return formatFieldValue(f, v, money);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader title={mod.label} subtitle={mod.description || undefined}
        actions={<button className="btn-primary" onClick={() => setEditing('new')}><Icons.Plus className="h-4 w-4" />New {mod.singular.toLowerCase()}</button>} />
      <div className="card">
        <div className="flex items-center gap-2 border-b border-slate-100 p-3">
          <div className="relative w-full max-w-sm">
            <Icons.Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" placeholder={`Search ${mod.label.toLowerCase()}…`} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <span className="ml-auto text-xs text-slate-400">{total} {total === 1 ? mod.singular.toLowerCase() : mod.label.toLowerCase()}</span>
        </div>
        {error ? <div className="p-4"><ErrorBox message={error} onRetry={load} /></div> : rows === null ? <Loading /> : rows.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-semibold text-slate-700">{term ? 'Nothing matches your search.' : `No ${mod.label.toLowerCase()} yet.`}</p>
            {!term && <button className="btn-secondary mt-3" onClick={() => setEditing('new')}><Icons.Plus className="h-4 w-4" />Add the first {mod.singular.toLowerCase()}</button>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>{columns.map((c) => <th key={c.key} className="whitespace-nowrap px-4 py-2.5 font-semibold">{c.label}</th>)}<th className="whitespace-nowrap px-4 py-2.5 font-semibold">Updated</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r._id} className="cursor-pointer hover:bg-slate-50" onClick={() => setEditing(r)}>
                    {columns.map((c, i) => <td key={c.key} className={`max-w-[260px] truncate px-4 py-2.5 ${i === 0 ? 'font-medium text-slate-800' : 'text-slate-600'}`}>{cell(c, r.data[c.key])}</td>)}
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-400">{new Date(r.updatedAt).toLocaleDateString()} · {r.updatedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rows && rows.length > 0 && <div className="border-t border-slate-100 px-3"><Pagination page={page} pages={pages} total={total} limit={LIMIT} onPage={setPage} /></div>}
      </div>

      {editing && (
        <RecordForm mod={mod} record={editing === 'new' ? null : editing}
          canDelete={editing !== 'new' && (user.role === 'admin' || editing.createdBy === user.username)}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
      )}
    </div>
  );
};

const RecordForm: React.FC<{ mod: CustomModule; record: ModuleRecord | null; canDelete: boolean; onClose: () => void; onSaved: () => void }> = ({ mod, record, canDelete, onClose, onSaved }) => {
  const [data, setData] = useState<Record<string, any>>(() => ({ ...(record?.data || {}) }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sections = useMemo(() => {
    const out: { name: string; fields: CustomField[] }[] = [];
    for (const f of mod.fields) {
      const name = f.section || '';
      let s = out.find((x) => x.name === name);
      if (!s) out.push((s = { name, fields: [] }));
      s.fields.push(f);
    }
    return out;
  }, [mod]);

  const save = async () => {
    const missing = mod.fields.filter((f) => f.required && isEmpty(data[f.key])).map((f) => f.label);
    if (missing.length) { setError(`Please fill in: ${missing.join(', ')}`); return; }
    // send only the module's own fields (values of removed fields stay on the record, untouched)
    const body = Object.fromEntries(mod.fields.filter((f) => f.key in data).map((f) => [f.key, data[f.key]]));
    setBusy(true); setError('');
    try {
      if (record) await api.updateModuleRecord(mod.key, record._id, body);
      else await api.createModuleRecord(mod.key, body);
      toast.success(record ? 'Saved' : `${mod.singular} added`);
      onSaved();
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  };

  const remove = async () => {
    if (!record) return;
    const ok = await confirmDialog({ title: `Delete this ${mod.singular.toLowerCase()}?`, message: record.title ? `“${record.title}” will be deleted permanently.` : 'This record will be deleted permanently.', confirmLabel: 'Delete', danger: true });
    if (!ok) return;
    setBusy(true);
    try { await api.deleteModuleRecord(mod.key, record._id); toast.success('Deleted'); onSaved(); }
    catch (e: any) { setError(e.message); setBusy(false); }
  };

  return (
    <Modal title={record ? (record.title || mod.singular) : `New ${mod.singular.toLowerCase()}`} size="lg" onClose={onClose}
      footer={<div className="flex w-full items-center gap-2">
        {canDelete && <button className="btn-ghost text-red-600" disabled={busy} onClick={remove}><Icons.Trash className="h-4 w-4" />Delete</button>}
        <span className="flex-1" />
        <button className="btn-secondary" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={busy} onClick={save}>{busy ? <Spinner className="h-4 w-4 !text-white" /> : <Icons.Check className="h-4 w-4" />}Save</button>
      </div>}>
      <div className="space-y-5">
        {sections.map((s) => (
          <section key={s.name || '_'}>
            {s.name && <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">{s.name}</h4>}
            <div className="grid gap-3 sm:grid-cols-2">
              {s.fields.map((f) => (
                <Field key={f.key} label={f.label} required={f.required} hint={f.helpText || undefined} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
                  <CustomFieldInput field={f} value={data[f.key]} onChange={(v) => setData((d) => ({ ...d, [f.key]: v }))} />
                </Field>
              ))}
            </div>
          </section>
        ))}
        {record && <p className="text-xs text-slate-400">Added by {record.createdBy || '—'} on {new Date(record.createdAt).toLocaleString()} · last change by {record.updatedBy || '—'} on {new Date(record.updatedAt).toLocaleString()}</p>}
        {error && <ErrorBox message={error} />}
      </div>
    </Modal>
  );
};

export default ModuleView;
