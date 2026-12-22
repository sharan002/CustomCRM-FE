import type { DashboardLayout, DashboardLayoutItem } from '../types';

export const DEFAULT_BLOCKS: DashboardLayoutItem[] = [
  { id: 'filter-bar', enabled: true },
  { id: 'kpi-grid', enabled: true },
  { id: 'lead-source', enabled: true },
  { id: 'top-products', enabled: true },
  { id: 'pipeline-matrix', enabled: true },
  { id: 'ai-summary', enabled: true },
];

export const DEFAULT_KPIS: DashboardLayoutItem[] = [
  { id: 'total', enabled: true },
  { id: 'temp-1', enabled: true },
  { id: 'temp-2', enabled: true },
  { id: 'due-today', enabled: true },
  { id: 'no-remarks', enabled: true },
  { id: 'responded', enabled: true },
  { id: 'overdue', enabled: true },
  { id: 'qualified', enabled: true },
];

export const DEFAULT_TABS: DashboardLayoutItem[] = [
  { id: 'all', enabled: true },
  { id: 'unassigned', enabled: true },
  { id: 'reminders', enabled: true },
  { id: 'noRemarks', enabled: true },
  { id: 'won', enabled: true },
  { id: 'lost', enabled: true },
];

function mergeList(saved: DashboardLayoutItem[] | undefined, defaults: DashboardLayoutItem[]): DashboardLayoutItem[] {
  if (!Array.isArray(saved) || saved.length === 0) return defaults.map((d) => ({ ...d }));
  const allowed = new Set(defaults.map((d) => d.id));
  const seen = new Set<string>();
  const out: DashboardLayoutItem[] = [];
  for (const item of saved) {
    if (!allowed.has(item.id) || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push({ id: item.id, enabled: item.enabled !== false });
  }
  for (const d of defaults) {
    if (!seen.has(d.id)) out.push({ ...d });
  }
  return out;
}

export function normalizeDashboardLayout(layout?: DashboardLayout): Required<DashboardLayout> {
  return {
    blocks: mergeList(layout?.blocks, DEFAULT_BLOCKS),
    kpis: mergeList(layout?.kpis, DEFAULT_KPIS),
    tabs: mergeList(layout?.tabs, DEFAULT_TABS),
  };
}
