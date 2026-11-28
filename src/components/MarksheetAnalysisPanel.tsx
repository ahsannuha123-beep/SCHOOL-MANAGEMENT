import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Award,
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Printer,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  ExaminationResult,
  ExtractedScanRow,
  GradingRule,
  ScannerMode,
  ScanWorkflowStatus,
} from '../types/school';
import { computeGrade, exportToCsv, exportToExcelHtml } from '../lib/exportUtils';
import { DonutBreakdownChart, SimpleBarChart } from './Charts';
import { SchoolCrest } from './SchoolCrest';

export type MarksheetSortKey = 'rank' | 'highest' | 'lowest' | 'admission' | 'name' | 'order';

export interface AnalyzedMarksheetEntry {
  rowId: string;
  orderIndex: number;
  studentId: string | null;
  admissionNumber: string;
  studentName: string;
  mark: number | null;
  maxMarks: number;
  percentage: number | null;
  gradeLetter: string;
  isAbsent: boolean;
  isBlank: boolean;
  isPass: boolean | null;
  rank: number | null;
  verificationStatus: ExtractedScanRow['verificationStatus'];
}

export interface MarksheetAnalyticsSummary {
  entries: AnalyzedMarksheetEntry[];
  totalStudents: number;
  gradedCount: number;
  absentCount: number;
  blankCount: number;
  highestMark: number | null;
  lowestMark: number | null;
  averageMark: number | null;
  medianMark: number | null;
  totalMarksSum: number;
  passCount: number;
  failCount: number;
  passPercentage: number;
  gradeDistribution: Array<{ label: string; value: number; color: string }>;
  rangeBuckets: Array<{ label: string; value: number; hint: string }>;
}

const GRADE_COLORS: Record<string, string> = {
  A: '#00A551',
  B: '#00ADEF',
  C: '#FFCA0A',
  S: '#f97316',
  W: '#ef4444',
};

export function computeMarksheetAnalytics(
  rows: ExtractedScanRow[],
  mode: ScannerMode,
  maxMarks: number,
  passMarkPct: number,
  gradingScale: GradingRule[],
  selectedPrintedSubject?: string
): MarksheetAnalyticsSummary {
  const safeMax = Math.max(1, maxMarks || 100);
  const activeRows = rows.filter((r) => r.verificationStatus !== 'Rejected');

  // Deduplicate by matchedStudentId so duplicate rows are never double-counted
  const seenStudentIds = new Set<string>();
  const rawEntries: Array<Omit<AnalyzedMarksheetEntry, 'rank'>> = [];

  activeRows.forEach((r, idx) => {
    const dedupeKey = r.matchedStudentId ? `stu:${r.matchedStudentId}` : `row:${r.id}`;
    if (seenStudentIds.has(dedupeKey)) return;
    seenStudentIds.add(dedupeKey);

    const admissionNumber = r.matchedAdmissionNumber || r.extractedAdmissionNo || '—';
    const studentName = r.matchedStudentName || r.extractedName || 'Unnamed Student';

    let mark: number | null = null;
    let isAbsent = Boolean(r.isAbsent);
    let isBlank = Boolean(r.isBlank);

    if (mode === 'printed_marks') {
      const subs = r.marksBySubject || [];
      const targetSub =
        selectedPrintedSubject && selectedPrintedSubject !== '__ALL__'
          ? subs.find((s) => s.subject === selectedPrintedSubject)
          : undefined;

      if (targetSub) {
        isAbsent = Boolean(targetSub.isAbsent);
        isBlank = Boolean(targetSub.isBlank);
        mark =
          !isBlank &&
          !isAbsent &&
          targetSub.numericMark !== null &&
          targetSub.numericMark !== undefined
            ? targetSub.numericMark
            : null;
      } else {
        const validSubs = subs.filter(
          (s) => !s.isBlank && !s.isAbsent && s.numericMark !== null && s.numericMark !== undefined
        );
        if (validSubs.length > 0) {
          const avg =
            validSubs.reduce((acc, s) => acc + Number(s.numericMark || 0), 0) / validSubs.length;
          mark = Number(avg.toFixed(1));
          isBlank = false;
          isAbsent = false;
        } else {
          mark = null;
          isBlank = true;
          isAbsent = subs.length > 0 && subs.every((s) => s.isAbsent);
        }
      }
    } else {
      mark =
        !isBlank && !isAbsent && r.numericMark !== null && r.numericMark !== undefined
          ? Number(r.numericMark)
          : null;
    }

    const validNumeric = mark !== null && !Number.isNaN(mark) && mark >= 0 && mark <= safeMax;
    const cleanMark = validNumeric ? mark : null;
    const percentage =
      cleanMark !== null ? Number(((cleanMark / safeMax) * 100).toFixed(1)) : null;
    const gradeLetter =
      cleanMark !== null ? computeGrade(cleanMark, safeMax, gradingScale) : isAbsent ? 'AB' : '—';
    const isPass = percentage !== null ? percentage >= passMarkPct : null;

    rawEntries.push({
      rowId: r.id,
      orderIndex: r.rowIndex || idx + 1,
      studentId: r.matchedStudentId,
      admissionNumber,
      studentName,
      mark: cleanMark,
      maxMarks: safeMax,
      percentage,
      gradeLetter,
      isAbsent,
      isBlank: cleanMark === null,
      isPass,
      verificationStatus: r.verificationStatus,
    });
  });

  // Strict competition ranking on valid numeric marks only
  const sortedMarks = rawEntries
    .filter((e) => e.mark !== null)
    .map((e) => e.mark as number)
    .sort((a, b) => b - a);

  const entries: AnalyzedMarksheetEntry[] = rawEntries.map((e) => {
    if (e.mark === null) return { ...e, rank: null };
    const rank = sortedMarks.indexOf(e.mark) + 1;
    return { ...e, rank };
  });

  const gradedMarks = entries
    .filter((e) => e.mark !== null)
    .map((e) => e.mark as number)
    .sort((a, b) => a - b);

  const gradedCount = gradedMarks.length;
  const absentCount = entries.filter((e) => e.isAbsent).length;
  const blankCount = entries.filter((e) => e.mark === null && !e.isAbsent).length;
  const totalMarksSum = gradedMarks.reduce((acc, m) => acc + m, 0);
  const highestMark = gradedCount > 0 ? gradedMarks[gradedCount - 1] : null;
  const lowestMark = gradedCount > 0 ? gradedMarks[0] : null;
  const averageMark = gradedCount > 0 ? Number((totalMarksSum / gradedCount).toFixed(1)) : null;
  const medianMark =
    gradedCount === 0
      ? null
      : gradedCount % 2 === 1
      ? gradedMarks[Math.floor(gradedCount / 2)]
      : Number(
          ((gradedMarks[gradedCount / 2 - 1] + gradedMarks[gradedCount / 2]) / 2).toFixed(1)
        );

  const passCount = entries.filter((e) => e.isPass === true).length;
  const failCount = entries.filter((e) => e.isPass === false).length;
  const passPercentage = gradedCount > 0 ? Math.round((passCount / gradedCount) * 100) : 0;

  // Grade distribution
  const gradeCounts = new Map<string, number>();
  gradingScale.forEach((g) => gradeCounts.set(g.grade, 0));
  entries.forEach((e) => {
    if (e.mark !== null && e.gradeLetter && e.gradeLetter !== '—' && e.gradeLetter !== 'AB') {
      gradeCounts.set(e.gradeLetter, (gradeCounts.get(e.gradeLetter) || 0) + 1);
    }
  });
  const gradeDistribution = Array.from(gradeCounts.entries()).map(([label, value]) => ({
    label: `Grade ${label}`,
    value,
    color: GRADE_COLORS[label] || '#94a3b8',
  }));

  // Marks percentage ranges
  const pcts = entries.filter((e) => e.percentage !== null).map((e) => e.percentage as number);
  const rangeBuckets = [
    { label: '0–34%', min: 0, max: 34.99 },
    { label: '35–49%', min: 35, max: 49.99 },
    { label: '50–64%', min: 50, max: 64.99 },
    { label: '65–74%', min: 65, max: 74.99 },
    { label: '75–100%', min: 75, max: 100.1 },
  ].map((b) => {
    const count = pcts.filter((p) => p >= b.min && p <= b.max).length;
    return {
      label: b.label,
      value: count,
      hint: `${b.label}: ${count} student(s)`,
    };
  });

  return {
    entries,
    totalStudents: entries.length,
    gradedCount,
    absentCount,
    blankCount,
    highestMark,
    lowestMark,
    averageMark,
    medianMark,
    totalMarksSum,
    passCount,
    failCount,
    passPercentage,
    gradeDistribution,
    rangeBuckets,
  };
}

interface MarksheetAnalysisPanelProps {
  rows: ExtractedScanRow[];
  mode: ScannerMode;
  schoolName: string;
  schoolSubtitle: string;
  logoDataUrl?: string;
  academicYear: string;
  term: string;
  examTitle: string;
  grade: string;
  className: string;
  subject: string;
  maxMarks: number;
  teacherName: string;
  scanDate: string;
  scanJobId: string | null;
  workflowStatus: ScanWorkflowStatus;
  isSandbox: boolean;
  passMark: number;
  gradingScale: GradingRule[];
  detectedSubjects?: string[];
  allExaminationResults?: ExaminationResult[];
  onBackToVerification?: () => void;
}

export const MarksheetAnalysisPanel: React.FC<MarksheetAnalysisPanelProps> = ({
  rows,
  mode,
  schoolName,
  schoolSubtitle,
  logoDataUrl,
  academicYear,
  term,
  examTitle,
  grade,
  className,
  subject,
  maxMarks,
  teacherName,
  scanDate,
  scanJobId,
  workflowStatus,
  isSandbox,
  passMark,
  gradingScale,
  detectedSubjects = [],
  allExaminationResults = [],
  onBackToVerification,
}) => {
  const [sortBy, setSortBy] = useState<MarksheetSortKey>('rank');
  const [printedSubjectFilter, setPrintedSubjectFilter] = useState<string>(
    detectedSubjects[0] || '__ALL__'
  );

  const effectiveSubject =
    mode === 'printed_marks'
      ? printedSubjectFilter === '__ALL__'
        ? 'All Subjects (Average)'
        : printedSubjectFilter
      : subject;

  const isApprovedOrVerified =
    workflowStatus === 'Verified' || workflowStatus === 'Approved' || workflowStatus === 'Saved';

  const analytics = useMemo(
    () =>
      computeMarksheetAnalytics(
        rows,
        mode,
        maxMarks,
        passMark,
        gradingScale,
        printedSubjectFilter
      ),
    [rows, mode, maxMarks, passMark, gradingScale, printedSubjectFilter]
  );

  const sortedEntries = useMemo(() => {
    const list = [...analytics.entries];
    list.sort((a, b) => {
      if (sortBy === 'rank' || sortBy === 'highest') {
        if (a.mark === null && b.mark === null) return a.orderIndex - b.orderIndex;
        if (a.mark === null) return 1;
        if (b.mark === null) return -1;
        return b.mark - a.mark || a.admissionNumber.localeCompare(b.admissionNumber);
      }
      if (sortBy === 'lowest') {
        if (a.mark === null && b.mark === null) return a.orderIndex - b.orderIndex;
        if (a.mark === null) return 1;
        if (b.mark === null) return -1;
        return a.mark - b.mark || a.admissionNumber.localeCompare(b.admissionNumber);
      }
      if (sortBy === 'admission') {
        return a.admissionNumber.localeCompare(b.admissionNumber, undefined, { numeric: true });
      }
      if (sortBy === 'name') {
        return a.studentName.localeCompare(b.studentName);
      }
      return a.orderIndex - b.orderIndex;
    });
    return list;
  }, [analytics.entries, sortBy]);

  const studentBarData = useMemo(
    () =>
      sortedEntries
        .filter((e) => e.mark !== null)
        .slice(0, 14)
        .map((e) => ({
          label: e.studentName.split(' ').slice(-1)[0] || e.admissionNumber,
          value: e.mark as number,
          hint: `${e.studentName} (${e.admissionNumber}): ${e.mark}/${e.maxMarks}`,
        })),
    [sortedEntries]
  );

  const subjectBenchmarkData = useMemo(() => {
    const map = new Map<string, { sum: number; count: number }>();
    if (analytics.averageMark !== null) {
      map.set(`${effectiveSubject} (This Sheet)`, {
        sum: analytics.averageMark,
        count: 1,
      });
    }
    allExaminationResults
      .filter((r) => !r.isAbsent && (!className || r.className === className))
      .forEach((r) => {
        const label = r.subject || 'Subject';
        const cur = map.get(label) || { sum: 0, count: 0 };
        const pct = r.maxMarks > 0 ? (r.marksObtained / r.maxMarks) * 100 : r.marksObtained;
        cur.sum += pct;
        cur.count += 1;
        map.set(label, cur);
      });
    return Array.from(map.entries())
      .slice(0, 6)
      .map(([label, v]) => ({
        label,
        value: Math.round(v.sum / v.count),
        hint: `${label} avg: ${Math.round(v.sum / v.count)}%`,
      }));
  }, [allExaminationResults, analytics.averageMark, className, effectiveSubject]);

  const handleExportCsv = () => {
    const headers = [
      'Rank',
      'Admission No.',
      'Student Name',
      'Subject',
      'Marks Obtained',
      'Max Marks',
      'Percentage (%)',
      'Grade',
      'Result Status',
    ];
    const dataRows = sortedEntries.map((e) => [
      e.rank ?? '—',
      e.admissionNumber,
      e.studentName,
      effectiveSubject,
      e.isAbsent ? 'AB' : e.mark !== null ? e.mark : 'BLANK',
      e.maxMarks,
      e.percentage !== null ? `${e.percentage}%` : '—',
      e.gradeLetter,
      e.isAbsent ? 'Absent' : e.isPass === true ? 'Pass' : e.isPass === false ? 'Fail' : 'Ungraded',
    ]);
    exportToCsv(
      `Marksheet_${className}_${effectiveSubject}_${academicYear}.csv`,
      headers,
      dataRows
    );
  };

  const handleExportExcel = () => {
    const headers = [
      'Rank',
      'Admission No.',
      'Student Name',
      'Subject',
      'Marks Obtained',
      'Max Marks',
      'Percentage',
      'Grade',
      'Status',
    ];
    const dataRows = sortedEntries.map((e) => [
      e.rank ?? '—',
      e.admissionNumber,
      e.studentName,
      effectiveSubject,
      e.isAbsent ? 'AB' : e.mark !== null ? e.mark : '',
      e.maxMarks,
      e.percentage !== null ? `${e.percentage}%` : '',
      e.gradeLetter,
      e.isAbsent ? 'Absent' : e.isPass === true ? 'Pass' : e.isPass === false ? 'Fail' : 'Ungraded',
    ]);
    exportToExcelHtml(
      `Marksheet_${className}_${effectiveSubject}_${academicYear}.xls`,
      `${schoolName} — ${examTitle} (${className} · ${effectiveSubject})`,
      headers,
      dataRows
    );
  };

  if (mode === 'handwritten_attendance') {
    return (
      <div className="af-card border border-[var(--af-border)] p-8 text-center text-xs text-slate-400">
        Marksheet Generation &amp; Examination Result Analysis applies to Handwritten and Printed Examination Marks modes.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Action Bar (hidden when printing) */}
      <div className="af-card border border-[var(--af-border)] p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border ${
              isApprovedOrVerified
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
            }`}
          >
            <ShieldCheck size={13} />
            {isApprovedOrVerified
              ? `Verified Computerized Marksheet (${workflowStatus})`
              : `Draft Preview (${workflowStatus}) — Verify & Approve before official publishing`}
          </span>
          {isSandbox && (
            <span className="px-2.5 py-1 rounded-md text-xs font-medium border border-sky-400/40 bg-sky-500/15 text-sky-200">
              Sandbox Test Mode (Not saved to school database)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {mode === 'printed_marks' && detectedSubjects.length > 0 && (
            <select
              value={printedSubjectFilter}
              onChange={(e) => setPrintedSubjectFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-[var(--af-border)]"
            >
              <option value="__ALL__">All Subjects (Average)</option>
              {detectedSubjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          )}

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--af-border)] bg-white/5">
            <ArrowDownUp size={13} />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as MarksheetSortKey)}
              className="bg-transparent focus:outline-none"
            >
              <option value="rank">Sort: Rank (Top First)</option>
              <option value="highest">Sort: Highest Marks</option>
              <option value="lowest">Sort: Lowest Marks</option>
              <option value="admission">Sort: Admission No.</option>
              <option value="name">Sort: Student Name</option>
              <option value="order">Sort: Sheet Order</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={sortedEntries.length === 0}
            className="af-btn-glass inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet size={13} />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={sortedEntries.length === 0}
            className="af-btn-glass inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Download size={13} />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={sortedEntries.length === 0}
            className="af-btn-gold inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Printer size={13} />
            <span>Print / Save A4 PDF</span>
          </button>

          {onBackToVerification && (
            <button
              type="button"
              onClick={onBackToVerification}
              className="af-btn-glass px-3 py-1.5 rounded-lg cursor-pointer"
            >
              Back to Verification
            </button>
          )}
        </div>
      </div>

      {/* Printable Official Computerized Marksheet + Analytics */}
      <div className="print-area space-y-5">
        {/* Official School Marksheet Header */}
        <div className="af-card border border-[var(--af-border)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--af-border)]">
            <div className="flex items-center gap-3.5">
              <SchoolCrest logoDataUrl={logoDataUrl} size={54} />
              <div>
                <h2 className="text-base font-bold tracking-wide text-[var(--af-heading)] uppercase">
                  {schoolName}
                </h2>
                <p className="text-xs text-slate-400">
                  {schoolSubtitle} · Official Computerized Examination Marksheet
                </p>
              </div>
            </div>
            <div className="text-right text-xs space-y-0.5 font-mono">
              <div>
                Scan Ref: <strong>{scanJobId || (isSandbox ? 'SANDBOX-SAMPLE' : 'UNSAVED')}</strong>
              </div>
              <div>Date: {scanDate}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 pt-4 text-xs">
            <div>
              <span className="text-slate-400 block">Academic Year</span>
              <strong className="text-[var(--af-heading)]">{academicYear || '2026'}</strong>
            </div>
            <div>
              <span className="text-slate-400 block">Term / Exam</span>
              <strong className="text-[var(--af-heading)]">
                {term || 'Term Exam'} · {examTitle}
              </strong>
            </div>
            <div>
              <span className="text-slate-400 block">Grade &amp; Class</span>
              <strong className="text-[var(--af-heading)]">
                {grade} · {className}
              </strong>
            </div>
            <div>
              <span className="text-slate-400 block">Subject</span>
              <strong className="text-[var(--af-heading)]">{effectiveSubject}</strong>
            </div>
            <div>
              <span className="text-slate-400 block">Maximum / Pass</span>
              <strong className="text-[var(--af-heading)] font-mono">
                {maxMarks} (Pass {passMark}%)
              </strong>
            </div>
            <div>
              <span className="text-slate-400 block">Verified By / Teacher</span>
              <strong className="text-[var(--af-heading)]">{teacherName}</strong>
            </div>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {[
            { label: 'Total Students', val: analytics.totalStudents, icon: Users },
            { label: 'With Marks', val: analytics.gradedCount, icon: CheckCircle2 },
            { label: 'Absent (AB)', val: analytics.absentCount, icon: Users },
            { label: 'Highest Mark', val: analytics.highestMark ?? '—', icon: Award },
            { label: 'Lowest Mark', val: analytics.lowestMark ?? '—', icon: TrendingUp },
            { label: 'Average Mark', val: analytics.averageMark ?? '—', icon: BarChart3 },
            { label: 'Median Mark', val: analytics.medianMark ?? '—', icon: BarChart3 },
            { label: 'Pass Rate', val: `${analytics.passPercentage}%`, icon: ShieldCheck },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div key={kpi.label} className="af-card border border-[var(--af-border)] p-3.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                  <span>{kpi.label}</span>
                  <Icon size={13} />
                </div>
                <div className="text-lg font-bold font-mono tabular-nums text-[var(--af-heading)]">
                  {kpi.val}
                </div>
              </div>
            );
          })}
        </div>

        {/* Pass / Fail / Total Marks Bar */}
        <div className="af-card border border-[var(--af-border)] px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-5 tabular-nums">
            <span>
              Total Marks Sum: <strong className="font-mono">{analytics.totalMarksSum}</strong>
            </span>
            <span style={{ color: 'var(--af-success)' }}>
              Passed: <strong className="font-mono">{analytics.passCount}</strong>
            </span>
            <span style={{ color: 'var(--af-error)' }}>
              Failed: <strong className="font-mono">{analytics.failCount}</strong>
            </span>
            <span>
              Blank / Ungraded: <strong className="font-mono">{analytics.blankCount}</strong>
            </span>
          </div>
          <div className="text-[11px] text-slate-400">
            Ranks &amp; averages exclude blank and explicitly absent (AB) students.
          </div>
        </div>

        {/* Visual Analytics Charts (4 charts) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 no-print">
          <div className="af-card border border-[var(--af-border)] p-4 space-y-3">
            <h3 className="text-xs font-semibold text-[var(--af-heading)]">
              Grade Distribution
            </h3>
            <DonutBreakdownChart
              segments={analytics.gradeDistribution}
              centerLabel="Graded"
              centerValue={String(analytics.gradedCount)}
            />
          </div>

          <div className="af-card border border-[var(--af-border)] p-4 space-y-3">
            <h3 className="text-xs font-semibold text-[var(--af-heading)]">
              Marks Range Histogram
            </h3>
            <SimpleBarChart
              data={analytics.rangeBuckets}
              primaryColor="#00ADEF"
              height={165}
            />
          </div>

          <div className="af-card border border-[var(--af-border)] p-4 space-y-3">
            <h3 className="text-xs font-semibold text-[var(--af-heading)]">
              Student Performance Comparison
            </h3>
            <SimpleBarChart
              data={studentBarData}
              primaryColor="#FFCA0A"
              height={175}
            />
          </div>

          <div className="af-card border border-[var(--af-border)] p-4 space-y-3">
            <h3 className="text-xs font-semibold text-[var(--af-heading)]">
              Class &amp; Subject Average Benchmark (%)
            </h3>
            <SimpleBarChart
              data={subjectBenchmarkData}
              primaryColor="#00A551"
              unit="%"
              height={175}
            />
          </div>
        </div>

        {/* Computerized Marksheet Table */}
        <div className="af-card border border-[var(--af-border)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--af-border)] text-slate-400">
              <tr>
                <th className="py-3 px-3.5">Rank</th>
                <th className="py-3 px-3.5">Admission No.</th>
                <th className="py-3 px-3.5">Student Name</th>
                <th className="py-3 px-3.5">Subject</th>
                <th className="py-3 px-3.5 text-right">Marks</th>
                <th className="py-3 px-3.5 text-right">%</th>
                <th className="py-3 px-3.5 text-center">Grade</th>
                <th className="py-3 px-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--af-border)]">
              {sortedEntries.map((entry) => (
                <tr key={entry.rowId}>
                  <td className="py-2.5 px-3.5 font-mono font-semibold">
                    {entry.rank !== null ? `#${entry.rank}` : '—'}
                  </td>
                  <td className="py-2.5 px-3.5 font-mono">{entry.admissionNumber}</td>
                  <td className="py-2.5 px-3.5 font-medium text-[var(--af-heading)]">
                    {entry.studentName}
                  </td>
                  <td className="py-2.5 px-3.5">{effectiveSubject}</td>
                  <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold">
                    {entry.isAbsent ? (
                      <span className="text-amber-400">AB</span>
                    ) : entry.mark !== null ? (
                      `${entry.mark} / ${entry.maxMarks}`
                    ) : (
                      <span className="text-slate-500">BLANK</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                    {entry.percentage !== null ? `${entry.percentage}%` : '—'}
                  </td>
                  <td className="py-2.5 px-3.5 text-center font-mono font-bold">
                    {entry.gradeLetter}
                  </td>
                  <td className="py-2.5 px-3.5">
                    {entry.isAbsent ? (
                      <span className="text-amber-400 font-medium">Absent</span>
                    ) : entry.isPass === true ? (
                      <span style={{ color: 'var(--af-success)' }} className="font-medium">
                        Pass
                      </span>
                    ) : entry.isPass === false ? (
                      <span style={{ color: 'var(--af-error)' }} className="font-medium">
                        Fail
                      </span>
                    ) : (
                      <span className="text-slate-400">Ungraded</span>
                    )}
                  </td>
                </tr>
              ))}
              {sortedEntries.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No student records available yet. Scan or load a marksheet first.
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Printable Signature Footer */}
          <div className="hidden print:flex justify-between items-end pt-10 px-6 pb-4 text-xs text-slate-700 border-t border-slate-200 mt-4">
            <div>
              <div className="border-t border-slate-400 w-44 pt-1">Subject / Class Teacher</div>
            </div>
            <div>
              <div className="border-t border-slate-400 w-44 pt-1">Section Head / Examiner</div>
            </div>
            <div>
              <div className="border-t border-slate-400 w-44 pt-1">Principal</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
