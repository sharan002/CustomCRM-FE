import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { BarList, Card, Empty, ErrorBox, Legend, LineChart, Loading, PageHeader, Segmented, Spinner, StatCard, toast } from '../components/ui';
import { PromptEditor } from '../components/PromptEditor';
import { Icons } from '../components/Icons';
import { addDaysStr, todayStr } from '../lib/format';

const RANGES = [{ value: '7', label: '7d' }, { value: '30', label: '30d' }, { value: '90', label: '90d' }, { value: 'custom', label: 'Custom' }];

export const StatisticsView: React.FC = () => {
  const { settings, isAdmin, money } = useApp();
  const [range, setRange] = useState('30');
  const [from, setFrom] = useState(addDaysStr(todayStr(), -29)); const [to, setTo] = useState(todayStr());
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState(''); const [answer, setAnswer] = useState<{ q: string; a: string }[]>([]); const [busy, setBusy] = useState(false);

  const pick = (r: string) => { setRange(r); if (r !== 'custom') { setTo(todayStr()); setFrom(addDaysStr(todayStr(), -(Number(r) - 1))); } };
  const load = useCallback(() => { setD(null); api.periodReport(from, to).then((r) => { setD(r); setError(''); }).catch((e) => setError(e.message)); }, [from, to]);
  useEffect(load, [load]);

  const ask = async (question: string) => {
    if (!question.trim()) return;
    setBusy(true); setQ('');
    try { const r = await api.askStatistics(question, from, to); setAnswer((a) => [{ q: question, a: r.answer }, ...a]); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const L = settings.labels;
  if (error) return <div className="p-6"><ErrorBox message={error} onRetry={load} /></div>;
  const s = d?.summary;
  const maxFunnel = Math.max(1, ...(d?.funnel || []).map((f: any) => f.count));
  const step = Math.max(1, Math.ceil((d?.daily.length || 1) / 10));

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <PageHeader title="Statistics" subtitle={`${L.leads} created between ${from} and ${to}`}
        actions={<div className="flex flex-wrap items-center gap-2"><Segmented options={RANGES} value={range} onChange={pick} />
          {range === 'custom' && <><input type="date" className="input !w-auto" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /><input type="date" className="input !w-auto" value={to} min={from} max={todayStr()} onChange={(e) => setTo(e.target.value)} /></>}</div>} />
      {!d ? <Loading /> : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <StatCard label={`New ${L.leads.toLowerCase()}`} value={s.leads.toLocaleString()} />
            <StatCard label={L.purchased} value={s.won} tone="good" />
            <StatCard label="Conversion" value={`${s.conversion}%`} />
            {settings.revenue.enabled && <><StatCard label="Billed" value={money(s.revenueBilled)} /><StatCard label="Collected" value={money(s.revenueCollected)} tone="good" /></>}
          </div>

          <Card title="Daily trend" actions={<Legend items={[{ label: `New ${L.leads.toLowerCase()}`, color: settings.brand.primaryColor || '#4f46e5' }, { label: L.purchased, color: '#10b981' }, { label: 'Remarks', color: '#f59e0b' }]} />}>
            <LineChart height={220} labels={d.daily.map((x: any, i: number) => (i % step === 0 ? x.date.slice(5) : ''))} series={[
              { name: 'Leads', color: settings.brand.primaryColor || '#4f46e5', points: d.daily.map((x: any) => x.leads) },
              { name: 'Won', color: '#10b981', points: d.daily.map((x: any) => x.won) },
              { name: 'Remarks', color: '#f59e0b', points: d.daily.map((x: any) => x.remarks) }]} />
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Funnel (current stage of these leads)"><BarList max={maxFunnel} rows={d.funnel.map((f: any) => ({ label: f.label, value: f.count, color: f.color }))} /></Card>
            <Card title="Temperature"><BarList rows={d.byTemperature.map((t: any) => ({ label: t.label, value: t.count, color: t.color }))} /></Card>
            <Card title="By source" pad={false}><Table head={['Source', 'Leads', 'Won', 'Lost', 'Conv.']} rows={d.bySource.map((x: any) => [x.source, x.leads, x.won, x.lost, `${x.conversion}%`])} /></Card>
            <Card title={`By ${L.product.toLowerCase()}`} pad={false}><Table head={[L.product, 'Leads', 'Won', 'Conv.']} rows={d.byProduct.map((x: any) => [x.product, x.leads, x.won, `${x.conversion}%`])} /></Card>
            {isAdmin && <Card title={`By ${L.rep.toLowerCase()}`} pad={false} className="lg:col-span-2"><Table head={[L.rep, 'Leads', 'Won', 'Conv.', ...(settings.revenue.enabled ? ['Revenue'] : [])]} rows={d.byRep.map((x: any) => [x.rep, x.leads, x.won, `${x.conversion}%`, ...(settings.revenue.enabled ? [money(x.revenue)] : [])])} /></Card>}
          </div>

          <Card title="Ask your data" actions={<Icons.Sparkles className="h-4 w-4 text-brand-600" />}>
            <div className="mb-2 flex flex-wrap gap-2">{['Which source converts best?', 'Where are we losing leads?', 'How is the team performing?'].map((x) => <button key={x} className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:bg-slate-50" onClick={() => ask(x)} disabled={busy}>{x}</button>)}</div>
            <div className="flex gap-2"><input className="input" placeholder="Ask a question about this period…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask(q)} /><button className="btn-primary" disabled={busy || !q.trim()} onClick={() => ask(q)}>{busy ? <Spinner className="h-4 w-4" /> : 'Ask'}</button></div>
            {answer.length === 0 ? <Empty title="Ask anything" hint="Answers are based only on the numbers above." /> : <div className="mt-4 space-y-3">{answer.map((x, i) => <div key={i} className="rounded-lg bg-slate-50 p-3 text-sm"><p className="font-semibold text-slate-800">{x.q}</p><p className="mt-1 whitespace-pre-wrap text-slate-600">{x.a}</p></div>)}</div>}
            <div className="mt-4"><PromptEditor keys={['statisticsInsights']} title="Statistics assistant prompt" /></div>
          </Card>
        </>
      )}
    </div>
  );
};

const Table: React.FC<{ head: string[]; rows: (string | number)[][] }> = ({ head, rows }) => rows.length === 0 ? <div className="p-5"><Empty title="No data in this period" /></div> : (
  <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"><tr>{head.map((h) => <th key={h} className="px-4 py-2">{h}</th>)}</tr></thead>
    <tbody className="divide-y divide-slate-100">{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={`px-4 py-2 ${j === 0 ? 'font-semibold text-slate-800' : 'text-slate-600'}`}>{c}</td>)}</tr>)}</tbody></table></div>
);

export default StatisticsView;
