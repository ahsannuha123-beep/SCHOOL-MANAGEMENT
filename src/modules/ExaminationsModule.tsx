import React, { useMemo, useState } from 'react';
import { CheckCircle2, Plus, Save, ScanText, Trash2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { Examination, NavSectionId, SCHOOL_ID } from '../types/school';
import { computeGrade, sanitizeId } from '../lib/exportUtils';

export const ExaminationsModule: React.FC<{
  onNavigate?: (sec: NavSectionId) => void;
}> = ({ onNavigate }) => {
  const {
    examinations,
    examinationResults,
    students,
    classes,
    subjects,
    schoolSettings,
    currentUser,
    saveRecord,
    deleteRecord,
    logAudit,
    notify,
  } = useApp();

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [examType, setExamType] = useState('Term Examination');
  const [grade, setGrade] = useState('Grade 10');
  const [className, setClassName] = useState(classes[0]?.className || '10-A');
  const [maxMarks, setMaxMarks] = useState(100);
  const [examDate, setExamDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(['Mathematics', 'Science', 'English Language']);

  const [selectedExamId, setSelectedExamId] = useState(examinations[0]?.id || '');
  const [entrySubject, setEntrySubject] = useState('Mathematics');
  const [draftMarks, setDraftMarks] = useState<Record<string, string>>({});

  const activeExam = examinations.find((e) => e.id === selectedExamId) || examinations[0];

  const classStudents = useMemo(
    () =>
      students.filter(
        (s) =>
          s.status === 'Active' &&
          (!activeExam?.className || s.className === activeExam.className)
      ),
    [students, activeExam]
  );

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const id = sanitizeId(`exam_${Date.now()}`);
    const payload: Omit<Examination, 'id'> = {
      schoolId: SCHOOL_ID,
      title: title.trim(),
      examType,
      academicYear: schoolSettings.activeAcademicYear,
      grade,
      className,
      subjects: selectedSubjects,
      maxMarks: Number(maxMarks) || 100,
      examDate,
      status: 'Marks Entry',
      createdAt: new Date().toISOString(),
    };
    await saveRecord('examinations', id, payload as unknown as Record<string, unknown>);
    await logAudit('CREATE_EXAMINATION', 'Examinations', id, title);
    notify('Examination created', 'success');
    setSelectedExamId(id);
    setShowCreate(false);
    setTitle('');
  };

  const handleSaveManualMarks = async () => {
    if (!activeExam) return;
    const now = new Date().toISOString();
    let count = 0;
    for (const stu of classStudents) {
      const valStr = draftMarks[stu.id];
      if (valStr === undefined || valStr === '') continue;
      const num = Math.max(0, Math.min(activeExam.maxMarks, Number(valStr)));
      if (Number.isNaN(num)) continue;
      const docId = sanitizeId(`${activeExam.id}_${stu.id}_${entrySubject}`);
      await saveRecord('examination_results', docId, {
        schoolId: SCHOOL_ID,
        examId: activeExam.id,
        examTitle: activeExam.title,
        studentId: stu.id,
        admissionNumber: stu.admissionNumber,
        studentName: stu.fullName,
        grade: stu.grade,
        className: stu.className,
        subject: entrySubject,
        marksObtained: num,
        maxMarks: activeExam.maxMarks,
        gradeLetter: computeGrade(num, activeExam.maxMarks, schoolSettings.gradingScale),
        source: 'Manual',
        verifiedBy: currentUser?.displayName || 'Teacher',
        updatedAt: now,
      });
      count++;
    }
    await logAudit('SAVE_MANUAL_MARKS', 'Examinations', activeExam.id, `Saved ${count} marks for ${entrySubject}`);
    notify(`Saved ${count} marks for ${entrySubject}`, 'success');
  };

  const togglePublish = async (exam: Examination) => {
    const nextStatus = exam.status === 'Published' ? 'Marks Entry' : 'Published';
    await saveRecord('examinations', exam.id, { ...exam, status: nextStatus });
    await logAudit('PUBLISH_EXAM_RESULTS', 'Examinations', exam.id, `${exam.title}: ${nextStatus}`);
    notify(`Examination marked as ${nextStatus}`, 'success');
  };

  return (
    <div className="space-y-5">
      <div className="af-card border border-[var(--af-border)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-500">
          Manage Term, Monthly, Mid-Term, Annual, and Model Examinations with manual or AI-scanned marks.
        </div>
        <div className="flex items-center gap-2">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--af-border)] cursor-pointer"
            >
              <ScanText size={14} />
              <span>Scan Marks Sheet with AI</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white rounded-lg cursor-pointer"
            style={{ backgroundColor: 'var(--af-primary)' }}
          >
            <Plus size={14} />
            <span>Create Examination</span>
          </button>
        </div>
      </div>

      {showCreate && (
        <form onSubmit={handleCreateExam} className="af-card border border-[var(--af-border)] p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Examination Title *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Second Term Evaluation 2026" className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Examination Type</label>
            <select value={examType} onChange={(e) => setExamType(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
              <option>Term Examination</option>
              <option>Monthly Test</option>
              <option>Mid-Term</option>
              <option>Annual Examination</option>
              <option>Model Examination</option>
              <option>Custom Examination</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Grade</label>
            <input value={grade} onChange={(e) => setGrade(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
          </div>
          <div>
            <label className="block font-medium mb-1">Class</label>
            <select value={className} onChange={(e) => setClassName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]">
              {classes.map((c) => <option key={c.id} value={c.className}>{c.className}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-medium mb-1">Max Marks</label>
              <input type="number" value={maxMarks} onChange={(e) => setMaxMarks(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)] font-mono" />
            </div>
            <div>
              <label className="block font-medium mb-1">Exam Date</label>
              <input type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} className="w-full px-2 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            </div>
          </div>
          <div className="sm:col-span-3">
            <label className="block font-medium mb-1">Subjects Included</label>
            <div className="flex flex-wrap gap-2">
              {subjects.map((sub) => {
                const checked = selectedSubjects.includes(sub.name);
                return (
                  <label key={sub.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--af-border)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedSubjects((prev) =>
                          checked ? prev.filter((s) => s !== sub.name) : [...prev, sub.name]
                        )
                      }
                    />
                    <span>{sub.name}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <div className="sm:col-span-3 flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-lg border border-[var(--af-border)] cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-2 text-white rounded-lg cursor-pointer" style={{ backgroundColor: 'var(--af-primary)' }}>Save Examination</button>
          </div>
        </form>
      )}

      {/* Examinations List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {examinations.map((ex) => {
          const isSelected = activeExam?.id === ex.id;
          return (
            <div
              key={ex.id}
              onClick={() => setSelectedExamId(ex.id)}
              className={`af-card border p-4 space-y-2 text-xs cursor-pointer transition-colors ${
                isSelected ? 'border-[var(--af-primary)]' : 'border-[var(--af-border)]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-[var(--af-heading)]">{ex.title}</h4>
                  <div className="text-slate-500">{ex.examType} · {ex.grade} ({ex.className})</div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteRecord('examinations', ex.id);
                  }}
                  className="text-red-500 p-1 cursor-pointer"
                >
                  <Trash2 size={13} />
                </button>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[var(--af-border)]">
                <span>Max: <strong className="font-mono">{ex.maxMarks}</strong> · Status: <strong>{ex.status}</strong></span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePublish(ex);
                  }}
                  className="inline-flex items-center gap-1 font-medium cursor-pointer"
                  style={{ color: 'var(--af-link)' }}
                >
                  <CheckCircle2 size={13} />
                  <span>{ex.status === 'Published' ? 'Unpublish' : 'Publish'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Manual Marks Entry Table */}
      {activeExam && (
        <div className="af-card border border-[var(--af-border)] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--af-heading)]">
                Marks Entry — {activeExam.title} ({activeExam.className})
              </h3>
              <p className="text-xs text-slate-500">Enter or update marks out of {activeExam.maxMarks}</p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <select
                value={entrySubject}
                onChange={(e) => setEntrySubject(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
              >
                {(activeExam.subjects?.length ? activeExam.subjects : subjects.map((s) => s.name)).map((sub) => (
                  <option key={sub} value={sub}>{sub}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleSaveManualMarks}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-white rounded-lg cursor-pointer"
                style={{ backgroundColor: 'var(--af-primary)' }}
              >
                <Save size={13} />
                <span>Save Marks</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--af-border)] bg-slate-50/70 dark:bg-slate-800/40 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4">Admission No</th>
                  <th className="py-2.5 px-4">Student Name</th>
                  <th className="py-2.5 px-4">Saved Mark</th>
                  <th className="py-2.5 px-4">Enter / Update Mark</th>
                  <th className="py-2.5 px-4">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--af-border)]">
                {classStudents.map((stu) => {
                  const existing = examinationResults.find(
                    (r) => r.examId === activeExam.id && r.studentId === stu.id && r.subject === entrySubject
                  );
                  const val = draftMarks[stu.id] ?? (existing ? String(existing.marksObtained) : '');
                  const numeric = val !== '' ? Number(val) : null;
                  const gradeLetter =
                    numeric !== null
                      ? computeGrade(numeric, activeExam.maxMarks, schoolSettings.gradingScale)
                      : '—';
                  return (
                    <tr key={stu.id}>
                      <td className="py-2.5 px-4 font-mono">{stu.admissionNumber}</td>
                      <td className="py-2.5 px-4 font-medium text-[var(--af-heading)]">{stu.fullName}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums">
                        {existing ? `${existing.marksObtained} (${existing.source || 'Manual'})` : 'Not entered'}
                      </td>
                      <td className="py-2.5 px-4">
                        <input
                          type="number"
                          min={0}
                          max={activeExam.maxMarks}
                          value={val}
                          onChange={(e) => setDraftMarks((prev) => ({ ...prev, [stu.id]: e.target.value }))}
                          className="w-24 px-2.5 py-1 rounded border border-[var(--af-border)] bg-[var(--af-card-bg)] font-mono tabular-nums"
                        />
                      </td>
                      <td className="py-2.5 px-4 font-semibold">{gradeLetter}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
