import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { arrangeMenus, iconOf, type Menu } from '../../lib/navigation';
import { Badge, Card, Field, Toggle, confirmDialog, toast } from '../../components/ui';
import { FieldListEditor } from '../../components/FieldListEditor';
import { Icons } from '../../components/Icons';
import type { CustomModule, Role } from '../../types';

// Keep in step with backend/config/navigation.js (MODULE_ICONS).
const MODULE_ICONS = ['Members', 'User', 'UserCheck', 'UserCog', 'UserSearch', 'Calendar', 'CalendarCheck', 'Clock', 'Briefcase', 'FileText',
  'Folder', 'Layers', 'ShoppingBag', 'MapPin', 'Target', 'Star', 'Shield', 'ShieldCheck', 'DollarSign', 'Bank', 'Grid',
  'Bell', 'Presentation', 'HardDrive', 'ScheduleTasks', 'BarChart3', 'Eye', 'Link'];

const newModule = (): CustomModule => ({
  key: '', label: '', singular: '', description: '', icon: 'Layers', roles: ['admin', 'user'], titleField: '',
  fields: [{ key: '', label: 'Name', type: 'text', options: [], required: true, showInList: true, filterable: true, section: '', helpText: '' }],
});

/** Settings → Menus & modules: sidebar order / names / visibility, and the workspace's own record modules. */
export const MenusTab: React.FC = () => {
  const { settings, refreshSettings } = useApp();
  const [menus, setMenus] = useState<Menu[]>(() => arrangeMenus(settings));
  const [modules, setModules] = useState<CustomModule[]>(() => structuredClone(settings.modules || []));
  const [open, setOpen] = useState<number | null>(null);
  const [busy, setBusy] = useState<'' | 'menus' | 'modules'>('');
  useEffect(() => { setMenus(arrangeMenus(settings)); setModules(structuredClone(settings.modules || [])); }, [settings]);

  const dirtyModules = useMemo(() => JSON.stringify(modules) !== JSON.stringify(settings.modules || []), [modules, settings.modules]);

  const moveMenu = (i: number, dir: -1 | 1) => { const a = [...menus]; const j = i + dir; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; setMenus(a); };
  const updMenu = (i: number, p: Partial<Menu>) => setMenus((m) => m.map((x, k) => (k === i ? { ...x, ...p } : x)));

  const saveMenus = async () => {
    if (!menus.some((m) => m.visible)) { toast.error('Keep at least one menu visible.'); return; }
    setBusy('menus');
    try {
      await api.saveSettings({ navigation: { items: menus.map((m) => ({ id: m.id, label: m.customLabel.trim(), visible: m.visible })) } });
      await refreshSettings();
      toast.success('Sidebar saved');
    } catch (e: any) { toast.error(e.message); }
    finally { setBusy(''); }
  };
  const resetMenus = async () => {
    if (!(await confirmDialog({ title: 'Reset the sidebar?', message: 'All menus go back to their default order and names, and hidden menus are shown again.', confirmLabel: 'Reset' }))) return;
    setBusy('menus');
    try { await api.saveSettings({ navigation: { items: [] } }); await refreshSettings(); toast.success('Sidebar reset'); }
    catch (e: any) { toast.error(e.message); }
    finally { setBusy(''); }
  };

  const updModule = (i: number, p: Partial<CustomModule>) => setModules((m) => m.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const removeModule = async (i: number) => {
    const m = modules[i];
    const ok = await confirmDialog({ title: `Remove “${m.label || 'this module'}”?`, message: 'Its menu disappears. Records already saved are kept (hidden) and come back if you add a module with the same key again. Press “Save modules” to confirm.', confirmLabel: 'Remove', danger: true });
    if (ok) { setModules((x) => x.filter((_, k) => k !== i)); setOpen(null); }
  };
  const saveModules = async () => {
    for (const m of modules) {
      if (!m.label.trim()) { toast.error('Every module needs a name.'); return; }
      if (!m.fields.some((f) => f.label.trim())) { toast.error(`“${m.label}” needs at least one field.`); return; }
      const bad = m.fields.find((f) => (f.type === 'select' || f.type === 'multiselect') && f.label.trim() && f.options.length < 2);
      if (bad) { toast.error(`“${bad.label}” in “${m.label}” needs at least two options.`); return; }
    }
    setBusy('modules');
    try { await api.saveSettings({ modules }); await refreshSettings(); setOpen(null); toast.success('Modules saved'); }
    catch (e: any) { toast.error(e.message); }
    finally { setBusy(''); }
  };

  const kindBadge = (m: Menu) => m.kind === 'module' ? <Badge color="#8b5cf6">Module</Badge> : m.kind === 'page' ? <Badge color="#0ea5e9">Studio page</Badge> : m.group === 'apps' ? <Badge color="#64748b">Connected app</Badge> : null;

  return (
    <div className="space-y-4">
      <Card title="Sidebar" actions={<button className="btn-ghost btn-sm" disabled={!!busy} onClick={resetMenus}>Reset to default</button>}>
        <p className="mb-3 text-sm text-slate-600">Order the menus, give them your own names, or hide the ones your team doesn't use. Hiding only removes a menu from the sidebar — no data is deleted. Settings, Connectors and Plan are always shown to admins.</p>
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {menus.map((m, i) => {
            const Icon = Icons[m.icon] as React.FC<React.SVGProps<SVGSVGElement>>;
            return (
              <li key={m.id} className={`flex flex-wrap items-center gap-2 px-3 py-2 ${m.visible ? '' : 'bg-slate-50'}`}>
                <div className="flex flex-col">
                  <button className="text-slate-300 hover:text-slate-600 disabled:opacity-30" disabled={i === 0} onClick={() => moveMenu(i, -1)} aria-label="Move up"><Icons.ChevronDown className="h-3.5 w-3.5 rotate-180" /></button>
                  <button className="text-slate-300 hover:text-slate-600 disabled:opacity-30" disabled={i === menus.length - 1} onClick={() => moveMenu(i, 1)} aria-label="Move down"><Icons.ChevronDown className="h-3.5 w-3.5" /></button>
                </div>
                <Icon className={`h-4 w-4 shrink-0 ${m.visible ? 'text-slate-600' : 'text-slate-300'}`} />
                <span className={`w-40 truncate text-sm font-medium ${m.visible ? 'text-slate-800' : 'text-slate-400 line-through'}`} title={m.name}>{m.name}</span>
                <input className="input !w-56 !py-1.5" maxLength={40} placeholder="Custom name (optional)" value={m.customLabel} onChange={(e) => updMenu(i, { customLabel: e.target.value })} />
                {kindBadge(m)}
                <span className="ml-auto"><Toggle checked={m.visible} onChange={(v) => updMenu(i, { visible: v })} label={m.visible ? 'Shown' : 'Hidden'} /></span>
              </li>
            );
          })}
        </ul>
        <div className="mt-3 flex justify-end"><button className="btn-primary" disabled={!!busy} onClick={saveMenus}>Save sidebar</button></div>
      </Card>

      <Card title="Modules" actions={<span className="text-xs text-slate-400">Your own record types, each with a menu, a list and a form</span>}>
        <p className="mb-3 text-sm text-slate-600">Track anything besides {settings.labels.leads.toLowerCase()}: patients, appointments, properties, site visits, projects… The AI assistant can set these up for you too.</p>
        {modules.length === 0 && <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No modules yet.</p>}
        <div className="space-y-2">
          {modules.map((m, i) => {
            const Icon = Icons[iconOf(m.icon)] as React.FC<React.SVGProps<SVGSVGElement>>;
            const isOpen = open === i;
            return (
              <div key={m.key || `new${i}`} className="rounded-xl border border-slate-200">
                <button className="flex w-full items-center gap-2 px-3 py-2.5 text-left" onClick={() => setOpen(isOpen ? null : i)}>
                  <Icon className="h-4 w-4 text-slate-500" />
                  <span className="text-sm font-semibold text-slate-800">{m.label || 'New module'}</span>
                  <span className="text-xs text-slate-400">{m.fields.length} field{m.fields.length === 1 ? '' : 's'} · {m.roles.join(', ')}</span>
                  {!m.key && <Badge color="#f59e0b">Not saved</Badge>}
                  <Icons.ChevronDown className={`ml-auto h-4 w-4 text-slate-400 transition ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <div className="space-y-4 border-t border-slate-100 p-3">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Field label="Menu name (plural)" required><input className="input" maxLength={40} value={m.label} placeholder="e.g. Patients" onChange={(e) => updModule(i, { label: e.target.value })} /></Field>
                      <Field label="One record is called"><input className="input" maxLength={40} value={m.singular} placeholder="e.g. Patient" onChange={(e) => updModule(i, { singular: e.target.value })} /></Field>
                      <Field label="Icon">
                        <select className="input" value={m.icon} onChange={(e) => updModule(i, { icon: e.target.value })}>{MODULE_ICONS.map((n) => <option key={n} value={n}>{n}</option>)}</select>
                      </Field>
                    </div>
                    <Field label="Description (optional)"><input className="input" maxLength={200} value={m.description} onChange={(e) => updModule(i, { description: e.target.value })} /></Field>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Who can open it" hint="Admins always can.">
                        <div className="flex flex-wrap gap-3 pt-1 text-sm">
                          {([['admin', 'Admins'], ['user', settings.labels.rep || 'Sales team'], ['hr', 'HR']] as [Role, string][]).map(([r, l]) => (
                            <label key={r} className="flex items-center gap-1.5"><input type="checkbox" disabled={r === 'admin'} checked={m.roles.includes(r)}
                              onChange={(e) => updModule(i, { roles: e.target.checked ? [...m.roles, r] : m.roles.filter((x) => x !== r) })} />{l}</label>
                          ))}
                        </div>
                      </Field>
                      <Field label="Name a record by">
                        <select className="input" value={m.titleField} onChange={(e) => updModule(i, { titleField: e.target.value })}>
                          <option value="">Automatic (first text field)</option>
                          {m.fields.filter((f) => f.key).map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                        </select>
                      </Field>
                    </div>
                    <div>
                      <p className="label">Fields</p>
                      <FieldListEditor fields={m.fields} onChange={(fields) => updModule(i, { fields })} showFilterable={false} />
                    </div>
                    <div className="flex justify-end"><button className="btn-ghost btn-sm text-red-600" onClick={() => removeModule(i)}><Icons.Trash className="h-3.5 w-3.5" />Remove module</button></div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex items-center justify-between">
          <button className="btn-secondary" onClick={() => { setModules((x) => [...x, newModule()]); setOpen(modules.length); }}><Icons.Plus className="h-4 w-4" />Add module</button>
          <div className="flex items-center gap-3">
            {dirtyModules && <span className="text-xs text-amber-600">Unsaved changes</span>}
            <button className="btn-primary" disabled={!!busy || !dirtyModules} onClick={saveModules}>Save modules</button>
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-400">A new module appears at the end of the sidebar; move it above with the arrows.</p>
      </Card>
    </div>
  );
};

export default MenusTab;
