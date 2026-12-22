import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { NavContext } from '../App';
import { Icons } from '../components/Icons';
import { Empty, ErrorBox, Loading } from '../components/ui';
import { DateRangePicker, type DateRangeValue } from '../components/DateRangePicker';
import { normalizeDashboardLayout } from '../lib/dashboardLayout';

const DONUT_COLORS = ['#10b981', '#3b82f6', '#ef4444', '#a855f7', '#06b6d4', '#f59e0b', '#eab308', '#ec4899', '#6366f1', '#14b8a6'];

const DonutChart: React.FC<{ items: { label: string; value: number; color: string }[]; total: number; unitLabel: string }> = ({ items, total, unitLabel }) => {
  const size = 156;
  const stroke = 28;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const sum = Math.max(1, items.reduce((s, x) => s + x.value, 0));
  let offset = 0;

  return (
    <div className="relative flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f1f5f9" strokeWidth={stroke} />
        {items.map((item) => {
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
              stroke={item.color}
              strokeWidth={stroke}
              strokeDasharray={dashArray}
              strokeDashoffset={dashOffset}
            >
              <title>{`${item.label}: ${item.value}`}</title>
            </circle>
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xl font-extrabold tracking-tight text-slate-900">{total.toLocaleString()}</span>
        <span className="text-[10px] font-medium text-slate-400">Total {unitLabel}</span>
      </div>
    </div>
  );
};

export const Dashboard: React.FC = () => {
  const { settings, isAdmin } = useApp();
  const { go } = useContext(NavContext);
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'all' | 'reminders' | 'unassigned' | 'noRemarks' | 'won' | 'lost'>('all');
  const [dateRange, setDateRange] = useState<DateRangeValue>({ range: 'all', startDate: '', endDate: '' });
  const [counselor, setCounselor] = useState('');
  const [showInfo, setShowInfo] = useState(false);
  const [summaryLines, setSummaryLines] = useState<string[] | null>(null);

  const load = useCallback(() => {
    api.dashboard({ range: dateRange.range, startDate: dateRange.startDate, endDate: dateRange.endDate, counselor, tab }).then(setD).catch((e) => setError(e.message));
  }, [dateRange, counselor, tab]);

  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  const L = settings.labels;
  const temps = settings.temperatures;
  const firstTemp = temps[0];
  const secondTemp = temps[1];
  const layout = useMemo(() => normalizeDashboardLayout(settings.dashboardLayout), [settings.dashboardLayout]);

  const matrixLookup = useMemo(() => {
    const map = new Map<string, number>();
    const noRemByStage = new Map<string, number>();
    const totalByStage = new Map<string, number>();
    for (const row of d?.matrix || []) {
      const stage = row._id?.stage || '';
      const temp = row._id?.temp || '';
      const n = row.n || 0;
      map.set(`${stage}::${temp}`, (map.get(`${stage}::${temp}`) || 0) + n);
      noRemByStage.set(stage, (noRemByStage.get(stage) || 0) + (row.noRemarks || 0));
      totalByStage.set(stage, (totalByStage.get(stage) || 0) + n);
    }
    return { map, noRemByStage, totalByStage };
  }, [d?.matrix]);

  const generateSummary = () => {
    if (!d) return;
    const t = d.totals;
    const topSrc = d.bySource?.[0];
    const topProd = d.byProduct?.[0];
    const lines: string[] = [
      `Total pipeline volume is ${t.leads.toLocaleString()} ${L.leads.toLowerCase()} (${t.today} added today, ${t.thisMonth} this month).`,
      topSrc ? `Top lead source is "${topSrc.source}" with ${topSrc.leads.toLocaleString()} ${L.leads.toLowerCase()} (${topSrc.conversion}% conversion).` : 'No lead source data recorded for this filter yet.',
      topProd ? `Top performing ${L.product.toLowerCase()} is "${topProd.product}" (${topProd.leads.toLocaleString()} ${L.leads.toLowerCase()}).` : '',
      t.overdue > 0 ? `Action needed: ${t.overdue} overdue follow-up${t.overdue === 1 ? '' : 's'} and ${t.noRemarks} open ${L.leads.toLowerCase()} without remarks.` : `Follow-ups are on track with ${t.dueToday} due today.`,
      isAdmin && t.unassigned > 0 ? `${t.unassigned} ${L.leads.toLowerCase()} are currently unassigned.` : '',
    ].filter(Boolean);
    setSummaryLines(lines);
  };

  if (error) return <div className="p-2"><ErrorBox message={error} onRetry={load} /></div>;
  if (!d) return <Loading />;

  const t = d.totals;
  const sourceItems = (d.bySource || []).slice(0, 8).map((s: any, i: number) => ({
    label: s.source,
    value: s.leads,
    color: DONUT_COLORS[i % DONUT_COLORS.length],
  }));
  const maxProduct = Math.max(1, ...(d.byProduct || []).map((p: any) => p.leads));

  const tabCatalog: Record<string, { id: typeof tab; label: string; icon: React.ReactNode; show: boolean }> = {
    all: { id: 'all', label: L.leads, icon: <Icons.User className="h-3.5 w-3.5" />, show: true },
    unassigned: { id: 'unassigned', label: 'Unassigned', icon: <Icons.Members className="h-3.5 w-3.5" />, show: isAdmin },
    reminders: { id: 'reminders', label: 'Reminder', icon: <Icons.Calendar className="h-3.5 w-3.5" />, show: true },
    noRemarks: { id: 'noRemarks', label: 'No Remarks', icon: <Icons.Ban className="h-3.5 w-3.5" />, show: true },
    won: { id: 'won', label: L.purchased, icon: <Icons.ShieldCheck className="h-3.5 w-3.5" />, show: true },
    lost: { id: 'lost', label: 'Not Interested', icon: <Icons.Trash className="h-3.5 w-3.5" />, show: true },
  };
  const visibleTabs = layout.tabs.filter((x) => x.enabled && tabCatalog[x.id]?.show).map((x) => tabCatalog[x.id]);

  const kpiCatalog: Record<string, { label: string; value: number; icon: React.ReactNode; bg: string; onClick: () => void }> = {
    total: {
      label: `Total ${L.leads}`,
      value: t.leads,
      icon: <Icons.User className="h-4 w-4 text-brand-600" />,
      bg: 'bg-brand-50',
      onClick: () => go('leads'),
    },
    'temp-1': {
      label: firstTemp?.label || 'Hot',
      value: firstTemp ? (d.byTemperature?.[firstTemp.key] || 0) : 0,
      icon: <Icons.Flame className="h-4 w-4 text-rose-500" />,
      bg: 'bg-rose-50',
      onClick: () => go('leads', firstTemp ? { filters: { temperatures: [firstTemp.key] } } : undefined),
    },
    'temp-2': {
      label: secondTemp?.label || 'Warm',
      value: secondTemp ? (d.byTemperature?.[secondTemp.key] || 0) : 0,
      icon: <Icons.Sun className="h-4 w-4 text-amber-500" />,
      bg: 'bg-amber-50',
      onClick: () => go('leads', secondTemp ? { filters: { temperatures: [secondTemp.key] } } : undefined),
    },
    'due-today': {
      label: 'Due Today',
      value: t.dueToday,
      icon: <Icons.Calendar className="h-4 w-4 text-red-500" />,
      bg: 'bg-red-50',
      onClick: () => go('leads', { view: 'today' }),
    },
    'no-remarks': {
      label: 'No Remarks',
      value: t.noRemarks,
      icon: <Icons.Ban className="h-4 w-4 text-slate-500" />,
      bg: 'bg-slate-100',
      onClick: () => go('leads', { filters: { noRemarks: true }, view: 'active' }),
    },
    responded: {
      label: 'Responded',
      value: t.responded ?? 0,
      icon: <Icons.Target className="h-4 w-4 text-purple-600" />,
      bg: 'bg-purple-50',
      onClick: () => go('leads'),
    },
    overdue: {
      label: 'Overdue',
      value: t.overdue,
      icon: <Icons.PhoneMissed className="h-4 w-4 text-indigo-600" />,
      bg: 'bg-indigo-50',
      onClick: () => go('leads', { filters: { reminderOverdue: true }, view: 'active' }),
    },
    qualified: {
      label: `Qualified ${L.leads}`,
      value: t.qualified ?? t.wonThisMonth,
      icon: <Icons.ShieldCheck className="h-4 w-4 text-emerald-600" />,
      bg: 'bg-emerald-50',
      onClick: () => go('purchased'),
    },
  };
  const visibleKpis = layout.kpis.filter((x) => x.enabled && kpiCatalog[x.id]).map((x) => ({ id: x.id, ...kpiCatalog[x.id] }));

  const renderBlock = (id: string) => {
    switch (id) {
      case 'filter-bar':
        return (
          <div key="filter-bar" className="flex flex-wrap items-center justify-end gap-2">
            <DateRangePicker value={dateRange} onChange={setDateRange} />

            {isAdmin && (
              <div className="relative flex items-center">
                <Icons.User className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                <select
                  value={counselor}
                  onChange={(e) => setCounselor(e.target.value)}
                  className="appearance-none rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-8 text-xs font-semibold text-slate-700 shadow-sm focus:border-brand-500 focus:outline-none"
                >
                  <option value="">All {L.rep}s</option>
                  {(d.counselors || []).map((c: string) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <Icons.ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-slate-400" />
              </div>
            )}
          </div>
        );

      case 'kpi-grid':
        if (visibleKpis.length === 0) return null;
        return (
          <div key="kpi-grid" className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
            {visibleKpis.map((k) => (
              <button
                key={k.id}
                onClick={k.onClick}
                className="flex flex-col items-start rounded-2xl border border-slate-200/80 bg-white p-3.5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md"
              >
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${k.bg}`}>
                  {k.icon}
                </span>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold tracking-tight text-slate-900">{Number(k.value || 0).toLocaleString()}</span>
                  <span className="truncate text-[11px] font-medium text-slate-400">{L.leads}</span>
                </div>
                <span className="mt-0.5 truncate text-xs font-medium text-slate-500">{k.label}</span>
              </button>
            ))}
          </div>
        );

      case 'lead-source':
        return (
          <div key="lead-source" className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Icons.Layers className="h-4 w-4 text-brand-600" />
                <h3 className="text-sm font-bold text-slate-900">Lead Source</h3>
              </div>
              <button onClick={() => go('leads')} className="text-xs font-semibold text-brand-600 hover:underline">
                {t.leads.toLocaleString()} {L.leads.toLowerCase()}
              </button>
            </div>
            {sourceItems.length === 0 ? (
              <Empty title="No source data yet" />
            ) : (
              <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
                <div className="flex justify-center sm:px-4">
                  <DonutChart items={sourceItems} total={t.leads} unitLabel={L.leads} />
                </div>
                <div className="w-full flex-1 divide-y divide-slate-100">
                  {sourceItems.map((s: any) => (
                    <button
                      key={s.label}
                      onClick={() => go('leads', { filters: { sources: [s.label] } })}
                      className="flex w-full items-center justify-between px-2 py-2 text-left text-xs transition hover:bg-slate-50"
                    >
                      <span className="flex items-center gap-2 truncate font-medium text-slate-700">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                        <span className="truncate">{s.label}</span>
                      </span>
                      <span className="ml-3 flex shrink-0 items-baseline gap-1.5">
                        <span className="font-bold text-slate-900">{s.value.toLocaleString()}</span>
                        <span className="text-[11px] text-slate-400">{L.leads}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        );

      case 'top-products':
        return (
          <div key="top-products" className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Icons.FileText className="h-4 w-4 text-brand-600" />
                <h3 className="text-sm font-bold text-slate-900">Top Performing {L.product}s</h3>
              </div>
              <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-700">Top 5</span>
            </div>
            {(d.byProduct || []).length === 0 ? (
              <Empty title={`No ${L.product.toLowerCase()} data yet`} />
            ) : (
              <div>
                <div className="mb-2 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">
                  <span>{L.product}</span>
                  <span>{L.leads}</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {(d.byProduct || []).map((p: any) => (
                    <button
                      key={p.product}
                      onClick={() => go('leads', { filters: { products: [p.product] } })}
                      className="flex w-full items-center justify-between gap-4 px-3 py-2.5 text-left transition hover:bg-slate-50"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-800">{p.product}</p>
                        <div className="mt-1.5 h-1.5 w-32 overflow-hidden rounded-full bg-slate-100 sm:w-44">
                          <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.max(4, (p.leads / maxProduct) * 100)}%` }} />
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-bold text-slate-900">{p.leads.toLocaleString()}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        );

      case 'pipeline-matrix':
        return (
          <div key="pipeline-matrix" className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <Icons.LayoutGrid className="h-4 w-4 text-brand-600" />
              <h3 className="text-sm font-bold text-slate-900">Pipeline</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-100">
                    <th className="py-2 pr-3 text-left font-semibold text-slate-400">Stage</th>
                    {temps.map((tp) => (
                      <th key={tp.key} className="px-2 py-2 text-center">
                        <span
                          className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                          style={{ backgroundColor: `${tp.color}1a`, color: tp.color }}
                        >
                          {tp.label}
                        </span>
                      </th>
                    ))}
                    <th className="px-2 py-2 text-center">
                      <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                        Remark
                      </span>
                    </th>
                    <th className="px-2 py-2 text-center">
                      <span className="inline-block rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-700">
                        Total
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {settings.stages.map((st) => {
                    const rowTotal = matrixLookup.totalByStage.get(st.key) || 0;
                    const noRem = matrixLookup.noRemByStage.get(st.key) || 0;
                    return (
                      <tr
                        key={st.key}
                        onClick={() => go('leads', { view: `stage:${st.key}` })}
                        className="cursor-pointer transition hover:bg-slate-50"
                      >
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2 font-semibold text-slate-800">
                            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-50 text-brand-600">
                              <Icons.Edit className="h-3 w-3" />
                            </span>
                            <span>{st.label}</span>
                          </div>
                        </td>
                        {temps.map((tp) => (
                          <td key={tp.key} className="px-2 py-3 text-center font-medium text-slate-600">
                            {matrixLookup.map.get(`${st.key}::${tp.key}`) || 0}
                          </td>
                        ))}
                        <td className="px-2 py-3 text-center font-medium text-slate-600">{noRem}</td>
                        <td className="px-2 py-3 text-center font-bold text-slate-900">{rowTotal}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );

      case 'ai-summary':
        return (
          <div key="ai-summary" className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">AI Generated Summary</h3>
              <button
                onClick={generateSummary}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Icons.Sparkles className="h-3.5 w-3.5 text-brand-600" />
                {summaryLines ? 'Refresh' : 'Generate'}
              </button>
            </div>
            {summaryLines ? (
              <ul className="space-y-2 text-xs leading-relaxed text-slate-600">
                {summaryLines.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400">Insights and recommendations will appear here.</p>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  // Group adjacent half-width blocks into a 2-column grid cleanly.
  const activeIds = layout.blocks.filter((b) => b.enabled).map((b) => b.id);
  const HALF_WIDTH = new Set(['lead-source', 'top-products', 'pipeline-matrix', 'ai-summary']);
  const rows: React.ReactNode[] = [];
  for (let i = 0; i < activeIds.length; i++) {
    const cur = activeIds[i];
    const next = activeIds[i + 1];
    if (HALF_WIDTH.has(cur) && next && HALF_WIDTH.has(next)) {
      const isMatrixPair = (cur === 'pipeline-matrix' && next === 'ai-summary') || (cur === 'ai-summary' && next === 'pipeline-matrix');
      rows.push(
        <div key={`${cur}-${next}`} className={`grid gap-4 ${isMatrixPair ? 'lg:grid-cols-12' : 'lg:grid-cols-2'}`}>
          <div className={isMatrixPair ? (cur === 'pipeline-matrix' ? 'lg:col-span-7' : 'lg:col-span-5') : ''}>{renderBlock(cur)}</div>
          <div className={isMatrixPair ? (next === 'pipeline-matrix' ? 'lg:col-span-7' : 'lg:col-span-5') : ''}>{renderBlock(next)}</div>
        </div>
      );
      i++;
    } else {
      rows.push(renderBlock(cur));
    }
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      {rows.length > 0 ? rows : (
        <Empty
          title="No dashboard blocks enabled"
          hint={isAdmin ? 'Open the Developer page in the sidebar to add blocks to your Dashboard.' : 'Ask your admin to enable dashboard blocks.'}
          action={isAdmin ? <button className="btn-primary" onClick={() => go('developer')}>Open Developer Builder</button> : undefined}
        />
      )}
    </div>
  );
};

export default Dashboard;
