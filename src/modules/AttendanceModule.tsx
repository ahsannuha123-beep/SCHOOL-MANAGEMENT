import React, { useMemo, useState } from 'react';
import { Check, Download, History, Printer } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { SCHOOL_ID, StudentAttendance } from '../types/school';
import { exportToCsv, sanitizeId } from '../lib/exportUtils';
import { SchoolCrest } from '../components/SchoolCrest';

export const AttendanceModule: React.FC = () => {
  const {
    schoolSettings,
    students,
    classes,
    studentAttendance,
    currentUser,
    saveRecord,
    logAudit,
    notify,
  } = useApp();

  const [tab, setTab] = useState<'daily' | 'summary' | 'history'>('daily');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [session, setSession] = useState<'Morning' | 'Full Day' | 'Afternoon'>('Morning');
  const [selectedClass, setSelectedClass] = useState(classes[0]?.className || '10-A');
  const [correctionModal, setCorrectionModal] = useState<{
    studentId: string;
    studentName: string;
    status: StudentAttendance['status'];
    reason: string;
  } | null>(null);

  const activeStudentsInClass = useMemo(
    () =>
      students.filter(
        (s) => s.status === 'Active' && (!selectedClass || s.className === selectedClass)
      ),
    [students, selectedClass]
  );

  const attendanceMap = useMemo(() => {
    const map = new Map<string, StudentAttendance>();
    for (const r of studentAttendance) {
      if (r.date === date && r.session === session) {
        map.set(r.studentId, r);
      }
    }
    return map;
  }, [studentAttendance, date, session]);

  const markStatus = async (
    stuId: string,
    status: StudentAttendance['status'],
    correctionReason = ''
  ) => {
    const stu = students.find((s) => s.id === stuId);
    if (!stu) return;
    const existing = attendanceMap.get(stuId);
    if (existing && !correctionReason && existing.status !== status) {
      setCorrectionModal({
        studentId: stuId,
        studentName: stu.fullName,
        status,
        reason: '',
      });
      return;
    }

    const docId = sanitizeId(`${date}_${session}_${stuId}`);
    const payload: Omit<StudentAttendance, 'id'> = {
      schoolId: SCHOOL_ID,
      studentId: stu.id,
      admissionNumber: stu.admissionNumber,
      studentName: stu.fullName,
      grade: stu.grade,
      className: stu.className,
      date,
      session,
      status,
      source: 'Manual',
      markedBy: currentUser?.displayName || 'Teacher',
      correctionReason: correctionReason || existing?.correctionReason || '',
      updatedAt: new Date().toISOString(),
    };
    await saveRecord('student_attendance', docId, payload as unknown as Record<string, unknown>);
    if (correctionReason) {
      await logAudit('CORRECT_ATTENDANCE', 'Attendance', docId, `${stu.fullName}: ${status} (${correctionReason})`);
      notify(`Corrected attendance for ${stu.fullName}`, 'success');
    }
  };

  const markAllPresent = async () => {
    for (const stu of activeStudentsInClass) {
      if (!attendanceMap.has(stu.id)) {
        await markStatus(stu.id, 'Present');
      }
    }
    notify(`Marked unmarked students in ${selectedClass} as Present`, 'success');
  };

  const dayStats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let excused = 0;
    for (const stu of activeStudentsInClass) {
      const rec = attendanceMap.get(stu.id);
      if (rec?.status === 'Present') present++;
      else if (rec?.status === 'Absent') absent++;
      else if (rec?.status === 'Late') late++;
      else if (rec?.status === 'Excused') excused++;
    }
    const marked = present + absent + late + excused;
    const pct = marked > 0 ? Math.round(((present + late) / marked) * 100) : 0;
    return { total: activeStudentsInClass.length, marked, present, absent, late, excused, pct };
  }, [activeStudentsInClass, attendanceMap]);

  const studentSummaryRows = useMemo(() => {
    return activeStudentsInClass.map((stu) => {
      const recs = studentAttendance.filter((a) => a.studentId === stu.id);
      const present = recs.filter((a) => a.status === 'Present').length;
      const late = recs.filter((a) => a.status === 'Late').length;
      const absent = recs.filter((a) => a.status === 'Absent').length;
      const excused = recs.filter((a) => a.status === 'Excused').length;
      const pct = recs.length > 0 ? Math.round(((present + late) / recs.length) * 100) : 0;
      return { stu, total: recs.length, present, late, absent, excused, pct };
    });
  }, [activeStudentsInClass, studentAttendance]);

  return (
    <div className="space-y-5">
      <div className="no-print af-card border border-[var(--af-border)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
          {[
            { id: 'daily', label: 'Daily Register' },
            { id: 'summary', label: 'Individual & Class Summary' },
            { id: 'history', label: 'Attendance History' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
                tab === t.id ? 'bg-[var(--af-card-bg)] text-[var(--af-heading)] shadow-sm' : 'text-slate-500'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          />
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.className}>{c.className} ({c.grade})</option>
            ))}
          </select>
          <select
            value={session}
            onChange={(e) => setSession(e.target.value as typeof session)}
            className="px-3 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          >
            <option value="Morning">Morning</option>
            <option value="Full Day">Full Day</option>
            <option value="Afternoon">Afternoon</option>
          </select>
          <button
            type="button"
            onClick={() =>
              exportToCsv(
                `attendance-${selectedClass}-${date}`,
                ['Admission No', 'Student', 'Date', 'Session', 'Status', 'Source'],
                activeStudentsInClass.map((s) => {
                  const r = attendanceMap.get(s.id);
                  return [s.admissionNumber, s.fullName, date, session, r?.status || 'Unmarked', r?.source || '—'];
                })
              )
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--af-border)] cursor-pointer"
          >
            <Download size={13} />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--af-border)] cursor-pointer"
          >
            <Printer size={13} />
            <span>Print</span>
          </button>
        </div>
      </div>

      {tab === 'daily' && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs">
            <div className="af-card border border-[var(--af-border)] p-3">
              <div className="text-slate-500">Total Class</div>
              <div className="text-lg font-semibold tabular-nums">{dayStats.total}</div>
            </div>
            <div className="af-card border border-[var(--af-border)] p-3">
              <div className="text-slate-500">Present</div>
              <div className="text-lg font-semibold tabular-nums" style={{ color: 'var(--af-success)' }}>{dayStats.present}</div>
            </div>
            <div className="af-card border border-[var(--af-border)] p-3">
              <div className="text-slate-500">Absent</div>
              <div className="text-lg font-semibold tabular-nums" style={{ color: 'var(--af-error)' }}>{dayStats.absent}</div>
            </div>
            <div className="af-card border border-[var(--af-border)] p-3">
              <div className="text-slate-500">Late</div>
              <div className="text-lg font-semibold tabular-nums" style={{ color: 'var(--af-warning)' }}>{dayStats.late}</div>
            </div>
            <div className="af-card border border-[var(--af-border)] p-3">
              <div className="text-slate-500">Excused</div>
              <div className="text-lg font-semibold tabular-nums">{dayStats.excused}</div>
            </div>
            <div className="af-card border border-[var(--af-border)] p-3">
              <div className="text-slate-500">Attendance %</div>
              <div className="text-lg font-semibold tabular-nums">{dayStats.pct}%</div>
            </div>
          </div>

          <div className="print-area af-card border border-[var(--af-border)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--af-border)] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <SchoolCrest logoDataUrl={schoolSettings.logoDataUrl} size={42} />
                <div>
                  <div className="font-display font-bold tracking-wide text-[var(--af-heading)] uppercase">
                    {schoolSettings.schoolName}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {schoolSettings.subtitle} · Attendance Sheet: Class {selectedClass} · {date} ({session})
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={markAllPresent}
                className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-white rounded-lg cursor-pointer"
                style={{ backgroundColor: 'var(--af-primary)' }}
              >
                <Check size={13} />
                <span>Mark Unmarked Present</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--af-border)] bg-slate-50/70 dark:bg-slate-800/40 text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Admission No</th>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Mark Status</th>
                    <th className="py-3 px-4">Source / Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--af-border)]">
                  {activeStudentsInClass.map((s) => {
                    const rec = attendanceMap.get(s.id);
                    return (
                      <tr key={s.id}>
                        <td className="py-2.5 px-4 font-mono">{s.admissionNumber}</td>
                        <td className="py-2.5 px-4 font-medium text-[var(--af-heading)]">{s.fullName}</td>
                        <td className="py-2.5 px-4">
                          <div className="flex flex-wrap gap-1.5">
                            {(['Present', 'Absent', 'Late', 'Excused'] as const).map((st) => {
                              const active = rec?.status === st;
                              return (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() => markStatus(s.id, st)}
                                  className={`px-3 py-1 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                                    active
                                      ? 'text-white border-transparent'
                                      : 'border-[var(--af-border)] hover:bg-slate-100 dark:hover:bg-slate-800'
                                  }`}
                                  style={
                                    active
                                      ? {
                                          backgroundColor:
                                            st === 'Present'
                                              ? 'var(--af-success)'
                                              : st === 'Absent'
                                              ? 'var(--af-error)'
                                              : st === 'Late'
                                              ? 'var(--af-warning)'
                                              : 'var(--af-secondary)',
                                        }
                                      : undefined
                                  }
                                >
                                  {st}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-500">
                          {rec ? `${rec.source || 'Manual'}${rec.correctionReason ? ` · Corrected: ${rec.correctionReason}` : ''}` : 'Not marked'}
                        </td>
                      </tr>
                    );
                  })}
                  {activeStudentsInClass.length === 0 && (
                    <tr><td colSpan={4} className="py-8 text-center text-slate-500">No active students in this class.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === 'summary' && (
        <div className="af-card border border-[var(--af-border)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--af-border)] bg-slate-50/70 dark:bg-slate-800/40 text-slate-500">
              <tr>
                <th className="py-3 px-4">Admission No</th>
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4 text-right">Days Recorded</th>
                <th className="py-3 px-4 text-right">Present</th>
                <th className="py-3 px-4 text-right">Late</th>
                <th className="py-3 px-4 text-right">Absent</th>
                <th className="py-3 px-4 text-right">Excused</th>
                <th className="py-3 px-4 text-right">Attendance %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--af-border)]">
              {studentSummaryRows.map((row) => (
                <tr key={row.stu.id}>
                  <td className="py-2.5 px-4 font-mono">{row.stu.admissionNumber}</td>
                  <td className="py-2.5 px-4 font-medium text-[var(--af-heading)]">{row.stu.fullName}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.total}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.present}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.late}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.absent}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.excused}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">{row.pct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'history' && (
        <div className="af-card border border-[var(--af-border)] overflow-x-auto">
          <div className="px-4 py-3 border-b border-[var(--af-border)] flex items-center gap-2 text-xs font-semibold">
            <History size={15} />
            <span>Recent Attendance Logs (Manual & AI Document Scanner)</span>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--af-border)] bg-slate-50/70 dark:bg-slate-800/40 text-slate-500">
              <tr>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Class</th>
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4">Marked By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--af-border)]">
              {studentAttendance.slice(0, 60).map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 px-4 font-mono">{r.date} ({r.session})</td>
                  <td className="py-2.5 px-4">{r.className}</td>
                  <td className="py-2.5 px-4 font-medium">{r.studentName}</td>
                  <td className="py-2.5 px-4">{r.status}</td>
                  <td className="py-2.5 px-4">{r.source || 'Manual'}</td>
                  <td className="py-2.5 px-4 text-slate-500">{r.markedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {correctionModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="af-glass-modal border border-[var(--af-border)] rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-[var(--af-heading)]">
              Attendance Correction Audit
            </h3>
            <p>
              Changing <strong>{correctionModal.studentName}</strong> to{' '}
              <strong>{correctionModal.status}</strong>. Please enter a reason for the audit log:
            </p>
            <input
              type="text"
              value={correctionModal.reason}
              onChange={(e) => setCorrectionModal({ ...correctionModal, reason: e.target.value })}
              placeholder="e.g. Parent submitted medical excuse letter"
              className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCorrectionModal(null)}
                className="px-3 py-1.5 rounded-lg border border-[var(--af-border)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await markStatus(
                    correctionModal.studentId,
                    correctionModal.status,
                    correctionModal.reason || 'Teacher correction'
                  );
                  setCorrectionModal(null);
                }}
                className="px-3 py-1.5 text-white rounded-lg cursor-pointer"
                style={{ backgroundColor: 'var(--af-primary)' }}
              >
                Confirm Correction
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
