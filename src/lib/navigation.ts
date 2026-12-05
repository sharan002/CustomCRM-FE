// The sidebar: built-in screens + custom modules + published AI Studio pages, arranged by Settings → Menus & modules
// (settings.navigation). Same rule as the backend (services/aiCustomize.js → effectiveNav): menus listed in
// settings.navigation.items come first, in that order, with their custom name and visibility; every other menu keeps
// its default place, visible. Hiding only removes a menu from the sidebar: who may open a screen is decided by its roles.
import { Icons } from '../components/Icons';
import type { Role, Settings, WorkspaceFeature } from '../types';

export type IconName = keyof typeof Icons;
export interface Menu {
  id: string;               // 'leads' | 'mod:<key>' | 'ext:<pageId>'
  name: string;             // default name
  label: string;            // what the sidebar shows (custom name or default)
  customLabel: string;      // '' = default
  icon: IconName;
  roles: Role[];
  group: 'main' | 'apps';
  feature?: WorkspaceFeature;
  kind: 'builtin' | 'module' | 'page';
  visible: boolean;
}

// Keep in step with backend/config/navigation.js (BUILTIN_MENUS). The app has a screen for every id.
const BUILTIN: Omit<Menu, 'label' | 'customLabel' | 'kind' | 'visible'>[] = [
  { id: 'dashboard', name: 'Dashboard', icon: 'LayoutGrid', roles: ['admin', 'user'], group: 'main' },
  { id: 'leads', name: 'Leads', icon: 'Members', roles: ['admin', 'user'], group: 'main' },
  { id: 'purchased', name: 'Purchased', icon: 'ShoppingBag', roles: ['admin', 'user'], group: 'main' },
  { id: 'revenue', name: 'Revenue', icon: 'DollarSign', roles: ['admin', 'user'], group: 'main' },
  { id: 'notes', name: 'Notes & Sheets', icon: 'FileText', roles: ['admin', 'user', 'hr'], group: 'main' },
  { id: 'daily-report', name: 'Daily Report', icon: 'DailyReportIcon', roles: ['admin', 'user'], group: 'main' },
  { id: 'statistics', name: 'Statistics', icon: 'BarChart3', roles: ['admin', 'user'], group: 'main' },
  { id: 'ai-mentor', name: 'AI Mentor', icon: 'Bot', roles: ['admin', 'user'], group: 'main' },
  { id: 'sales-training', name: 'Sales Training', icon: 'Presentation', roles: ['admin', 'user'], group: 'main' },
  { id: 'employees', name: 'Employees', icon: 'UserCheck', roles: ['admin', 'hr'], group: 'main', feature: 'attendance' },
  { id: 'hr-management', name: 'HR Management', icon: 'UserCog', roles: ['admin'], group: 'main' },
  { id: 'hr-portal', name: 'HR Portal', icon: 'Briefcase', roles: ['admin', 'hr'], group: 'main', feature: 'hr' },
  { id: 'review-meeting', name: 'Review Meeting', icon: 'CalendarCheck', roles: ['admin', 'user'], group: 'main' },
  { id: 'team-chat', name: 'Team Chat', icon: 'MessageSquare', roles: ['admin', 'user', 'hr'], group: 'main' },
  { id: 'whatsapp', name: 'WhatsApp Manager', icon: 'WhatsApp', roles: ['admin', 'user'], group: 'apps', feature: 'whatsapp' },
  { id: 'meta-ads', name: 'Meta Ads Manager', icon: 'Meta', roles: ['admin'], group: 'apps', feature: 'metaAds' },
];

export const iconOf = (name: string | undefined, fallback: IconName = 'Layers'): IconName =>
  (name && Object.prototype.hasOwnProperty.call(Icons, name) ? name : fallback) as IconName;

/** Every menu this workspace has (plan features applied), in display order, with names and visibility. */
export function arrangeMenus(settings: Settings): Menu[] {
  const features = settings.workspace?.features;
  const featureOn = (f?: WorkspaceFeature) => !f || !features || features[f] !== false;
  const catalog: Omit<Menu, 'label' | 'customLabel' | 'visible'>[] = [
    ...BUILTIN.filter((m) => featureOn(m.feature)).map((m) => ({
      ...m, kind: 'builtin' as const,
      name: m.id === 'leads' ? settings.labels.leads || m.name : m.id === 'purchased' ? settings.labels.purchased || m.name : m.name,
    })),
    ...(settings.modules || []).map((m) => ({
      id: `mod:${m.key}`, name: m.label, icon: iconOf(m.icon), roles: m.roles, group: 'main' as const, kind: 'module' as const,
    })),
    ...(featureOn('studio') ? settings.extensions?.pages || [] : []).map((p) => ({
      id: `ext:${p.id}`, name: p.title, icon: iconOf(p.icon), roles: ['admin', 'user', 'hr'] as Role[], group: 'main' as const, kind: 'page' as const, feature: 'studio' as const,
    })),
  ];
  const byId = new Map(catalog.map((m) => [m.id, m]));
  const listed = (settings.navigation?.items || []).filter((it) => byId.has(it.id));
  const seen = new Set(listed.map((it) => it.id));
  const ordered = [...listed, ...catalog.filter((m) => !seen.has(m.id)).map((m) => ({ id: m.id, label: '', visible: true }))];
  return ordered.map((it) => {
    const m = byId.get(it.id)!;
    return { ...m, customLabel: it.label || '', label: it.label || m.name, visible: it.visible !== false };
  });
}
