import React, { useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { NavContext } from '../App';
import { Badge, BarList, Card, ErrorBox, Loading, PageHeader, StatCard, LineChart, Empty } from '../components/ui';
import { fmtDate } from '../lib/format';

export const Dashboard: React.FC = () => {
  const { settings, isAdmin, stageOf, tempOf, money, user } = useApp();
  const { go } = useContext(NavContext);
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const load = () => api.dashboard().then(setD).catch((e) => setError(e.message));
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, []);

  if (error) return <div className="p-6"><ErrorBox message={error} onRetry={load} /></div>;
  if (!d) return <Loading />;
  const t = d.totals;
  const L = settings.labels;
  const open = settings.stages.filter((s) => s.type === 'open');
  const maxStage = Math.max(1, ...settings.stages.map((s) => d.byStage[s.key] || 0));

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <PageHeader title={`Welcome back, ${user.username}`} subtitle={`${settings.brand.name}${settings.brand.tagline ? ' · ' + settings.brand.tagline : ''}`} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label={`Total ${L.leads.toLowerCase()}`} value={t.leads.toLocaleString()} hint={`${t.today} today · ${t.thisMonth} this month`} onClick={() => go('leads')} />
        <StatCard label="Follow-ups due today" value={t.dueToday} tone={t.dueToday ? 'warn' : 'default'} onClick={() => go('leads', { view: 'today' })} />
        <StatCard label="Overdue follow-ups" value={t.overdue} tone={t.overdue ? 'bad' : 'good'} onClick={() => go('leads', { filters: { reminderOverdue: true }, view: 'active' })} />
        <StatCard label={`${L.purchased} this month`} value={t.wonThisMonth} hint={settings.revenue.enabled ? money(t.revenueThisMonth) : undefined} tone="good" onClick={() => go('purchased')} />
        {isAdmin && <StatCard label="Unassigned" value={t.unassigned} tone={t.unassigned ? 'warn' : 'default'} onClick={() => go('leads', { view: 'unassigned' })} />}
        <StatCard label="No remarks yet" value={t.noRemarks} tone={t.noRemarks ? 'warn' : 'default'} onClick={() => go('leads', { filters: { noRemarks: true }, view: 'active' })} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Pipeline" className="lg:col-span-2">
          <BarList max={maxStage} rows={settings.stages.map((s) => ({ label: s.label, value: d.byStage[s.key] || 0, color: s.color }))} />
          <div className="mt-3 flex flex-wrap gap-2">{open.map((s) => <button key={s.key} onClick={() => go('leads', { view: `stage:${s.key}` })} className="text-xs text-brand-700 hover:underline">View {s.label} →</button>)}</div>
        </Card>
        <Card title="Open by temperature">
          <BarList rows={[...settings.temperatures.map((x) => ({ label: x.label, value: d.byTemperature[x.key] || 0, color: x.color })), { label: 'Not rated', value: d.byTemperature[''] || d.byTemperature['null'] || 0, color: '#cbd5e1' }]} />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title={`New ${L.leads.toLowerCase()} — last 14 days`} className="lg:col-span-2">
          <LineChart labels={d.trend.map((x: any) => x.date.slice(5))} series={[{ name: `New ${L.leads.toLowerCase()}`, color: settings.brand.primaryColor || '#4f46e5', points: d.trend.map((x: any) => x.leads) }]} />
        </Card>
        <Card title="Top sources">
          {d.bySource.length === 0 ? <Empty title="No data yet" /> : <BarList rows={d.bySource.map((s: any) => ({ label: s.source, value: s.leads, right: `${s.conversion}% won` }))} />}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Follow-ups due" actions={<button className="text-xs text-brand-700 hover:underline" onClick={() => go('leads', { view: 'reminders' })}>See all</button>}>
          {d.reminders.length === 0 ? <Empty title="Nothing due 🎉" hint="No follow-ups scheduled for today or earlier." /> : (
            <ul className="divide-y divide-slate-100">{d.reminders.map((r: any) => {
              const late = new Date(r.reminder) < new Date();
              return (<li key={r._id} className="flex items-center justify-between gap-3 py-2 text-sm"><div className="min-w-0"><p className="truncate font-semibold text-slate-800">{r.name || r.phone}</p><p className="truncate text-xs text-slate-500">{r.reminderNote || r.product || r.phone}{isAdmin && r.assignedTo ? ` · ${r.assignedTo}` : ''}</p></div><span className={`shrink-0 text-xs ${late ? 'font-semibold text-red-600' : 'text-slate-500'}`}>{fmtDate(r.reminder, true)}</span></li>);
            })}</ul>
          )}
        </Card>
        <Card title={`Latest ${L.leads.toLowerCase()}`}>
          {d.recent.length === 0 ? <Empty title={`No ${L.leads.toLowerCase()} yet`} /> : (
            <ul className="divide-y divide-slate-100">{d.recent.map((r: any) => { const st = stageOf(r.pipeline); const tp = tempOf(r.temperature);
              return (<li key={r._id} className="flex items-center justify-between gap-3 py-2 text-sm"><div className="min-w-0"><p className="truncate font-semibold text-slate-800">{r.name || r.phone}{tp && <span className="ml-1.5 inline-block h-2 w-2 rounded-full" style={{ background: tp.color }} />}</p><p className="truncate text-xs text-slate-500">{r.source || '—'}{r.product ? ` · ${r.product}` : ''}</p></div>{st && <Badge color={st.color}>{st.label}</Badge>}</li>);
            })}</ul>
          )}
        </Card>
      </div>

      {isAdmin && d.team.length > 0 && (
        <Card title="Team today" pad={false}>
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-2">{L.rep}</th><th className="px-4 py-2">Assigned</th><th className="px-4 py-2">Open</th><th className="px-4 py-2">{L.purchased}</th><th className="px-4 py-2">Overdue</th><th className="px-4 py-2">Remarks today</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{d.team.map((r: any) => (
              <tr key={r.rep} className="cursor-pointer hover:bg-slate-50" onClick={() => go('leads', { filters: { assignees: [r.rep] } })}><td className="px-4 py-2 font-semibold">{r.rep}</td><td className="px-4 py-2">{r.leads}</td><td className="px-4 py-2">{r.open}</td><td className="px-4 py-2 text-emerald-700">{r.won}</td><td className={`px-4 py-2 ${r.overdue ? 'font-semibold text-red-600' : ''}`}>{r.overdue}</td><td className={`px-4 py-2 ${r.remarksToday ? '' : 'text-amber-600'}`}>{r.remarksToday}</td></tr>
            ))}</tbody></table></div>
        </Card>
      )}
    </div>
  );
};

export default Dashboard;
