import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Badge, Empty, ErrorBox, Loading, Pagination } from '../components/ui';
import { Icons } from '../components/Icons';
import { LeadDrawer } from '../components/LeadDrawer';
import { fmtDate } from '../lib/format';

const DONUT_COLORS = ['#10b981', '#3b82f6', '#f97316', '#ef4444', '#a855f7', '#06b6d4', '#eab308', '#ec4899'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const PaidDonut: React.FC<{ items: { label: string; value: number; color: string }[]; totalLabel: string }> = ({ items, totalLabel }) => {
  const size = 160;
  const stroke = 28;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const sum = Math.max(1, items.reduce((s, x) => s + x.value, 0));
  const hasValues = items.some((x) => x.value > 0);
  let offset = 0;

  return (
    <div className="relative flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f1f5f9" strokeWidth={stroke} />
        {hasValues && items.map((item) => {
          if (item.value <= 0) return null;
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
              <title>{`${item.label}: ${item.value.toLocaleString()}`}</title>
            </circle>
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
        <span className="truncate text-sm font-extrabold tracking-tight text-slate-900">{totalLabel}</span>
        <span className="text-[10px] font-medium text-slate-400">Total Paid</span>
      </div>
    </div>
  );
};

export const RevenueView: React.FC = () => {
  const { settings, isAdmin, money, stageOf } = useApp();
  const now = new Date();
  const [activeTab, setActiveTab] = useState<'revenue' | 'details'>('revenue');
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1); // 1..12 or 0 for all year
  const [sum, setSum] = useState<any>(null);
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [list, setList] = useState<any>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const L = settings.labels;
  const sym = settings.brand.currencySymbol || '';

  useEffect(() => {
    const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const loadSummary = useCallback(() => {
    api.revenueSummary(year, month).then(setSum).catch((e) => setError(e.message));
  }, [year, month]);

  const loadList = useCallback(() => {
    api.revenueQuery({ status, search: q, page, limit: 25 })
      .then((r) => { setList(r); setError(''); })
      .catch((e) => setError(e.message));
  }, [status, q, page]);

  useEffect(() => { loadSummary(); }, [loadSummary]);
  useEffect(() => { loadList(); }, [loadList]);

  if (!settings.revenue.enabled) {
    return <Empty title="Revenue tracking is switched off" hint="An admin can enable it in Settings → General." />;
  }
  if (error && !sum && !list) {
    return <ErrorBox message={error} onRetry={() => { loadSummary(); loadList(); }} />;
  }
  if (!sum || !list) return <Loading />;

  const k = sum.kpis || { billed: 0, paid: 0, pending: 0, installments: 0, count: 0 };
  const periodWord = month === 0 ? 'this year' : 'this month';
  const sourceItems = (sum.bySource || []).slice(0, 6).map((s: any, i: number) => ({
    ...s,
    color: DONUT_COLORS[i % DONUT_COLORS.length],
  }));

  const fmtNum = (v: number) => (Number(v) || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">Revenue Management</h1>
        <p className="mt-0.5 text-xs font-medium text-slate-400">
          Overview of {L.lead.toLowerCase()} fees and payment status.
        </p>
      </div>

      {/* Sub-header Tabs & Period Picker */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white p-1 shadow-sm">
          <button
            onClick={() => setActiveTab('revenue')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'revenue' ? 'bg-brand-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Icons.IndianRupee className="h-3.5 w-3.5" />
            <span>Revenue</span>
          </button>
          <button
            onClick={() => setActiveTab('details')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'details' ? 'bg-brand-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Icons.Members className="h-3.5 w-3.5" />
            <span>{L.leads} Details</span>
          </button>
        </div>

        {activeTab === 'revenue' && (
          <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-sm">
            <Icons.Calendar className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value={0}>All Months</option>
              {MONTHS.map((m, idx) => (
                <option key={m} value={idx + 1}>{m}</option>
              ))}
            </select>
            <span className="h-4 w-px bg-slate-200" />
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
            >
              {[0, 1, 2, 3].map((i) => {
                const y = now.getFullYear() - i;
                return <option key={y} value={y}>{y}</option>;
              })}
            </select>
          </div>
        )}
      </div>

      {activeTab === 'revenue' ? (
        <>
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                <Icons.Bank className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">Total Collection</p>
                <p className="mt-0.5 truncate text-2xl font-extrabold tracking-tight text-slate-900">{money(k.billed)}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">Billed {periodWord}</p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <Icons.CheckCircle className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">Paid Amount</p>
                <p className="mt-0.5 truncate text-2xl font-extrabold tracking-tight text-slate-900">{money(k.paid)}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">Paid {periodWord}</p>
              </div>
            </div>

            <button
              onClick={() => { setStatus('pending'); setPage(1); setActiveTab('details'); }}
              className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition hover:border-amber-200 hover:shadow-md"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-500">
                <Icons.PendingAlert className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">Pending Amount</p>
                <p className="mt-0.5 truncate text-2xl font-extrabold tracking-tight text-slate-900">{money(k.pending)}</p>
                <p className="mt-0.5 text-[11px] font-semibold text-amber-600">
                  Due {periodWord} · View {L.leads.toLowerCase()}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                <Icons.Calendar className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">Installments</p>
                <p className="mt-0.5 truncate text-2xl font-extrabold tracking-tight text-slate-900">{k.installments}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">Installments {periodWord}</p>
              </div>
            </div>
          </div>

          {/* Middle Row: Revenue Source + Previous Months */}
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-7">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Revenue Source</h3>
                <span className="text-xs font-semibold text-brand-600">By lead source</span>
              </div>
              {sourceItems.length === 0 ? (
                <Empty title="No revenue by source yet" />
              ) : (
                <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
                  <div className="pt-2">
                    <PaidDonut
                      items={sourceItems.map((s: any) => ({ label: s.source, value: s.paid, color: s.color }))}
                      totalLabel={money(k.paid)}
                    />
                  </div>
                  <div className="w-full flex-1 overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 text-left font-semibold text-slate-500">
                          <th className="py-2 pr-3">Source</th>
                          <th className="px-2 py-2">Billed ({sym || 'Amt'})</th>
                          <th className="px-2 py-2">Paid ({sym || 'Amt'})</th>
                          <th className="px-2 py-2">Pending ({sym || 'Amt'})</th>
                          <th className="py-2 pl-2 text-right">{L.leads}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sourceItems.map((s: any) => (
                          <tr key={s.source} className="hover:bg-slate-50/70">
                            <td className="py-2.5 pr-3">
                              <span className="flex items-center gap-2 font-medium text-slate-800">
                                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                                <span className="truncate">{s.source}</span>
                              </span>
                            </td>
                            <td className="px-2 py-2.5 text-slate-700">{fmtNum(s.billed)}</td>
                            <td className="px-2 py-2.5 text-slate-700">{fmtNum(s.paid)}</td>
                            <td className="px-2 py-2.5 text-slate-700">{fmtNum(s.pending)}</td>
                            <td className="py-2.5 pl-2 text-right font-semibold text-slate-700">{s.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Previous Months</h3>
                <span className="text-xs font-semibold text-brand-600">Previous 3 months</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-left font-semibold text-slate-500">
                      <th className="py-2 pr-3">Month</th>
                      <th className="px-2 py-2">Billed ({sym || 'Amt'})</th>
                      <th className="px-2 py-2">Paid ({sym || 'Amt'})</th>
                      <th className="px-2 py-2">Pending ({sym || 'Amt'})</th>
                      <th className="py-2 pl-2 text-right">Inst.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(sum.previousMonths || []).map((pm: any) => (
                      <tr key={pm.month} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-3 font-medium text-slate-800">{pm.label}</td>
                        <td className="px-2 py-3 text-slate-700">{fmtNum(pm.billed)}</td>
                        <td className="px-2 py-3 text-slate-700">{fmtNum(pm.paid)}</td>
                        <td className="px-2 py-3 text-slate-700">{fmtNum(pm.pending)}</td>
                        <td className="py-3 pl-2 text-right font-semibold text-slate-700">{pm.installments}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Bottom Row: Top Revenue-Generating Courses + Counselors */}
          <div className={`grid gap-4 ${isAdmin ? 'lg:grid-cols-2' : ''}`}>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Top Revenue-Generating {L.product}s</h3>
              {(sum.periodByProduct || []).length === 0 ? (
                <Empty title="No deals yet" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/80 text-left font-semibold text-slate-500">
                        <th className="px-3 py-2.5">{L.product}</th>
                        <th className="px-3 py-2.5">Billed ({sym || 'Amt'})</th>
                        <th className="px-3 py-2.5">Paid ({sym || 'Amt'})</th>
                        <th className="px-3 py-2.5">Pending ({sym || 'Amt'})</th>
                        <th className="px-3 py-2.5 text-right">{L.leads}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(sum.periodByProduct || []).map((p: any) => (
                        <tr key={p.product} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2.5 font-medium text-slate-800">{p.product}</td>
                          <td className="px-3 py-2.5 text-slate-700">{fmtNum(p.billed)}</td>
                          <td className="px-3 py-2.5 text-slate-700">{fmtNum(p.paid)}</td>
                          <td className="px-3 py-2.5 text-slate-700">{fmtNum(p.pending)}</td>
                          <td className="px-3 py-2.5 text-right font-semibold text-slate-700">{p.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {isAdmin && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <h3 className="mb-3 text-sm font-bold text-slate-900">{L.rep}s</h3>
                {(sum.periodByRep || []).length === 0 ? (
                  <Empty title={`No ${L.rep.toLowerCase()} revenue yet`} />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/80 text-left font-semibold text-slate-500">
                          <th className="px-3 py-2.5">{L.rep}</th>
                          <th className="px-3 py-2.5">Billed ({sym || 'Amt'})</th>
                          <th className="px-3 py-2.5">Paid ({sym || 'Amt'})</th>
                          <th className="px-3 py-2.5">Pending ({sym || 'Amt'})</th>
                          <th className="px-3 py-2.5 text-right">{L.leads}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(sum.periodByRep || []).map((r: any) => (
                          <tr key={r.rep} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2.5 font-medium text-slate-800">{r.rep}</td>
                            <td className="px-3 py-2.5 text-slate-700">{fmtNum(r.billed)}</td>
                            <td className="px-3 py-2.5 text-slate-700">{fmtNum(r.paid)}</td>
                            <td className="px-3 py-2.5 text-slate-700">{fmtNum(r.pending)}</td>
                            <td className="px-3 py-2.5 text-right font-semibold text-slate-700">{r.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      ) : (
        /* Students / Leads Details Tab */
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 bg-white p-1 shadow-sm">
              {[
                { value: 'all', label: 'All' },
                { value: 'pending', label: 'Pending' },
                { value: 'overdue', label: 'Overdue' },
                { value: 'paid', label: 'Paid' },
                { value: 'nodeal', label: 'No deal' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => { setStatus(opt.value); setPage(1); }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    status === opt.value ? 'bg-brand-50 text-brand-700 shadow-xs' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Icons.Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 shadow-sm focus:border-brand-500 focus:outline-none"
                placeholder={`Search ${L.leads.toLowerCase()}…`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm">
            {list.rows.length === 0 ? (
              <div className="p-6">
                <Empty title="No deals match" hint={`Open a ${L.lead.toLowerCase()} in a won stage and add its deal value.`} />
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">{L.lead}</th>
                    <th className="px-4 py-3">Won</th>
                    <th className="px-4 py-3 text-right">Value</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Balance</th>
                    <th className="px-4 py-3">Next due</th>
                    {isAdmin && <th className="px-4 py-3">{L.rep}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.rows.map((r: any) => {
                    const st = stageOf(r.pipeline);
                    return (
                      <tr key={r._id} className="cursor-pointer hover:bg-slate-50/70" onClick={() => setOpen(r._id)}>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{r.name || r.phone}</p>
                          <p className="text-xs text-slate-500">{r.product || r.phone}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {r.wonAt ? fmtDate(r.wonAt) : st ? <Badge color={st.color}>{st.label}</Badge> : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold">{r.deal?.value ? money(r.deal.value) : <span className="font-normal text-slate-400">—</span>}</td>
                        <td className="px-4 py-3 text-right text-emerald-700">{money(r.paid)}</td>
                        <td className={`px-4 py-3 text-right ${r.overdue ? 'font-semibold text-red-600' : ''}`}>
                          {money(r.balance)}
                          {r.overdue ? <span className="block text-[10px]">{money(r.overdue)} overdue</span> : null}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{r.balance > 0 && r.nextDue ? fmtDate(r.nextDue) : '—'}</td>
                        {isAdmin && <td className="px-4 py-3 text-xs text-slate-600">{r.assignedTo || '—'}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          {list.pages > 1 && <Pagination page={page} pages={list.pages} total={list.total} limit={25} onPage={setPage} />}
        </div>
      )}

      {open && <LeadDrawer leadId={open} onClose={() => setOpen(null)} onChanged={() => { loadList(); loadSummary(); }} />}
    </div>
  );
};

export default RevenueView;
