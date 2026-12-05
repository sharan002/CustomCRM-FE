import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { facebookLoginCode, loadFacebookSdk } from '../lib/facebook';
import { Icons } from './Icons';
import { Field, Modal, Spinner, Toggle, confirmDialog, toast } from './ui';
import type { MetaConnectSession, MetaConnectStatus } from '../types';

/**
 * One-click Meta connection: "Continue with Facebook" → pick the ad account, Facebook Page (+ Instagram), whether the
 * Page's lead forms should come in, and the Pixel. Covers Meta Ads Manager, Meta Lead Ads and the Conversions API.
 */
export const MetaConnect: React.FC<{ onChanged?: () => void; compact?: boolean }> = ({ onChanged, compact }) => {
  const [st, setSt] = useState<MetaConnectStatus | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState<MetaConnectSession | null>(null);
  const load = useCallback(() => api.metaConnectStatus().then((s) => { setSt(s); setError(''); }).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const connect = async () => {
    if (!st?.available) return;
    setBusy(true);
    try {
      const FB = await loadFacebookSdk(st.appId, st.graphVersion);
      const code = await facebookLoginCode(FB, { configId: st.configId || undefined, scope: st.scope });
      const s = await api.metaConnectSession(code);
      s.warnings.forEach((w) => toast(w));
      setSession(s);
    } catch (e: any) { toast.error(e.message); }
    setBusy(false);
  };
  const disconnect = async () => {
    if (!(await confirmDialog({ title: 'Disconnect Meta?', message: 'Ads, lead forms and conversion events stop syncing for this workspace. Leads already in the CRM stay.', confirmLabel: 'Disconnect', danger: true }))) return;
    setBusy(true);
    try { setSt(await api.metaDisconnect('all')); toast.success('Meta disconnected'); onChanged?.(); } catch (e: any) { toast.error(e.message); }
    setBusy(false);
  };

  if (error) return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>;
  if (!st) return <div className="flex justify-center py-4"><Spinner /></div>;
  const any = st.ads.connected || st.leadAds.connected || st.capi.connected;
  const w = st.connectedWith;

  return (
    <div className="space-y-3 rounded-xl border border-blue-100 bg-blue-50/50 p-4">
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0081FB]/10 text-[#0081FB]"><Icons.Meta className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900">{any ? 'Meta connected' : 'Connect Facebook & Instagram'}</p>
          {any ? (
            <p className="text-xs text-slate-500">{[w?.adAccount && `Ad account: ${w.adAccount}`, w?.page && `Page: ${w.page}`, w?.instagram && `Instagram: @${w.instagram}`, w?.user && `by ${w.user}`].filter(Boolean).join(' · ') || 'Connected manually'}</p>
          ) : (
            <p className="text-xs text-slate-500">{st.available ? 'Log in with Facebook and pick your ad account and Page — ads, lead forms and conversions are set up for you.' : 'Enter the details from your Meta account below.'}</p>
          )}
          {!compact && any && (
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
              {([['Ads Manager', st.ads.connected], ['Lead forms', st.leadAds.connected], ['Conversions API', st.capi.connected]] as const).map(([l, on]) => (
                <span key={l} className={`rounded-full px-2 py-0.5 ${on ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>{on ? '✓' : '○'} {l}</span>
              ))}
            </div>
          )}
        </div>
        <div className="flex gap-2">
          {st.available && <button className={any ? 'btn-secondary' : 'btn-primary'} disabled={busy} onClick={connect}>{busy ? <Spinner className="h-4 w-4" /> : <Icons.Meta className="h-4 w-4" />}{any ? 'Change' : 'Continue with Facebook'}</button>}
          {any && st.connectedWith && <button className="btn-ghost text-red-600" disabled={busy} onClick={disconnect}>Disconnect</button>}
        </div>
      </div>
      {session && <Picker status={st} session={session} onClose={() => setSession(null)} onDone={(s) => { setSession(null); setSt(s); onChanged?.(); }} />}
    </div>
  );
};

const Picker: React.FC<{ status: MetaConnectStatus; session: MetaConnectSession; onClose: () => void; onDone: (s: MetaConnectStatus) => void }> = ({ status, session, onClose, onDone }) => {
  const ads = status.metaAdsInPlan;
  const [adAccountId, setAdAccountId] = useState(ads ? session.adAccounts[0]?.id || '' : '');
  const [pageId, setPageId] = useState(session.pages[0]?.id || '');
  const [leadAds, setLeadAds] = useState(true);
  const [useInstagram, setUseInstagram] = useState(true);
  const [datasets, setDatasets] = useState<{ id: string; name: string }[] | null>(null);
  const [datasetId, setDatasetId] = useState('');
  const [waNumber, setWaNumber] = useState(status.ads.whatsappNumber || '');
  const [busy, setBusy] = useState(false);
  const page = session.pages.find((p) => p.id === pageId);

  // prefill the ads' WhatsApp number with the connected WhatsApp number
  useEffect(() => {
    if (waNumber) return;
    api.whatsappConnectStatus().then((w) => { const d = (w.phone?.display_phone_number || '').replace(/\D/g, ''); if (d) setWaNumber(d); }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setDatasets(null); setDatasetId('');
    if (!adAccountId) return;
    api.metaConnectDatasets(session.session, adAccountId).then((r) => { setDatasets(r.datasets); if (r.datasets.length === 1) setDatasetId(r.datasets[0].id); }).catch(() => setDatasets([]));
  }, [adAccountId, session.session]);

  const finish = async () => {
    setBusy(true);
    try {
      const r = await api.metaConnectFinish({ session: session.session, adAccountId: adAccountId || undefined, pageId: pageId || undefined, leadAds: !!pageId && leadAds, useInstagram, datasetId: datasetId || undefined, whatsappNumber: waNumber || undefined });
      toast.success(r.message || 'Meta connected');
      onDone(r);
    } catch (e: any) { toast.error(e.message); }
    setBusy(false);
  };

  return (
    <Modal title={`Connect Meta — signed in as ${session.user.name}`} onClose={onClose}
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy || (!adAccountId && !pageId)} onClick={finish}>{busy ? <Spinner className="h-4 w-4 !text-white" /> : 'Connect'}</button></>}>
      <div className="space-y-4">
        <Field label="Facebook Page" hint="Your ads run as this Page, and its lead forms can come straight into the CRM.">
          <select className="input" value={pageId} onChange={(e) => setPageId(e.target.value)}>
            <option value="">— none —</option>
            {session.pages.map((p) => <option key={p.id} value={p.id}>{p.name}{p.instagram ? ` (Instagram @${p.instagram.username || p.instagram.id})` : ''}</option>)}
          </select>
        </Field>
        {pageId && <Toggle checked={leadAds} onChange={setLeadAds} label="Bring this Page's lead-form submissions into the CRM (Lead Ads)" />}
        {ads ? (
          <>
            <Field label="Ad account" hint="For creating and tracking Click-to-WhatsApp ads in Meta Ads Manager.">
              <select className="input" value={adAccountId} onChange={(e) => setAdAccountId(e.target.value)}>
                <option value="">— don't connect ads —</option>
                {session.adAccounts.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.currency}{a.business ? ` · ${a.business}` : ''}{a.status !== 1 ? ' (not active)' : ''}</option>)}
              </select>
            </Field>
            {adAccountId && page?.instagram && <Toggle checked={useInstagram} onChange={setUseInstagram} label={`Also run ads on Instagram as @${page.instagram.username || page.instagram.id}`} />}
            {adAccountId && (
              <Field label="WhatsApp number your ads open" hint="Digits with country code, e.g. 919876543210">
                <input className="input" value={waNumber} onChange={(e) => setWaNumber(e.target.value)} placeholder="919876543210" />
              </Field>
            )}
            {adAccountId && (
              <Field label="Pixel / dataset for the Conversions API (optional)" hint="Sends CRM stage changes (Qualified, Won…) back to Meta so ads find better leads.">
                {datasets === null ? <div className="py-2"><Spinner className="h-4 w-4" /></div> : (
                  <select className="input" value={datasetId} onChange={(e) => setDatasetId(e.target.value)}>
                    <option value="">— skip —</option>
                    {datasets.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.id})</option>)}
                  </select>
                )}
              </Field>
            )}
          </>
        ) : <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">Meta Ads Manager is not in your plan — you can still bring in lead forms from your Page.</p>}
        {!session.adAccounts.length && ads && <p className="text-xs text-amber-700">No ad accounts were shared in the Facebook window. To manage ads, click Change and allow access to your ad account.</p>}
      </div>
    </Modal>
  );
};

export default MetaConnect;
