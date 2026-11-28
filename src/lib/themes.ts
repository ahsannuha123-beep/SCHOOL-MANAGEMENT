import { NavSectionId, SCHOOL_ID, ThemeColors, ThemeSettings } from '../types/school';

export const DEFAULT_NAV_ICONS: Record<NavSectionId, string> = {
  dashboard: 'LayoutDashboard',
  students: 'GraduationCap',
  teachers: 'BookOpenCheck',
  staff: 'Briefcase',
  parents: 'Users',
  academics: 'Layers',
  classes: 'Building2',
  subjects: 'BookMarked',
  attendance: 'ClipboardCheck',
  scanner: 'ScanText',
  examinations: 'FileSpreadsheet',
  results: 'Award',
  timetable: 'CalendarClock',
  homework: 'NotebookPen',
  fees: 'Wallet',
  library: 'Library',
  achievements: 'Trophy',
  events: 'CalendarDays',
  transport: 'Bus',
  documents: 'FolderLock',
  notifications: 'Bell',
  reports: 'BarChart3',
  users: 'ShieldCheck',
  settings: 'Settings',
};

export const AVAILABLE_ICON_OPTIONS = [
  'LayoutDashboard',
  'GraduationCap',
  'BookOpenCheck',
  'Briefcase',
  'Users',
  'Layers',
  'Building2',
  'BookMarked',
  'ClipboardCheck',
  'ScanText',
  'FileSpreadsheet',
  'Award',
  'CalendarClock',
  'NotebookPen',
  'Wallet',
  'Library',
  'Trophy',
  'CalendarDays',
  'Bus',
  'FolderLock',
  'Bell',
  'BarChart3',
  'ShieldCheck',
  'Settings',
  'Sparkles',
  'Compass',
  'FileText',
  'Landmark',
  'CheckSquare',
  'PieChart',
];

export const THEME_PRESETS: Record<string, ThemeColors> = {
  'Al-Furkhan Official': {
    primary: '#801618',
    secondary: '#00adef',
    accent: '#ffca0a',
    sidebarBg: '#4a1018',
    sidebarText: '#ffffff',
    activeNav: '#801618',
    pageBg: '#4a1018',
    cardBg: '#641720',
    headingText: '#ffffff',
    bodyText: '#f5efef',
    borderColor: '#7a3b42',
    buttonColor: '#801618',
    success: '#00a551',
    warning: '#b5882d',
    error: '#e11d48',
  },
  'Emerald Green': {
    primary: '#065f46',
    secondary: '#0f766e',
    accent: '#c59b27',
    sidebarBg: '#052e23',
    sidebarText: '#ecfdf5',
    activeNav: '#047857',
    pageBg: '#faf9f5',
    cardBg: '#ffffff',
    headingText: '#0f172a',
    bodyText: '#334155',
    borderColor: '#e2e8f0',
    buttonColor: '#065f46',
    success: '#16a34a',
    warning: '#d97706',
    error: '#dc2626',
  },
  'Royal Blue': {
    primary: '#1e3a8a',
    secondary: '#1d4ed8',
    accent: '#d97706',
    sidebarBg: '#0f172a',
    sidebarText: '#f1f5f9',
    activeNav: '#1d4ed8',
    pageBg: '#f8fafc',
    cardBg: '#ffffff',
    headingText: '#0f172a',
    bodyText: '#334155',
    borderColor: '#e2e8f0',
    buttonColor: '#1e40af',
    success: '#16a34a',
    warning: '#d97706',
    error: '#dc2626',
  },
  'Ocean Blue': {
    primary: '#0e7490',
    secondary: '#0284c7',
    accent: '#eab308',
    sidebarBg: '#082f49',
    sidebarText: '#f0f9ff',
    activeNav: '#0369a1',
    pageBg: '#f8fafc',
    cardBg: '#ffffff',
    headingText: '#0c4a6e',
    bodyText: '#334155',
    borderColor: '#e0f2fe',
    buttonColor: '#0e7490',
    success: '#16a34a',
    warning: '#d97706',
    error: '#dc2626',
  },
  Lavender: {
    primary: '#5b21b6',
    secondary: '#6d28d9',
    accent: '#d97706',
    sidebarBg: '#2e1065',
    sidebarText: '#f5f3ff',
    activeNav: '#6d28d9',
    pageBg: '#faf9fc',
    cardBg: '#ffffff',
    headingText: '#1e1b4b',
    bodyText: '#3f3f46',
    borderColor: '#e9e5f5',
    buttonColor: '#5b21b6',
    success: '#16a34a',
    warning: '#d97706',
    error: '#dc2626',
  },
  Charcoal: {
    primary: '#18181b',
    secondary: '#3f3f46',
    accent: '#ca8a04',
    sidebarBg: '#09090b',
    sidebarText: '#f4f4f5',
    activeNav: '#27272a',
    pageBg: '#f4f4f5',
    cardBg: '#ffffff',
    headingText: '#09090b',
    bodyText: '#3f3f46',
    borderColor: '#e4e4e7',
    buttonColor: '#18181b',
    success: '#16a34a',
    warning: '#d97706',
    error: '#dc2626',
  },
  Terracotta: {
    primary: '#9a3412',
    secondary: '#b45309',
    accent: '#0f766e',
    sidebarBg: '#431407',
    sidebarText: '#fff7ed',
    activeNav: '#c2410c',
    pageBg: '#faf7f4',
    cardBg: '#ffffff',
    headingText: '#292524',
    bodyText: '#44403c',
    borderColor: '#e7e5e4',
    buttonColor: '#9a3412',
    success: '#16a34a',
    warning: '#d97706',
    error: '#dc2626',
  },
};

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  schoolId: SCHOOL_ID,
  presetName: 'Al-Furkhan Official',
  mode: 'dark',
  colors: THEME_PRESETS['Al-Furkhan Official'],
  sidebarMode: 'expanded',
  sidebarStyle: 'solid',
  density: 'comfortable',
  cardStyle: 'rounded',
  borderRadius: 16,
  fontHeading: "'Outfit', sans-serif",
  fontBody: "'Plus Jakarta Sans', sans-serif",
  headingSize: 'md',
  bodySize: 'md',
  fontWeight: 'medium',
  iconSize: 'md',
  iconStyle: 'regular',
  iconColor: 'inherit',
  navIcons: { ...DEFAULT_NAV_ICONS },
  chartStyle: 'bar',
};

export function applyThemeToDocument(theme: ThemeSettings): void {
  const root = document.documentElement;
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = theme.mode === 'dark' || (theme.mode === 'system' && prefersDark);

  if (isDark) {
    root.classList.add('dark', 'af-dark-glass');
  } else {
    root.classList.remove('dark', 'af-dark-glass');
  }

  const c = theme.colors;
  const isAlFurkhanDarkCanvas = c.pageBg.toLowerCase() === '#4a1018';
  const effectiveLightPageBg = isAlFurkhanDarkCanvas ? '#f6f4f1' : c.pageBg;
  const effectiveLightCardBg = isAlFurkhanDarkCanvas ? '#ffffff' : c.cardBg;
  const effectiveLightHeading = isAlFurkhanDarkCanvas ? '#222021' : c.headingText;
  const effectiveLightBody = isAlFurkhanDarkCanvas ? '#222021' : c.bodyText;
  const effectiveLightBorder = isAlFurkhanDarkCanvas ? 'rgba(34, 32, 33, 0.12)' : c.borderColor;

  root.style.setProperty('--af-primary', c.primary);
  root.style.setProperty('--af-secondary', c.secondary);
  root.style.setProperty('--af-accent', c.accent);
  root.style.setProperty('--af-sidebar-bg', c.sidebarBg);
  root.style.setProperty(
    '--af-sidebar-glass',
    isDark
      ? `color-mix(in srgb, ${c.sidebarBg} 74%, rgba(18, 3, 7, 0.72))`
      : `color-mix(in srgb, ${c.sidebarBg} 88%, transparent)`
  );
  root.style.setProperty('--af-sidebar-text', c.sidebarText);
  root.style.setProperty(
    '--af-active-nav',
    isDark
      ? 'rgba(255, 255, 255, 0.12)'
      : `color-mix(in srgb, ${c.activeNav} 78%, transparent)`
  );

  if (isDark) {
    const isMaroonBase = theme.presetName === 'Al-Furkhan Official' || c.primary.toLowerCase() === '#801618';
    root.style.setProperty('--af-page-bg', isMaroonBase ? '#2e090e' : c.sidebarBg);
    root.style.setProperty(
      '--af-canvas-gradient',
      isMaroonBase
        ? 'linear-gradient(145deg, #1d060a 0%, #360b12 45%, #521017 82%, #24070c 100%)'
        : `linear-gradient(145deg, color-mix(in srgb, ${c.sidebarBg} 85%, #000) 0%, ${c.sidebarBg} 50%, color-mix(in srgb, ${c.primary} 65%, #000) 100%)`
    );
    root.style.setProperty('--af-card-bg', isMaroonBase ? '#3b0d14' : c.sidebarBg);
    root.style.setProperty('--af-glass-bg', 'rgba(255, 255, 255, 0.085)');
    root.style.setProperty('--af-glass-bg-hover', 'rgba(255, 255, 255, 0.125)');
    root.style.setProperty(
      '--af-glass-bg-strong',
      isMaroonBase
        ? 'rgba(38, 8, 13, 0.92)'
        : `color-mix(in srgb, ${c.sidebarBg} 90%, rgba(10, 5, 8, 0.94))`
    );
    root.style.setProperty('--af-glass-header', 'rgba(26, 6, 10, 0.56)');
    root.style.setProperty('--af-glass-border', 'rgba(255, 255, 255, 0.16)');
    root.style.setProperty('--af-heading', '#ffffff');
    root.style.setProperty('--af-body', 'rgba(255, 255, 255, 0.90)');
    root.style.setProperty('--af-border', 'rgba(255, 255, 255, 0.15)');
  } else {
    root.style.setProperty('--af-page-bg', effectiveLightPageBg);
    root.style.setProperty(
      '--af-canvas-gradient',
      `linear-gradient(145deg, ${effectiveLightPageBg} 0%, color-mix(in srgb, ${effectiveLightPageBg} 94%, ${c.primary}) 100%)`
    );
    root.style.setProperty('--af-card-bg', effectiveLightCardBg);
    root.style.setProperty('--af-glass-bg', `color-mix(in srgb, ${effectiveLightCardBg} 78%, transparent)`);
    root.style.setProperty('--af-glass-bg-hover', `color-mix(in srgb, ${effectiveLightCardBg} 90%, transparent)`);
    root.style.setProperty('--af-glass-bg-strong', `color-mix(in srgb, ${effectiveLightCardBg} 94%, transparent)`);
    root.style.setProperty('--af-glass-header', `color-mix(in srgb, ${effectiveLightCardBg} 78%, transparent)`);
    root.style.setProperty('--af-glass-border', 'rgba(34, 32, 33, 0.10)');
    root.style.setProperty('--af-heading', effectiveLightHeading);
    root.style.setProperty('--af-body', effectiveLightBody);
    root.style.setProperty('--af-border', effectiveLightBorder);
  }

  root.style.setProperty('--af-btn-bg', c.buttonColor);
  root.style.setProperty('--af-success', c.success);
  root.style.setProperty('--af-warning', c.warning);
  root.style.setProperty('--af-error', c.error);
  root.style.setProperty(
    '--af-radius',
    theme.cardStyle === 'square' ? '6px' : `${Math.max(12, Math.min(20, theme.borderRadius || 16))}px`
  );
  root.style.setProperty('--af-font-heading', theme.fontHeading);
  root.style.setProperty('--af-font-body', theme.fontBody);

  const bodySizes = { sm: '13px', md: '14px', lg: '15.5px' };
  root.style.setProperty('--af-body-size', bodySizes[theme.bodySize] || '14px');
  const weights = { normal: '400', medium: '500', semibold: '600' };
  root.style.setProperty('--af-font-weight', weights[theme.fontWeight] || '500');
}
