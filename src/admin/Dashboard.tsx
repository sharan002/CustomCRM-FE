import React, { useEffect, useState } from 'react';
import { BarList, Card, ErrorBox, LineChart, Loading, PageHeader, StatCard } from '../components/ui';
import { Icons } from '../components/Icons';
import { ago, money, papi, type PStats } from './api';

const ACCESS_STYLE: Record<string, string> = { trial: 'bg-amber-50 text-amber-700', active: 'bg-emerald-50 text-emerald-700', expired: 'bg-red-50 text-red-700' };

const Dashboard: React.FC<{ onOpen: (section: string) => void }> = ({ onOpen }) => {
  const [s, setS] = useState<PStats | null>(null);
  const [error, setError] = useState('');
  const load = (fresh = false) => papi.stats(fresh).then(setS).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  if (error) return <ErrorBox message={error} onRetry={() => load(true)} />;
  if (!s) return <Loading />;
  const mrr = Object.entries(s.mrr);
  const signups30 = s.signups.reduce((a, b) => a + b.n, 0);
  return (
    <div className="space-y-5">
      <PageHeader title="Dashboard" subtitle="Your SaaS platform at a glance" actions={<button className="btn-secondary" onClick={() => load(true)}><Icons.RefreshCcw className="h-4 w-4" />Refresh</button>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Workspaces" value={s.counts.total} hint={`${s.counts.suspended} suspended`} onClick={() => onOpen('workspaces')} />
        <StatCard label="Paying" value={s.counts.paying} tone="good" hint={mrr.length ? `MRR ${mrr.map(([c, v]) => money(v, c)).join(' + ')}` : 'No paid plans yet'} />
        <StatCard label="On trial" value={s.counts.trial} tone="warn" hint={`${s.counts.expired} expired`} />
        <StatCard label="Active (7 days)" value={s.active7} hint={`${s.users} users · ${s.leads.toLocaleString()} leads`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title={`Sign-ups — last 30 days (${signups30})`} className="lg:col-span-2">
          <LineChart labels={s.signups.map((d) => d.date)} series={[{ name: 'Sign-ups', color: '#4f46e5', points: s.signups.map((d) => d.n) }]} />
        </Card>
        <Card title="Workspaces by plan">
          {s.byPlan.length ? <BarList rows={s.byPlan.map((p) => ({ label: p.name, value: p.n }))} /> : <p className="text-sm text-slate-400">No customer workspaces yet.</p>}
          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-lg bg-slate-50 p-2"><p className="text-lg font-bold text-slate-800">{s.counts.free}</p>free</div>
            <div className="rounded-lg bg-slate-50 p-2"><p className="text-lg font-bold text-slate-800">{s.counts.trial}</p>trial</div>
            <div className="rounded-lg bg-slate-50 p-2"><p className="text-lg font-bold text-slate-800">{s.counts.paying}</p>paying</div>
          </div>
        </Card>
      </div>
      <Card title="Newest workspaces" actions={<button className="btn-ghost btn-sm" onClick={() => onOpen('workspaces')}>View all</button>} pad={false}>
        {s.recent.length ? (
          <table className="w-full text-sm">
            <tbody className="divide-y divide-slate-100">
              {s.recent.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5"><p className="font-semibold text-slate-800">{r.name}</p><p className="text-xs text-slate-400">{r.slug}</p></td>
                  <td className="px-4 py-2.5 text-slate-600">{r.owner}</td>
                  <td className="px-4 py-2.5 capitalize text-slate-600">{r.plan}</td>
                  <td className="px-4 py-2.5"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${ACCESS_STYLE[r.access] || ''}`}>{r.access}</span></td>
                  <td className="px-4 py-2.5 text-right text-xs text-slate-400">{ago(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="p-4 text-sm text-slate-400">Nobody has signed up yet. Share your sign-up link: <code className="rounded bg-slate-100 px-1">{window.location.origin}/#/signup</code></p>}
      </Card>
    </div>
  );
};

export default Dashboard;
