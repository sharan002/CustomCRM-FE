import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './lib/api';
import { applyBrand } from './lib/theme';
import { AppProvider, useApp } from './context/AppContext';
import { Icons } from './components/Icons';
import { Loading, Overlays, Avatar } from './components/ui';
import { Login } from './views/Login';
import { WorkspaceBanners, TrialEnded } from './views/PlanView';
import { arrangeMenus, type Menu } from './lib/navigation';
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
const SalesTrainingView = L(() => import('./views/SalesTrainingView'), 'SalesTrainingView');
const EmployeesView = L(() => import('./views/EmployeesView'));
const HrManagementView = L(() => import('./views/HrManagementView'), 'HrManagementView');
const HrPortalView = L(() => import('./views/HrPortalView'));
const ReviewMeetingView = L(() => import('./views/ReviewMeetingView'), 'ReviewMeetingView');
const TeamChatView = L(() => import('./views/TeamChatView'));
const WhatsAppManagerView = L(() => import('./views/whatsapp/WhatsAppManagerView'), 'WhatsAppManagerView');
const MetaAdsView = L(() => import('./views/MetaAdsView'));
const SettingsView = L(() => import('./views/SettingsView'), 'SettingsView');
const ConnectorsView = L(() => import('./views/ConnectorsView'), 'ConnectorsView');
const SetupWizard = L(() => import('./views/SetupWizard'));
const PlanView = L(() => import('./views/PlanView'), 'PlanView');
const Onboarding = L(() => import('./views/Onboarding'), 'Onboarding');
const ModuleView = L(() => import('./views/ModuleView'), 'ModuleView');
const StudioView = L(() => import('./views/StudioView'), 'StudioView');
const ExtensionFrame = L(() => import('./components/ExtensionFrame'), 'ExtensionFrame');
const AssistantLauncher = L(() => import('./components/AssistantLauncher'), 'AssistantLauncher');
// SaaS: public sign-up / password pages and the platform admin panel (#/admin)
const Signup = L(() => import('./views/auth/Signup'), 'Signup');
const ForgotPassword = L(() => import('./views/auth/PasswordPages'), 'ForgotPassword');
const ResetPassword = L(() => import('./views/auth/PasswordPages'), 'ResetPassword');
const VerifyEmail = L(() => import('./views/auth/PasswordPages'), 'VerifyEmail');
const AdminApp = L(() => import('./admin/AdminApp'));

type NavItem = { id: string; label: string; icon: keyof typeof Icons; roles: Role[]; feature?: WorkspaceFeature };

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
  // SaaS plan: modules outside the workspace's plan are hidden (the API refuses them too)
  // SaaS plan: modules outside the workspace's plan are hidden (the API refuses them too)
  const features = settings.workspace?.features;
  const studioOn = user.role === 'admin' && (!features || features.studio !== false);

  // Sidebar = built-in screens + custom modules + published Studio pages, arranged in Settings → Menus & modules.
  const menus = useMemo(() => arrangeMenus(settings), [settings]);
  // Screens this user may open. Hidden menus stay reachable (links, Studio pages): hiding only affects the sidebar.
  const permitted = useMemo(() => menus.filter((m) => m.roles.includes(user.role)), [menus, user.role]);
  const toItem = (m: Menu): NavItem => ({ id: m.id, label: m.label, icon: m.icon, roles: m.roles });
  const nav: NavItem[] = useMemo(() => permitted.filter((m) => m.visible && m.group === 'main').map(toItem), [permitted]);
  const apps: NavItem[] = useMemo(() => permitted.filter((m) => m.visible && m.group === 'apps').map(toItem), [permitted]);

  const allowed = useMemo(() => new Set([
    ...permitted.map((m) => m.id),
    ...(user.role === 'admin' ? ['settings', 'connectors', 'plan', ...(studioOn ? ['studio'] : [])] : []),
  ]), [permitted, user.role, studioOn]);
  const home = nav[0]?.id || apps[0]?.id || (user.role === 'admin' ? 'settings' : permitted[0]?.id || 'team-chat');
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
        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition ${indent && !collapsed ? 'pl-9' : ''} ${active ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'}`}>
        <Icon className="h-[18px] w-[18px] shrink-0" />{!collapsed && <span className="truncate">{item.label}</span>}
      </button>
    );
  };

  const sidebar = (
    <aside className={`flex h-full flex-col border-r border-slate-200 bg-white transition-all ${collapsed ? 'w-[68px]' : 'w-64'}`}>
      <div className="flex h-16 items-center gap-2.5 border-b border-slate-100 px-4">
        {settings.brand.logoUrl ? <img src={settings.brand.logoUrl} alt="" className="h-8 w-8 rounded-lg object-contain" /> : <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">{(settings.brand.name || 'C')[0]}</div>}
        {!collapsed && <div className="min-w-0"><p className="truncate text-sm font-bold text-slate-900">{settings.brand.name}</p>{settings.brand.tagline && <p className="truncate text-[11px] text-slate-400">{settings.brand.tagline}</p>}</div>}
        <button onClick={() => setCollapsed((c) => !c)} className="ml-auto hidden rounded p-1 text-slate-400 hover:bg-slate-100 lg:block"><Icons.Menu className="h-4 w-4" /></button>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto p-3 slim-scrollbar">
        {nav.map((n) => <Item key={n.id} item={n} />)}
        {apps.length > 0 && (
          <div className="pt-1">
            <button onClick={() => setAppsOpen((o) => !o)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100" title="Connected Apps">
              <Icons.Link className="h-[18px] w-[18px] shrink-0" />{!collapsed && <><span className="flex-1 text-left">Connected Apps</span><Icons.ChevronDown className={`h-4 w-4 transition ${appsOpen ? 'rotate-180' : ''}`} /></>}
            </button>
            {(appsOpen || collapsed) && apps.map((n) => <Item key={n.id} item={n} indent />)}
          </div>
        )}
        {user.role === 'admin' && <div className="space-y-0.5 pt-2">{studioOn && <Item item={{ id: 'studio', label: 'AI Studio', icon: 'Sparkles', roles: ['admin'] }} />}<Item item={{ id: 'connectors', label: 'Connectors', icon: 'Cloud', roles: ['admin'] }} /><Item item={{ id: 'settings', label: 'Settings', icon: 'Settings', roles: ['admin'] }} />{settings.workspace && <Item item={{ id: 'plan', label: 'Plan & usage', icon: 'Crown', roles: ['admin'] }} />}</div>}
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
      case 'sales-training': return <SalesTrainingView />;
      case 'employees': return <EmployeesView />;
      case 'hr-management': return <HrManagementView />;
      case 'hr-portal': return <HrPortalView currentUser={user} />;
      case 'review-meeting': return <ReviewMeetingView />;
      case 'team-chat': return <TeamChatView currentUser={user} />;
      case 'whatsapp': return <WhatsAppManagerView currentUser={user} />;
      case 'meta-ads': return <MetaAdsView />;
      case 'settings': return <SettingsView />;
      case 'connectors': return <ConnectorsView />;
      case 'plan': return <PlanView />;
      case 'studio': return <StudioView />;
      default: {
        if (view.startsWith('mod:')) return <ModuleView moduleKey={view.slice(4)} />;
        if (view.startsWith('ext:')) {
          const page = (settings.extensions?.pages || []).find((p) => `ext:${p.id}` === view);
          if (!page || !settings.extensions?.jobId) return null;
          return (
            <div className="-m-4 h-[calc(100dvh-3.5rem)] sm:-m-6 lg:h-[100dvh]">
              <ExtensionFrame jobId={settings.extensions.jobId} pageId={page.id} title={page.title} allowedViews={allowed} onNavigate={(v: string) => go(v)} />
            </div>
          );
        }
        return null;
      }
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
        <main className="flex min-w-0 flex-1 flex-col">
          <WorkspaceBanners workspace={settings.workspace} isAdmin={user.role === 'admin'} impersonatedBy={impersonatedBy} onOpenPlan={() => go('plan')} />
          {user.role === 'admin' && view !== 'settings' && <Suspense fallback={null}><AssistantLauncher /></Suspense>}
          <header className="flex h-14 items-center gap-3 border-b border-slate-200 bg-white px-4 lg:hidden">
            <button onClick={() => setMobileOpen(true)} className="rounded p-1.5 text-slate-600 hover:bg-slate-100"><Icons.Menu className="h-5 w-5" /></button>
            <span className="text-sm font-bold">{settings.brand.name}</span>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <Suspense fallback={<Loading />}><div key={view + JSON.stringify(route.params ?? '')}>{body}</div></Suspense>
          </div>
        </main>
      </div>
    </NavContext.Provider>
  );
};

export default App;
