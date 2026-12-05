import React, { useEffect, useState } from 'react';
import { Empty, ErrorBox, Loading, PageHeader, Pagination } from '../components/ui';
import { fmtDateTime, papi, type AuditEntry } from './api';

const GROUPS = [['', 'Everything'], ['workspace', 'Workspaces'], ['plan', 'Plans'], ['admin', 'Admins & sign-ins'], ['platform', 'Settings'], ['user', 'User accounts']];

const AuditLog: React.FC = () => {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const [data, setData] = useState<{ entries: AuditEntry[]; total: number; pages: number } | null>(null);
  const [error, setError] = useState('');
  const load = () => papi.audit({ page, action }).then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [page, action]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4">
      <PageHeader title="Audit log" subtitle="Who changed what on the platform" actions={<select className="input w-auto" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}>{GROUPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>} />
      {error ? <ErrorBox message={error} onRetry={load} /> : !data ? <Loading /> : !data.entries.length ? <Empty title="Nothing recorded yet" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead><tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"><th className="px-4 py-2">When</th><th className="px-4 py-2">Who</th><th className="px-4 py-2">Action</th><th className="px-4 py-2">Workspace</th><th className="px-4 py-2">Details</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.entries.map((e) => (
                <tr key={e._id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-2 text-xs text-slate-500">{fmtDateTime(e.createdAt)}</td>
                  <td className="px-4 py-2 text-slate-700">{e.actor}</td>
                  <td className="px-4 py-2 font-medium text-slate-800">{e.action}</td>
                  <td className="px-4 py-2 text-slate-600">{e.tenantSlug || '—'}</td>
                  <td className="max-w-xs px-4 py-2"><code className="block truncate text-xs text-slate-500" title={e.details ? JSON.stringify(e.details) : ''}>{e.details ? JSON.stringify(e.details) : ''}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-3"><Pagination page={page} pages={data.pages} total={data.total} limit={50} onPage={setPage} /></div>
        </div>
      )}
    </div>
  );
};

export default AuditLog;
