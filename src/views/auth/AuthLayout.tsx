import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { applyBrand } from '../../lib/theme';

export interface PublicBrand {
  name: string; tagline: string; logoUrl: string; primaryColor: string;
  platform: { name: string; signupEnabled: boolean } | null;
}

let cached: PublicBrand | null = null;
/** Platform branding for the screens shown before sign-in (login, sign-up, password reset). */
export function usePublicBrand() {
  const [brand, setBrand] = useState<PublicBrand | null>(cached);
  useEffect(() => {
    if (cached) { applyBrand(cached.primaryColor); return; }
    api.get('/public/brand').then((r) => {
      cached = { ...r.brand, platform: r.platform || null };
      setBrand(cached);
      applyBrand(r.brand.primaryColor);
      document.title = r.platform?.name || r.brand.name;
    }).catch(() => {});
  }, []);
  return brand;
}

export const go = (hash: string) => { window.location.hash = hash; };

export const AuthLayout: React.FC<{ title: string; subtitle?: React.ReactNode; children: React.ReactNode; wide?: boolean; aside?: React.ReactNode }> = ({ title, subtitle, children, wide, aside }) => {
  const brand = usePublicBrand();
  const name = brand?.platform?.name || brand?.name || 'CRM';
  return (
    <div className="flex min-h-full items-center justify-center bg-[#f8fafc] p-4 py-10">
      <div className={`w-full ${wide ? 'max-w-4xl' : 'max-w-[420px]'}`}>
        <div className={`overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm ${aside ? 'grid md:grid-cols-[1fr_1.15fr]' : ''}`}>
          {aside && <div className="hidden bg-gradient-to-br from-brand-600 to-brand-700 p-8 text-white md:block">{aside}</div>}
          <div className="p-7 sm:p-8">
            <div className="mb-6 text-center">
              {brand?.logoUrl ? (
                <img src={brand.logoUrl} alt="" className="mx-auto mb-3 h-12 rounded-xl object-contain" />
              ) : (
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-500/20 bg-brand-600 text-lg font-bold text-white shadow-sm">
                  {name[0]}
                </div>
              )}
              <h1 className="text-xl font-bold tracking-tight text-slate-900">{title}</h1>
              {subtitle && <p className="mt-1 text-xs font-medium text-slate-500">{subtitle}</p>}
            </div>
            {children}
          </div>
        </div>
        <p className="mt-5 text-center text-xs font-medium text-slate-400">
          {name} · Powered by Bot Kovai
        </p>
      </div>
    </div>
  );
};

/** Reads ?token= from the hash route (#/reset-password?token=…). */
export const hashParam = (key: string) => new URLSearchParams(window.location.hash.split('?')[1] || '').get(key) || '';
