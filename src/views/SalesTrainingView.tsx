import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Badge, BarList, Card, Empty, ErrorBox, Field, Loading, TagInput, Toggle, toast } from '../components/ui';
import { ChatPanel, DayPicker } from '../components/ChatPanel';
import { PromptEditor } from '../components/PromptEditor';
import { Icons } from '../components/Icons';
import { fmtDate, todayStr } from '../lib/format';
import type { AiMessage, ScheduleConfig, TrainingSession } from '../types';

const pct = (s: TrainingSession) => (s.maxScore ? Math.round(((s.score || 0) / s.maxScore) * 100) : null);

export const SalesTrainingView: React.FC = () => {
  const { isAdmin, user } = useApp();
  const [tab, setTab] = useState('train');
  const [cfg, setCfg] = useState<ScheduleConfig | null>(null);
  const [aiOk, setAiOk] = useState(true);

  useEffect(() => {
    api.trainingConfig().then((r) => { setCfg(r.config); setAiOk(r.aiConfigured); }).catch(() => {});
  }, []);

  const tabs = [
    { id: 'train', label: 'My Training' },
    { id: 'ask', label: 'Ask the Coach' },
    ...(isAdmin ? [{ id: 'team', label: 'Team Results' }, { id: 'settings', label: 'Settings' }] : [{ id: 'history', label: 'My History' }]),
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-6 py-4 shadow-sm sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-sm">
            <Icons.Presentation className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Sales Training</h1>
            <p className="text-xs text-slate-500">Short AI-led lessons with graded quizzes &amp; team leaderboard</p>
          </div>
        </div>
        <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === t.id ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {!aiOk && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
          AI is not configured — an admin needs to add the OpenAI key in <b>Connectors</b> to run training sessions.
        </p>
      )}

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

  useEffect(() => {
    api.trainingSessions(todayStr())
      .then(async (r) => {
        const mine = r.sessions.find((x) => x.rep === user.username);
        if (mine) setSession((await api.trainingSession(mine._id)).session);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user.username]);

  const start = async () => {
    setBusy(true);
    try { setSession((await api.trainingStart(topic.trim() || undefined)).session); }
    catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  const reply = async (text: string) => {
    if (!session) return;
    setSession({ ...session, messages: [...session.messages, { role: 'user', content: text }] });
    try { setSession((await api.trainingReply(session._id, text)).session); }
    catch (e: any) { toast.error(e.message); setSession((await api.trainingSession(session._id)).session); }
  };

  if (loading) return <Loading />;
  if (!session) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white p-8 shadow-sm">
        <div className="mx-auto max-w-md space-y-3 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <Icons.Presentation className="h-6 w-6" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">Ready for today’s session?</h3>
          <p className="text-xs text-slate-500">
            A quick lesson, then {total} question{total === 1 ? '' : 's'}. Leave the topic blank and the AI coach picks one.
          </p>
          <input
            className="input rounded-xl"
            placeholder="Optional topic, e.g. Handling price objections"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          />
          <button className="btn-primary rounded-xl" onClick={start} disabled={busy}>
            {busy ? 'Preparing…' : 'Start Training'}
          </button>
        </div>
      </div>
    );
  }
  const p = pct(session);
  return (
    <Card
      title={`Topic: ${session.topic}`}
      actions={
        session.status === 'completed' ? (
          <Badge color="#10b981">Completed{p !== null ? ` · ${p}%` : ''}</Badge>
        ) : (
          <Badge color="#f59e0b">Question {Math.min(session.questionsAsked, total)} / {total}</Badge>
        )
      }
    >
      <ChatPanel messages={session.messages} onSend={session.status === 'completed' ? undefined : reply} placeholder="Type your answer…" />
      {session.status === 'completed' && <p className="mt-3 text-center text-xs text-slate-500">Nice work — come back tomorrow for a new topic.</p>}
    </Card>
  );
};

const AskTab: React.FC = () => {
  const [msgs, setMsgs] = useState<AiMessage[]>([]);
  const ask = async (q: string) => {
    const history = msgs;
    setMsgs([...history, { role: 'user', content: q }]);
    try {
      const r = await api.trainingAsk(q, history);
      setMsgs((m) => [...m, { role: 'assistant', content: r.answer }]);
    } catch (e: any) {
      setMsgs((m) => [...m, { role: 'assistant', content: `⚠ ${e.message}` }]);
    }
  };
  return (
    <Card title="Ask the Sales Coach">
      <ChatPanel
        messages={msgs}
        onSend={ask}
        placeholder="e.g. How do I handle “it’s too expensive”?"
        empty="Ask about objections, follow-ups, closing, scripts… anything sales."
      />
    </Card>
  );
};

const HistoryTab: React.FC<{ rep?: string }> = ({ rep }) => {
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => { api.trainingHistory(rep).then(setD).catch((e) => setError(e.message)); }, [rep]);
  if (error) return <ErrorBox message={error} />;
  if (!d) return <Loading />;
  return (
    <Card title={`Sessions — ${d.rep}`} pad={false}>
      {d.sessions.length === 0 ? (
        <div className="p-6"><Empty title="No sessions yet" /></div>
      ) : (
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr><th className="px-4 py-2.5">Date</th><th className="px-4 py-2.5">Topic</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5">Score</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {d.sessions.map((s: TrainingSession) => (
              <tr key={s._id}>
                <td className="px-4 py-2.5">{fmtDate(s.date)}</td>
                <td className="px-4 py-2.5 font-semibold">{s.topic}</td>
                <td className="px-4 py-2.5">{s.status === 'completed' ? 'Completed' : 'In progress'}</td>
                <td className="px-4 py-2.5">{pct(s) !== null && s.status === 'completed' ? `${pct(s)}%` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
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
  useEffect(() => {
    api.users().then((r) => setReps(r.users.filter((u) => u.role === 'user').map((u) => u.username))).catch(() => {});
  }, []);

  const trigger = async () => {
    setNotify(true);
    try { const r = await api.trainingTrigger(); toast.success(`Notified ${r.notified} team member(s)`); }
    catch (e: any) { toast.error(e.message); }
    finally { setNotify(false); }
  };

  if (!d) return <Loading />;

  const sessions: TrainingSession[] = d.sessions || [];
  const completed = sessions.filter((s) => s.status === 'completed');
  const inProg = sessions.filter((s) => s.status !== 'completed');
  const scored = completed.map((s) => pct(s)).filter((v): v is number => v !== null);
  const avgScore = scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : 0;

  return (
    <div className="space-y-4">
      {/* 5 KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Team Members</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{reps.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Completed</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-600">{completed.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">In Progress</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-600">{inProg.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Total Sessions</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{sessions.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Avg Score</p>
          <p className="mt-1 text-2xl font-extrabold text-indigo-600">{avgScore}%</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
          <Card title="Leaderboard">
            {d.leaderboard.length === 0 ? (
              <Empty title="No completed sessions" />
            ) : (
              <BarList max={100} rows={d.leaderboard.map((l: any) => ({ label: l.rep, value: l.percent, right: `${l.percent}% · ${l.sessions}` }))} />
            )}
          </Card>
          <button className="btn-secondary w-full rounded-xl" onClick={trigger} disabled={notify}>
            Send today’s training reminder
          </button>
        </div>

        <div className="space-y-4">
          <select className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm" value={rep} onChange={(e) => setRep(e.target.value)}>
            <option value="">My sessions</option>
            {reps.map((r) => <option key={r}>{r}</option>)}
          </select>
          <Card title={`Sessions — ${d.rep}`} pad={false}>
            {sessions.length === 0 ? (
              <div className="p-6"><Empty title="No sessions" /></div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {sessions.map((s) => (
                  <li key={s._id}>
                    <button
                      className="flex w-full items-center justify-between px-4 py-3 text-left text-sm hover:bg-slate-50"
                      onClick={async () => setOpen((await api.trainingSession(s._id)).session)}
                    >
                      <span>
                        <span className="font-semibold text-slate-900">{s.topic}</span>
                        <span className="ml-2 text-xs text-slate-400">{fmtDate(s.date)}</span>
                      </span>
                      <Badge color={s.status === 'completed' ? '#10b981' : '#f59e0b'}>
                        {s.status === 'completed' ? `${pct(s)}%` : 'In progress'}
                      </Badge>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {open && (
            <Card
              title={`Transcript — ${open.topic}`}
              actions={<button className="text-xs font-semibold text-slate-500 hover:text-slate-800" onClick={() => setOpen(null)}>Close</button>}
            >
              <ChatPanel messages={open.messages} height="max-h-[420px] h-auto min-h-[200px]" />
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};

const SettingsTab: React.FC<{ cfg: ScheduleConfig; setCfg: (c: ScheduleConfig) => void }> = ({ cfg, setCfg }) => {
  const save = async () => {
    try { await api.saveTrainingConfig(cfg); toast.success('Saved'); }
    catch (e: any) { toast.error(e.message); }
  };
  return (
    <Card title="Training Settings">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Daily reminder"><Toggle checked={cfg.enabled} onChange={(v) => setCfg({ ...cfg, enabled: v })} label={cfg.enabled ? 'On' : 'Off'} /></Field>
        <Field label="Time"><input type="time" className="input" value={cfg.time} onChange={(e) => setCfg({ ...cfg, time: e.target.value })} /></Field>
        <Field label="Questions per session"><input type="number" min={1} max={15} className="input" value={cfg.questionCount || 5} onChange={(e) => setCfg({ ...cfg, questionCount: Number(e.target.value) })} /></Field>
        <Field label="Days"><DayPicker value={cfg.days} onChange={(d) => setCfg({ ...cfg, days: d })} /></Field>
      </div>
      <Field label="Topics" hint="Rotated automatically. Leave empty and the AI invents a fresh topic each day." className="mt-4">
        <TagInput value={cfg.topics || []} onChange={(t) => setCfg({ ...cfg, topics: t })} placeholder="Add a topic and press Enter" />
      </Field>
      <div className="mt-3 flex justify-end"><button className="btn-primary btn-sm rounded-xl" onClick={save}>Save settings</button></div>
      <div className="mt-4"><PromptEditor keys={['salesTraining', 'salesTrainingTopics', 'salesTrainingAssistant']} title="Sales training prompts" /></div>
    </Card>
  );
};

export default SalesTrainingView;
