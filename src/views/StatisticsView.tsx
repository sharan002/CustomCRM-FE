import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Empty, ErrorBox, Loading, toast } from '../components/ui';
import { Icons } from '../components/Icons';
import { BarChartViz, DonutChartViz, FunnelViz, LineAreaChartViz, TreemapViz } from '../components/StatisticCharts';
import { addDaysStr, todayStr } from '../lib/format';

const RANGES = [
  { value: '1', label: 'Today' },
  { value: '30', label: '30D' },
  { value: 'all', label: 'All Time' },
];

const CATEGORY_BADGE: Record<string, string> = {
  COMPOSITION: 'bg-emerald-50 text-emerald-700',
  COMPARISON: 'bg-blue-50 text-blue-700',
  'TRENDS OVER TIME': 'bg-indigo-50 text-indigo-700',
  DISTRIBUTION: 'bg-violet-50 text-violet-700',
  'PROCESS AND FLOW': 'bg-teal-50 text-teal-700',
};

const MAX_PINNED = 25;

export const StatisticsView: React.FC = () => {
  const { settings, isAdmin } = useApp();
  const [subTab, setSubTab] = useState<'stats' | 'insights'>('stats');
  const [range, setRange] = useState('30');
  const [from, setFrom] = useState(addDaysStr(todayStr(), -29));
  const [to, setTo] = useState(todayStr());
  const [counselor, setCounselor] = useState('');
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const [setNum, setSetNum] = useState(1);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('ai_statistics_pinned');
      return saved ? JSON.parse(saved) : ['q-funnel', 'q-temp'];
    } catch {
      return ['q-funnel', 'q-temp'];
    }
  });

  useEffect(() => {
    try { localStorage.setItem('ai_statistics_pinned', JSON.stringify(pinnedIds)); } catch {}
  }, [pinnedIds]);

  const pick = (r: string) => {
    setRange(r);
    const t = todayStr();
    setTo(t);
    if (r === 'all') setFrom('2020-01-01');
    else setFrom(addDaysStr(t, -(Number(r) - 1)));
  };

  const load = useCallback(() => {
    setD(null);
    api.periodReport(from, to)
      .then((r) => { setD(r); setError(''); })
      .catch((e) => setError(e.message));
  }, [from, to]);

  useEffect(() => { load(); }, [load]);

  const L = settings.labels;
  const temps = settings.temperatures;

  const allQuestions = useMemo(() => {
    if (!d) return [];
    return [
      {
        id: 'q-temp',
        cat: 'COMPOSITION',
        chart: 'PIE / DONUT CHART',
        q: `How many ${temps[0]?.label?.toLowerCase() || 'hot'} ${L.leads.toLowerCase()} do we have?`,
        render: () => <DonutChartViz slices={d.byTemperature.map((t: any) => ({ label: t.label, value: t.count, color: t.color }))} centerLabel={L.leads} />,
      },
      {
        id: 'q-source-vol',
        cat: 'COMPARISON',
        chart: 'BAR / COLUMN CHART',
        q: `Which ${L.leads.toLowerCase()} sources bring the most volume?`,
        render: () => <BarChartViz items={d.bySource.slice(0, 7).map((x: any) => ({ label: x.source, value: x.leads, subValue: `${x.won} won • ${x.conversion}%` }))} />,
      },
      {
        id: 'q-rep-close',
        cat: 'COMPARISON',
        chart: 'BAR / COLUMN CHART',
        q: `How many ${L.leads.toLowerCase()} did each ${L.rep.toLowerCase()} handle and close?`,
        render: () => <BarChartViz items={d.byRep.slice(0, 7).map((r: any) => ({ label: r.rep, value: r.leads, subValue: `${r.won} ${L.purchased.toLowerCase()} • ${r.conversion}%` }))} />,
      },
      {
        id: 'q-new-trend',
        cat: 'TRENDS OVER TIME',
        chart: 'LINE CHART',
        q: `How many new ${L.leads.toLowerCase()} and ${L.purchased.toLowerCase()} came in over time?`,
        render: () => (
          <LineAreaChartViz
            area
            labels={d.daily.map((x: any) => x.date)}
            series={[
              { name: `New ${L.leads}`, values: d.daily.map((x: any) => x.leads), color: '#3b82f6' },
              { name: L.purchased, values: d.daily.map((x: any) => x.won), color: '#10b981' },
            ]}
          />
        ),
      },
      {
        id: 'q-funnel',
        cat: 'PROCESS AND FLOW',
        chart: 'FUNNEL CHART',
        q: `Where are ${L.leads.toLowerCase()} currently sitting in the pipeline funnel?`,
        render: () => <FunnelViz stages={d.funnel.map((f: any) => ({ label: f.label, value: f.count, color: f.color }))} />,
      },
      {
        id: 'q-product-tree',
        cat: 'DISTRIBUTION',
        chart: 'TREEMAP CHART',
        q: `Which ${L.product.toLowerCase()}s have the highest enquiry share?`,
        render: () => <TreemapViz items={d.byProduct.map((p: any) => ({ label: p.product, value: p.leads }))} />,
      },
      {
        id: 'q-remarks-trend',
        cat: 'TRENDS OVER TIME',
        chart: 'AREA CHART',
        q: `How active is the team with daily remarks?`,
        render: () => (
          <LineAreaChartViz
            area
            labels={d.daily.map((x: any) => x.date)}
            series={[{ name: 'Remarks', values: d.daily.map((x: any) => x.remarks), color: '#f59e0b' }]}
          />
        ),
      },
      {
        id: 'q-source-conv',
        cat: 'COMPARISON',
        chart: 'BAR / COLUMN CHART',
        q: `Which lead sources have the best conversion rate?`,
        render: () => <BarChartViz items={[...d.bySource].sort((a: any, b: any) => b.conversion - a.conversion).slice(0, 7).map((x: any) => ({ label: x.source, value: x.conversion, subValue: `${x.won}/${x.leads}` }))} unit="%" />,
      },
      {
        id: 'q-product-won',
        cat: 'COMPOSITION',
        chart: 'BAR / COLUMN CHART',
        q: `Which ${L.product.toLowerCase()}s convert the most ${L.purchased.toLowerCase()}?`,
        render: () => <BarChartViz items={d.byProduct.slice(0, 7).map((p: any) => ({ label: p.product, value: p.won, subValue: `${p.conversion}% of ${p.leads}` }))} />,
      },
      {
        id: 'q-rep-rev',
        cat: 'COMPARISON',
        chart: 'BAR / COLUMN CHART',
        q: `How much revenue did each ${L.rep.toLowerCase()} generate?`,
        render: () => <BarChartViz items={d.byRep.slice(0, 7).map((r: any) => ({ label: r.rep, value: r.revenue || 0, subValue: `${r.won} deals` }))} />,
      },
    ];
  }, [d, L, temps]);

  const insightQuestions = useMemo(() => {
    if (!allQuestions.length) return [];
    const shift = ((setNum - 1) * 3) % allQuestions.length;
    return [...allQuestions.slice(shift), ...allQuestions.slice(0, shift)];
  }, [allQuestions, setNum]);

  const pinnedQuestions = useMemo(
    () => pinnedIds.map((id) => allQuestions.find((q) => q.id === id)).filter(Boolean) as typeof allQuestions,
    [pinnedIds, allQuestions]
  );

  const togglePin = (id: string) => {
    setPinnedIds((prev) => {
      if (prev.includes(id)) {
        toast('Removed from AI Statistics');
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= MAX_PINNED) {
        toast.error(`Maximum ${MAX_PINNED} pinned questions reached`);
        return prev;
      }
      toast.success('Pinned to AI Statistics');
      return [...prev, id];
    });
  };

  if (error) return <ErrorBox message={error} onRetry={load} />;

  const activeList = subTab === 'stats' ? pinnedQuestions : insightQuestions;
  const allExpanded = activeList.length > 0 && activeList.every((q) => expanded[q.id]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      {/* Header Card */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-6 py-4 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
            <Icons.BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">{subTab === 'stats' ? 'AI Statistics' : 'AI Insights'}</h1>
            <p className="text-xs text-slate-500">
              {subTab === 'stats'
                ? `Your pinned CRM manager questions (up to ${MAX_PINNED})`
                : `${settings.brand.name} AI CRM questions with live data & refresh`}
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            onClick={() => setSubTab('stats')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              subTab === 'stats' ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            AI Statistics
          </button>
          <button
            onClick={() => setSubTab('insights')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              subTab === 'insights' ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Icons.Sparkles className="h-3.5 w-3.5 text-brand-600" />
            <span>AI Insights</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-3 shadow-sm">
        <div className="flex items-center gap-2.5">
          {subTab === 'stats' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50/70 px-3 py-1 text-xs font-semibold text-brand-700">
              <Icons.Bot className="h-3.5 w-3.5" />
              {settings.brand.name} AI · {pinnedIds.length} / {MAX_PINNED} Main Questions
            </span>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50/70 px-3 py-1 text-xs font-semibold text-brand-700">
                <Icons.Sparkles className="h-3.5 w-3.5" />
                {settings.brand.name} AI · 10 Questions
              </span>
              <span className="text-xs font-semibold text-slate-400">Set #{setNum}</span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
            {RANGES.map((r) => (
              <button
                key={r.value}
                onClick={() => pick(r.value)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  range === r.value ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <input
            type="date"
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
            value={from}
            max={to}
            onChange={(e) => { setRange('custom'); setFrom(e.target.value); }}
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
            value={to}
            min={from}
            max={todayStr()}
            onChange={(e) => { setRange('custom'); setTo(e.target.value); }}
          />
          {isAdmin && d?.byRep && (
            <select
              value={counselor}
              onChange={(e) => setCounselor(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
            >
              <option value="">All {L.rep}s</option>
              {d.byRep.map((r: any) => <option key={r.rep} value={r.rep}>{r.rep}</option>)}
            </select>
          )}
          {subTab === 'insights' && (
            <button
              onClick={() => { setSetNum((n) => n + 1); setExpanded({}); }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-700"
            >
              <Icons.RefreshCcw className="h-3.5 w-3.5" />
              Refresh (Next 10)
            </button>
          )}
        </div>
      </div>

      {!d ? (
        <Loading />
      ) : activeList.length === 0 ? (
        <Empty
          title="No pinned questions yet"
          hint="Switch to AI Insights and click + on any question to pin it here."
          action={<button className="btn-primary rounded-xl" onClick={() => setSubTab('insights')}>Browse AI Insights</button>}
        />
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {activeList.length} QUESTION{activeList.length === 1 ? '' : 'S'} — CLICK ANY QUESTION TO EXPAND
            </span>
            <button
              onClick={() => {
                const next: Record<string, boolean> = {};
                if (!allExpanded) activeList.forEach((q) => { next[q.id] = true; });
                setExpanded(next);
              }}
              className="text-xs font-bold text-brand-600 hover:underline"
            >
              {allExpanded ? 'Collapse All' : 'Expand All'}
            </button>
          </div>

          <div className="space-y-2.5">
            {activeList.map((item, idx) => {
              const isOpen = !!expanded[item.id];
              const isPinned = pinnedIds.includes(item.id);
              return (
                <div key={item.id} className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
                  <div
                    onClick={() => setExpanded((p) => ({ ...p, [item.id]: !isOpen }))}
                    className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4 transition hover:bg-slate-50/70"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${CATEGORY_BADGE[item.cat] || 'bg-slate-100 text-slate-600'}`}>
                          {item.cat}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-500">
                          {item.chart}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900">
                        {idx + 1}. {item.q}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      {subTab === 'stats' ? (
                        <button
                          type="button"
                          onClick={() => togglePin(item.id)}
                          title="Remove from AI Statistics"
                          className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Icons.Trash className="h-4 w-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => togglePin(item.id)}
                          title={isPinned ? 'Pinned to AI Statistics' : 'Pin to AI Statistics'}
                          className={`flex h-7 w-7 items-center justify-center rounded-full border transition ${
                            isPinned
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-600'
                              : 'border-brand-200 bg-brand-50 text-brand-600 hover:bg-brand-100'
                          }`}
                        >
                          {isPinned ? <Icons.Check className="h-3.5 w-3.5" /> : <Icons.Plus className="h-3.5 w-3.5" />}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setExpanded((p) => ({ ...p, [item.id]: !isOpen }))}
                        className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100"
                      >
                        <Icons.ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                  </div>
                  {isOpen && (
                    <div className="border-t border-slate-100 bg-slate-50/40 p-5">
                      {item.render()}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default StatisticsView;
