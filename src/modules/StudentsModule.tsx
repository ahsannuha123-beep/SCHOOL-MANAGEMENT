import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowUpRight,
  Download,
  Eye,
  Pencil,
  Plus,
  Printer,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { SCHOOL_ID, Student } from '../types/school';
import { exportToCsv, exportToExcelHtml, sanitizeId } from '../lib/exportUtils';
import { SchoolCrest } from '../components/SchoolCrest';

const GRADES = Array.from({ length: 13 }, (_, i) => `Grade ${i + 1}`);

export const StudentsModule: React.FC = () => {
  const {
    students,
    classes,
    studentAttendance,
    examinationResults,
    achievements,
    schoolSettings,
    saveRecord,
    logAudit,
    notify,
  } = useApp();

  const [search, setSearch] = useState('');
  const [filterGrade, setFilterGrade] = useState('All');
  const [filterClass, setFilterClass] = useState('All');
  const [filterGender, setFilterGender] = useState('All');
  const [filterStatus, setFilterStatus] = useState('Active');
  const [sortKey, setSortKey] = useState<'admissionNumber' | 'fullName' | 'grade'>('admissionNumber');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [editing, setEditing] = useState<Partial<Student> | null>(null);
  const [viewing, setViewing] = useState<Student | null>(null);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => {
        if (filterGrade !== 'All' && s.grade !== filterGrade) return false;
        if (filterClass !== 'All' && s.className !== filterClass) return false;
        if (filterGender !== 'All' && s.gender !== filterGender) return false;
        if (filterStatus !== 'All' && s.status !== filterStatus) return false;
        if (q) {
          return (
            s.fullName.toLowerCase().includes(q) ||
            s.admissionNumber.toLowerCase().includes(q) ||
            (s.nameWithInitials || '').toLowerCase().includes(q) ||
            (s.guardianName || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => (a[sortKey] || '').localeCompare(b[sortKey] || '', undefined, { numeric: true }));
  }, [students, search, filterGrade, filterClass, filterGender, filterStatus, sortKey]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openNewStudent = () => {
    setEditing({
      schoolId: SCHOOL_ID,
      admissionNumber: `AF-${new Date().getFullYear()}-${String(students.length + 1).padStart(3, '0')}`,
      fullName: '',
      nameWithInitials: '',
      dateOfBirth: '',
      gender: 'Male',
      address: '',
      contactNumber: '',
      email: '',
      nationality: 'Sri Lankan',
      admissionDate: new Date().toISOString().slice(0, 10),
      academicYear: schoolSettings.activeAcademicYear,
      grade: 'Grade 10',
      className: classes[0]?.className || '10-A',
      section: '',
      classTeacher: classes[0]?.classTeacherName || '',
      previousSchool: '',
      status: 'Active',
      fatherName: '',
      motherName: '',
      guardianName: '',
      guardianRelationship: 'Father',
      guardianPhone: '',
      guardianEmail: '',
      guardianAddress: '',
      emergencyContact: '',
      medicalNotes: '',
      supportNotes: '',
    });
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const adm = (editing.admissionNumber || '').trim();
    const name = (editing.fullName || '').trim();
    if (!adm || !name) {
      notify('Admission number and full name are required', 'error');
      return;
    }

    // Prevent duplicate admission numbers
    const duplicate = students.find(
      (s) => s.admissionNumber.toLowerCase() === adm.toLowerCase() && s.id !== editing.id
    );
    if (duplicate) {
      notify(`Duplicate admission number "${adm}" already belongs to ${duplicate.fullName}`, 'error');
      return;
    }

    setSaving(true);
    try {
      const id = editing.id || sanitizeId(`stu_${adm}`);
      const now = new Date().toISOString();
      const payload: Omit<Student, 'id'> = {
        schoolId: SCHOOL_ID,
        admissionNumber: adm,
        fullName: name,
        nameWithInitials: editing.nameWithInitials || '',
        dateOfBirth: editing.dateOfBirth || '',
        gender: (editing.gender as 'Male' | 'Female') || 'Male',
        address: editing.address || '',
        contactNumber: editing.contactNumber || '',
        email: editing.email || '',
        nationality: editing.nationality || 'Sri Lankan',
        admissionDate: editing.admissionDate || '',
        academicYear: editing.academicYear || schoolSettings.activeAcademicYear,
        grade: editing.grade || 'Grade 1',
        className: editing.className || '1-A',
        section: editing.section || '',
        classTeacher: editing.classTeacher || '',
        previousSchool: editing.previousSchool || '',
        status: (editing.status as Student['status']) || 'Active',
        fatherName: editing.fatherName || '',
        motherName: editing.motherName || '',
        guardianName: editing.guardianName || '',
        guardianRelationship: editing.guardianRelationship || '',
        guardianPhone: editing.guardianPhone || '',
        guardianEmail: editing.guardianEmail || '',
        guardianAddress: editing.guardianAddress || '',
        emergencyContact: editing.emergencyContact || '',
        medicalNotes: editing.medicalNotes || '',
        supportNotes: editing.supportNotes || '',
        photoUrl: editing.photoUrl || '',
        createdAt: editing.createdAt || now,
        updatedAt: now,
      };
      await saveRecord('students', id, payload as unknown as Record<string, unknown>);
      await logAudit(editing.id ? 'UPDATE_STUDENT' : 'CREATE_STUDENT', 'Students', id, `${adm} - ${name}`);
      notify(editing.id ? 'Student record updated' : 'Student registered successfully', 'success');
      setEditing(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save student', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusAction = async (stu: Student, status: Student['status'], nextGrade?: string) => {
    const updated: Student = {
      ...stu,
      status,
      grade: nextGrade || stu.grade,
      updatedAt: new Date().toISOString(),
    };
    const { id, ...rest } = updated;
    await saveRecord('students', id, rest as unknown as Record<string, unknown>);
    await logAudit('STUDENT_STATUS_CHANGE', 'Students', id, `${stu.admissionNumber}: ${status} ${nextGrade || ''}`);
    notify(`Updated ${stu.fullName}`, 'success');
    if (viewing?.id === id) setViewing(updated);
  };

  const handleBulkCsvImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const text = String(reader.result || '');
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        notify('CSV must include header row and at least one student row', 'error');
        return;
      }
      const existingAdms = new Set(students.map((s) => s.admissionNumber.toLowerCase()));
      let imported = 0;
      let skipped = 0;
      const now = new Date().toISOString();

      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
        const adm = cols[0];
        const fullName = cols[1];
        if (!adm || !fullName || existingAdms.has(adm.toLowerCase())) {
          skipped++;
          continue;
        }
        existingAdms.add(adm.toLowerCase());
        const id = sanitizeId(`stu_${adm}`);
        await saveRecord('students', id, {
          schoolId: SCHOOL_ID,
          admissionNumber: adm,
          fullName,
          gender: cols[2] === 'Female' ? 'Female' : 'Male',
          grade: cols[3] || 'Grade 10',
          className: cols[4] || '10-A',
          guardianPhone: cols[5] || '',
          status: 'Active',
          academicYear: schoolSettings.activeAcademicYear,
          createdAt: now,
          updatedAt: now,
        });
        imported++;
      }
      await logAudit('BULK_IMPORT_STUDENTS', 'Students', 'csv', `Imported ${imported}, skipped ${skipped}`);
      notify(`Imported ${imported} students (${skipped} duplicates/invalid skipped)`, 'success');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 200 / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setEditing({ ...editing, photoUrl: canvas.toDataURL('image/jpeg', 0.8) });
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const viewingStats = useMemo(() => {
    if (!viewing) return { attPct: 0, attTotal: 0, results: [], achs: [] };
    const att = studentAttendance.filter((a) => a.studentId === viewing.id);
    const pres = att.filter((a) => a.status === 'Present' || a.status === 'Late').length;
    const results = examinationResults.filter((r) => r.studentId === viewing.id);
    const achs = achievements.filter((a) => a.studentId === viewing.id || a.studentName === viewing.fullName);
    return {
      attPct: att.length > 0 ? Math.round((pres / att.length) * 100) : 0,
      attTotal: att.length,
      results,
      achs,
    };
  }, [viewing, studentAttendance, examinationResults, achievements]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="af-card border border-[var(--af-border)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[210px] max-w-xs">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, admission no..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
            />
          </div>

          <select
            value={filterGrade}
            onChange={(e) => {
              setFilterGrade(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          >
            <option value="All">All Grades</option>
            {GRADES.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>

          <select
            value={filterClass}
            onChange={(e) => {
              setFilterClass(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          >
            <option value="All">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.className}>{c.className}</option>
            ))}
          </select>

          <select
            value={filterGender}
            onChange={(e) => setFilterGender(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          >
            <option value="All">All Genders</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          >
            <option value="All">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Archived">Archived</option>
            <option value="Transferred">Transferred</option>
            <option value="Graduated">Graduated</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--af-border)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
            <Upload size={14} />
            <span>Import CSV</span>
            <input type="file" accept=".csv" onChange={handleBulkCsvImport} className="hidden" />
          </label>
          <button
            type="button"
            onClick={() =>
              exportToCsv(
                'al-furkhan-students',
                ['Admission No', 'Full Name', 'Gender', 'Grade', 'Class', 'Guardian', 'Phone', 'Status'],
                filtered.map((s) => [s.admissionNumber, s.fullName, s.gender, s.grade, s.className, s.guardianName, s.guardianPhone, s.status])
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--af-border)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download size={14} />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() =>
              exportToExcelHtml(
                'al-furkhan-students',
                `${schoolSettings.schoolName} - Student Register`,
                ['Admission No', 'Full Name', 'Gender', 'Grade', 'Class', 'Guardian', 'Phone', 'Status'],
                filtered.map((s) => [s.admissionNumber, s.fullName, s.gender, s.grade, s.className, s.guardianName, s.guardianPhone, s.status])
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--af-border)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download size={14} />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={openNewStudent}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white rounded-lg cursor-pointer"
            style={{ backgroundColor: 'var(--af-primary)' }}
          >
            <Plus size={14} />
            <span>Register Student</span>
          </button>
        </div>
      </div>

      {/* Students Table */}
      <div className="af-card border border-[var(--af-border)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--af-border)] bg-slate-50/70 dark:bg-slate-800/40 text-slate-500">
              <tr>
                <th className="py-3 px-4 font-medium cursor-pointer" onClick={() => setSortKey('admissionNumber')}>
                  Admission No
                </th>
                <th className="py-3 px-4 font-medium cursor-pointer" onClick={() => setSortKey('fullName')}>
                  Student Name
                </th>
                <th className="py-3 px-4 font-medium">Gender</th>
                <th className="py-3 px-4 font-medium cursor-pointer" onClick={() => setSortKey('grade')}>
                  Grade & Class
                </th>
                <th className="py-3 px-4 font-medium">Guardian & Contact</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--af-border)]">
              {paged.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                  <td className="py-3 px-4 font-mono tabular-nums font-medium text-[var(--af-heading)]">
                    {s.admissionNumber}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-[var(--af-heading)]">{s.fullName}</div>
                    {s.nameWithInitials && (
                      <div className="text-[11px] text-slate-500">{s.nameWithInitials}</div>
                    )}
                  </td>
                  <td className="py-3 px-4">{s.gender}</td>
                  <td className="py-3 px-4">
                    {s.grade} · <span className="font-medium">{s.className}</span>
                  </td>
                  <td className="py-3 px-4">
                    <div>{s.guardianName || s.fatherName || '—'}</div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      {s.guardianPhone || s.contactNumber || ''}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className="font-medium"
                      style={{
                        color:
                          s.status === 'Active'
                            ? 'var(--af-success)'
                            : s.status === 'Transferred'
                            ? 'var(--af-warning)'
                            : 'var(--af-body)',
                      }}
                    >
                      {s.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setViewing(s)}
                      className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="View Profile"
                    >
                      <Eye size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(s)}
                      className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ml-1"
                      title="Edit Student"
                    >
                      <Pencil size={14} />
                    </button>
                  </td>
                </tr>
              ))}
              {paged.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No matching students found. Click &ldquo;Register Student&rdquo; or import a CSV roster.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[var(--af-border)] flex items-center justify-between text-xs">
          <span className="text-slate-500 tabular-nums">
            Showing {filtered.length === 0 ? 0 : (page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} of {filtered.length} students
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-2.5 py-1 rounded border border-[var(--af-border)] disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <span className="px-2 tabular-nums">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-2.5 py-1 rounded border border-[var(--af-border)] disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Student Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveStudent}
            className="af-glass-modal border border-[var(--af-border)] rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--af-border)]">
              <h3 className="text-base font-semibold text-[var(--af-heading)]">
                {editing.id ? 'Edit Student Record' : 'Register New Student'}
              </h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="sm:col-span-3 flex items-center gap-4">
                {editing.photoUrl ? (
                  <img src={editing.photoUrl} alt="Student" className="w-14 h-14 rounded-lg object-cover border" />
                ) : (
                  <div className="w-14 h-14 rounded-lg border border-dashed border-[var(--af-border)] flex items-center justify-center text-[11px] text-slate-400">
                    Photo
                  </div>
                )}
                <label className="px-3 py-1.5 rounded-lg border border-[var(--af-border)] cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  Upload Photograph
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
              </div>

              <div>
                <label className="block font-medium mb-1">Admission Number *</label>
                <input
                  type="text"
                  required
                  value={editing.admissionNumber || ''}
                  onChange={(e) => setEditing({ ...editing, admissionNumber: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)] font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={editing.fullName || ''}
                  onChange={(e) => setEditing({ ...editing, fullName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Name with Initials</label>
                <input
                  type="text"
                  value={editing.nameWithInitials || ''}
                  onChange={(e) => setEditing({ ...editing, nameWithInitials: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Date of Birth</label>
                <input
                  type="date"
                  value={editing.dateOfBirth || ''}
                  onChange={(e) => setEditing({ ...editing, dateOfBirth: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Gender</label>
                <select
                  value={editing.gender || 'Male'}
                  onChange={(e) => setEditing({ ...editing, gender: e.target.value as 'Male' | 'Female' })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Grade *</label>
                <select
                  value={editing.grade || 'Grade 10'}
                  onChange={(e) => setEditing({ ...editing, grade: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                >
                  {GRADES.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Class *</label>
                <input
                  type="text"
                  required
                  value={editing.className || ''}
                  onChange={(e) => setEditing({ ...editing, className: e.target.value })}
                  placeholder="e.g. 10-A"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Status</label>
                <select
                  value={editing.status || 'Active'}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value as Student['status'] })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                >
                  <option value="Active">Active</option>
                  <option value="Archived">Archived</option>
                  <option value="Transferred">Transferred</option>
                  <option value="Graduated">Graduated</option>
                </select>
              </div>

              <div>
                <label className="block font-medium mb-1">Admission Date</label>
                <input
                  type="date"
                  value={editing.admissionDate || ''}
                  onChange={(e) => setEditing({ ...editing, admissionDate: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Previous School</label>
                <input
                  type="text"
                  value={editing.previousSchool || ''}
                  onChange={(e) => setEditing({ ...editing, previousSchool: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Nationality</label>
                <input
                  type="text"
                  value={editing.nationality || ''}
                  onChange={(e) => setEditing({ ...editing, nationality: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Father&apos;s Name</label>
                <input
                  type="text"
                  value={editing.fatherName || ''}
                  onChange={(e) => setEditing({ ...editing, fatherName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Mother&apos;s Name</label>
                <input
                  type="text"
                  value={editing.motherName || ''}
                  onChange={(e) => setEditing({ ...editing, motherName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Guardian Name</label>
                <input
                  type="text"
                  value={editing.guardianName || ''}
                  onChange={(e) => setEditing({ ...editing, guardianName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Guardian Phone</label>
                <input
                  type="text"
                  value={editing.guardianPhone || ''}
                  onChange={(e) => setEditing({ ...editing, guardianPhone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Emergency Contact</label>
                <input
                  type="text"
                  value={editing.emergencyContact || ''}
                  onChange={(e) => setEditing({ ...editing, emergencyContact: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Address</label>
                <input
                  type="text"
                  value={editing.address || ''}
                  onChange={(e) => setEditing({ ...editing, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block font-medium mb-1">Medical / Additional Support Notes</label>
                <textarea
                  rows={2}
                  value={editing.medicalNotes || ''}
                  onChange={(e) => setEditing({ ...editing, medicalNotes: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--af-border)]">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-[var(--af-border)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white rounded-lg cursor-pointer"
                style={{ backgroundColor: 'var(--af-primary)' }}
              >
                {saving ? 'Saving...' : 'Save Student'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Individual Student Profile Modal */}
      {viewing && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="print-area af-glass-modal border border-[var(--af-border)] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between gap-3 pb-3 border-b-2" style={{ borderColor: 'var(--af-primary)' }}>
              <div className="flex items-center gap-3">
                <SchoolCrest logoDataUrl={schoolSettings.logoDataUrl} size={46} />
                <div>
                  <div className="font-display text-xs font-bold tracking-wide text-[var(--af-heading)] uppercase">
                    {schoolSettings.schoolName}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {schoolSettings.subtitle} · Official Student Record
                  </div>
                </div>
              </div>
              <div className="no-print flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-[var(--af-border)] cursor-pointer"
                >
                  <Printer size={13} />
                  <span>Print</span>
                </button>
                <button type="button" onClick={() => setViewing(null)} className="p-1.5 cursor-pointer">
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--af-border)]">
              <div className="flex items-center gap-4">
                {viewing.photoUrl ? (
                  <img src={viewing.photoUrl} alt={viewing.fullName} className="w-16 h-16 rounded-xl object-cover border" />
                ) : (
                  <div
                    className="w-16 h-16 rounded-xl flex items-center justify-center text-xl font-semibold text-white"
                    style={{ backgroundColor: 'var(--af-primary)' }}
                  >
                    {viewing.fullName.slice(0, 1)}
                  </div>
                )}
                <div>
                  <h3 className="text-lg font-semibold text-[var(--af-heading)]">{viewing.fullName}</h3>
                  <div className="text-xs text-slate-500">
                    {viewing.admissionNumber} · {viewing.grade} ({viewing.className}) · {viewing.status}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div><span className="text-slate-500 block">Date of Birth</span>{viewing.dateOfBirth || '—'}</div>
              <div><span className="text-slate-500 block">Gender</span>{viewing.gender}</div>
              <div><span className="text-slate-500 block">Guardian</span>{viewing.guardianName || viewing.fatherName || '—'}</div>
              <div><span className="text-slate-500 block">Guardian Phone</span>{viewing.guardianPhone || '—'}</div>
              <div><span className="text-slate-500 block">Address</span>{viewing.address || '—'}</div>
              <div><span className="text-slate-500 block">Attendance Rate</span>{viewingStats.attPct}% ({viewingStats.attTotal} days)</div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-[var(--af-heading)] mb-2">Examination Results</h4>
              {viewingStats.results.length === 0 ? (
                <p className="text-xs text-slate-500">No examination marks recorded yet.</p>
              ) : (
                <table className="w-full text-xs border border-[var(--af-border)]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/40">
                      <th className="p-2 text-left">Exam</th>
                      <th className="p-2 text-left">Subject</th>
                      <th className="p-2 text-right">Marks</th>
                      <th className="p-2 text-right">Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--af-border)]">
                    {viewingStats.results.map((r) => (
                      <tr key={r.id}>
                        <td className="p-2">{r.examTitle || r.examId}</td>
                        <td className="p-2">{r.subject}</td>
                        <td className="p-2 text-right font-mono tabular-nums">{r.marksObtained}/{r.maxMarks}</td>
                        <td className="p-2 text-right font-semibold">{r.gradeLetter}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {viewingStats.achs.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-[var(--af-heading)] mb-1.5">Achievements</h4>
                <ul className="space-y-1 text-xs">
                  {viewingStats.achs.map((a) => (
                    <li key={a.id}>• {a.title} ({a.category}, {a.date})</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="no-print flex flex-wrap justify-between gap-2 pt-3 border-t border-[var(--af-border)]">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const num = parseInt(viewing.grade.replace(/\D/g, ''), 10) || 1;
                    const nextG = num < 13 ? `Grade ${num + 1}` : viewing.grade;
                    handleStatusAction(viewing, num >= 13 ? 'Graduated' : 'Active', nextG);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--af-border)] cursor-pointer"
                >
                  <ArrowUpRight size={13} />
                  <span>Promote Grade</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleStatusAction(viewing, 'Transferred')}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--af-border)] cursor-pointer"
                >
                  Transfer Student
                </button>
                <button
                  type="button"
                  onClick={() => handleStatusAction(viewing, 'Archived')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--af-border)] cursor-pointer"
                >
                  <Archive size={13} />
                  <span>Archive</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setViewing(null)}
                className="px-4 py-1.5 text-xs font-medium text-white rounded-lg cursor-pointer"
                style={{ backgroundColor: 'var(--af-primary)' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
