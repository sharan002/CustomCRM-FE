import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Card, Drawer, Empty, ErrorBox, Loading, Modal, PageHeader, Spinner, StatCard, Field, toast } from '../components/ui';
import { PromptEditor } from '../components/PromptEditor';
import { Icons } from '../components/Icons';
import { addDaysStr, fmtDate, todayStr, timeAgo } from '../lib/format';
import type { ActivityItem } from '../types';

export const DailyReportView: React.FC = () => {
  const { settings, isAdmin, money } = useApp();
  const [date, setDate] = useState(todayStr());
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [drill, setDrill] = useState<string | null>(null);
  const [target, setTarget] = useState<any>(null);
  const [ai, setAi] = useState(''); const [aiBusy, setAiBusy] = useState(false);

  const load = useCallback(() => { setData(null); api.dailyReport(date).then((r) => { setData(r); setError(''); }).catch((e) => setError(e.message)); }, [date]);
  useEffect(load, [load]);
  useEffect(() => { setAi(''); }, [date]);

  const commentary = async () => {
    setAiBusy(true);
    try { setAi((await api.aiCommentary(addDaysStr(date, -6), date)).commentary); } catch (e: any) { toast.error(e.message); } finally { setAiBusy(false); }
  };

  if (error) return <div className="p-6"><ErrorBox message={error} onRetry={load} /></div>;
  const R = settings.labels.rep;

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <PageHeader title="Daily report" subtitle={isAdmin ? `What every ${R.toLowerCase()} did on ${fmtDate(date)}` : `Your activity on ${fmtDate(date)}`}
        actions={<div className="flex items-center gap-1.5">
          <button className="btn-secondary btn-sm" onClick={() => setDate(addDaysStr(date, -1))}>‹</button>
          <input type="date" className="input !w-auto" value={date} max={todayStr()} onChange={(e) => e.target.value && setDate(e.target.value)} />
          <button className="btn-secondary btn-sm" disabled={date >= todayStr()} onClick={() => setDate(addDaysStr(date, 1))}>›</button>
        </div>} />
      {!data ? <Loading /> : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <StatCard label={`New ${settings.labels.leads.toLowerCase()}`} value={data.totals.newLeads || 0} />
            <StatCard label="Remarks logged" value={data.totals.remarks || 0} />
            <StatCard label="Stage moves" value={data.totals.stageChanges || 0} />
            <StatCard label="Messages sent" value={data.totals.messages || 0} />
            <StatCard label="No remarks yet" value={data.totals.noRemarks || 0} tone={data.totals.noRemarks ? 'warn' : 'good'} hint="across open leads" />
          </div>

          <Card title={R + ' activity'} pad={false}>
            {data.rows.length === 0 ? <div className="p-6"><Empty title={`No ${R.toLowerCase()}s yet`} hint="Add team members in Employees." /></div> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[860px] text-sm"><thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"><tr>
                <th className="px-4 py-2">{R}</th><th className="px-3 py-2">New</th><th className="px-3 py-2">Remarks</th><th className="px-3 py-2">Worked</th><th className="px-3 py-2">Moves</th><th className="px-3 py-2">Msgs</th><th className="px-3 py-2">Open</th><th className="px-3 py-2">Overdue</th><th className="px-3 py-2">Stale 3d+</th><th className="px-3 py-2">Month wins</th><th className="px-3 py-2">Target</th></tr></thead>
                <tbody className="divide-y divide-slate-100">{data.rows.map((r: any) => {
                  const wt = r.target?.wins; const pct = wt ? Math.min(100, Math.round((r.monthWins / wt) * 100)) : null;
                  return (<tr key={r.rep} className="cursor-pointer hover:bg-slate-50" onClick={() => setDrill(r.rep)}>
                    <td className="px-4 py-2 font-semibold">{r.rep}</td><td className="px-3 py-2">{r.newLeads}</td>
                    <td className={`px-3 py-2 ${r.remarks ? '' : 'text-amber-600'}`}>{r.remarks}</td><td className="px-3 py-2">{r.leadsWorked}</td><td className="px-3 py-2">{r.stageChanges}</td><td className="px-3 py-2">{r.messages}</td>
                    <td className="px-3 py-2">{r.openLeads}</td><td className={`px-3 py-2 ${r.overdue ? 'font-semibold text-red-600' : ''}`}>{r.overdue}</td><td className={`px-3 py-2 ${r.stale ? 'text-amber-600' : ''}`}>{r.stale}</td>
                    <td className="px-3 py-2">{r.monthWins}{settings.revenue.enabled && r.monthRevenue ? <span className="block text-[10px] text-slate-400">{money(r.monthRevenue)}</span> : null}</td>
                    <td className="px-3 py-2" onClick={(e) => { if (isAdmin) { e.stopPropagation(); setTarget(r); } }}>
                      {pct !== null ? <div className="w-24"><div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-brand-600" style={{ width: `${pct}%` }} /></div><span className="text-[10px] text-slate-500">{r.monthWins}/{wt} wins</span></div> : isAdmin ? <button className="text-xs text-brand-700 hover:underline">Set</button> : <span className="text-slate-300">—</span>}
                    </td></tr>);
                })}</tbody></table></div>
            )}
          </Card>

          {isAdmin && (
            <Card title="AI commentary (last 7 days)" actions={<button className="btn-primary btn-sm" onClick={commentary} disabled={aiBusy}>{aiBusy ? <Spinner className="h-3.5 w-3.5" /> : <Icons.Sparkles className="h-3.5 w-3.5" />} Generate</button>}>
              {ai ? <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{ai}</p> : <p className="text-sm text-slate-400">Get a written read-out of team performance, risks and who needs a nudge.</p>}
              <div className="mt-4"><PromptEditor keys={['dailyReport']} title="Daily report prompt" /></div>
            </Card>
          )}
        </>
      )}
      {drill && <DrillDrawer rep={drill} date={date} onClose={() => setDrill(null)} />}
      {target && <TargetModal row={target} month={date.slice(0, 7)} onClose={() => setTarget(null)} onSaved={() => { setTarget(null); load(); }} />}
    </div>
  );
};

const DrillDrawer: React.FC<{ rep: string; date: string; onClose: () => void }> = ({ rep, date, onClose }) => {
  const { settings } = useApp();
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  useEffect(() => { api.dailyDrill(rep, date).then((r) => setItems(r.items)).catch(() => setItems([])); }, [rep, date]);
  const label = (a: ActivityItem) => a.type === 'stage_change' || a.type === 'stage' ? `Stage → ${settings.stages.find((s) => s.key === a.to)?.label || a.to}` : a.type === 'remark' ? 'Remark' : a.type === 'message' ? 'Message' : a.type === 'assign' ? `Assigned → ${a.to}` : a.type;
  return (
    <Drawer onClose={onClose} width="max-w-xl">
      <div className="flex items-center justify-between border-b border-slate-100 p-5"><div><h2 className="text-lg font-bold">{rep}</h2><p className="text-xs text-slate-500">{fmtDate(date)}</p></div><button onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"><Icons.X className="h-5 w-5" /></button></div>
      <div className="p-5">{!items ? <Loading /> : items.length === 0 ? <Empty title="No activity" hint="This person logged nothing on this day." /> : (
        <ul className="space-y-3">{items.map((a) => (<li key={a._id} className="rounded-lg bg-slate-50 p-3 text-sm"><div className="flex justify-between"><span className="font-semibold">{a.leadName || a.leadPhone || 'Lead'}</span><span className="text-xs text-slate-400">{timeAgo(a.at)}</span></div><p className="text-xs font-semibold text-brand-700">{label(a)}</p>{a.note && <p className="mt-1 text-slate-600">{a.note}</p>}</li>))}</ul>
      )}</div>
    </Drawer>
  );
};

const TargetModal: React.FC<{ row: any; month: string; onClose: () => void; onSaved: () => void }> = ({ row, month, onClose, onSaved }) => {
  const { settings } = useApp();
  const [t, setT] = useState({ leads: row.target?.leads || 0, wins: row.target?.wins || 0, revenue: row.target?.revenue || 0 });
  const save = async () => { try { await api.saveTarget({ user: row.rep, month, ...t }); toast.success('Target saved'); onSaved(); } catch (e: any) { toast.error(e.message); } };
  return (
    <Modal title={`Monthly target — ${row.rep}`} onClose={onClose} size="sm" footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save}>Save</button></>}>
      <p className="mb-3 text-xs text-slate-500">For {month}</p>
      <div className="space-y-3">
        <Field label={`${settings.labels.leads} to handle`}><input type="number" className="input" value={t.leads} onChange={(e) => setT({ ...t, leads: Number(e.target.value) })} /></Field>
        <Field label={`${settings.labels.purchased} (wins)`}><input type="number" className="input" value={t.wins} onChange={(e) => setT({ ...t, wins: Number(e.target.value) })} /></Field>
        <Field label={`Revenue (${settings.brand.currencySymbol})`}><input type="number" className="input" value={t.revenue} onChange={(e) => setT({ ...t, revenue: Number(e.target.value) })} /></Field>
      </div>
    </Modal>
  );
};

export default DailyReportView;
