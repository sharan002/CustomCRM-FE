import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Badge, Card, ErrorBox, Loading, Modal, PageHeader, Spinner, confirmDialog, toast } from '../components/ui';
import { ExtensionFrame } from '../components/ExtensionFrame';
import { Icons } from '../components/Icons';
import type { StudioJob, StudioStatus } from '../types';

const STATUS: Record<StudioJob['status'], { label: string; color: string }> = {
  queued: { label: 'Queued', color: '#64748b' }, running: { label: 'Building', color: '#3b82f6' }, built: { label: 'Ready', color: '#10b981' },
  failed: { label: 'Failed', color: '#ef4444' }, cancelled: { label: 'Cancelled', color: '#94a3b8' },
};
const when = (d?: string | null) => (d ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const EXAMPLES = [
  'A dashboard that shows today\'s care visits by nurse, with patients whose vitals need a doctor highlighted in red',
  'A medication schedule per patient with morning / afternoon / night checkboxes the nurse ticks each day',
  'An EMI calculator for property bookings with loan amount, interest rate and tenure',
  'A weekly site-visit calendar for the sales team, grouped by advisor',
];

/** AI Studio (admin): ask Claude for custom pages, follow the build, preview, publish, roll back. */
export const StudioView: React.FC = () => {
  const { settings, refreshSettings } = useApp();
  const [st, setSt] = useState<StudioStatus | null>(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [base, setBase] = useState<string>('latest');
  const [busy, setBusy] = useState('');
  const [active, setActive] = useState<StudioJob | null>(null);
  const [preview, setPreview] = useState<{ job: StudioJob; page: string } | null>(null);
  const studioOn = settings.workspace?.features?.studio !== false;

  const load = useCallback(() => api.studio().then((r) => { setSt(r); setError(''); }).catch((e) => setError(e.message)), []);
  useEffect(() => { if (studioOn) load(); }, [load, studioOn]);

  const running = useMemo(() => st?.jobs.find((j) => j.status === 'queued' || j.status === 'running') || null, [st]);
  // follow the running request (log + status) every few seconds
  useEffect(() => {
    if (!running) { setActive(null); return; }
    let stop = false;
    const tick = async () => {
      try {
        const { job } = await api.studioJob(running.id);
        if (stop) return;
        setActive(job);
        if (job.status !== 'queued' && job.status !== 'running') { load(); return; }
      } catch { /* try again */ }
      if (!stop) setTimeout(tick, 3000);
    };
    tick();
    return () => { stop = true; };
  }, [running?.id, load]); // eslint-disable-line react-hooks/exhaustive-deps

  const built = useMemo(() => (st?.jobs || []).filter((j) => j.status === 'built'), [st]);

  const send = async () => {
    const request = text.trim();
    if (request.length < 15) { toast.error('Describe the page in a sentence or two.'); return; }
    setBusy('send');
    try {
      await api.studioRequest(request, base === 'latest' ? null : base);
      setText(''); setBase('latest');
      await load();
      toast.success('Request sent. Claude is on it.');
    } catch (e: any) { toast.error(e.message); }
    finally { setBusy(''); }
  };
  const act = async (key: string, fn: () => Promise<any>, ok: string) => {
    setBusy(key);
    try { await fn(); await Promise.all([load(), refreshSettings()]); toast.success(ok); }
    catch (e: any) { toast.error(e.message); }
    finally { setBusy(''); }
  };
  const publish = async (j: StudioJob) => {
    const ok = await confirmDialog({ title: 'Publish this build?', message: `Everyone in your workspace will see these pages in the sidebar: ${j.pages.map((p) => p.title).join(', ')}. You can roll back to any earlier build at any time.`, confirmLabel: 'Publish' });
    if (ok) act(`pub:${j.id}`, () => api.studioPublish(j.id), 'Published');
  };

  if (!studioOn) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <PageHeader title="AI Studio" />
        <Card><p className="text-sm text-slate-600">AI Studio builds custom pages for your CRM with AI. It isn't included in your current plan — open <b>Plan &amp; usage</b> to upgrade.</p></Card>
      </div>
    );
  }
  if (error) return <div className="mx-auto max-w-5xl"><ErrorBox message={error} onRetry={load} /></div>;
  if (!st) return <Loading />;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title="AI Studio" subtitle="Describe a page your team needs. Claude writes it for your workspace only, you preview it, then publish it to the sidebar." />

      {!st.configured && <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">AI Studio isn't running on this server yet. The platform owner needs to start the Studio worker (see backend/studio/README.md).</p>}

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card title={<span className="flex items-center gap-1.5"><Icons.Sparkles className="h-4 w-4 text-brand-600" />New request</span>}>
          <textarea className="input min-h-[120px]" maxLength={4000} value={text} disabled={!!running || !st.configured} onChange={(e) => setText(e.target.value)}
            placeholder="e.g. A page where nurses log the medicines given to each patient, with a daily checklist and a history view." />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {EXAMPLES.map((e) => <button key={e} className="rounded-full border border-slate-200 px-2.5 py-1 text-left text-xs text-slate-600 hover:bg-slate-50" disabled={!!running} onClick={() => setText(e)}>{e.length > 60 ? `${e.slice(0, 60)}…` : e}</button>)}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="text-xs font-semibold text-slate-500">Start from</label>
            <select className="input !w-auto !py-1.5" value={base} onChange={(e) => setBase(e.target.value)} disabled={!!running}>
              <option value="latest">{built.length ? 'Latest build' : 'Starter page'}</option>
              {built.slice(1).map((j) => <option key={j.id} value={j.id}>{when(j.finishedAt)} — {j.request.slice(0, 40)}</option>)}
            </select>
            <span className="flex-1" />
            <span className="text-xs text-slate-400">Up to {st.dailyLimit} requests a day</span>
            <button className="btn-primary" disabled={!!running || !st.configured || busy === 'send' || text.trim().length < 15} onClick={send}>
              {busy === 'send' ? <Spinner className="h-4 w-4 !text-white" /> : <Icons.Send className="h-4 w-4" />}Send to Claude
            </button>
          </div>
          {running && <p className="mt-3 text-xs text-slate-500">One request at a time — wait for the current one to finish or cancel it.</p>}
        </Card>

        <Card title="Published">
          {st.published.jobId ? (
            <>
              <ul className="space-y-1.5">{st.published.pages.map((p) => <li key={p.id} className="flex items-center gap-2 text-sm text-slate-700"><Icons.Check className="h-3.5 w-3.5 text-emerald-600" />{p.title}</li>)}</ul>
              <p className="mt-2 text-xs text-slate-400">Shown in the sidebar for everyone. Rename, reorder or hide them in Settings → Menus &amp; modules.</p>
              <button className="btn-secondary btn-sm mt-3" disabled={busy === 'unpub'} onClick={async () => { if (await confirmDialog({ title: 'Hide all Studio pages?', confirmLabel: 'Unpublish', danger: true })) act('unpub', () => api.studioUnpublish(), 'Unpublished'); }}>Unpublish</button>
            </>
          ) : <p className="text-sm text-slate-500">Nothing published yet.</p>}
          <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
            <p className="font-semibold text-slate-600">Safe by design</p>
            <p className="mt-1">Pages run in a sandbox, separate from the CRM. They can only use your workspace's data through the CRM, with each user's own permissions, and never see passwords or keys. Each build is kept, so you can roll back.</p>
          </div>
        </Card>
      </div>

      {active && (
        <Card title={<span className="flex items-center gap-2">{active.status === 'running' ? <Spinner className="h-4 w-4" /> : <Icons.Clock className="h-4 w-4 text-slate-400" />}Working on your request <Badge color={STATUS[active.status].color}>{STATUS[active.status].label}</Badge></span>}
          actions={<button className="btn-ghost btn-sm text-red-600" disabled={busy === 'cancel'} onClick={() => act('cancel', () => api.studioCancel(active.id), 'Cancelled')}>Cancel</button>}>
          <p className="mb-2 text-sm text-slate-700">{active.request}</p>
          <div className="max-h-56 overflow-y-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-200 slim-scrollbar">
            {(active.log || []).map((l, i) => <div key={i}><span className="text-slate-500">{new Date(l.at).toLocaleTimeString()}</span> {l.text}</div>)}
          </div>
        </Card>
      )}

      <Card title="Requests" pad={false}>
        {st.jobs.length === 0 ? <p className="p-4 text-sm text-slate-500">No requests yet.</p> : (
          <ul className="divide-y divide-slate-100">
            {st.jobs.map((j) => {
              const isPublished = st.published.jobId === j.id;
              return (
                <li key={j.id} className="p-4">
                  <div className="flex flex-wrap items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-800">{j.request}</p>
                      <p className="mt-0.5 text-xs text-slate-400">{when(j.createdAt)} · {j.requestedBy}{j.costUsd ? ` · AI cost $${j.costUsd.toFixed(2)}` : ''}</p>
                    </div>
                    <Badge color={STATUS[j.status].color}>{STATUS[j.status].label}</Badge>
                    {isPublished && <Badge color="#8b5cf6">Published</Badge>}
                  </div>
                  {j.summary && j.status === 'built' && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{j.summary}</p>}
                  {j.status === 'failed' && j.error && <p className="mt-2 whitespace-pre-wrap rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{j.error}</p>}
                  {j.status === 'built' && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {j.pages.map((p) => <button key={p.id} className="btn-secondary btn-sm" onClick={() => setPreview({ job: j, page: p.id })}><Icons.Eye className="h-3.5 w-3.5" />Preview “{p.title}”</button>)}
                      {!isPublished && <button className="btn-primary btn-sm" disabled={!!busy} onClick={() => publish(j)}>{busy === `pub:${j.id}` ? <Spinner className="h-3.5 w-3.5 !text-white" /> : null}{st.published.jobId ? 'Publish this version' : 'Publish'}</button>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {preview && (
        <Modal title={`Preview — ${preview.job.pages.find((p) => p.id === preview.page)?.title || preview.page}`} size="xl" onClose={() => setPreview(null)}
          footer={<>
            <button className="btn-secondary" onClick={() => setPreview(null)}>Close</button>
            {st.published.jobId !== preview.job.id && <button className="btn-primary" onClick={() => { const j = preview.job; setPreview(null); publish(j); }}>Publish this build</button>}
          </>}>
          <div className="h-[65vh] overflow-hidden rounded-lg border border-slate-200">
            <ExtensionFrame jobId={preview.job.id} pageId={preview.page} baseUrl={st.publicUrl} title="Preview" />
          </div>
          <p className="mt-2 text-xs text-slate-400">The preview uses your real workspace data. Changes you make here are saved.</p>
        </Modal>
      )}
    </div>
  );
};

export default StudioView;
