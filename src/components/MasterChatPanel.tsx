import React, { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Icons } from './Icons';

export interface ChatChartItem {
  label: string;
  value: number;
  displayValue?: string;
  sublabel?: string;
  secondaryValue?: number;
  secondaryLabel?: string;
}

export interface ChatChartSpec {
  id: string;
  type: 'bar' | 'donut' | 'line' | 'funnel' | 'column';
  title: string;
  unit?: string;
  centerLabel?: string;
  centerValue?: string;
  items: ChatChartItem[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  charts?: ChatChartSpec[];
  isReport?: boolean;
  reportTitle?: string;
  reportMeta?: { period?: string; kpis?: { label: string; value: string; sub?: string; tone?: string }[] } | null;
  createdAt: Date;
}

const CHART_PALETTE = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#ec4899', '#64748b'];

const InlineChartCard: React.FC<{ chart: ChatChartSpec }> = ({ chart }) => {
  const items = Array.isArray(chart.items) ? chart.items.filter((i) => i && i.label) : [];
  if (!items.length) return null;

  if (chart.type === 'donut') {
    const total = items.reduce((s, i) => s + Math.max(0, Number(i.value) || 0), 0);
    const r = 42;
    const c = 2 * Math.PI * r;
    let cum = 0;
    return (
      <div className="mt-2.5 rounded-xl border border-slate-200/80 bg-slate-50/90 p-3">
        <div className="mb-2.5 text-[11px] font-semibold text-slate-700">{chart.title}</div>
        <div className="flex flex-col items-center gap-3.5 sm:flex-row">
          <div className="relative h-28 w-28 shrink-0">
            <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
              <circle cx="55" cy="55" r={r} fill="none" stroke="currentColor" className="text-slate-200" strokeWidth="12" />
              {total > 0 && items.map((item, idx) => {
                const val = Math.max(0, Number(item.value) || 0);
                if (val <= 0) return null;
                const frac = val / total;
                const dash = frac * c;
                const offset = -cum * c;
                cum += frac;
                return (
                  <circle key={idx} cx="55" cy="55" r={r} fill="none" stroke={CHART_PALETTE[idx % CHART_PALETTE.length]} strokeWidth="12" strokeDasharray={`${dash} ${c}`} strokeDashoffset={offset} />
                );
              })}
            </svg>
            {(chart.centerValue || chart.centerLabel) && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-1 text-center">
                {chart.centerValue && <span className="max-w-[72px] truncate text-[11px] font-bold text-slate-800">{chart.centerValue}</span>}
                {chart.centerLabel && <span className="text-[9px] text-slate-500">{chart.centerLabel}</span>}
              </div>
            )}
          </div>
          <div className="w-full flex-1 space-y-1.5 min-w-0">
            {items.map((item, idx) => {
              const val = Math.max(0, Number(item.value) || 0);
              const pct = total > 0 ? ((val / total) * 100).toFixed(1) : '0.0';
              return (
                <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }} />
                    <span className="truncate font-medium text-slate-700">{item.label}</span>
                  </div>
                  <div className="shrink-0 text-right font-semibold text-slate-800">
                    {item.displayValue || val.toLocaleString('en-IN')} <span className="text-[10px] font-normal text-slate-500">({pct}%)</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (chart.type === 'funnel') {
    const maxVal = Math.max(1, ...items.map((i) => Math.max(0, Number(i.value) || 0)));
    return (
      <div className="mt-2.5 rounded-xl border border-slate-200/80 bg-slate-50/90 p-3">
        <div className="mb-2.5 text-[11px] font-semibold text-slate-700">{chart.title}</div>
        <div className="space-y-1.5">
          {items.map((item, idx) => {
            const val = Math.max(0, Number(item.value) || 0);
            const widthPct = val > 0 ? Math.max(18, (val / maxVal) * 100) : 12;
            return (
              <div key={idx} className="flex items-center gap-2 text-[11px]">
                <span className="w-24 shrink-0 truncate font-medium text-slate-700">{item.label}</span>
                <div className="flex flex-1 justify-center">
                  <div className="flex h-5 items-center justify-center rounded-md px-2 text-[10px] font-semibold text-white" style={{ width: `${widthPct}%`, backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }}>
                    {item.displayValue || val.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const maxVal = Math.max(1, ...items.map((i) => Math.max(Number(i.value) || 0, Number(i.secondaryValue) || 0)));
  return (
    <div className="mt-2.5 rounded-xl border border-slate-200/80 bg-slate-50/90 p-3">
      <div className="mb-2.5 text-[11px] font-semibold text-slate-700">{chart.title}</div>
      <div className="space-y-2">
        {items.map((item, idx) => {
          const val = Math.max(0, Number(item.value) || 0);
          const sec = Math.max(0, Number(item.secondaryValue) || 0);
          const pct = Math.min(100, (val / maxVal) * 100);
          const secPct = sec > 0 ? Math.min(100, (sec / maxVal) * 100) : 0;
          return (
            <div key={idx} className="space-y-0.5">
              <div className="flex items-baseline justify-between gap-2 text-[11px]">
                <span className="truncate font-medium text-slate-700">{item.label}</span>
                <span className="shrink-0 text-[10.5px] font-semibold text-slate-800">{item.displayValue || val.toLocaleString('en-IN')}</span>
              </div>
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                {secPct > 0 && <div className="absolute inset-y-0 left-0 rounded-full bg-slate-300" style={{ width: `${secPct}%` }} />}
                <div className="relative h-full rounded-full" style={{ width: `${val > 0 ? Math.max(3, pct) : 0}%`, backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const MasterChatPanel: React.FC<{ currentUser?: { id?: string; username?: string; role?: string } }> = ({ currentUser }) => {
  const { settings } = useApp();
  const brandName = settings.brand.name || 'Minmini';
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<any[]>([]);
  const [showSessionsList, setShowSessionsList] = useState(false);
  const [showStatsPanel, setShowStatsPanel] = useState(false);
  const [suggestedQuestions, setSuggestedQuestions] = useState<string[]>([]);
  const [statsQuestions, setStatsQuestions] = useState<string[]>([]);
  const [reportQuestions, setReportQuestions] = useState<string[]>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    inputRef.current?.focus();
    api.masterChatSessions().then((r) => setSessions(r.sessions || [])).catch(() => {});
    api.masterSuggestedQuestions().then((r) => {
      if (r.questions?.length) setSuggestedQuestions(r.questions);
      if (r.statisticsQuestions?.length) setStatsQuestions(r.statisticsQuestions);
      if (r.reportQuestions?.length) setReportQuestions(r.reportQuestions);
    }).catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setIsOpen(false);
    };
    const t = setTimeout(() => document.addEventListener('mousedown', onOutside), 0);
    return () => { clearTimeout(t); document.removeEventListener('mousedown', onOutside); };
  }, [isOpen]);

  const handleStartNewChat = () => {
    setSessionId(null);
    setMessages([]);
    setShowSessionsList(false);
    setShowStatsPanel(false);
  };

  const handleSelectSession = async (id: string) => {
    try {
      setLoading(true);
      setShowSessionsList(false);
      const r = await api.masterChatSession(id);
      if (r.session) {
        setSessionId(id);
        setMessages((r.session.messages || []).filter((m: any) => m.role === 'user' || m.role === 'assistant').map((m: any, idx: number) => ({
          id: `msg_${idx}`,
          role: m.role,
          content: m.content,
          charts: Array.isArray(m.charts) ? m.charts : [],
          isReport: Boolean(m.isReport),
          reportTitle: m.reportTitle,
          reportMeta: m.reportMeta || null,
          createdAt: new Date(m.createdAt || Date.now()),
        })));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSession = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await api.deleteMasterChatSession(id).catch(() => {});
    setSessions((prev) => prev.filter((s) => s.sessionId !== id));
    if (sessionId === id) handleStartNewChat();
  };

  const handleClearAllSessions = async () => {
    await api.clearMasterChatSessions().catch(() => {});
    setSessions([]);
    handleStartNewChat();
  };

  const handleSendMessage = async (textToSend?: string, origin?: 'chat' | 'statistics') => {
    const text = (textToSend ?? inputMessage).trim();
    if (!text || loading) return;
    setInputMessage('');
    setShowStatsPanel(false);
    setShowSessionsList(false);

    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: 'user', content: text, createdAt: new Date() }]);
    setLoading(true);
    try {
      const r = await api.masterChat({ sessionId: sessionId || undefined, message: text, origin });
      if (r.sessionId && !sessionId) {
        setSessionId(r.sessionId);
        api.masterChatSessions().then((s) => setSessions(s.sessions || [])).catch(() => {});
      }
      setMessages((prev) => [...prev, {
        id: `b_${Date.now()}`,
        role: 'assistant',
        content: r.answer || 'No response returned.',
        charts: Array.isArray(r.charts) ? r.charts : [],
        isReport: Boolean(r.isReport),
        reportTitle: r.reportTitle,
        reportMeta: r.reportMeta || null,
        createdAt: new Date(),
      }]);
    } catch (err: any) {
      setMessages((prev) => [...prev, { id: `e_${Date.now()}`, role: 'assistant', content: `⚠️ Error: ${err.message || 'Failed to get answer.'}`, createdAt: new Date() }]);
    } finally {
      setLoading(false);
    }
  };

  const renderInline = (text: string): React.ReactNode => {
    const regex = /(\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`)/g;
    const parts: React.ReactNode[] = [];
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      if (m.index > last) parts.push(text.slice(last, m.index));
      if (m[2]) parts.push(<strong key={m.index} className="font-semibold text-slate-900">{m[2]}</strong>);
      else if (m[3]) parts.push(<em key={m.index} className="italic">{m[3]}</em>);
      else if (m[4]) parts.push(<code key={m.index} className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-indigo-600">{m[4]}</code>);
      last = m.index + m[0].length;
    }
    if (last < text.length) parts.push(text.slice(last));
    return parts;
  };

  const renderContent = (content: string) => {
    const lines = String(content || '').split('\n');
    const out: React.ReactNode[] = [];
    let table: string[] = [];

    const flushTable = (key: string) => {
      if (table.length < 2) {
        table.forEach((l, i) => out.push(<p key={`${key}_${i}`} className="my-1">{renderInline(l)}</p>));
        table = [];
        return;
      }
      const splitRow = (r: string) => r.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      const headers = splitRow(table[0]);
      const rows = table.slice(2).map(splitRow);
      out.push(
        <div key={key} className="my-2 w-full overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse divide-y divide-slate-200 text-[11px]">
            <thead className="bg-slate-50">
              <tr>{headers.map((h, i) => <th key={i} className="px-2 py-1.5 text-left text-[10px] font-semibold uppercase text-slate-600">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {rows.map((cols, rIdx) => (
                <tr key={rIdx}>{headers.map((_, cIdx) => <td key={cIdx} className="px-2 py-1.5 text-slate-800">{renderInline(cols[cIdx] || '—')}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      table = [];
    };

    lines.forEach((line, idx) => {
      const tr = line.trim();
      if (tr.startsWith('|') && tr.endsWith('|')) {
        table.push(tr);
      } else {
        if (table.length) flushTable(`tbl_${idx}`);
        if (tr.startsWith('### ')) out.push(<h4 key={idx} className="mt-2.5 mb-1 text-sm font-bold text-slate-900">{renderInline(tr.slice(4))}</h4>);
        else if (tr.startsWith('## ')) out.push(<h3 key={idx} className="mt-2.5 mb-1 text-base font-bold text-slate-900">{renderInline(tr.slice(3))}</h3>);
        else if (tr.startsWith('- ') || tr.startsWith('* ')) out.push(<li key={idx} className="my-0.5 ml-4 list-disc leading-relaxed text-slate-800">{renderInline(tr.slice(2))}</li>);
        else if (!tr) out.push(<div key={idx} className="h-1.5" />);
        else out.push(<p key={idx} className="my-1 leading-relaxed text-slate-800">{renderInline(tr)}</p>);
      }
    });
    if (table.length) flushTable('tbl_end');
    return out;
  };

  return (
    <>
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl"
        >
          <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Icons.Bot className="h-4 w-4" />
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
          </span>
          <span className="text-left leading-tight">
            <span className="block text-xs font-bold text-slate-800">{brandName} AI</span>
            <span className="block text-[11px] text-slate-400">Ask anything</span>
          </span>
          <Icons.Sparkles className="ml-1 h-4 w-4 text-brand-500" />
        </button>
      )}

      {isOpen && (
        <div
          ref={panelRef}
          className="fixed bottom-4 right-4 z-50 flex h-[650px] max-h-[85vh] w-[460px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <Icons.Bot className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h3 className="truncate text-sm font-bold text-slate-900">{brandName} AI</h3>
                  <span className="shrink-0 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">Live</span>
                </div>
                <p className="truncate text-[11px] text-slate-500">
                  {currentUser?.username ? `Scoped as ${currentUser.username} (${currentUser.role || 'user'})` : 'Instant CRM intelligence'}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => { setShowStatsPanel((v) => !v); setShowSessionsList(false); }}
                className={`rounded-lg p-1.5 transition ${showStatsPanel ? 'bg-indigo-50 text-indigo-600' : 'text-slate-500 hover:bg-slate-100'}`}
                title="CRM Statistics"
              >
                <Icons.BarChart3 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => { setShowSessionsList((v) => !v); setShowStatsPanel(false); }}
                className={`rounded-lg p-1.5 transition ${showSessionsList ? 'bg-blue-50 text-blue-600' : 'text-slate-500 hover:bg-slate-100'}`}
                title="Past conversations"
              >
                <Icons.Clock className="h-4 w-4" />
              </button>
              <button type="button" onClick={handleStartNewChat} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" title="New Chat">
                <Icons.Plus className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => setIsOpen(false)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" title="Close">
                <Icons.X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {showStatsPanel && (
            <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/50 p-4">
              <div className="mb-2.5 flex items-center justify-between border-b border-slate-200 pb-1.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-700">CRM Statistics</span>
                <button type="button" onClick={() => setShowStatsPanel(false)} className="text-xs text-slate-400 hover:text-slate-600">Close</button>
              </div>
              <div className="space-y-2">
                {statsQuestions.map((q) => (
                  <button key={q} type="button" onClick={() => handleSendMessage(q, 'statistics')} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left text-xs text-slate-700 shadow-xs transition hover:bg-indigo-50/60 hover:text-indigo-700">
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {showSessionsList && (
            <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/50 p-4">
              <div className="mb-2 flex items-center justify-between border-b border-slate-200 pb-1.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-700">Past Conversations</span>
                <div className="flex items-center gap-3">
                  {sessions.length > 0 && (
                    <button type="button" onClick={handleClearAllSessions} className="flex items-center gap-1 text-[11px] font-medium text-red-500 hover:underline">
                      <Icons.Trash className="h-3 w-3" /> Clear All
                    </button>
                  )}
                  <button type="button" onClick={handleStartNewChat} className="text-xs font-medium text-blue-600 hover:underline">+ Start New Chat</button>
                </div>
              </div>
              {sessions.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">No previous conversations.</p>
              ) : (
                <div className="space-y-1">
                  {sessions.map((s) => (
                    <div
                      key={s.sessionId}
                      onClick={() => handleSelectSession(s.sessionId)}
                      className={`group flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-xs ${
                        sessionId === s.sessionId ? 'border border-blue-200 bg-blue-50 font-semibold text-blue-900' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="mr-2 flex-1 truncate">{s.title || `Conversation ${s.sessionId.slice(-4)}`}</span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {s.origin === 'statistics' && (
                          <span className="rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600">Stats</span>
                        )}
                        <button type="button" onClick={(e) => handleDeleteSession(s.sessionId, e)} className="rounded p-1 text-red-500 opacity-75 hover:bg-red-50 hover:opacity-100">
                          <Icons.Trash className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {!showStatsPanel && !showSessionsList && (
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-50/50 p-4">
              {messages.length === 0 && !inputMessage.trimStart().startsWith('/') && (
                <div className="flex min-h-full flex-col items-center justify-center px-2 py-4 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700 shadow-sm">
                    <Icons.Bot className="h-6 w-6" />
                  </div>
                  <h4 className="mb-1 text-sm font-semibold text-slate-900">How can I help you today?</h4>
                  <p className="mb-4 max-w-xs text-xs leading-relaxed text-slate-500">
                    Ask questions about {settings.labels.leads.toLowerCase()}, conversions, revenue, remarks, or specific lead details.
                  </p>
                  <div className="w-full space-y-1.5 text-left">
                    <span className="block px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Try asking:</span>
                    {suggestedQuestions.map((q) => (
                      <button key={q} type="button" onClick={() => handleSendMessage(q)} className="w-full rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-left text-xs text-slate-700 shadow-xs transition hover:bg-indigo-50/60 hover:text-indigo-700">
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((m) => {
                const isUser = m.role === 'user';
                return (
                  <div key={m.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                    <div className={`max-w-[94%] rounded-2xl px-3.5 py-2.5 text-xs shadow-xs ${
                      isUser ? 'bg-blue-600 text-white' : 'border border-slate-200/80 bg-white text-slate-800'
                    }`}>
                      {isUser ? (
                        <p className="whitespace-pre-wrap">{m.content}</p>
                      ) : (
                        <div>
                          {m.isReport && m.reportMeta?.kpis && (
                            <div className="mb-3 grid grid-cols-3 gap-1.5">
                              {m.reportMeta.kpis.map((k, i) => (
                                <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2">
                                  <div className="truncate text-[9.5px] font-bold uppercase text-slate-500">{k.label}</div>
                                  <div className="truncate text-xs font-bold text-slate-900">{k.value}</div>
                                  {k.sub && <div className="truncate text-[9.5px] text-slate-500">{k.sub}</div>}
                                </div>
                              ))}
                            </div>
                          )}
                          {renderContent(m.content)}
                          {Array.isArray(m.charts) && m.charts.map((ch, idx) => <InlineChartCard key={ch.id || idx} chart={ch} />)}
                        </div>
                      )}
                    </div>
                    <span className="mt-1 px-1 text-[10px] text-slate-400">
                      {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                );
              })}

              {loading && (
                <div className="flex items-center gap-2 px-1 py-1 text-xs text-slate-500">
                  <Icons.Sparkles className="h-4 w-4 animate-pulse text-blue-600" />
                  <span>Analyzing live CRM data…</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}

          <div className="shrink-0 border-t border-slate-200 bg-white p-3">
            {/^\/(?:r(?:e(?:p(?:o(?:r(?:t)?)?)?)?)?)?$/i.test(inputMessage.trim()) && reportQuestions.length > 0 && (
              <div className="mb-2 max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-indigo-200 bg-indigo-50/90 p-2.5">
                <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-indigo-700">/Report Questions</div>
                {reportQuestions.map((q) => (
                  <button key={q} type="button" onClick={() => handleSendMessage(q)} className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left text-[11px] text-slate-700 hover:bg-indigo-100/60">
                    {q}
                  </button>
                ))}
              </div>
            )}
            <form onSubmit={(e) => { e.preventDefault(); handleSendMessage(); }} className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                placeholder="Ask in English, தமிழ், Tanglish, or /Report <question>..."
                disabled={loading}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !inputMessage.trim()}
                className="flex shrink-0 items-center justify-center rounded-xl bg-blue-600 p-2.5 text-white shadow-xs transition hover:bg-blue-700 disabled:bg-slate-300"
              >
                <Icons.Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default MasterChatPanel;
