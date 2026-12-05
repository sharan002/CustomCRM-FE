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
    <div className="flex min-h-full items-center justify-center bg-gradient-to-br from-brand-50 via-white to-slate-100 p-4 py-10">
      <div className={`w-full ${wide ? 'max-w-4xl' : 'max-w-sm'}`}>
        <div className={`card overflow-hidden ${aside ? 'grid md:grid-cols-[1fr_1.1fr]' : ''}`}>
          {aside && <div className="hidden bg-gradient-to-br from-brand-600 to-brand-700 p-8 text-white md:block">{aside}</div>}
          <div className="p-7">
            <div className="mb-6 text-center">
              {brand?.logoUrl ? <img src={brand.logoUrl} alt="" className="mx-auto mb-3 h-12 object-contain" /> : <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-xl font-bold text-white">{name[0]}</div>}
              <h1 className="text-xl font-bold text-slate-900">{title}</h1>
              {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
            </div>
            {children}
          </div>
        </div>
        <p className="mt-5 text-center text-xs text-slate-400">{name}</p>
      </div>
    </div>
  );
};

/** Reads ?token= from the hash route (#/reset-password?token=…). */
export const hashParam = (key: string) => new URLSearchParams(window.location.hash.split('?')[1] || '').get(key) || '';
