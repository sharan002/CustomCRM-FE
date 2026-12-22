import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './lib/api';
import { applyBrand } from './lib/theme';
import { AppProvider, useApp } from './context/AppContext';
import { Icons } from './components/Icons';
import { Loading, Overlays, Avatar, Toggle, toast } from './components/ui';
import { LeadFormModal } from './components/LeadFormModal';
import { MasterChatPanel } from './components/MasterChatPanel';
import { initials } from './lib/format';
import { Login } from './views/Login';
import { PlanView, WorkspaceBanners, TrialEnded } from './views/PlanView';
import type { Role, Settings, SetupStatus, User, WorkspaceFeature } from './types';

// Every screen is code-split so the first load stays small.
const L = <T extends Record<string, any>>(load: () => Promise<T>, name: keyof T | 'default' = 'default') =>
  lazy(() => load().then((m) => ({ default: (name === 'default' ? m.default : m[name as string]) as React.ComponentType<any> })));

const Dashboard = L(() => import('./views/Dashboard'), 'Dashboard');
const LeadsView = L(() => import('./views/LeadsView'), 'LeadsView');
const RevenueView = L(() => import('./views/RevenueView'), 'RevenueView');
const NotesView = L(() => import('./views/NotesView'));
const DailyReportView = L(() => import('./views/DailyReportView'), 'DailyReportView');
const StatisticsView = L(() => import('./views/StatisticsView'), 'StatisticsView');
const AiMentorView = L(() => import('./views/AiMentorView'), 'AiMentorView');
const AiStrategistView = L(() => import('./views/AiStrategistView'), 'AiStrategistView');
const SalesTrainingView = L(() => import('./views/SalesTrainingView'), 'SalesTrainingView');
const EmployeesView = L(() => import('./views/EmployeesView'));
const HrManagementView = L(() => import('./views/HrManagementView'), 'HrManagementView');
const HrPortalView = L(() => import('./views/HrPortalView'));
const ReviewMeetingView = L(() => import('./views/ReviewMeetingView'), 'ReviewMeetingView');
const TeamChatView = L(() => import('./views/TeamChatView'));
const WhatsAppManagerView = L(() => import('./views/whatsapp/WhatsAppManagerView'), 'WhatsAppManagerView');
const MetaAdsView = L(() => import('./views/MetaAdsView'));
const SettingsView = L(() => import('./views/SettingsView'), 'SettingsView');
const DeveloperView = L(() => import('./views/DeveloperView'), 'DeveloperView');
const ConnectorsView = L(() => import('./views/ConnectorsView'), 'ConnectorsView');
const SetupWizard = L(() => import('./views/SetupWizard'));
const Onboarding = L(() => import('./views/Onboarding'), 'Onboarding');
// SaaS: public sign-up / password pages and the platform admin panel (#/admin)
const Signup = L(() => import('./views/auth/Signup'), 'Signup');
const ForgotPassword = L(() => import('./views/auth/PasswordPages'), 'ForgotPassword');
const ResetPassword = L(() => import('./views/auth/PasswordPages'), 'ResetPassword');
const VerifyEmail = L(() => import('./views/auth/PasswordPages'), 'VerifyEmail');
const AdminApp = L(() => import('./admin/AdminApp'));

type NavItem = { id: string; label: string; icon: keyof typeof Icons; iconColor?: string; roles: Role[]; feature?: WorkspaceFeature };

export interface Navigate { (view: string, params?: any): void }
export const NavContext = React.createContext<{ go: Navigate; params: any }>({ go: () => {}, params: null });

const parseHash = () => (window.location.hash.replace(/^#\/?/, '').split('?')[0] || '');
const Fallback = () => <div className="flex h-full items-center justify-center"><Loading label="Starting…" /></div>;
// Screens reachable without a CRM session
const PUBLIC_ROUTES = new Set(['signup', 'forgot-password', 'reset-password', 'verify-email']);

const App: React.FC = () => {
  const [route, setRouteTop] = useState(parseHash());
  useEffect(() => { const h = () => setRouteTop(parseHash()); window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h); }, []);
  // The platform admin panel is a separate app with its own sign-in.
  if (route === 'admin' || route.startsWith('admin/')) return <Suspense fallback={<Fallback />}><AdminApp /><Overlays /></Suspense>;
  return <CrmApp route={route} />;
};

const CrmApp: React.FC<{ route: string }> = ({ route }) => {
  const [booting, setBooting] = useState(!!localStorage.getItem('crm_token'));
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [impersonatedBy, setImpersonatedBy] = useState<string | null>(null);
  const [notice, setNotice] = useState('');      // shown on the sign-in screen after a forced sign-out
  const [expired, setExpired] = useState(false); // the workspace's trial has ended
  // First-run wizard: null = still asking the server, 'ready' = normal sign-in, object = setup still to do.
  const [setup, setSetup] = useState<SetupStatus | 'ready' | null>(null);

  const logout = useCallback(() => {
    localStorage.removeItem('crm_token');
    setUser(null); setSettings(null); setBooting(false); setExpired(false); setImpersonatedBy(null);
    window.location.hash = '';
  }, []);

  const signedIn = useCallback((token: string, u: User, s: Settings) => {
    localStorage.setItem('crm_token', token);
    setNotice(''); setUser(u); setSettings(s); applyBrand(s.brand.primaryColor);
    setExpired(s.workspace?.access?.status === 'expired');
    if (PUBLIC_ROUTES.has(parseHash()) && parseHash() !== 'verify-email') window.location.hash = '/dashboard';
  }, []);

  useEffect(() => {
    if (!localStorage.getItem('crm_token')) return;
    api.me().then((r) => {
      setUser(r.user); setSettings(r.settings); setImpersonatedBy(r.impersonatedBy || null); applyBrand(r.settings.brand.primaryColor);
      setExpired(r.settings.workspace?.access?.status === 'expired');
    }).catch(() => localStorage.removeItem('crm_token')).finally(() => setBooting(false));
  }, []);

  // Workspace-level events from any API call: suspended by the platform → signed out; trial ended → locked screen.
  useEffect(() => {
    const onSuspended = (e: any) => { logout(); setNotice(e.detail || 'This workspace has been suspended.'); };
    const onBilling = () => setExpired(true);
    window.addEventListener('crm:suspended', onSuspended);
    window.addEventListener('crm:billing', onBilling);
    return () => { window.removeEventListener('crm:suspended', onSuspended); window.removeEventListener('crm:billing', onBilling); };
  }, [logout]);

  useEffect(() => {
    if (booting || user || setup !== null) return;
    api.setupStatus().then((s) => setSetup(s.ready ? 'ready' : s)).catch(() => setSetup('ready')); // unreachable server → the normal login explains it
  }, [booting, user, setup]);

  useEffect(() => {
    const h = () => logout();
    window.addEventListener('crm:unauthorized', h);
    return () => window.removeEventListener('crm:unauthorized', h);
  }, [logout]);

  if (booting) return <Fallback />;
  if (route === 'verify-email') return <Suspense fallback={<Fallback />}><VerifyEmail signedIn={!!user} /><Overlays /></Suspense>;
  if (!user || !settings) {
    if (setup === null) return <Fallback />;
    if (setup !== 'ready') {
      return (
        <>
          <Suspense fallback={<div className="flex h-full items-center justify-center"><Loading label="Starting…" /></div>}>
            <SetupWizard status={setup} onReady={() => setSetup('ready')} />
          </Suspense>
          <Overlays />
        </>
      );
    }
    const page = route === 'signup' ? <Signup onLogin={signedIn} />
      : route === 'forgot-password' ? <ForgotPassword />
      : route === 'reset-password' ? <ResetPassword />
      : <Login onLogin={signedIn} notice={notice} />;
    return (<><Suspense fallback={<Fallback />}>{page}</Suspense><Overlays /></>);
  }
  if (expired) return (<><TrialEnded workspaceName={settings.workspace?.name || settings.brand.name} isAdmin={user.role === 'admin'} onLogout={logout} /><Overlays /></>);
  return (
    <AppProvider user={user} settings={settings} onLogout={logout}>
      <Shell user={user} onLogout={logout} impersonatedBy={impersonatedBy} />
      <Overlays />
    </AppProvider>
  );
};

const Shell: React.FC<{ user: User; onLogout: () => void; impersonatedBy?: string | null }> = ({ user, onLogout, impersonatedBy }) => {
  // settings are read through context so edits in Settings re-render the nav immediately
  const { settings, refreshSettings } = useApp();
  const [route, setRoute] = useState<{ view: string; params: any }>({ view: parseHash(), params: null });
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [appsOpen, setAppsOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [autoAssignBusy, setAutoAssignBusy] = useState(false);
  const [dark, setDark] = useState(() => localStorage.getItem('crm_dark') === '1');
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  const todayLabel = useMemo(() => new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), []);

  const toggleAutoAssign = async () => {
    if (autoAssignBusy) return;
    setAutoAssignBusy(true);
    try {
      const next = !settings.assignment?.autoAssign;
      await api.saveAssignment(next, settings.assignment?.excludedUsers || []);
      await refreshSettings();
      toast.success(`Auto-Assign ${next ? 'enabled' : 'disabled'}`);
    } catch (e: any) { toast.error(e.message || 'Failed to update Auto-Assign'); }
    finally { setAutoAssignBusy(false); }
  };

  const toggleDark = () => {
    setDark((d) => {
      const next = !d;
      localStorage.setItem('crm_dark', next ? '1' : '0');
      return next;
    });
  };
  // SaaS plan: modules outside the workspace's plan are hidden (the API refuses them too)
  const features = settings.workspace?.features;
  const featureOn = useCallback((n: NavItem) => !n.feature || !features || features[n.feature] !== false, [features]);

  const nav: NavItem[] = useMemo(() => {
    const base: NavItem[] = [
      { id: 'dashboard', label: 'Dashboard', icon: 'LayoutGrid', iconColor: 'text-indigo-500', roles: ['admin', 'user'] },
      { id: 'leads', label: settings.labels.leads, icon: 'User', iconColor: 'text-blue-600', roles: ['admin', 'user'] },
      { id: 'purchased', label: settings.labels.purchased, icon: 'ShieldCheck', iconColor: 'text-violet-600', roles: ['admin', 'user'] },
      { id: 'revenue', label: 'Revenue', icon: 'IndianRupee', iconColor: 'text-amber-600', roles: ['admin', 'user'] },
      { id: 'notes', label: 'Notes & Sheets', icon: 'FileText', iconColor: 'text-rose-600', roles: ['admin', 'user', 'hr'] },
      { id: 'daily-report', label: 'Daily Report', icon: 'DailyReportIcon', iconColor: 'text-sky-600', roles: ['admin', 'user'] },
      { id: 'statistics', label: 'AI Statistics', icon: 'BarChart3', iconColor: 'text-indigo-600', roles: ['admin', 'user'] },
      { id: 'ai-mentor', label: 'AI Mentor', icon: 'Bot', iconColor: 'text-emerald-600', roles: ['admin', 'user'] },
      { id: 'ai-strategist', label: 'AI Strategist', icon: 'BarChart2', iconColor: 'text-amber-600', roles: ['admin'] },
      { id: 'sales-training', label: 'Sales Training', icon: 'Presentation', iconColor: 'text-rose-500', roles: ['admin', 'user'] },
      { id: 'employees', label: 'Employees', icon: 'UserCheck', iconColor: 'text-orange-600', roles: ['admin', 'hr'], feature: 'attendance' },
      { id: 'hr-management', label: 'HR Management', icon: 'UserCog', iconColor: 'text-indigo-500', roles: ['admin'] },
      { id: 'hr-portal', label: 'HR Portal', icon: 'Briefcase', iconColor: 'text-pink-500', roles: ['admin', 'hr'], feature: 'hr' },
      { id: 'review-meeting', label: 'Review Meeting', icon: 'Sparkles', iconColor: 'text-indigo-500', roles: ['admin', 'user'] },
      { id: 'team-chat', label: 'Team Chat', icon: 'MessageSquare', iconColor: 'text-blue-600', roles: ['admin', 'user', 'hr'] },
    ];
    const hidden = new Set(settings.developerConfig?.hiddenModules || []);
    const order = settings.developerConfig?.moduleOrder || [];
    const filtered = base.filter((n) => n.roles.includes(user.role) && featureOn(n) && !hidden.has(n.id));
    if (!order.length) return filtered;
    const rank = new Map(order.map((id, i) => [id, i]));
    return [...filtered].sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999));
  }, [settings.labels, settings.developerConfig, user.role, featureOn]);

  const apps: NavItem[] = useMemo(() => [
    { id: 'whatsapp', label: 'WhatsApp Manager', icon: 'WhatsApp', iconColor: 'text-green-600', roles: ['admin', 'user'], feature: 'whatsapp' },
    { id: 'meta-ads', label: 'Meta Ads Manager', icon: 'Meta', iconColor: 'text-blue-600', roles: ['admin'], feature: 'metaAds' },
  ].filter((n) => n.roles.includes(user.role) && featureOn(n as NavItem)) as NavItem[], [user.role, featureOn]);

  const allowed = useMemo(() => new Set([...nav, ...apps, ...(user.role === 'admin' ? [{ id: 'settings' }, { id: 'developer' }, { id: 'connectors' }, { id: 'plan' }] : [])].map((n) => n.id)), [nav, apps, user.role]);
  const home = nav[0]?.id || 'team-chat';
  const view = allowed.has(route.view) ? route.view : home;

  useEffect(() => {
    const h = () => setRoute((r) => ({ view: parseHash(), params: r.params }));
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, []);
  useEffect(() => { if (window.location.hash.replace(/^#\/?/, '') !== view) window.location.hash = `/${view}`; }, [view]);

  const go: Navigate = useCallback((v, params) => { setRoute({ view: v, params: params ?? null }); window.location.hash = `/${v}`; setMobileOpen(false); }, []);

  const Item: React.FC<{ item: NavItem; indent?: boolean }> = ({ item, indent }) => {
    const Icon = Icons[item.icon] as any;
    const active = view === item.id;
    return (
      <button onClick={() => go(item.id)} title={collapsed ? item.label : undefined}
        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition ${indent && !collapsed ? 'pl-4' : ''} ${active ? 'bg-brand-50 text-brand-700 font-semibold' : 'text-slate-600 hover:bg-slate-100/80'}`}>
        <Icon className={`h-[18px] w-[18px] shrink-0 ${item.iconColor || ''}`} />{!collapsed && <span className="truncate">{item.label}</span>}
      </button>
    );
  };

  const sidebar = (
    <aside className={`flex h-full flex-col border-r border-slate-200 bg-white transition-all ${collapsed ? 'w-[68px]' : 'w-64'}`}>
      <div className="flex h-16 items-center gap-2.5 border-b border-slate-100 px-4">
        {settings.brand.logoUrl ? <img src={settings.brand.logoUrl} alt="" className="h-8 w-8 rounded-lg object-contain" /> : <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">{(settings.brand.name || 'C')[0]}</div>}
        {!collapsed && <div className="min-w-0"><p className="truncate text-sm font-bold text-slate-900">{settings.brand.name}</p><p className="truncate text-[11px] text-slate-400">Powered by Bot Kovai</p></div>}
        <button onClick={() => setCollapsed((c) => !c)} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className="ml-auto hidden h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 shadow-sm hover:bg-slate-50 hover:text-slate-600 lg:flex">
          <Icons.ChevronRight className={`h-3.5 w-3.5 transition-transform ${collapsed ? '' : 'rotate-180'}`} />
        </button>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto p-3 slim-scrollbar">
        {nav.map((n) => (
          <React.Fragment key={n.id}>
            {(n.id === 'notes' || n.id === 'employees' || n.id === 'review-meeting') && (
              <div className="my-2 border-t border-slate-100" />
            )}
            <Item item={n} />
          </React.Fragment>
        ))}
        {apps.length > 0 && (
          <div className="pt-1">
            <button onClick={() => setAppsOpen((o) => !o)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100/80" title="Connected Apps">
              <Icons.Layers className="h-[18px] w-[18px] shrink-0 text-blue-500" />{!collapsed && <><span className="flex-1 text-left">Connected Apps</span><Icons.ChevronDown className={`h-4 w-4 transition ${appsOpen ? 'rotate-180' : ''}`} /></>}
            </button>
            {(appsOpen || collapsed) && (
              <div className={!collapsed ? 'ml-5 space-y-0.5 border-l border-slate-200 pl-2' : 'space-y-0.5'}>
                {apps.map((n) => <Item key={n.id} item={n} indent />)}
              </div>
            )}
          </div>
        )}
        {user.role === 'admin' && (
          <div className="mt-2 space-y-0.5 border-t border-slate-100 pt-2">
            <Item item={{ id: 'developer', label: 'Developer', icon: 'Code', iconColor: 'text-violet-500', roles: ['admin'] }} />
            <Item item={{ id: 'connectors', label: 'Connectors', icon: 'Cloud', iconColor: 'text-sky-500', roles: ['admin'] }} />
            <Item item={{ id: 'settings', label: 'Settings', icon: 'Settings', iconColor: 'text-slate-500', roles: ['admin'] }} />
            {settings.workspace && <Item item={{ id: 'plan', label: 'Plan & usage', icon: 'Crown', iconColor: 'text-amber-500', roles: ['admin'] }} />}
          </div>
        )}
      </nav>
      <div className="border-t border-slate-100 p-3">
        <div className={`flex items-center gap-2.5 ${collapsed ? 'justify-center' : ''}`}>
          <Avatar name={user.username} />
          {!collapsed && <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-800">{user.username}</p><p className="text-xs capitalize text-slate-400">{user.role === 'user' ? settings.labels.rep : user.role}</p></div>}
          <button onClick={onLogout} title="Sign out" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600"><Icons.LogOut className="h-4 w-4" /></button>
        </div>
      </div>
    </aside>
  );

  const body = (() => {
    switch (view) {
      case 'dashboard': return <Dashboard />;
      case 'leads': return <LeadsView mode="leads" />;
      case 'purchased': return <LeadsView mode="purchased" />;
      case 'revenue': return <RevenueView />;
      case 'notes': return <NotesView currentUser={user} />;
      case 'daily-report': return <DailyReportView />;
      case 'statistics': return <StatisticsView />;
      case 'ai-mentor': return <AiMentorView />;
      case 'ai-strategist': return <AiStrategistView />;
      case 'sales-training': return <SalesTrainingView />;
      case 'employees': return <EmployeesView />;
      case 'hr-management': return <HrManagementView />;
      case 'hr-portal': return <HrPortalView currentUser={user} />;
      case 'review-meeting': return <ReviewMeetingView />;
      case 'team-chat': return <TeamChatView currentUser={user} />;
      case 'whatsapp': return <WhatsAppManagerView currentUser={user} />;
      case 'meta-ads': return <MetaAdsView />;
      case 'settings': return <SettingsView />;
      case 'developer': return <DeveloperView />;
      case 'connectors': return <ConnectorsView />;
      case 'plan': return <PlanView />;
      default: return null;
    }
  })();

  // New workspace: the admin answers the setup questions first (industry → tailored pipeline, fields and wording).
  if (user.role === 'admin' && settings.onboarding?.completed === false) {
    return <Suspense fallback={<Fallback />}><div className="h-full overflow-y-auto"><Onboarding onDone={() => { refreshSettings().catch(() => {}); }} /></div></Suspense>;
  }

  return (
    <NavContext.Provider value={{ go, params: route.params }}>
      <div className="flex h-full">
        <div className="hidden lg:block">{sidebar}</div>
        {mobileOpen && <div className="fixed inset-0 z-50 flex lg:hidden"><div className="h-full">{sidebar}</div><div className="flex-1 bg-slate-900/40" onClick={() => setMobileOpen(false)} /></div>}
        <main className={`flex min-w-0 flex-1 flex-col ${dark ? 'bg-[#0b1322] text-slate-100' : 'bg-[#f8fafc]'}`}>
          <WorkspaceBanners workspace={settings.workspace} isAdmin={user.role === 'admin'} impersonatedBy={impersonatedBy} onOpenPlan={() => go('plan')} />
          <header className="flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 lg:hidden">
            <div className="flex items-center gap-3">
              <button onClick={() => setMobileOpen(true)} className="rounded p-1.5 text-slate-600 hover:bg-slate-100"><Icons.Menu className="h-5 w-5" /></button>
              <span className="text-sm font-bold text-slate-900">{settings.brand.name}</span>
            </div>
            <button onClick={() => setAddOpen(true)} className="btn-primary btn-sm rounded-lg">
              <Icons.Plus className="h-3.5 w-3.5" /> Add {settings.labels.lead}
            </button>
          </header>
          <header className="hidden h-[68px] shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-6 backdrop-blur lg:flex">
            <div className="flex items-center gap-6">
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-slate-900">Welcome, {user.username}</h2>
                <p className="text-xs text-slate-400">{todayLabel}</p>
              </div>
              <form
                onSubmit={(e) => { e.preventDefault(); go('leads', searchQuery.trim() ? { search: searchQuery.trim() } : undefined); }}
                className="relative"
              >
                <Icons.Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSearchQuery(v);
                    if (view === 'leads' || view === 'purchased') {
                      window.dispatchEvent(new CustomEvent('crm:search', { detail: v }));
                    }
                  }}
                  placeholder="Search..."
                  className="w-64 rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 transition focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 xl:w-80"
                />
              </form>
            </div>
            <div className="flex items-center gap-2.5">
              <button onClick={() => setAddOpen(true)} className="btn-primary rounded-xl px-4 py-2 text-sm font-semibold shadow-sm">
                <Icons.Plus className="h-4 w-4" /> Add {settings.labels.lead}
              </button>
              {user.role === 'admin' && (
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-sm">
                  <span className="text-xs font-semibold text-slate-700">Auto-Assign</span>
                  <Toggle checked={!!settings.assignment?.autoAssign} disabled={autoAssignBusy} onChange={toggleAutoAssign} />
                  <span className={`text-xs font-semibold ${settings.assignment?.autoAssign ? 'text-brand-600' : 'text-slate-400'}`}>
                    {settings.assignment?.autoAssign ? 'On' : 'Off'}
                  </span>
                  <button onClick={() => go('settings')} title="Assignment settings" className="ml-0.5 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
                    <Icons.Settings className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <button onClick={toggleDark} title={dark ? 'Light mode' : 'Dark mode'} className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50">
                {dark ? <Icons.Sun className="h-4 w-4" /> : <Icons.Moon className="h-4 w-4" />}
              </button>
              <button onClick={() => go('settings')} title={user.username} className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white shadow-sm hover:bg-brand-700">
                {initials(user.username)}
              </button>
            </div>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <Suspense fallback={<Loading />}><div key={view} className="h-full">{body}</div></Suspense>
          </div>
        </main>
        {addOpen && <LeadFormModal onClose={() => setAddOpen(false)} onCreated={() => { setAddOpen(false); go('leads'); }} />}
        {(!features || features.ai !== false) && <MasterChatPanel currentUser={user} />}
      </div>
    </NavContext.Provider>
  );
};

export default App;
