import React, { useMemo, useState } from 'react';
import { LogOut, ShieldAlert } from 'lucide-react';
import { AppProvider, useApp } from './contexts/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/AppShell';
import { SchoolCrest } from './components/SchoolCrest';
import { AmbientGlassBackground } from './components/AmbientGlassBackground';
import { NavSectionId } from './types/school';
import { DashboardModule } from './modules/DashboardModule';
import { StudentsModule } from './modules/StudentsModule';
import { ParentsModule, StaffModule, TeachersModule } from './modules/PeopleModules';
import { AcademicYearsModule, ClassesModule, SubjectsModule } from './modules/AcademicsModule';
import { AttendanceModule } from './modules/AttendanceModule';
import { AiScannerModule } from './modules/AiScannerModule';
import { ExaminationsModule } from './modules/ExaminationsModule';
import { ResultsModule } from './modules/ResultsModule';
import { HomeworkModule, TimetableModule } from './modules/TimetableHomeworkModule';
import { FeesModule, LibraryModule } from './modules/FeesLibraryModule';
import {
  AchievementsModule,
  DocumentsModule,
  EventsModule,
  TransportModule,
} from './modules/CampusModules';
import {
  NotificationsModule,
  ReportsModule,
  UserManagementModule,
} from './modules/SystemModules';
import { SettingsModule } from './modules/SettingsModule';

const SignInScreen: React.FC = () => {
  const { signInWithGoogle, schoolSettings } = useApp();
  const [signingIn, setSigningIn] = useState(false);

  const handleLogin = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center p-6 text-[var(--af-body)]">
      <AmbientGlassBackground />
      <div className="relative z-10 max-w-md w-full glass-card af-fade-in overflow-hidden">
        <div className="h-1 w-full" style={{ backgroundColor: '#b5882d' }} />
        <div className="p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <SchoolCrest logoDataUrl={schoolSettings.logoDataUrl} size={132} />
            <div className="pt-1">
              <h1 className="font-display text-lg font-bold tracking-wide text-[var(--af-heading)] uppercase">
                AL-FURKHAN MUSLIM MAHA VIDYALAYA
              </h1>
              <p className="text-xs font-semibold tracking-widest mt-1 uppercase" style={{ color: 'var(--af-accent)' }}>
                GALEWELA, SRI LANKA
              </p>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
              Sign in with your authorized school Google account to access student records, attendance registers, examinations, AI document scanning, and administration tools.
            </p>
          </div>

          <button
            type="button"
            onClick={handleLogin}
            disabled={signingIn}
            className="af-btn-gold w-full flex items-center justify-center gap-3 px-4 py-3 text-sm rounded-lg cursor-pointer disabled:opacity-60"
          >
            <span>{signingIn ? 'Connecting...' : 'Sign in with Google'}</span>
          </button>

          <div className="pt-3 border-t border-[var(--af-border)] text-center text-[11px] text-slate-500 dark:text-slate-400">
            Al-Furkhan School Management System · Authorized Staff Portal
          </div>
        </div>
      </div>
    </div>
  );
};

const PendingAccessScreen: React.FC = () => {
  const { currentUser, firebaseUser, signOutUser, schoolSettings } = useApp();
  const isSuspended = currentUser?.status === 'Suspended';

  return (
    <div className="relative min-h-screen flex items-center justify-center p-6 text-[var(--af-body)]">
      <AmbientGlassBackground />
      <div className="relative z-10 max-w-md w-full af-card af-fade-in border border-[var(--af-border)] p-8 text-center space-y-4">
        <div className="flex justify-center">
          <SchoolCrest logoDataUrl={schoolSettings.logoDataUrl} size={80} />
        </div>
        <div className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
          AL-FURKHAN MUSLIM MAHA VIDYALAYA · GALEWELA, SRI LANKA
        </div>
        <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-amber-100 text-amber-700 mx-auto">
          <ShieldAlert size={20} />
        </div>
        <h1 className="font-display text-lg font-semibold text-[var(--af-heading)]">
          {isSuspended ? 'Account Access Suspended' : 'Awaiting Administrator Approval'}
        </h1>
        <p className="text-xs text-slate-500 leading-relaxed">
          Signed in as <strong className="text-[var(--af-heading)]">{firebaseUser?.email}</strong>.{' '}
          {isSuspended
            ? 'Your school portal access has been suspended. Please contact the Principal or Super Administrator.'
            : 'Your account has been registered and is pending role activation by the School Super Administrator.'}
        </p>
        <button
          type="button"
          onClick={signOutUser}
          className="af-btn-glass inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-lg cursor-pointer"
        >
          <LogOut size={14} />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
};

const MainWorkspace: React.FC = () => {
  const { authReady, firebaseUser, currentUser, isBootstrappedAdmin, canAccessModule, schoolSettings } = useApp();
  const [activeSection, setActiveSection] = useState<NavSectionId>('dashboard');

  const effectiveSection = useMemo<NavSectionId>(() => {
    if (canAccessModule(activeSection)) return activeSection;
    return 'dashboard';
  }, [activeSection, canAccessModule]);

  if (!authReady) {
    return (
      <div className="relative min-h-screen flex items-center justify-center p-6 text-[var(--af-body)]">
        <AmbientGlassBackground />
        <div className="relative z-10 af-card p-8 flex flex-col items-center gap-4 w-full max-w-xs border border-[var(--af-border)]">
          <SchoolCrest logoDataUrl={schoolSettings.logoDataUrl} size={64} />
          <div className="w-full space-y-2">
            <div className="af-skeleton h-3 w-3/4 mx-auto" />
            <div className="af-skeleton h-2.5 w-1/2 mx-auto" />
          </div>
          <div className="text-xs font-medium text-slate-500 text-center">
            Loading AL-FURKHAN MUSLIM MAHA VIDYALAYA...
          </div>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <SignInScreen />;
  }

  if (!isBootstrappedAdmin && currentUser && currentUser.status !== 'Active') {
    return <PendingAccessScreen />;
  }

  const renderSection = () => {
    switch (effectiveSection) {
      case 'dashboard':
        return <DashboardModule onNavigate={setActiveSection} />;
      case 'students':
        return <StudentsModule />;
      case 'teachers':
        return <TeachersModule />;
      case 'staff':
        return <StaffModule />;
      case 'parents':
        return <ParentsModule />;
      case 'academics':
        return <AcademicYearsModule />;
      case 'classes':
        return <ClassesModule />;
      case 'subjects':
        return <SubjectsModule />;
      case 'attendance':
        return <AttendanceModule />;
      case 'scanner':
        return <AiScannerModule />;
      case 'examinations':
        return <ExaminationsModule onNavigate={setActiveSection} />;
      case 'results':
        return <ResultsModule />;
      case 'timetable':
        return <TimetableModule />;
      case 'homework':
        return <HomeworkModule />;
      case 'fees':
        return <FeesModule />;
      case 'library':
        return <LibraryModule />;
      case 'achievements':
        return <AchievementsModule />;
      case 'events':
        return <EventsModule />;
      case 'transport':
        return <TransportModule />;
      case 'documents':
        return <DocumentsModule />;
      case 'notifications':
        return <NotificationsModule />;
      case 'reports':
        return <ReportsModule />;
      case 'users':
        return <UserManagementModule />;
      case 'settings':
        return <SettingsModule />;
      default:
        return <DashboardModule onNavigate={setActiveSection} />;
    }
  };

  return (
    <AppShell activeSection={effectiveSection} onSelectSection={setActiveSection}>
      {renderSection()}
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <MainWorkspace />
      </AppProvider>
    </ErrorBoundary>
  );
}
