import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { applyBrand } from '../lib/theme';
import { setWorkspaceTimezone } from '../lib/tz';
import { disconnectSocket, getSocket } from '../lib/socket';
import { toast } from '../components/ui';
import type { Settings, Stage, Temperature, User } from '../types';

interface Ctx {
  user: User;
  settings: Settings;
  isAdmin: boolean;
  stageOf: (key?: string) => Stage | undefined;
  tempOf: (key?: string) => Temperature | undefined;
  money: (n?: number | null) => string;
  refreshSettings: () => Promise<void>;
  logout: () => void;
}

const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp must be used inside <AppProvider>');
  return c;
};

export const AppProvider: React.FC<{ user: User; settings: Settings; onLogout: () => void; children: React.ReactNode }> = ({ user, settings: initial, onLogout, children }) => {
  const [settings, setSettings] = useState<Settings>(initial);
  setWorkspaceTimezone(settings.timezone); // synchronous, so children render with the right zone on their first paint

  useEffect(() => { applyBrand(settings.brand.primaryColor); document.title = settings.brand.name || 'CRM'; }, [settings.brand.primaryColor, settings.brand.name]);

  const refreshSettings = useCallback(async () => { const r = await api.settings(); setSettings(r.settings); }, []);

  // Live notifications pushed by the server
  useEffect(() => {
    const s = getSocket();
    if (!s) return;
    const on = (ev: string, fn: (p: any) => void) => s.on(ev, fn);
    on('lead_assigned', (p) => toast.success(`New lead assigned: ${p.name}`));
    on('lead_message', (p) => toast(`💬 ${p.name}: ${p.text}`));
    on('reminder_due', (p) => toast(`⏰ Follow-up due: ${p.name}${p.note ? ' — ' + p.note : ''}`));
    on('review_ready', (p) => toast(p.message));
    on('training_ready', (p) => toast(p.message));
    on('stage_notification', (p) => toast(`${p.lead} moved to ${p.stage}${p.by ? ' by ' + p.by : ''}`));
    return () => { ['lead_assigned', 'lead_message', 'reminder_due', 'review_ready', 'training_ready', 'stage_notification'].forEach((e) => s.off(e)); };
  }, []);

  const value = useMemo<Ctx>(() => {
    const sym = settings.brand.currencySymbol || '';
    return {
      user, settings, isAdmin: user.role === 'admin',
      stageOf: (key) => settings.stages.find((s) => s.key === key),
      tempOf: (key) => settings.temperatures.find((t) => t.key === key),
      money: (n) => `${sym}${(Number(n) || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
      refreshSettings,
      logout: () => { disconnectSocket(); onLogout(); },
    };
  }, [user, settings, refreshSettings, onLogout]);

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
};
