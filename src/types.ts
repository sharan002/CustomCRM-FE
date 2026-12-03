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

export interface Settings {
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
}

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
