import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Modal, toast } from './ui';
import { downloadCsv } from '../lib/format';

/** Excel / CSV import with column mapping (core fields + custom fields). */
export const ImportModal: React.FC<{ onClose: () => void; onDone: () => void }> = ({ onClose, onDone }) => {
  const { settings } = useApp();
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<any[][]>([]);
  const [map, setMap] = useState<Record<string, string>>({}); // target field -> column header
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any>(null);

  const targets = useMemo(() => [
    { id: 'name', label: 'Name' }, { id: 'phone', label: 'Phone *' }, { id: 'email', label: 'Email' }, { id: 'company', label: 'Company' }, { id: 'designation', label: 'Designation' },
    { id: 'city', label: 'City' }, { id: 'source', label: 'Source' }, { id: 'product', label: settings.labels.product }, { id: 'campaign', label: 'Campaign' },
    { id: 'pipeline', label: 'Stage' }, { id: 'temperature', label: 'Temperature' }, { id: 'assignedTo', label: `${settings.labels.rep} (username)` }, { id: 'remark', label: 'Remark' }, { id: 'tags', label: 'Tags (comma separated)' },
    ...settings.customFields.map((c) => ({ id: `cf.${c.key}`, label: c.label })),
  ], [settings]);

  const onFile = async (file: File) => {
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    const data = XLSX.utils.sheet_to_json<any[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
    const hdr = (data[0] || []).map((h) => String(h).trim());
    setHeaders(hdr); setRows(data.slice(1).filter((r) => r.some((c) => String(c).trim())));
    // auto-match headers to fields by name
    const auto: Record<string, string> = {};
    for (const t of targets) {
      const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
      const hit = hdr.find((h) => norm(h) === norm(t.label.replace('*', '')) || norm(h) === norm(t.id.replace('cf.', '')) || (t.id === 'phone' && /(mobile|whatsapp|contact|phone)/i.test(h)) || (t.id === 'name' && /^(full ?name|name|customer)$/i.test(h)));
      if (hit) auto[t.id] = hit;
    }
    setMap(auto); setResult(null);
  };

  const build = () => rows.map((r) => {
    const o: any = {};
    for (const [field, header] of Object.entries(map)) {
      if (!header) continue;
      const v = String(r[headers.indexOf(header)] ?? '').trim();
      if (v === '') continue;
      o[field] = field === 'tags' ? v.split(',').map((x) => x.trim()).filter(Boolean) : v;
    }
    return o;
  });

  const run = async () => {
    if (!map.phone) return toast.error('Map the Phone column first');
    setBusy(true);
    try {
      const all = build(); const total = { created: 0, duplicates: 0, invalid: 0, errors: [] as any[] };
      for (let i = 0; i < all.length; i += 500) { // chunk so the request stays small
        const r = await api.importLeads(all.slice(i, i + 500));
        total.created += r.created; total.duplicates += r.duplicates; total.invalid += r.invalid; total.errors.push(...r.errors.map((e) => ({ ...e, row: e.row + i })));
      }
      setResult(total);
      if (total.created) { toast.success(`${total.created} ${settings.labels.leads.toLowerCase()} imported`); onDone(); }
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title={`Import ${settings.labels.leads}`} onClose={onClose} size="lg"
      footer={<><button className="btn-secondary" onClick={onClose}>{result ? 'Close' : 'Cancel'}</button>{!result && <button className="btn-primary" onClick={run} disabled={busy || !rows.length}>{busy ? 'Importing…' : `Import ${rows.length || ''} rows`}</button>}</>}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} className="text-sm" />
        <button className="btn-ghost btn-sm" onClick={() => downloadCsv('lead-import-template.csv', [targets.map((t) => t.label.replace(' *', '')), ['Jane Doe', '+14155550100']])}>Download template</button>
      </div>
      {headers.length > 0 && !result && (
        <>
          <p className="mb-2 text-sm text-slate-600">Match your columns to CRM fields. Rows without a valid phone number are skipped; existing numbers are not duplicated.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {targets.map((t) => (
              <div key={t.id} className="flex items-center gap-2"><span className="w-40 shrink-0 truncate text-xs font-semibold text-slate-600">{t.label}</span>
                <select className="input !py-1.5 text-xs" value={map[t.id] || ''} onChange={(e) => setMap((m) => ({ ...m, [t.id]: e.target.value }))}><option value="">— skip —</option>{headers.map((h) => <option key={h}>{h}</option>)}</select></div>
            ))}
          </div>
          <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200"><table className="w-full text-xs"><thead className="bg-slate-50"><tr>{headers.map((h) => <th key={h} className="px-2 py-1.5 text-left">{h}</th>)}</tr></thead><tbody>{rows.slice(0, 4).map((r, i) => <tr key={i} className="border-t">{headers.map((_, c) => <td key={c} className="px-2 py-1">{String(r[c] ?? '')}</td>)}</tr>)}</tbody></table></div>
        </>
      )}
      {result && (
        <div className="space-y-2 text-sm">
          <p className="font-semibold text-emerald-700">{result.created} imported</p>
          <p className="text-slate-600">{result.duplicates} already existed · {result.invalid} invalid</p>
          {result.errors.length > 0 && <ul className="max-h-40 list-disc overflow-y-auto pl-5 text-xs text-red-600">{result.errors.map((e: any, i: number) => <li key={i}>Row {e.row}: {e.message}</li>)}</ul>}
        </div>
      )}
    </Modal>
  );
};
