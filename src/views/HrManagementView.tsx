import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Avatar, Badge, Empty, ErrorBox, Field, Loading, Modal, PageHeader, Segmented, Toggle, confirmDialog, toast } from '../components/ui';
import { Icons } from '../components/Icons';
import type { Role, User } from '../types';

const ROLE_INFO: Record<string, { label: string; color: string; help: string }> = {
  admin: { label: 'Admin', color: '#7c3aed', help: 'Full access, including settings and every lead.' },
  user: { label: 'Sales', color: '#0ea5e9', help: 'Works their own leads. Appears in the assignment rotation.' },
  hr: { label: 'HR', color: '#f59e0b', help: 'Employees, HR portal and attendance. No lead access.' },
  employee: { label: 'Attendance only', color: '#64748b', help: 'No CRM login — tracked via WhatsApp login/logout.' },
};

/** Team accounts: who can log in, with which role. Employees (attendance-only) live in the Employees screen. */
export const HrManagementView: React.FC = () => {
  const { settings, user: me } = useApp();
  const [staff, setStaff] = useState<User[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState<Partial<User> & { password?: string } | null>(null);

  const load = useCallback(() => { api.staff().then((r) => { setStaff(r.staff); setError(''); }).catch((e) => setError(e.message)); }, []);
  useEffect(load, [load]);

  const toggleActive = async (u: User) => {
    try { await api.updateStaff(u._id, { active: u.active === false }); load(); } catch (e: any) { toast.error(e.message); }
  };
  const remove = async (u: User) => {
    if (!(await confirmDialog({ title: `Delete ${u.username}?`, message: 'Their leads stay in the CRM but become orphaned until reassigned. Consider deactivating instead.', danger: true, confirmLabel: 'Delete' }))) return;
    try { const r: any = await api.deleteStaff(u._id); toast.success(r.orphanedLeads ? `Deleted — ${r.orphanedLeads} lead(s) need a new owner` : 'Deleted'); load(); } catch (e: any) { toast.error(e.message); }
  };

  if (error) return <div className="p-6"><ErrorBox message={error} onRetry={load} /></div>;
  if (!staff) return <Loading />;
  const list = staff.filter((u) => u.role !== 'employee' && (filter === 'all' || u.role === filter));

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <PageHeader title="HR management" subtitle="Team accounts, roles and access" actions={<button className="btn-primary" onClick={() => setEditing({ role: 'user', reviewEnabled: true, trainingEnabled: true })}><Icons.Plus className="h-4 w-4" /> Add team member</button>} />
      <Segmented value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Everyone' }, { value: 'admin', label: 'Admins' }, { value: 'user', label: `${settings.labels.rep}s` }, { value: 'hr', label: 'HR' }]} />
      {list.length === 0 ? <Empty title="No one here yet" /> : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white"><table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-2.5">Name</th><th className="px-4 py-2.5">Role</th><th className="px-4 py-2.5">Phone</th><th className="px-4 py-2.5">AI</th><th className="px-4 py-2.5">Active</th><th className="w-24" /></tr></thead>
          <tbody className="divide-y divide-slate-100">{list.map((u) => {
            const r = ROLE_INFO[u.role]; const self = u._id === (me as any)._id || u.username === me.username;
            return (<tr key={u._id} className={u.active === false ? 'opacity-50' : ''}>
              <td className="px-4 py-2.5"><div className="flex items-center gap-2.5"><Avatar name={u.username} size={32} /><div><p className="font-semibold text-slate-900">{u.username}{self && <span className="ml-1.5 text-xs font-normal text-slate-400">(you)</span>}</p><p className="text-xs text-slate-500">{u.useremail}</p></div></div></td>
              <td className="px-4 py-2.5"><Badge color={r.color}>{r.label}</Badge></td>
              <td className="px-4 py-2.5 text-xs text-slate-600">{u.userNumber || '—'}</td>
              <td className="px-4 py-2.5 text-xs text-slate-500">{u.role === 'user' ? `${u.reviewEnabled === false ? '' : 'Review '}${u.trainingEnabled === false ? '' : 'Training'}`.trim() || 'Off' : '—'}</td>
              <td className="px-4 py-2.5"><Toggle checked={u.active !== false} disabled={self} onChange={() => toggleActive(u)} /></td>
              <td className="px-4 py-2.5 text-right"><button className="p-1.5 text-slate-400 hover:text-brand-600" onClick={() => setEditing(u)}><Icons.Edit className="h-4 w-4" /></button>{!self && <button className="p-1.5 text-slate-400 hover:text-red-600" onClick={() => remove(u)}><Icons.Trash className="h-4 w-4" /></button>}</td>
            </tr>);
          })}</tbody></table></div>
      )}
      {editing && <StaffModal initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
};

const StaffModal: React.FC<{ initial: Partial<User> & { password?: string }; onClose: () => void; onSaved: () => void }> = ({ initial, onClose, onSaved }) => {
  const isNew = !initial._id;
  const [f, setF] = useState<any>({ username: '', useremail: '', userNumber: '', role: 'user', reviewEnabled: true, trainingEnabled: true, attendanceEnabled: false, shiftStart: '09:30', shiftEnd: '18:30', ...initial, password: '' });
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  const save = async () => {
    setBusy(true);
    try {
      const body = { ...f }; if (!body.password) delete body.password;
      if (isNew) await api.createStaff(body); else await api.updateStaff(initial._id!, body);
      toast.success(isNew ? 'Team member added' : 'Saved'); onSaved();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={isNew ? 'Add team member' : `Edit ${initial.username}`} onClose={onClose} footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name"><input className="input" value={f.username} onChange={(e) => set('username', e.target.value)} /></Field>
        <Field label="Role"><select className="input" value={f.role} onChange={(e) => set('role', e.target.value as Role)}>{['user', 'admin', 'hr'].map((r) => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}</select></Field>
        <Field label="Email (login)"><input className="input" type="email" value={f.useremail} onChange={(e) => set('useremail', e.target.value)} /></Field>
        <Field label="WhatsApp number"><input className="input" value={f.userNumber} onChange={(e) => set('userNumber', e.target.value)} /></Field>
        <Field label={isNew ? 'Password' : 'New password'} hint={isNew ? 'At least 8 characters.' : 'Leave blank to keep the current one.'} className="sm:col-span-2"><input className="input" type="password" autoComplete="new-password" value={f.password} onChange={(e) => set('password', e.target.value)} /></Field>
      </div>
      <p className="mt-2 text-xs text-slate-500">{ROLE_INFO[f.role]?.help}</p>
      {f.role === 'user' && <div className="mt-4 flex gap-6"><Toggle checked={f.reviewEnabled !== false} onChange={(v) => set('reviewEnabled', v)} label="Daily AI review" /><Toggle checked={f.trainingEnabled !== false} onChange={(v) => set('trainingEnabled', v)} label="Sales training" /></div>}
      <div className="mt-4 rounded-lg bg-slate-50 p-3">
        <Toggle checked={!!f.attendanceEnabled} onChange={(v) => set('attendanceEnabled', v)} label="Also track attendance (WhatsApp login / logout)" />
        {f.attendanceEnabled && <div className="mt-3 grid grid-cols-2 gap-3"><Field label="Shift start"><input type="time" className="input" value={f.shiftStart || ''} onChange={(e) => set('shiftStart', e.target.value)} /></Field><Field label="Shift end"><input type="time" className="input" value={f.shiftEnd || ''} onChange={(e) => set('shiftEnd', e.target.value)} /></Field></div>}
      </div>
    </Modal>
  );
};

export default HrManagementView;
