import React, { useState } from 'react';
import { Download, Plus, Save, Trash2, Upload } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { AppearanceStudio } from './AppearanceStudio';
import { SchoolCrest } from '../components/SchoolCrest';
import { AttendanceSymbolRule, GradingRule, SCHOOL_ID, SchoolSettings } from '../types/school';

export const SettingsModule: React.FC = () => {
  const {
    schoolSettings,
    isAdminRole,
    saveRecord,
    logAudit,
    notify,
    students,
    teachers,
    staff,
    classes,
    subjects,
    examinations,
    examinationResults,
    studentAttendance,
    payments,
  } = useApp();

  const [tab, setTab] = useState<'appearance' | 'profile' | 'academic_rules' | 'backup'>('appearance');
  const [profileForm, setProfileForm] = useState<SchoolSettings>({ ...schoolSettings });
  const [saving, setSaving] = useState(false);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      // Preserve SVG or reasonably sized PNG/JPG/WebP verbatim without recompression or cropping
      if (file.type === 'image/svg+xml' || file.size <= 450 * 1024) {
        setProfileForm((prev) => ({ ...prev, logoDataUrl: rawDataUrl }));
        notify('Official school logo loaded with original proportions — click Save School Profile to publish', 'info');
        return;
      }
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/png');
          setProfileForm((prev) => ({ ...prev, logoDataUrl: dataUrl }));
          notify('Official school logo loaded — click Save School Profile to publish', 'info');
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    try {
      const payload: SchoolSettings = {
        ...profileForm,
        schoolId: SCHOOL_ID,
        updatedAt: new Date().toISOString(),
      };
      await saveRecord('school_settings', 'profile', payload as unknown as Record<string, unknown>);
      await logAudit('UPDATE_SCHOOL_SETTINGS', 'Settings', 'school_settings/profile', 'Updated school profile & configuration');
      notify('School profile & rules saved', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save school settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportBackup = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      schoolSettings,
      counts: {
        students: students.length,
        teachers: teachers.length,
        staff: staff.length,
        classes: classes.length,
        subjects: subjects.length,
        examinations: examinations.length,
        results: examinationResults.length,
        attendance: studentAttendance.length,
        payments: payments.length,
      },
      data: {
        students,
        teachers,
        staff,
        classes,
        subjects,
        examinations,
        examinationResults,
        studentAttendance,
        payments,
      },
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `al-furkhan-sms-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    logAudit('EXPORT_BACKUP', 'Settings', 'backup', 'Downloaded full JSON database backup');
    notify('School backup JSON downloaded', 'success');
  };

  const updateSymbol = (idx: number, patch: Partial<AttendanceSymbolRule>) => {
    const next = [...profileForm.attendanceSymbols];
    next[idx] = { ...next[idx], ...patch };
    setProfileForm({ ...profileForm, attendanceSymbols: next });
  };

  const updateGradeRule = (idx: number, patch: Partial<GradingRule>) => {
    const next = [...profileForm.gradingScale];
    next[idx] = { ...next[idx], ...patch };
    setProfileForm({ ...profileForm, gradingScale: next });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit">
        {[
          { id: 'appearance', label: 'Appearance Studio' },
          { id: 'profile', label: 'School Profile' },
          { id: 'academic_rules', label: 'Grading & Attendance Symbols' },
          { id: 'backup', label: 'Backup & Recovery' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg cursor-pointer transition-colors ${
              tab === t.id
                ? 'bg-[var(--af-card-bg)] text-[var(--af-heading)] shadow-sm'
                : 'text-slate-500 hover:text-[var(--af-heading)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'appearance' && <AppearanceStudio />}

      {tab === 'profile' && (
        <form onSubmit={handleSaveSettings} className="af-card border border-[var(--af-border)] p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[var(--af-border)]">
            <div className="flex items-center gap-4">
              <SchoolCrest logoDataUrl={profileForm.logoDataUrl} size={76} />
              <div>
                <h3 className="text-base font-semibold text-[var(--af-heading)]">
                  Official School Emblem &amp; Profile
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl">
                  Preserves original proportions, Arabic calligraphy, and colours on login, sidebar, dashboard, reports, report cards, attendance registers, and receipts.
                </p>
                <div className="flex items-center gap-2 mt-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--af-border)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                    <Upload size={13} />
                    <span>Upload Official Emblem</span>
                    <input type="file" accept="image/*,.svg" onChange={handleLogoUpload} className="hidden" />
                  </label>
                  {profileForm.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setProfileForm({ ...profileForm, logoDataUrl: '' })}
                      className="text-xs font-medium cursor-pointer"
                      style={{ color: 'var(--af-link)' }}
                    >
                      Restore Official Emblem
                    </button>
                  )}
                </div>
              </div>
            </div>

            {isAdminRole && (
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white rounded-lg cursor-pointer self-start"
                style={{ backgroundColor: 'var(--af-primary)' }}
              >
                <Save size={14} />
                <span>{saving ? 'Saving...' : 'Save School Profile'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium mb-1">School Name</label>
              <input
                type="text"
                required
                value={profileForm.schoolName}
                onChange={(e) => setProfileForm({ ...profileForm, schoolName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Location / Subtitle</label>
              <input
                type="text"
                value={profileForm.subtitle}
                onChange={(e) => setProfileForm({ ...profileForm, subtitle: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Principal Name</label>
              <input
                type="text"
                value={profileForm.principalName}
                onChange={(e) => setProfileForm({ ...profileForm, principalName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">School Census / Registration Code</label>
              <input
                type="text"
                value={profileForm.schoolCode}
                onChange={(e) => setProfileForm({ ...profileForm, schoolCode: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Telephone</label>
              <input
                type="text"
                value={profileForm.telephone}
                onChange={(e) => setProfileForm({ ...profileForm, telephone: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Official Email</label>
              <input
                type="email"
                value={profileForm.email}
                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Website</label>
              <input
                type="text"
                value={profileForm.website}
                onChange={(e) => setProfileForm({ ...profileForm, website: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Active Academic Year</label>
              <input
                type="text"
                value={profileForm.activeAcademicYear}
                onChange={(e) => setProfileForm({ ...profileForm, activeAcademicYear: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">School Opening Date</label>
              <input
                type="date"
                value={profileForm.openingDate}
                onChange={(e) => setProfileForm({ ...profileForm, openingDate: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
              />
            </div>
            <div className="flex items-center gap-3 pt-5">
              <input
                id="transportToggle"
                type="checkbox"
                checked={profileForm.transportEnabled}
                onChange={(e) => setProfileForm({ ...profileForm, transportEnabled: e.target.checked })}
                className="w-4 h-4 accent-[var(--af-primary)]"
              />
              <label htmlFor="transportToggle" className="font-medium cursor-pointer">
                Enable School Transport Module in Navigation
              </label>
            </div>
            <div className="md:col-span-2">
              <label className="block font-medium mb-1">School Address</label>
              <input
                type="text"
                value={profileForm.address}
                onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
              />
            </div>
          </div>
        </form>
      )}

      {tab === 'academic_rules' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="af-card border border-[var(--af-border)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold text-[var(--af-heading)]">
                  Configurable Attendance Symbols (AI Scanner)
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Define how handwritten register marks map to attendance statuses.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setProfileForm({
                    ...profileForm,
                    attendanceSymbols: [
                      ...profileForm.attendanceSymbols,
                      { symbol: '', meaning: 'Present', description: '' },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--af-border)] cursor-pointer"
              >
                <Plus size={13} />
                <span>Add Symbol</span>
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {profileForm.attendanceSymbols.map((sym, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={sym.symbol}
                    onChange={(e) => updateSymbol(idx, { symbol: e.target.value })}
                    placeholder="Symbol"
                    className="col-span-2 px-2 py-1.5 rounded border border-[var(--af-border)] bg-[var(--af-card-bg)] text-center font-mono"
                  />
                  <select
                    value={sym.meaning}
                    onChange={(e) =>
                      updateSymbol(idx, {
                        meaning: e.target.value as AttendanceSymbolRule['meaning'],
                      })
                    }
                    className="col-span-4 px-2 py-1.5 rounded border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                  >
                    <option value="Present">Present</option>
                    <option value="Absent">Absent</option>
                    <option value="Late">Late</option>
                    <option value="Excused">Excused</option>
                  </select>
                  <input
                    type="text"
                    value={sym.description || ''}
                    onChange={(e) => updateSymbol(idx, { description: e.target.value })}
                    placeholder="Description"
                    className="col-span-5 px-2 py-1.5 rounded border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setProfileForm({
                        ...profileForm,
                        attendanceSymbols: profileForm.attendanceSymbols.filter((_, i) => i !== idx),
                      })
                    }
                    className="col-span-1 p-1.5 text-red-600 cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="af-card border border-[var(--af-border)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold text-[var(--af-heading)]">
                  Grading Scale & Pass Mark
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Used automatically when calculating examination results and report cards.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span>Pass Mark:</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={profileForm.passMark}
                  onChange={(e) => setProfileForm({ ...profileForm, passMark: Number(e.target.value) })}
                  className="w-16 px-2 py-1 rounded border border-[var(--af-border)] bg-[var(--af-card-bg)] font-mono tabular-nums"
                />
              </div>
            </div>
            <div className="space-y-2 text-xs">
              {profileForm.gradingScale.map((g, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={g.grade}
                    onChange={(e) => updateGradeRule(idx, { grade: e.target.value })}
                    className="col-span-2 px-2 py-1.5 rounded border border-[var(--af-border)] bg-[var(--af-card-bg)] font-semibold text-center"
                  />
                  <input
                    type="number"
                    value={g.minMark}
                    onChange={(e) => updateGradeRule(idx, { minMark: Number(e.target.value) })}
                    className="col-span-2 px-2 py-1.5 rounded border border-[var(--af-border)] bg-[var(--af-card-bg)] font-mono tabular-nums"
                  />
                  <input
                    type="number"
                    value={g.maxMark}
                    onChange={(e) => updateGradeRule(idx, { maxMark: Number(e.target.value) })}
                    className="col-span-2 px-2 py-1.5 rounded border border-[var(--af-border)] bg-[var(--af-card-bg)] font-mono tabular-nums"
                  />
                  <input
                    type="text"
                    value={g.remark}
                    onChange={(e) => updateGradeRule(idx, { remark: e.target.value })}
                    className="col-span-6 px-2 py-1.5 rounded border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                  />
                </div>
              ))}
            </div>
            {isAdminRole && (
              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveSettings()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white rounded-lg cursor-pointer"
                  style={{ backgroundColor: 'var(--af-primary)' }}
                >
                  <Save size={14} />
                  <span>{saving ? 'Saving...' : 'Save Grading & Symbol Rules'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'backup' && (
        <div className="af-card border border-[var(--af-border)] p-6 space-y-4">
          <h3 className="text-base font-semibold text-[var(--af-heading)]">
            School Data Backup & Recovery Export
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
            Download a complete JSON snapshot of all school records currently persisted in Cloud Firestore, including students, faculty, attendance logs, examination results, fee payments, and institutional configuration.
          </p>
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white rounded-lg cursor-pointer"
            style={{ backgroundColor: 'var(--af-primary)' }}
          >
            <Download size={15} />
            <span>Download Full School JSON Backup</span>
          </button>
        </div>
      )}
    </div>
  );
};
