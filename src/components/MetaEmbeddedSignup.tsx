import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { facebookLoginCode, loadFacebookSdk } from '../lib/facebook';
import { Icons } from './Icons';
import { Field, Modal, Spinner, toast } from './ui';

type Config = {
  appId: string;
  configId: string;
  graphVersion: string;
  scope: string;
  whatsappConnected: boolean;
  adsConnected: boolean;
  leadAdsConnected: boolean;
  capiConnected: boolean;
};

type PickerState = {
  mode: 'embedded' | 'metaConnect';
  session: string;
  userName: string;
  adAccounts: { id: string; accountId: string; name: string; currency: string; status: number; business: string }[];
  pages: { id: string; name: string; instagram: { id: string; username: string } | null }[];
  whatsappNumber?: string;
};

function runEmbeddedSignup(FB: any, configId: string): Promise<{ code: string; wabaId?: string; phoneNumberId?: string }> {
  return new Promise((resolve, reject) => {
    let code = '';
    let session: { waba_id?: string; phone_number_id?: string } | null = null;
    let done = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      if (timer) clearTimeout(timer);
    };
    const finish = () => {
      if (done || !code || !session) return;
      done = true;
      cleanup();
      resolve({
        code,
        wabaId: session.waba_id || undefined,
        phoneNumberId: session.phone_number_id || undefined,
      });
    };
    const fail = (msg: string) => {
      if (done) return;
      done = true;
      cleanup();
      reject(new Error(msg));
    };
    const onMessage = (event: MessageEvent) => {
      try {
        if (!/(^|\.)facebook\.com$/.test(new URL(event.origin).hostname)) return;
      } catch {
        return;
      }
      let data: any;
      try { data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch { return; }
      if (data?.type !== 'WA_EMBEDDED_SIGNUP') return;
      if (data.event === 'CANCEL') return fail(data.data?.current_step ? 'Connection cancelled — you can try again any time.' : 'Connection cancelled.');
      if (data.event === 'ERROR') return fail(data.data?.error_message || 'Facebook reported an error. Please try again.');
      if (/^FINISH/.test(data.event)) {
        session = data.data || {};
        finish();
      }
    };

    window.addEventListener('message', onMessage);
    FB.login((response: any) => {
      if (response?.authResponse?.code) {
        code = response.authResponse.code;
        finish();
        // If this config_id did not emit a WA_EMBEDDED_SIGNUP event, proceed with code-only exchange
        timer = setTimeout(() => {
          if (!done) {
            done = true;
            cleanup();
            resolve({ code });
          }
        }, 2500);
      } else {
        fail('The Facebook window was closed before finishing.');
      }
    }, {
      config_id: configId,
      response_type: 'code',
      override_default_response_type: true,
      extras: { setup: {}, featureType: '', sessionInfoVersion: '3' },
    });
  });
}

/** Meta Embedded Signup card — links WhatsApp Manager and Meta Ads Manager in one flow. */
export const MetaEmbeddedSignup: React.FC<{ onChanged?: () => void }> = ({ onChanged }) => {
  const [config, setConfig] = useState<Config | null>(null);
  const [configError, setConfigError] = useState('');
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState<PickerState | null>(null);

  const loadConfig = useCallback(() => {
    api.metaEmbeddedConfig()
      .then((d) => { setConfig(d); setConfigError(''); })
      .catch((e) => setConfigError(e.message));
  }, []);

  useEffect(() => { loadConfig(); }, [loadConfig]);

  const finishSummary = (wa: boolean, ads: boolean, warnings?: string[]) => {
    (warnings || []).forEach((w) => toast(w));
    const parts = [wa && 'WhatsApp Manager', ads && 'Meta Ads Manager'].filter(Boolean);
    toast.success(parts.length ? `Connected ${parts.join(' & ')}.` : 'Connected with Meta.');
    loadConfig();
    onChanged?.();
  };

  const handleConnect = async () => {
    if (!config) return;
    setBusy(true);
    try {
      const FB = await loadFacebookSdk(config.appId, config.graphVersion);

      // Step 1: WhatsApp Embedded Signup (+ Ads/Pages if granted by config_id)
      const step1 = await runEmbeddedSignup(FB, config.configId);
      const res = await api.metaEmbeddedSignup(step1);

      if (res.needsSelection && res.session && res.adAccounts && res.pages) {
        setPicker({
          mode: 'embedded',
          session: res.session,
          userName: res.user?.name || 'Meta',
          adAccounts: res.adAccounts,
          pages: res.pages,
          whatsappNumber: res.whatsappNumber,
        });
        (res.warnings || []).forEach((w) => toast(w));
        return;
      }

      if (res.needsAdsLogin) {
        // Step 2: Facebook Login for Ads Manager & Pages
        const adsCode = await facebookLoginCode(FB, { scope: config.scope });
        const s = await api.metaConnectSession(adsCode);
        (s.warnings || []).forEach((w) => toast(w));

        if (s.adAccounts.length <= 1 && s.pages.length <= 1) {
          let datasetId: string | undefined;
          if (s.adAccounts[0]?.id) {
            const ds = await api.metaConnectDatasets(s.session, s.adAccounts[0].id).catch(() => null);
            if (ds?.datasets?.length) datasetId = ds.datasets[0].id;
          }
          await api.metaConnectFinish({
            session: s.session,
            adAccountId: s.adAccounts[0]?.id,
            pageId: s.pages[0]?.id,
            leadAds: !!s.pages[0],
            useInstagram: true,
            datasetId,
            whatsappNumber: res.whatsappNumber,
          });
          finishSummary(res.whatsappConnected, !!s.adAccounts[0], res.warnings);
          return;
        }

        setPicker({
          mode: 'metaConnect',
          session: s.session,
          userName: s.user.name,
          adAccounts: s.adAccounts,
          pages: s.pages,
          whatsappNumber: res.whatsappNumber,
        });
        if (res.whatsappConnected) {
          toast.success('WhatsApp connected — pick your Ad Account & Page to finish.');
          loadConfig();
          onChanged?.();
        }
        return;
      }

      finishSummary(res.whatsappConnected, res.adsConnected, res.warnings);
    } catch (e: any) {
      toast.error(e.message || 'Failed to complete Meta signup');
    } finally {
      setBusy(false);
    }
  };

  // Don't render anything if config is missing (not configured by platform admin)
  if (configError || !config) return null;

  const connected = config.whatsappConnected || config.adsConnected || config.leadAdsConnected || config.capiConnected;

  return (
    <>
      <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0081FB]/10 text-[#0081FB]">
            <Icons.Meta className="h-6 w-6" />
          </span>
          <div>
            <p className="text-sm font-bold text-slate-900">Connect your Meta Business Account</p>
            <p className="mt-0.5 text-xs text-slate-500">
              {connected
                ? 'Your Meta account is linked. Reconnect anytime to update your Meta services.'
                : 'Link WhatsApp Manager, Meta Ads Manager, Lead Ads, and Conversions API in one flow.'}
            </p>
            {connected && (
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                <span className={`rounded-full px-2 py-0.5 ${config.whatsappConnected ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>
                  {config.whatsappConnected ? '✓' : '○'} WhatsApp Manager
                </span>
                <span className={`rounded-full px-2 py-0.5 ${config.adsConnected ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>
                  {config.adsConnected ? '✓' : '○'} Meta Ads Manager
                </span>
                <span className={`rounded-full px-2 py-0.5 ${config.leadAdsConnected ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>
                  {config.leadAdsConnected ? '✓' : '○'} Lead Ads
                </span>
                <span className={`rounded-full px-2 py-0.5 ${config.capiConnected ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>
                  {config.capiConnected ? '✓' : '○'} Conversions API
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          {connected && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Connected
            </span>
          )}
          <button
            type="button"
            className={connected ? 'btn-secondary' : 'btn-primary'}
            disabled={busy}
            onClick={handleConnect}
          >
            {busy ? <Spinner className="h-4 w-4" /> : <Icons.Meta className="h-4 w-4" />}
            {busy ? 'Connecting…' : connected ? 'Reconnect with Meta' : 'Connect with Meta'}
          </button>
        </div>
      </div>

      {picker && (
        <AccountPickerModal
          picker={picker}
          onClose={() => setPicker(null)}
          onDone={(adsConnected, warnings) => {
            setPicker(null);
            finishSummary(config.whatsappConnected, adsConnected, warnings);
          }}
        />
      )}
    </>
  );
};

const AccountPickerModal: React.FC<{
  picker: PickerState;
  onClose: () => void;
  onDone: (adsConnected: boolean, warnings?: string[]) => void;
}> = ({ picker, onClose, onDone }) => {
  const [adAccountId, setAdAccountId] = useState(picker.adAccounts[0]?.id || '');
  const [pageId, setPageId] = useState(picker.pages[0]?.id || '');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      if (picker.mode === 'embedded') {
        const r = await api.metaEmbeddedSignupFinish({
          session: picker.session,
          adAccountId: adAccountId || undefined,
          pageId: pageId || undefined,
          whatsappNumber: picker.whatsappNumber,
        });
        onDone(r.adsConnected, r.warnings);
      } else {
        await api.metaConnectFinish({
          session: picker.session,
          adAccountId: adAccountId || undefined,
          pageId: pageId || undefined,
          leadAds: !!pageId,
          useInstagram: true,
          whatsappNumber: picker.whatsappNumber,
        });
        onDone(!!adAccountId);
      }
    } catch (e: any) {
      toast.error(e.message || 'Could not save Meta Ads selection');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Select Meta Assets — ${picker.userName}`}
      onClose={onClose}
      footer={(
        <>
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy || (!adAccountId && !pageId)} onClick={submit}>
            {busy ? <Spinner className="h-4 w-4 !text-white" /> : 'Connect'}
          </button>
        </>
      )}
    >
      <div className="space-y-4">
        <Field label="Facebook Page" hint="Used for your ads and Lead Ads forms.">
          <select className="input" value={pageId} onChange={(e) => setPageId(e.target.value)}>
            <option value="">— none —</option>
            {picker.pages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}{p.instagram ? ` (Instagram @${p.instagram.username || p.instagram.id})` : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Ad Account" hint="Used for Meta Ads Manager (Click-to-WhatsApp).">
          <select className="input" value={adAccountId} onChange={(e) => setAdAccountId(e.target.value)}>
            <option value="">— none —</option>
            {picker.adAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {a.currency}{a.business ? ` · ${a.business}` : ''}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </Modal>
  );
};

export default MetaEmbeddedSignup;
