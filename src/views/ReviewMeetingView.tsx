import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Badge, Card, Empty, ErrorBox, Field, Loading, PageHeader, Toggle, confirmDialog, toast } from '../components/ui';
import { ChatPanel, DayPicker } from '../components/ChatPanel';
import { PromptEditor } from '../components/PromptEditor';
import { fmtDate, todayStr } from '../lib/format';
import type { ReviewSession, ScheduleConfig } from '../types';

const STATUS: Record<string, { label: string; color: string }> = {
  pending: { label: 'Waiting', color: '#94a3b8' }, in_progress: { label: 'In progress', color: '#f59e0b' },
  completed: { label: 'Completed', color: '#10b981' }, no_response: { label: 'No response', color: '#ef4444' },
};
const VERDICT: Record<string, { label: string; color: string }> = { GOOD: { label: 'On track', color: '#10b981' }, NEEDS_IMPROVEMENT: { label: 'Needs improvement', color: '#ef4444' }, AVERAGE: { label: 'Average', color: '#f59e0b' } };

export const ReviewMeetingView: React.FC = () => {
  const { isAdmin, user, settings } = useApp();
  const [dates, setDates] = useState<any[]>([]);
  const [date, setDate] = useState(todayStr());
  const [sessions, setSessions] = useState<ReviewSession[] | null>(null);
  const [active, setActive] = useState<ReviewSession | null>(null);
  const [error, setError] = useState('');
  const [aiOk, setAiOk] = useState(true);
  const [cfg, setCfg] = useState<ScheduleConfig | null>(null);
  const [busy, setBusy] = useState(false);

  const loadSessions = useCallback(() => {
    api.reviewSessions(date).then((r) => { setSessions(r.sessions); setError(''); }).catch((e) => setError(e.message));
  }, [date]);
  useEffect(() => { setSessions(null); setActive(null); loadSessions(); }, [loadSessions]);
  useEffect(() => {
    api.reviewConfig().then((r) => { setCfg(r.config); setAiOk(r.aiConfigured); }).catch(() => {});
    if (isAdmin) api.reviewDates().then((r) => setDates(r.dates)).catch(() => {});
  }, [isAdmin]);

  const open = async (id: string) => { try { setActive((await api.reviewSession(id)).session); } catch (e: any) { toast.error(e.message); } };
  const start = async (rep?: string) => {
    setBusy(true);
    try {
      const r = await api.reviewStart(rep);
      if (r.session) setActive(r.session); else toast.success(`Prepared ${r.prepared} review(s) and notified the team`);
      loadSessions();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const reply = async (text: string) => {
    if (!active) return;
    setActive({ ...active, messages: [...active.messages, { role: 'user', content: text }] });
    try { const r = await api.reviewReply(active._id, text); setActive(r.session); if (r.done) loadSessions(); } catch (e: any) { toast.error(e.message); const f = await api.reviewSession(active._id); setActive(f.session); }
  };
  const finish = async () => { if (!active) return; try { setActive((await api.reviewFinish(active._id)).session); loadSessions(); } catch (e: any) { toast.error(e.message); } };
  const del = async () => {
    if (!active || !(await confirmDialog({ title: 'Delete this review?', danger: true, confirmLabel: 'Delete' }))) return;
    try { await api.reviewDelete(active._id); setActive(null); loadSessions(); } catch (e: any) { toast.error(e.message); }
  };
  const saveCfg = async () => { try { await api.saveReviewConfig(cfg); toast.success('Schedule saved'); } catch (e: any) { toast.error(e.message); } };

  const mine = sessions?.find((s) => s.rep === user.username);
  const closed = active && (active.status === 'completed' || active.status === 'no_response');

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <PageHeader title="Review meeting" subtitle={isAdmin ? 'A daily AI-led check-in with each team member — transcripts and verdicts in one place' : 'Your daily check-in with the AI manager'}
        actions={<>
          <input type="date" className="input !w-auto" value={date} max={todayStr()} onChange={(e) => e.target.value && setDate(e.target.value)} />
          {isAdmin ? <button className="btn-primary" disabled={busy || date !== todayStr()} onClick={() => start()} title={date !== todayStr() ? 'Only for today' : ''}>Prepare today's reviews</button>
            : date === todayStr() && !mine && <button className="btn-primary" disabled={busy} onClick={() => start()}>Start my review</button>}
        </>} />
      {!aiOk && <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">AI is not configured — set <code>OPENAI_API_KEY</code> in the backend <code>.env</code> to run reviews.</p>}
      {error && <ErrorBox message={error} onRetry={loadSessions} />}

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
          <Card title={`Reviews — ${fmtDate(date)}`} pad={false}>
            {!sessions ? <Loading /> : sessions.length === 0 ? <div className="p-5"><Empty title="No reviews this day" hint={isAdmin ? 'Prepare today’s reviews, or wait for the scheduled time.' : 'Start your review when you are ready.'} /></div> : (
              <ul className="divide-y divide-slate-100">{sessions.map((s) => {
                const st = STATUS[s.status] || STATUS.pending; const v = s.report && VERDICT[s.report.verdict];
                return (<li key={s._id}><button onClick={() => open(s._id)} className={`flex w-full items-center justify-between gap-2 px-4 py-3 text-left hover:bg-slate-50 ${active?._id === s._id ? 'bg-brand-50' : ''}`}>
                  <span className="font-semibold text-slate-800">{s.rep}</span><span className="flex gap-1.5">{v && <Badge color={v.color}>{v.label}</Badge>}<Badge color={st.color}>{st.label}</Badge></span></button></li>);
              })}</ul>
            )}
          </Card>
          {isAdmin && dates.length > 0 && (
            <Card title="Recent days" pad={false}><ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto">{dates.map((d) => (
              <li key={d.date}><button onClick={() => setDate(d.date)} className={`flex w-full justify-between px-4 py-2 text-left text-sm hover:bg-slate-50 ${d.date === date ? 'bg-brand-50' : ''}`}><span>{fmtDate(d.date)}</span><span className="text-xs text-slate-500">{d.completed}/{d.total}{d.needsImprovement ? <span className="ml-1 text-red-600">· {d.needsImprovement} ⚠</span> : ''}</span></button></li>
            ))}</ul></Card>
          )}
        </div>

        <Card title={active ? `${active.rep} — ${fmtDate(active.date)}` : 'Transcript'} actions={active && <div className="flex gap-2">
          {!closed && <button className="btn-secondary btn-sm" onClick={finish}>End review</button>}
          {isAdmin && <button className="btn-ghost btn-sm text-red-600" onClick={del}>Delete</button>}</div>}>
          {!active ? <Empty title="Select a review" hint={isAdmin ? 'Pick a team member on the left to read their transcript and the AI’s verdict.' : 'Open today’s review to chat with your AI manager.'} /> : (
            <div className="space-y-4">
              {active.report && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                  <div className="mb-2 flex items-center gap-2"><Badge color={(VERDICT[active.report.verdict] || VERDICT.AVERAGE).color}>{(VERDICT[active.report.verdict] || { label: active.report.verdict }).label}</Badge></div>
                  <p className="text-slate-700">{active.report.summary}</p>
                  {active.report.commitments?.length > 0 && <><p className="mt-3 text-xs font-bold uppercase text-slate-500">Commitments</p><ul className="list-disc pl-5 text-slate-700">{active.report.commitments.map((c, i) => <li key={i}>{c}</li>)}</ul></>}
                  {active.report.risks?.length > 0 && <><p className="mt-3 text-xs font-bold uppercase text-slate-500">Risks</p><ul className="list-disc pl-5 text-slate-700">{active.report.risks.map((c, i) => <li key={i}>{c}</li>)}</ul></>}
                  {active.report.coaching && <><p className="mt-3 text-xs font-bold uppercase text-slate-500">Coaching</p><p className="text-slate-700">{active.report.coaching}</p></>}
                </div>
              )}
              <ChatPanel messages={active.messages} onSend={!closed && active.rep === user.username ? reply : undefined}
                empty={active.status === 'pending' ? 'This review has not started yet — it opens when the team member does.' : 'No messages.'} />
            </div>
          )}
        </Card>
      </div>

      {isAdmin && cfg && (
        <Card title="Settings">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Scheduled nudge"><Toggle checked={cfg.enabled} onChange={(v) => setCfg({ ...cfg, enabled: v })} label={cfg.enabled ? 'On' : 'Off'} /></Field>
            <Field label="Time" hint={`Server timezone`}><input type="time" className="input" value={cfg.time} onChange={(e) => setCfg({ ...cfg, time: e.target.value })} /></Field>
            <Field label="Max exchanges"><input type="number" min={2} max={20} className="input" value={cfg.maxTurns || 8} onChange={(e) => setCfg({ ...cfg, maxTurns: Number(e.target.value) })} /></Field>
            <Field label="Days"><DayPicker value={cfg.days} onChange={(d) => setCfg({ ...cfg, days: d })} /></Field>
          </div>
          <p className="mt-2 text-xs text-slate-500">At the scheduled time each {settings.labels.rep.toLowerCase()} is notified (in-app, plus WhatsApp if a staff template is configured) that their review is ready.</p>
          <div className="mt-3 flex justify-end"><button className="btn-primary btn-sm" onClick={saveCfg}>Save schedule</button></div>
          <div className="mt-4"><PromptEditor keys={['reviewMeeting', 'reviewSummary']} title="Review meeting prompts" /></div>
        </Card>
      )}
    </div>
  );
};

export default ReviewMeetingView;
