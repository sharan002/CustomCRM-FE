// API client for the SaaS admin panel (#/admin). Uses its own token, separate from CRM sessions.
import { API_URL } from '../lib/config';
import { ApiError } from '../lib/api';
import type { WorkspaceFeature } from '../types';

const KEY = 'platform_token';
export const getPlatformToken = () => localStorage.getItem(KEY);
export const setPlatformToken = (t: string | null) => (t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY));

async function req<R = any>(method: string, path: string, body?: any): Promise<R> {
  const token = getPlatformToken();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch { throw new ApiError('Cannot reach the server.', 0); }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token && !path.endsWith('/login')) window.dispatchEvent(new Event('platform:unauthorized'));
  if (!res.ok || data?.success === false) throw new ApiError(data?.message || `Request failed (${res.status})`, res.status, data);
  return data as R;
}

export interface PAdmin { _id?: string; id?: string; email: string; name: string; role: 'owner' | 'admin'; active?: boolean; lastLoginAt?: string | null; createdAt?: string }
export interface Access { status: 'active' | 'trial' | 'expired'; trialEndsAt: string | null; paidUntil: string | null; daysLeft: number | null }
export interface PTenant {
  id: string; slug: string; name: string; legacy: boolean; status: 'active' | 'suspended' | 'deleted'; suspendedReason: string;
  plan: string; planName: string; billing: { trialEndsAt?: string | null; paidUntil?: string | null; lifetime?: boolean };
  access: Access | null; limits: { maxUsers: number; maxLeads: number } | null; limitOverrides: { maxUsers?: number | null; maxLeads?: number | null };
  features: Record<WorkspaceFeature, boolean> | null; owner: { name?: string; email?: string; phone?: string }; emailVerified: boolean; notes: string;
  signup: { ip?: string; source?: string }; createdAt: string; lastActiveAt: string | null; deletedAt: string | null; dbName: string;
  whatsapp?: { mode: string; phoneNumberIds: string[]; pageIds: string[] };
  usage?: { users: number | null; employees: number | null; leads: number | null };
  users?: { _id: string; username: string; useremail: string; role: string; active?: boolean; lastLoginAt?: string }[];
  brand?: { name?: string; logoUrl?: string } | null;
  connectors?: { id: string; title: string; status: string }[];
  audit?: AuditEntry[];
}
export interface PPlan {
  _id?: string; key: string; name: string; description: string; price: number; currency: string; interval: 'month' | 'year';
  maxUsers: number; maxLeads: number; features: Record<WorkspaceFeature, boolean>; public: boolean; active: boolean; sort: number; workspaces?: number;
}
export interface PSettings {
  platformName: string; supportEmail: string; logoUrl: string; primaryColor: string;
  appUrl: string; publicUrl: string; corsOrigins: string[]; timezone: string; defaultCountryCode: string;
  signupEnabled: boolean; requireEmailVerification: boolean; defaultPlan: string; trialDays: number; aiSharing: boolean; currency: string;
  smtp: { host: string; port: number; secure: boolean; user: string; from: string; pass: string; passSet: boolean; configured: boolean; source: 'admin' | 'env' | 'none' };
  ai: { apiKey: string; apiKeySet: boolean; model: string; baseUrl: string; configured: boolean; source: 'admin' | 'env' | 'none' };
  meta: { appId: string; appSecret: string; appSecretSet: boolean; configId: string; adsConfigId: string; verifyToken: string; graphVersion: string; embeddedReady: boolean; adsReady: boolean };
  resolvedAppUrl: string;
  storage: { enabled: boolean; bucket: string; region: string; accessKeyId: string; secretAccessKey: string; secretSet: boolean; configured: boolean; source: 'admin' | 'env' | 'none' };
  resolved: { publicUrl: string; publicUrlSource: 'admin' | 'env' | 'none'; corsOrigins: string[]; timezone: string; defaultCountryCode: string };
  webhookUrl: string; leadApiUrl: string; platformAi: { configured: boolean }; legacySlug: string;
}
export interface AuditEntry { _id: string; actor: string; action: string; tenantSlug: string; details: any; ip: string; createdAt: string }
export interface PStats {
  counts: { total: number; active: number; suspended: number; trial: number; paying: number; expired: number; free: number };
  active7: number; users: number; leads: number; mrr: Record<string, number>;
  signups: { date: string; n: number }[]; byPlan: { key: string; name: string; n: number }[];
  recent: { id: string; slug: string; name: string; plan: string; owner: string; createdAt: string; access: string }[];
}

export const papi = {
  status: () => req<{ hasOwner: boolean; codeRequired: boolean }>('GET', '/platform/status'),
  claim: (b: { email: string; name: string; password: string; code: string }) => req<{ token: string; admin: PAdmin }>('POST', '/platform/claim', b),
  login: (email: string, password: string) => req<{ token: string; admin: PAdmin }>('POST', '/platform/login', { email, password }),
  me: () => req<{ admin: PAdmin }>('GET', '/platform/me'),
  changePassword: (currentPassword: string, newPassword: string) => req('POST', '/platform/change-password', { currentPassword, newPassword }),
  stats: (fresh = false) => req<PStats>('GET', `/platform/stats${fresh ? '?fresh=1' : ''}`),
  tenants: (q: Record<string, string | number>) => req<{ tenants: PTenant[]; total: number; page: number; pages: number }>('GET', `/platform/tenants?${new URLSearchParams(Object.entries(q).filter(([, v]) => v !== '' && v !== undefined).map(([k, v]) => [k, String(v)]))}`),
  tenant: (id: string) => req<{ tenant: PTenant }>('GET', `/platform/tenants/${id}`),
  createTenant: (b: any) => req<{ tenant: PTenant }>('POST', '/platform/tenants', b),
  updateTenant: (id: string, b: any) => req<{ tenant: PTenant }>('PATCH', `/platform/tenants/${id}`, b),
  deleteTenant: (id: string, b: { dropDatabase?: boolean; confirm?: string }) => req('DELETE', `/platform/tenants/${id}`, b),
  restoreTenant: (id: string) => req('POST', `/platform/tenants/${id}/restore`, {}),
  impersonate: (id: string) => req<{ accessToken: string; username: string; workspace: { slug: string; name: string } }>('POST', `/platform/tenants/${id}/impersonate`, {}),
  resync: (id: string) => req<{ accounts: number }>('POST', `/platform/tenants/${id}/resync`, {}),
  plans: () => req<{ plans: PPlan[] }>('GET', '/platform/plans'),
  createPlan: (b: Partial<PPlan>) => req<{ plan: PPlan }>('POST', '/platform/plans', b),
  updatePlan: (key: string, b: Partial<PPlan>) => req<{ plan: PPlan }>('PUT', `/platform/plans/${key}`, b),
  deletePlan: (key: string) => req('DELETE', `/platform/plans/${key}`),
  settings: () => req<{ settings: PSettings }>('GET', '/platform/settings'),
  saveSettings: (b: any) => req<{ settings: PSettings }>('PUT', '/platform/settings', b),
  testEmail: (to: string) => req<{ ok: boolean; message: string }>('POST', '/platform/settings/test-email', { to }),
  testService: (what: 'ai' | 'meta' | 'storage') => req<{ ok: boolean; message: string }>('POST', `/platform/settings/test/${what}`, {}),
  admins: () => req<{ admins: PAdmin[] }>('GET', '/platform/admins'),
  createAdmin: (b: { email: string; name: string; password: string; role: string }) => req<{ admin: PAdmin }>('POST', '/platform/admins', b),
  updateAdmin: (id: string, b: any) => req<{ admin: PAdmin }>('PATCH', `/platform/admins/${id}`, b),
  deleteAdmin: (id: string) => req('DELETE', `/platform/admins/${id}`),
  audit: (q: Record<string, string | number>) => req<{ entries: AuditEntry[]; total: number; page: number; pages: number }>('GET', `/platform/audit?${new URLSearchParams(Object.entries(q).filter(([, v]) => v !== '').map(([k, v]) => [k, String(v)]))}`),
};

export const FEATURE_LABELS: Record<WorkspaceFeature, string> = { ai: 'AI (platform key)', whatsapp: 'WhatsApp', metaAds: 'Meta Ads', hr: 'HR portal', attendance: 'Attendance', studio: 'AI Studio (custom pages, Claude)' };
export const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const fmtDateTime = (d?: string | null) => (d ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
export const ago = (d?: string | null) => {
  if (!d) return 'never';
  const s = (Date.now() - +new Date(d)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 30 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return fmtDate(d);
};
export const money = (n: number, cur = 'INR') => `${cur === 'INR' ? '₹' : cur === 'USD' ? '$' : cur === 'EUR' ? '€' : `${cur} `}${Math.round(n).toLocaleString()}`;
export const toDateInput = (d?: string | null) => (d ? new Date(d).toISOString().slice(0, 10) : '');
