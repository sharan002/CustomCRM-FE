import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Icons } from './Icons';
import { Spinner, confirmDialog, toast } from './ui';
import type { WhatsAppConnectStatus } from '../types';
import { loadFacebookSdk } from '../lib/facebook';

/**
 * Meta Embedded Signup: the customer logs in with Facebook, picks (or creates) their WhatsApp Business Account and
 * phone number, and the popup returns an authorisation code + the chosen ids. The server finishes the connection.
 */
function runEmbeddedSignup(FB: any, configId: string): Promise<{ code: string; wabaId: string; phoneNumberId: string }> {
  return new Promise((resolve, reject) => {
    let code = '', session: { waba_id?: string; phone_number_id?: string } | null = null, done = false;
    const finish = () => {
      if (done || !code || !session) return;
      done = true; window.removeEventListener('message', onMessage);
      if (!session.waba_id || !session.phone_number_id) return reject(new Error('Please choose a phone number in the Facebook window (a WhatsApp number is required).'));
      resolve({ code, wabaId: session.waba_id, phoneNumberId: session.phone_number_id });
    };
    const fail = (msg: string) => { if (done) return; done = true; window.removeEventListener('message', onMessage); reject(new Error(msg)); };
    const onMessage = (event: MessageEvent) => {
      if (!/(^|\.)facebook\.com$/.test(new URL(event.origin).hostname)) return;
      let data: any; try { data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch { return; }
      if (data?.type !== 'WA_EMBEDDED_SIGNUP') return;
      if (data.event === 'CANCEL') return fail(data.data?.current_step ? 'Connection cancelled — you can try again any time.' : 'Connection cancelled.');
      if (data.event === 'ERROR') return fail(data.data?.error_message || 'Facebook reported an error. Please try again.');
      if (/^FINISH/.test(data.event)) { session = data.data || {}; finish(); }
    };
    window.addEventListener('message', onMessage);
    FB.login((response: any) => {
      if (response?.authResponse?.code) { code = response.authResponse.code; finish(); setTimeout(() => { if (!done && !session) fail('Facebook did not say which number you chose. Please try again.'); }, 8000); }
      else fail('The Facebook window was closed before finishing.');
    }, { config_id: configId, response_type: 'code', override_default_response_type: true, extras: { setup: {}, featureType: '', sessionInfoVersion: '3' } });
  });
}

const copy = (t: string) => { navigator.clipboard?.writeText(t); toast.success('Copied'); };
const CopyLine: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div><p className="mb-1 text-xs font-semibold text-slate-500">{label}</p>
    <div className="flex gap-2"><input readOnly className="input font-mono text-xs" value={value} onFocus={(e) => e.target.select()} /><button type="button" className="btn-secondary px-2.5" onClick={() => copy(value)}><Icons.Copy className="h-4 w-4" /></button></div></div>
);

/** WhatsApp connection card: status, one-click connect, disconnect, and the webhook details for manual set-ups. */
export const WhatsAppConnect: React.FC<{ onChanged?: () => void; compact?: boolean; onManual?: () => void }> = ({ onChanged, compact, onManual }) => {
  const [st, setSt] = useState<WhatsAppConnectStatus | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.whatsappConnectStatus().then((s) => { setSt(s); setError(''); }).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const connect = async () => {
    if (!st?.embedded.available) return;
    setBusy(true);
    try {
      const FB = await loadFacebookSdk(st.embedded.appId, st.embedded.graphVersion);
      const r = await runEmbeddedSignup(FB, st.embedded.configId);
      const res = await api.whatsappConnectEmbedded(r);
      setSt(res);
      toast.success(`WhatsApp connected${res.phone?.display_phone_number ? `: ${res.phone.display_phone_number}` : ''}`);
      (res.warnings || []).forEach((w) => toast(w));
      onChanged?.();
    } catch (e: any) { toast.error(e.message); }
    setBusy(false);
  };
  const disconnect = async () => {
    if (!(await confirmDialog({ title: 'Disconnect WhatsApp?', message: 'The CRM stops sending and receiving WhatsApp messages for this workspace until you connect again. Your chats and leads stay.', confirmLabel: 'Disconnect', danger: true }))) return;
    setBusy(true);
    try { setSt(await api.whatsappDisconnect()); toast.success('WhatsApp disconnected'); onChanged?.(); } catch (e: any) { toast.error(e.message); }
    setBusy(false);
  };

  if (error) return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>;
  if (!st) return <div className="flex justify-center py-4"><Spinner /></div>;

  return (
    <div className="space-y-3 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4">
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#25D366]/15 text-[#128C7E]"><Icons.WhatsApp className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          {st.connected ? (
            <>
              <p className="text-sm font-bold text-slate-900">Connected{st.phone?.display_phone_number ? `: ${st.phone.display_phone_number}` : ''}</p>
              <p className="text-xs text-slate-500">{st.phone?.verified_name ? `${st.phone.verified_name} · ` : ''}{st.mode === 'embedded' ? 'connected with Facebook' : 'your own Meta app'}{st.phone?.quality_rating ? ` · quality ${st.phone.quality_rating}` : ''}</p>
              {st.problem && <p className="mt-1 text-xs text-red-600">Meta says: {st.problem}</p>}
            </>
          ) : (
            <>
              <p className="text-sm font-bold text-slate-900">Connect your WhatsApp Business number</p>
              <p className="text-xs text-slate-500">{st.embedded.available ? 'Log in with Facebook, pick your business and number — done. No developer account or code needed.' : 'Enter the details from your Meta app below.'}</p>
            </>
          )}
        </div>
        <div className="flex gap-2">
          {st.embedded.available && <button className={st.connected ? 'btn-secondary' : 'btn-primary'} disabled={busy} onClick={connect}>{busy ? <Spinner className="h-4 w-4" /> : <Icons.Meta className="h-4 w-4" />}{st.connected ? 'Reconnect' : 'Connect with Facebook'}</button>}
          {!st.embedded.available && !st.connected && onManual && <button className="btn-primary" onClick={onManual}>Set up</button>}
          {st.connected && <button className="btn-ghost text-red-600" disabled={busy} onClick={disconnect}>Disconnect</button>}
        </div>
      </div>
      {!compact && st.mode !== 'embedded' && (
        <details className="rounded-lg bg-white p-3 text-sm" open={st.connected && st.mode === 'manual'}>
          <summary className="cursor-pointer text-xs font-bold uppercase tracking-wide text-slate-600">Using your own Meta app? Webhook details</summary>
          <div className="mt-3 space-y-2.5">
            <CopyLine label="Callback URL" value={st.webhook.url} />
            <CopyLine label="Verify token (only for your workspace)" value={st.webhook.verifyToken} />
            <p className="text-xs text-slate-500">Meta for Developers → your app → WhatsApp → Configuration → Webhook: paste both, click <b>Verify and save</b>, then subscribe to <b>messages</b> and <b>message_template_status_update</b>. Also paste your app's <b>App secret</b> in the form below.</p>
            {!/^https:/.test(st.webhook.url) && <p className="text-xs text-amber-700">The platform's public address is not https yet — ask the platform admin to set it (Meta only accepts https).</p>}
            {st.needsAppSecret && <p className="text-xs text-amber-700">Add your Meta <b>App secret</b> below — it is needed to verify that incoming messages really come from Meta.</p>}
          </div>
        </details>
      )}
    </div>
  );
};

export default WhatsAppConnect;
