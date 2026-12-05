import React, { useEffect, useState } from 'react';
import { Icons } from '../components/Icons';
import { Card, ErrorBox, Field, Loading, PageHeader, Spinner, Toggle, toast } from '../components/ui';
import { papi, type PPlan, type PSettings } from './api';

const copy = (v: string) => navigator.clipboard.writeText(v).then(() => toast.success('Copied'));
const CopyRow: React.FC<{ label: string; value: string; hint?: string }> = ({ label, value, hint }) => (
  <div>
    <div className="flex items-center gap-2"><span className="w-44 shrink-0 text-xs font-semibold text-slate-500">{label}</span><code className="min-w-0 flex-1 truncate rounded bg-slate-100 px-2 py-1 text-xs">{value || '—'}</code>
      {value && <button className="btn-ghost btn-sm" onClick={() => copy(value)}>Copy</button>}</div>
    {hint && <p className="ml-[11.5rem] mt-0.5 text-[11px] text-slate-400">{hint}</p>}
  </div>
);
const Status: React.FC<{ ok: boolean; on: string; off: string }> = ({ ok, on, off }) => <span className={`text-xs font-semibold ${ok ? 'text-emerald-600' : 'text-slate-400'}`}>{ok ? on : off}</span>;
const SecretInput: React.FC<{ set: boolean; value: string; onChange: (v: string) => void; placeholder?: string }> = ({ set, value, onChange, placeholder }) => (
  <input className="input" type="password" autoComplete="new-password" value={value} onChange={(e) => onChange(e.target.value)} placeholder={set ? '•••••••• saved — leave empty to keep' : placeholder} />
);

const PlatformSettings: React.FC = () => {
  const [s, setS] = useState<PSettings | null>(null);
  const [plans, setPlans] = useState<PPlan[]>([]);
  const [secrets, setSecrets] = useState({ smtp: '', ai: '', meta: '', storage: '' });
  const [cors, setCors] = useState('');
  const [testTo, setTestTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState('');
  const [error, setError] = useState('');
  const load = () => Promise.all([papi.settings(), papi.plans()]).then(([a, b]) => { setS(a.settings); setCors((a.settings.corsOrigins || []).join(', ')); setPlans(b.plans); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  if (error) return <ErrorBox message={error} onRetry={load} />;
  if (!s) return <Loading />;
  const up = (patch: Partial<PSettings>) => setS({ ...s, ...patch });
  const upIn = <K extends 'smtp' | 'ai' | 'meta' | 'storage'>(k: K, patch: Partial<PSettings[K]>) => setS({ ...s, [k]: { ...s[k], ...patch } });

  const save = async (extra: any = {}) => {
    setBusy(true);
    try {
      const body = {
        platformName: s.platformName, supportEmail: s.supportEmail, logoUrl: s.logoUrl, primaryColor: s.primaryColor,
        appUrl: s.appUrl, publicUrl: s.publicUrl, corsOrigins: cors, timezone: s.timezone, defaultCountryCode: s.defaultCountryCode,
        signupEnabled: s.signupEnabled, requireEmailVerification: s.requireEmailVerification, defaultPlan: s.defaultPlan, trialDays: s.trialDays, aiSharing: s.aiSharing, currency: s.currency,
        smtp: { host: s.smtp.host, port: s.smtp.port, secure: s.smtp.secure, user: s.smtp.user, from: s.smtp.from, ...(secrets.smtp ? { pass: secrets.smtp } : {}) },
        ai: { model: s.ai.model, baseUrl: s.ai.baseUrl, ...(secrets.ai ? { apiKey: secrets.ai } : {}) },
        meta: { appId: s.meta.appId, configId: s.meta.configId, adsConfigId: s.meta.adsConfigId, graphVersion: s.meta.graphVersion, ...(secrets.meta ? { appSecret: secrets.meta } : {}) },
        storage: { enabled: s.storage.enabled, bucket: s.storage.bucket, region: s.storage.region, accessKeyId: s.storage.accessKeyId, ...(secrets.storage ? { secretAccessKey: secrets.storage } : {}) },
        ...extra,
      };
      const r = await papi.saveSettings(body);
      setS(r.settings); setCors((r.settings.corsOrigins || []).join(', ')); setSecrets({ smtp: '', ai: '', meta: '', storage: '' });
      toast.success('Settings saved');
    } catch (e: any) { toast.error(e.message); }
    setBusy(false);
  };
  const test = async (what: 'ai' | 'meta' | 'storage') => {
    setTesting(what);
    try { const r = await papi.testService(what); (r.ok ? toast.success : toast.error)(r.message); } catch (e: any) { toast.error(e.message); }
    setTesting('');
  };
  const testEmail = async () => { try { const r = await papi.testEmail(testTo); (r.ok ? toast.success : toast.error)(r.message); } catch (e: any) { toast.error(e.message); } };
  const TestBtn: React.FC<{ what: 'ai' | 'meta' | 'storage' }> = ({ what }) => <button className="btn-secondary btn-sm" disabled={!!testing} onClick={() => test(what)}>{testing === what ? <Spinner className="h-3.5 w-3.5" /> : 'Test'}</button>;
  const app = s.appUrl || s.resolvedAppUrl || window.location.origin + window.location.pathname.replace(/\/$/, '');

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="Platform settings" subtitle="Your domain, sign-up, and the services every workspace uses" actions={<button className="btn-primary" disabled={busy} onClick={() => save()}>Save settings</button>} />

      <Card title="Brand">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Platform name" hint="Shown on sign-in, sign-up and in emails"><input className="input" value={s.platformName} onChange={(e) => up({ platformName: e.target.value })} /></Field>
          <Field label="Support email" hint="Customers write here to upgrade"><input className="input" type="email" value={s.supportEmail} onChange={(e) => up({ supportEmail: e.target.value })} /></Field>
          <Field label="Logo URL" hint="Optional, shown on sign-in / sign-up"><input className="input" value={s.logoUrl} onChange={(e) => up({ logoUrl: e.target.value })} placeholder="https://botkovai.in/logo.png" /></Field>
          <Field label="Brand colour"><div className="flex gap-2"><input type="color" className="h-10 w-12 cursor-pointer rounded border border-slate-200" value={s.primaryColor || '#2563eb'} onChange={(e) => up({ primaryColor: e.target.value })} /><input className="input" value={s.primaryColor} onChange={(e) => up({ primaryColor: e.target.value })} /></div></Field>
        </div>
      </Card>

      <Card title="Domain & links">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Public API address" hint={s.resolved.publicUrlSource === 'env' ? `Using PUBLIC_URL from .env: ${s.resolved.publicUrl}` : 'Your backend on your domain, e.g. https://api.botkovai.in — used for webhooks and links'}><input className="input" value={s.publicUrl} onChange={(e) => up({ publicUrl: e.target.value })} placeholder="https://api.botkovai.in" /></Field>
          <Field label="CRM web address" hint={!s.appUrl && s.resolvedAppUrl ? `Using APP_URL from .env: ${s.resolvedAppUrl}` : 'Where customers open the CRM — also allowed to call the API'}><input className="input" value={s.appUrl} onChange={(e) => up({ appUrl: e.target.value })} placeholder="https://crm.botkovai.in" /></Field>
          <Field label="Other allowed web addresses" hint="Comma-separated. Optional." className="sm:col-span-2"><input className="input" value={cors} onChange={(e) => setCors(e.target.value)} placeholder="https://www.botkovai.in, https://botkovai.in" /></Field>
        </div>
        <div className="mt-4 space-y-1.5">
          <CopyRow label="Customer sign-up link" value={`${app}/#/signup`} />
          <CopyRow label="Sign-in link" value={`${app}/#/`} />
          <CopyRow label="Shared Meta webhook" value={s.webhookUrl} hint="One address for every customer. Each workspace has its own verify token." />
          <CopyRow label="Shared lead API" value={s.leadApiUrl} hint="Each workspace's API key tells the CRM which workspace the lead belongs to." />
        </div>
        {!/^https:/.test(s.resolved.publicUrl) && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Meta only sends webhooks to <b>https</b> addresses. Deploy the backend on your domain with SSL and enter it above.</p>}
      </Card>

      <Card title="Defaults for new workspaces">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Timezone" hint={`Each workspace can change its own. Now: ${s.resolved.timezone}`}><input className="input" value={s.timezone} onChange={(e) => up({ timezone: e.target.value })} placeholder="Asia/Kolkata" /></Field>
          <Field label="Dialing code" hint={`Added to numbers typed without one. Now: +${s.resolved.defaultCountryCode}`}><input className="input" value={s.defaultCountryCode} onChange={(e) => up({ defaultCountryCode: e.target.value })} placeholder="91" /></Field>
        </div>
      </Card>

      <Card title="Sign-up & trials">
        <div className="space-y-3">
          <Toggle checked={s.signupEnabled} onChange={(v) => up({ signupEnabled: v })} label="Anyone can sign up and create a workspace" />
          <Toggle checked={s.requireEmailVerification} onChange={(v) => up({ requireEmailVerification: v })} label="Require email confirmation before the first sign-in (needs email set up below)" />
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Default plan"><select className="input" value={s.defaultPlan} onChange={(e) => up({ defaultPlan: e.target.value })}>{plans.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}</select></Field>
            <Field label="Free trial (days)" hint="For paid plans. 0 = no trial"><input className="input" type="number" min={0} max={365} value={s.trialDays} onChange={(e) => up({ trialDays: Number(e.target.value) })} /></Field>
            <Field label="Currency"><input className="input uppercase" maxLength={3} value={s.currency} onChange={(e) => up({ currency: e.target.value.toUpperCase() })} /></Field>
          </div>
        </div>
      </Card>

      <Card title="Meta app — one-click WhatsApp, Ads & Lead forms" actions={<span className="flex gap-3"><Status ok={s.meta.embeddedReady} on="WhatsApp ✓" off="WhatsApp —" /><Status ok={s.meta.adsReady} on="Ads & Leads ✓" off="Ads & Leads —" /></span>}>
        <p className="mb-3 text-xs text-slate-500">With your Meta app here, customers connect WhatsApp, Meta Ads, Lead forms and the Pixel by logging in with Facebook — no developer account, tokens or webhooks on their side. Without it, each customer enters their own details in Connectors, using the shared webhook below with their own verify token.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Meta App ID"><input className="input" value={s.meta.appId} onChange={(e) => upIn('meta', { appId: e.target.value })} placeholder="1234567890" /></Field>
          <Field label="App secret"><SecretInput set={s.meta.appSecretSet} value={secrets.meta} onChange={(v) => setSecrets({ ...secrets, meta: v })} /></Field>
          <Field label="Embedded Signup configuration ID" hint="Facebook Login for Business → Configurations → WhatsApp Embedded Signup"><input className="input" value={s.meta.configId} onChange={(e) => upIn('meta', { configId: e.target.value })} /></Field>
          <Field label="Meta Ads configuration ID (optional)" hint="Facebook Login for Business → Configurations → one with the ads & pages permissions. Empty = standard Facebook Login."><input className="input" value={s.meta.adsConfigId} onChange={(e) => upIn('meta', { adsConfigId: e.target.value })} /></Field>
          <Field label="Graph API version"><input className="input" value={s.meta.graphVersion} onChange={(e) => upIn('meta', { graphVersion: e.target.value })} placeholder="v24.0" /></Field>
        </div>
        <div className="mt-4 space-y-1.5 rounded-lg bg-slate-50 p-3">
          <CopyRow label="Webhook callback URL" value={s.webhookUrl} />
          <CopyRow label="Platform verify token" value={s.meta.verifyToken} />
        </div>
        <details className="mt-3 text-xs text-slate-600">
          <summary className="cursor-pointer font-semibold">Setup checklist (once)</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>developers.facebook.com → create a <b>Business</b> app, add <b>WhatsApp</b> and <b>Facebook Login for Business</b>.</li>
            <li>WhatsApp → Configuration → Webhook: paste the callback URL and platform verify token above → <b>Verify and save</b>; subscribe to <b>messages</b> and <b>message_template_status_update</b>. For Lead Ads add the <b>Page → leadgen</b> webhook the same way.</li>
            <li>Facebook Login for Business → Configurations → create one for <b>WhatsApp Embedded Signup</b>; copy its ID above.</li>
            <li>For Ads & Lead forms: create a second configuration with <b>ads_management, ads_read, business_management, pages_show_list, pages_read_engagement, pages_manage_metadata, pages_manage_ads, leads_retrieval, instagram_basic</b>; copy its ID above (optional).</li>
            <li>Facebook Login → Settings: add <b>https://crm.botkovai.in</b> to <b>Allowed domains for the JavaScript SDK</b> and to Valid OAuth redirect URIs; App domains: <b>botkovai.in</b>.</li>
            <li>Finish business verification and app review (WhatsApp + the permissions above) to become a Tech Provider, then switch the app to <b>Live</b>.</li>
          </ol>
        </details>
        <div className="mt-3 flex flex-wrap gap-2"><TestBtn what="meta" /><button className="btn-ghost btn-sm" onClick={() => save({ meta: { regenerateVerifyToken: true } })}>New verify token</button></div>
      </Card>

      <Card title="Shared AI" actions={<Status ok={s.ai.configured} on={s.ai.source === 'env' ? 'Key set (.env)' : 'Key set'} off="No key" />}>
        <Toggle checked={s.aiSharing} onChange={(v) => up({ aiSharing: v })} label="Workspaces on plans with “AI” use this key (workspaces can always add their own)" />
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="OpenAI API key"><SecretInput set={s.ai.apiKeySet} value={secrets.ai} onChange={(v) => setSecrets({ ...secrets, ai: v })} placeholder="sk-…" /></Field>
          <Field label="Model"><input className="input" value={s.ai.model} onChange={(e) => upIn('ai', { model: e.target.value })} placeholder="gpt-4o-mini" /></Field>
          <Field label="Custom endpoint (optional)" className="sm:col-span-2"><input className="input" value={s.ai.baseUrl} onChange={(e) => upIn('ai', { baseUrl: e.target.value })} placeholder="https://api.openai.com/v1" /></Field>
        </div>
        <div className="mt-3 flex gap-2"><TestBtn what="ai" />{s.ai.apiKeySet && <button className="btn-ghost btn-sm text-red-600" onClick={() => save({ ai: { clearApiKey: true } })}>Remove key</button>}</div>
      </Card>

      <Card title="File storage (AWS S3)" actions={<Status ok={s.storage.configured} on={s.storage.source === 'env' ? 'Connected (.env)' : 'Connected'} off="Not set up" />}>
        <p className="mb-3 text-xs text-slate-500">Stores HR Portal documents and photos for every workspace — each in its own folder. Customers never need AWS keys.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Bucket"><input className="input" value={s.storage.bucket} onChange={(e) => upIn('storage', { bucket: e.target.value })} placeholder="botkovai-crm-files" /></Field>
          <Field label="Region"><input className="input" value={s.storage.region} onChange={(e) => upIn('storage', { region: e.target.value })} placeholder="ap-south-1" /></Field>
          <Field label="Access key ID"><input className="input" value={s.storage.accessKeyId} onChange={(e) => upIn('storage', { accessKeyId: e.target.value })} autoComplete="off" /></Field>
          <Field label="Secret access key"><SecretInput set={s.storage.secretSet} value={secrets.storage} onChange={(v) => setSecrets({ ...secrets, storage: v })} /></Field>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3"><Toggle checked={s.storage.enabled} onChange={(v) => upIn('storage', { enabled: v })} label="Uploads enabled" /><TestBtn what="storage" /></div>
      </Card>

      <Card title="Email (SMTP)" actions={<Status ok={s.smtp.configured} on={s.smtp.source === 'env' ? 'Connected (.env)' : 'Connected'} off="Not set up" />}>
        <p className="mb-3 text-xs text-slate-500">Sends sign-up confirmations and password-reset links. Without it, those links are only printed in the server log.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="SMTP host"><input className="input" value={s.smtp.host} onChange={(e) => upIn('smtp', { host: e.target.value })} placeholder="smtp.gmail.com" /></Field>
          <div className="grid grid-cols-[1fr_auto] items-end gap-3"><Field label="Port"><input className="input" type="number" value={s.smtp.port} onChange={(e) => upIn('smtp', { port: Number(e.target.value) })} /></Field><div className="pb-2"><Toggle checked={s.smtp.secure} onChange={(v) => upIn('smtp', { secure: v })} label="SSL" /></div></div>
          <Field label="Username"><input className="input" value={s.smtp.user} onChange={(e) => upIn('smtp', { user: e.target.value })} autoComplete="off" /></Field>
          <Field label="Password"><SecretInput set={s.smtp.passSet} value={secrets.smtp} onChange={(v) => setSecrets({ ...secrets, smtp: v })} /></Field>
          <Field label="From address" className="sm:col-span-2"><input className="input" value={s.smtp.from} onChange={(e) => upIn('smtp', { from: e.target.value })} placeholder='"Botkovai CRM" <no-reply@botkovai.in>' /></Field>
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3">
          <Field label="Send a test email to" className="min-w-[220px] flex-1"><input className="input" type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} /></Field>
          <button className="btn-secondary" disabled={!testTo} onClick={testEmail}>Send test</button>
        </div>
        <p className="mt-1 text-xs text-slate-400">Save first, then test.</p>
      </Card>

      <div className="flex justify-end pb-6"><button className="btn-primary" disabled={busy} onClick={() => save()}><Icons.Check className="h-4 w-4" />Save settings</button></div>
    </div>
  );
};

export default PlatformSettings;
