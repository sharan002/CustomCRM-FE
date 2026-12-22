import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Avatar, Empty, ErrorBox, Field, Loading, Toggle, confirmDialog, toast } from '../components/ui';
import { Icons } from '../components/Icons';
import type { Role, User } from '../types';

const ROLE_INFO: Record<string, { label: string; style: string; help: string }> = {
  admin: { label: 'Admin', style: 'bg-purple-100 text-purple-700', help: 'Full access, including settings and every lead.' },
  user: { label: 'Sales', style: 'bg-[#433bca]/10 text-[#433bca] border border-[#433bca]/20', help: 'Works their own leads. Appears in the assignment rotation.' },
  hr: { label: 'HR', style: 'bg-pink-100 text-pink-700', help: 'Employees, HR portal and attendance. No lead access.' },
  employee: { label: 'Attendance only', style: 'bg-slate-100 text-slate-600', help: 'No CRM login — tracked via WhatsApp login/logout.' },
};

export const HrManagementView: React.FC = () => {
  const { settings, user: me } = useApp();
  const [staff, setStaff] = useState<User[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState<(Partial<User> & { password?: string }) | null>(null);

  const load = useCallback(() => {
    api.staff()
      .then((r) => { setStaff(r.staff); setError(''); })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggleActive = async (u: User) => {
    try { await api.updateStaff(u._id, { active: u.active === false }); load(); } catch (e: any) { toast.error(e.message); }
  };

  const remove = async (u: User) => {
    if (!(await confirmDialog({ title: `Delete ${u.username}?`, message: 'Their leads stay in the CRM until reassigned. Consider deactivating instead.', danger: true, confirmLabel: 'Delete' }))) return;
    try {
      const r: any = await api.deleteStaff(u._id);
      toast.success(r.orphanedLeads ? `Deleted — ${r.orphanedLeads} lead(s) need a new owner` : 'Deleted');
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  if (error) return <ErrorBox message={error} onRetry={load} />;
  if (!staff) return <Loading />;

  const list = staff.filter((u) => u.role !== 'employee' && (filter === 'all' || u.role === filter));

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">HR Management</h1>
          <p className="mt-0.5 text-xs font-medium text-slate-400">Team accounts, roles, shift timings and AI access</p>
        </div>
        <button
          onClick={() => setEditing({ role: 'user', reviewEnabled: true, trainingEnabled: true })}
          className="inline-flex items-center gap-2 rounded-xl bg-[#433bca] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#372fb5]"
        >
          <Icons.Plus className="h-4 w-4" /> Add New User
        </button>
      </div>

      <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200/90 bg-white p-1 shadow-sm">
        {[
          { value: 'all', label: 'Everyone' },
          { value: 'admin', label: 'Admins' },
          { value: 'user', label: `${settings.labels.rep}s` },
          { value: 'hr', label: 'HR' },
        ].map((o) => (
          <button
            key={o.value}
            onClick={() => setFilter(o.value)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              filter === o.value ? 'bg-[#433bca]/10 text-[#433bca]' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Empty title="No team members here yet" />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-left text-xs font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Name</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">AI Features</th>
                <th className="px-4 py-3">Active</th>
                <th className="w-24 px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((u) => {
                const r = ROLE_INFO[u.role] || ROLE_INFO.user;
                const self = u._id === (me as any)._id || u.username === me.username;
                return (
                  <tr key={u._id} className={`hover:bg-slate-50/70 ${u.active === false ? 'opacity-50' : ''}`}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={u.username} size={34} />
                        <div>
                          <p className="font-semibold text-slate-900">
                            {u.username}
                            {self && <span className="ml-1.5 text-xs font-normal text-slate-400">(you)</span>}
                          </p>
                          <p className="text-xs text-slate-500">{u.useremail}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${r.style}`}>{r.label}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{u.userNumber || '—'}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {u.role === 'user' ? `${u.reviewEnabled === false ? '' : 'Review '}${u.trainingEnabled === false ? '' : 'Training'}`.trim() || 'Off' : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Toggle checked={u.active !== false} disabled={self} onChange={() => toggleActive(u)} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button className="p-1.5 text-slate-400 hover:text-[#433bca]" onClick={() => setEditing(u)}><Icons.Edit className="h-4 w-4" /></button>
                      {!self && <button className="p-1.5 text-slate-400 hover:text-red-600" onClick={() => remove(u)}><Icons.Trash className="h-4 w-4" /></button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editing && <StaffModal initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
};

const StaffModal: React.FC<{ initial: Partial<User> & { password?: string }; onClose: () => void; onSaved: () => void }> = ({ initial, onClose, onSaved }) => {
  const isNew = !initial._id;
  const [f, setF] = useState<any>({
    username: '', useremail: '', userNumber: '', role: 'user',
    reviewEnabled: true, trainingEnabled: true, attendanceEnabled: false,
    shiftStart: '09:30', shiftEnd: '18:30', ...initial, password: '',
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));

  const save = async () => {
    setErr('');
    setBusy(true);
    try {
      const body = { ...f };
      if (!body.password) delete body.password;
      if (isNew) await api.createStaff(body);
      else await api.updateStaff(initial._id!, body);
      toast.success(isNew ? 'User added' : 'Saved');
      onSaved();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#433bca] text-base font-bold text-white">
              {f.username ? f.username.charAt(0).toUpperCase() : <Icons.User className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">{isNew ? 'Add New User' : 'Edit User'}</h2>
              <p className="text-xs text-slate-400">{isNew ? 'Create new staff credentials' : 'Update staff profile & permissions'}</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"><Icons.X className="h-5 w-5" /></button>
        </div>

        <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5">
          {err && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">{err}</div>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Username *"><input className="input" value={f.username} onChange={(e) => set('username', e.target.value)} /></Field>
            <Field label="Role"><select className="input" value={f.role} onChange={(e) => set('role', e.target.value as Role)}>{['user', 'admin', 'hr'].map((r) => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}</select></Field>
            <Field label="Email (login)"><input className="input" type="email" value={f.useremail} onChange={(e) => set('useremail', e.target.value)} /></Field>
            <Field label="WhatsApp number"><input className="input" value={f.userNumber} onChange={(e) => set('userNumber', e.target.value)} /></Field>
            <Field label={isNew ? 'Password' : 'New password'} hint={isNew ? 'At least 8 characters.' : 'Leave blank to keep current.'} className="sm:col-span-2">
              <input className="input" type="password" autoComplete="new-password" value={f.password} onChange={(e) => set('password', e.target.value)} />
            </Field>
          </div>
          <p className="text-xs text-slate-500">{ROLE_INFO[f.role]?.help}</p>
          {f.role === 'user' && (
            <div className="flex gap-6">
              <Toggle checked={f.reviewEnabled !== false} onChange={(v) => set('reviewEnabled', v)} label="Daily AI review" />
              <Toggle checked={f.trainingEnabled !== false} onChange={(v) => set('trainingEnabled', v)} label="Sales training" />
            </div>
          )}
          <div className="rounded-xl bg-slate-50 p-3">
            <Toggle checked={!!f.attendanceEnabled} onChange={(v) => set('attendanceEnabled', v)} label="Track attendance (WhatsApp login / logout)" />
            {f.attendanceEnabled && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Field label="Shift start"><input type="time" className="input" value={f.shiftStart || ''} onChange={(e) => set('shiftStart', e.target.value)} /></Field>
                <Field label="Shift end"><input type="time" className="input" value={f.shiftEnd || ''} onChange={(e) => set('shiftEnd', e.target.value)} /></Field>
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <button className="btn-secondary rounded-xl" onClick={onClose}>Cancel</button>
          <button className="rounded-xl bg-[#433bca] px-4 py-2 text-xs font-semibold text-white hover:bg-[#372fb5] disabled:opacity-50" onClick={save} disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default HrManagementView;
