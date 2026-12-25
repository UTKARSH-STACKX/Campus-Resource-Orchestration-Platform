import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity, AlertCircle, ArrowUpRight, Bell, BookOpen, CalendarClock, ChartNoAxesCombined,
  ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Command, FileClock, FlaskConical,
  Gauge, GraduationCap, LayoutDashboard, LifeBuoy, LogOut, Menu, Moon, Package, Search,
  Settings2, ShieldCheck, Sun, Users, X, CalendarDays, Clock3, PanelLeftClose,
} from 'lucide-react';
import { useAuth } from './contexts/auth';
import { useTheme } from './contexts/theme';
import { endpoints, openRealtimeStream } from './lib/api';
import { initials } from './lib/format';
import { LoadingBlock } from './components/ui';
import { AuthLayout, AuthScreen } from './pages/AuthPages';
import DashboardPage from './pages/DashboardPage';
import ResourcesPage from './pages/ResourcesPage';
import ResourceDetailPage from './pages/ResourceDetailPage';
import BookingsPage from './pages/BookingsPage';
import WaitlistPage from './pages/WaitlistPage';
import NotificationsPage from './pages/NotificationsPage';
import AdminPage from './pages/AdminPage';
import FacultyApprovalsPage from './pages/FacultyApprovalsPage';
import ProfilePage from './pages/ProfilePage';

function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="full-loader"><LoadingBlock label="Preparing your campus workspace"/></div>;
  return user ? <Outlet/> : <Navigate to="/login" replace state={{ from: location.pathname }}/>;
}
function RequireRole({ roles }: { roles: string[] }) {
  const { user } = useAuth();
  return user && roles.includes(user.role) ? <Outlet/> : <Navigate to="/dashboard" replace/>;
}

type NavGroup = {
  label: string;
  links: { to: string; label: string; icon: typeof LayoutDashboard; roles?: string[] }[];
};

const navGroups: NavGroup[] = [
  { label: 'Workspace', links: [
    { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/resources', label: 'Discover resources', icon: Package },
    { to: '/bookings', label: 'My bookings', icon: CalendarDays },
    { to: '/waitlist', label: 'My waitlist', icon: Clock3 },
  ] },
  { label: 'Manage', links: [
    { to: '/approvals', label: 'Approval inbox', icon: ShieldCheck, roles: ['FACULTY','ADMIN'] },
    { to: '/admin', label: 'Admin overview', icon: Gauge, roles: ['ADMIN'] },
    { to: '/admin/users', label: 'People & access', icon: Users, roles: ['ADMIN'] },
    { to: '/admin/resources', label: 'Resource settings', icon: Settings2, roles: ['ADMIN'] },
    { to: '/admin/bookings', label: 'All reservations', icon: CalendarClock, roles: ['ADMIN'] },
    { to: '/admin/analytics', label: 'Usage analytics', icon: ChartNoAxesCombined, roles: ['ADMIN'] },
    { to: '/admin/audit', label: 'Audit trail', icon: FileClock, roles: ['ADMIN'] },
  ] },
];

function AppShell() {
  const { user, signOut } = useAuth();
  const { theme, toggle } = useTheme();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const notificationQuery = useQuery({ queryKey: ['notifications'], queryFn: endpoints.notifications, staleTime: 30_000 });

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [searchRef]);

  useEffect(() => {
    const controller = new AbortController();
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let active = true;
    const connect = async () => {
      try {
        await openRealtimeStream((event, data) => {
          if (event === 'availability:changed') {
            qc.invalidateQueries({ queryKey: ['resources'] });
            qc.invalidateQueries({ queryKey: ['availability', data.resourceId] });
          }
          if (event === 'booking:status_changed') {
            qc.invalidateQueries({ queryKey: ['bookings'] });
            qc.invalidateQueries({ queryKey: ['approvals'] });
            qc.invalidateQueries({ queryKey: ['waitlist'] });
          }
          if (event === 'notification:created') qc.invalidateQueries({ queryKey: ['notifications'] });
        }, controller.signal);
      } catch {
        if (active && !controller.signal.aborted) reconnectTimer = setTimeout(connect, 5000);
      }
    };
    void connect();
    return () => { active = false; controller.abort(); if (reconnectTimer) clearTimeout(reconnectTimer); };
  }, [qc, user?.id]);

  const title = useMemo(() => {
    const paths: Record<string,string> = {
      '/dashboard':'Overview','/resources':'Discover resources','/bookings':'My bookings','/waitlist':'My waitlist',
      '/notifications':'Notifications','/approvals':'Approval inbox','/admin':'Admin overview','/admin/users':'People & access',
      '/admin/resources':'Resource settings','/admin/bookings':'All reservations','/admin/analytics':'Usage analytics',
      '/admin/audit':'Audit trail','/profile':'Your profile',
    };
    if (location.pathname.startsWith('/resources/')) return 'Resource details';
    return paths[location.pathname] || 'Campus workspace';
  }, [location.pathname]);

  const nav = <>
    <div className="brand-lockup"><div className="brand-mark"><span/><span/><span/><span/></div><div className="brand-copy"><strong>Campus<span>Atlas</span></strong><small>KNIT RESOURCE HUB</small></div>{mobileOpen && <button className="icon-button close-sidebar" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X size={18}/></button>}</div>
    <div className="workspace-switch"><div className="workspace-avatar"><GraduationCap size={17}/></div><div><strong>KNIT Sultanpur</strong><small>Campus workspace</small></div><ChevronDown size={15}/></div>
    <div className="sidebar-scroll">
      {navGroups.map((group) => {
        const links = group.links.filter((link) => !link.roles || link.roles.includes(user?.role || ''));
        if (!links.length) return null;
        return <div className="nav-group" key={group.label}><div className="nav-label">{group.label}</div>{links.map((item) => <NavLink key={item.to} to={item.to} onClick={() => setMobileOpen(false)} className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}><item.icon size={17}/><span>{item.label}</span>{item.to === '/approvals' && <span className="nav-pill">New</span>}</NavLink>)}</div>;
      })}
    </div>
    <div className="sidebar-bottom"><div className="sidebar-help"><div className="help-icon"><LifeBuoy size={17}/></div><div><strong>Need a hand?</strong><span>Explore the quick guide</span></div><ArrowUpRight size={15}/></div><div className="sidebar-version"><span className="online-dot"/> Campus workspace <span>v1.0</span></div></div>
  </>;

  return <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
    {mobileOpen && <button className="mobile-overlay" onClick={() => setMobileOpen(false)} aria-label="Close navigation"/>}
    <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}>{nav}</aside>
    <div className="main-column">
      <header className="topbar">
        <div className="topbar-left"><button className="icon-button mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={19}/></button><button className="icon-button collapse-button" onClick={() => setCollapsed((v) => !v)} aria-label="Toggle sidebar"><PanelLeftClose size={18}/></button><div className="topbar-title">{title}</div><div className="topbar-divider"/><span className="breadcrumb-muted">Campus Resource Platform</span></div>
        <div className="topbar-right"><label className="global-search"><Search size={15}/><input ref={searchRef} value={globalSearch} onChange={(e) => setGlobalSearch(e.target.value)} onKeyDown={(e) => {if(e.key==='Enter' && globalSearch.trim()) navigate(`/resources?q=${encodeURIComponent(globalSearch.trim())}`)}} placeholder="Search anything..."/><kbd><Command size={10}/> K</kbd></label><button className="icon-button theme-toggle" onClick={toggle} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>{theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}</button><button className="icon-button notification-button" onClick={() => navigate('/notifications')} title={notificationQuery.data?.unreadCount ? `${notificationQuery.data.unreadCount} unread notifications` : 'Notifications'}><Bell size={18}/>{Boolean(notificationQuery.data?.unreadCount) && <i/>}</button><div className="profile-wrap"><button className="profile-trigger" onClick={() => setProfileOpen((v) => !v)}><span className="avatar">{initials(user?.fullName)}</span><span className="profile-name">{user?.fullName?.split(' ')[0]}</span><ChevronDown size={14}/></button>{profileOpen && <div className="profile-menu"><div className="profile-menu-head"><strong>{user?.fullName}</strong><span>{user?.email}</span><small>{user?.role}</small></div><button onClick={() => {setProfileOpen(false);navigate('/profile')}}><Users size={15}/> My profile</button><button onClick={() => {setProfileOpen(false);void signOut().then(()=>navigate('/login'))}}><LogOut size={15}/> Sign out</button></div>}</div></div>
      </header>
      <main className="page-content"><Outlet/></main>
      <footer className="app-footer"><span>Campus Atlas · KNIT Sultanpur</span><span><i className="online-dot"/> Secure campus access</span></footer>
    </div>
  </div>;
}

export default function App() {
  return <Routes>
    <Route element={<AuthLayout/>}>
      <Route path="/login" element={<AuthScreen screen="login"/>}/>
      <Route path="/register" element={<AuthScreen screen="register"/>}/>
      <Route path="/verify-email" element={<AuthScreen screen="verify"/>}/>
      <Route path="/forgot-password" element={<AuthScreen screen="forgot"/>}/>
      <Route path="/reset-password" element={<AuthScreen screen="reset"/>}/>
    </Route>
    <Route element={<RequireAuth/>}>
      <Route element={<AppShell/>}>
        <Route index element={<Navigate to="/dashboard" replace/>}/>
        <Route path="/dashboard" element={<DashboardPage/>}/>
        <Route path="/resources" element={<ResourcesPage/>}/>
        <Route path="/resources/:resourceId" element={<ResourceDetailPage/>}/>
        <Route path="/bookings" element={<BookingsPage/>}/>
        <Route path="/waitlist" element={<WaitlistPage/>}/>
        <Route path="/notifications" element={<NotificationsPage/>}/>
        <Route path="/profile" element={<ProfilePage/>}/>
        <Route element={<RequireRole roles={['FACULTY','ADMIN']}/> }><Route path="/approvals" element={<FacultyApprovalsPage/>}/></Route>
        <Route element={<RequireRole roles={['ADMIN']}/> }>
          <Route path="/admin" element={<AdminPage section="overview"/>}/>
          <Route path="/admin/users" element={<AdminPage section="users"/>}/>
          <Route path="/admin/resources" element={<AdminPage section="resources"/>}/>
          <Route path="/admin/bookings" element={<AdminPage section="bookings"/>}/>
          <Route path="/admin/analytics" element={<AdminPage section="analytics"/>}/>
          <Route path="/admin/audit" element={<AdminPage section="audit"/>}/>
        </Route>
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/dashboard" replace/>}/>
  </Routes>;
}
