import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  CheckCheck,
  CheckCircle2,
  Contrast,
  Crop,
  FileText,
  FlaskConical,
  History,
  Image as ImageIcon,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  ScanText,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  DocumentUpload,
  Examination,
  ExtractedScanRow,
  FieldConfidenceLevel,
  SCHOOL_ID,
  ScannerMode,
  ScanWorkflowStatus,
} from '../types/school';
import { computeGrade, sanitizeId } from '../lib/exportUtils';
import {
  cropRowFromImage,
  DEFAULT_PROCESSING_OPTIONS,
  generateSampleHandwrittenSheet,
  ImageProcessingOptions,
  NormalizedPoint,
  preprocessDocumentImage,
  SandboxRosterStudent,
} from '../lib/documentPreprocessor';
import { MarksheetAnalysisPanel } from '../components/MarksheetAnalysisPanel';

const MODE_LABELS: Record<ScannerMode, { title: string; desc: string }> = {
  handwritten_marks: {
    title: 'Handwritten Marks Lists & Sheets',
    desc: 'Two-pass multimodal recognition for mobile photos, ruled lists, dash/column sheets, crossed-out/overwritten marks & multi-page PDFs.',
  },
  handwritten_attendance: {
    title: 'Handwritten Attendance Registers',
    desc: 'Extract student names, admission numbers, and configurable attendance symbols (P/A/L/E, ticks, crosses).',
  },
  printed_marks: {
    title: 'Computer-Printed Marks Sheets',
    desc: 'Parse printed registers, PDFs, or spreadsheet printouts preserving multi-subject column alignment.',
  },
};

interface QueuedPage {
  id: string;
  fileName: string;
  mimeType: string;
  originalUrl: string;
  processedUrl: string;
  detectedCorners: [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint];
  appliedSkewDeg: number;
  processingNotes: string[];
}

function sanitizeTextSlice(value: string | null | undefined, maxLen: number, fallback = ''): string {
  const clean = (value || '').trim();
  if (!clean) return fallback;
  return clean.slice(0, maxLen);
}

async function runInBatches<T>(
  items: T[],
  batchSize: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  for (let i = 0; i < items.length; i += batchSize) {
    await Promise.all(items.slice(i, i + batchSize).map(worker));
  }
}

function fieldConfidenceBadgeClass(level?: FieldConfidenceLevel): string {
  switch (level) {
    case 'High':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30';
    case 'Medium':
      return 'bg-amber-500/15 text-amber-200 border-amber-400/30';
    case 'Low':
      return 'bg-orange-500/20 text-orange-200 border-orange-400/40';
    case 'Unreadable':
      return 'bg-red-500/20 text-red-200 border-red-400/40';
    default:
      return 'bg-white/10 text-slate-300 border-white/20';
  }
}

function matchStatusLabel(status: ExtractedScanRow['matchStatus']): {
  label: string;
  cls: string;
} {
  switch (status) {
    case 'exact_admission':
      return {
        label: 'Exact Match (Adm No)',
        cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
      };
    case 'exact_name':
      return {
        label: 'Exact Match (Name)',
        cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
      };
    case 'similar_name':
      return {
        label: 'Possible Match — Confirm',
        cls: 'bg-amber-500/15 text-amber-200 border-amber-400/40',
      };
    case 'duplicate_admission':
      return {
        label: 'Duplicate Admission Number',
        cls: 'bg-red-500/20 text-red-200 border-red-400/40',
      };
    default:
      return {
        label: 'No Match — Manual Confirmation Required',
        cls: 'bg-red-500/15 text-red-200 border-red-400/35',
      };
  }
}

export const AiScannerModule: React.FC = () => {
  const {
    students,
    classes,
    subjects,
    academicYears,
    examinations,
    examinationResults,
    documentUploads,
    schoolSettings,
    currentUser,
    firebaseUser,
    isAdminRole,
    getIdToken,
    saveRecord,
    logAudit,
    notify,
  } = useApp();

  const [subTab, setSubTab] = useState<'prep' | 'verify' | 'analysis' | 'history'>('prep');
  const [mode, setMode] = useState<ScannerMode>('handwritten_marks');

  // Academic Scoping State
  const [academicYear, setAcademicYear] = useState(
    schoolSettings.activeAcademicYear || academicYears[0]?.name || '2026'
  );
  const [term, setTerm] = useState('Term 2');
  const [selectedGrade, setSelectedGrade] = useState('Grade 10');
  const [selectedClass, setSelectedClass] = useState('');
  const [targetDate, setTargetDate] = useState(new Date().toISOString().slice(0, 10));
  const [targetExamId, setTargetExamId] = useState('');
  const [customExamTitle, setCustomExamTitle] = useState('');
  const [targetSubject, setTargetSubject] = useState('Mathematics');
  const [maxMarks, setMaxMarks] = useState(100);
  const [hasChosenExam, setHasChosenExam] = useState(false);

  // Sync defaults once Firestore collections load
  useEffect(() => {
    if (schoolSettings.activeAcademicYear) {
      setAcademicYear(schoolSettings.activeAcademicYear);
    }
  }, [schoolSettings.activeAcademicYear]);

  useEffect(() => {
    if (classes.length === 0) return;
    if (!selectedClass || !classes.some((c) => c.className === selectedClass)) {
      setSelectedClass(classes[0].className);
      if (classes[0].grade) setSelectedGrade(classes[0].grade);
    }
  }, [classes, selectedClass]);

  useEffect(() => {
    if (!hasChosenExam && examinations.length > 0 && !targetExamId) {
      setTargetExamId(examinations[0].id);
      setMaxMarks(examinations[0].maxMarks || 100);
      if (examinations[0].term) setTerm(examinations[0].term);
    }
  }, [examinations, targetExamId, hasChosenExam]);

  // Multi-page Document & Non-Destructive Preprocessing State
  const [pages, setPages] = useState<QueuedPage[]>([]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [prepViewMode, setPrepViewMode] = useState<'side_by_side' | 'processed' | 'original'>(
    'side_by_side'
  );
  const [procOpts, setProcOpts] = useState<ImageProcessingOptions>(DEFAULT_PROCESSING_OPTIONS);
  const [preprocessingBusy, setPreprocessingBusy] = useState(false);
  const [draggingCornerIdx, setDraggingCornerIdx] = useState<number | null>(null);
  const originalFrameRef = useRef<HTMLDivElement | null>(null);

  // Sandbox Isolated Test Mode (never writes sample data to real school collections)
  const [isSandboxMode, setIsSandboxMode] = useState(false);
  const [sandboxRoster, setSandboxRoster] = useState<SandboxRosterStudent[]>([]);

  // Extraction & Verification State
  const [status, setStatus] = useState<ScanWorkflowStatus>('Uploaded');
  const [processing, setProcessing] = useState(false);
  const [scanError, setScanError] = useState('');
  const [scanId, setScanId] = useState<string | null>(null);
  const [rows, setRows] = useState<ExtractedScanRow[]>([]);
  const [correctionsCount, setCorrectionsCount] = useState(0);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [selectedRowCropUrl, setSelectedRowCropUrl] = useState('');
  const [reprocessingRowId, setReprocessingRowId] = useState<string | null>(null);
  const [editingStudentRowId, setEditingStudentRowId] = useState<string | null>(null);
  const [detectedCols, setDetectedCols] = useState<string[]>([]);
  const [layoutSummary, setLayoutSummary] = useState('');
  const [pageNotes, setPageNotes] = useState('');
  const [verifyViewSource, setVerifyViewSource] = useState<'processed' | 'original'>('processed');
  const [zoom, setZoom] = useState(1);
  const [savingOfficial, setSavingOfficial] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const activePage = pages[activePageIndex] || null;
  const isLockedSaved = status === 'Saved' && !isAdminRole && !isSandboxMode;

  const activeStudents = useMemo(() => {
    if (isSandboxMode && sandboxRoster.length > 0) {
      return sandboxRoster.map((s) => ({
        ...s,
        schoolId: SCHOOL_ID,
        gender: 'Male' as const,
        status: 'Active' as const,
      }));
    }
    return students.filter((s) => s.status === 'Active');
  }, [isSandboxMode, sandboxRoster, students]);

  const classStudents = useMemo(
    () => activeStudents.filter((s) => s.className === selectedClass),
    [activeStudents, selectedClass]
  );

  const otherStudents = useMemo(
    () => activeStudents.filter((s) => s.className !== selectedClass),
    [activeStudents, selectedClass]
  );

  const activeExamMax = useMemo(() => {
    if (isSandboxMode) return Math.max(1, Math.min(1000, Number(maxMarks || 100)));
    const exam = examinations.find((e) => e.id === targetExamId);
    return Math.max(1, Math.min(1000, Number(exam?.maxMarks || maxMarks || 100)));
  }, [isSandboxMode, examinations, targetExamId, maxMarks]);

  const activeExamTitle = useMemo(() => {
    const exam = !isSandboxMode ? examinations.find((e) => e.id === targetExamId) : undefined;
    return (
      exam?.title ||
      customExamTitle.trim() ||
      (mode === 'handwritten_attendance' ? targetDate : `${targetSubject} Examination`)
    );
  }, [isSandboxMode, examinations, targetExamId, customExamTitle, mode, targetDate, targetSubject]);

  const resetWorkspace = (clearFiles = false) => {
    setRows([]);
    setScanId(null);
    setScanError('');
    setCorrectionsCount(0);
    setSelectedRowId(null);
    setSelectedRowCropUrl('');
    setEditingStudentRowId(null);
    setDetectedCols([]);
    setLayoutSummary('');
    setPageNotes('');
    setStatus('Uploaded');
    if (clearFiles) {
      setPages([]);
      setActivePageIndex(0);
      setIsSandboxMode(false);
      setSandboxRoster([]);
      setProcOpts(DEFAULT_PROCESSING_OPTIONS);
    }
  };

  // Run non-destructive preprocessing for a given page
  const runPreprocessForPage = async (
    page: QueuedPage,
    opts: ImageProcessingOptions
  ): Promise<QueuedPage> => {
    const res = await preprocessDocumentImage(page.originalUrl, page.mimeType, opts);
    return {
      ...page,
      processedUrl: res.processedDataUrl,
      detectedCorners: res.detectedCorners,
      appliedSkewDeg: res.appliedSkewDeg,
      processingNotes: res.processingNotes,
    };
  };

  const handleApplyPreprocessing = async (overrideOpts?: ImageProcessingOptions) => {
    if (!activePage) return;
    setPreprocessingBusy(true);
    try {
      const opts = overrideOpts || procOpts;
      const updated = await runPreprocessForPage(activePage, opts);
      setPages((prev) => prev.map((p, idx) => (idx === activePageIndex ? updated : p)));
      notify('Processed image updated (original preserved)', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Image processing failed', 'error');
    } finally {
      setPreprocessingBusy(false);
    }
  };

  const handleFilesSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setIsSandboxMode(false);
    setSandboxRoster([]);
    setPreprocessingBusy(true);
    try {
      const loadedPages: QueuedPage[] = [];
      for (const file of fileList) {
        if (file.size > 14 * 1024 * 1024) {
          notify(`${file.name} exceeds 14MB limit and was skipped`, 'error');
          continue;
        }
        const isPdf =
          file.type.toLowerCase() === 'application/pdf' ||
          file.name.toLowerCase().endsWith('.pdf');
        const resolvedMime = isPdf ? 'application/pdf' : file.type || 'image/jpeg';

        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
          reader.readAsDataURL(file);
        });

        const basePage: QueuedPage = {
          id: `pg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          fileName: file.name,
          mimeType: resolvedMime,
          originalUrl: dataUrl,
          processedUrl: dataUrl,
          detectedCorners: [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 1, y: 1 },
            { x: 0, y: 1 },
          ],
          appliedSkewDeg: 0,
          processingNotes: [],
        };
        const pre = await runPreprocessForPage(basePage, procOpts);
        loadedPages.push(pre);
      }

      if (loadedPages.length > 0) {
        setPages((prev) => [...prev, ...loadedPages]);
        setActivePageIndex(pages.length);
        resetWorkspace(false);
        notify(`Loaded ${loadedPages.length} page(s) with automatic preprocessing`, 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load document(s)', 'error');
    } finally {
      setPreprocessingBusy(false);
    }
  };

  const handleLoadSandboxSample = async () => {
    setPreprocessingBusy(true);
    try {
      const sample = generateSampleHandwrittenSheet();
      setMode('handwritten_marks');
      setSelectedGrade(sample.grade);
      setSelectedClass(sample.className);
      setTargetSubject(sample.subject);
      setAcademicYear(sample.academicYear);
      setTerm(sample.term);
      setHasChosenExam(true);
      setTargetExamId('');
      setCustomExamTitle(sample.examTitle);
      setMaxMarks(sample.maxMarks);
      setIsSandboxMode(true);
      setSandboxRoster(sample.sandboxRoster);

      const basePage: QueuedPage = {
        id: `sandbox_${Date.now()}`,
        fileName: sample.fileName,
        mimeType: sample.mimeType,
        originalUrl: sample.dataUrl,
        processedUrl: sample.dataUrl,
        detectedCorners: [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 1, y: 1 },
          { x: 0, y: 1 },
        ],
        appliedSkewDeg: 0,
        processingNotes: [],
      };
      const pre = await runPreprocessForPage(basePage, DEFAULT_PROCESSING_OPTIONS);
      setProcOpts(DEFAULT_PROCESSING_OPTIONS);
      setPages([pre]);
      setActivePageIndex(0);
      resetWorkspace(false);
      notify(
        'Loaded tilted/shadowed Class 11 A Sandbox Sample! Click "Extract with AI" to test Two-Pass recognition safely.',
        'info'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to generate sandbox sample', 'error');
    } finally {
      setPreprocessingBusy(false);
    }
  };

  // Drag 4 corners on Original Image Preview for manual perspective crop
  const handleCornerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingCornerIdx === null || !originalFrameRef.current || !activePage) return;
    const rect = originalFrameRef.current.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const baseCorners = procOpts.perspectiveCorners || activePage.detectedCorners;
    const nextCorners = baseCorners.map((pt, idx) =>
      idx === draggingCornerIdx ? { x: Number(nx.toFixed(3)), y: Number(ny.toFixed(3)) } : pt
    ) as [NormalizedPoint, NormalizedPoint, NormalizedPoint, NormalizedPoint];
    setProcOpts((prev) => ({ ...prev, perspectiveCorners: nextCorners }));
  };

  // Generate enlarged row crop whenever selectedRowId changes
  const selectedRow = useMemo(() => rows.find((r) => r.id === selectedRowId), [rows, selectedRowId]);
  useEffect(() => {
    let cancelled = false;
    const pageIdx = Math.max(0, (selectedRow?.pageNumber || 1) - 1);
    const pg = pages[pageIdx] || activePage;
    const srcImg =
      verifyViewSource === 'original' ? pg?.originalUrl : pg?.processedUrl || pg?.originalUrl;

    if (!selectedRow || !selectedRow.boundingBox || !srcImg || pg?.mimeType === 'application/pdf') {
      setSelectedRowCropUrl('');
      return;
    }

    cropRowFromImage(srcImg, selectedRow.boundingBox)
      .then((cropUrl) => {
        if (!cancelled) setSelectedRowCropUrl(cropUrl);
      })
      .catch(() => {
        if (!cancelled) setSelectedRowCropUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [selectedRow, pages, activePage, verifyViewSource]);

  const makeThumbnail = async (src: string, mime: string): Promise<string> => {
    if (mime === 'application/pdf' || !src) return '';
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 360 / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const thumb = canvas.toDataURL('image/jpeg', 0.65);
          resolve(thumb.length <= 280_000 ? thumb : '');
        } else {
          resolve('');
        }
      };
      img.onerror = () => resolve('');
      img.src = src;
    });
  };

  const stripLargeCropFields = (list: ExtractedScanRow[]): ExtractedScanRow[] =>
    list.slice(0, 150).map((row) => {
      const { rowCropUrl: _omit, ...rest } = row;
      return rest;
    });

  const handleRunAiScan = async () => {
    if (pages.length === 0) {
      notify('Please upload a marksheet image/PDF or load the Sandbox Sample first', 'error');
      return;
    }
    setProcessing(true);
    setScanError('');
    setStatus('Processing');

    try {
      const token = await getIdToken();
      const prioritizedRoster = [...classStudents, ...otherStudents]
        .slice(0, 600)
        .map((s) => ({
          id: s.id,
          admissionNumber: s.admissionNumber,
          fullName: s.fullName,
          nameWithInitials: s.nameWithInitials || '',
          grade: s.grade,
          className: s.className,
        }));

      const allExtracted: ExtractedScanRow[] = [];
      let combinedCols: string[] = [];
      let combinedLayout = '';
      let combinedNotes = '';
      let detectedExam = '';
      let detectedSub = '';

      for (let pIdx = 0; pIdx < pages.length; pIdx++) {
        const pg = pages[pIdx];
        const sendDataUrl = pg.mimeType === 'application/pdf' ? pg.originalUrl : pg.processedUrl;
        const sendMime = pg.mimeType === 'application/pdf' ? 'application/pdf' : 'image/jpeg';

        const resp = await fetch('/api/ai/scan-document', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            mode,
            fileBase64: sendDataUrl,
            mimeType: sendMime,
            grade: selectedGrade,
            className: selectedClass,
            subject: targetSubject,
            maxMarks: activeExamMax,
            symbolConfig: schoolSettings.attendanceSymbols,
            studentRoster: prioritizedRoster,
          }),
        });

        const rawText = await resp.text();
        let payload: {
          error?: string;
          records?: ExtractedScanRow[];
          metadata?: {
            detectedDate?: string;
            detectedExamTitle?: string;
            detectedSubject?: string;
            detectedGrade?: string;
            detectedClass?: string;
            detectedAcademicYear?: string;
            detectedTerm?: string;
            detectedMaxMarks?: number;
            detectedColumns?: string[];
            layoutSummary?: string;
            pageNotes?: string;
          };
        } = {};
        try {
          payload = rawText ? JSON.parse(rawText) : {};
        } catch {
          throw new Error(
            resp.ok
              ? 'Received an unexpected response format from the AI scanner.'
              : `Server error (${resp.status}). Please retry with a smaller or clearer document.`
          );
        }

        if (!resp.ok) {
          throw new Error(payload.error || `Gemini AI extraction failed (HTTP ${resp.status})`);
        }

        if (payload.metadata?.detectedExamTitle && !detectedExam) {
          detectedExam = payload.metadata.detectedExamTitle;
        }
        if (payload.metadata?.detectedSubject && !detectedSub) {
          detectedSub = payload.metadata.detectedSubject;
        }
        if (payload.metadata?.detectedColumns?.length) {
          combinedCols = Array.from(new Set([...combinedCols, ...payload.metadata.detectedColumns]));
        }
        if (payload.metadata?.layoutSummary) {
          combinedLayout = combinedLayout
            ? `${combinedLayout} | Page ${pIdx + 1}: ${payload.metadata.layoutSummary}`
            : payload.metadata.layoutSummary;
        }
        if (payload.metadata?.pageNotes) {
          combinedNotes = combinedNotes
            ? `${combinedNotes} | Page ${pIdx + 1}: ${payload.metadata.pageNotes}`
            : payload.metadata.pageNotes;
        }

        const pageRows = (payload.records || []).map((r, i) => ({
          ...r,
          id: `p${pIdx + 1}_row_${i + 1}_${Date.now()}`,
          pageNumber: pg.mimeType === 'application/pdf' ? r.pageNumber || pIdx + 1 : pIdx + 1,
        }));
        allExtracted.push(...pageRows);
      }

      // Cross-page duplicate student/admission detection
      const admCounts = new Map<string, number>();
      const stuCounts = new Map<string, number>();
      allExtracted.forEach((r) => {
        const a = (r.extractedAdmissionNo || '').trim().toLowerCase();
        if (a) admCounts.set(a, (admCounts.get(a) || 0) + 1);
        if (r.matchedStudentId) {
          stuCounts.set(r.matchedStudentId, (stuCounts.get(r.matchedStudentId) || 0) + 1);
        }
      });

      const finalizedRows = allExtracted.map((r, idx) => {
        const a = (r.extractedAdmissionNo || '').trim().toLowerCase();
        const dup =
          (a && (admCounts.get(a) || 0) > 1) ||
          (r.matchedStudentId && (stuCounts.get(r.matchedStudentId) || 0) > 1);
        if (dup && r.matchStatus !== 'duplicate_admission') {
          return {
            ...r,
            rowIndex: idx + 1,
            matchStatus: 'duplicate_admission' as const,
            matchedStudentId: null,
            matchedAdmissionNumber: null,
            matchedStudentName: null,
            needsReview: true,
            uncertaintyReason: [r.uncertaintyReason, 'Duplicate admission/student across pages']
              .filter(Boolean)
              .join(' · '),
          };
        }
        return { ...r, rowIndex: idx + 1 };
      });

      setRows(finalizedRows);
      setDetectedCols(combinedCols);
      setLayoutSummary(combinedLayout);
      setPageNotes(combinedNotes);
      if (detectedExam && !targetExamId && !customExamTitle) {
        setCustomExamTitle(detectedExam);
      }
      if (detectedSub && mode === 'handwritten_marks' && !isSandboxMode) {
        setTargetSubject(detectedSub);
      }
      if (finalizedRows.length > 0) {
        setSelectedRowId(finalizedRows[0].id);
      }

      const hasUncertain = finalizedRows.some((r) => r.needsReview);
      const nextStatus: ScanWorkflowStatus = hasUncertain ? 'Needs Review' : 'Extracted';
      setStatus(nextStatus);

      // Save initial scan job audit to Firestore (NEVER in Sandbox mode)
      if (!isSandboxMode) {
        const newId = `scan_${Date.now()}`;
        setScanId(newId);
        const firstPg = pages[0];
        const origThumb = await makeThumbnail(firstPg.originalUrl, firstPg.mimeType);
        const procThumb = await makeThumbnail(firstPg.processedUrl, firstPg.mimeType);

        const uploadDoc: Omit<DocumentUpload, 'id'> = {
          schoolId: SCHOOL_ID,
          documentName: sanitizeTextSlice(
            pages.length > 1 ? `${firstPg.fileName} (+${pages.length - 1})` : firstPg.fileName,
            200,
            'Scanned Sheet'
          ),
          mode,
          academicYear: sanitizeTextSlice(academicYear, 40),
          term: sanitizeTextSlice(term, 40),
          examId: sanitizeTextSlice(targetExamId, 128),
          subject: sanitizeTextSlice(targetSubject, 120),
          maxMarks: activeExamMax,
          grade: sanitizeTextSlice(selectedGrade, 40),
          className: sanitizeTextSlice(selectedClass, 40),
          targetDateOrExam: sanitizeTextSlice(activeExamTitle, 160),
          uploadedBy: sanitizeTextSlice(
            currentUser?.displayName || firebaseUser?.email,
            160,
            'Teacher'
          ),
          uploadedByUid: firebaseUser?.uid || '',
          status: nextStatus,
          totalRecords: Math.min(500, finalizedRows.length),
          correctionsCount: 0,
          extractedRows: stripLargeCropFields(finalizedRows),
          previewThumbnail: origThumb,
          processedPreviewThumbnail: procThumb,
          layoutSummary: sanitizeTextSlice(combinedLayout, 1000),
          createdAt: new Date().toISOString(),
        };

        await saveRecord('document_uploads', newId, uploadDoc as unknown as Record<string, unknown>);
        await logAudit(
          'AI_DOCUMENT_SCAN',
          'AI Scanner',
          newId,
          `${mode}: ${finalizedRows.length} rows extracted across ${pages.length} page(s)`
        );
      } else {
        setScanId(`sandbox_${Date.now()}`);
      }

      if (finalizedRows.length === 0) {
        setScanError(
          combinedNotes ||
            'No student rows were detected on this document. Adjust rotation/contrast/perspective crop and retry.'
        );
        notify('Scan finished, but no rows were detected', 'info');
      } else {
        setSubTab('verify');
        notify(
          `Extracted ${finalizedRows.length} row(s). Review & verify in Split-Screen Verification.`,
          'success'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI extraction failed';
      setStatus('Failed');
      setScanError(msg);
      notify(msg, 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleReprocessRow = async (row: ExtractedScanRow) => {
    const pageIdx = Math.max(0, (row.pageNumber || 1) - 1);
    const pg = pages[pageIdx] || activePage;
    const srcImg = pg?.processedUrl || pg?.originalUrl;
    if (!srcImg || pg?.mimeType === 'application/pdf') {
      notify('Row crop reprocessing requires an image preview (use image pages or crop screenshot)', 'error');
      return;
    }

    setReprocessingRowId(row.id);
    try {
      const cropUrl = row.boundingBox
        ? await cropRowFromImage(srcImg, row.boundingBox, 26, 22)
        : srcImg;
      if (!cropUrl) {
        throw new Error('Could not crop selected row region.');
      }

      const token = await getIdToken();
      const prioritizedRoster = [...classStudents, ...otherStudents]
        .slice(0, 600)
        .map((s) => ({
          id: s.id,
          admissionNumber: s.admissionNumber,
          fullName: s.fullName,
          nameWithInitials: s.nameWithInitials || '',
          grade: s.grade,
          className: s.className,
        }));

      const resp = await fetch('/api/ai/reprocess-row', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          cropBase64: cropUrl,
          mimeType: 'image/jpeg',
          grade: selectedGrade,
          className: selectedClass,
          subject: row.extractedSubject || targetSubject,
          maxMarks: activeExamMax,
          currentAdmissionNo: row.extractedAdmissionNo,
          currentName: row.extractedName,
          currentRawMark: row.rawMarkText,
          studentRoster: prioritizedRoster,
        }),
      });

      const payload = (await resp.json()) as Partial<ExtractedScanRow> & { error?: string };
      if (!resp.ok) {
        throw new Error(payload.error || 'Row reprocessing failed');
      }

      updateRow(row.id, {
        extractedAdmissionNo: payload.extractedAdmissionNo ?? row.extractedAdmissionNo,
        extractedName: payload.extractedName ?? row.extractedName,
        rawMarkText: payload.rawMarkText ?? row.rawMarkText,
        numericMark: payload.numericMark !== undefined ? payload.numericMark : row.numericMark,
        isBlank: payload.isBlank ?? row.isBlank,
        isAbsent: payload.isAbsent ?? row.isAbsent,
        hasHandwrittenCorrection: payload.hasHandwrittenCorrection ?? row.hasHandwrittenCorrection,
        crossedOutValues: payload.crossedOutValues ?? row.crossedOutValues,
        fieldConfidence: payload.fieldConfidence ?? row.fieldConfidence,
        confidence: payload.confidence ?? row.confidence,
        needsReview: payload.needsReview ?? true,
        uncertaintyReason: payload.uncertaintyReason ?? '',
        matchStatus: payload.matchStatus ?? row.matchStatus,
        matchedStudentId: payload.matchedStudentId ?? null,
        matchedAdmissionNumber: payload.matchedAdmissionNumber ?? null,
        matchedStudentName: payload.matchedStudentName ?? null,
        candidates: payload.candidates ?? [],
      });
      notify(`Reprocessed Row #${row.rowIndex} at High Thinking clarity`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Row reprocessing failed', 'error');
    } finally {
      setReprocessingRowId(null);
    }
  };

  const updateRow = (rowId: string, patch: Partial<ExtractedScanRow>, isCorrection = true) => {
    setRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, ...patch } : r)));
    if (isCorrection) setCorrectionsCount((c) => c + 1);
  };

  const handleAssignStudent = (rowId: string, studentId: string) => {
    const stu = activeStudents.find((s) => s.id === studentId);
    if (!stu) return;
    updateRow(rowId, {
      matchedStudentId: stu.id,
      matchedAdmissionNumber: stu.admissionNumber,
      matchedStudentName: stu.fullName,
      matchStatus: 'exact_admission',
      verificationStatus: 'Corrected',
      needsReview: false,
    });
    setEditingStudentRowId(null);
  };

  const handleRemoveRow = (rowId: string) => {
    setRows((prev) =>
      prev
        .filter((r) => r.id !== rowId)
        .map((r, idx) => ({ ...r, rowIndex: idx + 1 }))
    );
    if (selectedRowId === rowId) setSelectedRowId(null);
    setCorrectionsCount((c) => c + 1);
  };

  const handleAddManualRow = () => {
    const idx = rows.length + 1;
    const cols = detectedCols.length > 0 ? detectedCols : [targetSubject || 'Mathematics'];
    const baseRow: ExtractedScanRow = {
      id: `manual_${Date.now()}`,
      rowIndex: idx,
      pageNumber: activePageIndex + 1,
      extractedAdmissionNo: '',
      extractedName: 'Manual Entry',
      confidence: 100,
      fieldConfidence: { admission: 'High', name: 'High', marks: 'High' },
      needsReview: true,
      matchStatus: 'unmatched',
      matchedStudentId: null,
      matchedAdmissionNumber: null,
      matchedStudentName: null,
      verificationStatus: 'Corrected',
    };

    if (mode === 'handwritten_attendance') {
      baseRow.rawSymbol = 'P';
      baseRow.interpretedStatus = 'Present';
    } else if (mode === 'handwritten_marks') {
      baseRow.extractedSubject = targetSubject;
      baseRow.rawMarkText = '';
      baseRow.numericMark = null;
      baseRow.isBlank = true;
      baseRow.isAbsent = false;
    } else {
      baseRow.marksBySubject = cols.map((sub) => ({
        subject: sub,
        rawText: '',
        numericMark: null,
        isBlank: true,
        confidence: 100,
        needsReview: false,
      }));
    }

    setRows((prev) => [...prev, baseRow]);
    setSelectedRowId(baseRow.id);
  };

  const handleAcceptAllMatched = () => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.verificationStatus === 'Rejected' || !r.matchedStudentId) return r;
        if (mode === 'handwritten_attendance' && (!r.interpretedStatus || r.interpretedStatus === 'Unclear')) {
          return r;
        }
        if (
          mode === 'handwritten_marks' &&
          !r.isBlank &&
          !r.isAbsent &&
          (r.numericMark === null ||
            r.numericMark === undefined ||
            r.numericMark < 0 ||
            r.numericMark > activeExamMax)
        ) {
          return r;
        }
        return { ...r, verificationStatus: 'Accepted', needsReview: false };
      })
    );
    notify('Accepted all valid matched rows', 'success');
  };

  // Comprehensive Marks Validation & Duplicate Guard
  const validation = useMemo(() => {
    const active = rows.filter((r) => r.verificationStatus !== 'Rejected');
    const seenStudentIds = new Map<string, number>();
    const seenAdmissions = new Map<string, number>();

    active.forEach((r) => {
      if (r.matchedStudentId) {
        seenStudentIds.set(r.matchedStudentId, (seenStudentIds.get(r.matchedStudentId) || 0) + 1);
      }
      const admKey = (r.matchedAdmissionNumber || r.extractedAdmissionNo || '').trim().toLowerCase();
      if (admKey) {
        seenAdmissions.set(admKey, (seenAdmissions.get(admKey) || 0) + 1);
      }
    });

    const duplicateStudentRowIds = new Set<string>();
    const outOfRangeRowIds = new Set<string>();
    const missingMatchRowIds = new Set<string>();
    const missingAdmissionRowIds = new Set<string>();
    const invalidMarkRowIds = new Set<string>();

    active.forEach((r) => {
      if (!r.matchedStudentId) missingMatchRowIds.add(r.id);
      const admKey = (r.matchedAdmissionNumber || r.extractedAdmissionNo || '').trim().toLowerCase();
      if (!admKey) missingAdmissionRowIds.add(r.id);

      if (
        (r.matchedStudentId && (seenStudentIds.get(r.matchedStudentId) || 0) > 1) ||
        (admKey && (seenAdmissions.get(admKey) || 0) > 1) ||
        r.matchStatus === 'duplicate_admission'
      ) {
        duplicateStudentRowIds.add(r.id);
      }

      if (mode === 'handwritten_attendance') {
        if (!r.interpretedStatus || r.interpretedStatus === 'Unclear') {
          invalidMarkRowIds.add(r.id);
        }
      } else if (mode === 'handwritten_marks') {
        if (!r.isBlank && !r.isAbsent && (r.numericMark === null || r.numericMark === undefined)) {
          invalidMarkRowIds.add(r.id);
        }
        if (
          r.numericMark !== null &&
          r.numericMark !== undefined &&
          (Number.isNaN(r.numericMark) || r.numericMark < 0 || r.numericMark > activeExamMax)
        ) {
          outOfRangeRowIds.add(r.id);
        }
      } else {
        const subs = r.marksBySubject || [];
        if (
          subs.some(
            (m) =>
              (!m.isBlank && !m.isAbsent && (m.numericMark === null || m.numericMark === undefined)) ||
              (m.numericMark !== null &&
                m.numericMark !== undefined &&
                (Number.isNaN(m.numericMark) || m.numericMark < 0 || m.numericMark > activeExamMax))
          )
        ) {
          outOfRangeRowIds.add(r.id);
        }
      }
    });

    const blockerIds = new Set([
      ...duplicateStudentRowIds,
      ...outOfRangeRowIds,
      ...missingMatchRowIds,
      ...invalidMarkRowIds,
    ]);

    const present = active.filter((r) => r.interpretedStatus === 'Present').length;
    const absent = active.filter((r) => r.interpretedStatus === 'Absent').length;
    const late = active.filter((r) => r.interpretedStatus === 'Late').length;
    const excused = active.filter((r) => r.interpretedStatus === 'Excused').length;

    return {
      totalActive: active.length,
      blockersCount: blockerIds.size,
      duplicateStudentRowIds,
      outOfRangeRowIds,
      missingMatchRowIds,
      missingAdmissionRowIds,
      invalidMarkRowIds,
      present,
      absent,
      late,
      excused,
      attendancePct:
        active.length > 0 ? Math.round(((present + late) / active.length) * 100) : 0,
    };
  }, [rows, mode, activeExamMax]);

  const handleSaveDraft = async () => {
    if (rows.length === 0) {
      notify('No extracted rows to save as draft', 'error');
      return;
    }
    if (isSandboxMode) {
      setStatus('Draft');
      notify('Sandbox Draft updated locally (no school database records altered)', 'info');
      return;
    }
    setSavingOfficial(true);
    try {
      const now = new Date().toISOString();
      const targetId = scanId || `scan_${Date.now()}`;
      setScanId(targetId);
      const prevDoc = documentUploads.find((d) => d.id === targetId);
      const firstPg = pages[0];
      const origThumb =
        prevDoc?.previewThumbnail ||
        (firstPg ? await makeThumbnail(firstPg.originalUrl, firstPg.mimeType) : '');
      const procThumb =
        prevDoc?.processedPreviewThumbnail ||
        (firstPg ? await makeThumbnail(firstPg.processedUrl, firstPg.mimeType) : '');

      await saveRecord('document_uploads', targetId, {
        schoolId: SCHOOL_ID,
        documentName: sanitizeTextSlice(
          firstPg?.fileName || prevDoc?.documentName,
          200,
          'Scanned Sheet'
        ),
        mode,
        academicYear: sanitizeTextSlice(academicYear, 40),
        term: sanitizeTextSlice(term, 40),
        examId: sanitizeTextSlice(targetExamId, 128),
        subject: sanitizeTextSlice(targetSubject, 120),
        maxMarks: activeExamMax,
        grade: sanitizeTextSlice(selectedGrade, 40),
        className: sanitizeTextSlice(selectedClass, 40),
        targetDateOrExam: sanitizeTextSlice(activeExamTitle, 160),
        uploadedBy: sanitizeTextSlice(
          prevDoc?.uploadedBy || currentUser?.displayName || firebaseUser?.email,
          160,
          'Teacher'
        ),
        uploadedByUid: prevDoc?.uploadedByUid || firebaseUser?.uid || '',
        status: 'Draft',
        totalRecords: Math.min(500, validation.totalActive),
        correctionsCount: Math.min(500, correctionsCount),
        extractedRows: stripLargeCropFields(rows),
        previewThumbnail: origThumb,
        processedPreviewThumbnail: procThumb,
        layoutSummary: sanitizeTextSlice(layoutSummary, 1000),
        draftSavedAt: now,
        createdAt: prevDoc?.createdAt || now,
      });

      setStatus('Draft');
      await logAudit('SAVE_SCAN_DRAFT', 'AI Scanner', targetId, `Saved draft (${validation.totalActive} rows)`);
      notify('Verification draft saved to Document History', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save draft', 'error');
    } finally {
      setSavingOfficial(false);
    }
  };

  const handleVerifyAllCorrected = async () => {
    if (validation.blockersCount > 0) {
      notify(
        `Resolve ${validation.blockersCount} flagged issue(s) (missing match, duplicate admission, or invalid mark) before verifying all.`,
        'error'
      );
      return;
    }
    const verifiedRows = rows.map((r) =>
      r.verificationStatus === 'Rejected'
        ? r
        : {
            ...r,
            needsReview: false,
            verificationStatus:
              r.verificationStatus === 'Corrected' ? ('Corrected' as const) : ('Accepted' as const),
          }
    );
    setRows(verifiedRows);
    setStatus('Verified');

    if (!isSandboxMode && scanId) {
      const prevDoc = documentUploads.find((d) => d.id === scanId);
      const verifier = sanitizeTextSlice(
        currentUser?.displayName || firebaseUser?.email,
        160,
        'Teacher'
      );
      await saveRecord('document_uploads', scanId, {
        ...(prevDoc || {}),
        schoolId: SCHOOL_ID,
        documentName: sanitizeTextSlice(
          pages[0]?.fileName || prevDoc?.documentName,
          200,
          'Scanned Sheet'
        ),
        mode,
        academicYear: sanitizeTextSlice(academicYear, 40),
        term: sanitizeTextSlice(term, 40),
        examId: sanitizeTextSlice(targetExamId, 128),
        subject: sanitizeTextSlice(targetSubject, 120),
        maxMarks: activeExamMax,
        grade: sanitizeTextSlice(selectedGrade, 40),
        className: sanitizeTextSlice(selectedClass, 40),
        targetDateOrExam: sanitizeTextSlice(activeExamTitle, 160),
        uploadedBy: sanitizeTextSlice(prevDoc?.uploadedBy || verifier, 160, 'Teacher'),
        uploadedByUid: prevDoc?.uploadedByUid || firebaseUser?.uid || '',
        status: 'Verified',
        totalRecords: Math.min(500, validation.totalActive),
        correctionsCount: Math.min(500, correctionsCount),
        extractedRows: stripLargeCropFields(verifiedRows),
        verifiedBy: verifier,
        createdAt: prevDoc?.createdAt || new Date().toISOString(),
      });
    }

    notify('All corrected records marked Verified! Ready to Approve & Import.', 'success');
  };

  const handleApproveAndImport = async () => {
    const validRows = rows.filter((r) => r.verificationStatus !== 'Rejected');
    if (validRows.length === 0) {
      notify('No active rows to import', 'error');
      return;
    }
    if (validation.blockersCount > 0) {
      notify(
        `${validation.blockersCount} row(s) still require student matching, duplicate resolution, or valid marks within 0..${activeExamMax}.`,
        'error'
      );
      return;
    }

    if (isSandboxMode) {
      setStatus('Approved');
      setSubTab('analysis');
      notify(
        'Sandbox sample approved in memory (isolated from real database). Viewing Computerized Marksheet & Analysis.',
        'success'
      );
      return;
    }

    setSavingOfficial(true);
    try {
      const now = new Date().toISOString();
      const approver = sanitizeTextSlice(
        currentUser?.displayName || firebaseUser?.email,
        160,
        'Teacher'
      );
      let savedCount = 0;

      if (mode === 'handwritten_attendance') {
        const tasks = validRows
          .filter((r) => r.matchedStudentId && r.interpretedStatus && r.interpretedStatus !== 'Unclear')
          .map((r) => () => {
            const docId = sanitizeId(`${targetDate}_Morning_${r.matchedStudentId}`);
            savedCount++;
            return saveRecord('student_attendance', docId, {
              schoolId: SCHOOL_ID,
              studentId: r.matchedStudentId,
              admissionNumber: sanitizeTextSlice(r.matchedAdmissionNumber || '', 40),
              studentName: sanitizeTextSlice(r.matchedStudentName || r.extractedName, 160, 'Student'),
              grade: sanitizeTextSlice(selectedGrade, 40),
              className: sanitizeTextSlice(selectedClass, 40),
              date: targetDate,
              session: 'Morning',
              status: r.interpretedStatus,
              source: 'AI_Scanner',
              scanJobId: sanitizeTextSlice(scanId || '', 128),
              markedBy: approver,
              updatedAt: now,
            });
          });
        await runInBatches(tasks, 15, (fn) => fn());
      } else {
        let exam = examinations.find((e) => e.id === targetExamId);
        let examId = exam?.id || '';
        let examTitle = exam?.title || '';
        const effMax = Math.max(1, Math.min(1000, Number(exam?.maxMarks || maxMarks || 100)));

        if (!exam) {
          const detectedSubjects =
            mode === 'handwritten_marks'
              ? Array.from(
                  new Set(
                    validRows
                      .map((r) => (r.extractedSubject || targetSubject || 'Mathematics').trim())
                      .filter(Boolean)
                  )
                )
              : Array.from(
                  new Set(
                    validRows
                      .flatMap((r) => (r.marksBySubject || []).map((m) => m.subject.trim()))
                      .filter(Boolean)
                  )
                );

          examId = sanitizeId(`exam_ai_${Date.now()}`);
          examTitle = sanitizeTextSlice(
            customExamTitle.trim() ||
              (mode === 'handwritten_marks'
                ? `${targetSubject} Examination (${selectedClass})`
                : `Printed Marks Register (${selectedClass})`),
            160
          );
          const newExam: Omit<Examination, 'id'> = {
            schoolId: SCHOOL_ID,
            title: examTitle,
            examType: term || 'Term Examination',
            academicYear: sanitizeTextSlice(academicYear, 40, '2026'),
            term: sanitizeTextSlice(term, 40, 'Term 2'),
            grade: sanitizeTextSlice(selectedGrade, 40, 'Grade 10'),
            className: sanitizeTextSlice(selectedClass, 40),
            subjects: detectedSubjects.slice(0, 30),
            maxMarks: effMax,
            examDate: now.slice(0, 10),
            status: 'Marks Entry',
            createdAt: now,
          };
          await saveRecord('examinations', examId, newExam as unknown as Record<string, unknown>);
          setTargetExamId(examId);
          setHasChosenExam(true);
        }

        if (mode === 'handwritten_marks') {
          const tasks = validRows
            .filter(
              (r) =>
                r.matchedStudentId &&
                (r.isAbsent || (!r.isBlank && r.numericMark !== null && r.numericMark !== undefined))
            )
            .map((r) => () => {
              const sub = sanitizeTextSlice(r.extractedSubject || targetSubject, 120, 'Subject');
              const isAbsent = Boolean(r.isAbsent);
              const markVal = isAbsent ? 0 : Math.max(0, Math.min(1000, Number(r.numericMark)));
              const docId = sanitizeId(`${examId}_${r.matchedStudentId}_${sub}`);
              savedCount++;
              return saveRecord('examination_results', docId, {
                schoolId: SCHOOL_ID,
                examId,
                examTitle: sanitizeTextSlice(examTitle, 160),
                academicYear: sanitizeTextSlice(academicYear, 40),
                term: sanitizeTextSlice(term, 40),
                studentId: r.matchedStudentId,
                admissionNumber: sanitizeTextSlice(r.matchedAdmissionNumber || '', 40),
                studentName: sanitizeTextSlice(
                  r.matchedStudentName || r.extractedName,
                  160,
                  'Student'
                ),
                grade: sanitizeTextSlice(selectedGrade, 40),
                className: sanitizeTextSlice(selectedClass, 40),
                subject: sub,
                marksObtained: markVal,
                maxMarks: effMax,
                isAbsent,
                gradeLetter: isAbsent
                  ? 'AB'
                  : sanitizeTextSlice(computeGrade(markVal, effMax, schoolSettings.gradingScale), 10),
                source: 'AI_Handwritten',
                scanJobId: sanitizeTextSlice(scanId || '', 128),
                verifiedBy: approver,
                updatedAt: now,
              });
            });
          await runInBatches(tasks, 15, (fn) => fn());
        } else {
          const tasks: Array<() => Promise<void>> = [];
          for (const r of validRows) {
            if (!r.matchedStudentId || !r.marksBySubject) continue;
            for (const m of r.marksBySubject) {
              if (!m.isAbsent && (m.isBlank || m.numericMark === null || m.numericMark === undefined)) {
                continue;
              }
              const sub = sanitizeTextSlice(m.subject, 120, 'Subject');
              const isAbsent = Boolean(m.isAbsent);
              const markVal = isAbsent ? 0 : Math.max(0, Math.min(1000, Number(m.numericMark)));
              const docId = sanitizeId(`${examId}_${r.matchedStudentId}_${sub}`);
              savedCount++;
              tasks.push(() =>
                saveRecord('examination_results', docId, {
                  schoolId: SCHOOL_ID,
                  examId,
                  examTitle: sanitizeTextSlice(examTitle, 160),
                  academicYear: sanitizeTextSlice(academicYear, 40),
                  term: sanitizeTextSlice(term, 40),
                  studentId: r.matchedStudentId,
                  admissionNumber: sanitizeTextSlice(r.matchedAdmissionNumber || '', 40),
                  studentName: sanitizeTextSlice(
                    r.matchedStudentName || r.extractedName,
                    160,
                    'Student'
                  ),
                  grade: sanitizeTextSlice(selectedGrade, 40),
                  className: sanitizeTextSlice(selectedClass, 40),
                  subject: sub,
                  marksObtained: markVal,
                  maxMarks: effMax,
                  isAbsent,
                  gradeLetter: isAbsent
                    ? 'AB'
                    : sanitizeTextSlice(
                        computeGrade(markVal, effMax, schoolSettings.gradingScale),
                        10
                      ),
                  source: 'AI_Printed',
                  scanJobId: sanitizeTextSlice(scanId || '', 128),
                  verifiedBy: approver,
                  updatedAt: now,
                })
              );
            }
          }
          await runInBatches(tasks, 15, (fn) => fn());
        }
      }

      setStatus('Saved');
      if (scanId) {
        const prevDoc = documentUploads.find((d) => d.id === scanId);
        const safeOrigThumb =
          prevDoc?.previewThumbnail && prevDoc.previewThumbnail.length <= 340_000
            ? prevDoc.previewThumbnail
            : '';
        const safeProcThumb =
          prevDoc?.processedPreviewThumbnail && prevDoc.processedPreviewThumbnail.length <= 340_000
            ? prevDoc.processedPreviewThumbnail
            : '';
        await saveRecord('document_uploads', scanId, {
          schoolId: SCHOOL_ID,
          documentName: sanitizeTextSlice(
            pages[0]?.fileName || prevDoc?.documentName,
            200,
            'Scanned Sheet'
          ),
          mode,
          academicYear: sanitizeTextSlice(academicYear, 40),
          term: sanitizeTextSlice(term, 40),
          examId: sanitizeTextSlice(targetExamId, 128),
          subject: sanitizeTextSlice(targetSubject, 120),
          maxMarks: activeExamMax,
          grade: sanitizeTextSlice(selectedGrade, 40),
          className: sanitizeTextSlice(selectedClass, 40),
          targetDateOrExam: sanitizeTextSlice(activeExamTitle, 160),
          uploadedBy: sanitizeTextSlice(prevDoc?.uploadedBy || approver, 160, 'Teacher'),
          uploadedByUid: prevDoc?.uploadedByUid || firebaseUser?.uid || '',
          status: 'Saved',
          totalRecords: Math.min(500, validRows.length),
          correctionsCount: Math.min(500, correctionsCount),
          extractedRows: stripLargeCropFields(rows),
          previewThumbnail: safeOrigThumb,
          processedPreviewThumbnail: safeProcThumb,
          layoutSummary: sanitizeTextSlice(layoutSummary, 1000),
          verifiedBy: approver,
          approvedBy: approver,
          approvedAt: now,
          createdAt: prevDoc?.createdAt || now,
        });
      }

      await logAudit(
        'APPROVE_AI_SCAN',
        'AI Scanner',
        scanId || mode,
        `Approved & imported ${savedCount} verified records (${correctionsCount} corrections)`
      );
      notify(`Approved & imported ${savedCount} verified record(s) into official database`, 'success');
      if (mode !== 'handwritten_attendance') {
        setSubTab('analysis');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to import verified records', 'error');
    } finally {
      setSavingOfficial(false);
    }
  };

  const navigateSelectedRow = (dir: -1 | 1) => {
    if (rows.length === 0) return;
    const curIdx = rows.findIndex((r) => r.id === selectedRowId);
    const nextIdx =
      curIdx === -1 ? 0 : Math.max(0, Math.min(rows.length - 1, curIdx + dir));
    setSelectedRowId(rows[nextIdx].id);
  };

  const openDocumentFromHistory = (docItem: DocumentUpload, targetTab: 'verify' | 'analysis') => {
    setIsSandboxMode(false);
    setSandboxRoster([]);
    setMode(docItem.mode);
    if (docItem.academicYear) setAcademicYear(docItem.academicYear);
    if (docItem.term) setTerm(docItem.term);
    if (docItem.grade) setSelectedGrade(docItem.grade);
    if (docItem.className) setSelectedClass(docItem.className);
    if (docItem.subject) setTargetSubject(docItem.subject);
    if (docItem.maxMarks) setMaxMarks(docItem.maxMarks);

    if (
      docItem.mode === 'handwritten_attendance' &&
      docItem.targetDateOrExam &&
      /^\d{4}-\d{2}-\d{2}$/.test(docItem.targetDateOrExam)
    ) {
      setTargetDate(docItem.targetDateOrExam);
    } else if (docItem.examId) {
      setHasChosenExam(true);
      setTargetExamId(docItem.examId);
    } else if (docItem.targetDateOrExam) {
      const matchedExam = examinations.find(
        (e) => e.title.toLowerCase() === docItem.targetDateOrExam?.toLowerCase()
      );
      if (matchedExam) {
        setHasChosenExam(true);
        setTargetExamId(matchedExam.id);
        setMaxMarks(matchedExam.maxMarks || 100);
      } else {
        setHasChosenExam(true);
        setTargetExamId('');
        setCustomExamTitle(docItem.targetDateOrExam);
      }
    }

    const restoredRows = docItem.extractedRows || [];
    setRows(restoredRows);
    setDetectedCols(
      docItem.mode === 'printed_marks'
        ? Array.from(
            new Set(restoredRows.flatMap((r) => (r.marksBySubject || []).map((m) => m.subject)))
          )
        : []
    );
    setScanId(docItem.id);
    setStatus(docItem.status);
    setCorrectionsCount(docItem.correctionsCount || 0);
    setLayoutSummary(docItem.layoutSummary || '');

    if (docItem.previewThumbnail || docItem.processedPreviewThumbnail) {
      setPages([
        {
          id: `hist_${docItem.id}`,
          fileName: docItem.documentName,
          mimeType: 'image/jpeg',
          originalUrl: docItem.previewThumbnail || docItem.processedPreviewThumbnail || '',
          processedUrl: docItem.processedPreviewThumbnail || docItem.previewThumbnail || '',
          detectedCorners: [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 1, y: 1 },
            { x: 0, y: 1 },
          ],
          appliedSkewDeg: 0,
          processingNotes: [],
        },
      ]);
      setActivePageIndex(0);
    } else {
      setPages([]);
    }

    setSelectedRowId(restoredRows[0]?.id || null);
    setEditingStudentRowId(null);
    setScanError('');
    setPageNotes('');
    setSubTab(targetTab);
  };

  const activeVerifyPage = useMemo(() => {
    if (!selectedRow?.pageNumber) return activePage;
    return pages[selectedRow.pageNumber - 1] || activePage;
  }, [selectedRow, pages, activePage]);

  const verifyImageUrl =
    verifyViewSource === 'original'
      ? activeVerifyPage?.originalUrl || ''
      : activeVerifyPage?.processedUrl || activeVerifyPage?.originalUrl || '';

  return (
    <div className="space-y-5">
      {/* Top Navigation Header & Mode Bar */}
      <div className="af-card border border-[var(--af-border)] p-4 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--af-heading)] flex items-center gap-2">
              <ScanText size={18} className="text-[var(--af-accent)]" />
              <span>AI Handwritten Marksheet Scanner &amp; Examination Analysis Centre</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Non-destructive image preprocessing, two-pass Gemini multimodal handwriting recognition, split-screen teacher verification, and printable examination analysis.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl text-xs border border-[var(--af-border)] bg-white/5">
            {(
              [
                { id: 'prep', label: '1. Scanner & Image Prep', icon: ImageIcon },
                { id: 'verify', label: `2. Teacher Verification (${rows.length})`, icon: CheckCheck },
                { id: 'analysis', label: '3. Marksheet & Analysis', icon: BarChart3 },
                { id: 'history', label: `4. Audit History (${documentUploads.length})`, icon: History },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--af-primary)] text-white shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon size={13} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sandbox Banner */}
        {isSandboxMode && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border border-sky-400/40 bg-sky-500/15 text-xs text-sky-100">
            <div className="flex items-center gap-2">
              <FlaskConical size={15} className="text-sky-300 shrink-0" />
              <span>
                <strong>Sandbox Sample Test Active (Class 11 A):</strong> Testing tilted, shadowed handwritten sheet against an isolated 8-student fictional roster. No real school database records will be modified.
              </span>
            </div>
            <button
              type="button"
              onClick={() => resetWorkspace(true)}
              className="px-2.5 py-1 rounded border border-sky-300/40 hover:bg-sky-400/20 cursor-pointer"
            >
              Exit Sandbox
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: SCANNER & IMAGE PREPROCESSING STUDIO */}
      {subTab === 'prep' && (
        <div className="space-y-5">
          <div className="af-card border border-[var(--af-border)] p-4 space-y-4">
            {/* 3 Processing Modes */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(['handwritten_marks', 'handwritten_attendance', 'printed_marks'] as ScannerMode[]).map(
                (m) => {
                  const active = mode === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMode(m);
                        resetWorkspace(false);
                      }}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[var(--af-accent)] bg-white/12 ring-1 ring-[var(--af-accent)]'
                          : 'border-[var(--af-border)] hover:border-white/30 bg-white/5'
                      }`}
                    >
                      <div className="text-xs font-semibold text-[var(--af-heading)]">
                        {MODE_LABELS[m].title}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">{MODE_LABELS[m].desc}</div>
                    </button>
                  );
                }
              )}
            </div>

            {/* Academic Context & Multi-Page Upload */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 items-end text-xs">
              <div>
                <label className="block font-medium mb-1">Academic Year</label>
                <input
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)]"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Term</label>
                <select
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)]"
                >
                  <option value="Term 1">Term 1</option>
                  <option value="Term 2">Term 2</option>
                  <option value="Term 3">Term 3</option>
                  <option value="Mid-Term">Mid-Term</option>
                  <option value="Annual">Annual</option>
                </select>
              </div>

              <div>
                <label className="block font-medium mb-1">Grade</label>
                <input
                  value={selectedGrade}
                  onChange={(e) => setSelectedGrade(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)]"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Class</label>
                <select
                  value={selectedClass}
                  onChange={(e) => {
                    const nextClass = e.target.value;
                    setSelectedClass(nextClass);
                    const clsObj = classes.find((c) => c.className === nextClass);
                    if (clsObj?.grade) setSelectedGrade(clsObj.grade);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)]"
                >
                  {isSandboxMode && <option value="11 A">11 A (Sandbox)</option>}
                  {classes.length === 0 && !isSandboxMode && <option value="10-A">10-A</option>}
                  {classes.map((c) => (
                    <option key={c.id} value={c.className}>
                      {c.className}
                    </option>
                  ))}
                </select>
              </div>

              {mode === 'handwritten_attendance' ? (
                <div className="col-span-2">
                  <label className="block font-medium mb-1">Attendance Date</label>
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)]"
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label className="block font-medium mb-1">Examination</label>
                    <select
                      value={targetExamId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setHasChosenExam(true);
                        setTargetExamId(val);
                        const found = examinations.find((ex) => ex.id === val);
                        if (found) {
                          setMaxMarks(found.maxMarks || 100);
                          if (found.term) setTerm(found.term);
                        }
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)]"
                    >
                      <option value="">Auto / Create New Exam</option>
                      {examinations.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium mb-1">Subject</label>
                    <input
                      list="af-subject-suggestions"
                      value={targetSubject}
                      onChange={(e) => setTargetSubject(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)]"
                      placeholder="Subject"
                    />
                    <datalist id="af-subject-suggestions">
                      {subjects.map((s) => (
                        <option key={s.id} value={s.name} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block font-medium mb-1">Max Marks</label>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={maxMarks}
                      onChange={(e) => setMaxMarks(Math.max(1, Number(e.target.value) || 100))}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] font-mono"
                    />
                  </div>
                </>
              )}
            </div>

            {mode !== 'handwritten_attendance' && !targetExamId && (
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="text-slate-400">New Exam Title:</span>
                <input
                  value={customExamTitle}
                  onChange={(e) => setCustomExamTitle(e.target.value)}
                  placeholder={`${targetSubject} ${term} Examination (${selectedClass})`}
                  className="w-72 px-3 py-1.5 rounded-lg border border-[var(--af-border)]"
                />
                <span className="text-[11px] text-slate-400">
                  Created automatically on approval (disabled in Sandbox).
                </span>
              </div>
            )}

            {/* Upload, Sample Sandbox & Extract Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="af-btn-glass inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg cursor-pointer font-medium">
                  <Upload size={14} />
                  <span>Upload Photos / Scans / PDF (Multi-Page)</span>
                  <input
                    type="file"
                    multiple
                    accept=".jpg,.jpeg,.png,.webp,.pdf,image/*,application/pdf"
                    onChange={handleFilesSelect}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  disabled={preprocessingBusy || processing}
                  onClick={handleLoadSandboxSample}
                  className="af-btn-glass inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg cursor-pointer font-medium border border-sky-400/40 text-sky-200 disabled:opacity-50"
                >
                  <FlaskConical size={14} />
                  <span>Load Handwritten Sample Sheet (Sandbox Test)</span>
                </button>

                {pages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => resetWorkspace(true)}
                    className="af-btn-glass inline-flex items-center gap-1 px-3 py-2 rounded-lg cursor-pointer text-slate-300"
                  >
                    <RotateCcw size={13} />
                    <span>Clear Queue</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={pages.length === 0 || processing || preprocessingBusy}
                onClick={handleRunAiScan}
                className="af-btn-gold inline-flex items-center gap-2 px-5 py-2.5 rounded-lg cursor-pointer font-semibold text-xs disabled:opacity-50"
              >
                <Sparkles size={15} />
                <span>
                  {processing
                    ? 'Running Two-Pass Gemini Vision...'
                    : `Extract ${pages.length || ''} Page(s) with AI`}
                </span>
              </button>
            </div>

            {scanError && (
              <div className="flex items-start gap-2.5 p-3 rounded-lg border border-red-400/40 bg-red-500/15 text-xs text-red-200">
                <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-400" />
                <div className="flex-1">{scanError}</div>
              </div>
            )}
          </div>

          {/* Non-Destructive Preprocessing Studio */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Controls Column */}
            <div className="xl:col-span-4 af-card border border-[var(--af-border)] p-4 space-y-4 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--af-border)]">
                <span className="font-semibold text-[var(--af-heading)] flex items-center gap-1.5">
                  <SlidersHorizontal size={14} />
                  <span>Image Enhancement &amp; Correction</span>
                </span>
                {preprocessingBusy && (
                  <span className="text-[11px] text-amber-300">Processing...</span>
                )}
              </div>

              {pages.length > 1 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Layers size={12} /> Multi-Page Queue ({pages.length} pages)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {pages.map((p, idx) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setActivePageIndex(idx)}
                        className={`px-2.5 py-1 rounded border cursor-pointer ${
                          idx === activePageIndex
                            ? 'bg-[var(--af-primary)] border-transparent text-white'
                            : 'border-[var(--af-border)] bg-white/5'
                        }`}
                      >
                        Page {idx + 1}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!activePage || activePage.mimeType === 'application/pdf'}
                  onClick={() => {
                    const next = { ...procOpts, rotationDeg: (procOpts.rotationDeg + 270) % 360 };
                    setProcOpts(next);
                    handleApplyPreprocessing(next);
                  }}
                  className="af-btn-glass py-1.5 px-2.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <RotateCcw size={13} /> Rotate -90°
                </button>
                <button
                  type="button"
                  disabled={!activePage || activePage.mimeType === 'application/pdf'}
                  onClick={() => {
                    const next = { ...procOpts, rotationDeg: (procOpts.rotationDeg + 90) % 360 };
                    setProcOpts(next);
                    handleApplyPreprocessing(next);
                  }}
                  className="af-btn-glass py-1.5 px-2.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <RotateCw size={13} /> Rotate +90°
                </button>
              </div>

              <div className="space-y-2.5">
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Auto Document Boundary &amp; Crop</span>
                  <input
                    type="checkbox"
                    checked={procOpts.autoBoundary}
                    onChange={(e) =>
                      setProcOpts((p) => ({
                        ...p,
                        autoBoundary: e.target.checked,
                        perspectiveCorners: e.target.checked ? p.perspectiveCorners : null,
                      }))
                    }
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span>Auto-Deskew Straightening</span>
                  <input
                    type="checkbox"
                    checked={procOpts.autoDeskew}
                    onChange={(e) => setProcOpts((p) => ({ ...p, autoDeskew: e.target.checked }))}
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span>Shadow &amp; Paper Background Fix</span>
                  <input
                    type="checkbox"
                    checked={procOpts.shadowRemoval}
                    onChange={(e) => setProcOpts((p) => ({ ...p, shadowRemoval: e.target.checked }))}
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span>Noise Reduction (Despeckle)</span>
                  <input
                    type="checkbox"
                    checked={procOpts.denoise}
                    onChange={(e) => setProcOpts((p) => ({ ...p, denoise: e.target.checked }))}
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span>High-Contrast Grayscale Ink</span>
                  <input
                    type="checkbox"
                    checked={procOpts.grayscale}
                    onChange={(e) => setProcOpts((p) => ({ ...p, grayscale: e.target.checked }))}
                  />
                </label>
              </div>

              <div className="space-y-2.5 pt-1">
                <div>
                  <div className="flex justify-between mb-0.5">
                    <span>Manual Skew Adjust</span>
                    <span className="font-mono">{procOpts.manualSkewDeg}°</span>
                  </div>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={procOpts.manualSkewDeg}
                    onChange={(e) =>
                      setProcOpts((p) => ({ ...p, manualSkewDeg: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-0.5">
                    <span>Contrast Enhancement</span>
                    <span className="font-mono">{procOpts.contrast}%</span>
                  </div>
                  <input
                    type="range"
                    min={80}
                    max={200}
                    step={4}
                    value={procOpts.contrast}
                    onChange={(e) =>
                      setProcOpts((p) => ({ ...p, contrast: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-0.5">
                    <span>Brightness</span>
                    <span className="font-mono">{procOpts.brightness}%</span>
                  </div>
                  <input
                    type="range"
                    min={75}
                    max={135}
                    step={2}
                    value={procOpts.brightness}
                    onChange={(e) =>
                      setProcOpts((p) => ({ ...p, brightness: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-0.5">
                    <span>Text Sharpening</span>
                    <span className="font-mono">{procOpts.sharpen}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={procOpts.sharpen}
                    onChange={(e) =>
                      setProcOpts((p) => ({ ...p, sharpen: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={!activePage || preprocessingBusy || activePage.mimeType === 'application/pdf'}
                  onClick={() => handleApplyPreprocessing()}
                  className="af-btn-primary flex-1 py-2 px-3 rounded-lg font-medium cursor-pointer disabled:opacity-40"
                >
                  Apply Processing
                </button>
                <button
                  type="button"
                  disabled={!activePage || preprocessingBusy}
                  onClick={() => {
                    setProcOpts(DEFAULT_PROCESSING_OPTIONS);
                    handleApplyPreprocessing(DEFAULT_PROCESSING_OPTIONS);
                  }}
                  className="af-btn-glass py-2 px-3 rounded-lg cursor-pointer disabled:opacity-40"
                  title="Reset to recommended defaults"
                >
                  Reset
                </button>
              </div>

              {activePage && activePage.processingNotes.length > 0 && (
                <div className="p-2.5 rounded-lg border border-[var(--af-border)] bg-white/5 text-[11px] space-y-1 text-slate-300">
                  <div className="font-semibold text-[var(--af-heading)]">Applied Pipeline:</div>
                  {activePage.processingNotes.map((n, i) => (
                    <div key={i}>• {n}</div>
                  ))}
                </div>
              )}
            </div>

            {/* Preview & Interactive 4-Corner Crop Column */}
            <div className="xl:col-span-8 af-card border border-[var(--af-border)] p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--af-border)] text-xs">
                <span className="font-semibold text-[var(--af-heading)] flex items-center gap-1.5">
                  <Crop size={14} />
                  <span>
                    Non-Destructive Preview{' '}
                    {activePage ? `— ${activePage.fileName}` : ''}
                  </span>
                </span>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'side_by_side', label: 'Original vs Processed' },
                      { id: 'processed', label: 'Processed Only' },
                      { id: 'original', label: 'Original + 4-Corner Crop' },
                    ] as const
                  ).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setPrepViewMode(v.id)}
                      className={`px-2.5 py-1 rounded border cursor-pointer ${
                        prepViewMode === v.id
                          ? 'bg-[var(--af-primary)] border-transparent text-white'
                          : 'border-[var(--af-border)] bg-white/5'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              {!activePage ? (
                <div className="min-h-[400px] flex flex-col items-center justify-center text-center text-xs text-slate-400 space-y-3 p-6">
                  <FileText size={40} className="opacity-40" />
                  <p className="max-w-md">
                    Upload handwritten marksheets, mobile phone photos, scanned registers, or multi-page PDFs — or click{' '}
                    <strong>Load Handwritten Sample Sheet (Sandbox Test)</strong> above to test automatic deskew, shadow correction, and two-pass Gemini recognition.
                  </p>
                </div>
              ) : activePage.mimeType === 'application/pdf' ? (
                <iframe
                  src={activePage.originalUrl}
                  title="PDF Marksheet Preview"
                  className="w-full h-[520px] rounded border-0 bg-white"
                />
              ) : (
                <div
                  className={`grid gap-4 ${
                    prepViewMode === 'side_by_side' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
                  }`}
                >
                  {(prepViewMode === 'side_by_side' || prepViewMode === 'original') && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Original Uploaded Photo (Drag corners to adjust perspective)</span>
                        {procOpts.perspectiveCorners && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = { ...procOpts, perspectiveCorners: null };
                              setProcOpts(next);
                              handleApplyPreprocessing(next);
                            }}
                            className="underline text-amber-300 cursor-pointer"
                          >
                            Reset Corners
                          </button>
                        )}
                      </div>
                      <div
                        ref={originalFrameRef}
                        onPointerMove={handleCornerPointerMove}
                        onPointerUp={() => setDraggingCornerIdx(null)}
                        onPointerLeave={() => setDraggingCornerIdx(null)}
                        className="relative rounded-lg border border-[var(--af-border)] bg-black/30 overflow-hidden select-none touch-none"
                      >
                        <img
                          src={activePage.originalUrl}
                          alt="Original Uploaded Document"
                          className="w-full h-auto block pointer-events-none"
                        />
                        {/* 4-corner polygon overlay */}
                        {(() => {
                          const pts = procOpts.perspectiveCorners || activePage.detectedCorners;
                          return (
                            <>
                              <svg
                                viewBox="0 0 100 100"
                                preserveAspectRatio="none"
                                className="absolute inset-0 w-full h-full pointer-events-none"
                              >
                                <polygon
                                  points={pts.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                                  fill="rgba(0, 173, 239, 0.08)"
                                  stroke="#FFCA0A"
                                  strokeWidth="0.6"
                                  strokeDasharray="1.5 1"
                                />
                              </svg>
                              {pts.map((pt, idx) => (
                                <div
                                  key={idx}
                                  onPointerDown={(e) => {
                                    e.stopPropagation();
                                    setDraggingCornerIdx(idx);
                                  }}
                                  title={`Corner ${idx + 1} — Drag to adjust`}
                                  className="absolute w-4 h-4 -ml-2 -mt-2 rounded-full bg-[#FFCA0A] border-2 border-[#4A1018] shadow cursor-grab active:cursor-grabbing"
                                  style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
                                />
                              ))}
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  )}

                  {(prepViewMode === 'side_by_side' || prepViewMode === 'processed') && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>
                          Processed AI-Ready Image (Deskewed {activePage.appliedSkewDeg}°)
                        </span>
                        <span className="text-emerald-300">Sent to Gemini Vision</span>
                      </div>
                      <div className="rounded-lg border border-[var(--af-border)] bg-black/20 overflow-hidden">
                        <img
                          src={activePage.processedUrl}
                          alt="Processed Document"
                          className="w-full h-auto block"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SPLIT-SCREEN TEACHER VERIFICATION */}
      {subTab === 'verify' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* LEFT PANEL: Document Viewer + Enlarged Row Crop */}
          <div className="xl:col-span-5 af-card border border-[var(--af-border)] p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--af-border)] text-xs">
              <span className="font-semibold text-[var(--af-heading)]">
                Scan Inspector · Status: {status}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setVerifyViewSource('processed')}
                  className={`px-2 py-1 rounded border cursor-pointer ${
                    verifyViewSource === 'processed'
                      ? 'bg-[var(--af-primary)] border-transparent text-white'
                      : 'border-[var(--af-border)]'
                  }`}
                >
                  Processed
                </button>
                <button
                  type="button"
                  onClick={() => setVerifyViewSource('original')}
                  className={`px-2 py-1 rounded border cursor-pointer ${
                    verifyViewSource === 'original'
                      ? 'bg-[var(--af-primary)] border-transparent text-white'
                      : 'border-[var(--af-border)]'
                  }`}
                >
                  Original
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.2).toFixed(2))))}
                  className="p-1.5 rounded border border-[var(--af-border)] cursor-pointer hover:bg-white/10"
                  title="Zoom out"
                >
                  <ZoomOut size={13} />
                </button>
                <span className="px-1 font-mono tabular-nums">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, Number((z + 0.2).toFixed(2))))}
                  className="p-1.5 rounded border border-[var(--af-border)] cursor-pointer hover:bg-white/10"
                  title="Zoom in"
                >
                  <ZoomIn size={13} />
                </button>
              </div>
            </div>

            {/* Enlarged Selected Row Crop */}
            {selectedRow && (
              <div className="p-2.5 rounded-lg border border-amber-400/35 bg-amber-500/10 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-amber-200">
                    Row #{selectedRow.rowIndex} Crop Preview
                    {selectedRow.pageNumber && pages.length > 1
                      ? ` (Page ${selectedRow.pageNumber})`
                      : ''}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => navigateSelectedRow(-1)}
                      className="p-1 rounded border border-[var(--af-border)] hover:bg-white/10 cursor-pointer"
                      title="Previous row"
                    >
                      <ArrowLeft size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateSelectedRow(1)}
                      className="p-1 rounded border border-[var(--af-border)] hover:bg-white/10 cursor-pointer"
                      title="Next row"
                    >
                      <ArrowRight size={12} />
                    </button>
                    {activeVerifyPage?.mimeType !== 'application/pdf' && (
                      <button
                        type="button"
                        disabled={reprocessingRowId === selectedRow.id || isLockedSaved}
                        onClick={() => handleReprocessRow(selectedRow)}
                        className="af-btn-gold inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw
                          size={11}
                          className={reprocessingRowId === selectedRow.id ? 'animate-spin' : ''}
                        />
                        <span>
                          {reprocessingRowId === selectedRow.id ? 'Re-reading...' : 'Reprocess Row'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
                {selectedRowCropUrl ? (
                  <img
                    src={selectedRowCropUrl}
                    alt={`Row ${selectedRow.rowIndex} crop`}
                    className="w-full rounded border border-white/20 bg-white"
                  />
                ) : (
                  <div className="text-[11px] text-slate-300">
                    Extracted: <strong>{selectedRow.extractedAdmissionNo || '—'}</strong> ·{' '}
                    <strong>{selectedRow.extractedName}</strong> · Raw mark:{' '}
                    <code>{selectedRow.rawMarkText || 'BLANK'}</code>
                  </div>
                )}
              </div>
            )}

            {/* Full Document Frame with Highlighted Bounding Box */}
            <div className="relative rounded-lg border border-[var(--af-border)] bg-black/25 min-h-[380px] max-h-[600px] overflow-auto flex p-2">
              {!verifyImageUrl ? (
                <div className="m-auto text-center text-xs text-slate-400 space-y-2 max-w-xs">
                  <FileText size={32} className="mx-auto opacity-40" />
                  <p>
                    No full-resolution image preview loaded. Return to Scanner &amp; Image Prep to upload or load a sample sheet.
                  </p>
                </div>
              ) : activeVerifyPage?.mimeType === 'application/pdf' ? (
                <iframe
                  src={verifyImageUrl}
                  title="PDF Preview"
                  className="w-full h-[520px] rounded border-0 bg-white"
                />
              ) : (
                <div className="m-auto">
                  <div
                    className="relative inline-block transition-transform duration-150"
                    style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}
                  >
                    <img
                      ref={imgRef}
                      src={verifyImageUrl}
                      alt="Document Preview"
                      className="max-w-full rounded block"
                    />
                    {selectedRow?.boundingBox && (
                      <div
                        className="absolute border-2 pointer-events-none rounded-sm"
                        style={{
                          left: `${selectedRow.boundingBox.x / 10}%`,
                          top: `${selectedRow.boundingBox.y / 10}%`,
                          width: `${selectedRow.boundingBox.width / 10}%`,
                          height: `${selectedRow.boundingBox.height / 10}%`,
                          borderColor: '#FFCA0A',
                          backgroundColor: 'rgba(255, 202, 10, 0.18)',
                        }}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>

            {(layoutSummary || pageNotes) && (
              <div className="p-2.5 rounded-lg border border-[var(--af-border)] bg-white/5 text-[11px] text-slate-300 space-y-1">
                {layoutSummary && (
                  <div>
                    <strong>Pass 1 Layout:</strong> {layoutSummary}
                  </div>
                )}
                {pageNotes && (
                  <div>
                    <strong>AI Notes:</strong> {pageNotes}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* RIGHT PANEL: Editable Verification Table */}
          <div className="xl:col-span-7 af-card border border-[var(--af-border)] p-4 flex flex-col gap-3">
            {/* Action Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--af-border)]">
              <div className="text-xs">
                <div className="font-semibold text-[var(--af-heading)]">
                  Teacher Verification Table ({rows.length} rows · {correctionsCount} edits)
                </div>
                <div className="text-[11px] text-slate-400">
                  {academicYear} · {term} · {selectedClass} · {targetSubject} (Max {activeExamMax})
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  type="button"
                  disabled={rows.length === 0 || isLockedSaved}
                  onClick={handleAcceptAllMatched}
                  className="af-btn-glass inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <CheckCheck size={13} />
                  <span>Accept Matched</span>
                </button>

                <button
                  type="button"
                  disabled={isLockedSaved}
                  onClick={handleAddManualRow}
                  className="af-btn-glass inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Plus size={13} />
                  <span>Add Row</span>
                </button>

                <button
                  type="button"
                  disabled={rows.length === 0 || savingOfficial || isLockedSaved}
                  onClick={handleSaveDraft}
                  className="af-btn-glass inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Save size={13} />
                  <span>Save as Draft</span>
                </button>

                <button
                  type="button"
                  disabled={rows.length === 0 || savingOfficial || isLockedSaved}
                  onClick={handleVerifyAllCorrected}
                  className="af-btn-primary inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Check size={13} />
                  <span>Verify All Corrected</span>
                </button>

                <button
                  type="button"
                  disabled={rows.length === 0 || savingOfficial || isLockedSaved}
                  onClick={handleApproveAndImport}
                  className="af-btn-success inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg cursor-pointer font-medium disabled:opacity-50"
                >
                  <CheckCircle2 size={14} />
                  <span>
                    {isSandboxMode
                      ? 'Approve & View Analysis'
                      : status === 'Saved'
                      ? 'Re-Import Results'
                      : savingOfficial
                      ? 'Importing...'
                      : 'Approve & Import Results'}
                  </span>
                </button>
              </div>
            </div>

            {/* Marks Validation & Duplicate Summary Banner */}
            {rows.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 px-3 py-2 rounded-lg border border-[var(--af-border)] bg-white/5 text-xs tabular-nums">
                <span>
                  Active Rows: <strong>{validation.totalActive}</strong>
                </span>
                {mode === 'handwritten_attendance' && (
                  <>
                    <span style={{ color: 'var(--af-success)' }}>
                      Present: <strong>{validation.present}</strong>
                    </span>
                    <span style={{ color: 'var(--af-error)' }}>
                      Absent: <strong>{validation.absent}</strong>
                    </span>
                    <span style={{ color: 'var(--af-warning)' }}>
                      Late: <strong>{validation.late}</strong>
                    </span>
                    <span>
                      Rate: <strong>{validation.attendancePct}%</strong>
                    </span>
                  </>
                )}
                {validation.duplicateStudentRowIds.size > 0 && (
                  <span className="text-red-300 font-medium">
                    • {validation.duplicateStudentRowIds.size} duplicate admission/student
                  </span>
                )}
                {validation.outOfRangeRowIds.size > 0 && (
                  <span className="text-red-300 font-medium">
                    • {validation.outOfRangeRowIds.size} mark(s) out of range (0–{activeExamMax})
                  </span>
                )}
                {validation.missingMatchRowIds.size > 0 && (
                  <span className="text-amber-300 font-medium">
                    • {validation.missingMatchRowIds.size} unmatched student(s)
                  </span>
                )}
                {validation.blockersCount === 0 && (
                  <span className="text-emerald-300 font-medium flex items-center gap-1">
                    <CheckCircle2 size={13} /> All active rows validated
                  </span>
                )}
              </div>
            )}

            {/* Editable Table */}
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--af-border)] text-slate-400">
                  <tr>
                    <th className="py-2.5 px-2.5">No.</th>
                    <th className="py-2.5 px-2.5">Admission No.</th>
                    <th className="py-2.5 px-2.5">Student Name &amp; Match</th>
                    {mode === 'handwritten_attendance' && (
                      <>
                        <th className="py-2.5 px-2.5">Symbol</th>
                        <th className="py-2.5 px-2.5">Status</th>
                      </>
                    )}
                    {mode === 'handwritten_marks' && <th className="py-2.5 px-2.5">Marks</th>}
                    {mode === 'printed_marks' && (
                      <th className="py-2.5 px-2.5">
                        Subject Marks ({detectedCols.join(', ') || 'Subjects'})
                      </th>
                    )}
                    <th className="py-2.5 px-2.5">Confidence</th>
                    <th className="py-2.5 px-2.5 text-right">Verification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--af-border)]">
                  {rows.map((r) => {
                    const isSelected = r.id === selectedRowId;
                    const isRejected = r.verificationStatus === 'Rejected';
                    const isDup = validation.duplicateStudentRowIds.has(r.id);
                    const isOutOfRange = validation.outOfRangeRowIds.has(r.id);
                    const uncertain =
                      r.needsReview || !r.matchedStudentId || isDup || isOutOfRange;
                    const showSelector = !r.matchedStudentId || editingStudentRowId === r.id;
                    const matchBadge = matchStatusLabel(
                      isDup ? 'duplicate_admission' : r.matchStatus
                    );

                    return (
                      <tr
                        key={r.id}
                        onClick={() => setSelectedRowId(r.id)}
                        className={`cursor-pointer transition-colors align-top ${
                          isRejected
                            ? '!bg-red-500/10 opacity-50 line-through'
                            : isSelected
                            ? '!bg-sky-500/15'
                            : uncertain
                            ? '!bg-amber-500/10'
                            : ''
                        }`}
                      >
                        <td className="py-2.5 px-2.5 font-mono whitespace-nowrap">
                          {r.rowIndex}
                          {pages.length > 1 && r.pageNumber && (
                            <div className="text-[10px] text-slate-400">P{r.pageNumber}</div>
                          )}
                        </td>

                        <td className="py-2.5 px-2.5 space-y-1" onClick={(e) => e.stopPropagation()}>
                          <input
                            disabled={isLockedSaved}
                            value={r.extractedAdmissionNo}
                            placeholder="Missing"
                            onChange={(e) =>
                              updateRow(r.id, {
                                extractedAdmissionNo: e.target.value,
                                verificationStatus: 'Corrected',
                              })
                            }
                            className={`w-24 px-2 py-1 rounded border font-mono text-xs ${
                              isDup
                                ? 'border-red-400 bg-red-500/10'
                                : 'border-[var(--af-border)]'
                            }`}
                          />
                          {r.fieldConfidence?.admission && (
                            <div>
                              <span
                                className={`inline-block px-1.5 py-0.5 rounded border text-[10px] ${fieldConfidenceBadgeClass(
                                  r.fieldConfidence.admission
                                )}`}
                              >
                                {r.fieldConfidence.admission}
                              </span>
                            </div>
                          )}
                        </td>

                        <td className="py-2.5 px-2.5 space-y-1.5 min-w-[230px]">
                          <div className="flex items-center gap-1.5 flex-wrap" onClick={(e) => e.stopPropagation()}>
                            <input
                              disabled={isLockedSaved}
                              value={r.extractedName}
                              onChange={(e) =>
                                updateRow(r.id, {
                                  extractedName: e.target.value,
                                  verificationStatus: 'Corrected',
                                })
                              }
                              className="flex-1 min-w-[140px] px-2 py-1 rounded border border-[var(--af-border)] font-medium text-[var(--af-heading)]"
                            />
                            {r.fieldConfidence?.name && (
                              <span
                                className={`px-1.5 py-0.5 rounded border text-[10px] ${fieldConfidenceBadgeClass(
                                  r.fieldConfidence.name
                                )}`}
                              >
                                {r.fieldConfidence.name}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`px-1.5 py-0.5 rounded border text-[10px] ${matchBadge.cls}`}>
                              {matchBadge.label}
                            </span>
                          </div>

                          {r.matchedStudentId && !showSelector ? (
                            <div
                              className="flex items-center gap-2 text-[11px]"
                              style={{ color: 'var(--af-success)' }}
                            >
                              <span>
                                Matched: <strong>{r.matchedStudentName}</strong> (
                                {r.matchedAdmissionNumber})
                              </span>
                              {!isLockedSaved && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingStudentRowId(r.id);
                                  }}
                                  className="underline opacity-80 hover:opacity-100 cursor-pointer"
                                  style={{ color: 'var(--af-link)' }}
                                >
                                  Change
                                </button>
                              )}
                            </div>
                          ) : (
                            <div onClick={(e) => e.stopPropagation()}>
                              <select
                                disabled={isLockedSaved}
                                value={r.matchedStudentId || ''}
                                onChange={(e) => handleAssignStudent(r.id, e.target.value)}
                                className="w-full px-2 py-1 text-[11px] rounded border border-[var(--af-border)]"
                              >
                                <option value="">Confirm / Select Student...</option>
                                {(r.candidates || []).length > 0 && (
                                  <optgroup label="Possible Matches">
                                    {(r.candidates || []).map((c) => (
                                      <option key={`cand_${c.studentId}`} value={c.studentId}>
                                        {c.score}%: {c.fullName} ({c.admissionNumber})
                                      </option>
                                    ))}
                                  </optgroup>
                                )}
                                {classStudents.length > 0 && (
                                  <optgroup label={`Class ${selectedClass}`}>
                                    {classStudents.map((s) => (
                                      <option key={s.id} value={s.id}>
                                        {s.fullName} ({s.admissionNumber})
                                      </option>
                                    ))}
                                  </optgroup>
                                )}
                                {otherStudents.length > 0 && (
                                  <optgroup label="Other Classes">
                                    {otherStudents.map((s) => (
                                      <option key={s.id} value={s.id}>
                                        {s.fullName} ({s.admissionNumber} · {s.className})
                                      </option>
                                    ))}
                                  </optgroup>
                                )}
                              </select>
                            </div>
                          )}

                          {r.uncertaintyReason && (
                            <div className="text-[11px] text-amber-300">
                              ⚠ {r.uncertaintyReason}
                            </div>
                          )}
                        </td>

                        {mode === 'handwritten_attendance' && (
                          <>
                            <td className="py-2.5 px-2.5 font-mono">{r.rawSymbol || '—'}</td>
                            <td className="py-2.5 px-2.5" onClick={(e) => e.stopPropagation()}>
                              <select
                                disabled={isLockedSaved}
                                value={r.interpretedStatus || 'Unclear'}
                                onChange={(e) =>
                                  updateRow(r.id, {
                                    interpretedStatus: e.target
                                      .value as ExtractedScanRow['interpretedStatus'],
                                    verificationStatus: 'Corrected',
                                    needsReview: false,
                                  })
                                }
                                className="px-2 py-1 rounded border border-[var(--af-border)]"
                              >
                                <option value="Present">Present</option>
                                <option value="Absent">Absent</option>
                                <option value="Late">Late</option>
                                <option value="Excused">Excused</option>
                                <option value="Unclear">Unclear</option>
                              </select>
                            </td>
                          </>
                        )}

                        {mode === 'handwritten_marks' && (
                          <td className="py-2.5 px-2.5 space-y-1" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center gap-1.5">
                              <input
                                disabled={isLockedSaved || Boolean(r.isAbsent)}
                                type="number"
                                min={0}
                                max={activeExamMax}
                                value={
                                  r.isAbsent ||
                                  r.isBlank ||
                                  r.numericMark === null ||
                                  r.numericMark === undefined
                                    ? ''
                                    : r.numericMark
                                }
                                placeholder={r.isAbsent ? 'AB' : 'BLANK'}
                                onChange={(e) => {
                                  const val =
                                    e.target.value === '' ? null : Number(e.target.value);
                                  updateRow(r.id, {
                                    numericMark: val,
                                    isBlank: val === null,
                                    isAbsent: false,
                                    verificationStatus: 'Corrected',
                                    needsReview:
                                      val !== null && (val < 0 || val > activeExamMax),
                                  });
                                }}
                                className={`w-20 px-2 py-1 rounded border font-mono tabular-nums ${
                                  isOutOfRange
                                    ? 'border-red-400 bg-red-500/15'
                                    : 'border-[var(--af-border)]'
                                }`}
                              />
                              <button
                                type="button"
                                disabled={isLockedSaved}
                                onClick={() =>
                                  updateRow(r.id, {
                                    isAbsent: !r.isAbsent,
                                    isBlank: !r.isAbsent ? true : r.numericMark === null,
                                    numericMark: !r.isAbsent ? null : r.numericMark,
                                    rawMarkText: !r.isAbsent ? 'AB' : '',
                                    verificationStatus: 'Corrected',
                                    needsReview: false,
                                  })
                                }
                                title="Toggle Absent (AB)"
                                className={`px-1.5 py-1 rounded border text-[10px] font-mono cursor-pointer ${
                                  r.isAbsent
                                    ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                                    : 'border-[var(--af-border)] text-slate-400'
                                }`}
                              >
                                AB
                              </button>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                              <span className="text-slate-400">
                                raw: <code>{r.isAbsent ? 'AB' : r.rawMarkText || 'BLANK'}</code>
                              </span>
                              {r.crossedOutValues && (
                                <span className="text-orange-300">
                                  crossed: <s>{r.crossedOutValues}</s>
                                </span>
                              )}
                              {r.fieldConfidence?.marks && (
                                <span
                                  className={`px-1.5 py-0.5 rounded border ${fieldConfidenceBadgeClass(
                                    r.fieldConfidence.marks
                                  )}`}
                                >
                                  {r.fieldConfidence.marks}
                                </span>
                              )}
                            </div>
                          </td>
                        )}

                        {mode === 'printed_marks' && (
                          <td className="py-2.5 px-2.5" onClick={(e) => e.stopPropagation()}>
                            <div className="flex flex-wrap gap-2">
                              {(r.marksBySubject || []).map((m, idx) => (
                                <div
                                  key={`${r.id}_${m.subject}_${idx}`}
                                  className="flex items-center gap-1"
                                >
                                  <span className="text-[11px] text-slate-400">{m.subject}:</span>
                                  <input
                                    disabled={isLockedSaved}
                                    type="number"
                                    min={0}
                                    max={activeExamMax}
                                    value={
                                      m.isBlank ||
                                      m.numericMark === null ||
                                      m.numericMark === undefined
                                        ? ''
                                        : m.numericMark
                                    }
                                    placeholder="—"
                                    onChange={(e) => {
                                      const val =
                                        e.target.value === '' ? null : Number(e.target.value);
                                      const nextSubs = [...(r.marksBySubject || [])];
                                      nextSubs[idx] = {
                                        ...m,
                                        numericMark: val,
                                        isBlank: val === null,
                                        needsReview: false,
                                      };
                                      updateRow(r.id, {
                                        marksBySubject: nextSubs,
                                        verificationStatus: 'Corrected',
                                      });
                                    }}
                                    className="w-14 px-1.5 py-0.5 rounded border border-[var(--af-border)] font-mono tabular-nums"
                                  />
                                </div>
                              ))}
                            </div>
                          </td>
                        )}

                        <td className="py-2.5 px-2.5 font-mono tabular-nums whitespace-nowrap">
                          <span
                            style={{
                              color:
                                r.confidence >= 85
                                  ? 'var(--af-success)'
                                  : r.confidence >= 65
                                  ? 'var(--af-warning)'
                                  : 'var(--af-error)',
                            }}
                          >
                            {r.confidence}%
                          </span>
                          <div className="text-[10px] text-slate-400">{r.verificationStatus}</div>
                        </td>

                        <td
                          className="py-2.5 px-2.5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            disabled={isLockedSaved}
                            onClick={() =>
                              updateRow(
                                r.id,
                                { verificationStatus: 'Accepted', needsReview: false },
                                false
                              )
                            }
                            title="Accept row"
                            className={`p-1 rounded cursor-pointer disabled:opacity-40 ${
                              r.verificationStatus === 'Accepted'
                                ? 'opacity-100'
                                : 'opacity-65 hover:opacity-100'
                            }`}
                            style={
                              r.verificationStatus === 'Accepted'
                                ? { color: 'var(--af-success)' }
                                : undefined
                            }
                          >
                            <Check size={14} />
                          </button>
                          {activeVerifyPage?.mimeType !== 'application/pdf' && (
                            <button
                              type="button"
                              disabled={isLockedSaved || reprocessingRowId === r.id}
                              onClick={() => handleReprocessRow(r)}
                              title="Reprocess unclear row with Gemini"
                              className="p-1 rounded cursor-pointer opacity-70 hover:opacity-100 ml-0.5 disabled:opacity-40"
                            >
                              <RefreshCw
                                size={13}
                                className={reprocessingRowId === r.id ? 'animate-spin' : ''}
                              />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isLockedSaved}
                            onClick={() =>
                              updateRow(
                                r.id,
                                {
                                  verificationStatus:
                                    r.verificationStatus === 'Rejected' ? 'Pending' : 'Rejected',
                                },
                                false
                              )
                            }
                            title={r.verificationStatus === 'Rejected' ? 'Restore row' : 'Reject row'}
                            className={`p-1 rounded cursor-pointer ml-0.5 disabled:opacity-40 ${
                              r.verificationStatus === 'Rejected'
                                ? 'text-red-400 opacity-100'
                                : 'opacity-65 hover:opacity-100'
                            }`}
                          >
                            <X size={14} />
                          </button>
                          <button
                            type="button"
                            disabled={isLockedSaved}
                            onClick={() => handleRemoveRow(r.id)}
                            title="Delete row"
                            className="p-1 rounded cursor-pointer ml-0.5 opacity-60 hover:opacity-100 hover:text-red-400 disabled:opacity-40"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}

                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-16 text-center text-slate-400">
                        No extracted records yet. Go to <strong>1. Scanner &amp; Image Prep</strong>, upload a sheet (or load the Sandbox Sample), and click <strong>Extract with AI</strong>.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: COMPUTERIZED MARKSHEET & EXAMINATION ANALYSIS */}
      {subTab === 'analysis' && (
        <MarksheetAnalysisPanel
          rows={rows}
          mode={mode}
          schoolName={schoolSettings.schoolName}
          schoolSubtitle={schoolSettings.subtitle}
          logoDataUrl={schoolSettings.logoDataUrl}
          academicYear={academicYear}
          term={term}
          examTitle={activeExamTitle}
          grade={selectedGrade}
          className={selectedClass}
          subject={targetSubject}
          maxMarks={activeExamMax}
          teacherName={currentUser?.displayName || firebaseUser?.email || 'Teacher'}
          scanDate={new Date().toISOString().slice(0, 10)}
          scanJobId={scanId}
          workflowStatus={status}
          isSandbox={isSandboxMode}
          passMark={schoolSettings.passMark}
          gradingScale={schoolSettings.gradingScale}
          detectedSubjects={detectedCols}
          allExaminationResults={examinationResults}
          onBackToVerification={() => setSubTab('verify')}
        />
      )}

      {/* TAB 4: AUDIT HISTORY */}
      {subTab === 'history' && (
        <div className="af-card border border-[var(--af-border)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--af-border)] text-slate-400">
              <tr>
                <th className="py-3 px-4">Thumb</th>
                <th className="py-3 px-4">Document</th>
                <th className="py-3 px-4">Scope (Year · Term · Class · Subject)</th>
                <th className="py-3 px-4">Uploaded / Verified By</th>
                <th className="py-3 px-4">Records / Edits</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--af-border)]">
              {documentUploads.map((docItem) => (
                <tr key={docItem.id}>
                  <td className="py-2.5 px-4">
                    {docItem.processedPreviewThumbnail || docItem.previewThumbnail ? (
                      <img
                        src={docItem.processedPreviewThumbnail || docItem.previewThumbnail}
                        alt={docItem.documentName}
                        className="w-10 h-12 object-cover rounded border border-[var(--af-border)]"
                      />
                    ) : (
                      <div className="w-10 h-12 rounded border border-[var(--af-border)] flex items-center justify-center opacity-40">
                        <FileText size={16} />
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-[var(--af-heading)]">
                      {docItem.documentName}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {MODE_LABELS[docItem.mode]?.title}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div>
                      {docItem.academicYear || '2026'} · {docItem.term || 'Term'} ·{' '}
                      {docItem.className}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {docItem.subject || docItem.targetDateOrExam}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div>{docItem.uploadedBy}</div>
                    {docItem.approvedBy && (
                      <div className="text-[11px] text-emerald-300">
                        Approved: {docItem.approvedBy}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">
                    {docItem.totalRecords || 0} rows · {docItem.correctionsCount || 0} edits
                  </td>
                  <td className="py-3 px-4 font-medium">{docItem.status}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-3">
                    <button
                      type="button"
                      onClick={() => openDocumentFromHistory(docItem, 'verify')}
                      className="text-xs font-medium cursor-pointer"
                      style={{ color: 'var(--af-link)' }}
                    >
                      Open Review
                    </button>
                    {docItem.mode !== 'handwritten_attendance' && (
                      <button
                        type="button"
                        onClick={() => openDocumentFromHistory(docItem, 'analysis')}
                        className="text-xs font-medium cursor-pointer text-amber-300"
                      >
                        Marksheet &amp; Analysis
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {documentUploads.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No scanned documents stored yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
