import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { Homework, SCHOOL_ID, TimetableSlot } from '../types/school';
import { sanitizeId } from '../lib/exportUtils';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8];

export const TimetableModule: React.FC = () => {
  const { timetables, classes, subjects, teachers, saveRecord, deleteRecord, notify } = useApp();
  const [viewBy, setViewBy] = useState<'class' | 'teacher'>('class');
  const [selectedClass, setSelectedClass] = useState(classes[0]?.className || '10-A');
  const [selectedTeacher, setSelectedTeacher] = useState(teachers[0]?.fullName || '');

  const [dayOfWeek, setDayOfWeek] = useState('Monday');
  const [period, setPeriod] = useState(1);
  const [subject, setSubject] = useState(subjects[0]?.name || 'Mathematics');
  const [teacherId, setTeacherId] = useState(teachers[0]?.id || '');
  const [room, setRoom] = useState('Block B - 204');
  const [isBreak, setIsBreak] = useState(false);

  const selectedTeacherObj = teachers.find((t) => t.id === teacherId);

  const conflictWarning = useMemo(() => {
    if (isBreak) return '';
    const sameSlot = timetables.filter((s) => s.dayOfWeek === dayOfWeek && s.period === period && !s.isBreak);
    if (selectedTeacherObj) {
      const tConflict = sameSlot.find(
        (s) => (s.teacherId === selectedTeacherObj.id || s.teacherName === selectedTeacherObj.fullName) && s.className !== selectedClass
      );
      if (tConflict) {
        return `Teacher conflict: ${selectedTeacherObj.fullName} is already assigned to ${tConflict.className} on ${dayOfWeek} Period ${period}.`;
      }
    }
    if (room.trim()) {
      const rConflict = sameSlot.find(
        (s) => s.room?.toLowerCase() === room.trim().toLowerCase() && s.className !== selectedClass
      );
      if (rConflict) {
        return `Room conflict: ${room} is already occupied by ${rConflict.className} on ${dayOfWeek} Period ${period}.`;
      }
    }
    return '';
  }, [timetables, dayOfWeek, period, selectedTeacherObj, room, selectedClass, isBreak]);

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (conflictWarning) {
      notify(conflictWarning, 'error');
      return;
    }
    const id = sanitizeId(`tt_${selectedClass}_${dayOfWeek}_p${period}`);
    const payload: Omit<TimetableSlot, 'id'> = {
      schoolId: SCHOOL_ID,
      grade: classes.find((c) => c.className === selectedClass)?.grade || '',
      className: selectedClass,
      dayOfWeek,
      period,
      startTime: `${String(7 + Math.floor((period * 40) / 60)).padStart(2, '0')}:30`,
      endTime: `${String(8 + Math.floor((period * 40) / 60)).padStart(2, '0')}:10`,
      subject: isBreak ? 'Interval Break' : subject,
      teacherId: isBreak ? '' : selectedTeacherObj?.id || '',
      teacherName: isBreak ? '' : selectedTeacherObj?.fullName || '',
      room: isBreak ? '' : room.trim(),
      isBreak,
    };
    await saveRecord('timetables', id, payload as unknown as Record<string, unknown>);
    notify(`Timetable slot saved for ${selectedClass}`, 'success');
  };

  const visibleSlots = useMemo(() => {
    if (viewBy === 'class') return timetables.filter((s) => s.className === selectedClass);
    return timetables.filter((s) => s.teacherName === selectedTeacher);
  }, [timetables, viewBy, selectedClass, selectedTeacher]);

  return (
    <div className="space-y-5">
      <div className="af-card border border-[var(--af-border)] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <div className="flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button type="button" onClick={() => setViewBy('class')} className={`px-3 py-1 rounded-md cursor-pointer ${viewBy === 'class' ? 'bg-[var(--af-card-bg)] font-medium shadow-sm' : ''}`}>
              Class Timetable
            </button>
            <button type="button" onClick={() => setViewBy('teacher')} className={`px-3 py-1 rounded-md cursor-pointer ${viewBy === 'teacher' ? 'bg-[var(--af-card-bg)] font-medium shadow-sm' : ''}`}>
              Teacher Timetable
            </button>
          </div>

          {viewBy === 'class' ? (
            <select value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)} className="px-3 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
              {classes.map((c) => <option key={c.id} value={c.className}>{c.className}</option>)}
            </select>
          ) : (
            <select value={selectedTeacher} onChange={(e) => setSelectedTeacher(e.target.value)} className="px-3 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
              {teachers.map((t) => <option key={t.id} value={t.fullName}>{t.fullName}</option>)}
            </select>
          )}
        </div>
      </div>

      <form onSubmit={handleAddSlot} className="af-card border border-[var(--af-border)] p-4 space-y-3 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 items-end">
          <div>
            <label className="block font-medium mb-1">Day</label>
            <select value={dayOfWeek} onChange={(e) => setDayOfWeek(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
              {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Period</label>
            <select value={period} onChange={(e) => setPeriod(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
              {PERIODS.map((p) => <option key={p} value={p}>Period {p}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Subject</label>
            <select disabled={isBreak} value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)] disabled:opacity-40">
              {subjects.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Teacher</label>
            <select disabled={isBreak} value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)] disabled:opacity-40">
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Room / Break</label>
            <div className="flex items-center gap-2">
              <input disabled={isBreak} value={room} onChange={(e) => setRoom(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)] disabled:opacity-40" />
              <label className="inline-flex items-center gap-1 whitespace-nowrap cursor-pointer">
                <input type="checkbox" checked={isBreak} onChange={(e) => setIsBreak(e.target.checked)} />
                <span>Break</span>
              </label>
            </div>
          </div>
          <button type="submit" disabled={Boolean(conflictWarning)} className="px-4 py-2 text-white rounded-lg cursor-pointer font-medium disabled:opacity-40" style={{ backgroundColor: 'var(--af-primary)' }}>
            Assign Slot
          </button>
        </div>

        {conflictWarning && (
          <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--af-error)' }}>
            <AlertTriangle size={14} />
            <span>{conflictWarning}</span>
          </div>
        )}
      </form>

      {/* Weekly Timetable Grid */}
      <div className="af-card border border-[var(--af-border)] overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--af-border)] bg-slate-50/70 dark:bg-slate-800/40 text-slate-500">
              <th className="py-3 px-4 w-24">Period</th>
              {DAYS.map((d) => <th key={d} className="py-3 px-4">{d}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--af-border)]">
            {PERIODS.map((p) => (
              <tr key={p}>
                <td className="py-3 px-4 font-mono font-semibold text-slate-500">P{p}</td>
                {DAYS.map((d) => {
                  const slot = visibleSlots.find((s) => s.dayOfWeek === d && s.period === p);
                  return (
                    <td key={d} className="py-2.5 px-3 border-l border-[var(--af-border)] align-top min-w-[140px]">
                      {slot ? (
                        <div className="flex items-start justify-between gap-1">
                          <div>
                            <div className="font-semibold text-[var(--af-heading)]">{slot.subject}</div>
                            {!slot.isBreak && (
                              <div className="text-[11px] text-slate-500">
                                {viewBy === 'class' ? slot.teacherName : slot.className} · {slot.room}
                              </div>
                            )}
                          </div>
                          <button type="button" onClick={() => deleteRecord('timetables', slot.id)} className="text-red-500 p-0.5 cursor-pointer opacity-70 hover:opacity-100">
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const HomeworkModule: React.FC = () => {
  const { homework, classes, subjects, students, currentUser, saveRecord, deleteRecord, notify } = useApp();
  const [title, setTitle] = useState('');
  const [className, setClassName] = useState(classes[0]?.className || '10-A');
  const [subject, setSubject] = useState(subjects[0]?.name || 'Mathematics');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [instructions, setInstructions] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [reviewing, setReviewing] = useState<Homework | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [feedback, setFeedback] = useState('');
  const [grade, setGrade] = useState('A');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const id = sanitizeId(`hw_${Date.now()}`);
    await saveRecord('homework', id, {
      schoolId: SCHOOL_ID,
      title: title.trim(),
      className,
      subject,
      dueDate,
      instructions,
      attachmentName,
      teacherName: currentUser?.displayName || 'Teacher',
      submissions: [],
      createdAt: new Date().toISOString(),
    });
    notify('Homework assignment published', 'success');
    setTitle('');
    setInstructions('');
    setAttachmentName('');
  };

  const handleRecordSubmission = async () => {
    if (!reviewing) return;
    const stu = students.find((s) => s.id === selectedStudentId);
    if (!stu) return;
    const nextSubs = [
      ...(reviewing.submissions || []).filter((s) => s.studentId !== stu.id),
      {
        studentId: stu.id,
        studentName: stu.fullName,
        submittedAt: new Date().toISOString().slice(0, 10),
        status: 'Reviewed' as const,
        feedback,
        grade,
      },
    ];
    await saveRecord('homework', reviewing.id, { ...reviewing, submissions: nextSubs });
    setReviewing({ ...reviewing, submissions: nextSubs });
    setFeedback('');
    notify(`Recorded feedback for ${stu.fullName}`, 'success');
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleCreate} className="af-card border border-[var(--af-border)] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
        <div className="sm:col-span-2">
          <label className="block font-medium mb-1">Assignment Title *</label>
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Essay on Sustainable Agriculture" className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
        </div>
        <div>
          <label className="block font-medium mb-1">Class</label>
          <select value={className} onChange={(e) => setClassName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
            {classes.map((c) => <option key={c.id} value={c.className}>{c.className}</option>)}
          </select>
        </div>
        <div>
          <label className="block font-medium mb-1">Subject &amp; Deadline</label>
          <div className="flex gap-1.5">
            <select value={subject} onChange={(e) => setSubject(e.target.value)} className="w-1/2 px-2 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
              {subjects.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
            </select>
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-1/2 px-2 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
          </div>
        </div>
        <div className="sm:col-span-3">
          <input value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Instructions & references..." className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
        </div>
        <button type="submit" className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-white rounded-lg cursor-pointer font-medium" style={{ backgroundColor: 'var(--af-primary)' }}>
          <Plus size={14} />
          <span>Create Homework</span>
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {homework.map((hw) => (
          <div key={hw.id} className="af-card border border-[var(--af-border)] p-4 space-y-2.5 text-xs">
            <div className="flex items-start justify-between">
              <div>
                <h4 className="text-sm font-semibold text-[var(--af-heading)]">{hw.title}</h4>
                <div className="text-slate-500">{hw.className} · {hw.subject} · Due {hw.dueDate}</div>
              </div>
              <button type="button" onClick={() => deleteRecord('homework', hw.id)} className="text-red-500 p-1 cursor-pointer"><Trash2 size={13} /></button>
            </div>
            <p className="text-slate-600 dark:text-slate-300">{hw.instructions}</p>
            <div className="flex items-center justify-between pt-2 border-t border-[var(--af-border)]">
              <span>{(hw.submissions || []).length} submission(s) reviewed</span>
              <button type="button" onClick={() => setReviewing(hw)} className="font-medium cursor-pointer" style={{ color: 'var(--af-link)' }}>
                Review Submissions
              </button>
            </div>
          </div>
        ))}
      </div>

      {reviewing && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="af-glass-modal border border-[var(--af-border)] rounded-2xl max-w-lg w-full p-5 space-y-4 text-xs">
            <h3 className="text-sm font-semibold text-[var(--af-heading)]">Submissions — {reviewing.title}</h3>
            <div className="max-h-44 overflow-y-auto space-y-2">
              {(reviewing.submissions || []).map((sub) => (
                <div key={sub.studentId} className="p-2.5 rounded border border-[var(--af-border)] flex justify-between">
                  <div>
                    <div className="font-medium">{sub.studentName}</div>
                    <div className="text-slate-500">{sub.feedback || 'Submitted'}</div>
                  </div>
                  <span className="font-semibold">{sub.grade || sub.status}</span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--af-border)]">
              <select value={selectedStudentId} onChange={(e) => setSelectedStudentId(e.target.value)} className="col-span-2 px-2.5 py-1.5 rounded border border-[var(--af-border)] bg-[var(--af-card-bg)]">
                <option value="">Select Student...</option>
                {students.filter((s) => s.className === reviewing.className).map((s) => (
                  <option key={s.id} value={s.id}>{s.fullName}</option>
                ))}
              </select>
              <input value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="Grade" className="px-2.5 py-1.5 rounded border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
              <input value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Teacher feedback..." className="col-span-2 px-2.5 py-1.5 rounded border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
              <button type="button" onClick={handleRecordSubmission} className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-white rounded cursor-pointer" style={{ backgroundColor: 'var(--af-primary)' }}>
                <Check size={13} />
                <span>Save</span>
              </button>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setReviewing(null)} className="px-4 py-1.5 rounded border border-[var(--af-border)] cursor-pointer">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
