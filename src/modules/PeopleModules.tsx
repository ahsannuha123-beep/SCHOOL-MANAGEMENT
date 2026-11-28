import React, { useMemo, useState } from 'react';
import { Check, Eye, MessageSquarePlus, Pencil, Plus, Search, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ParentRecord, SCHOOL_ID, StaffMember, Teacher } from '../types/school';
import { sanitizeId } from '../lib/exportUtils';

export const TeachersModule: React.FC = () => {
  const {
    teachers,
    employeeAttendance,
    timetables,
    currentUser,
    saveRecord,
    logAudit,
    notify,
  } = useApp();

  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Partial<Teacher> | null>(null);
  const [viewing, setViewing] = useState<Teacher | null>(null);
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers.filter(
      (t) =>
        !q ||
        t.fullName.toLowerCase().includes(q) ||
        t.employeeId.toLowerCase().includes(q) ||
        (t.specialization || '').toLowerCase().includes(q)
    );
  }, [teachers, search]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.employeeId || !editing?.fullName) {
      notify('Employee ID and full name are required', 'error');
      return;
    }
    const id = editing.id || sanitizeId(`tch_${editing.employeeId}`);
    const now = new Date().toISOString();
    const payload: Omit<Teacher, 'id'> = {
      schoolId: SCHOOL_ID,
      employeeId: editing.employeeId.trim(),
      fullName: editing.fullName.trim(),
      dateOfBirth: editing.dateOfBirth || '',
      gender: editing.gender || 'Male',
      address: editing.address || '',
      contactNumber: editing.contactNumber || '',
      email: editing.email || '',
      qualifications: editing.qualifications || '',
      specialization: editing.specialization || '',
      joiningDate: editing.joiningDate || '',
      status: editing.status || 'Active',
      assignedClasses: editing.assignedClasses || [],
      assignedSubjects: editing.assignedSubjects || [],
      createdAt: editing.createdAt || now,
      updatedAt: now,
    };
    await saveRecord('teachers', id, payload as unknown as Record<string, unknown>);
    await logAudit(editing.id ? 'UPDATE_TEACHER' : 'CREATE_TEACHER', 'Teachers', id, payload.fullName);
    notify('Teacher profile saved', 'success');
    setEditing(null);
  };

  const markTeacherAttendance = async (t: Teacher, status: 'Present' | 'Absent' | 'Late' | 'Leave') => {
    const id = sanitizeId(`eatt_${attDate}_${t.id}`);
    await saveRecord('employee_attendance', id, {
      schoolId: SCHOOL_ID,
      employeeId: t.id,
      employeeType: 'Teacher',
      employeeName: t.fullName,
      date: attDate,
      status,
      markedBy: currentUser?.displayName || 'Admin',
    });
    notify(`Marked ${t.fullName} as ${status} for ${attDate}`, 'success');
  };

  return (
    <div className="space-y-5">
      <div className="af-card border border-[var(--af-border)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search teachers, ID, subject..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
            />
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">Attendance Date:</span>
            <input
              type="date"
              value={attDate}
              onChange={(e) => setAttDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              employeeId: `EMP-${101 + teachers.length}`,
              fullName: '',
              gender: 'Male',
              status: 'Active',
              assignedClasses: [],
              assignedSubjects: [],
            })
          }
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white rounded-lg cursor-pointer"
          style={{ backgroundColor: 'var(--af-primary)' }}
        >
          <Plus size={14} />
          <span>Add Teacher</span>
        </button>
      </div>

      <div className="af-card border border-[var(--af-border)] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--af-border)] bg-slate-50/70 dark:bg-slate-800/40 text-slate-500">
            <tr>
              <th className="py-3 px-4">Emp ID</th>
              <th className="py-3 px-4">Teacher Name</th>
              <th className="py-3 px-4">Specialization & Classes</th>
              <th className="py-3 px-4">Workload</th>
              <th className="py-3 px-4">Daily Attendance ({attDate})</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--af-border)]">
            {filtered.map((t) => {
              const att = employeeAttendance.find((a) => a.employeeId === t.id && a.date === attDate);
              const periods = timetables.filter((sl) => sl.teacherId === t.id || sl.teacherName === t.fullName).length;
              return (
                <tr key={t.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                  <td className="py-3 px-4 font-mono">{t.employeeId}</td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-[var(--af-heading)]">{t.fullName}</div>
                    <div className="text-[11px] text-slate-500">{t.qualifications || t.email}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div>{t.specialization || '—'}</div>
                    <div className="text-[11px] text-slate-500">
                      {(t.assignedClasses || []).join(', ') || 'No classes'}
                    </div>
                  </td>
                  <td className="py-3 px-4 tabular-nums">
                    {periods} periods/wk · {(t.assignedClasses || []).length} classes
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1">
                      {(['Present', 'Absent', 'Late', 'Leave'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => markTeacherAttendance(t, st)}
                          className={`px-2 py-1 rounded text-[11px] border cursor-pointer ${
                            att?.status === st
                              ? 'text-white border-transparent'
                              : 'border-[var(--af-border)] hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                          style={att?.status === st ? { backgroundColor: 'var(--af-primary)' } : undefined}
                        >
                          {st[0]}
                        </button>
                      ))}
                      {att && <span className="ml-1 text-[11px] text-slate-500">{att.status}</span>}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button type="button" onClick={() => setViewing(t)} className="p-1.5 cursor-pointer" title="Profile">
                      <Eye size={14} />
                    </button>
                    <button type="button" onClick={() => setEditing(t)} className="p-1.5 cursor-pointer ml-1" title="Edit">
                      <Pencil size={14} />
                    </button>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">No teachers recorded yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="af-glass-modal border border-[var(--af-border)] rounded-2xl max-w-xl w-full p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[var(--af-border)]">
              <h3 className="text-sm font-semibold text-[var(--af-heading)]">
                {editing.id ? 'Edit Teacher' : 'Add Teacher'}
              </h3>
              <button type="button" onClick={() => setEditing(null)} className="cursor-pointer"><X size={16} /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Employee ID *</label>
                <input
                  required
                  value={editing.employeeId || ''}
                  onChange={(e) => setEditing({ ...editing, employeeId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Full Name *</label>
                <input
                  required
                  value={editing.fullName || ''}
                  onChange={(e) => setEditing({ ...editing, fullName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Specialization</label>
                <input
                  value={editing.specialization || ''}
                  onChange={(e) => setEditing({ ...editing, specialization: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Qualifications</label>
                <input
                  value={editing.qualifications || ''}
                  onChange={(e) => setEditing({ ...editing, qualifications: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Contact Number</label>
                <input
                  value={editing.contactNumber || ''}
                  onChange={(e) => setEditing({ ...editing, contactNumber: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Email</label>
                <input
                  type="email"
                  value={editing.email || ''}
                  onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Assigned Classes (comma-separated)</label>
                <input
                  value={(editing.assignedClasses || []).join(', ')}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      assignedClasses: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                    })
                  }
                  placeholder="10-A, 10-B"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Assigned Subjects (comma-separated)</label>
                <input
                  value={(editing.assignedSubjects || []).join(', ')}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      assignedSubjects: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                    })
                  }
                  placeholder="Mathematics"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-lg border border-[var(--af-border)] cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-white rounded-lg cursor-pointer" style={{ backgroundColor: 'var(--af-primary)' }}>
                Save Teacher
              </button>
            </div>
          </form>
        </div>
      )}

      {viewing && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="af-glass-modal border border-[var(--af-border)] rounded-2xl max-w-md w-full p-6 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--af-border)] pb-2">
              <h3 className="text-sm font-semibold text-[var(--af-heading)]">{viewing.fullName}</h3>
              <button type="button" onClick={() => setViewing(null)} className="cursor-pointer"><X size={16} /></button>
            </div>
            <div><strong>Employee ID:</strong> {viewing.employeeId}</div>
            <div><strong>Specialization:</strong> {viewing.specialization || '—'}</div>
            <div><strong>Qualifications:</strong> {viewing.qualifications || '—'}</div>
            <div><strong>Email / Phone:</strong> {viewing.email || '—'} · {viewing.contactNumber || '—'}</div>
            <div><strong>Classes:</strong> {(viewing.assignedClasses || []).join(', ') || '—'}</div>
            <div><strong>Subjects:</strong> {(viewing.assignedSubjects || []).join(', ') || '—'}</div>
            <div><strong>Status:</strong> {viewing.status}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export const StaffModule: React.FC = () => {
  const { staff, employeeAttendance, currentUser, saveRecord, logAudit, notify } = useApp();
  const [editing, setEditing] = useState<Partial<StaffMember> | null>(null);
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.employeeId || !editing?.fullName || !editing?.designation) return;
    const id = editing.id || sanitizeId(`stf_${editing.employeeId}`);
    await saveRecord('staff', id, {
      schoolId: SCHOOL_ID,
      employeeId: editing.employeeId.trim(),
      fullName: editing.fullName.trim(),
      designation: editing.designation.trim(),
      department: editing.department || 'Administration',
      contactNumber: editing.contactNumber || '',
      email: editing.email || '',
      joiningDate: editing.joiningDate || '',
      status: editing.status || 'Active',
      createdAt: editing.createdAt || new Date().toISOString(),
    });
    await logAudit('SAVE_STAFF', 'Staff', id, editing.fullName);
    notify('Staff member saved', 'success');
    setEditing(null);
  };

  const markAttendance = async (s: StaffMember, status: 'Present' | 'Absent' | 'Late' | 'Leave') => {
    await saveRecord('employee_attendance', sanitizeId(`eatt_${attDate}_${s.id}`), {
      schoolId: SCHOOL_ID,
      employeeId: s.id,
      employeeType: 'Staff',
      employeeName: s.fullName,
      date: attDate,
      status,
      markedBy: currentUser?.displayName || 'Admin',
    });
    notify(`Marked ${s.fullName}: ${status}`, 'success');
  };

  return (
    <div className="space-y-5">
      <div className="af-card border border-[var(--af-border)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-medium text-[var(--af-heading)]">Non-Teaching Staff Attendance Date:</span>
          <input
            type="date"
            value={attDate}
            onChange={(e) => setAttDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
          />
        </div>
        <button
          type="button"
          onClick={() => setEditing({ employeeId: `STF-0${staff.length + 1}`, status: 'Active' })}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white rounded-lg cursor-pointer"
          style={{ backgroundColor: 'var(--af-primary)' }}
        >
          <Plus size={14} />
          <span>Add Staff Member</span>
        </button>
      </div>

      <div className="af-card border border-[var(--af-border)] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--af-border)] bg-slate-50/70 dark:bg-slate-800/40 text-slate-500">
            <tr>
              <th className="py-3 px-4">ID</th>
              <th className="py-3 px-4">Name</th>
              <th className="py-3 px-4">Designation & Dept</th>
              <th className="py-3 px-4">Contact</th>
              <th className="py-3 px-4">Attendance ({attDate})</th>
              <th className="py-3 px-4 text-right">Edit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--af-border)]">
            {staff.map((s) => {
              const att = employeeAttendance.find((a) => a.employeeId === s.id && a.date === attDate);
              return (
                <tr key={s.id}>
                  <td className="py-3 px-4 font-mono">{s.employeeId}</td>
                  <td className="py-3 px-4 font-medium text-[var(--af-heading)]">{s.fullName}</td>
                  <td className="py-3 px-4">{s.designation} · {s.department}</td>
                  <td className="py-3 px-4 font-mono">{s.contactNumber}</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1">
                      {(['Present', 'Absent', 'Late', 'Leave'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => markAttendance(s, st)}
                          className={`px-2 py-1 rounded text-[11px] border cursor-pointer ${
                            att?.status === st ? 'text-white border-transparent' : 'border-[var(--af-border)]'
                          }`}
                          style={att?.status === st ? { backgroundColor: 'var(--af-primary)' } : undefined}
                        >
                          {st[0]}
                        </button>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button type="button" onClick={() => setEditing(s)} className="p-1.5 cursor-pointer">
                      <Pencil size={14} />
                    </button>
                  </td>
                </tr>
              );
            })}
            {staff.length === 0 && (
              <tr><td colSpan={6} className="py-8 text-center text-slate-500">No staff members added yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="af-glass-modal border border-[var(--af-border)] rounded-2xl max-w-md w-full p-6 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-[var(--af-heading)]">Staff Profile</h3>
            <input required placeholder="Employee ID" value={editing.employeeId || ''} onChange={(e) => setEditing({ ...editing, employeeId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <input required placeholder="Full Name" value={editing.fullName || ''} onChange={(e) => setEditing({ ...editing, fullName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <input required placeholder="Designation" value={editing.designation || ''} onChange={(e) => setEditing({ ...editing, designation: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <input placeholder="Department" value={editing.department || ''} onChange={(e) => setEditing({ ...editing, department: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <input placeholder="Contact Number" value={editing.contactNumber || ''} onChange={(e) => setEditing({ ...editing, contactNumber: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-lg border border-[var(--af-border)] cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 text-white rounded-lg cursor-pointer" style={{ backgroundColor: 'var(--af-primary)' }}>Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export const ParentsModule: React.FC = () => {
  const { parents, students, currentUser, saveRecord, notify } = useApp();
  const [editing, setEditing] = useState<Partial<ParentRecord> | null>(null);
  const [commModal, setCommModal] = useState<ParentRecord | null>(null);
  const [commNote, setCommNote] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.fullName || !editing?.contactNumber) return;
    const id = editing.id || sanitizeId(`par_${Date.now()}`);
    await saveRecord('parents', id, {
      schoolId: SCHOOL_ID,
      fullName: editing.fullName.trim(),
      relationship: editing.relationship || 'Father',
      contactNumber: editing.contactNumber.trim(),
      email: editing.email || '',
      address: editing.address || '',
      emergencyContact: editing.emergencyContact || '',
      linkedStudentIds: editing.linkedStudentIds || [],
      communicationHistory: editing.communicationHistory || [],
      createdAt: editing.createdAt || new Date().toISOString(),
    });
    notify('Parent/Guardian saved', 'success');
    setEditing(null);
  };

  const addCommunication = async () => {
    if (!commModal || !commNote.trim()) return;
    const nextHist = [
      ...(commModal.communicationHistory || []),
      {
        id: `c_${Date.now()}`,
        date: new Date().toISOString().slice(0, 10),
        channel: 'School Office Log',
        summary: commNote.trim(),
        loggedBy: currentUser?.displayName || 'Staff',
      },
    ];
    await saveRecord('parents', commModal.id, { ...commModal, communicationHistory: nextHist });
    setCommModal({ ...commModal, communicationHistory: nextHist });
    setCommNote('');
    notify('Communication note added', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="af-card border border-[var(--af-border)] p-4 flex items-center justify-between">
        <span className="text-xs text-slate-500">
          Supports linking multiple students to a single guardian profile & tracking communication logs.
        </span>
        <button
          type="button"
          onClick={() => setEditing({ relationship: 'Father', linkedStudentIds: [] })}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white rounded-lg cursor-pointer"
          style={{ backgroundColor: 'var(--af-primary)' }}
        >
          <Plus size={14} />
          <span>Add Parent / Guardian</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {parents.map((p) => {
          const linked = students.filter((s) => (p.linkedStudentIds || []).includes(s.id));
          return (
            <div key={p.id} className="af-card border border-[var(--af-border)] p-4 space-y-2.5 text-xs">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-sm font-semibold text-[var(--af-heading)]">{p.fullName}</div>
                  <div className="text-slate-500">{p.relationship} · {p.contactNumber}</div>
                </div>
                <button type="button" onClick={() => setEditing(p)} className="p-1 cursor-pointer">
                  <Pencil size={14} />
                </button>
              </div>
              <div className="text-slate-500">{p.address || 'No address listed'}</div>
              <div>
                <div className="font-medium text-[var(--af-heading)] mb-1">Linked Students:</div>
                {linked.length === 0 ? (
                  <span className="text-slate-400">None linked</span>
                ) : (
                  <ul className="space-y-0.5">
                    {linked.map((s) => (
                      <li key={s.id}>• {s.fullName} ({s.className})</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="pt-2 border-t border-[var(--af-border)] flex items-center justify-between">
                <span className="text-slate-500">{(p.communicationHistory || []).length} logs</span>
                <button
                  type="button"
                  onClick={() => setCommModal(p)}
                  className="inline-flex items-center gap-1 font-medium cursor-pointer"
                  style={{ color: 'var(--af-link)' }}
                >
                  <MessageSquarePlus size={13} />
                  <span>Communication Log</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="af-glass-modal border border-[var(--af-border)] rounded-2xl max-w-lg w-full p-6 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-[var(--af-heading)]">Parent / Guardian Profile</h3>
            <input required placeholder="Full Name" value={editing.fullName || ''} onChange={(e) => setEditing({ ...editing, fullName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <div className="grid grid-cols-2 gap-3">
              <input placeholder="Relationship" value={editing.relationship || ''} onChange={(e) => setEditing({ ...editing, relationship: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
              <input required placeholder="Contact Number" value={editing.contactNumber || ''} onChange={(e) => setEditing({ ...editing, contactNumber: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            </div>
            <input placeholder="Address" value={editing.address || ''} onChange={(e) => setEditing({ ...editing, address: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]" />
            <div>
              <label className="block font-medium mb-1">Link Students</label>
              <div className="max-h-36 overflow-y-auto border border-[var(--af-border)] rounded-lg p-2 space-y-1">
                {students.map((st) => {
                  const checked = (editing.linkedStudentIds || []).includes(st.id);
                  return (
                    <label key={st.id} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const cur = editing.linkedStudentIds || [];
                          setEditing({
                            ...editing,
                            linkedStudentIds: checked ? cur.filter((x) => x !== st.id) : [...cur, st.id],
                          });
                        }}
                      />
                      <span>{st.fullName} ({st.admissionNumber})</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-lg border border-[var(--af-border)] cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 text-white rounded-lg cursor-pointer" style={{ backgroundColor: 'var(--af-primary)' }}>Save</button>
            </div>
          </form>
        </div>
      )}

      {commModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="af-glass-modal border border-[var(--af-border)] rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--af-border)] pb-2">
              <h3 className="font-semibold text-[var(--af-heading)]">Communication Log — {commModal.fullName}</h3>
              <button type="button" onClick={() => setCommModal(null)} className="cursor-pointer"><X size={16} /></button>
            </div>
            <div className="max-h-52 overflow-y-auto space-y-2">
              {(commModal.communicationHistory || []).map((c) => (
                <div key={c.id} className="p-2.5 rounded-lg border border-[var(--af-border)]">
                  <div className="font-medium">{c.date} · {c.loggedBy}</div>
                  <div className="text-slate-600 dark:text-slate-300 mt-0.5">{c.summary}</div>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={commNote}
                onChange={(e) => setCommNote(e.target.value)}
                placeholder="Log phone call or parent meeting note..."
                className="flex-1 px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
              />
              <button
                type="button"
                onClick={addCommunication}
                className="px-3 py-2 text-white rounded-lg cursor-pointer"
                style={{ backgroundColor: 'var(--af-primary)' }}
              >
                <Check size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
