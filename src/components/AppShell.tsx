import React, { useMemo, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { NavSectionId } from '../types/school';
import { DEFAULT_NAV_ICONS } from '../lib/themes';
import { DynamicIcon } from './DynamicIcon';
import { SchoolCrest } from './SchoolCrest';
import { AmbientGlassBackground } from './AmbientGlassBackground';

export interface NavItemDef {
  id: NavSectionId;
  label: string;
  group: string;
}

export const NAV_ITEMS: NavItemDef[] = [
  { id: 'dashboard', label: 'Dashboard', group: 'Overview' },
  { id: 'students', label: 'Students', group: 'People' },
  { id: 'teachers', label: 'Teachers', group: 'People' },
  { id: 'academics', label: 'Academic Management', group: 'Academics' },
  { id: 'classes', label: 'Grades and Classes', group: 'Academics' },
  { id: 'subjects', label: 'Subjects', group: 'Academics' },
  { id: 'attendance', label: 'Attendance', group: 'Daily Operations' },
  { id: 'scanner', label: 'AI Document Scanner', group: 'Daily Operations' },
  { id: 'examinations', label: 'Examinations', group: 'Assessments' },
  { id: 'results', label: 'Results', group: 'Assessments' },
  { id: 'timetable', label: 'Timetable', group: 'Schedule & Learning' },
  { id: 'library', label: 'Library', group: 'Administration' },
  { id: 'achievements', label: 'Achievements', group: 'Campus Life' },
  { id: 'events', label: 'Events and Calendar', group: 'Campus Life' },
  { id: 'documents', label: 'Documents', group: 'Records & Insights' },
  { id: 'notifications', label: 'Notifications', group: 'Records & Insights' },
  { id: 'reports', label: 'Reports and Analytics', group: 'Records & Insights' },
  { id: 'users', label: 'User Management', group: 'System' },
  { id: 'settings', label: 'Settings', group: 'System' },
];

interface AppShellProps {
  activeSection: NavSectionId;
  onSelectSection: (id: NavSectionId) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeSection,
  onSelectSection,
  children,
}) => {
  const {
    schoolSettings,
    themeSettings,
    setLocalThemePreview,
    currentUser,
    firebaseUser,
    signOutUser,
    canAccessModule,
    notifications,
    toasts,
    dismissToast,
  } = useApp();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickJump, setQuickJump] = useState('');
  const [notifDropdown, setNotifDropdown] = useState(false);
  const [collapsedOverride, setCollapsedOverride] = useState<boolean | null>(null);

  const isCollapsed =
    collapsedOverride !== null
      ? collapsedOverride
      : themeSettings.sidebarMode === 'collapsed' || themeSettings.sidebarMode === 'icon-only';
  const isIconOnly = themeSettings.sidebarMode === 'icon-only' && collapsedOverride !== false;

  const visibleNavItems = useMemo(
    () =>
      NAV_ITEMS.filter(
        (item) =>
          canAccessModule(item.id) &&
          (quickJump.trim() === '' ||
            item.label.toLowerCase().includes(quickJump.trim().toLowerCase()))
      ),
    [canAccessModule, quickJump]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const currentLabel = NAV_ITEMS.find((n) => n.id === activeSection)?.label || 'Dashboard';

  const iconPx = themeSettings.iconSize === 'sm' ? 16 : themeSettings.iconSize === 'lg' ? 20 : 18;
  const strokeW = themeSettings.iconStyle === 'thin' ? 1.4 : themeSettings.iconStyle === 'bold' ? 2.4 : 1.85;

  const sidebarBgStyle: React.CSSProperties =
    themeSettings.sidebarStyle === 'bordered'
      ? {
          background: 'var(--af-glass-bg-strong)',
          color: 'var(--af-heading)',
          borderRight: '1px solid var(--af-border)',
        }
      : themeSettings.sidebarStyle === 'tinted'
      ? {
          background: 'color-mix(in srgb, var(--af-sidebar-bg) 68%, rgba(0, 0, 0, 0.35))',
          color: 'var(--af-sidebar-text)',
          borderRight: '1px solid rgba(255, 255, 255, 0.2)',
        }
      : {
          background: 'var(--af-sidebar-glass)',
          color: 'var(--af-sidebar-text)',
          borderRight: '1px solid rgba(255, 255, 255, 0.2)',
        };

  const toggleMode = () => {
    const nextMode = themeSettings.mode === 'dark' ? 'light' : 'dark';
    setLocalThemePreview({ ...themeSettings, mode: nextMode });
  };

  const densityPadding =
    themeSettings.density === 'compact'
      ? 'p-4'
      : themeSettings.density === 'spacious'
      ? 'p-7 lg:p-8'
      : 'p-5 lg:p-6';

  return (
    <div className="relative min-h-screen flex text-[var(--af-body)]">
      <AmbientGlassBackground />

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-xs lg:hidden no-print"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Left Frosted-Glass Sidebar */}
      <aside
        style={sidebarBgStyle}
        className={`af-glass-sidebar no-print fixed lg:sticky top-0 left-0 z-50 h-screen flex flex-col transition-all duration-200 shrink-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${isCollapsed ? 'w-[72px]' : 'w-[260px]'}`}
      >
        {/* Brand Block */}
        <div className="flex items-center justify-between gap-2 px-4 h-16 border-b border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => onSelectSection('dashboard')}
            className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
          >
            <SchoolCrest logoDataUrl={schoolSettings.logoDataUrl} size={40} />
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="font-display font-semibold text-xs tracking-wide leading-tight truncate uppercase">
                  AL-FURKHAN MMV
                </div>
                <div className="text-[10px] opacity-80 tracking-wider truncate uppercase">
                  GALEWELA, SRI LANKA
                </div>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => setCollapsedOverride(!isCollapsed)}
            className="hidden lg:flex items-center justify-center w-7 h-7 rounded-md hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label="Toggle sidebar"
          >
            {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-md hover:bg-white/10 cursor-pointer"
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        {/* Sidebar Quick Filter */}
        {!isCollapsed && (
          <div className="px-3 pt-3 pb-2">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 opacity-55" />
              <input
                type="text"
                value={quickJump}
                onChange={(e) => setQuickJump(e.target.value)}
                placeholder="Find module..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md bg-white/10 placeholder:text-current/55 focus:outline-none focus:ring-1 focus:ring-white/30"
              />
            </div>
          </div>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-2 space-y-0.5">
          {visibleNavItems.map((item) => {
            const active = activeSection === item.id;
            const iconName = themeSettings.navIcons?.[item.id] || DEFAULT_NAV_ICONS[item.id];
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => {
                  onSelectSection(item.id);
                  setMobileOpen(false);
                }}
                style={
                  active
                    ? {
                        background: 'var(--af-active-nav)',
                        color: '#ffffff',
                        borderLeft: '3px solid var(--af-accent)',
                        boxShadow:
                          'inset 0 1px 0 rgba(255,255,255,0.26), 0 4px 14px rgba(0,0,0,0.16)',
                      }
                    : { borderLeft: '3px solid transparent' }
                }
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] transition-all duration-150 cursor-pointer whitespace-nowrap border-b border-white/[0.04] ${
                  active
                    ? 'font-semibold'
                    : 'opacity-85 hover:opacity-100 hover:bg-white/12 hover:translate-x-0.5'
                } ${isCollapsed ? 'justify-center px-0' : ''}`}
              >
                <DynamicIcon
                  name={iconName}
                  size={iconPx}
                  strokeWidth={strokeW}
                  color={active ? 'var(--af-accent)' : themeSettings.iconColor}
                  className="shrink-0"
                />
                {!isCollapsed && !isIconOnly && (
                  <span className="truncate">{item.label}</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Profile Bar */}
        <div className="p-3 border-t border-white/10 shrink-0">
          <div className={`flex items-center gap-2.5 ${isCollapsed ? 'justify-center' : ''}`}>
            {firebaseUser?.photoURL ? (
              <img
                src={firebaseUser.photoURL}
                alt={currentUser?.displayName || 'User'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover shrink-0 border border-white/20"
              />
            ) : (
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
                style={{ backgroundColor: 'var(--af-accent)' }}
              >
                {(currentUser?.displayName || 'A').slice(0, 1).toUpperCase()}
              </div>
            )}
            {!isCollapsed && (
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold truncate">
                  {currentUser?.displayName || firebaseUser?.displayName || 'Administrator'}
                </div>
                <div className="text-[11px] opacity-75 truncate">
                  {currentUser?.role || 'Super Administrator'}
                </div>
              </div>
            )}
            {!isCollapsed && (
              <button
                type="button"
                onClick={signOutUser}
                title="Sign Out"
                className="p-1.5 rounded-md hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <LogOut size={15} />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb Left — Utility Actions Right */}
        <header className="af-glass-header no-print sticky top-0 z-30 h-16 px-4 lg:px-6 flex items-center justify-between gap-4 border-b border-[var(--af-border)]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[var(--af-border)] hover:bg-white/50 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <SchoolCrest logoDataUrl={schoolSettings.logoDataUrl} size={32} className="hidden sm:flex" />
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[var(--af-muted)] hidden md:inline truncate text-xs font-medium tracking-wide">
                {schoolSettings.schoolName}
              </span>
              <span className="text-[var(--af-muted)] hidden md:inline">/</span>
              <h1 className="font-display font-semibold text-base text-[var(--af-heading)] truncate">
                {currentLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onSelectSection('scanner')}
              className="af-btn-gold hidden sm:inline-flex items-center gap-2 px-3.5 py-2 text-xs rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <DynamicIcon name="ScanText" size={15} />
              <span>AI Scanner</span>
            </button>

            <button
              type="button"
              onClick={toggleMode}
              title="Toggle Light / Dark Mode"
              className="af-btn-glass p-2 rounded-lg cursor-pointer"
            >
              {themeSettings.mode === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifDropdown((v) => !v)}
                className="af-btn-glass relative p-2 rounded-lg cursor-pointer"
                aria-label="Notifications"
              >
                <Bell size={17} />
                {unreadCount > 0 && (
                  <span
                    className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-semibold text-white flex items-center justify-center tabular-nums shadow-xs"
                    style={{ backgroundColor: 'var(--af-error)' }}
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifDropdown && (
                <div className="af-glass-panel af-fade-in absolute right-0 mt-2 w-80 border border-[var(--af-border)] rounded-xl p-3 z-50">
                  <div className="flex items-center justify-between pb-2 border-b border-[var(--af-border)]">
                    <span className="text-xs font-semibold text-[var(--af-heading)]">
                      Recent Notifications
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifDropdown(false);
                        onSelectSection('notifications');
                      }}
                      className="text-xs font-medium cursor-pointer"
                      style={{ color: 'var(--af-secondary)' }}
                    >
                      View All
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-[var(--af-border)]">
                    {notifications.length === 0 ? (
                      <p className="py-4 text-xs text-slate-500 text-center">No notifications</p>
                    ) : (
                      notifications.slice(0, 5).map((n) => (
                        <div key={n.id} className="py-2.5 text-xs">
                          <div className="font-medium text-[var(--af-heading)]">{n.title}</div>
                          <div className="text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                            {n.message}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Viewport Body */}
        <main className={`flex-1 max-w-[1440px] w-full mx-auto ${densityPadding}`}>
          <div key={activeSection} className="af-fade-in">
            {children}
          </div>
        </main>
      </div>

      {/* Frosted Toast Stack */}
      <div className="no-print fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="af-glass-panel af-fade-in flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-medium text-[var(--af-heading)] border-[var(--af-border)]"
          >
            <span>{t.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="opacity-60 hover:opacity-100 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
