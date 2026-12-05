import React, { useEffect, useMemo, useRef } from 'react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import { toast } from './ui';

/**
 * Shows an AI Studio page in a sandboxed iframe and answers its bridge calls (backend/studio/runner/runtime/crm.js).
 *
 * Security model:
 *  • The page is served from a separate origin (STUDIO_PUBLIC_URL) and the iframe has no `allow-same-origin`, so it runs
 *    with an opaque origin: no access to this app's DOM, storage, cookies or session token, and it cannot call the API.
 *  • Only messages from this iframe's own window are answered, only for the methods below, and every call runs through
 *    the normal API with the signed-in user's permissions (a sales rep still sees only their own leads).
 *  • The session token is never sent to the page.
 */
const MAX_IN_FLIGHT = 20;
const ID_RE = /^[a-f0-9]{24}$/i;
const str = (v: unknown, n = 200) => String(v ?? '').slice(0, n);
const int = (v: unknown, d: number, max: number) => Math.min(Math.max(Math.floor(Number(v)) || d, 1), max);
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : null);
const fail = (message: string, status = 400) => Object.assign(new Error(message), { status });

export const studioPageUrl = (baseUrl: string, workspaceId: string, jobId: string, pageId: string) =>
  `${baseUrl.replace(/\/+$/, '')}/${encodeURIComponent(workspaceId)}/${encodeURIComponent(jobId)}/index.html#page=${encodeURIComponent(pageId)}`;

export const ExtensionFrame: React.FC<{
  jobId: string; pageId: string; baseUrl?: string; className?: string; title?: string;
  allowedViews?: Set<string>; onNavigate?: (view: string) => void;
}> = ({ jobId, pageId, baseUrl, className = '', title = 'Studio page', allowedViews, onNavigate }) => {
  const { settings, user } = useApp();
  const frame = useRef<HTMLIFrameElement>(null);
  const inFlight = useRef(0);
  const base = baseUrl || settings.extensions?.baseUrl || '';
  const workspaceId = settings.workspace?.id || '';
  const src = base && workspaceId && ID_RE.test(jobId) ? studioPageUrl(base, workspaceId, jobId, pageId) : '';

  // modules this user may open (the API checks again)
  const modules = useMemo(() => (settings.modules || []).filter((m) => m.roles.includes(user.role)), [settings.modules, user.role]);

  // keep the latest values for the message handler without re-registering it
  const ctx = useRef({ settings, user, modules, allowedViews, onNavigate, pageId });
  ctx.current = { settings, user, modules, allowedViews, onNavigate, pageId };

  useEffect(() => {
    const moduleKey = (v: unknown) => {
      const k = str(v, 60);
      if (!ctx.current.modules.some((m) => m.key === k)) throw fail(`Unknown module "${k}".`, 404);
      return k;
    };
    const id = (v: unknown) => { const s = str(v, 30); if (!ID_RE.test(s)) throw fail('Invalid id.'); return s; };
    const data = (v: unknown) => { const o = obj(v); if (!o) throw fail('data must be an object.'); return o; };
    const coll = (v: unknown) => { const s = str(v, 40); if (!/^[a-z][a-z0-9_-]{0,39}$/.test(s)) throw fail('Invalid collection name.'); return s; };

    const handlers: Record<string, (a: Record<string, any>) => Promise<any>> = {
      context: async () => {
        const { settings: s, user: u, modules: mods, pageId: page } = ctx.current;
        return {
          user: { username: u.username, role: u.role },
          workspace: { name: s.brand.name, industry: s.brand.industry, currency: s.brand.currency, currencySymbol: s.brand.currencySymbol, primaryColor: s.brand.primaryColor },
          labels: s.labels,
          stages: s.stages.map(({ key, label, type }) => ({ key, label, type })),
          leadFields: s.customFields.map(({ key, label, type, options }) => ({ key, label, type, options })),
          modules: mods.map((m) => ({ key: m.key, label: m.label, singular: m.singular, fields: m.fields.map(({ key, label, type, options, required }) => ({ key, label, type, options, required })) })),
          page,
        };
      },
      'records.list': async (a) => {
        const r = await api.moduleRecords(moduleKey(a.module), { q: str(a.q, 100), page: int(a.page, 1, 100000), limit: int(a.limit, 50, 200), sort: str(a.sort, 20) });
        return { records: r.records, total: r.total, page: r.page, pages: r.pages };
      },
      'records.get': async (a) => (await api.moduleRecord(moduleKey(a.module), id(a.id))).record,
      'records.create': async (a) => (await api.createModuleRecord(moduleKey(a.module), data(a.data))).record,
      'records.update': async (a) => (await api.updateModuleRecord(moduleKey(a.module), id(a.id), data(a.data))).record,
      'records.remove': async (a) => { await api.deleteModuleRecord(moduleKey(a.module), id(a.id)); return true; },
      'leads.list': async (a) => {
        const r = await api.queryLeads({ view: str(a.view, 30) || 'all', search: str(a.search, 100), page: int(a.page, 1, 100000), limit: int(a.limit, 50, 200), includeStats: false });
        return { leads: r.leads, total: r.total, page: r.page, pages: r.pages };
      },
      'leads.get': async (a) => (await api.lead(id(a.id))).lead,
      'db.list': async (a) => api.extList(coll(a.collection), { where: obj(a.where), page: int(a.page, 1, 100000), limit: int(a.limit, 50, 200) }).then(({ items, total, page, pages }) => ({ items, total, page, pages })),
      'db.get': async (a) => (await api.extGet(coll(a.collection), id(a.id))).item,
      'db.create': async (a) => (await api.extCreate(coll(a.collection), data(a.data))).item,
      'db.update': async (a) => (await api.extUpdate(coll(a.collection), id(a.id), data(a.data))).item,
      'db.remove': async (a) => { await api.extDelete(coll(a.collection), id(a.id)); return true; },
      'ui.toast': async (a) => { const k = (['success', 'error', 'info'].includes(a.kind) ? a.kind : 'info') as 'success' | 'error' | 'info'; toast(str(a.message, 200), k); return true; },
      'ui.navigate': async (a) => {
        const v = str(a.view, 60);
        const { allowedViews: allowed, onNavigate: nav } = ctx.current;
        if (!nav || !allowed?.has(v)) throw fail(`Cannot open "${v}".`, 403);
        nav(v);
        return true;
      },
    };

    const onMessage = async (e: MessageEvent) => {
      const win = frame.current?.contentWindow;
      if (!win || e.source !== win) return; // only this page's own window
      const m = e.data;
      if (!m || m.__crm !== 1 || m.type !== 'request' || typeof m.id !== 'number' || typeof m.method !== 'string') return;
      const reply = (body: Record<string, any>) => win.postMessage({ __crm: 1, type: 'response', id: m.id, ...body }, '*'); // opaque origin → '*', delivered only to this window
      const h = Object.prototype.hasOwnProperty.call(handlers, m.method) ? handlers[m.method] : null;
      if (!h) return reply({ ok: false, error: `Unknown method "${str(m.method, 40)}".`, status: 400 });
      if (inFlight.current >= MAX_IN_FLIGHT) return reply({ ok: false, error: 'Too many requests at once.', status: 429 });
      inFlight.current++;
      try { reply({ ok: true, result: await h(obj(m.args) || {}) }); }
      catch (err: any) { reply({ ok: false, error: str(err?.message || 'Request failed', 500), status: Number(err?.status) || 500 }); }
      finally { inFlight.current--; }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  if (!src) return <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Studio pages can't be shown: the Studio address (STUDIO_PUBLIC_URL) is not configured on the server.</p>;
  return (
    <iframe ref={frame} key={src} src={src} title={title} className={`h-full w-full border-0 bg-white ${className}`}
      sandbox="allow-scripts allow-forms allow-modals allow-downloads" referrerPolicy="no-referrer" allow="" loading="lazy" />
  );
};

export default ExtensionFrame;
