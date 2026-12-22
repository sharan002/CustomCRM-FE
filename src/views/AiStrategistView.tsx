import React, { useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { NavContext } from '../App';
import { Empty, ErrorBox, Loading, Spinner, toast } from '../components/ui';
import { Icons } from '../components/Icons';
import { addDaysStr, todayStr } from '../lib/format';

type Tab = 'overview' | 'crm-data' | 'ask' | 'profile' | 'strategy' | 'insights' | 'recommendations' | 'reports' | 'settings';

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'crm-data', label: 'CRM Data' },
  { id: 'ask', label: 'Ask AI' },
  { id: 'profile', label: 'Business Profile' },
  { id: 'strategy', label: 'Strategy' },
  { id: 'insights', label: 'Insights' },
  { id: 'recommendations', label: 'Recommendations' },
  { id: 'reports', label: 'Reports' },
  { id: 'settings', label: 'Settings' },
];

export const AiStrategistView: React.FC = () => {
  const { settings, money, user } = useApp();
  const { go } = useContext(NavContext);
  const L = settings.labels;
  const R = L.rep;

  const [tab, setTab] = useState<Tab>('overview');
  const [from, setFrom] = useState(addDaysStr(todayStr(), -6));
  const [to, setTo] = useState(todayStr());
  const [rangeDays, setRangeDays] = useState(7);

  const [crmFrom, setCrmFrom] = useState(addDaysStr(todayStr(), -89));
  const [crmTo, setCrmTo] = useState(todayStr());
  const [crmDays, setCrmDays] = useState(90);

  const [ov, setOv] = useState<any>(null);
  const [crm, setCrm] = useState<any>(null);
  const [err, setErr] = useState('');
  const [ackIds, setAckIds] = useState<string[]>([]);
  const [crmSubTab, setCrmSubTab] = useState<'courses' | 'sources'>('courses');

  // Ask AI
  const [askInput, setAskInput] = useState('');
  const [askBusy, setAskBusy] = useState(false);
  const [askMsgs, setAskMsgs] = useState<{ q: string; a: string }[]>([]);

  // Business Profile
  const [profile, setProfile] = useState(() => {
    try {
      const saved = localStorage.getItem('ai_strategist_profile');
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      name: settings.brand.name || '',
      industry: settings.brand.industry || '',
      country: 'India',
      locations: '',
      website: '',
      age: '',
      goals: 'Increase qualified leads and monthly collections',
    };
  });
  useEffect(() => {
    try { localStorage.setItem('ai_strategist_profile', JSON.stringify(profile)); } catch {}
  }, [profile]);

  // Strategy
  const [strategies, setStrategies] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem('ai_strategist_strategies');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [activeStratIdx, setActiveStratIdx] = useState(0);
  const [stratBusy, setStratBusy] = useState(false);
  useEffect(() => {
    try { localStorage.setItem('ai_strategist_strategies', JSON.stringify(strategies)); } catch {}
  }, [strategies]);

  // Insights & Recommendations state
  const [insightFilter, setInsightFilter] = useState('all');
  const [recFilter, setRecFilter] = useState<'open' | 'accepted' | 'rejected' | 'all'>('open');
  const [recStatuses, setRecStatuses] = useState<Record<string, 'open' | 'accepted' | 'rejected'>>({});

  // Reports & Settings
  const [reportMode, setReportMode] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [sched, setSched] = useState(() => {
    try {
      const saved = localStorage.getItem('ai_strategist_settings');
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      dailyEnabled: false, dailyTime: '09:00',
      weeklyEnabled: false, weeklyDay: 'Monday', weeklyTime: '09:00',
      monthlyEnabled: false, monthlyTime: '09:00',
      quietEnabled: false, quietFrom: '21:00', quietTo: '08:00',
      noRemarkThreshold: 10, noRemarkMins: 120, dropPct: 40,
    };
  });

  const loadOv = useCallback(() => {
    api.strategistOverview(from, to).then((r) => { setOv(r); setErr(''); }).catch((e) => setErr(e.message));
  }, [from, to]);

  const loadCrm = useCallback(() => {
    api.strategistCrmData(crmFrom, crmTo).then((r) => { setCrm(r); setErr(''); }).catch((e) => setErr(e.message));
  }, [crmFrom, crmTo]);

  useEffect(() => { if (tab === 'overview' || tab === 'insights' || tab === 'recommendations' || tab === 'reports') loadOv(); }, [tab, loadOv]);
  useEffect(() => { if (tab === 'crm-data') loadCrm(); }, [tab, loadCrm]);

  const pickOvDays = (days: number) => {
    setRangeDays(days);
    const t = todayStr();
    setTo(t);
    setFrom(addDaysStr(t, -(days - 1)));
  };

  const pickCrmDays = (days: number) => {
    setCrmDays(days);
    const t = todayStr();
    setCrmTo(t);
    setCrmFrom(addDaysStr(t, -(days - 1)));
  };

  const handleAsk = async (question: string) => {
    if (!question.trim()) return;
    setAskBusy(true);
    setAskInput('');
    try {
      const r = await api.strategistAsk(question, profile);
      setAskMsgs((m) => [{ q: question, a: r.answer }, ...m]);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setAskBusy(false);
    }
  };

  const handleGenStrategy = async () => {
    setStratBusy(true);
    try {
      const r = await api.strategistGenerate(profile, [profile.goals].filter(Boolean));
      const item = { id: Date.now().toString(), status: 'DRAFT', generatedAt: r.generatedAt, by: user.username, data: r.strategy };
      setStrategies((s) => [item, ...s]);
      setActiveStratIdx(0);
      toast.success('Strategy generated');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setStratBusy(false);
    }
  };

  const activeStrategy = strategies[activeStratIdx];
  const filledFields = [profile.name, profile.industry, profile.country, profile.locations, profile.website, profile.age].filter((x) => String(x || '').trim()).length;
  const profilePct = Math.round((filledFields / 6) * 100);

  const fmtDelta = (v: number | null | undefined) => {
    if (v === null || v === undefined) return null;
    const up = v >= 0;
    return (
      <span className={`text-[11px] font-semibold ${up ? 'text-emerald-600' : 'text-rose-600'}`}>
        {up ? '▲' : '▼'} {Math.abs(v)}%
      </span>
    );
  };

  const copyWhatsAppReport = () => {
    if (!ov) return;
    const p = ov.pulse;
    const txt = `*${settings.brand.name.toUpperCase()} AI STRATEGIST | ${reportMode.toUpperCase()}*\nPeriod: ${ov.from} to ${ov.to}\n\n*Business pulse*\n- Fees collected: ${money(p.feesCollected)}\n- New enquiries: ${p.newEnquiries}\n- Enrolment rate: ${p.enrolmentRate}%\n- Median first response: ${p.medianResponseMins ?? 0} min`;
    navigator.clipboard.writeText(txt).then(() => toast.success('Copied WhatsApp summary'));
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      {/* Top Module Header & 9 Tabs */}
      <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-4 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
            <Icons.BarChart2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900">AI Strategist</h1>
            <p className="text-xs text-slate-400">{settings.brand.name} · Marketing Specialist &amp; Growth Intelligence</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === t.id ? 'bg-amber-50 text-amber-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {err && <ErrorBox message={err} onRetry={tab === 'crm-data' ? loadCrm : loadOv} />}

      {/* 1. OVERVIEW TAB */}
      {tab === 'overview' && (!ov ? <Loading /> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                onClick={() => pickOvDays(d)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                  rangeDays === d ? 'bg-amber-600 text-white shadow-xs' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                Last {d} days
              </button>
            ))}
            <input type="date" className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700" value={from} max={to} onChange={(e) => { setRangeDays(0); setFrom(e.target.value); }} />
            <span className="text-xs text-slate-400">to</span>
            <input type="date" className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700" value={to} min={from} max={todayStr()} onChange={(e) => { setRangeDays(0); setTo(e.target.value); }} />
            <button onClick={loadOv} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <Icons.RefreshCcw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>

          {/* Business Pulse */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Business pulse</h2>
              <span className="text-xs text-slate-400">Period: {ov.from} to {ov.to} · compared with {ov.prevFrom} to {ov.prevTo}</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: `New ${L.leads.toLowerCase()}`, val: ov.pulse.newEnquiries, d: ov.deltas.newEnquiries, prev: ov.prevPulse.newEnquiries },
                { label: 'Qualified lead rate', val: `${ov.pulse.qualifiedRate}%`, d: ov.deltas.qualifiedRate, prev: `${ov.prevPulse.qualifiedRate}%` },
                { label: `Enquiry-to-${L.purchased.toLowerCase()} rate`, val: `${ov.pulse.enrolmentRate}%`, d: ov.deltas.enrolmentRate, prev: `${ov.prevPulse.enrolmentRate}%` },
                { label: 'Median first response time', val: ov.pulse.medianResponseMins !== null ? `${ov.pulse.medianResponseMins}m` : '—', d: ov.deltas.medianResponseMins, prev: `${ov.prevPulse.medianResponseMins ?? 0}m` },
                { label: 'Fees collected', val: money(ov.pulse.feesCollected), d: ov.deltas.feesCollected, prev: money(ov.prevPulse.feesCollected) },
                { label: 'Fees billed', val: money(ov.pulse.feesBilled), d: ov.deltas.feesBilled, prev: money(ov.prevPulse.feesBilled) },
                { label: 'Average bill value', val: money(ov.pulse.avgBillValue), d: ov.deltas.avgBillValue, prev: money(ov.prevPulse.avgBillValue) },
                { label: L.purchased, val: ov.pulse.enrolments, d: ov.deltas.enrolments, prev: ov.prevPulse.enrolments },
              ].map((c) => (
                <div key={c.label} className="rounded-xl border border-slate-200/80 p-4">
                  <p className="text-xs font-medium text-slate-500">{c.label}</p>
                  <p className="mt-1 text-2xl font-extrabold text-slate-900">{c.val}</p>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                    {fmtDelta(c.d)} <span>vs {c.prev}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Watchlist */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <h2 className="mb-1 text-sm font-bold text-slate-900">Watchlist</h2>
            <p className="mb-3 text-xs text-slate-400">Rule-based checks on live CRM data. No AI involved.</p>
            {ov.watchlist.length === 0 ? <Empty title="All clear — no issues flagged" /> : (
              <div className="divide-y divide-slate-100">
                {ov.watchlist.map((w: any, i: number) => (
                  <div key={i} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="flex items-center gap-2 text-xs font-bold text-slate-900">
                        <span className="h-2 w-2 rounded-full bg-rose-500" />
                        {w.title}
                      </p>
                      <p className="ml-4 text-xs text-slate-500">{w.hint}</p>
                    </div>
                    <button onClick={() => go(w.view)} className="text-xs font-semibold text-brand-600 hover:underline">View</button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Alerts */}
          {ov.alerts.filter((a: any) => !ackIds.includes(a.id)).length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-sm font-bold text-slate-900">Alerts</h2>
              <div className="divide-y divide-slate-100">
                {ov.alerts.filter((a: any) => !ackIds.includes(a.id)).map((a: any) => (
                  <div key={a.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-xs font-bold text-rose-600">{a.title}</p>
                      <p className="text-xs text-slate-500">{a.desc}</p>
                    </div>
                    <button onClick={() => setAckIds((p) => [...p, a.id])} className="btn-secondary btn-sm rounded-xl">Acknowledge</button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Top 3 Insights & Top 3 Actions */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Top 3 insights</h3>
                <button onClick={() => setTab('insights')} className="text-xs font-semibold text-slate-500 hover:text-slate-900">All insights</button>
              </div>
              <div className="space-y-3">
                {ov.insights.map((ins: any, i: number) => (
                  <div key={i} className="border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{ins.title}</span>
                      <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-600">{ins.impact} impact</span>
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">{ins.confidence} confidence</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{ins.evidence}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Top 3 actions</h3>
                <button onClick={() => setTab('recommendations')} className="text-xs font-semibold text-slate-500 hover:text-slate-900">All recommendations</button>
              </div>
              <div className="space-y-3">
                {ov.recommendations.map((rec: any) => (
                  <div key={rec.id} className="border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{rec.title}</span>
                      <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-600">{rec.priority}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">Measure: {rec.metric}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ))}

      {/* 2. CRM DATA TAB */}
      {tab === 'crm-data' && (!crm ? <Loading /> : (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-800">
            This is the CRM data the AI Strategist works from. Only totals are shared with the AI, never individual student names or phone numbers.
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[30, 90, 180].map((d) => (
              <button
                key={d}
                onClick={() => pickCrmDays(d)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                  crmDays === d ? 'bg-amber-600 text-white shadow-xs' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                Last {d} days
              </button>
            ))}
            <input type="date" className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700" value={crmFrom} max={crmTo} onChange={(e) => { setCrmDays(0); setCrmFrom(e.target.value); }} />
            <span className="text-xs text-slate-400">to</span>
            <input type="date" className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700" value={crmTo} min={crmFrom} max={todayStr()} onChange={(e) => { setCrmDays(0); setCrmTo(e.target.value); }} />
            <button onClick={loadCrm} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <Icons.RefreshCcw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>

          {/* Pipeline Health */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-bold text-slate-900">Pipeline health (right now)</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                { label: 'Open leads', val: crm.pipelineHealth.openLeads, cls: 'text-slate-900' },
                { label: 'Without any remark', val: crm.pipelineHealth.noRemark, cls: 'text-amber-600' },
                { label: 'Overdue reminders', val: crm.pipelineHealth.overdueReminders, cls: 'text-amber-600' },
                { label: 'Stale leads', val: crm.pipelineHealth.stale, cls: 'text-amber-600' },
                { label: 'Unassigned', val: crm.pipelineHealth.unassigned, cls: 'text-rose-600' },
              ].map((x) => (
                <div key={x.label} className="rounded-xl border border-slate-200 p-3.5">
                  <p className="text-xs text-slate-500">{x.label}</p>
                  <p className={`mt-1 text-xl font-extrabold ${x.cls}`}>{x.val.toLocaleString()}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {crm.pipelineHealth.byStage.map((s: any) => (
                <span key={s.label} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{s.label}: {s.count}</span>
              ))}
              {crm.pipelineHealth.byTemp.map((t: any) => (
                <span key={t.label} className="rounded-md px-2 py-0.5 text-[11px] font-semibold" style={{ backgroundColor: `${t.color}1a`, color: t.color }}>{t.label}: {t.count}</span>
              ))}
            </div>
          </div>

          {/* 6-Month Bar Trends */}
          <div className="grid gap-4 lg:grid-cols-2">
            {[
              { title: 'Monthly trend: fees paid', key: 'feesPaid', isMoney: true },
              { title: 'Monthly trend: new enquiries', key: 'enquiries', isMoney: false },
            ].map((chart) => {
              const max = Math.max(1, ...crm.monthlyTrend.map((m: any) => m[chart.key]));
              return (
                <div key={chart.key} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <h3 className="mb-4 text-sm font-bold text-slate-900">{chart.title}</h3>
                  <div className="flex h-36 items-end gap-2">
                    {crm.monthlyTrend.map((m: any) => {
                      const h = Math.max(8, Math.round((m[chart.key] / max) * 100));
                      return (
                        <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
                          <span className="text-[10px] font-semibold text-slate-500">{chart.isMoney ? money(m[chart.key]) : m[chart.key]}</span>
                          <div className="w-full rounded-t-md bg-amber-500/90" style={{ height: `${h}%` }} />
                          <span className="text-[10px] text-slate-400">{m.month}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Rep Performance Table */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-bold text-slate-900">{R} performance</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-100 text-left font-semibold text-slate-500">
                  <tr><th className="py-2">{R}</th><th className="py-2 text-right">New leads</th><th className="py-2 text-right">{L.purchased}</th><th className="py-2 text-right">Rate</th><th className="py-2 text-right">Fees paid</th><th className="py-2 text-right">Target</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {crm.repPerf.map((r: any) => (
                    <tr key={r.rep}>
                      <td className="py-2.5 font-semibold text-slate-900">{r.rep}</td>
                      <td className="py-2.5 text-right">{r.newLeads}</td>
                      <td className="py-2.5 text-right">{r.enrolled}</td>
                      <td className="py-2.5 text-right">{r.enrolRate}%</td>
                      <td className="py-2.5 text-right font-semibold">{money(r.feesPaid)}</td>
                      <td className="py-2.5 text-right">{r.target ? `${money(r.target)} (${r.targetPct}%)` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* What sells & Why lost */}
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-8">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">What sells and where leads come from</h3>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                  <button onClick={() => setCrmSubTab('courses')} className={`rounded-md px-2.5 py-1 font-semibold ${crmSubTab === 'courses' ? 'bg-amber-600 text-white' : 'text-slate-600'}`}>{L.product}s</button>
                  <button onClick={() => setCrmSubTab('sources')} className={`rounded-md px-2.5 py-1 font-semibold ${crmSubTab === 'sources' ? 'bg-amber-600 text-white' : 'text-slate-600'}`}>Lead sources</button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="border-b border-slate-100 text-left font-semibold text-slate-500">
                    <tr><th className="py-2">{crmSubTab === 'courses' ? L.product : 'Source'}</th><th className="py-2 text-right">Enquiries</th><th className="py-2 text-right">Qualified</th><th className="py-2 text-right">{L.purchased}</th><th className="py-2 text-right">Enrol rate</th><th className="py-2 text-right">Lost rate</th><th className="py-2 text-right">Value</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(crmSubTab === 'courses' ? crm.byProduct : crm.bySource).map((row: any) => (
                      <tr key={row.name}>
                        <td className="py-2 font-semibold text-slate-900">{row.name}</td>
                        <td className="py-2 text-right">{row.enquiries}</td>
                        <td className="py-2 text-right">{row.qualifiedPct}%</td>
                        <td className="py-2 text-right">{row.enrolled}</td>
                        <td className="py-2 text-right">{row.enrolPct}%</td>
                        <td className="py-2 text-right">{row.lostPct}%</td>
                        <td className="py-2 text-right font-semibold">{money(row.fees)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-4">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Why leads are lost</h3>
              {crm.lostReasons.length === 0 ? <Empty title="No lost leads in period" /> : (
                <ul className="divide-y divide-slate-100 text-xs">
                  {crm.lostReasons.map((l: any) => (
                    <li key={l.reason} className="flex justify-between py-2">
                      <span className="text-slate-700">{l.reason}</span>
                      <span className="font-bold text-slate-900">{l.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ))}

      {/* 3. ASK AI TAB */}
      {tab === 'ask' && (
        <div className="flex min-h-[calc(100vh-230px)] flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <h3 className="text-sm font-bold text-slate-900">Ask AI</h3>
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">Live CRM Context</span>
          </div>

          <div className="flex flex-1 flex-col justify-center overflow-y-auto py-6">
            {askMsgs.length === 0 ? (
              <div>
                <p className="mb-4 text-center text-xs text-slate-500">Ask about leads, enrolments, fees or strategy. Answers use live CRM numbers.</p>
                <div className="flex flex-wrap justify-center gap-2">
                  {[
                    `Which lead sources and campaigns bring enquiries that actually enrol?`,
                    `Where should I put more marketing effort next month, and where should I cut?`,
                    `Write a WhatsApp follow-up message for leads who went cold.`,
                    `Why are we losing leads in the funnel, and how should marketing help fix it?`,
                  ].map((p) => (
                    <button key={p} onClick={() => handleAsk(p)} disabled={askBusy} className="rounded-full border border-amber-200 bg-amber-50/40 px-3.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-50">
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {askMsgs.map((m, i) => (
                  <div key={i} className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-xs">
                    <p className="font-bold text-slate-900">{m.q}</p>
                    <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-slate-700">{m.a}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 pt-4">
            <div className="flex gap-2">
              <input
                className="input rounded-xl"
                placeholder="Ask the AI Strategist…"
                value={askInput}
                onChange={(e) => setAskInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAsk(askInput)}
              />
              <button onClick={() => handleAsk(askInput)} disabled={askBusy || !askInput.trim()} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50">
                {askBusy ? <Spinner className="h-3.5 w-3.5" /> : <Icons.Send className="h-3.5 w-3.5" />} Send
              </button>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              The AI can only read aggregated CRM data and create draft recommendations. It cannot message {L.leads.toLowerCase()} or change CRM records.
            </p>
          </div>
        </div>
      )}

      {/* 4. BUSINESS PROFILE TAB */}
      {tab === 'profile' && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">Business profile</h3>
            <span className="text-xs font-semibold text-slate-500">Required fields: {profilePct}% complete</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${profilePct}%` }} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label">Business name</label><input className="input" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></div>
            <div><label className="label">Industry / category</label><input className="input" value={profile.industry} onChange={(e) => setProfile({ ...profile, industry: e.target.value })} /></div>
            <div><label className="label">Country</label><input className="input" value={profile.country} onChange={(e) => setProfile({ ...profile, country: e.target.value })} /></div>
            <div><label className="label">Business age (years)</label><input className="input" value={profile.age} onChange={(e) => setProfile({ ...profile, age: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className="label">Operating locations</label><input className="input" value={profile.locations} onChange={(e) => setProfile({ ...profile, locations: e.target.value })} placeholder="e.g. Coimbatore, Chennai, Online" /></div>
            <div className="sm:col-span-2"><label className="label">Website</label><input className="input" value={profile.website} onChange={(e) => setProfile({ ...profile, website: e.target.value })} placeholder="https://..." /></div>
            <div className="sm:col-span-2"><label className="label">Growth Goals</label><textarea className="input" rows={2} value={profile.goals} onChange={(e) => setProfile({ ...profile, goals: e.target.value })} /></div>
          </div>
          <button onClick={() => toast.success('Business profile saved')} className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700">Save business profile</button>
        </div>
      )}

      {/* 5. STRATEGY TAB */}
      {tab === 'strategy' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Strategy workspace</h3>
                <p className="text-xs text-slate-500">Builds SWOT, positioning, growth opportunities, risks, and a 30/60/90-day roadmap from your CRM data.</p>
              </div>
              <button onClick={handleGenStrategy} disabled={stratBusy} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-amber-700 disabled:opacity-50">
                {stratBusy ? <Spinner className="h-3.5 w-3.5" /> : <Icons.Sparkles className="h-3.5 w-3.5" />}
                Generate strategy
              </button>
            </div>
            {strategies.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {strategies.map((s, idx) => (
                  <button
                    key={s.id}
                    onClick={() => setActiveStratIdx(idx)}
                    className={`rounded-lg border px-3 py-1 text-xs font-semibold ${
                      activeStratIdx === idx ? 'border-amber-400 bg-amber-50 text-amber-800' : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {new Date(s.generatedAt).toLocaleDateString()} · {s.status}
                  </button>
                ))}
              </div>
            )}
          </div>

          {!activeStrategy ? (
            <Empty title="No strategy generated yet" hint="Click Generate strategy to build a SWOT & 30/60/90-day roadmap from your live CRM numbers." />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-5 py-3 shadow-sm">
                <span className="text-xs font-semibold text-slate-500">
                  <span className="mr-2 rounded bg-amber-100 px-2 py-0.5 font-bold text-amber-700">{activeStrategy.status}</span>
                  Generated by {activeStrategy.by}
                </span>
                <div className="flex gap-2">
                  <button onClick={() => setStrategies((s) => s.filter((_, i) => i !== activeStratIdx))} className="btn-secondary btn-sm rounded-xl text-rose-600">Delete</button>
                  <button
                    onClick={() => setStrategies((s) => s.map((x, i) => (i === activeStratIdx ? { ...x, status: 'APPROVED' } : x)))}
                    className="rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    Approve strategy
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <h4 className="mb-2 text-sm font-bold text-slate-900">Business summary</h4>
                <p className="text-xs leading-relaxed text-slate-700">{activeStrategy.data.businessSummary}</p>
                {activeStrategy.data.positioning && (
                  <p className="mt-2 text-xs text-slate-600"><b>Positioning:</b> {activeStrategy.data.positioning}</p>
                )}
              </div>

              {activeStrategy.data.swot && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {(['strengths', 'weaknesses', 'opportunities', 'threats'] as const).map((k) => (
                    <div key={k} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
                      <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{k}</h4>
                      <ul className="list-disc space-y-1 pl-4 text-xs text-slate-700">
                        {(activeStrategy.data.swot[k] || []).map((item: string, idx: number) => <li key={idx}>{item}</li>)}
                      </ul>
                    </div>
                  ))}
                </div>
              )}

              {activeStrategy.data.roadmap && (
                <div className="grid gap-4 lg:grid-cols-3">
                  {[
                    { key: 'days30', title: '30-Day Plan' },
                    { key: 'days60', title: '60-Day Plan' },
                    { key: 'days90', title: '90-Day Plan' },
                  ].map((col) => (
                    <div key={col.key} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
                      <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-amber-700">{col.title}</h4>
                      <div className="space-y-2">
                        {(activeStrategy.data.roadmap[col.key] || []).map((r: any, idx: number) => (
                          <div key={idx} className="rounded-xl bg-slate-50 p-3 text-xs">
                            <p className="font-semibold text-slate-900">{r.action}</p>
                            <p className="mt-1 text-[11px] text-slate-500">{r.ownerRole} · {r.priority} · KPI: {r.kpi}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 6. INSIGHTS TAB */}
      {tab === 'insights' && (!ov ? <Loading /> : (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">Insights</h3>
            <div className="flex flex-wrap gap-1.5">
              {['all', 'acquisition', 'operations', 'revenue'].map((c) => (
                <button
                  key={c}
                  onClick={() => setInsightFilter(c)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold capitalize ${
                    insightFilter === c ? 'bg-amber-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {ov.insights
              .filter((x: any) => insightFilter === 'all' || x.category === insightFilter)
              .map((ins: any, i: number) => (
                <div key={i} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{ins.title}</span>
                    <span className="rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">{ins.category}</span>
                    <span className="rounded bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-600">{ins.impact} impact</span>
                    <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">{ins.confidence} confidence</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600"><b>Evidence:</b> {ins.evidence}</p>
                  <p className="mt-0.5 text-xs text-slate-600"><b>Next step:</b> {ins.nextStep}</p>
                </div>
              ))}
          </div>
        </div>
      ))}

      {/* 7. RECOMMENDATIONS TAB */}
      {tab === 'recommendations' && (!ov ? <Loading /> : (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">Recommendations &amp; tasks</h3>
            <div className="flex gap-1.5">
              {(['open', 'accepted', 'rejected', 'all'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setRecFilter(f)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold capitalize ${
                    recFilter === f ? 'bg-amber-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-3">
            {ov.recommendations
              .filter((r: any) => recFilter === 'all' || (recStatuses[r.id] || 'open') === recFilter)
              .map((rec: any) => {
                const st = recStatuses[rec.id] || 'open';
                return (
                  <div key={rec.id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{rec.title}</span>
                      <span className="rounded bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-600">{rec.priority}</span>
                      <span className="rounded bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 uppercase">{st}</span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600"><b>Why:</b> {rec.why}</p>
                    <p className="mt-0.5 text-xs text-slate-600"><b>Action:</b> {rec.action}</p>
                    <p className="mt-1 text-[11px] text-slate-400">Success metric: {rec.metric}</p>
                    {st === 'open' && (
                      <div className="mt-3 flex gap-2">
                        <button onClick={() => setRecStatuses((s) => ({ ...s, [rec.id]: 'accepted' }))} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700">Approve &amp; accept</button>
                        <button onClick={() => setRecStatuses((s) => ({ ...s, [rec.id]: 'rejected' }))} className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50">Reject</button>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      ))}

      {/* 8. REPORTS TAB */}
      {tab === 'reports' && (!ov ? <Loading /> : (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-bold text-slate-900">Reports</h3>
            <div className="flex flex-wrap gap-2">
              {(['daily', 'weekly', 'monthly'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    setReportMode(m);
                    const days = m === 'daily' ? 1 : m === 'weekly' ? 7 : 30;
                    pickOvDays(days);
                  }}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold capitalize ${
                    reportMode === m ? 'bg-amber-600 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Run {m} pulse
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-900 capitalize">{reportMode} pulse: {ov.from} to {ov.to}</h4>
              <div className="flex gap-2">
                <button onClick={() => window.print()} className="btn-secondary btn-sm rounded-xl"><Icons.Download className="h-3.5 w-3.5" /> Download</button>
                <button onClick={copyWhatsAppReport} className="btn-secondary btn-sm rounded-xl"><Icons.Copy className="h-3.5 w-3.5" /> Copy WhatsApp text</button>
              </div>
            </div>
            <table className="w-full text-xs">
              <thead className="border-b border-slate-100 text-left font-semibold text-slate-500">
                <tr><th className="py-2">Metric</th><th className="py-2">Value</th><th className="py-2">Previous</th><th className="py-2">Change</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[
                  ['New enquiries', ov.pulse.newEnquiries, ov.prevPulse.newEnquiries, ov.deltas.newEnquiries],
                  ['Qualified lead rate', `${ov.pulse.qualifiedRate}%`, `${ov.prevPulse.qualifiedRate}%`, ov.deltas.qualifiedRate],
                  ['Enrolment rate', `${ov.pulse.enrolmentRate}%`, `${ov.prevPulse.enrolmentRate}%`, ov.deltas.enrolmentRate],
                  ['Fees collected', money(ov.pulse.feesCollected), money(ov.prevPulse.feesCollected), ov.deltas.feesCollected],
                  ['Fees billed', money(ov.pulse.feesBilled), money(ov.prevPulse.feesBilled), ov.deltas.feesBilled],
                ].map(([label, val, prev, d]) => (
                  <tr key={String(label)}>
                    <td className="py-2.5 font-semibold text-slate-800">{label}</td>
                    <td className="py-2.5">{val}</td>
                    <td className="py-2.5 text-slate-500">{prev}</td>
                    <td className="py-2.5">{fmtDelta(d as number) || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {/* 9. SETTINGS TAB */}
      {tab === 'settings' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Schedules (IST)</h3>
            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              <label className="flex items-center gap-2"><input type="checkbox" checked={sched.dailyEnabled} onChange={(e) => setSched({ ...sched, dailyEnabled: e.target.checked })} /> Daily pulse at <input type="time" className="input !w-auto" value={sched.dailyTime} onChange={(e) => setSched({ ...sched, dailyTime: e.target.value })} /></label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={sched.weeklyEnabled} onChange={(e) => setSched({ ...sched, weeklyEnabled: e.target.checked })} /> Weekly on <input type="time" className="input !w-auto" value={sched.weeklyTime} onChange={(e) => setSched({ ...sched, weeklyTime: e.target.value })} /></label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={sched.monthlyEnabled} onChange={(e) => setSched({ ...sched, monthlyEnabled: e.target.checked })} /> Monthly on 1st at <input type="time" className="input !w-auto" value={sched.monthlyTime} onChange={(e) => setSched({ ...sched, monthlyTime: e.target.value })} /></label>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Quiet hours (IST)</h3>
              <label className="flex flex-wrap items-center gap-2 text-xs">
                <input type="checkbox" checked={sched.quietEnabled} onChange={(e) => setSched({ ...sched, quietEnabled: e.target.checked })} />
                No messages from <input type="time" className="input !w-auto" value={sched.quietFrom} onChange={(e) => setSched({ ...sched, quietFrom: e.target.value })} /> to <input type="time" className="input !w-auto" value={sched.quietTo} onChange={(e) => setSched({ ...sched, quietTo: e.target.value })} />
              </label>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-2 text-xs">
              <h3 className="text-sm font-bold text-slate-900">Alert thresholds</h3>
              <p className="flex flex-wrap items-center gap-2">Alert when <input type="number" className="input !w-16" value={sched.noRemarkThreshold} onChange={(e) => setSched({ ...sched, noRemarkThreshold: Number(e.target.value) })} /> new leads have no remark after <input type="number" className="input !w-16" value={sched.noRemarkMins} onChange={(e) => setSched({ ...sched, noRemarkMins: Number(e.target.value) })} /> mins</p>
              <p className="flex flex-wrap items-center gap-2">Alert when leads drop <input type="number" className="input !w-16" value={sched.dropPct} onChange={(e) => setSched({ ...sched, dropPct: Number(e.target.value) })} /> % below 7-day average</p>
            </div>
          </div>

          <button
            onClick={() => {
              localStorage.setItem('ai_strategist_settings', JSON.stringify(sched));
              toast.success('AI Strategist settings saved');
            }}
            className="rounded-xl bg-amber-600 px-5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
          >
            Save settings
          </button>
        </div>
      )}
    </div>
  );
};

export default AiStrategistView;
