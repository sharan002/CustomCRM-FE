import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { NavContext } from '../App';
import { Avatar, Empty, ErrorBox, Loading, Pagination, confirmDialog, toast } from '../components/ui';
import { Icons } from '../components/Icons';
import { FilterPanel, countActiveFilters } from '../components/FilterPanel';
import { LeadDrawer } from '../components/LeadDrawer';
import { LeadFormModal } from '../components/LeadFormModal';
import { ImportModal } from '../components/ImportModal';
import { formatFieldValue } from '../components/CustomFieldInput';
import { downloadCsv, fmtDate } from '../lib/format';
import type { Lead, LeadFilters, LeadStats, SavedView } from '../types';

const LIMIT = 25;
const SORTS = [
  { v: 'createdAt:desc', l: 'Newest first' }, { v: 'createdAt:asc', l: 'Oldest first' }, { v: 'name:asc', l: 'Name A–Z' },
  { v: 'reminder:asc', l: 'Follow-up soonest' }, { v: 'lastInteracted:desc', l: 'Recently active' }, { v: 'pipelineChangedAt:desc', l: 'Recently moved' },
];

/** The main lead list. `mode: 'purchased'` is the same machinery pinned to won stages. */
export const LeadsView: React.FC<{ mode: 'leads' | 'purchased' }> = ({ mode }) => {
  const { settings, isAdmin, stageOf, tempOf, money, user } = useApp();
  const { params } = useContext(NavContext);
  const purchased = mode === 'purchased';
  const baseView = purchased ? 'won' : 'all';

  const [view, setView] = useState<string>(params?.view || baseView);
  const [filters, setFilters] = useState<LeadFilters>(params?.filters || {});
  const [search, setSearch] = useState<string>(params?.search || '');
  const [q, setQ] = useState<string>(params?.search || '');
  const [sort, setSort] = useState('createdAt:desc');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ leads: Lead[]; total: number; pages: number; stats: LeadStats | null } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [allMatching, setAllMatching] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [views, setViews] = useState<SavedView[]>([]);
  const [reps, setReps] = useState<string[]>([]);
  const reqId = useRef(0);

  // debounce search & sync with header searchbar
  useEffect(() => {
    if (params?.search !== undefined) setSearch(params.search || '');
  }, [params?.search]);
  useEffect(() => {
    const onSearch = (e: any) => setSearch(String(e.detail ?? ''));
    window.addEventListener('crm:search', onSearch);
    return () => window.removeEventListener('crm:search', onSearch);
  }, []);
  useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [search]);

  const loadViews = useCallback(() => { api.views().then((r) => setViews(r.views)).catch(() => {}); }, []);
  useEffect(() => { loadViews(); }, [loadViews]);
  useEffect(() => { if (isAdmin) api.users().then((r) => setReps(r.users.filter((u) => u.role === 'user').map((u) => u.username))).catch(() => {}); }, [isAdmin]);

  const [sf, sd] = sort.split(':');
  const body = useMemo(() => ({ view, search: q, filters, sort: { field: sf, dir: sd } }), [view, q, filters, sf, sd]);

  const pageLimit = settings.developerConfig?.defaultPageSize || LIMIT;
  const perms = settings.developerConfig?.permissions;
  const canExport = isAdmin || perms?.allowCsvExport !== false;
  const canBulk = isAdmin || perms?.allowBulkActions !== false;

  const load = useCallback(async (keepSelection = false) => {
    const id = ++reqId.current; setLoading(true);
    try {
      const r = await api.queryLeads({ ...body, page, limit: pageLimit, includeStats: true });
      if (id !== reqId.current) return;
      setData({ leads: r.leads, total: r.total, pages: r.pages, stats: r.stats }); setError('');
      if (!keepSelection) { setSelected(new Set()); setAllMatching(false); }
    } catch (e: any) { if (id === reqId.current) setError(e.message); } finally { if (id === reqId.current) setLoading(false); }
  }, [body, page, pageLimit]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => { const h = () => load(true); window.addEventListener('crm:lead-event', h); return () => window.removeEventListener('crm:lead-event', h); }, [load]);

  const stages = useMemo(() => (purchased ? settings.stages.filter((s) => s.type === 'won') : settings.stages), [settings.stages, purchased]);
  const activeStage = view.startsWith('stage:') ? view.slice(6) : '';
  const listCols = settings.customFields.filter((c) => c.showInList);
  const nFilters = countActiveFilters(filters);
  const L = settings.labels;
  const temps = settings.temperatures;
  const firstTemp = temps[0];
  const secondTemp = temps[1];

  const hiddenLeadTabs = new Set(settings.developerConfig?.hiddenLeadTabs || []);
  const builtIn = (purchased ? [{ id: 'won', label: 'All' }] : [
    { id: 'all', label: L.leads, icon: <Icons.User className="h-3.5 w-3.5" /> },
    { id: 'active', label: 'Open', icon: <Icons.Target className="h-3.5 w-3.5" /> },
    { id: 'today', label: 'Due today', icon: <Icons.Clock className="h-3.5 w-3.5" /> },
    { id: 'reminders', label: 'Reminder', icon: <Icons.Calendar className="h-3.5 w-3.5" /> },
    ...(isAdmin ? [{ id: 'unassigned', label: 'Unassigned', icon: <Icons.Members className="h-3.5 w-3.5" /> }] : []),
    { id: 'won', label: L.purchased, icon: <Icons.ShieldCheck className="h-3.5 w-3.5" /> },
    { id: 'lost', label: 'Not Interested', icon: <Icons.Ban className="h-3.5 w-3.5" /> },
    { id: 'junk', label: 'Irrelevant', icon: <Icons.Trash className="h-3.5 w-3.5" /> },
  ]).filter((t) => t.id === 'all' || t.id === 'won' || !hiddenLeadTabs.has(t.id));

  const pickView = (id: string) => { setView(id); setPage(1); };
  const applySaved = (v: SavedView) => { setFilters(v.filters || {}); if (v.sort?.field) setSort(`${v.sort.field}:${v.sort.dir}`); setView(baseView); setPage(1); };
  const saveView = async (name: string, shared: boolean, f: LeadFilters) => {
    try { await api.saveView({ name, shared, filters: f, sort: { field: sf, dir: sd } }); toast.success('View saved'); loadViews(); } catch (e: any) { toast.error(e.message); }
  };
  const deleteView = async (v: SavedView) => {
    if (!(await confirmDialog({ title: `Delete view “${v.name}”?`, danger: true, confirmLabel: 'Delete' }))) return;
    try { await api.deleteView(v._id); loadViews(); } catch (e: any) { toast.error(e.message); }
  };

  // ── bulk actions ──
  const ids = [...selected];
  const bulk = async (action: string, value?: any) => {
    const n = allMatching ? data?.total || 0 : ids.length;
    if (action === 'delete' && !(await confirmDialog({ title: `Delete ${n} ${L.leads.toLowerCase()}?`, message: 'This cannot be undone.', danger: true, confirmLabel: 'Delete' }))) return;
    try {
      const r = await api.bulkLeads({ action, value, ...(allMatching ? { selectAll: true, filters, search: q, view } : { ids }) });
      toast.success(`${r.affected} updated`); load(); loadViews();
    } catch (e: any) { toast.error(e.message); }
  };
  const addTag = () => { const t = window.prompt('Tag to add to the selected leads:'); if (t?.trim()) bulk('addTag', t.trim()); };

  const distribute = async () => {
    if (!(await confirmDialog({ title: 'Distribute unassigned leads?', message: 'Every unassigned lead is handed to the sales team in round-robin order.', confirmLabel: 'Distribute' }))) return;
    try { const r = await api.distribute(); toast.success(r.message); load(); } catch (e: any) { toast.error(e.message); }
  };

  const exportCsv = async () => {
    try {
      toast('Preparing export…');
      const rows: Lead[] = []; let p = 1; let pages = 1;
      do { const r = await api.queryLeads({ ...body, page: p, limit: 200, includeStats: false }); rows.push(...r.leads); pages = r.pages; p++; } while (p <= pages && rows.length < 10000);
      downloadCsv(`${purchased ? 'purchased' : 'leads'}-${new Date().toISOString().slice(0, 10)}.csv`, [
        ['Name', 'Phone', 'Email', 'Company', 'City', 'Source', L.product, 'Stage', 'Temperature', L.rep, 'Follow-up', 'Created', ...settings.customFields.map((c) => c.label)],
        ...rows.map((l) => [l.name, l.phone, l.email, l.company, l.city, l.source, l.product, stageOf(l.pipeline)?.label || l.pipeline, tempOf(l.temperature)?.label || '', l.assignedTo, l.reminder ? fmtDate(l.reminder, true) : '', fmtDate(l.createdAt), ...settings.customFields.map((c) => formatFieldValue(c, l.customFields?.[c.key], money).replace(/^—$/, ''))]),
      ]);
    } catch (e: any) { toast.error(e.message); }
  };

  const toggleAll = () => { setAllMatching(false); setSelected((s) => (data && s.size === data.leads.length ? new Set() : new Set(data?.leads.map((l) => l._id)))); };
  const toggle = (id: string) => { setAllMatching(false); setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; }); };
  const allOnPage = !!data && data.leads.length > 0 && selected.size === data.leads.length;
  const overdue = (l: Lead) => l.reminder && new Date(l.reminder) < new Date() && stageOf(l.pipeline)?.type === 'open';

  const st = data?.stats;
  const rnrKey = settings.stages.find((s) => /rnr/i.test(s.key) || /rnr/i.test(s.label))?.key;
  const demoKey = settings.stages.find((s) => /demo/i.test(s.key) || /demo/i.test(s.label))?.key;

  const kpis = st ? [
    { label: `Total ${L.leads}`, value: st.total, icon: <Icons.User className="h-4 w-4 text-brand-600" />, bg: 'bg-brand-50', onClick: () => setFilters({}) },
    { label: firstTemp?.label || 'Hot', value: firstTemp ? (st.byTemperature[firstTemp.key] || 0) : 0, icon: <Icons.Flame className="h-4 w-4 text-rose-500" />, bg: 'bg-rose-50', onClick: () => firstTemp && setFilters((f) => ({ ...f, temperatures: [firstTemp.key] })) },
    { label: secondTemp?.label || 'Warm', value: secondTemp ? (st.byTemperature[secondTemp.key] || 0) : 0, icon: <Icons.Sun className="h-4 w-4 text-amber-500" />, bg: 'bg-amber-50', onClick: () => secondTemp && setFilters((f) => ({ ...f, temperatures: [secondTemp.key] })) },
    { label: demoKey ? (stageOf(demoKey)?.label || 'Demo Booked') : 'Due Today', value: demoKey ? (st.byStage[demoKey] || 0) : (st.dueToday || 0), icon: <Icons.Calendar className="h-4 w-4 text-red-500" />, bg: 'bg-red-50', onClick: () => demoKey ? pickView(`stage:${demoKey}`) : pickView('today') },
    { label: 'No Remarks', value: st.noRemarks || 0, icon: <Icons.Ban className="h-4 w-4 text-slate-500" />, bg: 'bg-slate-100', onClick: () => setFilters((f) => ({ ...f, noRemarks: true })) },
    { label: 'Responded', value: st.responded || 0, icon: <Icons.Target className="h-4 w-4 text-purple-600" />, bg: 'bg-purple-50', onClick: () => setFilters({}) },
    { label: rnrKey ? 'RNR' : 'Overdue', value: rnrKey ? (st.byStage[rnrKey] || 0) : st.overdueReminders, icon: <Icons.PhoneMissed className="h-4 w-4 text-indigo-600" />, bg: 'bg-indigo-50', onClick: () => rnrKey ? pickView(`stage:${rnrKey}`) : setFilters((f) => ({ ...f, reminderOverdue: true })) },
    { label: `Qualified ${L.leads}`, value: st.qualified || 0, icon: <Icons.ShieldCheck className="h-4 w-4 text-emerald-600" />, bg: 'bg-emerald-50', onClick: () => pickView('won') },
  ] : [];

  // Group reminders by assigned staff for Follow-up Dashboard
  const reminderGroups = useMemo(() => {
    if (view !== 'reminders' || !data?.leads) return [];
    const map = new Map<string, Lead[]>();
    for (const l of data.leads) {
      const rep = l.assignedTo || 'Unassigned';
      map.set(rep, [...(map.get(rep) || []), l]);
    }
    return [...map.entries()];
  }, [view, data?.leads]);

  const reminderBadge = (rem?: string | null) => {
    if (!rem) return null;
    const diffMs = Date.now() - new Date(rem).getTime();
    const days = Math.floor(diffMs / 86400000);
    if (diffMs > 0) {
      return { text: `${Math.max(1, days)}D OVERDUE`, cls: 'bg-rose-50 text-rose-600 border border-rose-200' };
    }
    if (new Date(rem).toDateString() === new Date().toDateString()) {
      return { text: 'TODAY', cls: 'bg-amber-50 text-amber-700 border border-amber-200' };
    }
    return { text: 'UPCOMING', cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200' };
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      {/* Top Action & Tabs Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 bg-white p-1 shadow-sm">
            {builtIn.map((v: any) => (
              <button
                key={v.id}
                onClick={() => pickView(v.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  view === v.id ? 'bg-brand-50 text-brand-700 shadow-xs' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {v.icon}
                <span>{v.label}</span>
              </button>
            ))}
          </div>
          {views.map((v) => (
            <span key={v._id} className="group inline-flex items-center rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 shadow-sm">
              <button onClick={() => applySaved(v)} className="rounded-l-xl px-3 py-1.5 hover:bg-slate-50" title={v.shared ? 'Shared view' : 'Your view'}>★ {v.name}</button>
              {(v.owner === user.username || isAdmin) && <button onClick={() => deleteView(v)} className="rounded-r-xl px-2 py-1.5 text-slate-300 hover:text-red-500"><Icons.X className="h-3 w-3" /></button>}
            </span>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button className={`btn-secondary btn-sm rounded-xl shadow-sm ${nFilters ? '!border-brand-500 !bg-brand-50/50 !text-brand-700' : ''}`} onClick={() => setShowFilters(true)}>
            <Icons.Filter className="h-3.5 w-3.5" /> Filter{nFilters ? <span className="ml-1 rounded-full bg-brand-600 px-1.5 text-[10px] font-bold text-white">{nFilters}</span> : null}
          </button>
          {nFilters > 0 && <button className="btn-ghost btn-sm rounded-lg" onClick={() => setFilters({})}>Clear</button>}
          <select className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm focus:border-brand-500 focus:outline-none" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}>
            {SORTS.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}
          </select>
          {isAdmin && !purchased && (
            <button className="btn-secondary btn-sm rounded-xl shadow-sm" onClick={distribute} title="Round-robin all unassigned leads">
              <Icons.UserCheck className="h-3.5 w-3.5 text-slate-500" /> Distribute
            </button>
          )}
          {canExport && (
            <button className="btn-secondary btn-sm rounded-xl shadow-sm" onClick={exportCsv}>
              <Icons.Download className="h-3.5 w-3.5 text-slate-500" /> Export
            </button>
          )}
          {!purchased && (
            <button className="btn-secondary btn-sm rounded-xl shadow-sm" onClick={() => setShowImport(true)}>
              <Icons.Upload className="h-3.5 w-3.5 text-slate-500" /> Import
            </button>
          )}
          <button className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm hover:bg-slate-50" onClick={() => load()} title="Refresh">
            <Icons.RefreshCcw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Tab-scoped KPI Cards */}
      {st && view === 'reminders' ? (
        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm lg:grid-cols-4">
          <div className="flex items-center gap-3.5 border-r border-slate-100 pr-3 last:border-0">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Icons.Calendar className="h-5 w-5" /></span>
            <div><p className="text-xs text-slate-400">Total Reminders</p><p className="text-xl font-extrabold text-slate-900">{st.total}</p></div>
          </div>
          <div className="flex items-center gap-3.5 border-r border-slate-100 pr-3 last:border-0">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-500"><Icons.PhoneMissed className="h-5 w-5" /></span>
            <div><p className="text-xs text-slate-400">Overdue</p><p className="text-xl font-extrabold text-slate-900">{st.overdueReminders}</p></div>
          </div>
          <div className="flex items-center gap-3.5 border-r border-slate-100 pr-3 last:border-0">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-500"><Icons.Calendar className="h-5 w-5" /></span>
            <div><p className="text-xs text-slate-400">Today</p><p className="text-xl font-extrabold text-slate-900">{st.dueToday || 0}</p></div>
          </div>
          <div className="flex items-center gap-3.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><Icons.RefreshCcw className="h-5 w-5" /></span>
            <div><p className="text-xs text-slate-400">Upcoming</p><p className="text-xl font-extrabold text-slate-900">{st.upcoming || 0}</p></div>
          </div>
        </div>
      ) : st && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
          {kpis.map((k) => (
            <button
              key={k.label}
              onClick={k.onClick}
              className="flex flex-col items-start rounded-2xl border border-slate-200/80 bg-white p-3.5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md"
            >
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${k.bg}`}>{k.icon}</span>
              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="text-2xl font-extrabold tracking-tight text-slate-900">{Number(k.value || 0).toLocaleString()}</span>
                <span className="truncate text-[11px] font-medium text-slate-400">{L.leads}</span>
              </div>
              <span className="mt-0.5 truncate text-xs font-medium text-slate-500">{k.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Stage Chips (Pipeline of current tab's leads) */}
      {st && view !== 'reminders' && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => pickView(baseView)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold shadow-xs transition ${
              !activeStage ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <span>All stages</span>
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
              {purchased ? stages.reduce((n, s) => n + (st.byStage[s.key] || 0), 0) : st.total}
            </span>
          </button>
          {stages.map((s) => (
            <button
              key={s.key}
              onClick={() => pickView(`stage:${s.key}`)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold shadow-xs transition ${
                activeStage === s.key ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
              <span>{s.label}</span>
              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">{st.byStage[s.key] || 0}</span>
            </button>
          ))}
        </div>
      )}

      {/* Bulk Bar */}
      {canBulk && selected.size > 0 && (
        <div className="sticky top-0 z-20 flex flex-wrap items-center gap-2.5 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm text-slate-800 shadow-sm">
          <span className="inline-flex items-center rounded-lg bg-brand-600 px-2.5 py-1 text-xs font-bold text-white shadow-xs">
            {allMatching ? data?.total : selected.size} selected
          </span>
          {!allMatching && data && data.total > data.leads.length && selected.size === data.leads.length && (
            <button className="text-xs font-semibold text-brand-700 underline hover:text-brand-800" onClick={() => setAllMatching(true)}>
              Select all {data.total.toLocaleString()}
            </button>
          )}
          <span className="mx-1 h-4 w-px bg-brand-200" />
          <select className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs focus:border-brand-500 focus:outline-none" value="" onChange={(e) => e.target.value && bulk('stage', e.target.value)}>
            <option value="">Move to stage…</option>
            {settings.stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          {isAdmin && (
            <select className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs focus:border-brand-500 focus:outline-none" value="" onChange={(e) => e.target.value && bulk('assign', e.target.value)}>
              <option value="">Assign to…</option>
              {reps.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          )}
          <button className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50" onClick={addTag}>+ Tag</button>
          {isAdmin && <button className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-rose-700" onClick={() => bulk('delete')}>Delete</button>}
          <button className="ml-auto rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-white/70 hover:text-slate-900" onClick={() => { setSelected(new Set()); setAllMatching(false); }}>Clear</button>
        </div>
      )}

      {/* Main Content: Follow-up Dashboard (Reminder tab) OR Leads Table */}
      {error ? (
        <ErrorBox message={error} onRetry={() => load()} />
      ) : !data ? (
        <Loading />
      ) : data.leads.length === 0 ? (
        <Empty
          title={`No ${L.leads.toLowerCase()} found`}
          hint={nFilters || q ? 'Try clearing the search or filters.' : purchased ? 'Move a lead to a “won” stage and it shows up here.' : `Add your first ${L.lead.toLowerCase()}, import a sheet, or connect Meta lead ads.`}
          action={!purchased && !nFilters && !q ? <button className="btn-primary rounded-xl" onClick={() => setShowAdd(true)}>Add {L.lead}</button> : undefined}
        />
      ) : view === 'reminders' ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Follow-up Dashboard</h2>
              <p className="text-xs text-slate-400">Reminders categorized by assigned staff member.</p>
            </div>
            <span className="rounded-full bg-brand-600 px-3.5 py-1 text-xs font-bold text-white shadow-sm">
              {data.total} REMINDERS
            </span>
          </div>

          {reminderGroups.map(([repName, items]) => (
            <div key={repName} className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-900 text-xs font-bold text-white">
                  {repName.charAt(0).toUpperCase()}
                </span>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-800">{repName}</span>
                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">{items.length}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((l) => {
                  const rb = reminderBadge(l.reminder);
                  return (
                    <div
                      key={l._id}
                      onClick={() => setOpen(l._id)}
                      className="flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:border-brand-200 hover:shadow-md"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <Avatar name={l.name || l.phone} size={36} />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-slate-900">{l.name || '—'}</p>
                              <p className="flex items-center gap-1 text-xs text-slate-500">
                                <span>{l.phone}</span>
                                <Icons.WhatsApp className="h-3 w-3 text-emerald-500" />
                              </p>
                            </div>
                          </div>
                          {rb && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${rb.cls}`}>{rb.text}</span>}
                        </div>
                        <div className="mt-3 space-y-1 text-xs text-slate-600">
                          <p className="flex items-center gap-1.5">
                            <Icons.Calendar className="h-3.5 w-3.5 text-slate-400" />
                            <span>{l.reminder ? fmtDate(l.reminder, true) : '—'}</span>
                          </p>
                          <p className="flex items-center gap-1.5 text-slate-500">
                            <Icons.Settings className="h-3.5 w-3.5 text-slate-400" />
                            <span className="truncate">{l.product || l.source || 'General Enquiry'}</span>
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-brand-600">OPEN HISTORY →</span>
                        <span className="text-slate-400"><Icons.Edit className="h-3.5 w-3.5" /></span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className={`overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm ${loading ? 'opacity-60' : ''}`}>
          <table className="w-full min-w-[960px] text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-bold text-slate-500">
              <tr>
                <th className="w-10 px-4 py-3"><input type="checkbox" checked={allOnPage} onChange={toggleAll} /></th>
                <th className="px-3 py-3">{L.leads}</th>
                <th className="px-3 py-3">{L.product}</th>
                <th className="px-3 py-3">Source</th>
                <th className="px-3 py-3">Status &amp; Pipeline</th>
                <th className="px-3 py-3">Activity &amp; Remarks</th>
                <th className="px-3 py-3">Reminder</th>
                {isAdmin && <th className="px-3 py-3">Assigned To</th>}
                {purchased && <th className="px-3 py-3">Deal</th>}
                {listCols.map((c) => <th key={c.key} className="px-3 py-3">{c.label}</th>)}
                <th className="px-4 py-3 text-right">AI Assist</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.leads.map((l) => {
                const stObj = stageOf(l.pipeline);
                const tp = tempOf(l.temperature);
                const remCount = l.remarks?.length || 0;
                const last = remCount ? l.remarks![remCount - 1] : null;
                return (
                  <tr key={l._id} className="cursor-pointer hover:bg-slate-50/70" onClick={() => setOpen(l._id)}>
                    <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" checked={selected.has(l._id)} onChange={() => toggle(l._id)} />
                    </td>
                    <td className="px-3 py-3.5">
                      <p className="font-semibold text-slate-900">{l.name || '—'}</p>
                      <p className="flex items-center gap-1 text-xs text-slate-500">
                        <span>{l.phone}</span>
                        <Icons.WhatsApp className="h-3 w-3 text-emerald-500" />
                      </p>
                      <p className="text-[11px] text-slate-400">{fmtDate(l.createdAt, true)}</p>
                    </td>
                    <td className="px-3 py-3.5 text-xs">
                      <p className="font-semibold text-slate-800">{l.product || 'General'}</p>
                      <p className="text-slate-400">{l.company || l.city || 'N/A'}</p>
                    </td>
                    <td className="px-3 py-3.5 text-xs font-medium text-slate-700">{l.source || '—'}</td>
                    <td className="px-3 py-3.5">
                      {tp && (
                        <span
                          className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                          style={{ backgroundColor: `${tp.color}1a`, color: tp.color }}
                        >
                          {tp.label}
                        </span>
                      )}
                      <p className="mt-1 flex items-center gap-1 text-xs text-slate-600">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: stObj?.color || '#94a3b8' }} />
                        <span>{stObj?.label || l.pipeline}</span>
                      </p>
                    </td>
                    <td className="px-3 py-3.5 text-xs">
                      <p className="text-slate-400">Added: {fmtDate(l.createdAt, true)}</p>
                      {last && <p className="text-slate-500">Recent: {fmtDate(last.timestamp, true)}</p>}
                      <p className={`mt-0.5 font-semibold ${remCount ? 'text-brand-600' : 'text-slate-300'}`}>
                        + {remCount} REMARKS
                      </p>
                    </td>
                    <td className={`whitespace-nowrap px-3 py-3.5 text-xs ${overdue(l) ? 'font-semibold text-red-600' : 'text-slate-600'}`}>
                      {l.reminder ? fmtDate(l.reminder, true) : '—'}
                    </td>
                    {isAdmin && (
                      <td className="px-3 py-3.5 text-xs">
                        {l.assignedTo ? (
                          <div className="flex items-center gap-2">
                            <Avatar name={l.assignedTo} size={24} />
                            <span className="font-medium text-slate-700">{l.assignedTo}</span>
                          </div>
                        ) : (
                          <span className="text-amber-600">Unassigned</span>
                        )}
                      </td>
                    )}
                    {purchased && <td className="px-3 py-3.5 text-xs font-semibold text-slate-800">{l.deal?.value ? money(l.deal.value) : '—'}</td>}
                    {listCols.map((c) => <td key={c.key} className="max-w-[160px] truncate px-3 py-3.5 text-xs text-slate-600">{formatFieldValue(c, l.customFields?.[c.key], money)}</td>)}
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setOpen(l._id); }}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 shadow-2xs hover:bg-slate-50"
                      >
                        AI CHAT
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {data && data.pages > 1 && <div className="mt-3"><Pagination page={page} pages={data.pages} total={data.total} limit={LIMIT} onPage={setPage} /></div>}

      <FilterPanel open={showFilters} filters={filters} onApply={(f) => { setFilters(f); setPage(1); }} onClose={() => setShowFilters(false)} onSaveView={saveView} hideStage={purchased} />
      {open && <LeadDrawer leadId={open} onClose={() => setOpen(null)} onChanged={() => { load(true); }} />}
      {showAdd && <LeadFormModal onClose={() => setShowAdd(false)} onCreated={(l) => { setShowAdd(false); load(); setOpen(l._id); }} />}
      {showImport && <ImportModal onClose={() => setShowImport(false)} onDone={() => load()} />}
    </div>
  );
};

export default LeadsView;
