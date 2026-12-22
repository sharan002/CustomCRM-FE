import React, { useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { NavContext } from '../App';
import { Icons } from '../components/Icons';
import { Badge, Toggle, toast } from '../components/ui';
import { DEFAULT_BLOCKS, DEFAULT_KPIS, normalizeDashboardLayout } from '../lib/dashboardLayout';
import type { DashboardLayoutItem, DeveloperConfig } from '../types';

function reorder<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

type DevTab = 'dashboard' | 'sidebar' | 'permissions' | 'diagnostics';

const SIDEBAR_MODULES = [
  { id: 'dashboard', label: 'Dashboard', locked: true },
  { id: 'leads', label: 'Leads / Enquiries', locked: true },
  { id: 'purchased', label: 'Enrolled / Purchased' },
  { id: 'revenue', label: 'Revenue' },
  { id: 'notes', label: 'Notes & Sheets' },
  { id: 'daily-report', label: 'Daily Report' },
  { id: 'statistics', label: 'AI Statistics' },
  { id: 'ai-mentor', label: 'AI Mentor' },
  { id: 'ai-strategist', label: 'AI Strategist' },
  { id: 'sales-training', label: 'Sales Training' },
  { id: 'employees', label: 'Employees' },
  { id: 'hr-management', label: 'HR Management' },
  { id: 'hr-portal', label: 'HR Portal' },
  { id: 'review-meeting', label: 'Review Meeting' },
  { id: 'team-chat', label: 'Team Chat' },
];

const LEAD_TABS = [
  { id: 'active', label: 'Open' },
  { id: 'today', label: 'Due today' },
  { id: 'reminders', label: 'Reminder' },
  { id: 'unassigned', label: 'Unassigned' },
  { id: 'lost', label: 'Not Interested' },
  { id: 'junk', label: 'Irrelevant' },
];

export const DeveloperView: React.FC = () => {
  const { settings, refreshSettings } = useApp();
  const { go } = useContext(NavContext);
  const L = settings.labels;
  const temps = settings.temperatures;

  const [tab, setTab] = useState<DevTab>('dashboard');
  const [blocks, setBlocks] = useState<DashboardLayoutItem[]>(() => normalizeDashboardLayout(settings.dashboardLayout).blocks);
  const [kpis, setKpis] = useState<DashboardLayoutItem[]>(() => normalizeDashboardLayout(settings.dashboardLayout).kpis);

  const [moduleOrder, setModuleOrder] = useState<string[]>(() => {
    const saved = settings.developerConfig?.moduleOrder || [];
    const allIds = SIDEBAR_MODULES.map((m) => m.id);
    return [...saved.filter((id) => allIds.includes(id)), ...allIds.filter((id) => !saved.includes(id))];
  });
  const [hiddenModules, setHiddenModules] = useState<string[]>(() => settings.developerConfig?.hiddenModules || []);
  const [hiddenLeadTabs, setHiddenLeadTabs] = useState<string[]>(() => settings.developerConfig?.hiddenLeadTabs || []);
  const [defaultPageSize, setDefaultPageSize] = useState<number>(() => settings.developerConfig?.defaultPageSize || 50);
  const [permissions, setPermissions] = useState(() => ({
    allowCsvExport: settings.developerConfig?.permissions?.allowCsvExport !== false,
    allowBulkActions: settings.developerConfig?.permissions?.allowBulkActions !== false,
    allowEditPhone: settings.developerConfig?.permissions?.allowEditPhone !== false,
  }));

  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [dragBlock, setDragBlock] = useState<number | null>(null);
  const [dragKpi, setDragKpi] = useState<number | null>(null);
  const [dragMod, setDragMod] = useState<number | null>(null);

  const [diag, setDiag] = useState<{ health: any; integrations: Record<string, boolean>; webhookUrl: string } | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);

  useEffect(() => {
    const norm = normalizeDashboardLayout(settings.dashboardLayout);
    setBlocks(norm.blocks);
    setKpis(norm.kpis);
    const savedOrder = settings.developerConfig?.moduleOrder || [];
    const allIds = SIDEBAR_MODULES.map((m) => m.id);
    setModuleOrder([...savedOrder.filter((id) => allIds.includes(id)), ...allIds.filter((id) => !savedOrder.includes(id))]);
    setHiddenModules(settings.developerConfig?.hiddenModules || []);
    setHiddenLeadTabs(settings.developerConfig?.hiddenLeadTabs || []);
    setDefaultPageSize(settings.developerConfig?.defaultPageSize || 50);
    setPermissions({
      allowCsvExport: settings.developerConfig?.permissions?.allowCsvExport !== false,
      allowBulkActions: settings.developerConfig?.permissions?.allowBulkActions !== false,
      allowEditPhone: settings.developerConfig?.permissions?.allowEditPhone !== false,
    });
    setDirty(false);
  }, [settings.dashboardLayout, settings.developerConfig]);

  const loadDiagnostics = async () => {
    setDiagLoading(true);
    try {
      const [h, integ] = await Promise.all([
        fetch('/health').then((r) => r.json()).catch(() => ({ ok: false })),
        api.integrations(),
      ]);
      setDiag({ health: h, integrations: integ.integrations, webhookUrl: integ.webhookUrl });
    } catch (e: any) {
      toast.error(e.message || 'Failed to load diagnostics');
    } finally {
      setDiagLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'diagnostics' && !diag) loadDiagnostics();
  }, [tab]);

  const blockMeta: Record<string, { title: string; desc: string; width: string }> = {
    'filter-bar': { title: 'Date & Counsellor Filters', desc: 'All Time date range & All Counsellors dropdowns', width: 'Full width' },
    'kpi-grid': { title: 'KPI Summary Cards', desc: `8 metric cards (Total, ${temps[0]?.label || 'Hot'}, ${temps[1]?.label || 'Warm'}, Due Today, No Remarks, Responded, Overdue, Qualified)`, width: 'Full width' },
    'lead-source': { title: 'Lead Source', desc: `Donut chart & breakdown of ${L.leads.toLowerCase()} by source`, width: 'Half width (paired)' },
    'top-products': { title: `Top Performing ${L.product}s`, desc: `Top 5 ${L.product.toLowerCase()}s ranked by volume`, width: 'Half width (paired)' },
    'pipeline-matrix': { title: 'Pipeline Matrix', desc: 'Stage × temperature + Remark + Total breakdown table', width: '7 cols (paired)' },
    'ai-summary': { title: 'AI Generated Summary', desc: 'On-demand insights and recommendations card', width: '5 cols (paired)' },
  };

  const kpiMeta: Record<string, string> = {
    total: `Total ${L.leads}`,
    'temp-1': temps[0]?.label || 'Hot',
    'temp-2': temps[1]?.label || 'Warm',
    'due-today': 'Due Today',
    'no-remarks': 'No Remarks',
    responded: 'Responded',
    overdue: 'Overdue',
    qualified: `Qualified ${L.leads}`,
  };

  const toggleBlock = (id: string, enabled: boolean) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, enabled } : b)));
    setDirty(true);
  };

  const toggleKpi = (id: string, enabled: boolean) => {
    setKpis((prev) => prev.map((k) => (k.id === id ? { ...k, enabled } : k)));
    setDirty(true);
  };

  const saveAll = async () => {
    setBusy(true);
    try {
      const developerConfig: DeveloperConfig = {
        moduleOrder,
        hiddenModules,
        hiddenLeadTabs,
        defaultPageSize,
        permissions,
      };
      await api.saveSettings({ dashboardLayout: { blocks, kpis }, developerConfig });
      await refreshSettings();
      setDirty(false);
      toast.success('Developer configuration saved');
    } catch (e: any) {
      toast.error(e.message || 'Failed to save configuration');
    } finally {
      setBusy(false);
    }
  };

  const resetDashboard = () => {
    setBlocks(DEFAULT_BLOCKS.map((b) => ({ ...b })));
    setKpis(DEFAULT_KPIS.map((k) => ({ ...k })));
    setDirty(true);
  };

  const tabs: { id: DevTab; label: string }[] = [
    { id: 'dashboard', label: 'Dashboard Builder' },
    { id: 'sidebar', label: 'Sidebar & Leads' },
    { id: 'permissions', label: 'Permissions' },
    { id: 'diagnostics', label: 'Diagnostics' },
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-6 py-4 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-100 bg-indigo-50 text-indigo-600">
            <Icons.Code className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">Developer Control Center</h1>
            <p className="text-xs text-slate-500">Customize Dashboard, Sidebar modules, Leads permissions, API & diagnostics</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-50 p-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  tab === t.id
                    ? 'bg-white text-indigo-600 shadow-sm ring-1 ring-slate-200/70'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button className="btn-secondary btn-sm !rounded-xl" onClick={() => go('dashboard')}>Preview</button>
          <button className="btn-primary btn-sm !rounded-xl shadow-sm" disabled={busy || !dirty} onClick={saveAll}>
            {busy ? 'Saving…' : dirty ? 'Save Changes' : 'Saved'}
          </button>
        </div>
      </div>

      {tab === 'dashboard' && (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Dashboard Blocks</h2>
                <p className="text-xs text-slate-500">Drag to reorder sections or toggle visibility</p>
              </div>
              <div className="flex items-center gap-2">
                <button className="btn-ghost btn-sm !rounded-lg text-xs" onClick={resetDashboard}>Reset</button>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                  {blocks.filter((b) => b.enabled).length} / {blocks.length} active
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              {blocks.map((block, idx) => {
                const meta = blockMeta[block.id] || { title: block.id, desc: '', width: '' };
                return (
                  <div
                    key={block.id}
                    draggable
                    onDragStart={() => setDragBlock(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragBlock !== null && dragBlock !== idx) {
                        setBlocks((prev) => reorder(prev, dragBlock, idx));
                        setDirty(true);
                      }
                      setDragBlock(null);
                    }}
                    onDragEnd={() => setDragBlock(null)}
                    className={`flex items-center gap-3 rounded-xl border p-3.5 transition ${
                      dragBlock === idx ? 'border-indigo-400 bg-indigo-50/40 opacity-75' : block.enabled ? 'border-slate-200 bg-white hover:border-slate-300' : 'border-slate-100 bg-slate-50/70 opacity-65'
                    }`}
                  >
                    <div className="cursor-grab text-slate-400 hover:text-slate-600" title="Drag to reorder">
                      <Icons.GripVertical className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-800">{meta.title}</span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">{meta.width}</span>
                      </div>
                      <p className="truncate text-xs text-slate-500">{meta.desc}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30" disabled={idx === 0} onClick={() => { setBlocks((p) => reorder(p, idx, idx - 1)); setDirty(true); }}>↑</button>
                      <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30" disabled={idx === blocks.length - 1} onClick={() => { setBlocks((p) => reorder(p, idx, idx + 1)); setDirty(true); }}>↓</button>
                    </div>
                    <Toggle checked={block.enabled} onChange={(v) => toggleBlock(block.id, v)} />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">KPI Summary Cards</h2>
                <p className="text-xs text-slate-500">Drag to reorder or hide individual KPI cards</p>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                {kpis.filter((k) => k.enabled).length} / {kpis.length}
              </span>
            </div>
            <div className="space-y-2">
              {kpis.map((kpi, idx) => (
                <div
                  key={kpi.id}
                  draggable
                  onDragStart={() => setDragKpi(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragKpi !== null && dragKpi !== idx) {
                      setKpis((prev) => reorder(prev, dragKpi, idx));
                      setDirty(true);
                    }
                    setDragKpi(null);
                  }}
                  onDragEnd={() => setDragKpi(null)}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition ${
                    dragKpi === idx ? 'border-indigo-400 bg-indigo-50/40 opacity-75' : kpi.enabled ? 'border-slate-200 bg-white hover:border-slate-300' : 'border-slate-100 bg-slate-50/70 opacity-65'
                  }`}
                >
                  <div className="cursor-grab text-slate-400 hover:text-slate-600"><Icons.GripVertical className="h-4 w-4" /></div>
                  <span className="flex-1 text-sm font-medium text-slate-800">{kpiMeta[kpi.id] || kpi.id}</span>
                  <Toggle checked={kpi.enabled} onChange={(v) => toggleKpi(kpi.id, v)} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'sidebar' && (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-7">
            <div className="mb-3">
              <h2 className="text-sm font-bold text-slate-900">Sidebar Navigation Modules</h2>
              <p className="text-xs text-slate-500">Drag to reorder sidebar links or toggle optional modules for your workspace</p>
            </div>
            <div className="space-y-2">
              {moduleOrder.map((id, idx) => {
                const mod = SIDEBAR_MODULES.find((m) => m.id === id);
                if (!mod) return null;
                const enabled = !hiddenModules.includes(id);
                return (
                  <div
                    key={id}
                    draggable
                    onDragStart={() => setDragMod(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragMod !== null && dragMod !== idx) {
                        setModuleOrder((prev) => reorder(prev, dragMod, idx));
                        setDirty(true);
                      }
                      setDragMod(null);
                    }}
                    onDragEnd={() => setDragMod(null)}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 transition ${
                      dragMod === idx ? 'border-indigo-400 bg-indigo-50/40 opacity-75' : enabled ? 'border-slate-200 bg-white' : 'border-slate-100 bg-slate-50/70 opacity-65'
                    }`}
                  >
                    <div className="cursor-grab text-slate-400"><Icons.GripVertical className="h-4 w-4" /></div>
                    <span className="flex-1 text-sm font-medium text-slate-800">{mod.label}</span>
                    {mod.locked ? (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500">Core</span>
                    ) : (
                      <Toggle
                        checked={enabled}
                        onChange={(v) => {
                          setHiddenModules((prev) => (v ? prev.filter((x) => x !== id) : [...new Set([...prev, id])]));
                          setDirty(true);
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900">Leads Page Filter Tabs</h2>
              <p className="mb-3 text-xs text-slate-500">Choose which quick-filter tabs appear on the {L.leads} screen</p>
              <div className="space-y-2">
                {LEAD_TABS.map((t) => {
                  const enabled = !hiddenLeadTabs.includes(t.id);
                  return (
                    <div key={t.id} className="flex items-center justify-between rounded-xl border border-slate-200/80 px-3.5 py-2.5">
                      <span className="text-sm font-medium text-slate-800">{t.label}</span>
                      <Toggle
                        checked={enabled}
                        onChange={(v) => {
                          setHiddenLeadTabs((prev) => (v ? prev.filter((x) => x !== t.id) : [...new Set([...prev, t.id])]));
                          setDirty(true);
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900">Default Table Page Size</h2>
              <p className="mb-3 text-xs text-slate-500">Number of {L.leads.toLowerCase()} loaded per page</p>
              <select
                className="input !rounded-xl"
                value={defaultPageSize}
                onChange={(e) => { setDefaultPageSize(Number(e.target.value)); setDirty(true); }}
              >
                {[25, 50, 100, 150, 200].map((n) => <option key={n} value={n}>{n} rows per page</option>)}
              </select>
            </div>
          </div>
        </div>
      )}

      {tab === 'permissions' && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">Counsellor / {L.rep} Permissions</h2>
          <p className="mb-4 text-xs text-slate-500">Control sensitive actions for non-admin team members across the CRM</p>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
              <div className="pr-3">
                <p className="text-sm font-semibold text-slate-800">Allow CSV Export</p>
                <p className="text-xs text-slate-500">Show the Export CSV button on {L.leads}</p>
              </div>
              <Toggle checked={permissions.allowCsvExport} onChange={(v) => { setPermissions((p) => ({ ...p, allowCsvExport: v })); setDirty(true); }} />
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
              <div className="pr-3">
                <p className="text-sm font-semibold text-slate-800">Allow Bulk Actions</p>
                <p className="text-xs text-slate-500">Allow multi-select stage/tag bulk updates</p>
              </div>
              <Toggle checked={permissions.allowBulkActions} onChange={(v) => { setPermissions((p) => ({ ...p, allowBulkActions: v })); setDirty(true); }} />
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
              <div className="pr-3">
                <p className="text-sm font-semibold text-slate-800">Allow Phone Editing</p>
                <p className="text-xs text-slate-500">Allow editing lead phone numbers in drawer</p>
              </div>
              <Toggle checked={permissions.allowEditPhone} onChange={(v) => { setPermissions((p) => ({ ...p, allowEditPhone: v })); setDirty(true); }} />
            </div>
          </div>
        </div>
      )}

      {tab === 'diagnostics' && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">System Health & Integrations</h2>
              <p className="text-xs text-slate-500">Live backend health, database connectivity, and configured provider status</p>
            </div>
            <button className="btn-secondary btn-sm !rounded-xl" disabled={diagLoading} onClick={loadDiagnostics}>
              <Icons.RefreshCcw className="h-3.5 w-3.5" /> {diagLoading ? 'Checking…' : 'Refresh'}
            </button>
          </div>
          {diag ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 p-3.5">
                <span className="text-sm font-semibold text-slate-800">API Server</span>
                <Badge color={diag.health?.ok ? '#10b981' : '#ef4444'}>{diag.health?.ok ? 'Online' : 'Offline'}</Badge>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 p-3.5">
                <span className="text-sm font-semibold text-slate-800">MongoDB Database</span>
                <Badge color={diag.health?.db ? '#10b981' : '#ef4444'}>{diag.health?.db ? 'Connected' : 'Disconnected'}</Badge>
              </div>
              {Object.entries(diag.integrations || {}).map(([k, ok]) => (
                <div key={k} className="flex items-center justify-between rounded-xl border border-slate-200/80 p-3.5">
                  <span className="text-sm font-semibold capitalize text-slate-800">{k}</span>
                  <Badge color={ok ? '#10b981' : '#94a3b8'}>{ok ? 'Connected' : 'Not set'}</Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">Loading diagnostics…</p>
          )}
        </div>
      )}
    </div>
  );
};
