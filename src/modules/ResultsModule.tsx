import React, { useMemo, useState } from 'react';
import { Printer, Save, Sparkles } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { SimpleBarChart } from '../components/Charts';
import { SchoolCrest } from '../components/SchoolCrest';
import { computeGrade, exportToCsv } from '../lib/exportUtils';

export const ResultsModule: React.FC = () => {
  const {
    examinations,
    examinationResults,
    students,
    schoolSettings,
    themeSettings,
    getIdToken,
    saveRecord,
    logAudit,
    notify,
  } = useApp();

  const [selectedExamId, setSelectedExamId] = useState(examinations[0]?.id || '');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [teacherRemark, setTeacherRemark] = useState('Consistent effort and positive classroom participation.');
  const [principalRemark, setPrincipalRemark] = useState('Keep striving for academic excellence.');
  const [aiSummaryDraft, setAiSummaryDraft] = useState('');
  const [generatingAi, setGeneratingAi] = useState(false);

  const exam = examinations.find((e) => e.id === selectedExamId) || examinations[0];

  const examResults = useMemo(
    () => (exam ? examinationResults.filter((r) => r.examId === exam.id) : []),
    [examinationResults, exam]
  );

  // Student rankings & totals
  const studentRankings = useMemo(() => {
    const map = new Map<
      string,
      {
        studentId: string;
        admissionNumber: string;
        studentName: string;
        className: string;
        total: number;
        maxTotal: number;
        count: number;
        avgPct: number;
        subjects: Array<{ subject: string; marks: number; maxMarks: number; grade: string }>;
      }
    >();

    for (const r of examResults) {
      const cur = map.get(r.studentId) || {
        studentId: r.studentId,
        admissionNumber: r.admissionNumber || '',
        studentName: r.studentName || 'Student',
        className: r.className || '',
        total: 0,
        maxTotal: 0,
        count: 0,
        avgPct: 0,
        subjects: [],
      };
      cur.total += r.marksObtained;
      cur.maxTotal += r.maxMarks;
      cur.count += 1;
      cur.subjects.push({
        subject: r.subject,
        marks: r.marksObtained,
        maxMarks: r.maxMarks,
        grade: r.gradeLetter || computeGrade(r.marksObtained, r.maxMarks, schoolSettings.gradingScale),
      });
      map.set(r.studentId, cur);
    }

    const list = Array.from(map.values()).map((item) => ({
      ...item,
      avgPct: item.maxTotal > 0 ? Math.round((item.total / item.maxTotal) * 1000) / 10 : 0,
    }));
    list.sort((a, b) => b.total - a.total);
    return list.map((item, idx) => ({ ...item, rank: idx + 1 }));
  }, [examResults, schoolSettings.gradingScale]);

  const subjectSummaries = useMemo(() => {
    const bySub = new Map<string, number[]>();
    for (const r of examResults) {
      const pct = r.maxMarks > 0 ? (r.marksObtained / r.maxMarks) * 100 : 0;
      const arr = bySub.get(r.subject) || [];
      arr.push(pct);
      bySub.set(r.subject, arr);
    }
    return Array.from(bySub.entries()).map(([subject, vals]) => {
      const avg = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
      const highest = Math.round(Math.max(...vals));
      const lowest = Math.round(Math.min(...vals));
      const passes = vals.filter((v) => v >= schoolSettings.passMark).length;
      const passRate = Math.round((passes / vals.length) * 100);
      return { subject, average: avg, highest, lowest, passRate, count: vals.length };
    });
  }, [examResults, schoolSettings.passMark]);

  const overallStats = useMemo(() => {
    if (examResults.length === 0) {
      return { classAverage: 0, highest: 0, lowest: 0, passRate: 0, gradeDist: {} as Record<string, number> };
    }
    const pcts = examResults.map((r) => (r.maxMarks > 0 ? (r.marksObtained / r.maxMarks) * 100 : 0));
    const classAverage = Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10;
    const highest = Math.round(Math.max(...pcts));
    const lowest = Math.round(Math.min(...pcts));
    const passRate = Math.round((pcts.filter((p) => p >= schoolSettings.passMark).length / pcts.length) * 100);
    const gradeDist: Record<string, number> = {};
    for (const r of examResults) {
      const g = r.gradeLetter || computeGrade(r.marksObtained, r.maxMarks, schoolSettings.gradingScale);
      gradeDist[g] = (gradeDist[g] || 0) + 1;
    }
    return { classAverage, highest, lowest, passRate, gradeDist };
  }, [examResults, schoolSettings]);

  const handleGenerateAiAnalysis = async () => {
    if (!exam || subjectSummaries.length === 0) {
      notify('Verified marks are needed before generating AI analysis', 'error');
      return;
    }
    setGeneratingAi(true);
    try {
      const token = await getIdToken();
      const resp = await fetch('/api/ai/analyze-results', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          examTitle: exam.title,
          grade: exam.grade,
          className: exam.className,
          classAverage: overallStats.classAverage,
          passRate: overallStats.passRate,
          totalStudents: studentRankings.length,
          subjectSummaries,
          gradeDistribution: overallStats.gradeDist,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Analysis failed');

      const combined = [
        data.overallSummary,
        '',
        'Key Strengths:',
        ...(data.strengths || []).map((s: string) => `• ${s}`),
        '',
        'Areas for Improvement:',
        ...(data.improvementAreas || []).map((s: string) => `• ${s}`),
        '',
        `Note: ${data.teacherGuidanceNote || ''}`,
      ].join('\n');
      setAiSummaryDraft(combined);
      notify('AI analysis draft generated — review and edit before saving', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to generate summary', 'error');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleSaveAiSummary = async () => {
    if (!exam) return;
    await saveRecord('examinations', exam.id, {
      ...exam,
      aiSummary: aiSummaryDraft || exam.aiSummary || '',
    });
    await logAudit('SAVE_RESULT_ANALYSIS', 'Results', exam.id, 'Saved teacher-reviewed examination summary');
    notify('Examination analysis summary saved', 'success');
  };

  const reportStudentRank =
    studentRankings.find((s) => s.studentId === selectedStudentId) || studentRankings[0];
  const reportStudentProfile = students.find((s) => s.id === reportStudentRank?.studentId);

  return (
    <div className="space-y-6">
      {/* Selector Bar */}
      <div className="no-print af-card border border-[var(--af-border)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <select
            value={exam?.id || ''}
            onChange={(e) => {
              setSelectedExamId(e.target.value);
              setAiSummaryDraft('');
            }}
            className="px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)] font-medium"
          >
            {examinations.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title} ({ex.className})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() =>
              exportToCsv(
                `results-${exam?.title || 'exam'}`,
                ['Rank', 'Admission No', 'Student', 'Total Marks', 'Max Total', 'Average %'],
                studentRankings.map((r) => [r.rank, r.admissionNumber, r.studentName, r.total, r.maxTotal, `${r.avgPct}%`])
              )
            }
            className="px-3 py-2 rounded-lg border border-[var(--af-border)] cursor-pointer"
          >
            Export Rankings CSV
          </button>
        </div>

        <button
          type="button"
          disabled={generatingAi || subjectSummaries.length === 0}
          onClick={handleGenerateAiAnalysis}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white rounded-lg cursor-pointer disabled:opacity-50"
          style={{ backgroundColor: 'var(--af-primary)' }}
        >
          <Sparkles size={14} />
          <span>{generatingAi ? 'Analyzing...' : 'Generate AI Performance Analysis'}</span>
        </button>
      </div>

      {/* KPI Summary */}
      <div className="no-print grid grid-cols-2 sm:grid-cols-5 gap-4">
        {[
          { label: 'Class Average', value: `${overallStats.classAverage}%` },
          { label: 'Highest Score', value: `${overallStats.highest}%` },
          { label: 'Lowest Score', value: `${overallStats.lowest}%` },
          { label: 'Pass Rate', value: `${overallStats.passRate}%` },
          { label: 'Students Ranked', value: String(studentRankings.length) },
        ].map((k) => (
          <div key={k.label} className="af-card border border-[var(--af-border)] p-4">
            <div className="text-xs text-slate-500">{k.label}</div>
            <div className="text-xl font-display font-semibold tabular-nums text-[var(--af-heading)] mt-1">
              {k.value}
            </div>
          </div>
        ))}
      </div>

      {/* Subject Averages & Editable AI Analysis */}
      <div className="no-print grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="af-card border border-[var(--af-border)] p-5">
          <h3 className="text-sm font-semibold text-[var(--af-heading)] mb-3">
            Subject Performance Summary
          </h3>
          <SimpleBarChart
            data={subjectSummaries.map((s) => ({ label: s.subject.slice(0, 10), value: s.average }))}
            unit="%"
            styleVariant={themeSettings.chartStyle}
          />
        </div>

        <div className="af-card border border-[var(--af-border)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--af-heading)]">
              Teacher-Editable Examination Summary
            </h3>
            <button
              type="button"
              onClick={handleSaveAiSummary}
              className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium text-white rounded-lg cursor-pointer"
              style={{ backgroundColor: 'var(--af-primary)' }}
            >
              <Save size={12} />
              <span>Save Summary</span>
            </button>
          </div>
          <textarea
            rows={7}
            value={aiSummaryDraft || exam?.aiSummary || ''}
            onChange={(e) => setAiSummaryDraft(e.target.value)}
            placeholder="Click 'Generate AI Performance Analysis' or write your class evaluation summary here..."
            className="w-full p-3 text-xs rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)] leading-relaxed"
          />
          <p className="text-[11px] text-slate-500">
            Advisory note: AI summaries assist teachers in reviewing performance trends and should never be used alone for high-stakes decisions.
          </p>
        </div>
      </div>

      {/* Class Merit List */}
      <div className="no-print af-card border border-[var(--af-border)] overflow-x-auto">
        <div className="px-4 py-3 border-b border-[var(--af-border)] text-sm font-semibold text-[var(--af-heading)]">
          Class Merit Rankings
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--af-border)] bg-slate-50/70 dark:bg-slate-800/40 text-slate-500">
            <tr>
              <th className="py-2.5 px-4">Rank</th>
              <th className="py-2.5 px-4">Admission No</th>
              <th className="py-2.5 px-4">Student Name</th>
              <th className="py-2.5 px-4 text-right">Subjects</th>
              <th className="py-2.5 px-4 text-right">Total Marks</th>
              <th className="py-2.5 px-4 text-right">Average %</th>
              <th className="py-2.5 px-4 text-right">Report Card</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--af-border)]">
            {studentRankings.map((r) => (
              <tr key={r.studentId}>
                <td className="py-2.5 px-4 font-mono font-semibold">#{r.rank}</td>
                <td className="py-2.5 px-4 font-mono">{r.admissionNumber}</td>
                <td className="py-2.5 px-4 font-medium text-[var(--af-heading)]">{r.studentName}</td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums">{r.count}</td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums">{r.total} / {r.maxTotal}</td>
                <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">{r.avgPct}%</td>
                <td className="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => setSelectedStudentId(r.studentId)}
                    className="text-xs font-medium cursor-pointer"
                    style={{ color: 'var(--af-link)' }}
                  >
                    Preview A4 Card
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Printable A4 Student Report Card */}
      {reportStudentRank && (
        <div className="space-y-3">
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-[var(--af-heading)]">
              Printable A4 Student Report Card
            </h3>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={reportStudentRank.studentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
              >
                {studentRankings.map((r) => (
                  <option key={r.studentId} value={r.studentId}>
                    #{r.rank} · {r.studentName}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-white rounded-lg cursor-pointer"
                style={{ backgroundColor: 'var(--af-primary)' }}
              >
                <Printer size={14} />
                <span>Print / Export A4 PDF</span>
              </button>
            </div>
          </div>

          <div className="print-area bg-white text-[#222021] border border-slate-300 rounded-xl p-8 max-w-[794px] mx-auto space-y-6">
            <div className="flex items-center justify-between border-b-2 pb-4" style={{ borderColor: '#801618' }}>
              <div className="flex items-center gap-4">
                <SchoolCrest logoDataUrl={schoolSettings.logoDataUrl} size={68} />
                <div>
                  <h2 className="text-lg font-bold tracking-wide text-[#801618] uppercase">{schoolSettings.schoolName}</h2>
                  <div className="text-xs font-semibold tracking-wider text-[#B5882D] uppercase">{schoolSettings.subtitle}</div>
                  <div className="text-xs text-slate-600">{schoolSettings.address}</div>
                  <div className="text-xs text-slate-600">
                    Tel: {schoolSettings.telephone} · Code: {schoolSettings.schoolCode}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#801618]">
                  Student Progress Report Card
                </div>
                <div className="text-sm font-semibold mt-0.5">{exam?.title}</div>
                <div className="text-xs text-slate-500">Academic Year {schoolSettings.activeAcademicYear}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 p-4 rounded-lg border border-slate-200">
              <div><span className="text-slate-500 block">Student Name</span><strong>{reportStudentRank.studentName}</strong></div>
              <div><span className="text-slate-500 block">Admission No</span><strong className="font-mono">{reportStudentRank.admissionNumber}</strong></div>
              <div><span className="text-slate-500 block">Grade &amp; Class</span><strong>{reportStudentProfile?.grade || exam?.grade} · {reportStudentRank.className}</strong></div>
              <div><span className="text-slate-500 block">Class Rank</span><strong className="font-mono">#{reportStudentRank.rank} of {studentRankings.length}</strong></div>
            </div>

            <table className="w-full text-xs border border-slate-300">
              <thead>
                <tr className="bg-[#801618] text-white">
                  <th className="p-2.5 text-left">Subject</th>
                  <th className="p-2.5 text-right">Marks Obtained</th>
                  <th className="p-2.5 text-right">Maximum</th>
                  <th className="p-2.5 text-right">Percentage</th>
                  <th className="p-2.5 text-center">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {reportStudentRank.subjects.map((sub) => (
                  <tr key={sub.subject}>
                    <td className="p-2.5 font-medium">{sub.subject}</td>
                    <td className="p-2.5 text-right font-mono tabular-nums">{sub.marks}</td>
                    <td className="p-2.5 text-right font-mono tabular-nums">{sub.maxMarks}</td>
                    <td className="p-2.5 text-right font-mono tabular-nums">
                      {sub.maxMarks > 0 ? Math.round((sub.marks / sub.maxMarks) * 100) : 0}%
                    </td>
                    <td className="p-2.5 text-center font-bold">{sub.grade}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-semibold">
                  <td className="p-2.5">Total / Overall Average</td>
                  <td className="p-2.5 text-right font-mono tabular-nums">{reportStudentRank.total}</td>
                  <td className="p-2.5 text-right font-mono tabular-nums">{reportStudentRank.maxTotal}</td>
                  <td className="p-2.5 text-right font-mono tabular-nums">{reportStudentRank.avgPct}%</td>
                  <td className="p-2.5 text-center">
                    {computeGrade(reportStudentRank.total, reportStudentRank.maxTotal, schoolSettings.gradingScale)}
                  </td>
                </tr>
              </tfoot>
            </table>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="font-semibold block mb-1">Class Teacher Remarks</label>
                <input
                  value={teacherRemark}
                  onChange={(e) => setTeacherRemark(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded text-xs"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Principal Remarks</label>
                <input
                  value={principalRemark}
                  onChange={(e) => setPrincipalRemark(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-6 pt-8 text-xs text-center">
              <div className="border-t border-slate-400 pt-1.5">Class Teacher Signature</div>
              <div className="border-t border-slate-400 pt-1.5">Parent / Guardian Signature</div>
              <div className="border-t border-slate-400 pt-1.5">Principal ({schoolSettings.principalName})</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
