import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Card, Drawer, Empty, ErrorBox, Field, Loading, Toggle, confirmDialog, toast } from '../components/ui';
import { ChatPanel, DayPicker } from '../components/ChatPanel';
import { PromptEditor } from '../components/PromptEditor';
import { Icons } from '../components/Icons';
import { fmtDate, todayStr } from '../lib/format';
import type { ReviewSession, ScheduleConfig } from '../types';

const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  pending: { label: 'Waiting', cls: 'text-slate-500' },
  in_progress: { label: 'In Progress', cls: 'text-amber-600' },
  completed: { label: 'Completed', cls: 'text-emerald-600' },
  no_response: { label: 'Not Attended', cls: 'text-rose-600' },
};

const RATING_PILL: Record<string, { label: string; cls: string }> = {
  GOOD: { label: 'GREEN', cls: 'border border-emerald-200 bg-emerald-50 text-emerald-700' },
  AVERAGE: { label: 'AMBER', cls: 'border border-amber-200 bg-amber-50 text-amber-700' },
  NEEDS_IMPROVEMENT: { label: 'RED', cls: 'border border-rose-200 bg-rose-50 text-rose-700' },
};

export const ReviewMeetingView: React.FC = () => {
  const { isAdmin, user, settings } = useApp();
  const [mainTab, setMainTab] = useState<'reviews' | 'settings'>('reviews');
  const [detailTab, setDetailTab] = useState<'transcript' | 'summary' | 'tasks' | 'coaching'>('transcript');
  const [sessionFilter, setSessionFilter] = useState<'all' | 'completed' | 'pending'>('all');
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
  }, []);

  const open = async (id: string) => {
    try {
      setActive((await api.reviewSession(id)).session);
      setDetailTab('transcript');
    } catch (e: any) { toast.error(e.message); }
  };

  const start = async (rep?: string) => {
    setBusy(true);
    try {
      const r = await api.reviewStart(rep);
      if (r.session) setActive(r.session);
      else toast.success(`Prepared ${r.prepared} review(s) and notified the team`);
      loadSessions();
    } catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  const reply = async (text: string) => {
    if (!active) return;
    setActive({ ...active, messages: [...active.messages, { role: 'user', content: text }] });
    try {
      const r = await api.reviewReply(active._id, text);
      setActive(r.session);
      if (r.done) loadSessions();
    } catch (e: any) {
      toast.error(e.message);
      const f = await api.reviewSession(active._id);
      setActive(f.session);
    }
  };

  const finish = async () => {
    if (!active) return;
    try { setActive((await api.reviewFinish(active._id)).session); loadSessions(); }
    catch (e: any) { toast.error(e.message); }
  };

  const del = async (id: string) => {
    if (!(await confirmDialog({ title: 'Delete this review?', danger: true, confirmLabel: 'Delete' }))) return;
    try {
      await api.reviewDelete(id);
      if (active?._id === id) setActive(null);
      loadSessions();
    } catch (e: any) { toast.error(e.message); }
  };

  const exportJson = () => {
    if (!sessions) return;
    const blob = new Blob([JSON.stringify(sessions, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `review-sessions-${date}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const saveCfg = async () => {
    try { await api.saveReviewConfig(cfg); toast.success('Schedule saved'); }
    catch (e: any) { toast.error(e.message); }
  };

  const list = sessions || [];
  const greenCount = list.filter((s) => s.report?.verdict === 'GOOD').length;
  const amberCount = list.filter((s) => s.report?.verdict === 'AVERAGE').length;
  const redCount = list.filter((s) => s.report?.verdict === 'NEEDS_IMPROVEMENT' || s.status === 'no_response').length;
  const completedCount = list.filter((s) => s.status === 'completed').length;
  const pendingCount = list.filter((s) => s.status !== 'completed').length;

  const filtered = list.filter((s) => {
    if (sessionFilter === 'completed') return s.status === 'completed';
    if (sessionFilter === 'pending') return s.status !== 'completed';
    return true;
  });

  const mine = list.find((s) => s.rep === user.username);
  const closed = active && (active.status === 'completed' || active.status === 'no_response');

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      {/* Top Navigation Tabs Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMainTab('reviews')}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              mainTab === 'reviews' ? 'bg-indigo-600 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Icons.Sparkles className="h-4 w-4" />
            <span>Review Meeting</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setMainTab('settings')}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                mainTab === 'settings' ? 'bg-indigo-600 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icons.Settings className="h-4 w-4" />
              <span>AI Meeting Settings</span>
            </button>
          )}
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-semibold text-indigo-700">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-500" />
          Morning Scrum
        </span>
      </div>

      {!aiOk && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
          AI is not configured — an admin needs to add the OpenAI key in <b>Connectors</b> to run reviews.
        </p>
      )}
      {error && <ErrorBox message={error} onRetry={loadSessions} />}

      {mainTab === 'settings' && isAdmin && cfg ? (
        <ReviewSettingsPanel cfg={cfg} setCfg={setCfg} onSave={saveCfg} />
      ) : (
        <>
          {/* Hero Action Card */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-6 py-4 shadow-sm">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
                <h1 className="text-lg font-bold text-slate-900">Review Meeting</h1>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                  Daily Sprint ({cfg?.time || '10:30'})
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Daily WhatsApp morning scrum sprint, {settings.labels.rep.toLowerCase()} task commitments, and CEO summaries.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-xs">
                <Icons.Calendar className="mr-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="date"
                  value={date}
                  max={todayStr()}
                  onChange={(e) => e.target.value && setDate(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
                />
              </div>
              {isAdmin ? (
                <button
                  disabled={busy || date !== todayStr()}
                  onClick={() => start()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Icons.CalendarCheck className="h-3.5 w-3.5" /> Start Review
                </button>
              ) : (
                date === todayStr() && !mine && (
                  <button
                    disabled={busy}
                    onClick={() => start()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
                  >
                    Start My Review
                  </button>
                )
              )}
              <button
                onClick={exportJson}
                disabled={!sessions?.length}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-50"
              >
                Export JSON
              </button>
            </div>
          </div>

          {/* 5 KPI Summary Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">Total Reviews</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">{list.length}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">{completedCount} completed</p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-sm">
              <p className="text-xs font-semibold text-emerald-700">Green Rated</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-600">{greenCount}</p>
              <p className="mt-0.5 text-[11px] text-emerald-600/80">Satisfactory performance</p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 shadow-sm">
              <p className="text-xs font-semibold text-amber-700">Amber Rated</p>
              <p className="mt-1 text-2xl font-extrabold text-amber-600">{amberCount}</p>
              <p className="mt-0.5 text-[11px] text-amber-600/80">Needs coaching</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 shadow-sm">
              <p className="text-xs font-semibold text-rose-700">Red Rated</p>
              <p className="mt-1 text-2xl font-extrabold text-rose-600">{redCount}</p>
              <p className="mt-0.5 text-[11px] text-rose-600/80">Escalate / Not attended</p>
            </div>
            <div className="rounded-2xl border border-purple-200 bg-purple-50/40 p-4 shadow-sm">
              <p className="text-xs font-semibold text-purple-700">Commitments</p>
              <p className="mt-1 text-2xl font-extrabold text-purple-600">
                {list.reduce((s, r) => s + (r.report?.commitments?.length || 0), 0)}
              </p>
              <p className="mt-0.5 text-[11px] text-purple-600/80">CRM action items</p>
            </div>
          </div>

          {/* Session Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: `All Sessions (${list.length})` },
              { id: 'completed', label: `Completed (${completedCount})` },
              { id: 'pending', label: `Pending / Other (${pendingCount})` },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setSessionFilter(f.id as any)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  sessionFilter === f.id ? 'bg-indigo-600 text-white shadow-xs' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Session Cards Grid */}
          {!sessions ? (
            <Loading />
          ) : filtered.length === 0 ? (
            <Empty
              title="No reviews for this filter"
              hint={isAdmin ? 'Click Start Review to prepare today’s sessions.' : 'Start your review when you are ready.'}
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((s) => {
                const st = STATUS_LABEL[s.status] || STATUS_LABEL.pending;
                const rating = s.report?.verdict
                  ? RATING_PILL[s.report.verdict] || RATING_PILL.AVERAGE
                  : s.status === 'no_response'
                    ? RATING_PILL.NEEDS_IMPROVEMENT
                    : { label: s.status === 'completed' ? 'GREEN' : 'PENDING', cls: 'border border-slate-200 bg-slate-50 text-slate-600' };

                return (
                  <div key={s._id} className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-bold text-slate-900">{s.rep}</h3>
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">Review</span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-400">{fmtDate(s.date)}</p>
                        </div>
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${rating.cls}`}>{rating.label}</span>
                      </div>

                      <div className="mt-4 space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Status:</span>
                          <span className={`font-bold ${st.cls}`}>{st.label}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Messages:</span>
                          <span className="font-bold text-slate-800">{s.messages?.length || 0}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Commitments:</span>
                          <span className="font-bold text-slate-800">{s.report?.commitments?.length || 0}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <button
                        onClick={() => open(s._id)}
                        className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                      >
                        View Full Review Audit →
                      </button>
                      {isAdmin && (
                        <button
                          onClick={() => del(s._id)}
                          title="Delete review"
                          className="flex h-8 w-8 items-center justify-center rounded-xl border border-rose-200 bg-rose-50/60 text-rose-500 hover:bg-rose-100"
                        >
                          <Icons.Trash className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Review Audit Drawer */}
      {active && (
        <Drawer onClose={() => setActive(null)} width="max-w-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-white px-5 py-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">{active.rep} — {fmtDate(active.date)}</h2>
              <p className="text-xs text-slate-400">Review Audit &amp; Transcript</p>
            </div>
            <div className="flex items-center gap-2">
              {!closed && <button className="btn-secondary btn-sm rounded-xl" onClick={finish}>End review</button>}
              <button onClick={() => setActive(null)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
                <Icons.X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="border-b border-slate-100 bg-white px-5 py-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {[
                { id: 'transcript', label: 'Transcript' },
                { id: 'summary', label: 'AI Summary' },
                { id: 'tasks', label: 'Commitments' },
                { id: 'coaching', label: 'Coaching' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setDetailTab(t.id as any)}
                  className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                    detailTab === t.id ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-5">
            {detailTab === 'transcript' ? (
              <ChatPanel
                messages={active.messages}
                onSend={!closed && active.rep === user.username ? reply : undefined}
                empty={active.status === 'pending' ? 'This review has not started yet — it opens when the team member does.' : 'No messages.'}
              />
            ) : detailTab === 'summary' ? (
              active.report ? (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm">
                  <span className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${(RATING_PILL[active.report.verdict] || RATING_PILL.AVERAGE).cls}`}>
                    {(RATING_PILL[active.report.verdict] || { label: active.report.verdict }).label}
                  </span>
                  <p className="leading-relaxed text-slate-700">{active.report.summary}</p>
                </div>
              ) : (
                <Empty title="No AI summary yet" hint="Summary is generated when the review finishes." />
              )
            ) : detailTab === 'tasks' ? (
              active.report ? (
                <div className="grid gap-4 text-sm sm:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <p className="mb-2 text-xs font-bold uppercase text-slate-500">Commitments</p>
                    {active.report.commitments?.length ? (
                      <ul className="list-disc space-y-1 pl-5 text-slate-700">{active.report.commitments.map((c, i) => <li key={i}>{c}</li>)}</ul>
                    ) : <p className="text-xs text-slate-400">None recorded</p>}
                  </div>
                  <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4">
                    <p className="mb-2 text-xs font-bold uppercase text-rose-600">Risks</p>
                    {active.report.risks?.length ? (
                      <ul className="list-disc space-y-1 pl-5 text-slate-700">{active.report.risks.map((c, i) => <li key={i}>{c}</li>)}</ul>
                    ) : <p className="text-xs text-slate-400">None flagged</p>}
                  </div>
                </div>
              ) : (
                <Empty title="No commitments yet" />
              )
            ) : (
              active.report?.coaching ? (
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 text-sm leading-relaxed text-slate-700">{active.report.coaching}</div>
              ) : (
                <Empty title="No coaching notes yet" />
              )
            )}
          </div>
        </Drawer>
      )}
    </div>
  );
};

const ReviewSettingsPanel: React.FC<{
  cfg: ScheduleConfig & Record<string, any>;
  setCfg: (c: any) => void;
  onSave: () => Promise<void>;
}> = ({ cfg, setCfg, onSave }) => {
  const { settings } = useApp();
  const [subTab, setSubTab] = useState<'schedule' | 'counselors' | 'ceo'>('schedule');
  const [counselorCat, setCounselorCat] = useState<'review' | 'scrum' | 'daily' | 'ai'>('review');
  const [staff, setStaff] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [customName, setCustomName] = useState('');
  const [recName, setRecName] = useState('');
  const [recPhone, setRecPhone] = useState('');
  const [recEmail, setRecEmail] = useState('');
  const [saving, setSaving] = useState(false);

  const [scrum, setScrum] = useState<any>(() => ({
    active: true,
    institute: settings.brand.name || 'Training Institute',
    startTime: '10:30',
    ceoTime: '11:00',
    minQ: 3,
    maxQ: 5,
    reminderMin: 10,
    autoCloseMin: 20,
    satReviewTime: '16:00',
    ceoReportTime: '18:30',
    satCeoTime: '17:30',
    ...(cfg.scrum || {}),
  }));

  const [selectedMap, setSelectedMap] = useState<Record<string, string[]>>({
    review: [],
    scrum: [],
    daily: [],
    ai: [],
  });
  const [recipients, setRecipients] = useState<{ name: string; phone: string; email?: string }[]>(() => {
    try {
      const saved = localStorage.getItem('review_ceo_recipients');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    api.staff()
      .then((r) => {
        const reps = (r.staff || []).filter((u: any) => u.role === 'user' && u.active !== false);
        setStaff(reps);
        const enrolled = reps.filter((u: any) => u.reviewEnabled !== false).map((u: any) => u.username);
        setSelectedMap((m) => ({
          review: m.review.length ? m.review : enrolled,
          scrum: m.scrum.length ? m.scrum : enrolled,
          daily: m.daily.length ? m.daily : enrolled,
          ai: m.ai.length ? m.ai : enrolled,
        }));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    try { localStorage.setItem('review_ceo_recipients', JSON.stringify(recipients)); } catch {}
  }, [recipients]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave();
    } finally {
      setSaving(false);
    }
  };

  const currentList = selectedMap[counselorCat] || [];
  const toggleRep = (name: string) => {
    setSelectedMap((m) => {
      const cur = m[counselorCat] || [];
      return { ...m, [counselorCat]: cur.includes(name) ? cur.filter((x) => x !== name) : [...cur, name] };
    });
  };
  const visibleStaff = staff.filter((u) => !search.trim() || u.username.toLowerCase().includes(search.toLowerCase()) || (u.userNumber || '').includes(search));

  const addRecipient = () => {
    if (!recName.trim() || !recPhone.trim()) return toast.error('Name and WhatsApp number are required');
    setRecipients((r) => [...r, { name: recName.trim(), phone: recPhone.trim(), email: recEmail.trim() }]);
    setRecName(''); setRecPhone(''); setRecEmail('');
  };

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-6 py-4 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-900">AI Meeting Settings</h2>
          <p className="text-xs text-slate-500">
            Configure Morning AI Scrum schedule, participating {settings.labels.rep.toLowerCase()}s, and CEO report recipients.
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save Configuration'}
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="flex gap-6 border-b border-slate-200 px-2">
        {[
          { id: 'schedule', label: 'Schedule & Timers' },
          { id: 'counselors', label: `${settings.labels.rep} Selection` },
          { id: 'ceo', label: 'CEO Recipients' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id as any)}
            className={`border-b-2 pb-2.5 text-xs font-semibold transition ${
              subTab === t.id ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'schedule' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">Review Meeting Schedule ({cfg.time || '17:00'})</h3>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${cfg.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                    {cfg.enabled ? 'Active' : 'Paused'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">Set the exact time to conduct the AI Review Meeting on WhatsApp.</p>
              </div>
              <Toggle checked={cfg.enabled} onChange={(v) => setCfg({ ...cfg, enabled: v })} label="Review Active" />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Review Meeting Time (Mon–Fri)" hint="Conducts at configured time">
                <input type="time" className="input" value={cfg.time} onChange={(e) => setCfg({ ...cfg, time: e.target.value })} />
              </Field>
              <Field label="Saturday Review Time" hint="Conducts on Saturdays">
                <input type="time" className="input" value={scrum.satReviewTime} onChange={(e) => setScrum({ ...scrum, satReviewTime: e.target.value })} />
              </Field>
              <Field label="Max Review Questions" hint="Between 2 and 25 questions">
                <input type="number" min={2} max={25} className="input" value={cfg.maxTurns || 8} onChange={(e) => setCfg({ ...cfg, maxTurns: Number(e.target.value) })} />
              </Field>
              <Field label="CEO Report Time (Mon–Fri)">
                <input type="time" className="input" value={scrum.ceoReportTime} onChange={(e) => setScrum({ ...scrum, ceoReportTime: e.target.value })} />
              </Field>
              <Field label="Saturday CEO Report Time">
                <input type="time" className="input" value={scrum.satCeoTime} onChange={(e) => setScrum({ ...scrum, satCeoTime: e.target.value })} />
              </Field>
              <Field label="Active Days">
                <DayPicker value={cfg.days} onChange={(d) => setCfg({ ...cfg, days: d })} />
              </Field>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">Morning AI Scrum ({scrum.startTime})</h3>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${scrum.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                    {scrum.active ? 'Active' : 'Paused'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">A rapid morning planning sprint per {settings.labels.rep.toLowerCase()} to lock in today’s CRM tasks.</p>
              </div>
              <Toggle checked={scrum.active} onChange={(v) => setScrum({ ...scrum, active: v })} label="Scrum Active" />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Institute / Company Name">
                <input className="input" value={scrum.institute} onChange={(e) => setScrum({ ...scrum, institute: e.target.value })} />
              </Field>
              <Field label="Scrum Start Time">
                <input type="time" className="input" value={scrum.startTime} onChange={(e) => setScrum({ ...scrum, startTime: e.target.value })} />
              </Field>
              <Field label="Scrum CEO Summary Time">
                <input type="time" className="input" value={scrum.ceoTime} onChange={(e) => setScrum({ ...scrum, ceoTime: e.target.value })} />
              </Field>
              <Field label="Scrum Questions (Min – Max)">
                <div className="flex items-center gap-2">
                  <input type="number" className="input" value={scrum.minQ} onChange={(e) => setScrum({ ...scrum, minQ: Number(e.target.value) })} />
                  <span className="text-slate-400">–</span>
                  <input type="number" className="input" value={scrum.maxQ} onChange={(e) => setScrum({ ...scrum, maxQ: Number(e.target.value) })} />
                </div>
              </Field>
              <Field label="Scrum Reminder (Min)">
                <input type="number" className="input" value={scrum.reminderMin} onChange={(e) => setScrum({ ...scrum, reminderMin: Number(e.target.value) })} />
              </Field>
              <Field label="Scrum Auto-Close (Min)">
                <input type="number" className="input" value={scrum.autoCloseMin} onChange={(e) => setScrum({ ...scrum, autoCloseMin: Number(e.target.value) })} />
              </Field>
            </div>
          </div>

          <PromptEditor keys={['reviewMeeting', 'reviewSummary']} title="Review meeting prompts" />
        </div>
      )}

      {subTab === 'counselors' && (
        <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
            {[
              { id: 'review', label: 'Review Meeting' },
              { id: 'scrum', label: 'Scrum Meeting' },
              { id: 'daily', label: 'Daily Report' },
              { id: 'ai', label: 'AI Report' },
            ].map((c) => (
              <button
                key={c.id}
                onClick={() => setCounselorCat(c.id as any)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  counselorCat === c.id ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{c.label}</span>
                <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-600">
                  {(selectedMap[c.id] || []).length}
                </span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Enrolled {settings.labels.rep}s{' '}
                <span className="ml-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-600">
                  {currentList.length} Selected
                </span>
              </h3>
              <p className="text-xs text-slate-400">Select which {settings.labels.rep.toLowerCase()}s participate in this meeting.</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setSelectedMap((m) => ({ ...m, [counselorCat]: staff.map((s) => s.username) }))} className="btn-secondary btn-sm rounded-xl">Select All</button>
              <button onClick={() => setSelectedMap((m) => ({ ...m, [counselorCat]: [] }))} className="btn-secondary btn-sm rounded-xl">Clear All</button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              className="input flex-1 rounded-xl"
              placeholder={`Search ${settings.labels.rep.toLowerCase()}s by name or number…`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="flex gap-2">
              <input
                className="input w-48 rounded-xl"
                placeholder="Add custom username…"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
              />
              <button
                onClick={() => {
                  if (!customName.trim()) return;
                  setSelectedMap((m) => ({ ...m, [counselorCat]: [...new Set([...currentList, customName.trim()])] }));
                  setCustomName('');
                }}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Add
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleStaff.map((u) => {
              const checked = currentList.includes(u.username);
              return (
                <div
                  key={u._id}
                  onClick={() => toggleRep(u.username)}
                  className={`cursor-pointer rounded-xl border p-3.5 transition ${
                    checked ? 'border-indigo-400 bg-indigo-50/30' : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{u.username}</p>
                      <p className="text-xs text-slate-400">{u.userNumber || 'No number'}</p>
                    </div>
                    <input type="checkbox" checked={checked} onChange={() => {}} className="mt-1 h-4 w-4 accent-indigo-600" />
                  </div>
                  <div className="mt-2.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-500">
                    WhatsApp: {u.userNumber || '—'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'ceo' && (
        <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div>
            <h3 className="text-sm font-bold text-slate-900">CEO &amp; Executive Recipients</h3>
            <p className="text-xs text-slate-400">Recipients who receive the Morning AI Scrum summary and Review Meeting CEO Report via WhatsApp.</p>
          </div>

          <div className="rounded-xl bg-slate-50 p-4">
            <p className="mb-2.5 text-xs font-bold text-slate-700">Add Executive Recipient</p>
            <div className="grid gap-2.5 sm:grid-cols-3">
              <input className="input rounded-xl" placeholder="Recipient Name (e.g. Managing Director)" value={recName} onChange={(e) => setRecName(e.target.value)} />
              <input className="input rounded-xl" placeholder="WhatsApp Number (e.g. 919876543210)" value={recPhone} onChange={(e) => setRecPhone(e.target.value)} />
              <input className="input rounded-xl" placeholder="Email Address (optional)" value={recEmail} onChange={(e) => setRecEmail(e.target.value)} />
            </div>
            <button onClick={addRecipient} className="mt-3 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700">
              + Add Recipient
            </button>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Configured Recipients ({recipients.length})
            </p>
            {recipients.length === 0 ? (
              <Empty title="No recipients configured yet" />
            ) : (
              <div className="space-y-2">
                {recipients.map((r, i) => (
                  <div key={i} className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{r.name}</p>
                      <p className="text-xs text-slate-500">WhatsApp: {r.phone}{r.email ? ` · ${r.email}` : ''}</p>
                    </div>
                    <button
                      onClick={() => setRecipients((prev) => prev.filter((_, idx) => idx !== i))}
                      className="text-xs font-semibold text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ReviewMeetingView;
