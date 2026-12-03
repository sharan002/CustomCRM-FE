import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { NavContext } from '../App';
import { Avatar, Badge, Empty, ErrorBox, Loading, PageHeader, Pagination, confirmDialog, toast } from '../components/ui';
import { Icons } from '../components/Icons';
import { FilterPanel, countActiveFilters } from '../components/FilterPanel';
import { LeadDrawer } from '../components/LeadDrawer';
import { LeadFormModal } from '../components/LeadFormModal';
import { ImportModal } from '../components/ImportModal';
import { formatFieldValue } from '../components/CustomFieldInput';
import { downloadCsv, fmtDate, timeAgo } from '../lib/format';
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
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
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

  // debounce search
  useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [search]);

  const loadViews = useCallback(() => { api.views().then((r) => setViews(r.views)).catch(() => {}); }, []);
  useEffect(loadViews, [loadViews]);
  useEffect(() => { if (isAdmin) api.users().then((r) => setReps(r.users.filter((u) => u.role === 'user').map((u) => u.username))).catch(() => {}); }, [isAdmin]);

  const [sf, sd] = sort.split(':');
  const body = useMemo(() => ({ view, search: q, filters, sort: { field: sf, dir: sd } }), [view, q, filters, sf, sd]);

  const load = useCallback(async (keepSelection = false) => {
    const id = ++reqId.current; setLoading(true);
    try {
      const r = await api.queryLeads({ ...body, page, limit: LIMIT, includeStats: true });
      if (id !== reqId.current) return; // a newer request superseded this one
      setData({ leads: r.leads, total: r.total, pages: r.pages, stats: r.stats }); setError('');
      if (!keepSelection) { setSelected(new Set()); setAllMatching(false); }
    } catch (e: any) { if (id === reqId.current) setError(e.message); } finally { if (id === reqId.current) setLoading(false); }
  }, [body, page]);
  useEffect(() => { load(); }, [load]);

  // keep the list fresh when a lead arrives/updates elsewhere
  useEffect(() => { const h = () => load(true); window.addEventListener('crm:lead-event', h); return () => window.removeEventListener('crm:lead-event', h); }, [load]);

  const stages = useMemo(() => (purchased ? settings.stages.filter((s) => s.type === 'won') : settings.stages), [settings.stages, purchased]);
  const activeStage = view.startsWith('stage:') ? view.slice(6) : '';
  const listCols = settings.customFields.filter((c) => c.showInList);
  const nFilters = countActiveFilters(filters);

  const builtIn = purchased ? [{ id: 'won', label: 'All' }] : [
    { id: 'all', label: `All ${settings.labels.leads}` }, { id: 'active', label: 'Open' }, { id: 'today', label: 'Due today' },
    { id: 'reminders', label: 'With follow-up' }, ...(isAdmin ? [{ id: 'unassigned', label: 'Unassigned' }] : []),
    { id: 'won', label: settings.labels.purchased }, { id: 'lost', label: 'Lost' }, { id: 'junk', label: 'Junk' },
  ];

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
    if (action === 'delete' && !(await confirmDialog({ title: `Delete ${n} ${settings.labels.leads.toLowerCase()}?`, message: 'This cannot be undone.', danger: true, confirmLabel: 'Delete' }))) return;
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
        ['Name', 'Phone', 'Email', 'Company', 'City', 'Source', settings.labels.product, 'Stage', 'Temperature', settings.labels.rep, 'Follow-up', 'Created', ...settings.customFields.map((c) => c.label)],
        ...rows.map((l) => [l.name, l.phone, l.email, l.company, l.city, l.source, l.product, stageOf(l.pipeline)?.label || l.pipeline, tempOf(l.temperature)?.label || '', l.assignedTo, l.reminder ? fmtDate(l.reminder, true) : '', fmtDate(l.createdAt), ...settings.customFields.map((c) => formatFieldValue(c, l.customFields?.[c.key], money).replace(/^—$/, ''))]),
      ]);
    } catch (e: any) { toast.error(e.message); }
  };

  const toggleAll = () => { setAllMatching(false); setSelected((s) => (data && s.size === data.leads.length ? new Set() : new Set(data?.leads.map((l) => l._id)))); };
  const toggle = (id: string) => { setAllMatching(false); setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; }); };
  const allOnPage = !!data && data.leads.length > 0 && selected.size === data.leads.length;
  const overdue = (l: Lead) => l.reminder && new Date(l.reminder) < new Date() && stageOf(l.pipeline)?.type === 'open';

  return (
    <div className="mx-auto max-w-[1500px] p-4 sm:p-6">
      <PageHeader
        title={purchased ? settings.labels.purchased : settings.labels.leads}
        subtitle={data ? `${data.total.toLocaleString()} ${data.total === 1 ? settings.labels.lead.toLowerCase() : settings.labels.leads.toLowerCase()}` : undefined}
        actions={<>
          {isAdmin && !purchased && <button className="btn-secondary" onClick={distribute} title="Round-robin all unassigned leads"><Icons.UserCheck className="h-4 w-4" /> Distribute</button>}
          <button className="btn-secondary" onClick={exportCsv}><Icons.Download className="h-4 w-4" /> Export</button>
          {!purchased && <button className="btn-secondary" onClick={() => setShowImport(true)}><Icons.Upload className="h-4 w-4" /> Import</button>}
          {!purchased && <button className="btn-primary" onClick={() => setShowAdd(true)}><Icons.Plus className="h-4 w-4" /> Add {settings.labels.lead}</button>}
        </>}
      />

      {/* views */}
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {builtIn.map((v) => (
          <button key={v.id} onClick={() => pickView(v.id)} className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${view === v.id ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>{v.label}</button>
        ))}
        {views.length > 0 && <span className="mx-1 h-5 w-px bg-slate-200" />}
        {views.map((v) => (
          <span key={v._id} className="group inline-flex items-center rounded-full bg-white text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
            <button onClick={() => applySaved(v)} className="rounded-l-full px-3 py-1.5 hover:bg-slate-50" title={v.shared ? 'Shared view' : 'Your view'}>★ {v.name}</button>
            {(v.owner === user.username || isAdmin) && <button onClick={() => deleteView(v)} className="rounded-r-full px-1.5 py-1.5 text-slate-300 hover:text-red-500"><Icons.X className="h-3 w-3" /></button>}
          </span>
        ))}
      </div>

      {/* toolbar */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Icons.Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input !pl-9" placeholder="Search name, phone, email, company…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <button className={`btn-secondary ${nFilters ? '!border-brand-500 !text-brand-700' : ''}`} onClick={() => setShowFilters(true)}><Icons.Filter className="h-4 w-4" /> Filters{nFilters ? <span className="ml-1 rounded-full bg-brand-600 px-1.5 text-[10px] font-bold text-white">{nFilters}</span> : null}</button>
        {nFilters > 0 && <button className="btn-ghost btn-sm" onClick={() => setFilters({})}>Clear</button>}
        <select className="input !w-auto" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}>{SORTS.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}</select>
        <button className="btn-ghost" onClick={() => load()} title="Refresh"><Icons.RefreshCcw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
      </div>

      {/* stage chips with counts */}
      {data?.stats && (
        <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
          <button onClick={() => pickView(baseView)} className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold ${!activeStage ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600'}`}>All stages <span className="ml-1 text-slate-400">{purchased ? stages.reduce((n, s) => n + (data.stats!.byStage[s.key] || 0), 0) : data.stats.total}</span></button>
          {stages.map((s) => (
            <button key={s.key} onClick={() => pickView(`stage:${s.key}`)} className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${activeStage === s.key ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600'}`}>
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />{s.label}<span className="text-slate-400">{data.stats!.byStage[s.key] || 0}</span>
            </button>
          ))}
          {data.stats.overdueReminders > 0 && !purchased && <span className="shrink-0 self-center text-xs font-semibold text-red-600">⏰ {data.stats.overdueReminders} overdue follow-ups</span>}
        </div>
      )}

      {/* bulk bar */}
      {selected.size > 0 && (
        <div className="sticky top-0 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white shadow-lg">
          <span className="font-semibold">{allMatching ? data?.total : selected.size} selected</span>
          {!allMatching && data && data.total > data.leads.length && selected.size === data.leads.length && <button className="underline" onClick={() => setAllMatching(true)}>Select all {data.total.toLocaleString()}</button>}
          <span className="mx-1 h-4 w-px bg-white/30" />
          <select className="rounded bg-white/10 px-2 py-1 text-xs" value="" onChange={(e) => e.target.value && bulk('stage', e.target.value)}><option value="">Move to stage…</option>{settings.stages.map((s) => <option key={s.key} value={s.key} className="text-slate-900">{s.label}</option>)}</select>
          <select className="rounded bg-white/10 px-2 py-1 text-xs" value="" onChange={(e) => e.target.value && bulk('temperature', e.target.value)}><option value="">Temperature…</option>{settings.temperatures.map((t) => <option key={t.key} value={t.key} className="text-slate-900">{t.label}</option>)}</select>
          {isAdmin && <select className="rounded bg-white/10 px-2 py-1 text-xs" value="" onChange={(e) => e.target.value && bulk('assign', e.target.value)}><option value="">Assign to…</option>{reps.map((r) => <option key={r} value={r} className="text-slate-900">{r}</option>)}</select>}
          <button className="rounded bg-white/10 px-2 py-1 text-xs hover:bg-white/20" onClick={addTag}>+ Tag</button>
          {isAdmin && <button className="rounded bg-red-500/80 px-2 py-1 text-xs hover:bg-red-500" onClick={() => bulk('delete')}>Delete</button>}
          <button className="ml-auto text-xs underline" onClick={() => { setSelected(new Set()); setAllMatching(false); }}>Clear</button>
        </div>
      )}

      {/* table */}
      {error ? <ErrorBox message={error} onRetry={() => load()} /> : !data ? <Loading /> : data.leads.length === 0 ? (
        <Empty title={`No ${settings.labels.leads.toLowerCase()} found`} hint={nFilters || q ? 'Try clearing the search or filters.' : purchased ? 'Move a lead to a “won” stage and it shows up here.' : `Add your first ${settings.labels.lead.toLowerCase()}, import a sheet, or connect Meta lead ads.`}
          action={!purchased && !nFilters && !q ? <button className="btn-primary" onClick={() => setShowAdd(true)}>Add {settings.labels.lead}</button> : undefined} />
      ) : (
        <div className={`overflow-x-auto rounded-xl border border-slate-200 bg-white ${loading ? 'opacity-60' : ''}`}>
          <table className="w-full min-w-[900px] text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-10 px-3 py-2.5"><input type="checkbox" checked={allOnPage} onChange={toggleAll} /></th>
                <th className="px-3 py-2.5">{settings.labels.lead}</th><th className="px-3 py-2.5">Stage</th>
                <th className="px-3 py-2.5">Source / {settings.labels.product}</th>
                {isAdmin && <th className="px-3 py-2.5">{settings.labels.rep}</th>}
                {purchased && <th className="px-3 py-2.5">Deal</th>}
                {listCols.map((c) => <th key={c.key} className="px-3 py-2.5">{c.label}</th>)}
                <th className="px-3 py-2.5">Follow-up</th><th className="px-3 py-2.5">Last remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.leads.map((l) => {
                const st = stageOf(l.pipeline); const tp = tempOf(l.temperature); const last = l.remarks?.[l.remarks.length - 1];
                return (
                  <tr key={l._id} className="cursor-pointer hover:bg-slate-50/70" onClick={() => setOpen(l._id)}>
                    <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={selected.has(l._id)} onChange={() => toggle(l._id)} /></td>
                    <td className="px-3 py-2.5"><div className="flex items-center gap-2.5"><Avatar name={l.name || l.phone} size={32} />
                      <div className="min-w-0"><div className="flex items-center gap-1.5"><span className="truncate font-semibold text-slate-900">{l.name || '—'}</span>{tp && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: tp.color }} title={tp.label} />}</div>
                        <div className="text-xs text-slate-500">{l.phone}{l.company ? ` · ${l.company}` : ''}</div></div></div></td>
                    <td className="px-3 py-2.5">{st ? <Badge color={st.color}>{st.label}</Badge> : <span className="text-xs text-slate-400">{l.pipeline}</span>}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600"><div>{l.source || '—'}</div><div className="text-slate-400">{l.product || ''}</div></td>
                    {isAdmin && <td className="px-3 py-2.5 text-xs text-slate-600">{l.assignedTo || <span className="text-amber-600">Unassigned</span>}</td>}
                    {purchased && <td className="px-3 py-2.5 text-xs font-semibold text-slate-800">{l.deal?.value ? money(l.deal.value) : '—'}</td>}
                    {listCols.map((c) => <td key={c.key} className="max-w-[160px] truncate px-3 py-2.5 text-xs text-slate-600">{formatFieldValue(c, l.customFields?.[c.key], money)}</td>)}
                    <td className={`whitespace-nowrap px-3 py-2.5 text-xs ${overdue(l) ? 'font-semibold text-red-600' : 'text-slate-600'}`}>{l.reminder ? fmtDate(l.reminder, true) : '—'}</td>
                    <td className="max-w-[240px] px-3 py-2.5 text-xs text-slate-500">{last ? <><span className="line-clamp-2">{last.remark}</span><span className="text-[10px] text-slate-400">{timeAgo(last.timestamp)}</span></> : <span className="text-slate-300">No remarks</span>}</td>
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
