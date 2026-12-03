import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Badge, BarList, Card, Empty, ErrorBox, Loading, PageHeader, Pagination, Segmented, StatCard, LineChart, Legend } from '../components/ui';
import { LeadDrawer } from '../components/LeadDrawer';
import { fmtDate } from '../lib/format';

export const RevenueView: React.FC = () => {
  const { settings, isAdmin, money, stageOf } = useApp();
  const [year, setYear] = useState(new Date().getFullYear());
  const [sum, setSum] = useState<any>(null);
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState(''); const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [list, setList] = useState<any>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [search]);
  useEffect(() => { api.revenueSummary(year).then(setSum).catch((e) => setError(e.message)); }, [year]);
  const load = useCallback(() => { api.revenueQuery({ status, search: q, page, limit: 25 }).then((r) => { setList(r); setError(''); }).catch((e) => setError(e.message)); }, [status, q, page]);
  useEffect(load, [load]);

  if (!settings.revenue.enabled) return <div className="p-6"><Empty title="Revenue tracking is switched off" hint="An admin can enable it in Settings → General." /></div>;
  if (error && !list) return <div className="p-6"><ErrorBox message={error} onRetry={load} /></div>;
  if (!list || !sum) return <Loading />;
  const T = list.totals;
  const months = sum.monthly.map((m: any) => m.month.slice(5));

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <PageHeader title="Revenue" subtitle="Deal value, collections and installments"
        actions={<select className="input !w-auto" value={year} onChange={(e) => setYear(Number(e.target.value))}>{[0, 1, 2, 3].map((i) => { const y = new Date().getFullYear() - i; return <option key={y}>{y}</option>; })}</select>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Billed" value={money(T.billed)} />
        <StatCard label="Collected" value={money(T.collected)} tone="good" />
        <StatCard label="Pending" value={money(T.pending)} tone="warn" />
        <StatCard label="Overdue" value={money(T.overdue)} tone={T.overdue ? 'bad' : 'default'} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title={`Monthly — ${year}`} className="lg:col-span-2" actions={<Legend items={[{ label: 'Billed', color: '#94a3b8' }, { label: 'Collected', color: '#10b981' }]} />}>
          <LineChart labels={months} series={[{ name: 'Billed', color: '#94a3b8', points: sum.monthly.map((m: any) => m.billed) }, { name: 'Collected', color: '#10b981', points: sum.monthly.map((m: any) => m.collected) }]} />
        </Card>
        <Card title={`By ${settings.labels.product.toLowerCase()}`}>
          {sum.byProduct.length ? <BarList rows={sum.byProduct.map((p: any) => ({ label: p.product, value: p.amount, right: money(p.amount) }))} /> : <Empty title="No deals yet" />}
        </Card>
      </div>
      {isAdmin && sum.byRep.length > 0 && <Card title={`By ${settings.labels.rep.toLowerCase()}`}><BarList rows={sum.byRep.map((p: any) => ({ label: p.rep, value: p.amount, right: `${money(p.amount)} · ${p.deals} deals` }))} /></Card>}

      <Card title="Deals" pad={false} actions={<div className="flex items-center gap-2"><input className="input !w-48 !py-1.5" placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} /><Segmented value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: 'all', label: 'All' }, { value: 'pending', label: 'Pending' }, { value: 'overdue', label: 'Overdue' }, { value: 'paid', label: 'Paid' }, { value: 'nodeal', label: 'No deal' }]} /></div>}>
        {list.rows.length === 0 ? <div className="p-6"><Empty title="No deals match" hint={`Open a ${settings.labels.lead.toLowerCase()} in a won stage and add its deal value.`} /></div> : (
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-2">{settings.labels.lead}</th><th className="px-4 py-2">Won</th><th className="px-4 py-2 text-right">Value</th><th className="px-4 py-2 text-right">Paid</th><th className="px-4 py-2 text-right">Balance</th><th className="px-4 py-2">Next due</th>{isAdmin && <th className="px-4 py-2">{settings.labels.rep}</th>}</tr></thead>
            <tbody className="divide-y divide-slate-100">{list.rows.map((r: any) => {
              const st = stageOf(r.pipeline);
              return (<tr key={r._id} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpen(r._id)}>
                <td className="px-4 py-2"><p className="font-semibold text-slate-900">{r.name || r.phone}</p><p className="text-xs text-slate-500">{r.product || r.phone}</p></td>
                <td className="px-4 py-2 text-xs text-slate-600">{r.wonAt ? fmtDate(r.wonAt) : st ? <Badge color={st.color}>{st.label}</Badge> : '—'}</td>
                <td className="px-4 py-2 text-right font-semibold">{r.deal?.value ? money(r.deal.value) : <span className="font-normal text-slate-400">—</span>}</td>
                <td className="px-4 py-2 text-right text-emerald-700">{money(r.paid)}</td>
                <td className={`px-4 py-2 text-right ${r.overdue ? 'font-semibold text-red-600' : ''}`}>{money(r.balance)}{r.overdue ? <span className="block text-[10px]">{money(r.overdue)} overdue</span> : null}</td>
                <td className="px-4 py-2 text-xs text-slate-600">{r.balance > 0 && r.nextDue ? fmtDate(r.nextDue) : '—'}</td>
                {isAdmin && <td className="px-4 py-2 text-xs text-slate-600">{r.assignedTo || '—'}</td>}
              </tr>);
            })}</tbody></table></div>
        )}
      </Card>
      {list.pages > 1 && <Pagination page={page} pages={list.pages} total={list.total} limit={25} onPage={setPage} />}
      {open && <LeadDrawer leadId={open} onClose={() => setOpen(null)} onChanged={() => { load(); api.revenueSummary(year).then(setSum); }} />}
    </div>
  );
};

export default RevenueView;
