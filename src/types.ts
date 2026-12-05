// ─── Core domain types ───────────────────────────────────────────────────────
export type Role = 'admin' | 'user' | 'hr' | 'employee';

export interface User {
  _id: string;
  username: string;
  useremail: string;
  userNumber?: string;
  role: Role;
  active?: boolean;
  shiftStart?: string;
  shiftEnd?: string;
  attendanceEnabled?: boolean;
  reviewEnabled?: boolean;
  trainingEnabled?: boolean;
}

export type StageType = 'open' | 'won' | 'lost' | 'junk';
export interface Stage { key: string; label: string; color: string; type: StageType; metaEvent: string; notify: boolean }
export interface Temperature { key: string; label: string; color: string }

export type FieldType = 'text' | 'textarea' | 'number' | 'currency' | 'date' | 'select' | 'multiselect' | 'checkbox' | 'email' | 'phone' | 'url';
export interface CustomField {
  key: string; label: string; type: FieldType; options: string[];
  required: boolean; showInList: boolean; filterable: boolean; section?: string; helpText?: string;
}

export interface ScheduleConfig { enabled: boolean; time: string; days: number[]; maxTurns?: number; topics?: string[]; questionCount?: number }

// ─── SaaS workspace (tenant) ─────────────────────────────────────────────────
export type WorkspaceFeature = 'ai' | 'whatsapp' | 'metaAds' | 'hr' | 'attendance' | 'studio';
export interface WorkspaceInfo {
  id: string; slug: string; name: string; legacy: boolean;
  plan: { key: string; name: string; price: number; currency: string } | null;
  features: Record<WorkspaceFeature, boolean>;
  limits: { maxUsers: number; maxLeads: number };
  access: { status: 'active' | 'trial' | 'expired'; trialEndsAt: string | null; paidUntil: string | null; daysLeft: number | null };
}
export interface SaasPlan {
  key: string; name: string; description: string; price: number; currency: string; interval: 'month' | 'year';
  maxUsers: number; maxLeads: number; features: Record<WorkspaceFeature, boolean>;
}
export interface SaasConfig {
  platformName: string; supportEmail: string; signupEnabled: boolean; requireEmailVerification: boolean;
  trialDays: number; defaultPlan: string; plans: SaasPlan[];
}

export interface Settings {
  workspace?: WorkspaceInfo | null;
  brand: { name: string; tagline: string; industry: string; logoUrl: string; primaryColor: string; currency: string; currencySymbol: string };
  labels: { lead: string; leads: string; product: string; purchased: string; rep: string };
  stages: Stage[];
  temperatures: Temperature[];
  sources: string[];
  products: string[];
  lostReasons: string[];
  customFields: CustomField[];
  assignment: { autoAssign: boolean; excludedUsers: string[] };
  notifications: { notifyAssigneeInApp?: boolean; newLeadTemplate?: { name: string; language: string }; stageTemplate?: { name: string; language: string }; staffTemplate?: { name: string; language: string } };
  ai: { autoScore?: boolean; reviewMeeting: ScheduleConfig; salesTraining: ScheduleConfig };
  revenue: { enabled: boolean; defaultInstallments: number };
  /** Workspace timezone (IANA), set by the server's TIMEZONE setting. */
  timezone?: string;
  /** completed=false → the admin still has to answer the setup questions (new sign-ups only). */
  onboarding?: { completed: boolean; skipped?: boolean };
  /** Custom record modules (Patients, Properties, Site visits…): each has its own sidebar menu "mod:<key>". */
  modules?: CustomModule[];
  /** Sidebar order / names / visibility. Menus that are not listed keep their default place. */
  navigation?: { items: NavConfigItem[] };
  /** Published AI Studio pages ("ext:<id>" menus) and the host they are served from. */
  extensions?: { jobId: string; pages: StudioPage[]; baseUrl: string };
}

// ── Custom modules, sidebar menus, AI Studio ────────────────────────────────
export interface CustomModule {
  key: string; label: string; singular: string; description: string; icon: string;
  roles: Role[]; titleField: string; fields: CustomField[];
}
export interface NavConfigItem { id: string; label: string; visible: boolean }
export interface ModuleRecord { _id: string; data: Record<string, any>; title: string; createdBy: string; updatedBy: string; createdAt: string; updatedAt: string }
export interface StudioPage { id: string; title: string; icon: string }
export type StudioJobStatus = 'queued' | 'running' | 'built' | 'failed' | 'cancelled';
export interface StudioJob {
  id: string; request: string; requestedBy: string; status: StudioJobStatus; summary: string; pages: StudioPage[]; files: string[];
  costUsd: number; error: string; baseJobId: string | null; createdAt: string; claimedAt: string | null; finishedAt: string | null;
  log?: { at: string; text: string }[];
}
export interface StudioStatus { configured: boolean; publicUrl: string; dailyLimit: number; published: { jobId: string; pages: StudioPage[] }; jobs: StudioJob[] }

// ── AI customization (onboarding questions + "Customize with AI") ───────────
export interface ConfigChange { kind: 'add' | 'remove' | 'change'; area: string; text: string }
export interface EditableSetup {
  industry: string;
  labels: Settings['labels'];
  stages: { key: string; label: string; type: StageType; color: string }[];
  customFields: { key: string; label: string; type: FieldType; options: string[]; required: boolean; showInList: boolean; section: string; helpText: string }[];
  sources: string[]; products: string[]; lostReasons: string[];
  modules?: { key: string; label: string; singular: string; icon: string; roles: Role[]; description: string; titleField: string; fields: EditableSetup['customFields'] }[];
  navigation?: NavConfigItem[];
}
export interface OnboardingAnswers {
  industry: string; industryOther: string; businessType: string; offering: string; sources: string[];
  salesProcess: string; mustCapture: string; teamSize: string; currency: string;
}
export interface OnboardingQuestions {
  industries: { key: string; label: string; description: string; sources: string[]; modules: string[] }[];
  businessTypes: { key: string; label: string }[];
  teamSizes: string[];
  currencies: string[];
  completed: boolean;
  aiAvailable: boolean;
  answers: OnboardingAnswers | null;
  company: string;
  currency: string;
}
export interface OnboardingPreview { proposalId: string; source: 'ai' | 'template'; summary: string; notice: string; preview: EditableSetup }
export interface AiProposal { id: string; explanation: string; changes: ConfigChange[]; removals: boolean; status: 'pending' | 'applied' | 'discarded'; createdAt: string }
export interface AiChangeRecord { id: string; by: string; reason: string; changes: ConfigChange[]; createdAt: string; undoneAt: string | null; undoneBy: string }

export interface Remark { _id?: string; remark: string; by?: string; timestamp: string }
export interface Installment { _id?: string; number?: number; dueDate: string | null; amount: number; status: 'Pending' | 'Paid'; paidAt?: string | null; method?: string; reference?: string }
export interface Deal { value: number; currency?: string; installments: Installment[]; billedAt?: string | null; notes?: string }

export interface Lead {
  _id: string;
  name: string;
  phone: string;
  email?: string;
  company?: string;
  designation?: string;
  city?: string;
  location?: string;
  source?: string;
  product?: string;
  campaign?: string;
  tags?: string[];
  customFields?: Record<string, any>;
  assignedTo?: string;
  pipeline: string;
  temperature?: string;
  pipelineChangedAt?: string;
  lostReason?: string;
  wonAt?: string | null;
  remarks?: Remark[];
  remarkCount?: number;
  reminder?: string | null;
  reminderNote?: string;
  conversations?: { userMsg?: string; botReply?: string; direction: 'in' | 'out'; timestamp: string }[];
  deal?: Deal;
  ctwa?: { adId?: string | null; headline?: string | null; clickedAt?: string | null };
  aiSummary?: string;
  lastInteracted?: string;
  createdAt: string;
  updatedAt?: string;
  createdBy?: string;
}

export interface Condition { field: string; op: string; value?: any; value2?: any }
export interface LeadFilters {
  stages?: string[]; temperatures?: string[]; sources?: string[]; products?: string[]; assignees?: string[]; cities?: string[]; campaigns?: string[]; tags?: string[];
  createdFrom?: string; createdTo?: string; reminderFrom?: string; reminderTo?: string;
  hasReminder?: boolean; reminderOverdue?: boolean; noRemarks?: boolean; unassigned?: boolean; staleDays?: number;
  logic?: 'and' | 'or'; conditions?: Condition[];
}
export interface SavedView { _id: string; name: string; owner: string; shared: boolean; filters: LeadFilters; sort?: { field: string; dir: 'asc' | 'desc' } | null }
export interface LeadStats { total: number; byStage: Record<string, number>; byTemperature: Record<string, number>; overdueReminders: number }

export interface ActivityItem { _id: string; user: string; type: string; from?: string; to?: string; note?: string; at: string; leadName?: string; leadPhone?: string }

export interface AiMessage { role: 'assistant' | 'user' | 'system'; content: string; at?: string }
export interface ReviewSession {
  _id: string; date: string; rep: string; status: 'pending' | 'in_progress' | 'completed' | 'no_response'; messages: AiMessage[];
  briefing?: string; report?: { verdict: string; summary: string; commitments: string[]; risks: string[]; coaching: string };
}
export interface TrainingSession {
  _id: string; date: string; rep: string; topic: string; status: 'in_progress' | 'completed'; messages: AiMessage[];
  questionsAsked: number; score: number | null; maxScore: number | null;
}
export interface PromptInfo { key: string; title: string; description: string; variables: string[]; text: string; defaultText: string; isCustom: boolean }

// ─── WhatsApp / Meta types (used by the WhatsApp Manager screens) ───────────
export interface WhatsAppBillingSummaryResponse {
  success: boolean;
  dateRange: { startDate: string; endDate: string };
  account: { name: string; currency: string; selectedPhone?: string | null };
  phoneNumbers?: { id: string; display_phone_number: string; verified_name?: string }[];
  totals: { cost: number; volume: number; billableVolume: number; avgCostPerBillable: number };
  byCategory: { category: string; pricingType: string; volume: number; cost: number }[];
  daily: { date: string; volume: number; cost: number }[];
}

export interface WhatsAppTemplateUsageRow {
  id: string;
  name: string;
  language: string;
  category: string;
  status: string;
  sent: number;
  delivered: number;
  read: number;
  cost: number;
}

export interface WhatsAppTemplateUsageResponse {
  success: boolean;
  dateRange: { startDate: string; endDate: string };
  analyticsError: string;
  rows: WhatsAppTemplateUsageRow[];
}

// ─── WhatsApp Manager & Template Types ────────────────────────────────────────

export interface WaTemplateButton {
  type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE' | 'FLOW' | 'CATALOG';
  text: string;
  url?: string;
  phone_number?: string;
  example?: string[];
}

export interface WaTemplateComponent {
  type: 'HEADER' | 'BODY' | 'FOOTER' | 'BUTTONS';
  format?: 'TEXT' | 'IMAGE' | 'DOCUMENT' | 'VIDEO' | 'LOCATION';
  text?: string;
  example?: any;
  buttons?: WaTemplateButton[];
}

export interface WaTemplateStatusHistory {
  status: string;
  reason?: string | null;
  at: string;
}

export interface WaTemplate {
  _id: string;
  tenantId: string;
  metaId?: string;
  name: string;
  language: string;
  category: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
  parameterFormat?: 'POSITIONAL' | 'NAMED';
  components: WaTemplateComponent[];
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'PAUSED' | 'DISABLED' | 'IN_APPEAL' | 'DELETED';
  qualityScore?: string;
  rejectedReason?: string | null;
  source: 'crm' | 'meta';
  createdBy?: string;
  statusHistory?: WaTemplateStatusHistory[];
  lastSyncedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WaTemplatesResponse {
  success: boolean;
  templates: WaTemplate[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  stats: {
    total: number;
    approved: number;
    pending: number;
    rejected: number;
    paused: number;
    disabled: number;
  };
  message?: string;
}

export interface WaTemplateSyncResponse {
  success: boolean;
  message: string;
  data?: {
    success: boolean;
    totalMeta: number;
    added: number;
    updated: number;
    lastSyncedAt: string;
  };
}

export interface WaPhoneNumber {
  id: string;
  display_phone_number: string;
  verified_name: string;
  quality_rating: 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN';
  messaging_limit_tier: string;
  status: string;
  name_status?: string;
  code_verification_status?: string;
  throughput?: {
    level: string;
  };
}

export interface WaAccountInfo {
  id: string;
  name: string;
  currency?: string;
  timezoneId?: string;
  namespace?: string | null;
  phoneNumbers: WaPhoneNumber[];
}

export interface WaBusinessProfile {
  about?: string;
  address?: string;
  description?: string;
  email?: string;
  profile_picture_url?: string;
  websites?: string[];
  vertical?: string;
}

export interface WaTemplateDailyPoint {
  date: string;
  timestamp: number;
  sent: number;
  delivered: number;
  read: number;
  cost: number;
  replied: number;
  undelivered: number;
}

export interface WaTemplateAnalytics {
  amountSpent: number;
  costPerDelivered: number;
  sent: number;
  delivered: number;
  read: number;
  replied: number;
  undelivered: number;
  currency: string;
  dailyPoints: WaTemplateDailyPoint[];
}

export interface WaTemplateAnalyticsResponse {
  success: boolean;
  template: WaTemplate;
  dateRange: {
    startDate: string;
    endDate: string;
  };
  analytics: WaTemplateAnalytics;
  analyticsError?: string;
}

// ─── Connectors (Settings → Connectors) ──────────────────────────────────────
export type ConnectorStatus = 'connected' | 'partial' | 'empty' | 'disabled' | 'ready';
export interface ConnectorField {
  key: string; label: string; type: 'text' | 'secret' | 'url' | 'number' | 'boolean' | 'select' | 'weekdays';
  secret: boolean; required: boolean; advanced: boolean; restart: boolean; restartPending: boolean;
  generate: '' | 'token' | 'hex'; help: string; placeholder: string;
  isSet: boolean; source: 'crm' | 'env' | 'none' | 'platform';
  /** Current value for non-secret fields. Always '' for secrets — they are never sent to the browser. */
  value: string;
  /** Masked preview of a saved secret, e.g. ••••••••a1b2 */
  masked: string;
  updatedAt: string | null; updatedBy: string | null;
}
export interface ConnectorGroup {
  id: string; title: string; description: string; icon: string; docsUrl: string;
  bootstrap: boolean; testable: boolean; webhook: boolean; leadApi: boolean; maps: boolean;
  status: ConnectorStatus; decryptError: boolean; fields: ConnectorField[];
}
export interface ConnectorsMeta {
  envFile: { enabled: boolean; path: string; exists: boolean };
  encryption: 'CONNECTORS_ENC_KEY' | 'JWT_SECRET';
  publicUrl: string; webhookUrl: string; leadApiUrl: string; restartPending: string[];
  workspace?: string | null; // SaaS workspace slug
  workspaceWebhookUrl?: string; // {platform}/t/<workspace>/webhooks/meta (alternative to the shared webhookUrl)
  whatsappMode?: string;        // "embedded" when WhatsApp was connected in one click
}
export interface WhatsAppConnectStatus {
  connected: boolean; mode: '' | 'embedded' | 'manual'; phoneNumberId: string; wabaId: string; problem: string;
  phone: { display_phone_number?: string; verified_name?: string; quality_rating?: string; code_verification_status?: string } | null;
  embedded: { available: boolean; appId: string; configId: string; graphVersion: string };
  webhook: { url: string; workspaceUrl: string; verifyToken: string };
  needsAppSecret: boolean; warnings?: string[];
}
export interface ConnectorSaveResult {
  group: ConnectorGroup; meta: ConnectorsMeta; restartRequired: boolean;
  envFile: { written: boolean; unchanged: boolean; disabled: boolean; error: string | null };
}
export interface ConnectorTestResult { ok: boolean; message: string; warnings: string[] }

// ─── First-run setup wizard ──────────────────────────────────────────────────
export interface SetupStatus { phase: string; ready: boolean; needsDatabase?: boolean; needsAdmin?: boolean; codeRequired?: boolean; canWriteEnv?: boolean }
export interface SetupDbResult { phase: 'needs-admin' | 'ready'; existingWorkspace: boolean; generated: string[]; warnings: string[] }
export interface MetaConnectStatus {
  available: boolean; appId: string; configId: string; scope: string; graphVersion: string; metaAdsInPlan: boolean;
  connectedWith: { user?: string; at?: string; adAccount?: string; currency?: string; page?: string; instagram?: string } | null;
  ads: { connected: boolean; adAccountId: string; pageId: string; whatsappNumber: string; instagramId: string };
  leadAds: { connected: boolean; pageId: string };
  capi: { connected: boolean; datasetId: string };
  message?: string;
}
export interface MetaConnectSession {
  session: string; user: { id: string; name: string }; warnings: string[];
  adAccounts: { id: string; accountId: string; name: string; currency: string; status: number; business: string }[];
  pages: { id: string; name: string; instagram: { id: string; username: string } | null }[];
}
export interface SetupOwnerResult { platformToken: string; admin: { email: string; name: string; role: string } }
export interface SetupAdminInput { code: string; companyName: string; username: string; email: string; phone: string; password: string }
