import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Badge, BarList, Card, Empty, ErrorBox, Field, Loading, PageHeader, Tabs, TagInput, Toggle, toast } from '../components/ui';
import { ChatPanel, DayPicker } from '../components/ChatPanel';
import { PromptEditor } from '../components/PromptEditor';
import { fmtDate, todayStr } from '../lib/format';
import type { AiMessage, ScheduleConfig, TrainingSession } from '../types';

const pct = (s: TrainingSession) => (s.maxScore ? Math.round(((s.score || 0) / s.maxScore) * 100) : null);

export const SalesTrainingView: React.FC = () => {
  const { isAdmin, user } = useApp();
  const [tab, setTab] = useState('train');
  const [cfg, setCfg] = useState<ScheduleConfig | null>(null);
  const [aiOk, setAiOk] = useState(true);
  useEffect(() => { api.trainingConfig().then((r) => { setCfg(r.config); setAiOk(r.aiConfigured); }).catch(() => {}); }, []);

  const tabs = [{ id: 'train', label: 'My training' }, { id: 'ask', label: 'Ask the coach' }, ...(isAdmin ? [{ id: 'team', label: 'Team results' }, { id: 'settings', label: 'Settings' }] : [{ id: 'history', label: 'My history' }])];
  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <PageHeader title="Sales training" subtitle="Short AI-led lessons with a quiz — graded automatically" />
      {!aiOk && <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">AI is not configured — set <code>OPENAI_API_KEY</code> in the backend <code>.env</code> to run training sessions.</p>}
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      {tab === 'train' && <TrainTab />}
      {tab === 'ask' && <AskTab />}
      {tab === 'history' && <HistoryTab rep={user.username} />}
      {tab === 'team' && <TeamTab />}
      {tab === 'settings' && cfg && <SettingsTab cfg={cfg} setCfg={setCfg} />}
    </div>
  );
};

const TrainTab: React.FC = () => {
  const { settings, user } = useApp();
  const [session, setSession] = useState<TrainingSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);
  const total = settings.ai.salesTraining?.questionCount || 5;

  useEffect(() => { // resume today's session if there is one
    api.trainingSessions(todayStr()).then(async (r) => { const mine = r.sessions.find((x) => x.rep === user.username); if (mine) setSession((await api.trainingSession(mine._id)).session); }).catch(() => {}).finally(() => setLoading(false));
  }, []);
  const start = async () => { setBusy(true); try { setSession((await api.trainingStart(topic.trim() || undefined)).session); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); } };
  const reply = async (text: string) => {
    if (!session) return;
    setSession({ ...session, messages: [...session.messages, { role: 'user', content: text }] });
    try { setSession((await api.trainingReply(session._id, text)).session); } catch (e: any) { toast.error(e.message); setSession((await api.trainingSession(session._id)).session); }
  };

  if (loading) return <Loading />;
  if (!session) return (
    <Card><div className="mx-auto max-w-md space-y-3 py-6 text-center">
      <h3 className="text-lg font-bold">Ready for today’s session?</h3>
      <p className="text-sm text-slate-500">A quick lesson, then {total} question{total === 1 ? '' : 's'}. Leave the topic blank and the coach picks one.</p>
      <input className="input" placeholder="Optional topic, e.g. Handling price objections" value={topic} onChange={(e) => setTopic(e.target.value)} />
      <button className="btn-primary" onClick={start} disabled={busy}>{busy ? 'Preparing…' : 'Start training'}</button>
    </div></Card>
  );
  const p = pct(session);
  return (
    <Card title={`Topic: ${session.topic}`} actions={session.status === 'completed' ? <Badge color="#10b981">Completed{p !== null ? ` · ${p}%` : ''}</Badge> : <Badge color="#f59e0b">Question {Math.min(session.questionsAsked, total)} / {total}</Badge>}>
      <ChatPanel messages={session.messages} onSend={session.status === 'completed' ? undefined : reply} placeholder="Type your answer…" />
      {session.status === 'completed' && <p className="mt-3 text-center text-sm text-slate-500">Nice work — come back tomorrow for a new topic.</p>}
    </Card>
  );
};

const AskTab: React.FC = () => {
  const [msgs, setMsgs] = useState<AiMessage[]>([]);
  const ask = async (q: string) => {
    const history = msgs; setMsgs([...history, { role: 'user', content: q }]);
    try { const r = await api.trainingAsk(q, history); setMsgs((m) => [...m, { role: 'assistant', content: r.answer }]); } catch (e: any) { setMsgs((m) => [...m, { role: 'assistant', content: `⚠ ${e.message}` }]); }
  };
  return <Card title="Ask the sales coach"><ChatPanel messages={msgs} onSend={ask} placeholder="e.g. How do I handle “it’s too expensive”?" empty="Ask about objections, follow-ups, closing, scripts… anything sales." /></Card>;
};

const HistoryTab: React.FC<{ rep?: string }> = ({ rep }) => {
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => { api.trainingHistory(rep).then(setD).catch((e) => setError(e.message)); }, [rep]);
  if (error) return <ErrorBox message={error} />;
  if (!d) return <Loading />;
  return (
    <Card title={`Sessions — ${d.rep}`} pad={false}>
      {d.sessions.length === 0 ? <div className="p-6"><Empty title="No sessions yet" /></div> : (
        <table className="w-full text-sm"><thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-2">Date</th><th className="px-4 py-2">Topic</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Score</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{d.sessions.map((s: TrainingSession) => <tr key={s._id}><td className="px-4 py-2">{fmtDate(s.date)}</td><td className="px-4 py-2 font-semibold">{s.topic}</td><td className="px-4 py-2">{s.status === 'completed' ? 'Completed' : 'In progress'}</td><td className="px-4 py-2">{pct(s) !== null && s.status === 'completed' ? `${pct(s)}%` : '—'}</td></tr>)}</tbody></table>
      )}
    </Card>
  );
};

const TeamTab: React.FC = () => {
  const [d, setD] = useState<any>(null);
  const [rep, setRep] = useState('');
  const [reps, setReps] = useState<string[]>([]);
  const [open, setOpen] = useState<TrainingSession | null>(null);
  const [notify, setNotify] = useState(false);
  const load = useCallback(() => api.trainingHistory(rep || undefined).then(setD).catch((e) => toast.error(e.message)), [rep]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.users().then((r) => setReps(r.users.filter((u) => u.role === 'user').map((u) => u.username))).catch(() => {}); }, []);
  const trigger = async () => { setNotify(true); try { const r = await api.trainingTrigger(); toast.success(`Notified ${r.notified} team member(s)`); } catch (e: any) { toast.error(e.message); } finally { setNotify(false); } };
  if (!d) return <Loading />;
  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <div className="space-y-4">
        <Card title="Leaderboard">{d.leaderboard.length === 0 ? <Empty title="No completed sessions" /> : <BarList max={100} rows={d.leaderboard.map((l: any) => ({ label: l.rep, value: l.percent, right: `${l.percent}% · ${l.sessions}` }))} />}</Card>
        <button className="btn-secondary w-full" onClick={trigger} disabled={notify}>Send today’s training reminder</button>
      </div>
      <div className="space-y-4">
        <select className="input !w-auto" value={rep} onChange={(e) => setRep(e.target.value)}><option value="">My sessions</option>{reps.map((r) => <option key={r}>{r}</option>)}</select>
        <Card title={`Sessions — ${d.rep}`} pad={false}>
          {d.sessions.length === 0 ? <div className="p-6"><Empty title="No sessions" /></div> : (
            <ul className="divide-y divide-slate-100">{d.sessions.map((s: TrainingSession) => (
              <li key={s._id}><button className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-slate-50" onClick={async () => setOpen((await api.trainingSession(s._id)).session)}>
                <span><span className="font-semibold">{s.topic}</span><span className="ml-2 text-xs text-slate-400">{fmtDate(s.date)}</span></span>
                <span className="text-xs">{s.status === 'completed' ? `${pct(s)}%` : 'in progress'}</span></button></li>
            ))}</ul>
          )}
        </Card>
        {open && <Card title={`Transcript — ${open.topic}`} actions={<button className="text-xs text-slate-500" onClick={() => setOpen(null)}>Close</button>}><ChatPanel messages={open.messages} height="max-h-[420px] h-auto min-h-[200px]" /></Card>}
      </div>
    </div>
  );
};

const SettingsTab: React.FC<{ cfg: ScheduleConfig; setCfg: (c: ScheduleConfig) => void }> = ({ cfg, setCfg }) => {
  const save = async () => { try { await api.saveTrainingConfig(cfg); toast.success('Saved'); } catch (e: any) { toast.error(e.message); } };
  return (
    <Card title="Training settings">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Daily reminder"><Toggle checked={cfg.enabled} onChange={(v) => setCfg({ ...cfg, enabled: v })} label={cfg.enabled ? 'On' : 'Off'} /></Field>
        <Field label="Time"><input type="time" className="input" value={cfg.time} onChange={(e) => setCfg({ ...cfg, time: e.target.value })} /></Field>
        <Field label="Questions per session"><input type="number" min={1} max={15} className="input" value={cfg.questionCount || 5} onChange={(e) => setCfg({ ...cfg, questionCount: Number(e.target.value) })} /></Field>
        <Field label="Days"><DayPicker value={cfg.days} onChange={(d) => setCfg({ ...cfg, days: d })} /></Field>
      </div>
      <Field label="Topics" hint="Rotated automatically. Leave empty and the AI invents a fresh topic each day." className="mt-4"><TagInput value={cfg.topics || []} onChange={(t) => setCfg({ ...cfg, topics: t })} placeholder="Add a topic and press Enter" /></Field>
      <div className="mt-3 flex justify-end"><button className="btn-primary btn-sm" onClick={save}>Save settings</button></div>
      <div className="mt-4"><PromptEditor keys={['salesTraining', 'salesTrainingTopics', 'salesTrainingAssistant']} title="Sales training prompts" /></div>
    </Card>
  );
};

export default SalesTrainingView;
