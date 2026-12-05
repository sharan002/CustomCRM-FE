import React, { useEffect, useState } from 'react';
import { Icons } from '../components/Icons';
import { Avatar, ErrorBox, Field, Loading, Modal, PageHeader, confirmDialog, toast } from '../components/ui';
import { ago, papi, type PAdmin } from './api';

const Admins: React.FC<{ admin: PAdmin }> = ({ admin }) => {
  const [list, setList] = useState<PAdmin[] | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const owner = admin.role === 'owner';
  const load = () => papi.admins().then((r) => setList(r.admins)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const toggle = async (a: PAdmin) => { try { await papi.updateAdmin(a._id!, { active: a.active === false }); load(); } catch (e: any) { toast.error(e.message); } };
  const resetPw = async (a: PAdmin) => {
    const pw = window.prompt(`New password for ${a.email} (min 8 characters)`);
    if (!pw) return;
    try { await papi.updateAdmin(a._id!, { password: pw }); toast.success('Password changed'); } catch (e: any) { toast.error(e.message); }
  };
  const remove = async (a: PAdmin) => {
    if (!(await confirmDialog({ title: `Remove ${a.email}?`, confirmLabel: 'Remove', danger: true }))) return;
    try { await papi.deleteAdmin(a._id!); load(); } catch (e: any) { toast.error(e.message); }
  };

  if (error) return <ErrorBox message={error} onRetry={load} />;
  if (!list) return <Loading />;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="Admin users" subtitle="People who can open this admin panel. Owners can also delete workspaces and manage admins." actions={owner && <button className="btn-primary" onClick={() => setAdding(true)}><Icons.Plus className="h-4 w-4" />Add admin</button>} />
      <div className="card divide-y divide-slate-100">
        {list.map((a) => (
          <div key={a._id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${a.active === false ? 'opacity-50' : ''}`}>
            <Avatar name={a.name || a.email} />
            <div className="min-w-0 flex-1"><p className="truncate font-semibold text-slate-800">{a.name || a.email} {a._id === admin.id && <span className="text-xs font-normal text-slate-400">(you)</span>}</p><p className="truncate text-xs text-slate-500">{a.email} · last sign-in {ago(a.lastLoginAt)}</p></div>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${a.role === 'owner' ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-600'}`}>{a.role}</span>
            {owner && a._id !== admin.id && (
              <div className="flex gap-1">
                <button className="btn-ghost btn-sm" onClick={() => resetPw(a)}>Set password</button>
                <button className="btn-ghost btn-sm" onClick={() => toggle(a)}>{a.active === false ? 'Enable' : 'Disable'}</button>
                <button className="btn-ghost btn-sm text-red-600" onClick={() => remove(a)}><Icons.Trash className="h-3.5 w-3.5" /></button>
              </div>
            )}
          </div>
        ))}
      </div>
      {adding && <AddAdmin onClose={() => setAdding(false)} onAdded={() => { setAdding(false); load(); }} />}
    </div>
  );
};

const AddAdmin: React.FC<{ onClose: () => void; onAdded: () => void }> = ({ onClose, onAdded }) => {
  const [f, setF] = useState({ email: '', name: '', password: '', role: 'admin' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await papi.createAdmin(f); toast.success('Admin added'); onAdded(); } catch (e: any) { toast.error(e.message); }
    setBusy(false);
  };
  return (
    <Modal title="Add admin" size="sm" onClose={onClose} footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy || !f.email || f.password.length < 8} onClick={save}>Add</button></>}>
      <div className="space-y-3">
        <Field label="Email" required><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Name"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Password" required hint="At least 8 characters"><input className="input" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" /></Field>
        <Field label="Role"><select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="admin">Admin — manage workspaces, plans, settings</option><option value="owner">Owner — also delete workspaces & manage admins</option></select></Field>
      </div>
    </Modal>
  );
};

export default Admins;
