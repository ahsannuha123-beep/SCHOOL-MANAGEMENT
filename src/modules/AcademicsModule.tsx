import React, { useState } from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { AcademicYear, SCHOOL_ID, SchoolClass, Subject } from '../types/school';
import { sanitizeId } from '../lib/exportUtils';

const GRADES = Array.from({ length: 13 }, (_, i) => `Grade ${i + 1}`);

export const AcademicYearsModule: React.FC = () => {
  const { academicYears, schoolSettings, saveRecord, logAudit, notify } = useApp();
  const [name, setName] = useState('2027');
  const [startDate, setStartDate] = useState('2027-01-04');
  const [endDate, setEndDate] = useState('2027-12-03');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = sanitizeId(`ay_${name}`);
    await saveRecord('academic_years', id, {
      schoolId: SCHOOL_ID,
      name: name.trim(),
      startDate,
      endDate,
      status: 'Upcoming',
      terms: [
        { name: 'Term 1', startDate, endDate },
      ],
      createdAt: new Date().toISOString(),
    });
    await logAudit('CREATE_ACADEMIC_YEAR', 'Academics', id, name);
    notify(`Academic year ${name} created`, 'success');
  };

  const setYearStatus = async (ay: AcademicYear, status: AcademicYear['status']) => {
    await saveRecord('academic_years', ay.id, { ...ay, status });
    if (status === 'Active') {
      await saveRecord('school_settings', 'profile', {
        ...schoolSettings,
        activeAcademicYear: ay.name,
        updatedAt: new Date().toISOString(),
      });
    }
    notify(`Academic year ${ay.name} marked as ${status}`, 'success');
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleCreate} className="af-card border border-[var(--af-border)] p-4 flex flex-wrap items-end gap-3 text-xs">
        <div>
          <label className="block font-medium mb-1">Academic Year Name</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
        </div>
        <div>
          <label className="block font-medium mb-1">Start Date</label>
          <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
        </div>
        <div>
          <label className="block font-medium mb-1">End Date</label>
          <input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
        </div>
        <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-white rounded-lg cursor-pointer" style={{ backgroundColor: 'var(--af-primary)' }}>
          <Plus size={14} />
          <span>Create Academic Year</span>
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {academicYears.map((ay) => (
          <div key={ay.id} className="af-card border border-[var(--af-border)] p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[var(--af-heading)]">Academic Year {ay.name}</h3>
              <span
                className="font-semibold"
                style={{ color: ay.status === 'Active' ? 'var(--af-success)' : 'var(--af-body)' }}
              >
                {ay.status}
              </span>
            </div>
            <div className="text-slate-500 font-mono">{ay.startDate} → {ay.endDate}</div>
            <div className="flex gap-2 pt-2 border-t border-[var(--af-border)]">
              {ay.status !== 'Active' && (
                <button
                  type="button"
                  onClick={() => setYearStatus(ay, 'Active')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-white rounded-lg cursor-pointer"
                  style={{ backgroundColor: 'var(--af-primary)' }}
                >
                  <CheckCircle2 size={13} />
                  <span>Activate</span>
                </button>
              )}
              {ay.status !== 'Archived' && (
                <button
                  type="button"
                  onClick={() => setYearStatus(ay, 'Archived')}
                  className="px-3 py-1.5 rounded-lg border border-[var(--af-border)] cursor-pointer"
                >
                  Archive (Preserve History)
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const ClassesModule: React.FC = () => {
  const { classes, students, teachers, schoolSettings, saveRecord, deleteRecord, notify } = useApp();
  const [grade, setGrade] = useState('Grade 10');
  const [className, setClassName] = useState('');
  const [section, setSection] = useState('O/L Section');
  const [room, setRoom] = useState('');
  const [capacity, setCapacity] = useState(40);
  const [teacherId, setTeacherId] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim()) return;
    const t = teachers.find((x) => x.id === teacherId);
    const id = sanitizeId(`cls_${className}`);
    const payload: Omit<SchoolClass, 'id'> = {
      schoolId: SCHOOL_ID,
      grade,
      className: className.trim(),
      section,
      room,
      capacity: Number(capacity) || 40,
      classTeacherId: t?.id || '',
      classTeacherName: t?.fullName || '',
      academicYear: schoolSettings.activeAcademicYear,
    };
    await saveRecord('classes', id, payload as unknown as Record<string, unknown>);
    notify(`Class ${className} saved`, 'success');
    setClassName('');
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleAdd} className="af-card border border-[var(--af-border)] p-4 grid grid-cols-2 md:grid-cols-6 gap-3 items-end text-xs">
        <div>
          <label className="block font-medium mb-1">Grade (1–13)</label>
          <select value={grade} onChange={(e) => setGrade(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
            {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
        <div>
          <label className="block font-medium mb-1">Class Name</label>
          <input required value={className} onChange={(e) => setClassName(e.target.value)} placeholder="e.g. 10-C" className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
        </div>
        <div>
          <label className="block font-medium mb-1">Section</label>
          <input value={section} onChange={(e) => setSection(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
        </div>
        <div>
          <label className="block font-medium mb-1">Class Teacher</label>
          <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
            <option value="">Select Teacher</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
          </select>
        </div>
        <div>
          <label className="block font-medium mb-1">Room & Capacity</label>
          <div className="flex gap-1.5">
            <input value={room} onChange={(e) => setRoom(e.target.value)} placeholder="Room" className="w-2/3 px-2 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <input type="number" value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className="w-1/3 px-2 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
          </div>
        </div>
        <button type="submit" className="px-4 py-2 text-white rounded-lg cursor-pointer font-medium" style={{ backgroundColor: 'var(--af-primary)' }}>
          Add Class
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {classes.map((c) => {
          const enrolled = students.filter((s) => s.className === c.className && s.status === 'Active').length;
          const pct = Math.min(100, Math.round((enrolled / Math.max(1, c.capacity)) * 100));
          return (
            <div key={c.id} className="af-card border border-[var(--af-border)] p-4 space-y-2.5 text-xs">
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-[var(--af-heading)]">{c.className} · {c.grade}</h4>
                  <div className="text-slate-500">{c.section} · {c.room || 'Room TBA'}</div>
                </div>
                <button type="button" onClick={() => deleteRecord('classes', c.id)} className="text-red-500 p-1 cursor-pointer" title="Remove class">
                  <Trash2 size={14} />
                </button>
              </div>
              <div>Class Teacher: <strong>{c.classTeacherName || 'Unassigned'}</strong></div>
              <div>
                <div className="flex justify-between mb-1 tabular-nums">
                  <span>Enrollment</span>
                  <span>{enrolled} / {c.capacity}</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: 'var(--af-primary)' }} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const SubjectsModule: React.FC = () => {
  const { subjects, teachers, saveRecord, deleteRecord, notify } = useApp();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Core');
  const [selectedTeacher, setSelectedTeacher] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    const id = sanitizeId(`sub_${code}`);
    const payload: Omit<Subject, 'id'> = {
      schoolId: SCHOOL_ID,
      code: code.trim().toUpperCase(),
      name: name.trim(),
      category,
      grades: ['Grade 6', 'Grade 9', 'Grade 10', 'Grade 11'],
      assignedTeachers: selectedTeacher ? [selectedTeacher] : [],
    };
    await saveRecord('subjects', id, payload as unknown as Record<string, unknown>);
    notify(`Subject ${name} added`, 'success');
    setCode('');
    setName('');
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleAdd} className="af-card border border-[var(--af-border)] p-4 flex flex-wrap items-end gap-3 text-xs">
        <div>
          <label className="block font-medium mb-1">Subject Code</label>
          <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="HIS-10" className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)] font-mono" />
        </div>
        <div className="flex-1 min-w-[180px]">
          <label className="block font-medium mb-1">Subject Name</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="History" className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
        </div>
        <div>
          <label className="block font-medium mb-1">Category</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
            <option>Core</option>
            <option>Languages</option>
            <option>Science</option>
            <option>Religion</option>
            <option>Technology</option>
            <option>Commerce</option>
            <option>Aesthetic</option>
          </select>
        </div>
        <div>
          <label className="block font-medium mb-1">Lead Teacher</label>
          <select value={selectedTeacher} onChange={(e) => setSelectedTeacher(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
            <option value="">Unassigned</option>
            {teachers.map((t) => <option key={t.id} value={t.fullName}>{t.fullName}</option>)}
          </select>
        </div>
        <button type="submit" className="px-4 py-2 text-white rounded-lg cursor-pointer font-medium" style={{ backgroundColor: 'var(--af-primary)' }}>
          Add Subject
        </button>
      </form>

      <div className="af-card border border-[var(--af-border)] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--af-border)] bg-slate-50/70 dark:bg-slate-800/40 text-slate-500">
            <tr>
              <th className="py-3 px-4">Code</th>
              <th className="py-3 px-4">Subject Name</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Assigned Teachers</th>
              <th className="py-3 px-4 text-right">Remove</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--af-border)]">
            {subjects.map((sub) => (
              <tr key={sub.id}>
                <td className="py-3 px-4 font-mono font-medium">{sub.code}</td>
                <td className="py-3 px-4 font-medium text-[var(--af-heading)]">{sub.name}</td>
                <td className="py-3 px-4">{sub.category}</td>
                <td className="py-3 px-4">{(sub.assignedTeachers || []).join(', ') || '—'}</td>
                <td className="py-3 px-4 text-right">
                  <button type="button" onClick={() => deleteRecord('subjects', sub.id)} className="text-red-500 p-1 cursor-pointer">
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
