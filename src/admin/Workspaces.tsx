import React, { useCallback, useEffect, useState } from 'react';
import { Icons } from '../components/Icons';
import { Card, Drawer, Empty, ErrorBox, Field, Loading, Modal, PageHeader, Pagination, Tabs, Toggle, confirmDialog, toast } from '../components/ui';
import { FEATURE_LABELS, ago, fmtDate, fmtDateTime, papi, toDateInput, type PAdmin, type PPlan, type PTenant } from './api';

const ACCESS: Record<string, string> = { trial: 'bg-amber-50 text-amber-700', active: 'bg-emerald-50 text-emerald-700', expired: 'bg-red-50 text-red-700' };
const STATUS: Record<string, string> = { active: 'bg-emerald-50 text-emerald-700', suspended: 'bg-red-50 text-red-700', deleted: 'bg-slate-100 text-slate-500' };
const Pill: React.FC<{ cls?: string; children: React.ReactNode }> = ({ cls = '', children }) => <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${cls}`}>{children}</span>;
const usage = (used?: number | null, max?: number) => (used === null || used === undefined ? '—' : `${used.toLocaleString()}${max ? ` / ${max.toLocaleString()}` : ''}`);

const Workspaces: React.FC<{ admin: PAdmin }> = ({ admin }) => {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [access, setAccess] = useState('');
  const [plan, setPlan] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ tenants: PTenant[]; total: number; pages: number } | null>(null);
  const [plans, setPlans] = useState<PPlan[]>([]);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    papi.tenants({ q, status, access, plan, page, limit: 25 }).then((r) => { setData(r); setError(''); }).catch((e) => setError(e.message));
  }, [q, status, access, plan, page]);
  useEffect(() => { const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t); }, [load, q]);
  useEffect(() => { papi.plans().then((r) => setPlans(r.plans)).catch(() => {}); }, []);

  return (
    <div className="space-y-4">
      <PageHeader title="Workspaces" subtitle="Every company using your CRM" actions={<button className="btn-primary" onClick={() => setCreating(true)}><Icons.Plus className="h-4 w-4" />New workspace</button>} />
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[220px] flex-1"><Icons.Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search name, address, owner email…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
        <select className="input w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">Active + suspended</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="deleted">Deleted</option></select>
        <select className="input w-auto" value={access} onChange={(e) => { setAccess(e.target.value); setPage(1); }}><option value="">Any billing state</option><option value="trial">On trial</option><option value="active">Paid / free</option><option value="expired">Expired</option></select>
        <select className="input w-auto" value={plan} onChange={(e) => { setPlan(e.target.value); setPage(1); }}><option value="">All plans</option>{plans.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}</select>
      </div>
      {error ? <ErrorBox message={error} onRetry={load} /> : !data ? <Loading /> : !data.tenants.length ? <Empty title="No workspaces found" hint="Try another search or filter." /> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead><tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <th className="px-4 py-2.5">Workspace</th><th className="px-4 py-2.5">Owner</th><th className="px-4 py-2.5">Plan</th><th className="px-4 py-2.5">Billing</th><th className="px-4 py-2.5">Users</th><th className="px-4 py-2.5">Leads</th><th className="px-4 py-2.5">Last active</th><th className="px-4 py-2.5">Created</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.tenants.map((t) => (
                <tr key={t.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpenId(t.id)}>
                  <td className="px-4 py-2.5">
                    <p className="flex items-center gap-1.5 font-semibold text-slate-800">{t.name}{t.legacy && <Pill cls="bg-indigo-50 text-indigo-700">main</Pill>}{t.status !== 'active' && <Pill cls={STATUS[t.status]}>{t.status}</Pill>}</p>
                    <p className="text-xs text-slate-400">{t.slug}</p>
                  </td>
                  <td className="px-4 py-2.5"><p className="text-slate-700">{t.owner?.name || '—'}</p><p className="text-xs text-slate-400">{t.owner?.email}</p></td>
                  <td className="px-4 py-2.5 text-slate-700">{t.planName}</td>
                  <td className="px-4 py-2.5">{t.access && !t.legacy ? <><Pill cls={ACCESS[t.access.status]}>{t.access.status}</Pill>{t.access.daysLeft ? <p className="mt-0.5 text-xs text-slate-400">{t.access.daysLeft} days left</p> : null}</> : '—'}</td>
                  <td className="px-4 py-2.5 text-slate-600">{usage(t.usage?.users, t.limits?.maxUsers)}</td>
                  <td className="px-4 py-2.5 text-slate-600">{usage(t.usage?.leads, t.limits?.maxLeads)}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-500">{ago(t.lastActiveAt)}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-500">{fmtDate(t.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-3"><Pagination page={page} pages={data.pages} total={data.total} limit={25} onPage={setPage} /></div>
        </div>
      )}
      {openId && <WorkspaceDrawer id={openId} plans={plans} admin={admin} onClose={() => setOpenId(null)} onChanged={load} />}
      {creating && <CreateWorkspace plans={plans} onClose={() => setCreating(false)} onCreated={(t) => { setCreating(false); load(); setOpenId(t.id); }} />}
    </div>
  );
};

const WorkspaceDrawer: React.FC<{ id: string; plans: PPlan[]; admin: PAdmin; onClose: () => void; onChanged: () => void }> = ({ id, plans, admin, onClose, onChanged }) => {
  const [t, setT] = useState<PTenant | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('overview');
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<any>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(() => papi.tenant(id).then((r) => {
    setT(r.tenant);
    setEdit({
      name: r.tenant.name, plan: r.tenant.plan, trialEndsAt: toDateInput(r.tenant.billing?.trialEndsAt), paidUntil: toDateInput(r.tenant.billing?.paidUntil),
      lifetime: !!r.tenant.billing?.lifetime, maxUsers: r.tenant.limitOverrides?.maxUsers ?? '', maxLeads: r.tenant.limitOverrides?.maxLeads ?? '', notes: r.tenant.notes || '',
    });
  }).catch((e) => setError(e.message)), [id]);
  useEffect(() => { load(); }, [load]);

  const patch = async (body: any, msg: string) => {
    setBusy(true);
    try { const r = await papi.updateTenant(id, body); toast.success(msg); await load(); onChanged(); return r; } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const save = () => patch({
    name: edit.name, notes: edit.notes,
    ...(t?.legacy ? {} : {
      plan: edit.plan, trialEndsAt: edit.trialEndsAt ? new Date(`${edit.trialEndsAt}T23:59:59`).toISOString() : null,
      paidUntil: edit.paidUntil ? new Date(`${edit.paidUntil}T23:59:59`).toISOString() : null, lifetime: edit.lifetime,
      maxUsers: edit.maxUsers === '' ? null : Number(edit.maxUsers), maxLeads: edit.maxLeads === '' ? null : Number(edit.maxLeads),
    }),
  }, 'Workspace saved');

  const suspend = async () => {
    if (!t) return;
    if (t.status === 'suspended') return patch({ status: 'active' }, 'Workspace reactivated');
    const ok = await confirmDialog({ title: `Suspend ${t.name}?`, message: 'Everyone in this workspace is signed out and cannot sign in, and its webhooks stop. Data is kept; you can reactivate it any time.', confirmLabel: 'Suspend', danger: true });
    if (ok) patch({ status: 'suspended' }, 'Workspace suspended');
  };
  const impersonate = async () => {
    if (!t) return;
    const ok = await confirmDialog({ title: `Sign in to ${t.name}?`, message: 'Opens the CRM as this workspace\'s admin in a new tab, for 1 hour. Your own CRM session in this browser will be replaced. This is recorded in the audit log.', confirmLabel: 'Sign in as admin' });
    if (!ok) return;
    try {
      const r = await papi.impersonate(id);
      localStorage.setItem('crm_token', r.accessToken);
      window.open(`${window.location.origin}${window.location.pathname}#/dashboard`, '_blank');
      toast.success(`Signed in as ${r.username}`);
    } catch (e: any) { toast.error(e.message); }
  };
  const restore = async () => { try { await papi.restoreTenant(id); toast.success('Workspace restored'); load(); onChanged(); } catch (e: any) { toast.error(e.message); } };

  return (
    <Drawer onClose={onClose} width="max-w-4xl">
      {error ? <div className="p-6"><ErrorBox message={error} /></div> : !t || !edit ? <div className="p-6"><Loading /></div> : (
        <div>
          <div className="sticky top-0 z-10 border-b border-slate-200 bg-white px-6 pt-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold text-slate-900">{t.name}{t.legacy && <Pill cls="bg-indigo-50 text-indigo-700">main workspace</Pill>}<Pill cls={STATUS[t.status]}>{t.status}</Pill>{t.access && !t.legacy && <Pill cls={ACCESS[t.access.status]}>{t.access.status}</Pill>}</h2>
                <p className="text-sm text-slate-500">{t.slug} · created {fmtDate(t.createdAt)} · last active {ago(t.lastActiveAt)}</p>
              </div>
              <button onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"><Icons.X className="h-5 w-5" /></button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {t.status !== 'deleted' && <button className="btn-secondary btn-sm" onClick={impersonate}><Icons.User className="h-3.5 w-3.5" />Sign in as admin</button>}
              {t.status !== 'deleted' && !t.legacy && <button className={t.status === 'suspended' ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'} disabled={busy} onClick={suspend}><Icons.Ban className="h-3.5 w-3.5" />{t.status === 'suspended' ? 'Reactivate' : 'Suspend'}</button>}
              {t.status !== 'deleted' && !t.legacy && t.access?.status !== 'active' && <button className="btn-secondary btn-sm" disabled={busy} onClick={() => patch({ extendTrialDays: 7 }, 'Trial extended by 7 days')}><Icons.Clock className="h-3.5 w-3.5" />+7 days trial</button>}
              {t.status !== 'deleted' && !t.legacy && <button className="btn-secondary btn-sm" disabled={busy} onClick={() => patch({ paidUntil: new Date(Date.now() + 31 * 86400000).toISOString() }, 'Marked as paid for 1 month')}><Icons.CheckCircle className="h-3.5 w-3.5" />Mark paid 1 month</button>}
              {t.status === 'deleted' && admin.role === 'owner' && <button className="btn-primary btn-sm" onClick={restore}>Restore</button>}
              {!t.legacy && admin.role === 'owner' && <button className="btn-ghost btn-sm text-red-600" onClick={() => setDeleting(true)}><Icons.Trash className="h-3.5 w-3.5" />Delete</button>}
            </div>
            <Tabs className="mt-3 border-b-0" active={tab} onChange={setTab} tabs={[{ id: 'overview', label: 'Overview' }, { id: 'users', label: `Users (${t.users?.length ?? 0})` }, { id: 'activity', label: 'Activity' }]} />
          </div>

          <div className="space-y-4 p-6">
            {tab === 'overview' && (
              <>
                <div className="grid gap-3 sm:grid-cols-4">
                  <Mini label="Users" value={usage(t.usage?.users, t.limits?.maxUsers)} />
                  <Mini label="Employees" value={usage(t.usage?.employees)} />
                  <Mini label="Leads" value={usage(t.usage?.leads, t.limits?.maxLeads)} />
                  <Mini label={t.access?.status === 'trial' ? 'Trial ends' : 'Paid until'} value={t.legacy ? '—' : t.access?.status === 'trial' ? fmtDate(t.access.trialEndsAt) : t.billing?.lifetime ? 'Lifetime' : fmtDate(t.access?.paidUntil)} />
                </div>
                <Card title="Subscription & limits">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Workspace name"><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
                    {!t.legacy && <Field label="Plan"><select className="input" value={edit.plan} onChange={(e) => setEdit({ ...edit, plan: e.target.value })}>{plans.map((p) => <option key={p.key} value={p.key}>{p.name}{p.active ? '' : ' (inactive)'}</option>)}</select></Field>}
                    {!t.legacy && <Field label="Trial ends"><input className="input" type="date" value={edit.trialEndsAt} onChange={(e) => setEdit({ ...edit, trialEndsAt: e.target.value })} /></Field>}
                    {!t.legacy && <Field label="Paid until" hint="Set when the customer pays. Empty = not paid."><input className="input" type="date" value={edit.paidUntil} onChange={(e) => setEdit({ ...edit, paidUntil: e.target.value })} /></Field>}
                    {!t.legacy && <Field label="Max users" hint={`Empty = plan default (${plans.find((p) => p.key === edit.plan)?.maxUsers || 'unlimited'}). 0 = unlimited.`}><input className="input" type="number" min={0} value={edit.maxUsers} onChange={(e) => setEdit({ ...edit, maxUsers: e.target.value })} /></Field>}
                    {!t.legacy && <Field label="Max leads" hint={`Empty = plan default (${plans.find((p) => p.key === edit.plan)?.maxLeads?.toLocaleString() || 'unlimited'}). 0 = unlimited.`}><input className="input" type="number" min={0} value={edit.maxLeads} onChange={(e) => setEdit({ ...edit, maxLeads: e.target.value })} /></Field>}
                    {!t.legacy && <div className="sm:col-span-2"><Toggle checked={edit.lifetime} onChange={(v) => setEdit({ ...edit, lifetime: v })} label="Never expires (comped / lifetime deal)" /></div>}
                    <Field label="Internal notes" className="sm:col-span-2"><textarea className="input min-h-[70px]" value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} placeholder="Only visible to platform admins" /></Field>
                  </div>
                  <div className="mt-4 flex justify-end"><button className="btn-primary" disabled={busy} onClick={save}>Save changes</button></div>
                </Card>
                <div className="grid gap-4 md:grid-cols-2">
                  <Card title="Owner">
                    <dl className="space-y-1.5 text-sm">
                      <Row k="Name" v={t.owner?.name} /><Row k="Email" v={<span className="flex items-center gap-1.5">{t.owner?.email}{!t.legacy && (t.emailVerified ? <Pill cls="bg-emerald-50 text-emerald-700">verified</Pill> : <Pill cls="bg-slate-100 text-slate-500">unverified</Pill>)}</span>} />
                      <Row k="Phone" v={t.owner?.phone} /><Row k="WhatsApp" v={t.whatsapp?.mode ? `${t.whatsapp.mode} · ${t.whatsapp.phoneNumberIds.join(', ')}` : 'not connected'} /><Row k="Signed up via" v={t.signup?.source} /><Row k="Sign-up IP" v={t.signup?.ip} /><Row k="Database" v={<code className="text-xs">{t.dbName}</code>} />
                    </dl>
                  </Card>
                  <Card title="Plan features & connectors">
                    {t.features && <div className="mb-3 flex flex-wrap gap-1.5">{Object.entries(FEATURE_LABELS).map(([k, l]) => <Pill key={k} cls={t.features![k as keyof typeof FEATURE_LABELS] ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400 line-through'}>{l}</Pill>)}</div>}
                    <ul className="space-y-1 text-sm">{(t.connectors || []).map((c) => <li key={c.id} className="flex justify-between"><span className="text-slate-600">{c.title}</span><span className={`text-xs font-semibold ${c.status === 'connected' ? 'text-emerald-600' : c.status === 'partial' ? 'text-amber-600' : 'text-slate-400'}`}>{c.status}</span></li>)}</ul>
                  </Card>
                </div>
              </>
            )}
            {tab === 'users' && (
              <div className="card overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"><th className="px-4 py-2">User</th><th className="px-4 py-2">Role</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Last sign-in</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {(t.users || []).map((u) => (
                      <tr key={u._id}><td className="px-4 py-2"><p className="font-medium text-slate-800">{u.username}</p><p className="text-xs text-slate-400">{/@employee\.local$/.test(u.useremail) ? 'attendance only' : u.useremail}</p></td>
                        <td className="px-4 py-2 capitalize text-slate-600">{u.role}</td><td className="px-4 py-2">{u.active === false ? <Pill cls="bg-slate-100 text-slate-500">inactive</Pill> : <Pill cls="bg-emerald-50 text-emerald-700">active</Pill>}</td>
                        <td className="px-4 py-2 text-xs text-slate-500">{ago(u.lastLoginAt)}</td></tr>
                    ))}
                  </tbody>
                </table>
                <div className="border-t border-slate-100 px-4 py-2 text-right"><button className="btn-ghost btn-sm" onClick={() => papi.resync(id).then((r) => toast.success(`Sign-in directory refreshed (${r.accounts} accounts)`)).catch((e) => toast.error(e.message))}>Refresh sign-in directory</button></div>
              </div>
            )}
            {tab === 'activity' && (
              <Card pad={false}>
                {(t.audit || []).length ? <ul className="divide-y divide-slate-100 text-sm">{t.audit!.map((a) => <li key={a._id} className="flex justify-between gap-3 px-4 py-2.5"><span><b className="font-semibold text-slate-700">{a.action}</b> <span className="text-slate-500">by {a.actor}</span></span><span className="shrink-0 text-xs text-slate-400">{fmtDateTime(a.createdAt)}</span></li>)}</ul> : <p className="p-4 text-sm text-slate-400">No recorded activity yet.</p>}
              </Card>
            )}
          </div>
          {deleting && <DeleteWorkspace t={t} onClose={() => setDeleting(false)} onDone={() => { setDeleting(false); onChanged(); onClose(); }} />}
        </div>
      )}
    </Drawer>
  );
};

const Mini: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => <div className="card p-3"><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-1 text-lg font-bold text-slate-900">{value}</p></div>;
const Row: React.FC<{ k: string; v?: React.ReactNode }> = ({ k, v }) => <div className="flex justify-between gap-3"><dt className="text-slate-500">{k}</dt><dd className="truncate text-right text-slate-800">{v || '—'}</dd></div>;

const DeleteWorkspace: React.FC<{ t: PTenant; onClose: () => void; onDone: () => void }> = ({ t, onClose, onDone }) => {
  const [drop, setDrop] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { await papi.deleteTenant(t.id, { dropDatabase: drop, confirm }); toast.success(drop ? 'Workspace and its data permanently deleted' : 'Workspace deleted (data kept, can be restored)'); onDone(); }
    catch (e: any) { toast.error(e.message); }
    setBusy(false);
  };
  return (
    <Modal title={`Delete ${t.name}`} size="sm" onClose={onClose} footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-danger" disabled={busy || (drop && confirm !== t.slug)} onClick={go}>{drop ? 'Delete forever' : 'Delete'}</button></>}>
      <div className="space-y-3 text-sm text-slate-600">
        <p>Its users can no longer sign in. By default the data is kept so the workspace can be restored.</p>
        <Toggle checked={drop} onChange={setDrop} label="Also permanently erase all its data" />
        {drop && <Field label={`Type "${t.slug}" to confirm`}><input className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>}
      </div>
    </Modal>
  );
};

const CreateWorkspace: React.FC<{ plans: PPlan[]; onClose: () => void; onCreated: (t: PTenant) => void }> = ({ plans, onClose, onCreated }) => {
  const [f, setF] = useState({ companyName: '', name: '', email: '', password: '', phone: '', plan: plans.find((p) => p.active)?.key || '', trialDays: '', slug: '', sendWelcome: true });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const create = async () => {
    setBusy(true);
    try { const r = await papi.createTenant(f); toast.success(`${r.tenant.name} created`); onCreated(r.tenant); } catch (e: any) { toast.error(e.message); }
    setBusy(false);
  };
  return (
    <Modal title="New workspace" onClose={onClose} footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy || !f.companyName || !f.email || !f.password || !f.name} onClick={create}>Create workspace</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Company name" required><input className="input" value={f.companyName} onChange={set('companyName')} /></Field>
        <Field label="Workspace address" hint="Optional — made from the name"><input className="input" value={f.slug} onChange={set('slug')} placeholder="acme" /></Field>
        <Field label="Admin name" required><input className="input" value={f.name} onChange={set('name')} /></Field>
        <Field label="Admin email" required><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Temporary password" required hint="Share it with the customer; they can change it."><input className="input" value={f.password} onChange={set('password')} /></Field>
        <Field label="Phone"><input className="input" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Plan"><select className="input" value={f.plan} onChange={set('plan')}>{plans.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}</select></Field>
        <Field label="Trial days" hint="Empty = platform default"><input className="input" type="number" min={0} value={f.trialDays} onChange={set('trialDays')} /></Field>
        <div className="sm:col-span-2"><Toggle checked={f.sendWelcome} onChange={(v) => setF((x) => ({ ...x, sendWelcome: v }))} label="Email the admin a welcome / confirmation link" /></div>
      </div>
    </Modal>
  );
};

export default Workspaces;
