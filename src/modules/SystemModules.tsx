import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCheck,
  Download,
  FileSpreadsheet,
  MailOpen,
  Printer,
  Send,
  Shield,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { ALL_MODULES, DEFAULT_ROLE_PERMISSIONS, useApp } from '../contexts/AppContext';
import { NAV_ITEMS } from '../components/AppShell';
import { SchoolCrest } from '../components/SchoolCrest';
import {
  AppUser,
  BOOTSTRAPPED_ADMIN_EMAIL,
  NavSectionId,
  RolePermission,
  SCHOOL_ID,
  SchoolNotification,
  UserRole,
} from '../types/school';
import { computeGrade, exportToCsv, exportToExcelHtml, formatLkr, sanitizeId } from '../lib/exportUtils';

const NOTIFICATION_CATEGORIES: SchoolNotification['category'][] = [
  'Admissions',
  'Attendance',
  'Examinations',
  'Events',
  'Fee Reminders',
  'Announcements',
];

export const NotificationsModule: React.FC = () => {
  const { notifications, currentUser, saveRecord, deleteRecord, logAudit, notify } = useApp();

  const [catFilter, setCatFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Unread' | 'Read'>('All');
  const [search, setSearch] = useState('');

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<SchoolNotification['category']>('Announcements');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const sorted = useMemo(() => {
    return [...notifications]
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .filter((n) => {
        if (catFilter !== 'All' && n.category !== catFilter) return false;
        if (statusFilter === 'Unread' && n.isRead) return false;
        if (statusFilter === 'Read' && !n.isRead) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            n.title.toLowerCase().includes(q) ||
            n.message.toLowerCase().includes(q) ||
            n.category.toLowerCase().includes(q)
          );
        }
        return true;
      });
  }, [notifications, catFilter, statusFilter, search]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setSending(true);
    try {
      const id = sanitizeId(`notif_${Date.now()}`);
      const record: Omit<SchoolNotification, 'id'> = {
        schoolId: SCHOOL_ID,
        title: title.trim(),
        category,
        message: message.trim(),
        isRead: false,
        createdBy: currentUser?.displayName || 'School Administration',
        createdAt: new Date().toISOString(),
      };
      await saveRecord('notifications', id, record as unknown as Record<string, unknown>);
      await logAudit('SEND_NOTIFICATION', 'Notifications', id, `${category}: ${title.trim()}`);
      notify('Notification published', 'success');
      setTitle('');
      setMessage('');
    } finally {
      setSending(false);
    }
  };

  const toggleRead = async (item: SchoolNotification) => {
    await saveRecord('notifications', item.id, {
      ...item,
      schoolId: SCHOOL_ID,
      isRead: !item.isRead,
    } as unknown as Record<string, unknown>);
  };

  const markAllRead = async () => {
    const unread = notifications.filter((n) => !n.isRead);
    if (unread.length === 0) return;
    await Promise.all(
      unread.map((n) =>
        saveRecord('notifications', n.id, {
          ...n,
          schoolId: SCHOOL_ID,
          isRead: true,
        } as unknown as Record<string, unknown>)
      )
    );
    notify(`Marked ${unread.length} notifications as read`, 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--af-heading)]">Notification Centre</h2>
          <p className="text-xs text-slate-500">
            School announcements, attendance alerts, fee reminders, and examination updates ({unreadCount} unread)
          </p>
        </div>
        <button
          type="button"
          onClick={markAllRead}
          disabled={unreadCount === 0}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--af-border)] hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
        >
          <CheckCheck size={15} />
          <span>Mark All Read</span>
        </button>
      </div>

      {/* Compose Form */}
      <form
        onSubmit={handleSend}
        className="af-card border border-[var(--af-border)] p-4 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs"
      >
        <div className="md:col-span-2">
          <label className="block font-medium mb-1">Announcement / Alert Title *</label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Second Term Examination Timetable Released"
            className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as SchoolNotification['category'])}
            className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          >
            {NOTIFICATION_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={sending}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-white rounded-lg font-medium cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: 'var(--af-primary)' }}
          >
            <Send size={14} />
            <span>{sending ? 'Sending...' : 'Publish Notice'}</span>
          </button>
        </div>
        <div className="md:col-span-4">
          <textarea
            required
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write message details for teachers, staff, and administration..."
            className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          />
        </div>
      </form>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {['All', ...NOTIFICATION_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`px-3 py-1.5 rounded-lg border cursor-pointer ${
                catFilter === cat ? 'text-white border-transparent' : 'border-[var(--af-border)]'
              }`}
              style={catFilter === cat ? { backgroundColor: 'var(--af-primary)' } : undefined}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | 'Unread' | 'Read')}
            className="px-3 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          >
            <option value="All">All Status</option>
            <option value="Unread">Unread Only</option>
            <option value="Read">Read Only</option>
          </select>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notifications..."
            className="px-3 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          />
        </div>
      </div>

      {/* List */}
      <div className="space-y-2.5">
        {sorted.length === 0 ? (
          <div className="af-card border border-[var(--af-border)] p-10 text-center text-xs text-slate-500">
            <Bell size={28} className="mx-auto mb-2 opacity-40" />
            No notifications match the current filters.
          </div>
        ) : (
          sorted.map((n) => (
            <div
              key={n.id}
              className={`af-card border p-4 flex items-start justify-between gap-4 ${
                n.isRead
                  ? 'border-[var(--af-border)] opacity-85'
                  : 'border-l-4 border-[var(--af-border)]'
              }`}
              style={!n.isRead ? { borderLeftColor: 'var(--af-primary)' } : undefined}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs mb-1">
                  <span className="font-semibold text-[var(--af-heading)] text-sm">{n.title}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-medium">
                    {n.category}
                  </span>
                  {!n.isRead && (
                    <span
                      className="text-[11px] font-semibold"
                      style={{ color: 'var(--af-link)' }}
                    >
                      Unread
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--af-body)] leading-relaxed">{n.message}</p>
                <div className="text-[11px] text-slate-400 mt-1.5">
                  {n.createdBy ? `By ${n.createdBy} · ` : ''}
                  {n.createdAt ? new Date(n.createdAt).toLocaleString() : ''}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleRead(n)}
                  title={n.isRead ? 'Mark as unread' : 'Mark as read'}
                  className="p-2 rounded-lg border border-[var(--af-border)] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <MailOpen size={14} />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteRecord('notifications', n.id);
                    notify('Notification deleted', 'info');
                  }}
                  title="Delete"
                  className="p-2 rounded-lg border border-[var(--af-border)] text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// =============================================================================
// REPORTS AND ANALYTICS MODULE (13 Report Types)
// =============================================================================

type ReportType =
  | 'Student Information'
  | 'Student Admissions'
  | 'Class-wise Students'
  | 'Gender Distribution'
  | 'Student Attendance'
  | 'Teacher Attendance'
  | 'Staff Attendance'
  | 'Examination Results'
  | 'Academic Performance'
  | 'Fee Collection (LKR)'
  | 'Outstanding Fees (LKR)'
  | 'Library'
  | 'Achievements';

const REPORT_TYPES: ReportType[] = [
  'Student Information',
  'Student Admissions',
  'Class-wise Students',
  'Gender Distribution',
  'Student Attendance',
  'Teacher Attendance',
  'Staff Attendance',
  'Examination Results',
  'Academic Performance',
  'Fee Collection (LKR)',
  'Outstanding Fees (LKR)',
  'Library',
  'Achievements',
];

export const ReportsModule: React.FC = () => {
  const {
    schoolSettings,
    students,
    teachers,
    staff,
    classes,
    subjects,
    academicYears,
    studentAttendance,
    employeeAttendance,
    examinations,
    examinationResults,
    payments,
    studentFees,
    libraryBooks,
    bookTransactions,
    achievements,
  } = useApp();

  const [reportType, setReportType] = useState<ReportType>('Student Information');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [academicYear, setAcademicYear] = useState('All');
  const [gradeFilter, setGradeFilter] = useState('All');
  const [classFilter, setClassFilter] = useState('All');
  const [subjectFilter, setSubjectFilter] = useState('All');

  const gradeOptions = useMemo(() => {
    const set = new Set<string>();
    classes.forEach((c) => set.add(c.grade));
    students.forEach((s) => set.add(s.grade));
    return ['All', ...Array.from(set).sort()];
  }, [classes, students]);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    classes.forEach((c) => {
      if (gradeFilter === 'All' || c.grade === gradeFilter) set.add(c.className);
    });
    students.forEach((s) => {
      if (gradeFilter === 'All' || s.grade === gradeFilter) set.add(s.className);
    });
    return ['All', ...Array.from(set).sort()];
  }, [classes, students, gradeFilter]);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    subjects.forEach((s) => set.add(s.name));
    examinationResults.forEach((r) => set.add(r.subject));
    return ['All', ...Array.from(set).sort()];
  }, [subjects, examinationResults]);

  const inDateRange = (dateStr?: string) => {
    if (!dateStr) return true;
    const d = dateStr.slice(0, 10);
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  };

  const reportData = useMemo((): {
    headers: string[];
    rows: Array<Array<string | number>>;
    summary: Array<{ label: string; value: string | number }>;
  } => {
    const filteredStudents = students.filter((s) => {
      if (academicYear !== 'All' && s.academicYear !== academicYear) return false;
      if (gradeFilter !== 'All' && s.grade !== gradeFilter) return false;
      if (classFilter !== 'All' && s.className !== classFilter) return false;
      return true;
    });

    switch (reportType) {
      case 'Student Information': {
        return {
          headers: ['Admission No', 'Full Name', 'Gender', 'Grade', 'Class', 'Guardian', 'Contact', 'Status'],
          rows: filteredStudents.map((s) => [
            s.admissionNumber,
            s.fullName,
            s.gender,
            s.grade,
            s.className,
            s.guardianName || s.fatherName || '-',
            s.guardianPhone || s.contactNumber || '-',
            s.status,
          ]),
          summary: [
            { label: 'Total Students', value: filteredStudents.length },
            { label: 'Active', value: filteredStudents.filter((s) => s.status === 'Active').length },
            { label: 'Archived/Transferred', value: filteredStudents.filter((s) => s.status !== 'Active').length },
          ],
        };
      }

      case 'Student Admissions': {
        const list = filteredStudents.filter((s) => inDateRange(s.admissionDate));
        return {
          headers: ['Admission Date', 'Admission No', 'Full Name', 'Grade', 'Class', 'Academic Year', 'Previous School', 'Status'],
          rows: list.map((s) => [
            s.admissionDate || '-',
            s.admissionNumber,
            s.fullName,
            s.grade,
            s.className,
            s.academicYear || schoolSettings.activeAcademicYear,
            s.previousSchool || '-',
            s.status,
          ]),
          summary: [
            { label: 'Admissions Matched', value: list.length },
            { label: 'Male', value: list.filter((s) => s.gender === 'Male').length },
            { label: 'Female', value: list.filter((s) => s.gender === 'Female').length },
          ],
        };
      }

      case 'Class-wise Students': {
        const map = new Map<string, { grade: string; className: string; total: number; male: number; female: number; teacher: string }>();
        classes.forEach((c) => {
          if (gradeFilter !== 'All' && c.grade !== gradeFilter) return;
          if (classFilter !== 'All' && c.className !== classFilter) return;
          map.set(c.className, {
            grade: c.grade,
            className: c.className,
            total: 0,
            male: 0,
            female: 0,
            teacher: c.classTeacherName || '-',
          });
        });
        filteredStudents.forEach((s) => {
          const cur = map.get(s.className) || {
            grade: s.grade,
            className: s.className,
            total: 0,
            male: 0,
            female: 0,
            teacher: s.classTeacher || '-',
          };
          cur.total += 1;
          if (s.gender === 'Male') cur.male += 1;
          if (s.gender === 'Female') cur.female += 1;
          map.set(s.className, cur);
        });
        const list = Array.from(map.values()).sort((a, b) => a.className.localeCompare(b.className));
        return {
          headers: ['Grade', 'Class', 'Class Teacher', 'Male', 'Female', 'Total Students'],
          rows: list.map((c) => [c.grade, c.className, c.teacher, c.male, c.female, c.total]),
          summary: [
            { label: 'Classes Listed', value: list.length },
            { label: 'Total Enrolled', value: list.reduce((acc, c) => acc + c.total, 0) },
          ],
        };
      }

      case 'Gender Distribution': {
        const byGrade = new Map<string, { male: number; female: number }>();
        filteredStudents.forEach((s) => {
          const entry = byGrade.get(s.grade) || { male: 0, female: 0 };
          if (s.gender === 'Male') entry.male += 1;
          else entry.female += 1;
          byGrade.set(s.grade, entry);
        });
        const list = Array.from(byGrade.entries()).sort((a, b) => a[0].localeCompare(b[0]));
        const totalM = list.reduce((a, [, v]) => a + v.male, 0);
        const totalF = list.reduce((a, [, v]) => a + v.female, 0);
        return {
          headers: ['Grade', 'Male Students', 'Female Students', 'Total', 'Male %', 'Female %'],
          rows: list.map(([grade, v]) => {
            const tot = v.male + v.female;
            return [
              grade,
              v.male,
              v.female,
              tot,
              tot ? `${Math.round((v.male / tot) * 100)}%` : '0%',
              tot ? `${Math.round((v.female / tot) * 100)}%` : '0%',
            ];
          }),
          summary: [
            { label: 'Total Male', value: totalM },
            { label: 'Total Female', value: totalF },
            { label: 'Combined Total', value: totalM + totalF },
          ],
        };
      }

      case 'Student Attendance': {
        const att = studentAttendance.filter((a) => {
          if (!inDateRange(a.date)) return false;
          if (gradeFilter !== 'All' && a.grade !== gradeFilter) return false;
          if (classFilter !== 'All' && a.className !== classFilter) return false;
          return true;
        });
        const present = att.filter((a) => a.status === 'Present').length;
        const late = att.filter((a) => a.status === 'Late').length;
        const absent = att.filter((a) => a.status === 'Absent').length;
        return {
          headers: ['Date', 'Admission No', 'Student Name', 'Class', 'Session', 'Status', 'Source'],
          rows: att.map((a) => [
            a.date,
            a.admissionNumber || '-',
            a.studentName || '-',
            a.className || '-',
            a.session,
            a.status,
            a.source || 'Manual',
          ]),
          summary: [
            { label: 'Records', value: att.length },
            { label: 'Present / Late', value: present + late },
            { label: 'Absent', value: absent },
            { label: 'Attendance Rate', value: att.length ? `${Math.round(((present + late) / att.length) * 100)}%` : '0%' },
          ],
        };
      }

      case 'Teacher Attendance': {
        const att = employeeAttendance.filter(
          (a) => a.employeeType === 'Teacher' && inDateRange(a.date)
        );
        return {
          headers: ['Date', 'Employee ID', 'Teacher Name', 'Status', 'Recorded By'],
          rows: att.map((a) => {
            const t = teachers.find((x) => x.id === a.employeeId || x.employeeId === a.employeeId);
            return [a.date, t?.employeeId || a.employeeId, a.employeeName || t?.fullName || '-', a.status, a.markedBy || '-'];
          }),
          summary: [
            { label: 'Total Entries', value: att.length },
            { label: 'Present', value: att.filter((a) => a.status === 'Present').length },
            { label: 'Leave / Absent', value: att.filter((a) => a.status === 'Absent' || a.status === 'Leave').length },
          ],
        };
      }

      case 'Staff Attendance': {
        const att = employeeAttendance.filter(
          (a) => a.employeeType === 'Staff' && inDateRange(a.date)
        );
        return {
          headers: ['Date', 'Employee ID', 'Staff Member', 'Status', 'Recorded By'],
          rows: att.map((a) => {
            const st = staff.find((x) => x.id === a.employeeId || x.employeeId === a.employeeId);
            return [a.date, st?.employeeId || a.employeeId, a.employeeName || st?.fullName || '-', a.status, a.markedBy || '-'];
          }),
          summary: [
            { label: 'Total Entries', value: att.length },
            { label: 'Present', value: att.filter((a) => a.status === 'Present').length },
            { label: 'Leave / Absent', value: att.filter((a) => a.status === 'Absent' || a.status === 'Leave').length },
          ],
        };
      }

      case 'Examination Results': {
        const res = examinationResults.filter((r) => {
          const exam = examinations.find((e) => e.id === r.examId);
          if (academicYear !== 'All' && exam?.academicYear && exam.academicYear !== academicYear) return false;
          if (gradeFilter !== 'All' && (r.grade || exam?.grade) !== gradeFilter) return false;
          if (classFilter !== 'All' && (r.className || exam?.className) !== classFilter) return false;
          if (subjectFilter !== 'All' && r.subject !== subjectFilter) return false;
          if (!inDateRange(exam?.examDate)) return false;
          return true;
        });
        const avg = res.length
          ? Math.round(res.reduce((acc, r) => acc + (r.maxMarks ? (r.marksObtained / r.maxMarks) * 100 : 0), 0) / res.length)
          : 0;
        return {
          headers: ['Examination', 'Adm No', 'Student Name', 'Class', 'Subject', 'Marks', 'Max', 'Grade', 'Source'],
          rows: res.map((r) => [
            r.examTitle || examinations.find((e) => e.id === r.examId)?.title || '-',
            r.admissionNumber || '-',
            r.studentName || '-',
            r.className || '-',
            r.subject,
            r.marksObtained,
            r.maxMarks,
            r.gradeLetter || computeGrade(r.marksObtained, r.maxMarks, schoolSettings.gradingScale),
            r.source || 'Manual',
          ]),
          summary: [
            { label: 'Mark Entries', value: res.length },
            { label: 'Average Score', value: `${avg}%` },
          ],
        };
      }

      case 'Academic Performance': {
        const res = examinationResults.filter((r) => {
          if (gradeFilter !== 'All' && r.grade !== gradeFilter) return false;
          if (classFilter !== 'All' && r.className !== classFilter) return false;
          if (subjectFilter !== 'All' && r.subject !== subjectFilter) return false;
          return true;
        });
        const bySubj = new Map<string, number[]>();
        res.forEach((r) => {
          const pct = r.maxMarks > 0 ? Math.round((r.marksObtained / r.maxMarks) * 100) : 0;
          const arr = bySubj.get(r.subject) || [];
          arr.push(pct);
          bySubj.set(r.subject, arr);
        });
        const rows = Array.from(bySubj.entries()).map(([subj, scores]) => {
          const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
          const high = Math.max(...scores);
          const low = Math.min(...scores);
          const passes = scores.filter((s) => s >= (schoolSettings.passMark || 35)).length;
          return [
            subj,
            scores.length,
            `${avg}%`,
            `${high}%`,
            `${low}%`,
            `${Math.round((passes / scores.length) * 100)}%`,
          ];
        });
        return {
          headers: ['Subject', 'Entries', 'Average %', 'Highest %', 'Lowest %', 'Pass Rate'],
          rows,
          summary: [
            { label: 'Subjects Analyzed', value: rows.length },
            { label: 'Pass Threshold', value: `${schoolSettings.passMark || 35}%` },
          ],
        };
      }

      case 'Fee Collection (LKR)': {
        const list = payments.filter((p) => inDateRange(p.paidDate));
        const total = list.reduce((sum, p) => sum + (p.amountLkr || 0), 0);
        return {
          headers: ['Paid Date', 'Receipt No', 'Admission No', 'Student Name', 'Category', 'Method', 'Amount (LKR)', 'Collected By'],
          rows: list.map((p) => [
            p.paidDate,
            p.receiptNumber,
            p.admissionNumber || '-',
            p.studentName || '-',
            p.category || '-',
            p.method,
            formatLkr(p.amountLkr),
            p.collectedBy || '-',
          ]),
          summary: [
            { label: 'Payments', value: list.length },
            { label: 'Total Collected', value: formatLkr(total) },
          ],
        };
      }

      case 'Outstanding Fees (LKR)': {
        const list = studentFees.filter((f) => {
          if (f.status === 'Paid' || f.status === 'Waived') return false;
          if (classFilter !== 'All' && f.className !== classFilter) return false;
          return true;
        });
        const totalDue = list.reduce(
          (sum, f) => sum + Math.max(0, (f.amountLkr || 0) - (f.discountLkr || 0) - (f.paidLkr || 0)),
          0
        );
        return {
          headers: ['Admission No', 'Student Name', 'Class', 'Fee Category', 'Total (LKR)', 'Paid (LKR)', 'Balance Due (LKR)', 'Due Date', 'Status'],
          rows: list.map((f) => {
            const bal = Math.max(0, (f.amountLkr || 0) - (f.discountLkr || 0) - (f.paidLkr || 0));
            return [
              f.admissionNumber || '-',
              f.studentName || '-',
              f.className || '-',
              f.category,
              formatLkr(f.amountLkr),
              formatLkr(f.paidLkr || 0),
              formatLkr(bal),
              f.dueDate || '-',
              f.status,
            ];
          }),
          summary: [
            { label: 'Open Invoices', value: list.length },
            { label: 'Total Outstanding', value: formatLkr(totalDue) },
          ],
        };
      }

      case 'Library': {
        const tx = bookTransactions.filter((t) => inDateRange(t.borrowDate));
        const totalCopies = libraryBooks.reduce((s, b) => s + (b.totalCopies || 0), 0);
        const availCopies = libraryBooks.reduce((s, b) => s + (b.availableCopies || 0), 0);
        return {
          headers: ['Book Title', 'Borrower', 'Borrow Date', 'Due Date', 'Return Date', 'Status'],
          rows: tx.map((t) => [
            t.bookTitle || '-',
            t.borrowerName,
            t.borrowDate,
            t.dueDate,
            t.returnDate || '-',
            t.status,
          ]),
          summary: [
            { label: 'Catalog Titles', value: libraryBooks.length },
            { label: 'Copies Available', value: `${availCopies} / ${totalCopies}` },
            { label: 'Active Loans', value: tx.filter((t) => t.status !== 'Returned').length },
          ],
        };
      }

      case 'Achievements': {
        const list = achievements.filter((a) => {
          if (!inDateRange(a.date)) return false;
          if (classFilter !== 'All' && a.className !== classFilter) return false;
          return true;
        });
        return {
          headers: ['Date', 'Student Name', 'Class', 'Achievement Title', 'Category', 'Description'],
          rows: list.map((a) => [
            a.date,
            a.studentName,
            a.className || '-',
            a.title,
            a.category,
            a.description || '-',
          ]),
          summary: [{ label: 'Total Achievements', value: list.length }],
        };
      }
    }
  }, [
    reportType,
    students,
    teachers,
    staff,
    classes,
    studentAttendance,
    employeeAttendance,
    examinations,
    examinationResults,
    payments,
    studentFees,
    libraryBooks,
    bookTransactions,
    achievements,
    academicYear,
    gradeFilter,
    classFilter,
    subjectFilter,
    dateFrom,
    dateTo,
    schoolSettings,
  ]);

  const safeSlug = reportType.toLowerCase().replace(/[^a-z0-9]+/g, '_');

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--af-heading)]">Reports &amp; Analytics</h2>
          <p className="text-xs text-slate-500">
            Generate, filter, export (CSV / Excel), and print institutional reports from live records
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => exportToCsv(`alfurkhan_${safeSlug}`, reportData.headers, reportData.rows)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--af-border)] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download size={14} />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() =>
              exportToExcelHtml(
                `alfurkhan_${safeSlug}`,
                `${schoolSettings.schoolName} — ${reportType}`,
                reportData.headers,
                reportData.rows
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--af-border)] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <FileSpreadsheet size={14} />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-white rounded-lg cursor-pointer font-medium"
            style={{ backgroundColor: 'var(--af-primary)' }}
          >
            <Printer size={14} />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Report Selector */}
      <div className="no-print flex flex-wrap gap-1.5 text-xs">
        {REPORT_TYPES.map((rt) => (
          <button
            key={rt}
            type="button"
            onClick={() => setReportType(rt)}
            className={`px-3 py-1.5 rounded-lg border cursor-pointer transition-colors ${
              reportType === rt
                ? 'text-white border-transparent font-medium'
                : 'border-[var(--af-border)] hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
            style={reportType === rt ? { backgroundColor: 'var(--af-primary)' } : undefined}
          >
            {rt}
          </button>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="no-print af-card border border-[var(--af-border)] p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
        <div>
          <label className="block font-medium mb-1">From Date</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">To Date</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          />
        </div>
        <div>
          <label className="block font-medium mb-1">Academic Year</label>
          <select
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          >
            <option value="All">All Years</option>
            {academicYears.map((y) => (
              <option key={y.id} value={y.name}>{y.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-medium mb-1">Grade</label>
          <select
            value={gradeFilter}
            onChange={(e) => {
              setGradeFilter(e.target.value);
              setClassFilter('All');
            }}
            className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          >
            {gradeOptions.map((g) => (
              <option key={g} value={g}>{g === 'All' ? 'All Grades' : g}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-medium mb-1">Class</label>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          >
            {classOptions.map((c) => (
              <option key={c} value={c}>{c === 'All' ? 'All Classes' : c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-medium mb-1">Subject</label>
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          >
            {subjectOptions.map((s) => (
              <option key={s} value={s}>{s === 'All' ? 'All Subjects' : s}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Printable Report Surface */}
      <div className="print-area af-card border border-[var(--af-border)] p-5 space-y-4">
        <div className="flex items-center justify-between gap-4 border-b-2 pb-4" style={{ borderColor: 'var(--af-primary)' }}>
          <div className="flex items-center gap-3">
            <SchoolCrest logoDataUrl={schoolSettings.logoDataUrl} size={52} />
            <div>
              <h3 className="font-display font-bold text-base tracking-wide text-[var(--af-heading)] uppercase">
                {schoolSettings.schoolName}
              </h3>
              <p className="text-xs text-slate-500">
                {schoolSettings.subtitle} · Official Report: {reportType}
              </p>
            </div>
          </div>
          <div className="text-right text-xs text-slate-500 tabular-nums">
            <div>Generated: {new Date().toLocaleDateString()}</div>
            <div>Rows: {reportData.rows.length}</div>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {reportData.summary.map((s) => (
            <div key={s.label} className="p-3 rounded-lg border border-[var(--af-border)]">
              <div className="text-[11px] text-slate-500">{s.label}</div>
              <div className="text-lg font-semibold text-[var(--af-heading)] tabular-nums mt-0.5">
                {s.value}
              </div>
            </div>
          ))}
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-[var(--af-border)] text-slate-500">
              <tr>
                {reportData.headers.map((h) => (
                  <th key={h} className="py-2.5 px-3 font-medium whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--af-border)]">
              {reportData.rows.length === 0 ? (
                <tr>
                  <td colSpan={reportData.headers.length} className="py-8 text-center text-slate-500">
                    No records match the selected filters for {reportType}.
                  </td>
                </tr>
              ) : (
                reportData.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="py-2 px-3 tabular-nums whitespace-nowrap">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// USER MANAGEMENT, 8 ROLES PERMISSIONS MATRIX & AUDIT LOGS
// =============================================================================

const ALL_ROLES: UserRole[] = [
  'Super Administrator',
  'Principal',
  'Vice Principal',
  'Section Head',
  'Teacher',
  'Accountant',
  'Librarian',
  'Administrative Staff',
];

export const UserManagementModule: React.FC = () => {
  const {
    users,
    rolePermissions,
    auditLogs,
    classes,
    isBootstrappedAdmin,
    currentUser,
    saveRecord,
    logAudit,
    notify,
  } = useApp();

  const [tab, setTab] = useState<'users' | 'roles' | 'audit'>('users');
  const [selectedRole, setSelectedRole] = useState<UserRole>('Teacher');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditModuleFilter, setAuditModuleFilter] = useState('All');

  const currentRoleDef: RolePermission = useMemo(() => {
    const existing = rolePermissions.find((r) => r.role === selectedRole);
    if (existing) return existing;
    return {
      id: sanitizeId(selectedRole),
      role: selectedRole,
      modules: DEFAULT_ROLE_PERMISSIONS[selectedRole] || ['dashboard'],
      canApproveScans: ['Super Administrator', 'Principal', 'Vice Principal', 'Section Head', 'Teacher'].includes(selectedRole),
      canManageFinance: ['Super Administrator', 'Principal', 'Accountant'].includes(selectedRole),
      canManageUsers: ['Super Administrator', 'Principal'].includes(selectedRole),
      schoolId: SCHOOL_ID,
    };
  }, [rolePermissions, selectedRole]);

  const handleUpdateUser = async (
    user: AppUser,
    updates: Partial<Pick<AppUser, 'role' | 'status' | 'assignedClasses'>>
  ) => {
    if (user.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
      notify('Primary Super Administrator account cannot be suspended or demoted', 'error');
      return;
    }
    const payload: AppUser = {
      ...user,
      ...updates,
      schoolId: SCHOOL_ID,
      updatedAt: new Date().toISOString(),
    };
    await saveRecord('users', user.id, payload as unknown as Record<string, unknown>);
    await logAudit(
      'UPDATE_USER_ACCESS',
      'User Management',
      user.id,
      `Updated ${user.email}: role=${payload.role}, status=${payload.status}`
    );
    notify(`Updated access for ${user.displayName}`, 'success');
  };

  const toggleRoleModule = async (modId: NavSectionId) => {
    if (selectedRole === 'Super Administrator') {
      notify('Super Administrator always retains full access to all modules', 'info');
      return;
    }
    const has = currentRoleDef.modules.includes(modId);
    const nextModules = has
      ? currentRoleDef.modules.filter((m) => m !== modId)
      : [...currentRoleDef.modules, modId];
    const docId = sanitizeId(selectedRole);
    const payload: RolePermission = {
      ...currentRoleDef,
      id: docId,
      modules: nextModules,
      schoolId: SCHOOL_ID,
      updatedAt: new Date().toISOString(),
    };
    await saveRecord('roles', docId, payload as unknown as Record<string, unknown>);
    await logAudit('UPDATE_ROLE_PERMISSIONS', 'User Management', docId, `${selectedRole}: toggled ${modId}`);
  };

  const toggleRoleFlag = async (flag: 'canApproveScans' | 'canManageFinance' | 'canManageUsers') => {
    if (selectedRole === 'Super Administrator') return;
    const docId = sanitizeId(selectedRole);
    const payload: RolePermission = {
      ...currentRoleDef,
      id: docId,
      [flag]: !currentRoleDef[flag],
      schoolId: SCHOOL_ID,
      updatedAt: new Date().toISOString(),
    };
    await saveRecord('roles', docId, payload as unknown as Record<string, unknown>);
    await logAudit('UPDATE_ROLE_CAPABILITY', 'User Management', docId, `${selectedRole}: ${flag}=${!currentRoleDef[flag]}`);
    notify(`Updated ${selectedRole} permissions`, 'success');
  };

  const resetRoleDefaults = async () => {
    const docId = sanitizeId(selectedRole);
    const payload: RolePermission = {
      id: docId,
      role: selectedRole,
      modules: DEFAULT_ROLE_PERMISSIONS[selectedRole] || ALL_MODULES,
      canApproveScans: ['Super Administrator', 'Principal', 'Vice Principal', 'Section Head', 'Teacher'].includes(selectedRole),
      canManageFinance: ['Super Administrator', 'Principal', 'Accountant'].includes(selectedRole),
      canManageUsers: ['Super Administrator', 'Principal'].includes(selectedRole),
      schoolId: SCHOOL_ID,
      updatedAt: new Date().toISOString(),
    };
    await saveRecord('roles', docId, payload as unknown as Record<string, unknown>);
    await logAudit('RESET_ROLE_DEFAULTS', 'User Management', docId, `Reset defaults for ${selectedRole}`);
    notify(`Restored default permissions for ${selectedRole}`, 'success');
  };

  const auditModules = useMemo(() => {
    const set = new Set<string>();
    auditLogs.forEach((l) => set.add(l.module));
    return ['All', ...Array.from(set).sort()];
  }, [auditLogs]);

  const filteredLogs = useMemo(() => {
    return [...auditLogs]
      .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
      .filter((l) => {
        if (auditModuleFilter !== 'All' && l.module !== auditModuleFilter) return false;
        if (auditSearch.trim()) {
          const q = auditSearch.toLowerCase();
          return (
            l.action.toLowerCase().includes(q) ||
            (l.actorName || '').toLowerCase().includes(q) ||
            (l.actorEmail || '').toLowerCase().includes(q) ||
            (l.details || '').toLowerCase().includes(q)
          );
        }
        return true;
      });
  }, [auditLogs, auditModuleFilter, auditSearch]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--af-heading)]">
            User Management, Roles &amp; Audit Logs
          </h2>
          <p className="text-xs text-slate-500">
            Manage authorized school accounts, 8 configurable role profiles, and immutable security audit history
          </p>
        </div>
        <div className="flex gap-1.5 text-xs">
          {[
            { id: 'users', label: 'User Accounts', icon: UserCheck },
            { id: 'roles', label: 'Roles & Permissions', icon: Shield },
            { id: 'audit', label: 'Audit Logs', icon: FileSpreadsheet },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as 'users' | 'roles' | 'audit')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border cursor-pointer ${
                tab === t.id ? 'text-white border-transparent font-medium' : 'border-[var(--af-border)]'
              }`}
              style={tab === t.id ? { backgroundColor: 'var(--af-primary)' } : undefined}
            >
              <t.icon size={14} />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {!isBootstrappedAdmin && (
        <div className="af-card border border-[var(--af-border)] p-4 text-xs text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/20">
          Directory-wide user accounts and audit logs are restricted to the Super Administrator ({BOOTSTRAPPED_ADMIN_EMAIL}).
          Signed in as <strong>{currentUser?.email}</strong> ({currentUser?.role}).
        </div>
      )}

      {tab === 'users' && (
        <div className="af-card border border-[var(--af-border)] overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-[var(--af-border)] text-slate-500">
              <tr>
                <th className="py-3 px-4 font-medium">User</th>
                <th className="py-3 px-4 font-medium">Email</th>
                <th className="py-3 px-4 font-medium">Role</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Assigned Classes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--af-border)]">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No user accounts loaded yet.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isBootstrap = u.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
                  return (
                    <tr key={u.id}>
                      <td className="py-2.5 px-4 font-medium text-[var(--af-heading)]">
                        {u.displayName}
                        {isBootstrap && (
                          <span className="ml-2 text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--af-success)' }}>
                            Primary Admin
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-slate-500">{u.email}</td>
                      <td className="py-2.5 px-4">
                        <select
                          disabled={isBootstrap || !isBootstrappedAdmin}
                          value={u.role}
                          onChange={(e) => handleUpdateUser(u, { role: e.target.value as UserRole })}
                          className="px-2.5 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)] disabled:opacity-60"
                        >
                          {ALL_ROLES.map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          disabled={isBootstrap || !isBootstrappedAdmin}
                          value={u.status}
                          onChange={(e) =>
                            handleUpdateUser(u, { status: e.target.value as AppUser['status'] })
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)] disabled:opacity-60"
                        >
                          <option value="Active">Active</option>
                          <option value="Pending">Pending</option>
                          <option value="Suspended">Suspended</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-4">
                        <input
                          type="text"
                          disabled={!isBootstrappedAdmin}
                          defaultValue={(u.assignedClasses || []).join(', ')}
                          placeholder={classes.slice(0, 3).map((c) => c.className).join(', ') || '10-A, 10-B'}
                          onBlur={(e) => {
                            const list = e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean);
                            if (list.join(',') !== (u.assignedClasses || []).join(',')) {
                              handleUpdateUser(u, { assignedClasses: list });
                            }
                          }}
                          className="w-44 px-2.5 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)] disabled:opacity-60"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'roles' && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
          <div className="af-card border border-[var(--af-border)] p-3 space-y-1">
            <div className="text-xs font-semibold text-[var(--af-heading)] px-2 py-1.5">
              Select Role Profile
            </div>
            {ALL_ROLES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setSelectedRole(r)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs cursor-pointer ${
                  selectedRole === r
                    ? 'text-white font-medium'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
                style={selectedRole === r ? { backgroundColor: 'var(--af-primary)' } : undefined}
              >
                {r}
              </button>
            ))}
          </div>

          <div className="lg:col-span-3 af-card border border-[var(--af-border)] p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--af-border)] pb-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--af-heading)]">
                  {selectedRole} Permissions
                </h3>
                <p className="text-xs text-slate-500">
                  {currentRoleDef.modules.length} of {NAV_ITEMS.length} modules enabled
                </p>
              </div>
              {selectedRole !== 'Super Administrator' && (
                <button
                  type="button"
                  onClick={resetRoleDefaults}
                  className="px-3 py-1.5 text-xs rounded-lg border border-[var(--af-border)] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Restore Role Defaults
                </button>
              )}
            </div>

            {/* Key Capability Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {[
                { key: 'canApproveScans' as const, label: 'Approve AI Scanner Imports' },
                { key: 'canManageFinance' as const, label: 'Manage Fees & Invoices (LKR)' },
                { key: 'canManageUsers' as const, label: 'Manage Users & Roles' },
              ].map((cap) => (
                <label
                  key={cap.key}
                  className="flex items-center gap-2.5 p-3 rounded-lg border border-[var(--af-border)] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    disabled={selectedRole === 'Super Administrator'}
                    checked={Boolean(currentRoleDef[cap.key])}
                    onChange={() => toggleRoleFlag(cap.key)}
                    className="rounded"
                  />
                  <span className="font-medium text-[var(--af-heading)]">{cap.label}</span>
                </label>
              ))}
            </div>

            {/* Module Matrix */}
            <div>
              <div className="text-xs font-semibold text-[var(--af-heading)] mb-2.5">
                Module Access Matrix
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                {NAV_ITEMS.map((item) => {
                  const checked =
                    selectedRole === 'Super Administrator' ||
                    currentRoleDef.modules.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[var(--af-border)] cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/30"
                    >
                      <input
                        type="checkbox"
                        disabled={selectedRole === 'Super Administrator'}
                        checked={checked}
                        onChange={() => toggleRoleModule(item.id)}
                      />
                      <span className="truncate">{item.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search action, actor, or details..."
                className="w-64 px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
              />
              <select
                value={auditModuleFilter}
                onChange={(e) => setAuditModuleFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
              >
                {auditModules.map((m) => (
                  <option key={m} value={m}>{m === 'All' ? 'All Modules' : m}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() =>
                exportToCsv(
                  'alfurkhan_audit_logs',
                  ['Timestamp', 'Actor', 'Email', 'Module', 'Action', 'Target', 'Details'],
                  filteredLogs.map((l) => [
                    l.timestamp,
                    l.actorName,
                    l.actorEmail,
                    l.module,
                    l.action,
                    l.targetId,
                    l.details,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--af-border)] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download size={14} />
              <span>Export Audit CSV</span>
            </button>
          </div>

          <div className="af-card border border-[var(--af-border)] overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-[var(--af-border)] text-slate-500">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Timestamp</th>
                  <th className="py-2.5 px-3 font-medium">Actor</th>
                  <th className="py-2.5 px-3 font-medium">Module</th>
                  <th className="py-2.5 px-3 font-medium">Action</th>
                  <th className="py-2.5 px-3 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--af-border)]">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No audit events recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.slice(0, 150).map((l) => (
                    <tr key={l.id}>
                      <td className="py-2 px-3 tabular-nums whitespace-nowrap text-slate-500">
                        {l.timestamp ? new Date(l.timestamp).toLocaleString() : '-'}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="font-medium text-[var(--af-heading)]">{l.actorName || '-'}</div>
                        <div className="text-[11px] text-slate-400">{l.actorEmail}</div>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">{l.module}</td>
                      <td className="py-2 px-3 font-mono text-[11px] whitespace-nowrap">{l.action}</td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{l.details || l.targetId || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
