import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Card, Empty, ErrorBox, Field, Loading, Modal, Spinner, toast } from '../components/ui';
import { ChatPanel } from '../components/ChatPanel';
import { PromptEditor } from '../components/PromptEditor';
import { Icons } from '../components/Icons';
import { timeAgo } from '../lib/format';
import type { AiMessage } from '../types';

type Cat = { id: string; label: string; query: string };
type Item = { title: string; link: string; source: string; pubDate: string };
type SavedInsight = Item & { mentorPlan?: string };

export const AiMentorView: React.FC = () => {
  const { isAdmin, settings, user } = useApp();
  const [activeTab, setActiveTab] = useState<'mentor' | 'questions'>('mentor');
  const [cats, setCats] = useState<Cat[]>([]);
  const [cat, setCat] = useState('');
  const [items, setItems] = useState<Item[] | null>(null);
  const [updated, setUpdated] = useState<string>();
  const [error, setError] = useState('');
  const [editCats, setEditCats] = useState(false);
  const [msgs, setMsgs] = useState<AiMessage[]>([]);
  const [mentorInsights, setMentorInsights] = useState<SavedInsight[]>(() => {
    try {
      const saved = localStorage.getItem('ai_mentor_insights');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [expandedUrls, setExpandedUrls] = useState<Record<string, boolean>>({});
  const [loadingUrls, setLoadingUrls] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try { localStorage.setItem('ai_mentor_insights', JSON.stringify(mentorInsights)); } catch {}
  }, [mentorInsights]);

  const loadCats = useCallback(() => {
    api.mentorCategories()
      .then((r) => { setCats(r.categories); setCat((c) => c || r.categories[0]?.id || ''); })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => { loadCats(); }, [loadCats]);

  const loadNews = useCallback((refresh = false) => {
    if (!cat) return;
    setItems(null);
    api.mentorInsights(cat, refresh)
      .then((r) => { setItems(r.insights); setUpdated(r.updatedAt); setError(''); })
      .catch((e) => { setError(e.message); setItems([]); });
  }, [cat]);
  useEffect(() => { loadNews(); }, [loadNews]);

  const handleAddToMentor = async (item: Item) => {
    if (!mentorInsights.some((x) => x.link === item.link)) {
      setMentorInsights((prev) => [item, ...prev]);
    }
    setActiveTab('mentor');
    setExpandedUrls((p) => ({ ...p, [item.link]: true }));

    const existing = mentorInsights.find((x) => x.link === item.link && x.mentorPlan);
    if (existing) return;

    setLoadingUrls((p) => ({ ...p, [item.link]: true }));
    try {
      const r = await api.mentorPlan(item);
      setMentorInsights((prev) => prev.map((x) => (x.link === item.link ? { ...x, mentorPlan: r.plan } : x)));
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoadingUrls((p) => ({ ...p, [item.link]: false }));
    }
  };

  const handleRemove = (link: string) => setMentorInsights((prev) => prev.filter((x) => x.link !== link));

  const ask = async (q: string) => {
    const history = msgs;
    setMsgs([...history, { role: 'user', content: q }]);
    try {
      const r = await api.mentorAsk(q, history);
      setMsgs((m) => [...m, { role: 'assistant', content: r.answer }]);
    } catch (e: any) {
      setMsgs((m) => [...m, { role: 'assistant', content: `⚠ ${e.message}` }]);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {/* Header Bar (Masterbot style) */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-6 py-4 shadow-sm sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
            <Icons.Bot className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold leading-tight text-slate-900">AI Mentor</h1>
            <p className="text-xs text-slate-500">
              {activeTab === 'questions'
                ? `${settings.brand.name} · ${settings.brand.industry || 'Industry'} Growth & Live Tech Intelligence`
                : `AI Business Mentor · Actionable Insights for ${settings.brand.name}`}
              {user?.username ? ` · ${user.username}` : ''}
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            onClick={() => setActiveTab('mentor')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === 'mentor' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            AI Mentor ({mentorInsights.length})
          </button>
          <button
            onClick={() => setActiveTab('questions')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === 'questions' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Industry Intelligence
          </button>
        </div>
      </div>

      {activeTab === 'mentor' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Saved Action Plans</h2>
              <button onClick={() => setActiveTab('questions')} className="text-xs font-semibold text-emerald-600 hover:underline">
                + Browse Industry News
              </button>
            </div>
            {mentorInsights.length === 0 ? (
              <Empty
                title="No saved insights yet"
                hint="Open Industry Intelligence and click Action Plan on any headline to save it here."
                action={<button className="btn-primary btn-sm rounded-xl" onClick={() => setActiveTab('questions')}>Explore Headlines</button>}
              />
            ) : (
              <div className="space-y-3">
                {mentorInsights.map((it) => {
                  const exp = !!expandedUrls[it.link];
                  const busy = !!loadingUrls[it.link];
                  return (
                    <div key={it.link} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-2">
                        <a href={it.link} target="_blank" rel="noreferrer noopener" className="text-xs font-bold text-slate-900 hover:text-emerald-700">
                          {it.title}
                        </a>
                        <button onClick={() => handleRemove(it.link)} className="shrink-0 text-slate-300 hover:text-red-500">
                          <Icons.X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">{it.source}{it.pubDate ? ` · ${timeAgo(it.pubDate)}` : ''}</p>
                      <button
                        onClick={() => setExpandedUrls((p) => ({ ...p, [it.link]: !exp }))}
                        className="mt-2 text-xs font-semibold text-emerald-600 hover:underline"
                      >
                        {exp ? 'Hide Action Plan ▲' : 'Show Action Plan ▼'}
                      </button>
                      {exp && (
                        <div className="mt-2.5 rounded-xl bg-emerald-50/60 p-3 text-xs leading-relaxed text-slate-700">
                          {busy ? (
                            <span className="inline-flex items-center gap-2 text-emerald-700"><Spinner className="h-3.5 w-3.5" /> Generating AI plan…</span>
                          ) : (
                            <p className="whitespace-pre-wrap">{it.mentorPlan || 'Plan ready.'}</p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            <Card title="Ask the Business Mentor">
              <ChatPanel
                messages={msgs}
                onSend={ask}
                placeholder="Ask about strategy, campaigns, pricing, hiring…"
                empty="Ask the mentor anything about growing your business."
              />
            </Card>
          </div>
        </div>
      )}

      {activeTab === 'questions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {cats.map((c) => (
              <button
                key={c.id}
                onClick={() => setCat(c.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  cat === c.id ? 'bg-emerald-600 text-white shadow-xs' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
                }`}
              >
                {c.label}
              </button>
            ))}
            <button className="btn-secondary btn-sm rounded-xl" onClick={() => loadNews(true)} title="Fetch fresh headlines">
              <Icons.RefreshCcw className="h-3.5 w-3.5" /> Refresh
            </button>
            {isAdmin && (
              <button className="btn-ghost btn-sm ml-auto" onClick={() => setEditCats(true)}>
                <Icons.Edit className="h-3.5 w-3.5" /> Edit categories
              </button>
            )}
          </div>
          {error && <ErrorBox message={error} onRetry={() => loadNews()} />}
          {!items ? (
            <Loading />
          ) : items.length === 0 ? (
            <Empty title="No headlines found" hint="Try another category, or refresh in a moment." />
          ) : (
            <ul className="space-y-2.5">
              {items.map((it, i) => (
                <li key={i} className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
                  <div className="min-w-0">
                    <a href={it.link} target="_blank" rel="noreferrer noopener" className="text-sm font-semibold text-slate-900 hover:text-emerald-700">
                      {it.title}
                    </a>
                    <p className="mt-0.5 text-xs text-slate-500">{it.source}{it.pubDate ? ` · ${timeAgo(it.pubDate)}` : ''}</p>
                  </div>
                  <button className="btn-secondary btn-sm shrink-0 rounded-xl" onClick={() => handleAddToMentor(it)}>
                    <Icons.Sparkles className="h-3.5 w-3.5 text-emerald-600" /> Add to AI Mentor
                  </button>
                </li>
              ))}
            </ul>
          )}
          {updated && <p className="text-xs text-slate-400">Updated {timeAgo(updated)} · headlines cached for 3 hours</p>}
        </div>
      )}

      {isAdmin && <PromptEditor keys={['aiMentor']} title="AI mentor prompt" />}
      {editCats && <CategoryModal cats={cats} onClose={() => setEditCats(false)} onSaved={() => { setEditCats(false); setCat(''); loadCats(); }} />}
    </div>
  );
};

const CategoryModal: React.FC<{ cats: Cat[]; onClose: () => void; onSaved: () => void }> = ({ cats, onClose, onSaved }) => {
  const [rows, setRows] = useState<Cat[]>(cats.length ? cats : [{ id: '', label: '', query: '' }]);
  const upd = (i: number, p: Partial<Cat>) => setRows((r) => r.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const save = async () => {
    try {
      await api.saveMentorCategories(rows.filter((r) => r.label.trim() && r.query.trim()));
      toast.success('Categories saved');
      onSaved();
    } catch (e: any) {
      toast.error(e.message);
    }
  };
  return (
    <Modal title="News categories" onClose={onClose} size="lg" footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save}>Save</button></>}>
      <p className="mb-3 text-xs text-slate-500">Each category is a news search. Use <code>{'{{industry}}'}</code> or <code>{'{{company}}'}</code> in the query to insert your workspace values.</p>
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={i} className="flex gap-2">
            <Field className="w-40 shrink-0"><input className="input" placeholder="Label" value={r.label} onChange={(e) => upd(i, { label: e.target.value })} /></Field>
            <Field className="flex-1"><input className="input" placeholder="Search query, e.g. Meta ads algorithm changes" value={r.query} onChange={(e) => upd(i, { query: e.target.value })} /></Field>
            <button className="p-2 text-slate-400 hover:text-red-600" onClick={() => setRows((x) => x.filter((_, k) => k !== i))}><Icons.X className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
      {rows.length < 10 && <button className="btn-ghost btn-sm mt-3" onClick={() => setRows((r) => [...r, { id: '', label: '', query: '' }])}><Icons.Plus className="h-3.5 w-3.5" /> Add category</button>}
    </Modal>
  );
};

export default AiMentorView;
