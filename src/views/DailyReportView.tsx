import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Avatar, Drawer, Empty, ErrorBox, Field, Loading, Modal, Spinner, toast } from '../components/ui';
import { PromptEditor } from '../components/PromptEditor';
import { Icons } from '../components/Icons';
import { fmtDate, timeAgo, todayStr, addDaysStr } from '../lib/format';
import type { ActivityItem } from '../types';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHARE_COLORS = ['#3b82f6', '#f97316', '#22c55e', '#a855f7', '#ec4899', '#14b8a6', '#eab308', '#6366f1', '#ef4444', '#06b6d4'];

const MiniDonut: React.FC<{
  title: string;
  items: { label: string; value: number; display?: string }[];
  centerValue: string;
  centerSub: string;
}> = ({ title, items, centerValue, centerSub }) => {
  const nonZero = items.filter((i) => i.value > 0);
  const sum = Math.max(1, nonZero.reduce((s, x) => s + x.value, 0));
  const size = 128;
  const stroke = 24;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
      <h4 className="mb-4 text-[11px] font-bold uppercase tracking-wider text-slate-500">{title}</h4>
      {nonZero.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-10 text-xs italic text-slate-400">No data</div>
      ) : (
        <>
          <div className="relative mx-auto mb-5 flex items-center justify-center" style={{ width: size, height: size }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
              <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f1f5f9" strokeWidth={stroke} />
              {nonZero.map((item, idx) => {
                const len = (item.value / sum) * circ;
                const dashArray = `${len} ${circ - len}`;
                const dashOffset = -offset;
                offset += len;
                return (
                  <circle
                    key={item.label}
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    fill="none"
                    stroke={SHARE_COLORS[idx % SHARE_COLORS.length]}
                    strokeWidth={stroke}
                    strokeDasharray={dashArray}
                    strokeDashoffset={dashOffset}
                  >
                    <title>{`${item.label}: ${item.display ?? item.value}`}</title>
                  </circle>
                );
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
              <span className="max-w-full truncate text-xs font-extrabold text-slate-900">{centerValue}</span>
              <span className="text-[10px] text-slate-400">{centerSub}</span>
            </div>
          </div>
          <div className="space-y-1.5">
            {nonZero.map((item, idx) => {
              const pct = ((item.value / sum) * 100).toFixed(1);
              return (
                <div key={item.label} className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex min-w-0 items-center gap-2 text-slate-700">
                    <span className="h-2 w-2 shrink-0 rounded-sm" style={{ backgroundColor: SHARE_COLORS[idx % SHARE_COLORS.length] }} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="shrink-0 font-semibold text-slate-800">
                    {item.display ?? item.value.toLocaleString()} <span className="font-normal text-slate-400">({pct}%)</span>
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

const GroupedBarChart: React.FC<{
  rows: { rep: string; newLeads: number; remarks: number; dealsCount: number }[];
}> = ({ rows }) => {
  if (rows.length === 0) return <div className="py-12 text-center text-xs text-slate-400">No data for this period</div>;
  const maxVal = Math.max(4, ...rows.flatMap((r) => [r.newLeads, r.remarks, r.dealsCount]));
  const stepCount = 4;
  const chartH = 220;
  const barW = 14;
  const gap = 4;
  const groupW = barW * 3 + gap * 2 + 28;
  const svgW = Math.max(640, rows.length * groupW + 60);

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto pb-2">
        <svg viewBox={`0 0 ${svgW} ${chartH + 46}`} className="h-[270px] w-full min-w-[600px]">
          {/* Horizontal gridlines */}
          {Array.from({ length: stepCount + 1 }, (_, i) => {
            const val = Math.round((maxVal / stepCount) * (stepCount - i));
            const y = 18 + (i / stepCount) * (chartH - 18);
            return (
              <g key={i}>
                <line x1={42} x2={svgW - 12} y1={y} y2={y} stroke="#f1f5f9" strokeWidth={1} />
                <text x={34} y={y + 3} textAnchor="end" fontSize="10" fill="#94a3b8">{val}</text>
              </g>
            );
          })}
          {/* Grouped bars */}
          {rows.map((r, idx) => {
            const gx = 56 + idx * groupW;
            const bars = [
              { v: r.newLeads, color: '#3b82f6' },
              { v: r.remarks, color: '#f97316' },
              { v: r.dealsCount, color: '#22c55e' },
            ];
            return (
              <g key={r.rep}>
                {bars.map((b, bi) => {
                  const bh = Math.max(b.v > 0 ? 3 : 0, (b.v / maxVal) * (chartH - 18));
                  const bx = gx + bi * (barW + gap);
                  const by = chartH - bh;
                  return (
                    <g key={bi}>
                      <rect x={bx} y={by} width={barW} height={bh} rx={3} fill={b.color} />
                      {b.v > 0 && (
                        <text x={bx + barW / 2} y={by - 4} textAnchor="middle" fontSize="9" fontWeight="600" fill="#475569">
                          {b.v}
                        </text>
                      )}
                    </g>
                  );
                })}
                <text x={gx + (barW * 3 + gap * 2) / 2} y={chartH + 18} textAnchor="middle" fontSize="10" fill="#64748b">
                  {r.rep.length > 10 ? r.rep.slice(0, 9) + '…' : r.rep}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-5 border-t border-slate-100 pt-3 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#3b82f6]" />New Leads</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#f97316]" />Remarks</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#22c55e]" />Fees Updated</span>
      </div>
    </div>
  );
};

export const DailyReportView: React.FC = () => {
  const { settings, isAdmin, money } = useApp();
  const now = new Date();
  const [tab, setTab] = useState<'daily' | 'monthly' | 'ai'>('daily');
  const [date, setDate] = useState(todayStr());
  const [mYear, setMYear] = useState(now.getFullYear());
  const [mMonth, setMMonth] = useState(now.getMonth() + 1);
  const [selectedRep, setSelectedRep] = useState('');
  const [data, setData] = useState<any>(null);
  const [mData, setMData] = useState<any>(null);
  const [error, setError] = useState('');
  const [drill, setDrill] = useState<string | null>(null);
  const [target, setTarget] = useState<any>(null);
  const [ai, setAi] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiSubTab, setAiSubTab] = useState<'weekly' | 'monthly'>('weekly');
  const [aiPeriodData, setAiPeriodData] = useState<any>(null);
  const [aiPeriodBusy, setAiPeriodBusy] = useState(false);
  const [expandedRep, setExpandedRep] = useState<Record<string, boolean>>({});

  const monthKey = `${mYear}-${String(mMonth).padStart(2, '0')}`;

  const loadDaily = useCallback(() => {
    api.dailyReport(date)
      .then((r) => { setData(r); setError(''); })
      .catch((e) => setError(e.message));
  }, [date]);

  const loadMonthly = useCallback(() => {
    api.monthlyReport(monthKey)
      .then((r) => { setMData(r); setError(''); })
      .catch((e) => setError(e.message));
  }, [monthKey]);

  const loadAiPeriod = useCallback((generateAi = false) => {
    setAiPeriodBusy(true);
    api.aiPeriodReport(aiSubTab, undefined, date, generateAi)
      .then((r) => setAiPeriodData(r))
      .catch((e) => toast.error(e.message))
      .finally(() => setAiPeriodBusy(false));
  }, [aiSubTab, date]);

  useEffect(() => { if (tab === 'daily') loadDaily(); }, [tab, loadDaily]);
  useEffect(() => { if (tab === 'ai') { loadDaily(); loadAiPeriod(false); } }, [tab, loadDaily, loadAiPeriod]);
  useEffect(() => { if (tab === 'monthly') loadMonthly(); }, [tab, loadMonthly]);
  useEffect(() => { setAi(''); }, [date]);

  const commentary = async () => {
    setAiBusy(true);
    try {
      setAi((await api.aiCommentary(addDaysStr(date, -6), date)).commentary);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setAiBusy(false);
    }
  };

  const R = settings.labels.rep;
  const L = settings.labels;
  const sym = settings.brand.currencySymbol || '';

  const dailyRows: any[] = useMemo(() => {
    const all = data?.rows || [];
    return selectedRep ? all.filter((r: any) => r.rep === selectedRep) : all;
  }, [data?.rows, selectedRep]);

  const dailyTotals = useMemo(() => {
    return dailyRows.reduce(
      (acc, r) => ({
        reps: acc.reps + 1,
        newLeads: acc.newLeads + (r.newLeads || 0),
        remarks: acc.remarks + (r.remarks || 0),
        remindersSet: acc.remindersSet + (r.remindersSet || 0),
        billed: acc.billed + (r.revenueUpdates || 0),
      }),
      { reps: 0, newLeads: 0, remarks: 0, remindersSet: 0, billed: 0 }
    );
  }, [dailyRows]);

  const monthlyRows: any[] = useMemo(() => {
    const all = mData?.rows || [];
    return selectedRep ? all.filter((r: any) => r.rep === selectedRep) : all;
  }, [mData?.rows, selectedRep]);

  const monthlyTotals = useMemo(() => {
    return monthlyRows.reduce(
      (acc, r) => ({
        reps: acc.reps + 1,
        newLeads: acc.newLeads + (r.newLeads || 0),
        remarks: acc.remarks + (r.remarks || 0),
        billed: acc.billed + (r.billed || 0),
        paid: acc.paid + (r.paid || 0),
      }),
      { reps: 0, newLeads: 0, remarks: 0, billed: 0, paid: 0 }
    );
  }, [monthlyRows]);

  if (error) return <ErrorBox message={error} onRetry={tab === 'monthly' ? loadMonthly : loadDaily} />;

  const dailyKpis = [
    { value: dailyTotals.reps, unit: `${R}s`, label: 'Users Report', icon: <Icons.Members className="h-4 w-4 text-white" />, bg: 'bg-brand-600', subIcon: <Icons.BarChart3 className="h-3.5 w-3.5 text-brand-500" /> },
    { value: dailyTotals.newLeads, unit: L.leads, label: `New ${L.leads}`, icon: <Icons.User className="h-4 w-4 text-white" />, bg: 'bg-rose-500', subIcon: <Icons.Plus className="h-3.5 w-3.5 text-rose-400" /> },
    { value: dailyTotals.remarks, unit: 'Remarks', label: 'Remarks Today', icon: <Icons.Star className="h-4 w-4 text-white" />, bg: 'bg-amber-400', subIcon: <Icons.MessageSquare className="h-3.5 w-3.5 text-amber-400" /> },
    { value: dailyTotals.remindersSet, unit: 'Reminder', label: 'Reminder Today', icon: <Icons.Bell className="h-4 w-4 text-white" />, bg: 'bg-purple-500', subIcon: <Icons.Clock className="h-3.5 w-3.5 text-purple-400" /> },
    { value: dailyTotals.billed, unit: 'Billed', label: 'Fees Billed Today', icon: <Icons.IndianRupee className="h-4 w-4 text-white" />, bg: 'bg-cyan-500', subIcon: <Icons.Layers className="h-3.5 w-3.5 text-cyan-500" /> },
    { value: 0, unit: 'Paid', label: 'Fees Paid Today', icon: <Icons.DollarSign className="h-4 w-4 text-white" />, bg: 'bg-emerald-500', subIcon: <Icons.CheckCircle className="h-3.5 w-3.5 text-emerald-500" /> },
  ];

  const monthlyKpis = [
    { value: monthlyTotals.reps, unit: `${R}s`, label: 'Total Active', icon: <Icons.Members className="h-4 w-4 text-white" />, bg: 'bg-brand-600' },
    { value: monthlyTotals.newLeads, unit: L.leads, label: `New ${L.leads}`, icon: <Icons.User className="h-4 w-4 text-white" />, bg: 'bg-rose-500' },
    { value: monthlyTotals.remarks, unit: 'Remarks', label: 'Total Remarks', icon: <Icons.Star className="h-4 w-4 text-white" />, bg: 'bg-amber-400' },
    { value: money(monthlyTotals.billed), unit: 'Billed', label: 'Fees Billed', icon: <Icons.IndianRupee className="h-4 w-4 text-white" />, bg: 'bg-cyan-500' },
    { value: money(monthlyTotals.paid), unit: 'Paid', label: 'Fees Paid', icon: <Icons.DollarSign className="h-4 w-4 text-white" />, bg: 'bg-emerald-500' },
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            {tab === 'monthly' ? 'Monthly Report' : 'Daily Report'}
          </h1>
          <p className="mt-0.5 text-xs font-medium text-slate-400">
            Overview of {tab === 'monthly' ? 'monthly' : 'daily'} {R.toLowerCase()} activity, remarks, billed &amp; collections
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white p-1 shadow-sm">
            <button
              onClick={() => setTab('daily')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === 'daily' ? 'bg-amber-50 text-amber-700 shadow-xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Daily
            </button>
            <button
              onClick={() => setTab('monthly')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === 'monthly' ? 'bg-amber-50 text-amber-700 shadow-xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Monthly
            </button>
            {isAdmin && (
              <button
                onClick={() => setTab('ai')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  tab === 'ai' ? 'bg-amber-50 text-amber-700 shadow-xs' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icons.Sparkles className="h-3.5 w-3.5 text-purple-500" />
                <span>AI Report</span>
              </button>
            )}
          </div>

          {tab === 'monthly' ? (
            <>
              <select
                value={mMonth}
                onChange={(e) => setMMonth(Number(e.target.value))}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm focus:border-brand-500 focus:outline-none"
              >
                {MONTHS.map((m, idx) => (
                  <option key={m} value={idx + 1}>{m}</option>
                ))}
              </select>
              <select
                value={mYear}
                onChange={(e) => setMYear(Number(e.target.value))}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm focus:border-brand-500 focus:outline-none"
              >
                {[0, 1, 2, 3].map((i) => {
                  const y = now.getFullYear() - i;
                  return <option key={y} value={y}>{y}</option>;
                })}
              </select>
              <button
                onClick={loadMonthly}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
              >
                <Icons.RefreshCcw className="h-3.5 w-3.5" />
                <span>Refresh</span>
              </button>
            </>
          ) : (
            <>
              {isAdmin && data?.rows && (
                <div className="relative flex items-center">
                  <Icons.User className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={selectedRep}
                    onChange={(e) => setSelectedRep(e.target.value)}
                    className="appearance-none rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-8 text-xs font-semibold text-slate-700 shadow-sm focus:border-brand-500 focus:outline-none"
                  >
                    <option value="">All {R}s ({data.rows.length})</option>
                    {data.rows.map((r: any) => (
                      <option key={r.rep} value={r.rep}>{r.rep}</option>
                    ))}
                  </select>
                  <Icons.ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-slate-400" />
                </div>
              )}
              <div className="relative flex items-center rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-sm">
                <Icons.Calendar className="mr-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="date"
                  value={date}
                  max={todayStr()}
                  onChange={(e) => e.target.value && setDate(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Body */}
      {tab === 'ai' ? (
        <div className="space-y-4">
          {/* Weekly / Monthly AI Report Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button
                  onClick={() => setAiSubTab('weekly')}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                    aiSubTab === 'weekly' ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Weekly AI Report
                </button>
                <button
                  onClick={() => setAiSubTab('monthly')}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                    aiSubTab === 'monthly' ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Monthly AI Report
                </button>
              </div>
              {aiPeriodData && (
                <span className="text-xs font-medium text-slate-400">
                  {fmtDate(aiPeriodData.from)} – {fmtDate(aiPeriodData.to)}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => window.print()}
                className="btn-secondary btn-sm rounded-xl"
              >
                <Icons.Printer className="h-3.5 w-3.5" /> Print / PDF
              </button>
              <button
                onClick={() => loadAiPeriod(true)}
                disabled={aiPeriodBusy}
                className="btn-primary btn-sm rounded-xl"
              >
                {aiPeriodBusy ? <Spinner className="h-3.5 w-3.5" /> : <Icons.Sparkles className="h-3.5 w-3.5" />}
                Generate AI Insights
              </button>
            </div>
          </div>

          {/* Per-Counsellor AI Report Cards */}
          {aiPeriodBusy && !aiPeriodData ? (
            <Loading />
          ) : (aiPeriodData?.reports || []).length === 0 ? (
            <Empty title={`No ${R.toLowerCase()} reports yet`} />
          ) : (
            <div className="space-y-4">
              {(aiPeriodData?.reports || [])
                .filter((rep: any) => !selectedRep || rep.counsellor === selectedRep)
                .map((rep: any) => {
                  const m = rep.metrics;
                  const openExp = !!expandedRep[rep._id];
                  return (
                    <div key={rep._id} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                        <div className="flex items-center gap-3">
                          <Avatar name={rep.counsellor} size={40} />
                          <div>
                            <h3 className="text-sm font-bold text-slate-900">{rep.counsellor}</h3>
                            <p className="text-xs text-slate-400">
                              {aiSubTab === 'weekly' ? 'Weekly' : 'Monthly'} AI Report · {fmtDate(rep.periodStart)} – {fmtDate(rep.periodEnd)}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2 text-xs">
                          <span className="rounded-full bg-blue-50 px-3 py-1 font-semibold text-blue-700">New: {m.newLeads}</span>
                          <span className="rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-700">{L.purchased}: {m.enrolled}</span>
                          <span className="rounded-full bg-amber-50 px-3 py-1 font-semibold text-amber-700">Uncontacted: {m.noContactCount} ({m.notContactedPct}%)</span>
                          <span className="rounded-full bg-indigo-50 px-3 py-1 font-semibold text-indigo-700">
                            Billed: {money(m.thisFees.totalBilled)}
                            {m.billedPct !== null && <span className="ml-1 opacity-75">({m.billedPct >= 0 ? '+' : ''}{m.billedPct}%)</span>}
                          </span>
                          <span className="rounded-full bg-teal-50 px-3 py-1 font-semibold text-teal-700">
                            Paid: {money(m.thisFees.totalPaid)}
                            {m.paidPct !== null && <span className="ml-1 opacity-75">({m.paidPct >= 0 ? '+' : ''}{m.paidPct}%)</span>}
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 grid gap-3 md:grid-cols-2">
                        <div className="rounded-xl bg-slate-50 p-3.5">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">AI Summary</p>
                          <p className="mt-1 text-xs leading-relaxed text-slate-700">{rep.aiSummary}</p>
                        </div>
                        <div className="rounded-xl bg-purple-50/70 p-3.5">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-purple-600">Likely to Confirm</p>
                          <p className="mt-1 text-xs leading-relaxed text-slate-700">{rep.likelyToConfirm}</p>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-xs text-slate-500">
                          Upcoming installments: <b>{m.upcomingPayments.count}</b> ({money(m.upcomingPayments.totalAmount)})
                        </span>
                        <button
                          onClick={() => setExpandedRep((p) => ({ ...p, [rep._id]: !openExp }))}
                          className="text-xs font-semibold text-brand-600 hover:underline"
                        >
                          {openExp ? 'Hide details ▲' : 'View hot leads & installments ▼'}
                        </button>
                      </div>

                      {openExp && (
                        <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 md:grid-cols-3">
                          <div className="rounded-xl border border-slate-100 p-3">
                            <p className="mb-2 text-xs font-bold text-rose-600">Hot Not {L.purchased} ({rep.hotNotEnrolled.length})</p>
                            {rep.hotNotEnrolled.length === 0 ? <p className="text-xs text-slate-400">None</p> : (
                              <ul className="space-y-1.5 text-xs">
                                {rep.hotNotEnrolled.map((h: any, idx: number) => (
                                  <li key={idx} className="rounded bg-slate-50 p-2">
                                    <p className="font-semibold text-slate-800">{h.userName} · {h.course}</p>
                                    <p className="truncate text-[11px] text-slate-500">{h.lastRemark}</p>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                          <div className="rounded-xl border border-slate-100 p-3">
                            <p className="mb-2 text-xs font-bold text-blue-600">Responded After Follow-Up ({rep.respondedAfterFollowUp.length})</p>
                            {rep.respondedAfterFollowUp.length === 0 ? <p className="text-xs text-slate-400">None</p> : (
                              <ul className="space-y-1.5 text-xs">
                                {rep.respondedAfterFollowUp.map((h: any, idx: number) => (
                                  <li key={idx} className="rounded bg-slate-50 p-2">
                                    <p className="font-semibold text-slate-800">{h.userName}</p>
                                    <p className="text-[11px] text-slate-500">{h.course} · {h.status}</p>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                          <div className="rounded-xl border border-slate-100 p-3">
                            <p className="mb-2 text-xs font-bold text-amber-600">Upcoming Installments ({rep.upcomingInstallments.length})</p>
                            {rep.upcomingInstallments.length === 0 ? <p className="text-xs text-slate-400">None</p> : (
                              <ul className="space-y-1.5 text-xs">
                                {rep.upcomingInstallments.map((inst: any, idx: number) => (
                                  <li key={idx} className="flex items-center justify-between rounded bg-slate-50 p-2">
                                    <div className="min-w-0">
                                      <p className="truncate font-semibold text-slate-800">{inst.userName}</p>
                                      <p className="text-[11px] text-slate-500">{fmtDate(inst.dueDate)}</p>
                                    </div>
                                    <span className="font-bold text-slate-900">{money(inst.amount)}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          )}

          {/* Team AI Commentary */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">AI Team Commentary (last 7 days)</h3>
                <p className="text-xs text-slate-400">Get a written read-out of team performance, risks and who needs a nudge.</p>
              </div>
              <button className="btn-primary btn-sm rounded-xl" onClick={commentary} disabled={aiBusy}>
                {aiBusy ? <Spinner className="h-3.5 w-3.5" /> : <Icons.Sparkles className="h-3.5 w-3.5" />}
                Generate
              </button>
            </div>
            {ai && <p className="mb-4 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">{ai}</p>}
            {isAdmin && <PromptEditor keys={['dailyReport']} title="Daily report prompt" />}
          </div>
        </div>
      ) : tab === 'monthly' ? (
        !mData ? <Loading /> : (
          <div className="space-y-4">
            {/* 5 KPI Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
              {monthlyKpis.map((k) => (
                <div key={k.label} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
                  <span className={`flex h-9 w-9 items-center justify-center rounded-xl shadow-xs ${k.bg}`}>{k.icon}</span>
                  <div className="mt-3 flex items-baseline gap-1.5">
                    <span className="truncate text-2xl font-extrabold tracking-tight text-slate-900">{k.value}</span>
                    <span className="truncate text-xs font-medium text-slate-400">{k.unit}</span>
                  </div>
                  <p className="mt-1 truncate text-xs font-medium text-slate-500">{k.label}</p>
                </div>
              ))}
            </div>

            {/* View Rep Filter */}
            {isAdmin && (
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">View {R}</span>
                <select
                  value={selectedRep}
                  onChange={(e) => setSelectedRep(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm focus:border-brand-500 focus:outline-none"
                >
                  <option value="">All {R}s</option>
                  {(mData.rows || []).map((r: any) => (
                    <option key={r.rep} value={r.rep}>{r.rep}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Grouped Performance Bar Chart */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <h3 className="mb-4 text-xs font-bold uppercase tracking-wider text-slate-500">
                {R} Performance — {MONTHS[mMonth - 1]} {mYear}
              </h3>
              <GroupedBarChart
                rows={monthlyRows.map((r) => ({
                  rep: r.rep,
                  newLeads: r.newLeads || 0,
                  remarks: r.remarks || 0,
                  dealsCount: r.deals || 0,
                }))}
              />
            </div>

            {/* 4 Share Donuts */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MiniDonut
                title={`New ${L.leads} Share`}
                centerValue={monthlyTotals.newLeads.toLocaleString()}
                centerSub="total"
                items={monthlyRows.map((r) => ({ label: r.rep, value: r.newLeads || 0 }))}
              />
              <MiniDonut
                title="Remarks Share"
                centerValue={monthlyTotals.remarks.toLocaleString()}
                centerSub="total"
                items={monthlyRows.map((r) => ({ label: r.rep, value: r.remarks || 0 }))}
              />
              <MiniDonut
                title="Fees Billed Share"
                centerValue={money(monthlyTotals.billed)}
                centerSub="total"
                items={monthlyRows.map((r) => ({ label: r.rep, value: r.billed || 0, display: money(r.billed || 0) }))}
              />
              <MiniDonut
                title="Fees Paid Share"
                centerValue={money(monthlyTotals.paid)}
                centerSub="total"
                items={monthlyRows.map((r) => ({ label: r.rep, value: r.paid || 0, display: money(r.paid || 0) }))}
              />
            </div>

            {/* 3 Enrolled Donuts */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <MiniDonut
                title={`${L.purchased} by Lead Source`}
                centerValue={(mData.enrolledBySource || []).reduce((s: number, x: any) => s + x.value, 0).toLocaleString()}
                centerSub={L.purchased.toLowerCase()}
                items={mData.enrolledBySource || []}
              />
              <MiniDonut
                title={`${L.purchased} by ${L.product}`}
                centerValue={(mData.enrolledByProduct || []).reduce((s: number, x: any) => s + x.value, 0).toLocaleString()}
                centerSub={L.purchased.toLowerCase()}
                items={mData.enrolledByProduct || []}
              />
              <MiniDonut
                title={`${L.purchased} from Qualified vs Responded`}
                centerValue={(mData.enrolledQualifiedVsResponded || []).reduce((s: number, x: any) => s + x.value, 0).toLocaleString()}
                centerSub={L.purchased.toLowerCase()}
                items={mData.enrolledQualifiedVsResponded || []}
              />
            </div>

            {/* Monthly Summary Table */}
            <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Monthly Summary Table</h3>
                {isAdmin && <span className="text-xs italic text-slate-400">Click target cell to edit</span>}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/60 text-left font-bold uppercase tracking-wider text-slate-400">
                      <th className="px-5 py-3">{R}</th>
                      <th className="px-4 py-3 text-center">New {L.leads}</th>
                      <th className="px-4 py-3 text-center">Remarks</th>
                      <th className="px-4 py-3 text-right">Monthly Billed</th>
                      <th className="px-4 py-3 text-right">Amount Paid</th>
                      <th className="px-4 py-3 text-right">Target</th>
                      <th className="px-5 py-3 text-right">Achievement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {monthlyRows.map((r) => {
                      const revTarget = r.target?.revenue || 0;
                      const pct = revTarget > 0 ? Math.round((r.billed / revTarget) * 100) : null;
                      const barColor = pct === null ? '' : pct >= 60 ? 'bg-amber-500' : 'bg-rose-500';
                      return (
                        <tr key={r.rep} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3.5 font-semibold text-slate-900">{r.rep}</td>
                          <td className="px-4 py-3.5 text-center">
                            <span className="inline-block min-w-[28px] rounded-full bg-blue-50 px-2.5 py-0.5 font-bold text-blue-600">{r.newLeads}</span>
                          </td>
                          <td className="px-4 py-3.5 text-center">
                            <span className="inline-block min-w-[28px] rounded-full bg-amber-50 px-2.5 py-0.5 font-bold text-amber-600">{r.remarks}</span>
                          </td>
                          <td className="px-4 py-3.5 text-right font-semibold text-indigo-700">{money(r.billed)}</td>
                          <td className="px-4 py-3.5 text-right font-semibold text-emerald-700">{money(r.paid)}</td>
                          <td
                            onClick={() => isAdmin && setTarget(r)}
                            className={`px-4 py-3.5 text-right ${isAdmin ? 'cursor-pointer hover:text-brand-700' : ''}`}
                          >
                            <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                              {revTarget > 0 ? money(revTarget) : <span className="italic text-slate-400">Set target</span>}
                              {isAdmin && <Icons.Edit className="h-3 w-3 text-slate-400" />}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            {pct !== null ? (
                              <div className="inline-flex items-center gap-2">
                                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                                  <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.min(100, pct)}%` }} />
                                </div>
                                <span className="w-8 text-right font-bold text-rose-600">{pct}%</span>
                              </div>
                            ) : (
                              <span className="italic text-slate-400">No target</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      ) : !data ? (
        <Loading />
      ) : (
        <>
          {/* Daily 6 KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            {dailyKpis.map((k) => (
              <div key={k.label} className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl shadow-xs ${k.bg}`}>{k.icon}</span>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold tracking-tight text-slate-900">{k.value}</span>
                  <span className="truncate text-xs font-medium text-slate-400">{k.unit}</span>
                </div>
                <div className="mt-1 flex items-center justify-between">
                  <span className="truncate text-xs font-medium text-slate-500">{k.label}</span>
                  {k.subIcon}
                </div>
              </div>
            ))}
          </div>

          {/* Daily Snapshot Cards */}
          {dailyRows.length === 0 ? (
            <Empty title={`No ${R.toLowerCase()}s yet`} hint="Add team members in Employees." />
          ) : (
            <div className="space-y-3">
              {dailyRows.map((r: any) => (
                <div
                  key={r.rep}
                  onClick={() => setDrill(r.rep)}
                  className="flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-sm transition hover:border-brand-200 hover:shadow-md"
                >
                  <div className="flex items-center gap-3.5">
                    <Avatar name={r.rep} size={38} />
                    <div>
                      <p className="text-sm font-bold text-slate-900">{r.rep}</p>
                      <p className="text-xs text-slate-400">Daily Snapshot</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-blue-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-blue-600">
                      NEW: {r.newLeads || 0}
                    </span>
                    <span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-600">
                      REMARKS: {r.remarks || 0}
                    </span>
                    <span className="rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-indigo-600">
                      BILLED: {sym}{r.revenueUpdates || 0}
                    </span>
                    <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-emerald-600">
                      PAID: {sym}0
                    </span>
                    <span className="rounded-full bg-purple-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-purple-600">
                      REMINDERS: {r.remindersSet || 0} | DONE: {r.stageChanges || 0}
                    </span>
                    <span className="ml-1 flex h-7 w-7 items-center justify-center rounded-full bg-slate-50 text-slate-400">
                      <Icons.ChevronRight className="h-4 w-4" />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {drill && <DrillDrawer rep={drill} date={date} onClose={() => setDrill(null)} />}
      {target && (
        <TargetModal
          row={target}
          month={tab === 'monthly' ? monthKey : date.slice(0, 7)}
          onClose={() => setTarget(null)}
          onSaved={() => { setTarget(null); tab === 'monthly' ? loadMonthly() : loadDaily(); }}
        />
      )}
    </div>
  );
};

const DrillDrawer: React.FC<{ rep: string; date: string; onClose: () => void }> = ({ rep, date, onClose }) => {
  const { settings } = useApp();
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  useEffect(() => {
    api.dailyDrill(rep, date).then((r) => setItems(r.items)).catch(() => setItems([]));
  }, [rep, date]);
  const label = (a: ActivityItem) =>
    a.type === 'stage_change' || a.type === 'stage'
      ? `Stage → ${settings.stages.find((s) => s.key === a.to)?.label || a.to}`
      : a.type === 'remark'
        ? 'Remark'
        : a.type === 'message'
          ? 'Message'
          : a.type === 'assign'
            ? `Assigned → ${a.to}`
            : a.type;
  return (
    <Drawer onClose={onClose} width="max-w-xl">
      <div className="flex items-center justify-between border-b border-slate-100 p-5">
        <div>
          <h2 className="text-lg font-bold">{rep}</h2>
          <p className="text-xs text-slate-500">{fmtDate(date)}</p>
        </div>
        <button onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
          <Icons.X className="h-5 w-5" />
        </button>
      </div>
      <div className="p-5">
        {!items ? (
          <Loading />
        ) : items.length === 0 ? (
          <Empty title="No activity" hint="This person logged nothing on this day." />
        ) : (
          <ul className="space-y-3">
            {items.map((a) => (
              <li key={a._id} className="rounded-lg bg-slate-50 p-3 text-sm">
                <div className="flex justify-between">
                  <span className="font-semibold">{a.leadName || a.leadPhone || 'Lead'}</span>
                  <span className="text-xs text-slate-400">{timeAgo(a.at)}</span>
                </div>
                <p className="text-xs font-semibold text-brand-700">{label(a)}</p>
                {a.note && <p className="mt-1 text-slate-600">{a.note}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Drawer>
  );
};

const TargetModal: React.FC<{ row: any; month: string; onClose: () => void; onSaved: () => void }> = ({ row, month, onClose, onSaved }) => {
  const { settings } = useApp();
  const [t, setT] = useState({ leads: row.target?.leads || 0, wins: row.target?.wins || 0, revenue: row.target?.revenue || 0 });
  const save = async () => {
    try {
      await api.saveTarget({ user: row.rep, month, ...t });
      toast.success('Target saved');
      onSaved();
    } catch (e: any) {
      toast.error(e.message);
    }
  };
  return (
    <Modal
      title={`Monthly target — ${row.rep}`}
      onClose={onClose}
      size="sm"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={save}>Save</button>
        </>
      }
    >
      <p className="mb-3 text-xs text-slate-500">For {month}</p>
      <div className="space-y-3">
        <Field label={`${settings.labels.leads} to handle`}>
          <input type="number" className="input" value={t.leads} onChange={(e) => setT({ ...t, leads: Number(e.target.value) })} />
        </Field>
        <Field label={`${settings.labels.purchased} (wins)`}>
          <input type="number" className="input" value={t.wins} onChange={(e) => setT({ ...t, wins: Number(e.target.value) })} />
        </Field>
        <Field label={`Revenue (${settings.brand.currencySymbol})`}>
          <input type="number" className="input" value={t.revenue} onChange={(e) => setT({ ...t, revenue: Number(e.target.value) })} />
        </Field>
      </div>
    </Modal>
  );
};

export default DailyReportView;
