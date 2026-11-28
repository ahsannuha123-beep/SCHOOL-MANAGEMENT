import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpenCheck,
  ClipboardCheck,
  Database,
  Eye,
  EyeOff,
  FileSpreadsheet,
  GraduationCap,
  RotateCcw,
  UserCheck,
  UserX,
} from 'lucide-react';
import { DEFAULT_WIDGET_ORDER, useApp } from '../contexts/AppContext';
import { NavSectionId } from '../types/school';
import { DonutBreakdownChart, SimpleBarChart } from '../components/Charts';
import { SchoolCrest } from '../components/SchoolCrest';
import { seedSchoolDemonstrationData } from '../lib/seedData';

const WIDGET_LABELS: Record<string, string> = {
  kpis: 'School Overview Statistics (Glass KPI Cards)',
  students_by_grade: 'Students by Grade',
  gender_distribution: 'Male & Female Student Distribution',
  monthly_attendance: 'Monthly Attendance Overview',
  class_attendance: 'Class-wise Today Attendance',
  exam_performance: 'Examination Subject Performance',
  recent_admissions: 'Recent Admissions',
  upcoming_events: 'Upcoming School Events',
  upcoming_exams: 'Upcoming Examinations',
  recent_notifications: 'Recent Notifications & Quick Actions',
};

interface KpiCardItem {
  label: string;
  value: string | number;
  sub: string;
  trend: string;
  accentHex: string;
  glowRgba: string;
  icon: React.ReactNode;
  action: () => void;
}

export const DashboardModule: React.FC<{
  onNavigate: (section: NavSectionId) => void;
}> = ({ onNavigate }) => {
  const {
    schoolSettings,
    themeSettings,
    userPreferences,
    firebaseUser,
    currentUser,
    isAdminRole,
    students,
    teachers,
    classes,
    studentAttendance,
    examinations,
    examinationResults,
    schoolEvents,
    notifications,
    saveRecord,
    logAudit,
    notify,
  } = useApp();

  const [customizing, setCustomizing] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const today = new Date().toISOString().slice(0, 10);

  const metrics = useMemo(() => {
    const activeStudents = students.filter((s) => s.status === 'Active');
    const todayAtt = studentAttendance.filter((a) => a.date === today);
    const presentToday = todayAtt.filter((a) => a.status === 'Present' || a.status === 'Late').length;
    const absentToday = todayAtt.filter((a) => a.status === 'Absent').length;
    const attPct = todayAtt.length > 0 ? Math.round((presentToday / todayAtt.length) * 100) : 0;

    const upcomingExamsCount = examinations.filter(
      (ex) => ex.status === 'Scheduled' || (ex.examDate && ex.examDate >= today)
    ).length;

    return {
      totalStudents: students.length,
      activeStudents: activeStudents.length,
      totalTeachers: teachers.length,
      totalClasses: classes.length,
      todayMarked: todayAtt.length,
      presentToday,
      absentToday,
      attPct,
      upcomingExamsCount: upcomingExamsCount > 0 ? upcomingExamsCount : examinations.length,
    };
  }, [students, teachers, classes, studentAttendance, examinations, today]);

  const studentsByGradeData = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of students) {
      map.set(s.grade, (map.get(s.grade) || 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))
      .map(([label, value]) => ({
        label: label.replace('Grade ', 'G'),
        value,
        hint: `${label}: ${value} students`,
      }));
  }, [students]);

  const genderSegments = useMemo(() => {
    const male = students.filter((s) => s.gender === 'Male').length;
    const female = students.filter((s) => s.gender === 'Female').length;
    return [
      { label: 'Male Students', value: male, color: '#4BA3E3' },
      { label: 'Female Students', value: female, color: '#E5B842' },
    ];
  }, [students]);

  const monthlyAttendanceData = useMemo(() => {
    const byMonth = new Map<string, { present: number; total: number }>();
    for (const a of studentAttendance) {
      const m = a.date.slice(0, 7);
      const cur = byMonth.get(m) || { present: 0, total: 0 };
      cur.total += 1;
      if (a.status === 'Present' || a.status === 'Late') cur.present += 1;
      byMonth.set(m, cur);
    }
    return Array.from(byMonth.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6)
      .map(([label, stat]) => ({
        label,
        value: stat.total > 0 ? Math.round((stat.present / stat.total) * 100) : 0,
      }));
  }, [studentAttendance]);

  const classAttendanceData = useMemo(() => {
    const byClass = new Map<string, { present: number; total: number }>();
    for (const a of studentAttendance.filter((r) => r.date === today)) {
      const cls = a.className || 'Unassigned';
      const cur = byClass.get(cls) || { present: 0, total: 0 };
      cur.total += 1;
      if (a.status === 'Present' || a.status === 'Late') cur.present += 1;
      byClass.set(cls, cur);
    }
    return Array.from(byClass.entries()).map(([label, stat]) => ({
      label,
      value: stat.total > 0 ? Math.round((stat.present / stat.total) * 100) : 0,
    }));
  }, [studentAttendance, today]);

  const examSubjectData = useMemo(() => {
    const bySub = new Map<string, { sum: number; count: number }>();
    for (const r of examinationResults) {
      const pct = r.maxMarks > 0 ? (r.marksObtained / r.maxMarks) * 100 : 0;
      const cur = bySub.get(r.subject) || { sum: 0, count: 0 };
      cur.sum += pct;
      cur.count += 1;
      bySub.set(r.subject, cur);
    }
    return Array.from(bySub.entries()).map(([label, s]) => ({
      label: label.slice(0, 8),
      value: Math.round(s.sum / s.count),
      hint: `${label}: ${Math.round(s.sum / s.count)}% average`,
    }));
  }, [examinationResults]);

  const widgetOrder = (
    userPreferences.widgetOrder?.length ? userPreferences.widgetOrder : DEFAULT_WIDGET_ORDER
  ).filter((id) => id !== 'fee_collection');
  const hiddenWidgets = userPreferences.hiddenWidgets || [];

  const updateWidgetPrefs = async (nextOrder: string[], nextHidden: string[]) => {
    if (!firebaseUser) return;
    await saveRecord('user_preferences', firebaseUser.uid, {
      uid: firebaseUser.uid,
      widgetOrder: nextOrder,
      hiddenWidgets: nextHidden,
      updatedAt: new Date().toISOString(),
    });
  };

  const moveWidget = (id: string, dir: -1 | 1) => {
    const idx = widgetOrder.indexOf(id);
    if (idx < 0) return;
    const target = idx + dir;
    if (target < 0 || target >= widgetOrder.length) return;
    const copy = [...widgetOrder];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed);
    updateWidgetPrefs(copy, hiddenWidgets);
  };

  const toggleWidget = (id: string) => {
    const nextHidden = hiddenWidgets.includes(id)
      ? hiddenWidgets.filter((w) => w !== id)
      : [...hiddenWidgets, id];
    updateWidgetPrefs(widgetOrder, nextHidden);
  };

  const handleSeedDatabase = async () => {
    setSeeding(true);
    try {
      await seedSchoolDemonstrationData(currentUser?.displayName || 'Administrator');
      await logAudit('SEED_DEMO_DATA', 'Dashboard', 'school_dataset', 'Loaded demonstration dataset for Al-Furkhan MMV');
      notify('Demonstration school records loaded into Firestore', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load sample records', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const kpiCards: KpiCardItem[] = [
    {
      label: 'Total Students',
      value: metrics.totalStudents,
      sub: `${metrics.activeStudents} Active · ${metrics.totalClasses} classes`,
      trend: 'Enrolled',
      accentHex: '#64B5F6',
      glowRgba: 'transparent',
      icon: <GraduationCap size={18} strokeWidth={1.85} style={{ color: '#93C5FD' }} />,
      action: () => onNavigate('students'),
    },
    {
      label: 'Total Teachers',
      value: metrics.totalTeachers,
      sub: 'Academic Faculty',
      trend: 'Faculty',
      accentHex: '#E5B842',
      glowRgba: 'transparent',
      icon: <BookOpenCheck size={18} strokeWidth={1.85} style={{ color: '#F2C94C' }} />,
      action: () => onNavigate('teachers'),
    },
    {
      label: "Today's Attendance",
      value: `${metrics.attPct}%`,
      sub: `${metrics.todayMarked} Daily Registers`,
      trend: metrics.todayMarked > 0 ? 'Recorded' : 'Pending',
      accentHex: '#64B5F6',
      glowRgba: 'transparent',
      icon: <ClipboardCheck size={18} strokeWidth={1.85} style={{ color: '#93C5FD' }} />,
      action: () => onNavigate('attendance'),
    },
    {
      label: 'Present Students',
      value: metrics.presentToday,
      sub: 'Attending Today',
      trend: 'Present',
      accentHex: '#4ADE80',
      glowRgba: 'transparent',
      icon: <UserCheck size={18} strokeWidth={1.85} style={{ color: '#6EE7B7' }} />,
      action: () => onNavigate('attendance'),
    },
    {
      label: 'Absent Students',
      value: metrics.absentToday,
      sub: 'Excused & Unexcused',
      trend: 'Absent',
      accentHex: '#FCA5A5',
      glowRgba: 'transparent',
      icon: <UserX size={18} strokeWidth={1.85} style={{ color: '#FCA5A5' }} />,
      action: () => onNavigate('attendance'),
    },
    {
      label: 'Upcoming Examinations',
      value: metrics.upcomingExamsCount,
      sub: `${examinationResults.length} Mark Entries`,
      trend: 'Scheduled',
      accentHex: '#E5B842',
      glowRgba: 'transparent',
      icon: <FileSpreadsheet size={18} strokeWidth={1.85} style={{ color: '#F2C94C' }} />,
      action: () => onNavigate('examinations'),
    },
  ];

  const cardClass = 'glass-card p-5';

  const renderWidget = (id: string) => {
    if (hiddenWidgets.includes(id)) return null;

    switch (id) {
      case 'kpis':
        return (
          <div key={id} className="col-span-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {kpiCards.map((kpi) => (
              <button
                key={kpi.label}
                type="button"
                onClick={kpi.action}
                className="glass-card glass-card-interactive p-5 text-left cursor-pointer"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="glass-icon-ring w-10 h-10 shrink-0">
                    {kpi.icon}
                  </div>
                  <span className="text-[11px] font-medium text-[var(--af-muted)] tracking-wide">
                    {kpi.trend}
                  </span>
                </div>

                <div className="mt-4">
                  <div className="text-2xl font-display font-bold tabular-nums text-[var(--af-heading)] leading-tight tracking-tight">
                    {kpi.value}
                  </div>
                  <div className="text-xs font-medium text-[var(--af-heading)] opacity-90 mt-1">
                    {kpi.label}
                  </div>
                  <div className="text-[11px] text-[var(--af-muted)] mt-0.5 truncate">
                    {kpi.sub}
                  </div>
                </div>
              </button>
            ))}
          </div>
        );

      case 'students_by_grade':
        return (
          <div key={id} className={cardClass}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[var(--af-heading)]">Student Statistics by Grade</h3>
              <span className="text-xs text-[var(--af-muted)] tabular-nums">{students.length} total</span>
            </div>
            <SimpleBarChart
              data={studentsByGradeData}
              primaryColor="#4BA3E3"
              styleVariant={themeSettings.chartStyle}
            />
          </div>
        );

      case 'gender_distribution':
        return (
          <div key={id} className={cardClass}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[var(--af-heading)]">Student Gender Distribution</h3>
              <span className="text-xs text-[var(--af-muted)]">Enrolled</span>
            </div>
            <DonutBreakdownChart
              segments={genderSegments}
              centerLabel="Students"
              centerValue={String(students.length)}
            />
          </div>
        );

      case 'monthly_attendance':
        return (
          <div key={id} className={cardClass}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[var(--af-heading)]">Attendance Overview (Monthly)</h3>
              <span className="text-xs text-[var(--af-muted)]">Rate %</span>
            </div>
            <SimpleBarChart
              data={monthlyAttendanceData}
              primaryColor="#2FB673"
              unit="%"
              styleVariant={themeSettings.chartStyle}
            />
          </div>
        );

      case 'class_attendance':
        return (
          <div key={id} className={cardClass}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[var(--af-heading)]">Class-wise Attendance ({today})</h3>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="text-xs font-medium cursor-pointer"
                style={{ color: 'var(--af-link)' }}
              >
                Mark Daily
              </button>
            </div>
            <SimpleBarChart
              data={classAttendanceData}
              primaryColor="#E5B842"
              unit="%"
              styleVariant={themeSettings.chartStyle}
            />
          </div>
        );

      case 'exam_performance':
        return (
          <div key={id} className={cardClass}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[var(--af-heading)]">Examination Performance</h3>
              <button
                type="button"
                onClick={() => onNavigate('results')}
                className="text-xs font-medium cursor-pointer"
                style={{ color: 'var(--af-link)' }}
              >
                View Results
              </button>
            </div>
            <SimpleBarChart
              data={examSubjectData}
              primaryColor="#78C268"
              unit="%"
              styleVariant={themeSettings.chartStyle}
            />
          </div>
        );

      case 'recent_admissions':
        return (
          <div key={id} className={cardClass}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[var(--af-heading)]">Recent Activities & Admissions</h3>
              <button
                type="button"
                onClick={() => onNavigate('students')}
                className="text-xs font-semibold cursor-pointer"
                style={{ color: 'var(--af-secondary)' }}
              >
                Student Directory
              </button>
            </div>
            <div className="divide-y divide-[var(--af-border)]">
              {students.slice(0, 5).map((st) => (
                <div key={st.id} className="py-2.5 flex items-center justify-between text-xs gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--af-heading)] truncate">{st.fullName}</div>
                    <div className="text-[var(--af-muted)]">
                      {st.admissionNumber} · {st.className}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--af-muted)]">
                    {st.admissionDate || '2026'}
                  </span>
                </div>
              ))}
              {students.length === 0 && (
                <p className="py-6 text-xs text-[var(--af-muted)] text-center">No student records yet.</p>
              )}
            </div>
          </div>
        );

      case 'upcoming_events':
        return (
          <div key={id} className={cardClass}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[var(--af-heading)]">Upcoming Events</h3>
              <button
                type="button"
                onClick={() => onNavigate('events')}
                className="text-xs font-semibold cursor-pointer"
                style={{ color: 'var(--af-accent)' }}
              >
                Calendar
              </button>
            </div>
            <div className="divide-y divide-[var(--af-border)]">
              {schoolEvents.slice(0, 5).map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-center justify-between text-xs gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--af-heading)] truncate">{ev.title}</div>
                    <div className="text-[var(--af-muted)]">
                      {ev.category} · {ev.location || 'Main Campus'}
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-[11px] shrink-0 text-[var(--af-muted)]">
                    {ev.date}
                  </span>
                </div>
              ))}
              {schoolEvents.length === 0 && (
                <p className="py-6 text-xs text-[var(--af-muted)] text-center">No upcoming events scheduled.</p>
              )}
            </div>
          </div>
        );

      case 'upcoming_exams':
        return (
          <div key={id} className={cardClass}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[var(--af-heading)]">Examinations</h3>
              <button
                type="button"
                onClick={() => onNavigate('examinations')}
                className="text-xs font-semibold cursor-pointer"
                style={{ color: 'var(--af-accent)' }}
              >
                Manage Exams
              </button>
            </div>
            <div className="divide-y divide-[var(--af-border)]">
              {examinations.slice(0, 5).map((ex) => (
                <div key={ex.id} className="py-2.5 flex items-center justify-between text-xs gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--af-heading)] truncate">{ex.title}</div>
                    <div className="text-[var(--af-muted)]">
                      {ex.grade} {ex.className || ''} · {ex.status}
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-[11px] shrink-0 text-[var(--af-muted)]">
                    {ex.examDate || 'TBA'}
                  </span>
                </div>
              ))}
              {examinations.length === 0 && (
                <p className="py-6 text-xs text-[var(--af-muted)] text-center">No examinations configured yet.</p>
              )}
            </div>
          </div>
        );

      case 'recent_notifications':
        return (
          <div key={id} className={cardClass}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[var(--af-heading)]">Quick Actions & Notices</h3>
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="text-xs font-semibold cursor-pointer"
                style={{ color: 'var(--af-secondary)' }}
              >
                Notification Centre
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 mb-3">
              {[
                { label: 'Scan Attendance Sheet', nav: 'scanner' as NavSectionId },
                { label: 'Scan Marks Sheet', nav: 'scanner' as NavSectionId },
                { label: 'Register Student', nav: 'students' as NavSectionId },
                { label: 'Record Fee Payment', nav: 'fees' as NavSectionId },
              ].map((qa) => (
                <button
                  key={qa.label}
                  type="button"
                  onClick={() => onNavigate(qa.nav)}
                  className="px-3 py-2.5 text-xs font-medium rounded-xl border border-[var(--af-border)] bg-white/10 hover:bg-white/18 hover:border-[var(--af-accent)] text-[var(--af-heading)] text-left transition-all cursor-pointer"
                >
                  {qa.label}
                </button>
              ))}
            </div>
            <div className="divide-y divide-[var(--af-border)]">
              {notifications.slice(0, 3).map((n) => (
                <div key={n.id} className="py-2 text-xs">
                  <div className="font-medium text-[var(--af-heading)]">{n.title}</div>
                  <div className="text-[var(--af-muted)] truncate">{n.message}</div>
                </div>
              ))}
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Institutional Banner */}
      <div
        className="glass-card border-l-4 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
        style={{ borderLeftColor: 'var(--af-accent)' }}
      >
        <div className="flex items-center gap-4 min-w-0">
          <SchoolCrest logoDataUrl={schoolSettings.logoDataUrl} size={60} />
          <div className="min-w-0">
            <div className="text-[11px] font-semibold tracking-wider uppercase" style={{ color: 'var(--af-accent)' }}>
              {schoolSettings.subtitle} · Academic Year {schoolSettings.activeAcademicYear}
            </div>
            <h2 className="text-lg sm:text-xl font-display font-bold tracking-wide text-[var(--af-heading)] mt-0.5 truncate uppercase">
              {schoolSettings.schoolName}
            </h2>
            <p className="text-xs text-[var(--af-muted)]">
              School Administration &amp; Academic Overview
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isAdminRole && students.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedDatabase}
              className="af-btn-gold inline-flex items-center gap-2 px-3.5 py-2 text-xs rounded-xl cursor-pointer disabled:opacity-60"
            >
              <Database size={14} />
              <span>{seeding ? 'Loading Records...' : 'Load Demonstration Dataset'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCustomizing((v) => !v)}
            className="af-btn-glass inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-xl cursor-pointer"
          >
            <span>{customizing ? 'Done Customizing' : 'Customize Widgets'}</span>
          </button>
        </div>
      </div>

      {/* Widget Rearrangement & Visibility Panel */}
      {customizing && (
        <div className="glass-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-[var(--af-heading)]">
              Arrange, Hide, or Restore Dashboard Widgets
            </h3>
            <button
              type="button"
              onClick={() => updateWidgetPrefs(DEFAULT_WIDGET_ORDER, [])}
              className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
              style={{ color: 'var(--af-accent)' }}
            >
              <RotateCcw size={13} />
              <span>Restore Default Layout</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {widgetOrder.map((wId, idx) => {
              const hidden = hiddenWidgets.includes(wId);
              return (
                <div
                  key={wId}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--af-border)] bg-white/5 text-xs"
                >
                  <span className={`truncate ${hidden ? 'opacity-45 line-through' : ''}`}>
                    {WIDGET_LABELS[wId] || wId}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveWidget(wId, -1)}
                      className="p-1 rounded hover:bg-white/15 disabled:opacity-30 cursor-pointer"
                      title="Move up"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      disabled={idx === widgetOrder.length - 1}
                      onClick={() => moveWidget(wId, 1)}
                      className="p-1 rounded hover:bg-white/15 disabled:opacity-30 cursor-pointer"
                      title="Move down"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleWidget(wId)}
                      className="p-1 rounded hover:bg-white/15 cursor-pointer"
                      title={hidden ? 'Show widget' : 'Hide widget'}
                    >
                      {hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Customizable Grid of Dashboard Widgets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {widgetOrder.map((wId) => renderWidget(wId))}
      </div>
    </div>
  );
};
