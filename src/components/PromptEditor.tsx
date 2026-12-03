import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Icons } from './Icons';
import { Badge, Spinner, toast, confirmDialog } from './ui';
import type { PromptInfo } from '../types';

/**
 * In-place editor for the AI system prompts used by a screen. Admin-only (renders nothing for other roles).
 * Prompts are stored in workspace settings; {{variables}} are filled in by the server at run time.
 */
export const PromptEditor: React.FC<{ keys: string[]; title?: string; defaultOpen?: boolean }> = ({ keys, title = 'AI prompt', defaultOpen = false }) => {
  const { isAdmin } = useApp();
  const [open, setOpen] = useState(defaultOpen);
  const [prompts, setPrompts] = useState<PromptInfo[]>([]);
  const [active, setActive] = useState(keys[0]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isAdmin || !open || prompts.length) return;
    api.prompts(keys).then((r) => { setPrompts(r.prompts); setDraft(Object.fromEntries(r.prompts.map((p) => [p.key, p.text]))); }).catch((e) => toast.error(e.message));
  }, [isAdmin, open]);

  if (!isAdmin) return null;
  const cur = prompts.find((p) => p.key === active);
  const dirty = cur && draft[cur.key] !== cur.text;

  const save = async () => {
    if (!cur) return;
    setSaving(true);
    try {
      const r = await api.savePrompt(cur.key, draft[cur.key]);
      setPrompts((ps) => ps.map((p) => (p.key === cur.key ? r.prompt : p)));
      toast.success('Prompt saved — it applies from the next AI request');
    } catch (e: any) { toast.error(e.message); } finally { setSaving(false); }
  };
  const reset = async () => {
    if (!cur || !(await confirmDialog({ title: 'Reset to default prompt?', message: 'Your custom wording for this prompt will be replaced by the built-in default.', confirmLabel: 'Reset', danger: true }))) return;
    try {
      const r = await api.resetPrompt(cur.key);
      setPrompts((ps) => ps.map((p) => (p.key === cur.key ? r.prompt : p)));
      setDraft((d) => ({ ...d, [cur.key]: r.prompt.text }));
    } catch (e: any) { toast.error(e.message); }
  };
  const insert = (v: string) => setDraft((d) => ({ ...d, [active]: `${d[active] || ''}{{${v}}}` }));

  return (
    <div className="card mb-5 overflow-hidden">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50">
        <span className="flex items-center gap-2 text-sm font-bold text-slate-800"><Icons.Sparkles className="h-4 w-4 text-brand-600" />{title}<span className="text-xs font-normal text-slate-400">— customise how the AI behaves</span></span>
        <Icons.ChevronDown className={`h-4 w-4 text-slate-400 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="border-t border-slate-100 p-4">
          {!cur ? <div className="flex justify-center py-6"><Spinner /></div> : (
            <>
              {prompts.length > 1 && (
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {prompts.map((p) => (
                    <button key={p.key} onClick={() => setActive(p.key)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${active === p.key ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{p.title.split('—').pop()?.trim()}</button>
                  ))}
                </div>
              )}
              <div className="mb-2 flex items-center gap-2"><h4 className="text-sm font-bold text-slate-800">{cur.title}</h4>{cur.isCustom && <Badge color="#8b5cf6">Customised</Badge>}</div>
              <p className="mb-2 text-xs text-slate-500">{cur.description}</p>
              <textarea className="input h-64 font-mono text-[13px] leading-relaxed" value={draft[cur.key] ?? ''} onChange={(e) => setDraft((d) => ({ ...d, [cur.key]: e.target.value }))} />
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-slate-500">Variables (click to insert):</span>
                {cur.variables.map((v) => <button key={v} onClick={() => insert(v)} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600 hover:bg-brand-100">{`{{${v}}}`}</button>)}
              </div>
              <div className="mt-3 flex items-center justify-between">
                <button className="btn-ghost btn-sm" onClick={reset} disabled={!cur.isCustom}>Reset to default</button>
                <div className="flex gap-2">
                  {dirty && <button className="btn-secondary btn-sm" onClick={() => setDraft((d) => ({ ...d, [cur.key]: cur.text }))}>Discard</button>}
                  <button className="btn-primary btn-sm" onClick={save} disabled={!dirty || saving}>{saving ? 'Saving…' : 'Save prompt'}</button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
