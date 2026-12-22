import { API_URL } from './config';
import type * as T from '../types';
import type {
  WaAccountInfo, WaBusinessProfile, WaTemplatesResponse, WaTemplateAnalyticsResponse, WhatsAppBillingSummaryResponse, WaTemplateSyncResponse,
} from '../types';

const BASE_URL = API_URL;

export const getToken = () => localStorage.getItem('crm_token');

export const getHeaders = (): Record<string, string> => {
  const token = getToken();
  return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
};

/** Thrown for any non-2xx / success:false response. `status` lets callers special-case 401/403/409. */
export class ApiError extends Error {
  status: number; data: any;
  constructor(message: string, status = 0, data: any = null) { super(message); this.status = status; this.data = data; }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

async function request<R = any>(method: Method, path: string, body?: any): Promise<R> {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers = getHeaders();
  if (isForm) delete headers['Content-Type'];
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, { method, headers, body: body === undefined ? undefined : isForm ? body : JSON.stringify(body) });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection or VITE_API_URL.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && getToken() && !path.startsWith('/login')) window.dispatchEvent(new Event('crm:unauthorized'));
  // SaaS workspace state changes (suspended by the platform / trial ended) are handled app-wide
  if (res.status === 403 && data?.workspaceSuspended && getToken()) window.dispatchEvent(new CustomEvent('crm:suspended', { detail: data.message }));
  if (res.status === 402 && data?.billingRequired && getToken()) window.dispatchEvent(new CustomEvent('crm:billing', { detail: data.message }));
  if (!res.ok || data?.success === false) throw new ApiError(data?.message || `Request failed (${res.status})`, res.status, data);
  return data as R;
}

const qs = (o: Record<string, any>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

// ─── Core API (typed) ────────────────────────────────────────────────────────
export const api = {
  get: <R = any>(path: string) => request<R>('GET', path),
  post: <R = any>(path: string, body?: any) => request<R>('POST', path, body ?? {}),
  put: <R = any>(path: string, body?: any) => request<R>('PUT', path, body ?? {}),
  del: <R = any>(path: string) => request<R>('DELETE', path),
  qs,

  login: (username: string, password: string, workspace?: string) =>
    fetch(`${BASE_URL}/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password, ...(workspace ? { workspace } : {}) }) })
      .then((r) => r.json()).catch(() => ({ success: false, message: 'Cannot reach the server. Check VITE_API_URL.' })) as Promise<any>,
  me: () => request<{ user: T.User; settings: T.Settings; impersonatedBy?: string | null }>('GET', '/me'),

  // SaaS: public sign-up / password reset (no login), and the signed-in user's account
  saasConfig: () => request<T.SaasConfig>('GET', '/saas/config'),
  checkSlug: (slug: string) => request<{ available: boolean; message?: string }>('POST', '/saas/check-slug', { slug }),
  signup: (b: { companyName: string; name: string; email: string; password: string; phone?: string; companyWebsite?: string; plan?: string; slug?: string; website?: string }) =>
    fetch(`${BASE_URL}/saas/signup`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })
      .then((r) => r.json()).catch(() => ({ success: false, message: 'Cannot reach the server. Check your connection.' })) as Promise<any>,
  forgotPassword: (email: string) => request<{ message: string }>('POST', '/saas/forgot-password', { email }),
  resetPassword: (token: string, password: string) => request<{ message: string; workspace: { slug: string; name: string } }>('POST', '/saas/reset-password', { token, password }),
  verifyEmail: (token: string) => request<{ message: string }>('POST', '/saas/verify-email', { token }),
  resendVerification: () => request<{ sent?: boolean; message?: string; alreadyVerified?: boolean }>('POST', '/account/resend-verification', {}),
  accountWorkspace: () => request<{ workspace: T.WorkspaceInfo; usage: { users: number; leads: number }; plans: T.SaasPlan[]; supportEmail: string; platformName: string; emailVerified: boolean; ownerEmail?: string }>('GET', '/account/workspace'),

  // settings
  settings: () => request<{ settings: T.Settings }>('GET', '/settings'),
  saveSettings: (patch: Partial<T.Settings> | Record<string, any>) => request<{ settings: T.Settings }>('PUT', '/settings', patch),
  moveStageLeads: (from: string, to: string) => request<{ moved: number }>('POST', '/settings/stages/move-leads', { from, to }),
  integrations: () => request<{ integrations: Record<string, boolean>; webhookUrl: string }>('GET', '/settings/integrations'),

  // AI customization: setup questions after sign-up + the "Customize with AI" assistant (admin only)
  onboarding: () => request<T.OnboardingQuestions>('GET', '/onboarding'),
  analyzeWebsite: (input?: string | T.AnalyzeWebsiteInput) =>
    request<{ success: boolean; suggestions: T.WebsiteSuggestions | null }>(
      'POST',
      '/onboarding/analyze-website',
      typeof input === 'string' ? { url: input } : (input ?? {}),
    ),
  onboardingPreview: (answers: T.OnboardingAnswers) => request<T.OnboardingPreview>('POST', '/onboarding/preview', { answers }),
  onboardingApply: (proposalId: string) => request<{ settings: T.Settings }>('POST', '/onboarding/apply', { proposalId }),
  onboardingSkip: () => request<{ settings: T.Settings }>('POST', '/onboarding/skip', {}),
  customizeChat: (message: string, history: { role: 'user' | 'assistant'; content: string }[]) =>
    request<{ reply: string; proposals: T.AiProposal[] }>('POST', '/ai/customize/chat', { message, history }),
  applyProposal: (id: string, confirmRemovals = false) => request<{ settings: T.Settings; changes: T.ConfigChange[] }>('POST', `/ai/customize/proposals/${id}/apply`, { confirmRemovals }),
  discardProposal: (id: string) => request('POST', `/ai/customize/proposals/${id}/discard`, {}),
  customizeHistory: () => request<{ history: T.AiChangeRecord[]; aiAvailable: boolean }>('GET', '/ai/customize/history'),
  customizeUndo: () => request<{ settings: T.Settings; undone: { id: string; changes: T.ConfigChange[] } }>('POST', '/ai/customize/undo', {}),

  // first-run setup wizard (no login yet)
  setupStatus: () => request<T.SetupStatus>('GET', '/setup/status'),
  setupTestDb: (uri: string, code: string) => request<T.ConnectorTestResult>('POST', '/setup/database/test', { uri, code }),
  setupDb: (uri: string, code: string) => request<T.SetupDbResult>('POST', '/setup/database', { uri, code }),
  setupAdmin: (b: T.SetupAdminInput) => request<T.SetupOwnerResult>('POST', '/setup/admin', b),

  // WhatsApp: one-click connection (Meta Embedded Signup through the platform's app)
  whatsappConnectStatus: () => request<T.WhatsAppConnectStatus>('GET', '/whatsapp-connect/status'),
  whatsappConnectEmbedded: (b: { code: string; wabaId: string; phoneNumberId: string }) => request<T.WhatsAppConnectStatus>('POST', '/whatsapp-connect/embedded', b),
  whatsappDisconnect: () => request<T.WhatsAppConnectStatus>('POST', '/whatsapp-connect/disconnect', {}),

  // Meta Ads / Lead Ads / Pixel: one-click connection (Facebook Login through the platform's app)
  metaConnectStatus: () => request<T.MetaConnectStatus>('GET', '/meta-connect/status'),
  metaConnectSession: (code: string) => request<T.MetaConnectSession>('POST', '/meta-connect/session', { code }),
  metaConnectDatasets: (session: string, adAccountId: string) => request<{ datasets: { id: string; name: string }[]; error: string }>('GET', `/meta-connect/datasets?session=${encodeURIComponent(session)}&adAccountId=${encodeURIComponent(adAccountId)}`),
  metaConnectFinish: (b: { session: string; adAccountId?: string; pageId?: string; leadAds?: boolean; useInstagram?: boolean; datasetId?: string; whatsappNumber?: string }) => request<T.MetaConnectStatus>('POST', '/meta-connect/finish', b),
  metaDisconnect: (part: 'ads' | 'leadAds' | 'capi' | 'all') => request<T.MetaConnectStatus>('POST', '/meta-connect/disconnect', { part }),
  metaEmbeddedConfig: () => request<{ appId: string; configId: string; graphVersion: string; scope: string; whatsappConnected: boolean; adsConnected: boolean; leadAdsConnected: boolean; capiConnected: boolean }>('GET', '/meta/embedded-config'),
  metaEmbeddedSignup: (b: { code: string; wabaId?: string; phoneNumberId?: string }) => request<{
    connected: boolean;
    whatsappConnected: boolean;
    adsConnected: boolean;
    needsAdsLogin?: boolean;
    needsSelection?: boolean;
    session?: string;
    user?: { id: string; name: string };
    adAccounts?: { id: string; accountId: string; name: string; currency: string; status: number; business: string }[];
    pages?: { id: string; name: string; instagram: { id: string; username: string } | null }[];
    whatsappNumber?: string;
    warnings?: string[];
  }>('POST', '/meta/embedded-signup', b),
  metaEmbeddedSignupFinish: (b: { session: string; adAccountId?: string; pageId?: string; whatsappNumber?: string }) => request<{ connected: boolean; adsConnected: boolean; warnings?: string[] }>('POST', '/meta/embedded-signup/finish', b),

  // connectors (admin): paste API keys / DB URL / office location here instead of editing .env
  connectors: () => request<{ groups: T.ConnectorGroup[]; meta: T.ConnectorsMeta }>('GET', '/connectors'),
  saveConnector: (id: string, values: Record<string, string>, clear: string[] = []) => request<T.ConnectorSaveResult>('PUT', `/connectors/${id}`, { values, clear }),
  testConnector: (id: string, values: Record<string, string>) => request<T.ConnectorTestResult>('POST', `/connectors/${id}/test`, { values }),
  resolveMapLocation: (input: string) => request<{ lat: number; lng: number; from: string }>('POST', '/connectors/maps/resolve', { input }),

  prompts: (keys?: string[]) => request<{ prompts: T.PromptInfo[] }>('GET', `/settings/prompts${keys ? `?keys=${keys.join(',')}` : ''}`),
  savePrompt: (key: string, text: string) => request<{ prompt: T.PromptInfo }>('PUT', `/settings/prompts/${key}`, { text }),
  resetPrompt: (key: string) => request<{ prompt: T.PromptInfo }>('POST', `/settings/prompts/${key}/reset`, {}),

  // users
  users: () => request<{ users: Pick<T.User, '_id' | 'username' | 'role'>[] }>('GET', '/users'),

  // leads
  queryLeads: (body: { view?: string; search?: string; filters?: T.LeadFilters; sort?: any; page?: number; limit?: number; includeStats?: boolean }) =>
    request<{ leads: T.Lead[]; total: number; page: number; pages: number; stats: T.LeadStats | null }>('POST', '/leads/query', body),
  leadOptions: () => request<{ cities: string[]; campaigns: string[]; tags: string[]; sources: string[]; products: string[] }>('GET', '/leads/options/values'),
  lead: (id: string) => request<{ lead: T.Lead }>('GET', `/leads/${id}`),
  createLead: (body: any) => request<{ lead: T.Lead }>('POST', '/leads', body),
  updateLead: (id: string, body: any) => request<{ lead: T.Lead }>('PUT', `/leads/${id}`, body),
  deleteLead: (id: string) => request('DELETE', `/leads/${id}`),
  setStage: (id: string, pipeline: string, lostReason?: string) => request<{ lead: T.Lead; effects: any }>('PUT', `/leads/${id}/stage`, { pipeline, lostReason }),
  assignLead: (id: string, assignedTo: string) => request<{ lead: T.Lead }>('PUT', `/leads/${id}/assign`, { assignedTo }),
  addRemark: (id: string, body: { remark: string; reminder?: string | null; pipeline?: string; lostReason?: string }) => request<{ lead: T.Lead }>('POST', `/leads/${id}/remarks`, body),
  deleteRemark: (id: string, rid: string) => request('DELETE', `/leads/${id}/remarks/${rid}`),
  timeline: (id: string) => request<{ timeline: T.ActivityItem[] }>('GET', `/leads/${id}/timeline`),
  bulkLeads: (body: any) => request<{ affected: number }>('POST', '/leads/bulk', body),
  importLeads: (rows: any[]) => request<{ created: number; duplicates: number; invalid: number; errors: { row: number; message: string }[] }>('POST', '/leads/import', { rows }),
  distribute: () => request<{ message: string; distributed: number }>('POST', '/leads/distribute', {}),
  sendLeadMessage: (id: string, body: { text?: string; template?: { name: string; language?: string; components?: any[] } }) => request('POST', `/leads/${id}/message`, body),
  leadAssistant: (id: string, question: string, history: T.AiMessage[]) => request<{ answer: string }>('POST', `/leads/${id}/assistant`, { question, history }),
  summarizeLead: (id: string) => request<{ summary: string }>('POST', `/leads/${id}/summarize`, {}),
  assignment: () => request<{ autoAssign: boolean; excludedUsers: string[]; reps: string[] }>('GET', '/assignment'),
  saveAssignment: (autoAssign: boolean, excludedUsers: string[]) => request('PUT', '/assignment', { autoAssign, excludedUsers }),

  // saved views
  views: () => request<{ views: T.SavedView[] }>('GET', '/views'),
  saveView: (body: any) => request<{ view: T.SavedView }>('POST', '/views', body),
  deleteView: (id: string) => request('DELETE', `/views/${id}`),

  // dashboard & reports
  dashboard: (filters?: { range?: string; startDate?: string; endDate?: string; counselor?: string; tab?: string }) => request<any>('POST', '/dashboard', filters ?? {}),
  dailyReport: (date?: string) => request<any>('GET', `/reports/daily${qs({ date })}`),
  monthlyReport: (month?: string) => request<any>('GET', `/reports/monthly${qs({ month })}`),
  dailyDrill: (rep: string, date?: string) => request<{ items: T.ActivityItem[] }>('GET', `/reports/daily/${encodeURIComponent(rep)}${qs({ date })}`),
  periodReport: (from?: string, to?: string) => request<any>('GET', `/reports/period${qs({ from, to })}`),
  targets: (month: string) => request<{ targets: any[] }>('GET', `/reports/targets${qs({ month })}`),
  saveTarget: (body: any) => request('PUT', '/reports/targets', body),
  aiCommentary: (from: string, to: string) => request<{ commentary: string }>('POST', '/reports/ai-commentary', { from, to }),
  aiPeriodReport: (mode: 'weekly' | 'monthly', from?: string, to?: string, generateAi = false) =>
    request<any>('POST', '/reports/ai-period', { mode, from, to, generateAi }),
  askStatistics: (question: string, from?: string, to?: string) => request<{ answer: string }>('POST', '/statistics/ask', { question, from, to }),

  // AI Strategist
  strategistOverview: (from?: string, to?: string) => request<any>('GET', `/strategist/overview${qs({ from, to })}`),
  strategistCrmData: (from?: string, to?: string) => request<any>('GET', `/strategist/crm-data${qs({ from, to })}`),
  strategistAsk: (question: string, businessProfile?: any) => request<{ answer: string }>('POST', '/strategist/ask', { question, businessProfile }),
  strategistGenerate: (businessProfile?: any, goals?: string[]) => request<any>('POST', '/strategist/strategy/generate', { businessProfile, goals }),

  // revenue
  revenueQuery: (body: any) => request<any>('POST', '/revenue/query', body),
  revenueSummary: (year?: number, month?: number) => request<any>('GET', `/revenue/summary${qs({ year, month: month || undefined })}`),
  saveDeal: (id: string, body: any) => request<{ lead: T.Lead }>('PUT', `/leads/${id}/deal`, body),
  payInstallment: (id: string, iid: string, body: any = {}) => request<{ lead: T.Lead }>('POST', `/leads/${id}/deal/installments/${iid}/pay`, body),
  unpayInstallment: (id: string, iid: string) => request<{ lead: T.Lead }>('POST', `/leads/${id}/deal/installments/${iid}/unpay`, {}),

  // staff
  staff: () => request<{ staff: T.User[] }>('GET', '/staff'),
  createStaff: (b: any) => request<{ user: T.User }>('POST', '/staff', b),
  updateStaff: (id: string, b: any) => request<{ user: T.User }>('PUT', `/staff/${id}`, b),
  deleteStaff: (id: string) => request('DELETE', `/staff/${id}`),
  changePassword: (currentPassword: string, newPassword: string) => request('POST', '/change-password', { currentPassword, newPassword }),

  // AI
  reviewConfig: () => request<{ config: T.ScheduleConfig; aiConfigured: boolean }>('GET', '/review/config'),
  saveReviewConfig: (c: any) => request('PUT', '/review/config', c),
  reviewDates: () => request<{ dates: { date: string; total: number; completed: number; needsImprovement: number }[] }>('GET', '/review/dates'),
  reviewSessions: (date?: string) => request<{ date: string; sessions: T.ReviewSession[] }>('GET', `/review/sessions${qs({ date })}`),
  reviewSession: (id: string) => request<{ session: T.ReviewSession }>('GET', `/review/sessions/${id}`),
  reviewStart: (rep?: string) => request<{ session?: T.ReviewSession; prepared?: number }>('POST', '/review/start', { rep }),
  reviewReply: (id: string, content: string) => request<{ session: T.ReviewSession; done: boolean }>('POST', `/review/sessions/${id}/reply`, { content }),
  reviewFinish: (id: string) => request<{ session: T.ReviewSession }>('POST', `/review/sessions/${id}/finish`, {}),
  reviewDelete: (id: string) => request('DELETE', `/review/sessions/${id}`),
  trainingConfig: () => request<{ config: T.ScheduleConfig; aiConfigured: boolean }>('GET', '/training/config'),
  saveTrainingConfig: (c: any) => request('PUT', '/training/config', c),
  trainingDates: () => request<{ dates: { date: string; total: number; completed: number; avgPercent: number | null }[] }>('GET', '/training/dates'),
  trainingSessions: (date?: string) => request<{ date: string; sessions: T.TrainingSession[] }>('GET', `/training/sessions${qs({ date })}`),
  trainingSession: (id: string) => request<{ session: T.TrainingSession }>('GET', `/training/sessions/${id}`),
  trainingHistory: (rep?: string) => request<{ rep: string; sessions: T.TrainingSession[]; leaderboard: { rep: string; sessions: number; percent: number }[] }>('GET', `/training/history${qs({ rep })}`),
  trainingStart: (topic?: string) => request<{ session: T.TrainingSession }>('POST', '/training/start', { topic }),
  trainingReply: (id: string, content: string) => request<{ session: T.TrainingSession; done: boolean }>('POST', `/training/sessions/${id}/reply`, { content }),
  trainingTrigger: () => request<{ notified: number }>('POST', '/training/trigger', {}),
  trainingAsk: (question: string, history: T.AiMessage[]) => request<{ answer: string }>('POST', '/training/assistant/ask', { question, history }),
  mentorCategories: () => request<{ categories: { id: string; label: string; query: string }[] }>('GET', '/ai/mentor/categories'),
  saveMentorCategories: (categories: any[]) => request('PUT', '/ai/mentor/categories', { categories }),
  mentorInsights: (category?: string, refresh?: boolean) => request<{ insights: { title: string; link: string; source: string; pubDate: string }[]; updatedAt?: string }>('GET', `/ai/mentor/insights${qs({ category, refresh: refresh ? 1 : undefined })}`),
  mentorPlan: (item: any) => request<{ plan: string }>('POST', '/ai/mentor/plan', item),
  mentorAsk: (question: string, history: T.AiMessage[]) => request<{ answer: string }>('POST', '/ai/mentor/ask', { question, history }),

  // Masterbot AI floating assistant
  masterChat: (body: { sessionId?: string; message: string; origin?: 'chat' | 'statistics' }) =>
    request<{ sessionId: string; answer: string; sources?: any[]; charts?: any[]; isReport?: boolean; reportTitle?: string; reportMeta?: any }>('POST', '/ai/chat', body),
  masterSuggestedQuestions: () =>
    request<{ questions: string[]; statisticsQuestions: string[]; reportQuestions: string[] }>('GET', '/ai/suggested-questions'),
  masterChatSessions: () => request<{ sessions: any[] }>('GET', '/ai/sessions'),
  masterChatSession: (id: string) => request<{ session: any }>('GET', `/ai/sessions/${id}`),
  deleteMasterChatSession: (id: string) => request('DELETE', `/ai/sessions/${id}`),
  clearMasterChatSessions: () => request('DELETE', '/ai/sessions'),

  // WhatsApp bulk
  bulkWaContacts: (b: any) => request<{ jobId: string; total: number; skippedExisting: number; invalid: number }>('POST', '/whatsapp/bulk/contacts', b),
  bulkWaLeads: (b: any) => request<{ jobId: string; total: number }>('POST', '/whatsapp/bulk/leads', b),
  bulkJob: (id: string) => request<{ job: { total: number; done: number; success: number; failed: number; skipped: number; errors: string[]; finished: boolean } }>('GET', `/whatsapp/bulk/jobs/${id}`),
  bulkCampaigns: () => request<{ campaigns: { name: string; awaitingReply: number; failed: number; leads: number; lastSent?: string }[] }>('GET', '/whatsapp/bulk/campaigns'),
};

// ─── Compatibility layer for the WhatsApp / Meta Ads / HR / Employees screens ─
export const apiService = {
  async fetchWhatsAppBusinessProfile(phoneNumberId?: string): Promise<{ success: boolean; phoneNumberId: string; profile: WaBusinessProfile }> {
    const qs = phoneNumberId ? `?phoneNumberId=${phoneNumberId}` : '';
    const res = await fetch(`${BASE_URL}/whatsapp/profile${qs}`, {
      method: 'GET',
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message || 'Failed to fetch WhatsApp business profile');
    return data;
  },

  async updateWhatsAppBusinessProfile(payload: {
    about?: string;
    address?: string;
    description?: string;
    email?: string;
    websites?: string[];
    vertical?: string;
    phoneNumberId?: string;
  }): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${BASE_URL}/whatsapp/profile`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message || 'Failed to update WhatsApp business profile');
    return data;
  },

  async fetchWhatsAppAccount(): Promise<{ success: boolean; account: WaAccountInfo }> {
    const res = await fetch(`${BASE_URL}/whatsapp/account`, {
      method: 'GET',
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message || 'Failed to fetch WhatsApp account info');
    return data;
  },

  async createWhatsAppTemplate(payload: {
    name: string;
    language: string;
    category: string;
    components: any[];
    parameterFormat?: string;
  }): Promise<{ success: boolean; message: string; template: any }> {
    const res = await fetch(`${BASE_URL}/whatsapp/templates`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data?.message || 'Failed to submit template to Meta');
      err.errors = data?.errors;
      err.metaError = data?.metaError;
      throw err;
    }
    return data;
  },

  async updateWhatsAppTemplate(id: string, payload: {
    category?: string;
    components: any[];
  }): Promise<{ success: boolean; message: string; template: any }> {
    const res = await fetch(`${BASE_URL}/whatsapp/templates/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data?.message || 'Failed to update template');
      err.errors = data?.errors;
      throw err;
    }
    return data;
  },

  async uploadWhatsAppMedia(file: File): Promise<{ success: boolean; handle: string; fileName: string; size: number }> {
    const formData = new FormData();
    formData.append('file', file);
    const token = localStorage.getItem('crm_token');

    const res = await fetch(`${BASE_URL}/whatsapp/templates/media/upload`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message || 'Failed to upload media to Meta');
    return data;
  },

  async fetchWhatsAppTemplateAnalytics(
    templateId: string,
    params?: { startDate?: string; endDate?: string }
  ): Promise<WaTemplateAnalyticsResponse> {
    const q = new URLSearchParams();
    if (params?.startDate) q.set('startDate', params.startDate);
    if (params?.endDate) q.set('endDate', params.endDate);
    const qs = q.toString() ? `?${q.toString()}` : '';

    const res = await fetch(`${BASE_URL}/whatsapp/templates/${templateId}/analytics${qs}`, {
      method: 'GET',
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message || 'Failed to fetch template analytics');
    return data;
  },

  async deleteWhatsAppTemplate(id: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${BASE_URL}/whatsapp/templates/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message || 'Failed to delete template');
    return data;
  },

  async fetchWhatsAppTemplates(params?: {
    search?: string;
    status?: string;
    category?: string;
    language?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }): Promise<WaTemplatesResponse> {
    const q = new URLSearchParams();
    if (params?.search) q.set('search', params.search);
    if (params?.status) q.set('status', params.status);
    if (params?.category) q.set('category', params.category);
    if (params?.language) q.set('language', params.language);
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    if (params?.sortBy) q.set('sortBy', params.sortBy);
    if (params?.sortOrder) q.set('sortOrder', params.sortOrder);

    const qs = q.toString() ? `?${q.toString()}` : '';
    const res = await fetch(`${BASE_URL}/whatsapp/templates${qs}`, {
      method: 'GET',
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message || 'Failed to fetch WhatsApp templates');
    return data;
  },

  async sendTestWhatsAppTemplate(
    id: string,
    to: string,
    parameters?: { body?: string[]; header?: string }
  ): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${BASE_URL}/whatsapp/templates/${id}/test`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ to, parameters }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message || 'Failed to send test message');
    return data;
  },

  async syncWhatsAppTemplates(): Promise<WaTemplateSyncResponse> {
    const res = await fetch(`${BASE_URL}/whatsapp/templates/sync`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.metaError?.error_user_msg || data?.metaError?.message || data?.message || 'Failed to sync templates from Meta';
      throw new Error(msg);
    }
    return data;
  },

  async fetchWhatsAppBillingSummary(startDate?: string, endDate?: string, phoneNumberId?: string): Promise<WhatsAppBillingSummaryResponse> {
    const params = new URLSearchParams();
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    if (phoneNumberId && phoneNumberId !== 'all') params.set('phoneNumberId', phoneNumberId);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const response = await fetch(`${BASE_URL}/whatsapp/billing/summary${qs}`, {
      method: 'GET',
      headers: getHeaders(),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.message || 'Failed to fetch WhatsApp billing summary');
    return data;
  },

  async hrCreateEmployee(payload: any): Promise<any> {
    const response = await fetch(`${BASE_URL}/hr/employees`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.message || 'Failed to create employee');
    return data.employee;
  },

  async hrDeleteDocument(id: string, docId: string): Promise<void> {
    const response = await fetch(`${BASE_URL}/hr/employees/${id}/documents/${docId}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.message || 'Failed to delete document');
  },

  // Fetch a protected file (photo/document) as an object URL for viewing/downloading.
  async hrDeleteEmployee(id: string): Promise<void> {
    const response = await fetch(`${BASE_URL}/hr/employees/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.message || 'Failed to delete employee');
  },

  async hrFetchFile(path: string): Promise<string> {
    const token = localStorage.getItem('crm_token');
    const response = await fetch(`${BASE_URL}${path}`, {
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    if (!response.ok) throw new Error('Failed to fetch file');
    const blob = await response.blob();
    return URL.createObjectURL(blob);
  },

  // ── Review Meeting (read-only view over the daily manager check-in data) ──
  async hrGetEmployee(id: string): Promise<any> {
    const response = await fetch(`${BASE_URL}/hr/employees/${id}`, { headers: getHeaders() });
    if (!response.ok) throw new Error('Failed to load employee');
    const data = await response.json();
    return data.employee;
  },

  async hrListEmployees(q = ''): Promise<any[]> {
    const url = q ? `${BASE_URL}/hr/employees?q=${encodeURIComponent(q)}` : `${BASE_URL}/hr/employees`;
    const response = await fetch(url, { headers: getHeaders() });
    if (!response.ok) throw new Error('Failed to load employees');
    const data = await response.json();
    return Array.isArray(data.employees) ? data.employees : [];
  },

  async hrUpdateEmployee(id: string, payload: any): Promise<any> {
    const response = await fetch(`${BASE_URL}/hr/employees/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.message || 'Failed to update employee');
    return data.employee;
  },

  async hrUploadDocument(id: string, file: File, docType: string, label = ''): Promise<any> {
    const token = localStorage.getItem('crm_token');
    const fd = new FormData();
    fd.append('document', file);
    fd.append('docType', docType);
    if (label) fd.append('label', label);
    const response = await fetch(`${BASE_URL}/hr/employees/${id}/documents`, {
      method: 'POST',
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: fd,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.message || 'Failed to upload document');
    return data.document;
  },

  async hrUploadPhoto(id: string, file: File): Promise<any> {
    const token = localStorage.getItem('crm_token');
    const fd = new FormData();
    fd.append('photo', file);
    const response = await fetch(`${BASE_URL}/hr/employees/${id}/photo`, {
      method: 'POST',
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: fd,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.message || 'Failed to upload photo');
    return data.photo;
  },

  async addHoliday(date: string, name: string): Promise<void> {
    const response = await fetch(`${BASE_URL}/attendance/holidays`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ date, name }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.message || 'Failed to save holiday');
  },

  async deleteAttendanceDay(id: string, date: string): Promise<void> {
    const response = await fetch(`${BASE_URL}/attendance/employee/${encodeURIComponent(id)}/day/${encodeURIComponent(date)}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.message || 'Failed to delete attendance');
  },

  async deleteHoliday(date: string): Promise<void> {
    const response = await fetch(`${BASE_URL}/attendance/holidays/${encodeURIComponent(date)}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.message || 'Failed to delete holiday');
  },

  async downloadAttendanceReport(id: string, month: string): Promise<{ blob: Blob; filename: string }> {
    const response = await fetch(`${BASE_URL}/attendance/employee/${encodeURIComponent(id)}/report.pdf?month=${encodeURIComponent(month)}`, {
      headers: getHeaders(),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || 'Failed to download attendance report');
    }
    const disposition = response.headers.get('Content-Disposition') || '';
    const filename = /filename="?([^";]+)"?/i.exec(disposition)?.[1] || `attendance-${month}.pdf`;
    return { blob: await response.blob(), filename };
  },

  async getAttendanceOverview(month: string): Promise<{ success: boolean; employees: any[]; message?: string }> {
    const response = await fetch(`${BASE_URL}/attendance/overview?month=${encodeURIComponent(month)}`, {
      headers: getHeaders(),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.message || 'Failed to load employee attendance');
    return data;
  },

  async getEmployeeAttendance(id: string, month: string): Promise<any> {
    const response = await fetch(`${BASE_URL}/attendance/employee/${encodeURIComponent(id)}?month=${encodeURIComponent(month)}`, {
      headers: getHeaders(),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.message || 'Failed to load employee attendance');
    return data;
  },

  async getHolidays(year: string): Promise<{ success: boolean; holidays: { date: string; name: string }[]; message?: string }> {
    const response = await fetch(`${BASE_URL}/attendance/holidays?year=${encodeURIComponent(year)}`, {
      headers: getHeaders(),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.message || 'Failed to load holidays');
    return data;
  },

  async saveAttendanceDay(id: string, day: { date: string; status: string; loginTime: string; logoutTime: string }): Promise<void> {
    const response = await fetch(`${BASE_URL}/attendance/employee/${encodeURIComponent(id)}/day`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(day),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.message || 'Failed to save attendance');
  },

  // Meta Ads Manager (admin only) — thin wrapper over the /ctwa/* routes.
  async ctwa<R = any>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: any): Promise<R> {
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    const headers: Record<string, string> = { ...getHeaders() };
    if (isForm) delete headers['Content-Type'];
    const response = await fetch(`${BASE_URL}/ctwa${path}`, { method, headers, body: body === undefined ? undefined : isForm ? body : JSON.stringify(body) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data?.success === false) throw new Error(data?.message || 'Meta Ads request failed');
    return data;
  },

  // Staff roster (Employees screen)
  async getStaff() {
    const res = await fetch(`${BASE_URL}/staff`, { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) throw new Error(data.message || 'Failed to load staff');
    return data;
  },
  async updateStaff(id: string, payload: any) {
    const res = await fetch(`${BASE_URL}/staff/${id}`, { method: 'PUT', headers: getHeaders(), body: JSON.stringify(payload) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) throw new Error(data.message || 'Failed to update staff');
    return data;
  },
};
