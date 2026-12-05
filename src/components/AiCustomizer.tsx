import React, { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Card, Modal, Spinner, confirmDialog, toast } from './ui';
import { ChangeList } from './AiSetupParts';
import { Icons } from './Icons';
import { Onboarding } from '../views/Onboarding';
import type { AiChangeRecord, AiProposal } from '../types';

type Msg = { role: 'user' | 'assistant'; content: string; proposals?: AiProposal[]; error?: boolean };

const EXAMPLES = [
  'Add an Appointments module with patient, doctor, date and status',
  'Hide Sales Training and Review Meeting from the sidebar',
  'Move Patients to the top of the menu and call it "My patients"',
  'Add a "Site visit done" stage after Contacted',
  'Rename "Lead" to "Enquiry" everywhere',
];

const when = (d: string) => new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * Customize with AI: chat with the setup assistant, review its proposals, apply / undo. Admin only.
 * Full view in Settings → Customize with AI; `compact` = the assistant panel that opens from any screen.
 */
export const AiCustomizer: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { refreshSettings } = useApp();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [history, setHistory] = useState<AiChangeRecord[]>([]);
  const [aiAvailable, setAiAvailable] = useState(true);
  const [rerun, setRerun] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const loadHistory = () => api.customizeHistory().then((r) => { setHistory(r.history); setAiAvailable(r.aiAvailable); }).catch(() => {});
  useEffect(() => { loadHistory(); }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [msgs, sending]);

  const send = async (raw?: string) => {
    const message = (raw ?? text).trim();
    if (!message || sending) return;
    const past = msgs.filter((m) => !m.error).map(({ role, content }) => ({ role, content }));
    setMsgs((m) => [...m, { role: 'user', content: message }]);
    setText(''); setSending(true);
    try {
      const r = await api.customizeChat(message, past);
      setMsgs((m) => [...m, { role: 'assistant', content: r.reply, proposals: r.proposals }]);
    } catch (e: any) {
      setMsgs((m) => [...m, { role: 'assistant', content: e.message || 'Something went wrong.', error: true }]);
    } finally { setSending(false); }
  };

  const setStatus = (id: string, status: AiProposal['status']) =>
    setMsgs((m) => m.map((x) => (x.proposals ? { ...x, proposals: x.proposals.map((p) => (p.id === id ? { ...p, status } : p)) } : x)));

  const apply = async (p: AiProposal) => {
    if (p.removals) {
      const ok = await confirmDialog({ title: 'This change removes or hides items', message: 'Everything marked with − will be removed or hidden from the sidebar. Values and records already saved are kept (hidden), and you can undo this change afterwards. Continue?', confirmLabel: 'Apply', danger: true });
      if (!ok) return;
    }
    setActing(p.id);
    try {
      await api.applyProposal(p.id, p.removals);
      setStatus(p.id, 'applied');
      await refreshSettings();
      loadHistory();
      toast.success('Change applied');
    } catch (e: any) {
      if (e instanceof ApiError && e.status === 409 && e.data?.stale) setStatus(p.id, 'discarded');
      toast.error(e.message);
    } finally { setActing(null); }
  };

  const discard = async (p: AiProposal) => {
    setActing(p.id);
    try { await api.discardProposal(p.id); setStatus(p.id, 'discarded'); }
    catch (e: any) { toast.error(e.message); }
    finally { setActing(null); }
  };

  const latest = history.find((h) => !h.undoneAt);
  const undo = async () => {
    if (!latest) return;
    const ok = await confirmDialog({ title: 'Undo the last AI change?', message: `This restores the values from before the change of ${when(latest.createdAt)}. Edits made to the same settings since then are reverted too.`, confirmLabel: 'Undo' });
    if (!ok) return;
    setActing('undo');
    try { await api.customizeUndo(); await refreshSettings(); await loadHistory(); toast.success('Change undone'); }
    catch (e: any) { toast.error(e.message); }
    finally { setActing(null); }
  };

  return (
    <div className={compact ? 'flex h-full flex-col' : 'grid gap-4 lg:grid-cols-[1fr_300px]'}>
      <Card className={compact ? 'flex min-h-0 flex-1 flex-col' : ''} title={<span className="flex items-center gap-1.5"><Icons.Sparkles className="h-4 w-4 text-brand-600" />Customize with AI</span>} pad={false}
        actions={compact && latest ? <button className="btn-secondary btn-sm" disabled={acting === 'undo'} onClick={undo}>{acting === 'undo' ? <Spinner className="h-3.5 w-3.5" /> : null}Undo last change</button> : undefined}>
        <div className={`flex flex-col ${compact ? 'h-[calc(100vh-170px)]' : 'h-[560px]'}`}>
          <div className="flex-1 space-y-3 overflow-y-auto p-4 slim-scrollbar">
            {!aiAvailable && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">AI isn't available for this workspace. Add an OpenAI API key in Connectors, or use a plan that includes AI. You can still change everything by hand in the other Settings tabs.</p>}
            {msgs.length === 0 && (
              <div className="py-4 text-center">
                <p className="text-sm text-slate-600">Describe how your business works or what you'd like to change. The assistant prepares the change, and nothing happens until you press <b>Apply</b>.</p>
                <p className="mt-1 text-xs text-slate-400">It can change the sidebar menus, modules (Patients, Properties…), wording, pipeline stages, custom fields and lists. It cannot see or change your leads or records. For a page with custom logic, use AI Studio.</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {EXAMPLES.map((e) => <button key={e} disabled={!aiAvailable} onClick={() => send(e)} className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">{e}</button>)}
                </div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] space-y-2 ${m.role === 'user' ? '' : 'w-full'}`}>
                  <div className={`whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm ${m.role === 'user' ? 'bg-brand-600 text-white' : m.error ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-800'}`}>{m.content}</div>
                  {m.proposals?.map((p) => (
                    <div key={p.id} className="rounded-xl border border-slate-200 bg-white p-3">
                      {p.explanation && <p className="mb-2 text-sm font-medium text-slate-800">{p.explanation}</p>}
                      <ChangeList changes={p.changes} />
                      <div className="mt-3 flex items-center justify-end gap-2">
                        {p.status === 'pending' ? (<>
                          <button className="btn-secondary btn-sm" disabled={!!acting} onClick={() => discard(p)}>Discard</button>
                          <button className="btn-primary btn-sm" disabled={!!acting} onClick={() => apply(p)}>{acting === p.id ? <Spinner className="h-3.5 w-3.5 !text-white" /> : <Icons.Check className="h-3.5 w-3.5" />}Apply</button>
                        </>) : <span className={`text-xs font-semibold ${p.status === 'applied' ? 'text-emerald-600' : 'text-slate-400'}`}>{p.status === 'applied' ? '✓ Applied' : 'Discarded'}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {sending && <div className="flex items-center gap-2 text-sm text-slate-500"><Spinner className="h-4 w-4" />Thinking…</div>}
            <div ref={endRef} />
          </div>
          <div className="border-t border-slate-100 p-3">
            <div className="flex items-end gap-2">
              <textarea className="input min-h-[44px] flex-1 resize-none" rows={2} maxLength={2000} value={text} disabled={!aiAvailable}
                onChange={(e) => setText(e.target.value)} placeholder="e.g. Add a field for insurance provider with Star, HDFC Ergo and Niva Bupa"
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
              <button className="btn-primary" disabled={!aiAvailable || sending || !text.trim()} onClick={() => send()} aria-label="Send"><Icons.Send className="h-4 w-4" /></button>
            </div>
          </div>
        </div>
      </Card>

      {!compact && <div className="space-y-4">
        <Card title="Start over">
          <p className="text-sm text-slate-600">Answer the setup questions again to get a fresh pipeline, fields and wording for your industry.</p>
          <button className="btn-secondary mt-3 w-full" onClick={() => setRerun(true)}>Answer the setup questions</button>
        </Card>
        <Card title="Recent AI changes" actions={latest && <button className="btn-secondary btn-sm" disabled={acting === 'undo'} onClick={undo}>{acting === 'undo' ? <Spinner className="h-3.5 w-3.5" /> : null}Undo last</button>}>
          {history.length === 0 ? <p className="text-sm text-slate-500">No AI changes yet.</p> : (
            <ul className="space-y-3">
              {history.map((h) => (
                <li key={h.id} className={h.undoneAt ? 'opacity-50' : ''}>
                  <p className="text-xs font-semibold text-slate-500">{when(h.createdAt)} · {h.reason === 'onboarding' ? 'Setup questions' : 'Assistant'} · {h.by}{h.undoneAt ? ' · undone' : ''}</p>
                  <p className="text-sm text-slate-700">{h.changes.slice(0, 3).map((c) => c.text).join('; ')}{h.changes.length > 3 ? ` and ${h.changes.length - 3} more` : ''}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>}

      {rerun && (
        <Modal title="Setup questions" size="xl" onClose={() => setRerun(false)}>
          <Onboarding embedded onCancel={() => setRerun(false)} onDone={async () => { setRerun(false); await refreshSettings(); loadHistory(); }} />
        </Modal>
      )}
    </div>
  );
};
