import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { Badge, Drawer, ErrorBox, Field, Loading, PageHeader, Spinner, Toggle, confirmDialog, toast } from '../components/ui';
import { Icons } from '../components/Icons';
import { WhatsAppConnect } from '../components/WhatsAppConnect';
import { MetaConnect } from '../components/MetaConnect';
import { MetaEmbeddedSignup } from '../components/MetaEmbeddedSignup';
import type { ConnectorField, ConnectorGroup, ConnectorsMeta, ConnectorStatus, ConnectorTestResult } from '../types';

const STATUS: Record<ConnectorStatus, { label: string; color: string }> = {
  connected: { label: 'Connected', color: '#10b981' },
  ready: { label: 'Active', color: '#10b981' },
  partial: { label: 'Incomplete', color: '#f59e0b' },
  disabled: { label: 'Turned off', color: '#f59e0b' },
  empty: { label: 'Not connected', color: '#94a3b8' },
};
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HIDDEN_CONNECTOR_IDS = new Set(['whatsapp', 'metaLeadAds', 'metaAds', 'metaCapi']);

const copy = (text: string) => { navigator.clipboard?.writeText(text); toast.success('Copied'); };
const iconOf = (name: string) => ((Icons as any)[name] || Icons.Link) as React.FC<React.SVGProps<SVGSVGElement>>;

/** Cryptographically random value for tokens / shared secrets (generated in the browser, never sent anywhere but Save). */
const randomString = (kind: 'token' | 'hex') => {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  if (kind === 'hex') return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

// ─── Page ───────────────────────────────────────────────────────────────────
export const ConnectorsView: React.FC = () => {
  const [groups, setGroups] = useState<ConnectorGroup[] | null>(null);
  const [meta, setMeta] = useState<ConnectorsMeta | null>(null);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError('');
    try { const r = await api.connectors(); setGroups(r.groups); setMeta(r.meta); }
    catch (e: any) { setError(e.message || 'Could not load connectors'); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const visibleGroups = useMemo(() => (groups || []).filter((g) => !HIDDEN_CONNECTOR_IDS.has(g.id)), [groups]);
  const open = useMemo(() => groups?.find((g) => g.id === openId) || null, [groups, openId]);
  const onSaved = (g: ConnectorGroup, m: ConnectorsMeta) => { setGroups((all) => (all || []).map((x) => (x.id === g.id ? g : x))); setMeta(m); };

  if (error) return <div className="mx-auto max-w-5xl p-4 sm:p-6"><ErrorBox message={error} onRetry={load} /></div>;
  if (!groups || !meta) return <Loading />;

  const connected = visibleGroups.filter((g) => g.status === 'connected' || g.status === 'ready').length;

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <PageHeader title="Connectors" subtitle="Connect WhatsApp, Meta, AI and your website. Everything applies instantly — no coding needed."
        actions={<button className="btn-secondary" onClick={load}><Icons.RefreshCcw className="h-4 w-4" /> Refresh</button>} />

      {meta.restartPending.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Icons.AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p><b>Restart the backend to finish applying:</b> {meta.restartPending.join(', ')}. Everything else is already live.</p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5"><Icons.Lock className="h-3.5 w-3.5 text-emerald-600" /> Secrets are encrypted in your database and never shown again after saving.</span>
        <span className="inline-flex items-center gap-1.5"><Icons.FileText className="h-3.5 w-3.5" /> {meta.workspace ? <>Saved only in your workspace — no one else can use them.</> : meta.envFile.enabled ? <>Also written to <code className="rounded bg-slate-100 px-1">.env</code> on the server.</> : <>Writing <code className="rounded bg-slate-100 px-1">.env</code> is turned off — values live in the database only.</>}</span>
        <span className="ml-auto font-semibold text-slate-600">{connected} of {visibleGroups.length} active</span>
      </div>
      {meta.encryption === 'JWT_SECRET' && !meta.workspace && (
        <p className="-mt-3 px-1 text-xs text-slate-400">Tip: set <code>CONNECTORS_ENC_KEY</code> in the backend <code>.env</code> so saved secrets don't depend on <code>JWT_SECRET</code>. Choose it once and never change it.</p>
      )}

      <MetaEmbeddedSignup onChanged={load} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visibleGroups.map((g) => {
          const Icon = iconOf(g.icon);
          const req = g.fields.filter((f) => f.required);
          const st = STATUS[g.status];
          return (
            <button key={g.id} onClick={() => setOpenId(g.id)} className="card group flex flex-col gap-3 p-4 text-left transition hover:border-brand-200 hover:shadow-md">
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon className="h-5 w-5" /></span>
                <Badge color={st.color}>{st.label}</Badge>
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900">{g.title}</p>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">{g.description}</p>
              </div>
              <div className="mt-auto flex items-center justify-between text-xs text-slate-400">
                <span>{req.length ? `${req.filter((f) => f.isSet).length} of ${req.length} required set` : `${g.fields.filter((f) => f.isSet).length} of ${g.fields.length} set`}</span>
                <span className="font-semibold text-brand-600 opacity-0 transition group-hover:opacity-100">Configure →</span>
              </div>
            </button>
          );
        })}
      </div>

      {open && <Drawer onClose={() => setOpenId(null)} width="max-w-2xl"><ConnectorEditor key={open.id} group={open} meta={meta} onClose={() => setOpenId(null)} onSaved={onSaved} onReload={load} /></Drawer>}
    </div>
  );
};

// ─── Editor (one connector) ─────────────────────────────────────────────────
const ConnectorEditor: React.FC<{ group: ConnectorGroup; meta: ConnectorsMeta; onClose: () => void; onSaved: (g: ConnectorGroup, m: ConnectorsMeta) => void; onReload?: () => void }> = ({ group, meta, onClose, onSaved, onReload }) => {
  const [form, setForm] = useState<Record<string, string>>({});          // only fields the admin changed
  const [cleared, setCleared] = useState<Set<string>>(new Set());
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [advanced, setAdvanced] = useState(false);
  const [busy, setBusy] = useState<'' | 'save' | 'test'>('');
  const [result, setResult] = useState<ConnectorTestResult | null>(null);
  const [saveInfo, setSaveInfo] = useState<{ restart: boolean; envError: string | null } | null>(null);

  // A fresh server copy arrives after saving → start the form clean.
  useEffect(() => { setForm({}); setCleared(new Set()); setRevealed(new Set()); }, [group]);

  const byKey = useMemo(() => Object.fromEntries(group.fields.map((f) => [f.key, f])), [group]);
  const valueOf = (f: ConnectorField) => (f.key in form ? form[f.key] : f.value);
  const dirtyCount = Object.keys(form).length + cleared.size;
  const Icon = iconOf(group.icon);
  const st = STATUS[group.status];

  const setVal = (f: ConnectorField, v: string) => {
    setResult(null); setSaveInfo(null);
    setForm((cur) => { const n = { ...cur }; if ((f.secret && v === '') || (!f.secret && v === f.value)) delete n[f.key]; else n[f.key] = v; return n; });
    if (v) setCleared((c) => { const n = new Set(c); n.delete(f.key); return n; });
  };
  const toggle = (set: Set<string>, setter: (s: Set<string>) => void, k: string) => { const n = new Set(set); n.has(k) ? n.delete(k) : n.add(k); setter(n); };

  const test = async () => {
    setBusy('test'); setResult(null);
    try { setResult(await api.testConnector(group.id, Object.fromEntries(Object.entries(form).filter(([, v]) => v)))); }
    catch (e: any) { setResult({ ok: false, message: e.message, warnings: [] }); }
    finally { setBusy(''); }
  };

  const save = async () => {
    if (group.bootstrap && !(await confirmDialog({
      title: 'Change the database connection?', confirmLabel: 'Test & save',
      message: 'The new connection string is tested first and only saved if it connects. The CRM keeps using the current database until the backend is restarted — then it switches to the new one (its data will not be copied).',
    }))) return;
    setBusy('save'); setSaveInfo(null);
    try {
      const r = await api.saveConnector(group.id, form, [...cleared]);
      onSaved(r.group, r.meta);
      setSaveInfo({ restart: r.restartRequired, envError: r.envFile.error });
      toast.success(r.restartRequired ? `${group.title} saved — restart the backend to apply` : `${group.title} saved and applied instantly`);
      if (r.envFile.error) toast.error(`Saved in the CRM, but ${r.envFile.error}`);
    } catch (e: any) { toast.error(e.message); }
    finally { setBusy(''); }
  };

  const regular = group.fields.filter((f) => !f.advanced);
  const adv = group.fields.filter((f) => f.advanced);

  const row = (f: ConnectorField) => (
    <FieldRow key={f.key} f={f} value={valueOf(f)} dirty={f.key in form} cleared={cleared.has(f.key)} revealed={revealed.has(f.key)}
      onChange={(v) => setVal(f, v)}
      onReveal={() => toggle(revealed, setRevealed, f.key)}
      onGenerate={() => { setVal(f, randomString(f.generate as 'token' | 'hex')); setRevealed((s) => new Set(s).add(f.key)); }}
      onClear={() => { setForm((c) => { const n = { ...c }; delete n[f.key]; return n; }); setCleared((c) => new Set(c).add(f.key)); setResult(null); }}
      onUndoClear={() => setCleared((c) => { const n = new Set(c); n.delete(f.key); return n; })} />
  );

  return (
    <div className="flex min-h-full flex-col">
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200 bg-white px-5 py-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-bold text-slate-900">{group.title}</h2>
          <div className="mt-0.5 flex items-center gap-2"><Badge color={st.color}>{st.label}</Badge>{group.docsUrl && <a href={group.docsUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold text-brand-600 hover:underline">Where do I find these? ↗</a>}</div>
        </div>
        <button onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Close"><Icons.X className="h-5 w-5" /></button>
      </div>

      <div className="flex-1 space-y-4 p-5">
        <p className="text-sm text-slate-600">{group.description}</p>
        {group.decryptError && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">Some saved values can't be decrypted — the server's encryption key changed. Paste those values again and save.</p>}

        {group.id === 'whatsapp' && <WhatsAppConnect key={meta.whatsappMode || 'manual'} onChanged={onReload} />}
        {group.id === 'whatsapp' && <p className="pt-1 text-xs font-bold uppercase tracking-wide text-slate-500">{meta.whatsappMode === 'embedded' ? 'Connection details (filled in for you)' : 'Or connect with your own Meta app'}</p>}
        {['metaAds', 'metaLeadAds', 'metaCapi'].includes(group.id) && <MetaConnect onChanged={onReload} />}
        {['metaAds', 'metaLeadAds', 'metaCapi'].includes(group.id) && <p className="pt-1 text-xs font-bold uppercase tracking-wide text-slate-500">Or enter the details manually</p>}
        {group.webhook && group.id !== 'whatsapp' && <WebhookInfo group={group} meta={meta} />}
        {group.leadApi && <LeadApiInfo meta={meta} />}
        {group.maps && <MapPicker byKey={byKey} valueOf={valueOf} setVal={setVal} radius={valueOf(byKey.OFFICE_RADIUS_M) || '20'} />}

        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">{regular.map(row)}</div>

        {adv.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-white">
            <button className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-slate-700" onClick={() => setAdvanced((a) => !a)}>
              Advanced options <Icons.ChevronDown className={`h-4 w-4 transition ${advanced ? 'rotate-180' : ''}`} />
            </button>
            {advanced && <div className="space-y-4 border-t border-slate-100 p-4">{adv.map(row)}</div>}
          </div>
        )}

        {result && (
          <div className={`rounded-xl border px-4 py-3 text-sm ${result.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-700'}`}>
            <p className="font-semibold">{result.ok ? '✓ ' : '✕ '}{result.message}</p>
            {result.warnings?.map((w, i) => <p key={i} className="mt-1.5 text-amber-700">⚠ {w}</p>)}
          </div>
        )}
        {saveInfo?.restart && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Saved. <b>Restart the backend</b> to apply the highlighted settings; everything else is already live.</p>}
        {saveInfo?.envError && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Your values are saved in the CRM and are live, but the <code>.env</code> file could not be updated: {saveInfo.envError}</p>}
      </div>

      <div className="sticky bottom-0 flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-3">
        <span className="text-xs text-slate-400">{dirtyCount ? `${dirtyCount} unsaved change${dirtyCount > 1 ? 's' : ''}` : 'No changes'}</span>
        <div className="flex items-center gap-2">
          {group.testable && <button className="btn-secondary" disabled={!!busy} onClick={test}>{busy === 'test' ? <Spinner className="h-4 w-4" /> : <Icons.CheckCircle className="h-4 w-4" />} Test connection</button>}
          <button className="btn-primary" disabled={!!busy || !dirtyCount} onClick={save}>{busy === 'save' && <Spinner className="h-4 w-4" />} Save</button>
        </div>
      </div>
    </div>
  );
};

// ─── One field ──────────────────────────────────────────────────────────────
const FieldRow: React.FC<{
  f: ConnectorField; value: string; dirty: boolean; cleared: boolean; revealed: boolean;
  onChange: (v: string) => void; onReveal: () => void; onGenerate: () => void; onClear: () => void; onUndoClear: () => void;
}> = ({ f, value, dirty, cleared, revealed, onChange, onReveal, onGenerate, onClear, onUndoClear }) => {
  const tags = (
    <span className="ml-2 inline-flex flex-wrap items-center gap-1 align-middle normal-case tracking-normal">
      {f.isSet && !dirty && !cleared && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">{f.source === 'crm' ? 'Saved in CRM' : f.source === 'platform' ? 'Included in your plan' : 'From .env'}</span>}
      {f.restart && <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${f.restartPending ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-500'}`}>{f.restartPending ? 'Restart pending' : 'Needs restart'}</span>}
      {dirty && <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">Edited</span>}
    </span>
  );

  let control: React.ReactNode;
  if (f.type === 'boolean') {
    control = <Toggle checked={/^(true|1|yes|on)$/i.test(value)} onChange={(v) => onChange(v ? 'true' : 'false')} label={/^(true|1|yes|on)$/i.test(value) ? 'On' : 'Off'} />;
  } else if (f.type === 'weekdays') {
    const sel = new Set(!f.isSet && !dirty ? [0] : value === 'none' ? [] : value.split(',').filter(Boolean).map(Number));
    const flip = (d: number) => { const n = new Set(sel); n.has(d) ? n.delete(d) : n.add(d); onChange(n.size ? [...n].sort().join(',') : 'none'); };
    control = (
      <div className="flex flex-wrap gap-1.5">{DAYS.map((d, i) => (
        <button key={d} type="button" onClick={() => flip(i)} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${sel.has(i) ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{d}</button>
      ))}{!f.isSet && !dirty && <span className="self-center text-xs text-slate-400">(default: Sunday)</span>}</div>
    );
  } else if (f.secret) {
    control = (
      <div className="flex gap-2">
        <input className="input font-mono text-xs" type={revealed ? 'text' : 'password'} autoComplete="new-password" spellCheck={false} disabled={cleared}
          placeholder={f.isSet ? `${f.masked}  — saved, leave blank to keep` : f.placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
        <button type="button" className="btn-secondary px-2.5" title={revealed ? 'Hide' : 'Show what you typed'} onClick={onReveal}><Icons.Eye className="h-4 w-4" /></button>
        {value && <button type="button" className="btn-secondary px-2.5" title="Copy" onClick={() => copy(value)}><Icons.Copy className="h-4 w-4" /></button>}
        {f.generate && <button type="button" className="btn-secondary" onClick={onGenerate}>Generate</button>}
      </div>
    );
  } else {
    control = (
      <div className="flex gap-2">
        <input className="input" type="text" autoComplete="off" spellCheck={false} inputMode={f.type === 'number' ? 'decimal' : f.type === 'url' ? 'url' : 'text'}
          placeholder={f.placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
        {f.generate && <button type="button" className="btn-secondary" onClick={onGenerate}>Generate</button>}
        {value && f.generate && <button type="button" className="btn-secondary px-2.5" title="Copy" onClick={() => copy(value)}><Icons.Copy className="h-4 w-4" /></button>}
      </div>
    );
  }

  return (
    <div>
      <label className="label">{f.label}{f.required && <span className="text-red-500"> *</span>}{tags}</label>
      {control}
      {cleared
        ? <p className="mt-1 text-xs text-red-600">This value will be removed when you save. <button className="font-semibold underline" onClick={onUndoClear}>Undo</button></p>
        : f.secret && f.isSet && !dirty && <p className="mt-1 text-xs"><button className="font-semibold text-red-600 hover:underline" onClick={onClear}>Remove saved value</button></p>}
      {f.help && <p className="mt-1 text-xs leading-relaxed text-slate-400">{f.help}</p>}
      {f.updatedBy && f.updatedAt && !dirty && <p className="mt-0.5 text-[10px] text-slate-300">Last changed by {f.updatedBy} · {new Date(f.updatedAt).toLocaleString()}</p>}
    </div>
  );
};

// ─── Info blocks ────────────────────────────────────────────────────────────
const CopyRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <Field label={label}><div className="flex gap-2"><input readOnly className="input font-mono text-xs" value={value} onFocus={(e) => e.target.select()} /><button className="btn-secondary px-2.5" onClick={() => copy(value)}><Icons.Copy className="h-4 w-4" /></button></div></Field>
);

const WebhookInfo: React.FC<{ group: ConnectorGroup; meta: ConnectorsMeta }> = ({ group, meta }) => (
  <div className="space-y-2 rounded-xl border border-brand-100 bg-brand-50/60 p-4">
    <p className="text-xs font-bold uppercase tracking-wide text-brand-700">Webhook — paste this in Meta for Developers</p>
    <CopyRow label="Callback URL" value={meta.webhookUrl} />
    {!/^https:/.test(meta.webhookUrl) && <p className="text-xs text-amber-700">This is not a public https address yet — the platform admin sets it (Meta only accepts https).</p>}
    <p className="text-xs text-slate-600">{group.id === 'metaLeadAds'
      ? <>Meta App → Webhooks → <b>Page</b> → subscribe to <b>leadgen</b>. Use the verify token from the WhatsApp connector.</>
      : <>Meta App → Webhooks → <b>WhatsApp Business Account</b> → subscribe to <b>messages</b> and <b>message_template_status_update</b>. Use the verify token below.</>}</p>
  </div>
);

const LeadApiInfo: React.FC<{ meta: ConnectorsMeta }> = ({ meta }) => {
  const curl = `curl -X POST "${meta.leadApiUrl}" \\\n  -H "x-api-key: YOUR_API_KEY" -H "Content-Type: application/json" \\\n  -d '{"name":"Jane","phone":"+14155550100","email":"jane@example.com","source":"Website"}'`;
  return (
    <div className="space-y-2 rounded-xl border border-brand-100 bg-brand-50/60 p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-brand-700">How to use it</p>
      <CopyRow label="Endpoint" value={meta.leadApiUrl} />
      <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">{curl}</pre>
      <button className="btn-secondary btn-sm" onClick={() => copy(curl)}><Icons.Copy className="h-3.5 w-3.5" /> Copy example</button>
      <p className="text-xs text-slate-500">The key is shown only when you generate it. If you lose it, generate a new one and update your forms.</p>
    </div>
  );
};

// ─── Google Maps location picker ────────────────────────────────────────────
const MapPicker: React.FC<{ byKey: Record<string, ConnectorField>; valueOf: (f: ConnectorField) => string; setVal: (f: ConnectorField, v: string) => void; radius: string }> = ({ byKey, valueOf, setVal, radius }) => {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const latF = byKey.OFFICE_LAT, lngF = byKey.OFFICE_LNG;
  const lat = Number(valueOf(latF)), lng = Number(valueOf(lngF));
  const valid = valueOf(latF) !== '' && valueOf(lngF) !== '' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

  const apply = (la: number, ln: number) => { setVal(latF, String(+la.toFixed(6))); setVal(lngF, String(+ln.toFixed(6))); };
  const find = async () => {
    setBusy(true);
    try { const r = await api.resolveMapLocation(input); apply(r.lat, r.lng); toast.success('Location found — check the pin, then Save'); }
    catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  };
  const here = () => {
    if (!navigator.geolocation) return toast.error('This browser cannot share its location.');
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { apply(p.coords.latitude, p.coords.longitude); setBusy(false); toast.success(`Using your current position (±${Math.round(p.coords.accuracy)} m) — stand at the office entrance for best accuracy`); },
      (err) => { setBusy(false); toast.error(err.code === 1 ? 'Location permission was denied.' : 'Could not get your location (needs https or localhost).'); },
      { enableHighAccuracy: true, timeout: 15000 });
  };

  return (
    <div className="space-y-3 rounded-xl border border-brand-100 bg-brand-50/60 p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-brand-700">Pin your office</p>
      <div className="flex flex-wrap gap-2">
        <input className="input min-w-[16rem] flex-1" placeholder="Paste a Google Maps link, or “12.9716, 77.5946”" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && input.trim() && find()} />
        <button className="btn-primary" disabled={busy || !input.trim()} onClick={find}>{busy ? <Spinner className="h-4 w-4" /> : <Icons.MapPin className="h-4 w-4" />} Find</button>
        <button className="btn-secondary" disabled={busy} onClick={here}>Use my location</button>
      </div>
      <p className="text-xs text-slate-500">In Google Maps, search your office → Share → <b>Copy link</b> (short links work), or right-click the exact spot and click the coordinates.</p>
      {valid ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <iframe title="Office location" className="h-60 w-full" loading="lazy" referrerPolicy="no-referrer"
            src={`https://maps.google.com/maps?q=${lat},${lng}&z=17&output=embed`} />
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs text-slate-600">
            <span>📍 {lat.toFixed(6)}, {lng.toFixed(6)} · staff must be within <b>{radius || 20} m</b> (plus their phone's GPS margin)</span>
            <a className="font-semibold text-brand-600 hover:underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${lat},${lng}`}>Open in Google Maps ↗</a>
          </div>
        </div>
      ) : <p className="rounded-lg bg-white px-3 py-6 text-center text-xs text-slate-400">The map preview appears here once a location is set.</p>}
    </div>
  );
};

export default ConnectorsView;
