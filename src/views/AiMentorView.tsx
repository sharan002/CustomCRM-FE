import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Card, Empty, ErrorBox, Field, Loading, Modal, PageHeader, Spinner, Tabs, toast } from '../components/ui';
import { ChatPanel } from '../components/ChatPanel';
import { PromptEditor } from '../components/PromptEditor';
import { Icons } from '../components/Icons';
import { timeAgo } from '../lib/format';
import type { AiMessage } from '../types';

type Cat = { id: string; label: string; query: string };
type Item = { title: string; link: string; source: string; pubDate: string };

/** Industry news + an AI mentor. Categories and the mentor's prompt are both editable by admins in place. */
export const AiMentorView: React.FC = () => {
  const { isAdmin, settings } = useApp();
  const [tab, setTab] = useState('news');
  const [cats, setCats] = useState<Cat[]>([]);
  const [cat, setCat] = useState('');
  const [items, setItems] = useState<Item[] | null>(null);
  const [updated, setUpdated] = useState<string>();
  const [error, setError] = useState('');
  const [plan, setPlan] = useState<{ item: Item; text?: string } | null>(null);
  const [editCats, setEditCats] = useState(false);
  const [msgs, setMsgs] = useState<AiMessage[]>([]);

  const loadCats = useCallback(() => api.mentorCategories().then((r) => { setCats(r.categories); setCat((c) => c || r.categories[0]?.id || ''); }).catch((e) => setError(e.message)), []);
  useEffect(() => { loadCats(); }, [loadCats]);
  const loadNews = useCallback((refresh = false) => {
    if (!cat) return; setItems(null);
    api.mentorInsights(cat, refresh).then((r) => { setItems(r.insights); setUpdated(r.updatedAt); setError(''); }).catch((e) => { setError(e.message); setItems([]); });
  }, [cat]);
  useEffect(() => { loadNews(); }, [loadNews]);

  const openPlan = async (item: Item) => {
    setPlan({ item });
    try { setPlan({ item, text: (await api.mentorPlan(item)).plan }); } catch (e: any) { setPlan({ item, text: `⚠ ${e.message}` }); }
  };
  const ask = async (q: string) => {
    const history = msgs; setMsgs([...history, { role: 'user', content: q }]);
    try { const r = await api.mentorAsk(q, history); setMsgs((m) => [...m, { role: 'assistant', content: r.answer }]); } catch (e: any) { setMsgs((m) => [...m, { role: 'assistant', content: `⚠ ${e.message}` }]); }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <PageHeader title="AI mentor" subtitle={`Stay current on ${settings.brand.industry || 'your industry'} and get a plan for what to do about it`} />
      <Tabs tabs={[{ id: 'news', label: 'Industry news' }, { id: 'chat', label: 'Ask the mentor' }]} active={tab} onChange={setTab} />

      {tab === 'news' && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {cats.map((c) => <button key={c.id} onClick={() => setCat(c.id)} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${cat === c.id ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>{c.label}</button>)}
            <button className="btn-ghost btn-sm" onClick={() => loadNews(true)} title="Fetch fresh headlines"><Icons.RefreshCcw className="h-3.5 w-3.5" /></button>
            {isAdmin && <button className="btn-ghost btn-sm ml-auto" onClick={() => setEditCats(true)}><Icons.Edit className="h-3.5 w-3.5" /> Edit categories</button>}
          </div>
          {error && <ErrorBox message={error} onRetry={() => loadNews()} />}
          {!items ? <Loading /> : items.length === 0 ? <Empty title="No headlines found" hint="Try another category, or refresh in a moment." /> : (
            <ul className="space-y-2">{items.map((it, i) => (
              <li key={i} className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
                <div className="min-w-0"><a href={it.link} target="_blank" rel="noreferrer noopener" className="font-semibold text-slate-900 hover:text-brand-700">{it.title}</a><p className="mt-0.5 text-xs text-slate-500">{it.source}{it.pubDate ? ` · ${timeAgo(it.pubDate)}` : ''}</p></div>
                <button className="btn-secondary btn-sm shrink-0" onClick={() => openPlan(it)}><Icons.Sparkles className="h-3.5 w-3.5" /> Action plan</button>
              </li>
            ))}</ul>
          )}
          {updated && <p className="text-xs text-slate-400">Updated {timeAgo(updated)} · headlines cached for 3 hours</p>}
        </>
      )}

      {tab === 'chat' && <Card title="Business mentor"><ChatPanel messages={msgs} onSend={ask} placeholder="Ask about strategy, campaigns, pricing, hiring…" empty="Ask the mentor anything about growing your business." /></Card>}

      {isAdmin && <PromptEditor keys={['aiMentor']} title="AI mentor prompt" />}

      {plan && (
        <Modal title="Action plan" onClose={() => setPlan(null)} size="lg">
          <p className="mb-3 text-sm font-semibold text-slate-800">{plan.item.title}</p>
          {plan.text ? <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{plan.text}</p> : <div className="flex items-center gap-2 py-6 text-sm text-slate-500"><Spinner /> Thinking…</div>}
        </Modal>
      )}
      {editCats && <CategoryModal cats={cats} onClose={() => setEditCats(false)} onSaved={() => { setEditCats(false); setCat(''); loadCats(); }} />}
    </div>
  );
};

const CategoryModal: React.FC<{ cats: Cat[]; onClose: () => void; onSaved: () => void }> = ({ cats, onClose, onSaved }) => {
  const [rows, setRows] = useState<Cat[]>(cats.length ? cats : [{ id: '', label: '', query: '' }]);
  const upd = (i: number, p: Partial<Cat>) => setRows((r) => r.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const save = async () => { try { await api.saveMentorCategories(rows.filter((r) => r.label.trim() && r.query.trim())); toast.success('Categories saved'); onSaved(); } catch (e: any) { toast.error(e.message); } };
  return (
    <Modal title="News categories" onClose={onClose} size="lg" footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save}>Save</button></>}>
      <p className="mb-3 text-xs text-slate-500">Each category is a news search. Use <code>{'{{industry}}'}</code> or <code>{'{{company}}'}</code> in the query to insert your workspace values.</p>
      <div className="space-y-2">{rows.map((r, i) => (
        <div key={i} className="flex gap-2"><Field className="w-40 shrink-0"><input className="input" placeholder="Label" value={r.label} onChange={(e) => upd(i, { label: e.target.value })} /></Field>
          <Field className="flex-1"><input className="input" placeholder="Search query, e.g. Meta ads algorithm changes" value={r.query} onChange={(e) => upd(i, { query: e.target.value })} /></Field>
          <button className="p-2 text-slate-400 hover:text-red-600" onClick={() => setRows((x) => x.filter((_, k) => k !== i))}><Icons.X className="h-4 w-4" /></button></div>
      ))}</div>
      {rows.length < 10 && <button className="btn-ghost btn-sm mt-3" onClick={() => setRows((r) => [...r, { id: '', label: '', query: '' }])}><Icons.Plus className="h-3.5 w-3.5" /> Add category</button>}
    </Modal>
  );
};

export default AiMentorView;
