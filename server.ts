import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);
const MAX_BASE64_LENGTH = 18 * 1024 * 1024; // ~13.5 MB binary

interface FirebaseConfigFile {
  apiKey?: string;
  projectId?: string;
}

function loadFirebaseConfig(): FirebaseConfigFile {
  const candidates = [
    path.resolve(__dirname, 'firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf8');
        return JSON.parse(raw) as FirebaseConfigFile;
      }
    } catch {
      // try next path
    }
  }
  return {};
}

const firebaseConfig = loadFirebaseConfig();

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const GEMINI_PRIMARY_MODEL = 'gemini-4-hydrogen';
const GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';

function isDailyQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /per\s*day|PerDay|GenerateRequestsPerDay|retryDelay"\s*:\s*"[0-9]{3,}s/i.test(msg);
}

function isQuotaOrRateLimitError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const msg = err instanceof Error ? err.message : String(err);
  return status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg);
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (isDailyQuotaError(err)) {
        throw err;
      }
      const status = (err as { status?: number })?.status;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        status === 429 ||
        status === 500 ||
        status === 502 ||
        status === 503 ||
        status === 504 ||
        /ECONNRESET|ETIMEDOUT|fetch failed|UNAVAILABLE|RESOURCE_EXHAUSTED/i.test(msg);

      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastErr;
}

async function generateWithModelFallback<T>(run: (model: string) => Promise<T>): Promise<T> {
  try {
    return await generateWithRetry(() => run(GEMINI_PRIMARY_MODEL));
  } catch (err) {
    if (isQuotaOrRateLimitError(err)) {
      console.warn(
        `Gemini primary model (${GEMINI_PRIMARY_MODEL}) rate/quota limited; falling back to ${GEMINI_FALLBACK_MODEL}.`
      );
      return await generateWithRetry(() => run(GEMINI_FALLBACK_MODEL), 2);
    }
    throw err;
  }
}

function parseJsonResponse<T>(rawText: string | undefined, fallback: T): T {
  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    throw new Error('Gemini returned an empty response. Please try a clearer image or PDF.');
  }
  // Strip optional markdown code fences if present
  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Attempt extracting outermost JSON object if extra text surrounded it
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        // fall through
      }
    }
    return fallback;
  }
}

function formatGeminiError(error: unknown): { status: number; message: string } {
  const errObj = error as { status?: number; message?: string };
  const rawMsg = error instanceof Error ? error.message : String(error);
  const status = typeof errObj?.status === 'number' ? errObj.status : 500;

  if (/GEMINI_API_KEY is not configured/i.test(rawMsg)) {
    return { status: 500, message: rawMsg };
  }
  if (status === 403 || /PERMISSION_DENIED|API_KEY_INVALID|API key not valid/i.test(rawMsg)) {
    return {
      status: 403,
      message: 'Gemini API key permission denied or invalid. Please verify your API key in Settings > Secrets.',
    };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(rawMsg)) {
    if (isDailyQuotaError(error)) {
      return {
        status: 429,
        message:
          'Gemini API daily free-tier quota reached. Please try again later or add a billing-enabled API key in Settings > Secrets.',
      };
    }
    return {
      status: 429,
      message:
        'Gemini API rate limit reached. Please wait a moment and try again, or check your quota in Settings > Secrets.',
    };
  }
  if (status === 404 || /NOT_FOUND/i.test(rawMsg)) {
    return {
      status: 502,
      message: 'Configured Gemini model was unavailable. Please retry or contact an administrator.',
    };
  }
  if (status === 400 || /INVALID_ARGUMENT/i.test(rawMsg)) {
    return {
      status: 400,
      message: 'The uploaded document could not be decoded by Gemini. Please upload a clearer JPG, PNG, WebP, or PDF.',
    };
  }

  // Extract clean inner message if SDK wrapped JSON in Error.message
  try {
    const first = rawMsg.indexOf('{');
    if (first !== -1) {
      const parsed = JSON.parse(rawMsg.slice(first)) as { error?: { message?: string } };
      if (parsed?.error?.message) {
        return { status: status >= 400 && status < 600 ? status : 500, message: parsed.error.message };
      }
    }
  } catch {
    // ignore
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMsg || 'Failed to process document with Gemini AI.',
  };
}

interface AuthedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface AuthedRequest extends Request {
  authedUser?: AuthedUser;
}

async function verifyFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Please sign in to process documents.' });
      return;
    }
    const idToken = authHeader.slice(7).trim();
    if (!idToken || idToken.length > 8192) {
      res.status(401).json({ error: 'Invalid authentication token.' });
      return;
    }
    if (!firebaseConfig.apiKey) {
      res.status(500).json({ error: 'Firebase configuration missing on server.' });
      return;
    }

    const verifyResp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!verifyResp.ok) {
      res.status(401).json({ error: 'Session expired or unauthorized. Please sign in again.' });
      return;
    }

    const payload = (await verifyResp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = payload.users?.[0];
    if (!user?.localId || !user?.email) {
      res.status(401).json({ error: 'Unable to verify school account.' });
      return;
    }

    req.authedUser = {
      uid: user.localId,
      email: user.email,
      emailVerified: Boolean(user.emailVerified),
    };
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    res.status(401).json({ error: 'Authentication check failed.' });
  }
}

interface RosterStudent {
  id: string;
  admissionNumber: string;
  fullName: string;
  nameWithInitials?: string;
  grade?: string;
  className?: string;
}

interface CandidateMatch {
  studentId: string;
  admissionNumber: string;
  fullName: string;
  className?: string;
  score: number;
}

export interface StudentMatchResult {
  matchStatus: 'exact_admission' | 'exact_name' | 'similar_name' | 'duplicate_admission' | 'unmatched';
  matchedStudentId: string | null;
  matchedAdmissionNumber: string | null;
  matchedStudentName: string | null;
  candidates: CandidateMatch[];
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeAdm(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '').trim();
}

function nameSimilarity(extracted: string, target: string): number {
  const normA = normalizeText(extracted);
  const normB = normalizeText(target);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const tokensA = normA.split(' ').filter(Boolean);
  const tokensB = normB.split(' ').filter(Boolean);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  let matched = 0;
  const usedB = new Set<number>();

  for (const ta of tokensA) {
    let bestTokenScore = 0;
    let bestIdx = -1;
    for (let i = 0; i < tokensB.length; i++) {
      if (usedB.has(i)) continue;
      const tb = tokensB[i];
      if (ta === tb) {
        bestTokenScore = 1;
        bestIdx = i;
        break;
      }
      if ((ta.length === 1 && tb.startsWith(ta)) || (tb.length === 1 && ta.startsWith(tb))) {
        if (0.75 > bestTokenScore) {
          bestTokenScore = 0.75;
          bestIdx = i;
        }
      } else if (ta.length >= 3 && tb.length >= 3 && (tb.startsWith(ta) || ta.startsWith(tb))) {
        if (0.85 > bestTokenScore) {
          bestTokenScore = 0.85;
          bestIdx = i;
        }
      }
    }
    if (bestIdx !== -1) {
      usedB.add(bestIdx);
      matched += bestTokenScore;
    }
  }

  return matched / Math.max(tokensA.length, tokensB.length);
}

function matchInSubset(
  extractedName: string,
  extractedAdmissionNo: string,
  subset: RosterStudent[]
): StudentMatchResult {
  const admNorm = normalizeAdm(extractedAdmissionNo || '');
  const nameNorm = normalizeText(extractedName || '');

  // Priority 1: Exact Admission Number
  if (admNorm.length > 0) {
    const byAdm = subset.filter((s) => normalizeAdm(s.admissionNumber) === admNorm);
    if (byAdm.length === 1) {
      return {
        matchStatus: 'exact_admission',
        matchedStudentId: byAdm[0].id,
        matchedAdmissionNumber: byAdm[0].admissionNumber,
        matchedStudentName: byAdm[0].fullName,
        candidates: [],
      };
    }
    if (byAdm.length > 1) {
      return {
        matchStatus: 'duplicate_admission',
        matchedStudentId: null,
        matchedAdmissionNumber: null,
        matchedStudentName: null,
        candidates: byAdm.slice(0, 5).map((s) => ({
          studentId: s.id,
          admissionNumber: s.admissionNumber,
          fullName: s.fullName,
          className: s.className,
          score: 100,
        })),
      };
    }
    // Check numeric-suffix match if prefix differs (e.g., "0124" vs "AF-2026-0124")
    const admDigits = admNorm.replace(/^0+/, '');
    if (admDigits.length >= 2) {
      const bySuffix = subset.filter((s) => {
        const targetNorm = normalizeAdm(s.admissionNumber);
        return targetNorm.endsWith(admNorm) || targetNorm.endsWith(admDigits);
      });
      if (bySuffix.length === 1) {
        return {
          matchStatus: 'exact_admission',
          matchedStudentId: bySuffix[0].id,
          matchedAdmissionNumber: bySuffix[0].admissionNumber,
          matchedStudentName: bySuffix[0].fullName,
          candidates: [],
        };
      }
      if (bySuffix.length > 1) {
        return {
          matchStatus: 'duplicate_admission',
          matchedStudentId: null,
          matchedAdmissionNumber: null,
          matchedStudentName: null,
          candidates: bySuffix.slice(0, 5).map((s) => ({
            studentId: s.id,
            admissionNumber: s.admissionNumber,
            fullName: s.fullName,
            className: s.className,
            score: 95,
          })),
        };
      }
    }
  }

  // Priority 2: Exact Full Name or Name with Initials (only if unique in subset)
  if (nameNorm.length > 0) {
    const byName = subset.filter(
      (s) =>
        normalizeText(s.fullName) === nameNorm ||
        (s.nameWithInitials ? normalizeText(s.nameWithInitials) === nameNorm : false)
    );
    if (byName.length === 1) {
      return {
        matchStatus: 'exact_name',
        matchedStudentId: byName[0].id,
        matchedAdmissionNumber: byName[0].admissionNumber,
        matchedStudentName: byName[0].fullName,
        candidates: [],
      };
    }
  }

  // Priority 3: Similar Name / Initials candidates (never auto-assign!)
  if (nameNorm.length > 0 || admNorm.length > 0) {
    const scored: CandidateMatch[] = subset
      .map((s) => {
        const scoreFull = nameSimilarity(extractedName, s.fullName);
        const scoreInit = s.nameWithInitials ? nameSimilarity(extractedName, s.nameWithInitials) : 0;
        const admMatch =
          admNorm.length >= 2 && normalizeAdm(s.admissionNumber).includes(admNorm) ? 0.55 : 0;
        return {
          studentId: s.id,
          admissionNumber: s.admissionNumber,
          fullName: s.fullName,
          className: s.className,
          score: Math.round(Math.max(scoreFull, scoreInit, admMatch) * 100),
        };
      })
      .filter((c) => c.score >= 35)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    if (scored.length > 0) {
      return {
        matchStatus: 'similar_name',
        matchedStudentId: null,
        matchedAdmissionNumber: null,
        matchedStudentName: null,
        candidates: scored,
      };
    }
  }

  return {
    matchStatus: 'unmatched',
    matchedStudentId: null,
    matchedAdmissionNumber: null,
    matchedStudentName: null,
    candidates: [],
  };
}

function matchStudentAgainstRoster(
  extractedName: string,
  extractedAdmissionNo: string,
  roster: RosterStudent[],
  targetClassName?: string
): StudentMatchResult {
  if (roster.length === 0) {
    return {
      matchStatus: 'unmatched',
      matchedStudentId: null,
      matchedAdmissionNumber: null,
      matchedStudentName: null,
      candidates: [],
    };
  }

  if (targetClassName) {
    const classSubset = roster.filter(
      (s) => (s.className || '').toLowerCase() === targetClassName.toLowerCase()
    );
    if (classSubset.length > 0) {
      const classMatch = matchInSubset(extractedName, extractedAdmissionNo, classSubset);
      if (
        classMatch.matchedStudentId ||
        classMatch.matchStatus === 'duplicate_admission' ||
        classMatch.candidates.length > 0
      ) {
        return classMatch;
      }
    }
  }

  return matchInSubset(extractedName, extractedAdmissionNo, roster);
}

interface SymbolRule {
  symbol: string;
  meaning: 'Present' | 'Absent' | 'Late' | 'Excused';
}

function formatRosterHint(roster: RosterStudent[], targetClassName?: string): string {
  if (!roster.length) return '';
  const classStudents = targetClassName
    ? roster.filter((s) => (s.className || '').toLowerCase() === targetClassName.toLowerCase())
    : [];
  const sample = (classStudents.length > 0 ? classStudents : roster).slice(0, 100);
  const lines = sample
    .map((s) => `${s.admissionNumber} | ${s.fullName}${s.nameWithInitials ? ` (${s.nameWithInitials})` : ''}`)
    .join('\n');
  return `\nReference Roster (ONLY for spelling/admission-number disambiguation — NEVER fabricate students not visibly present on the uploaded sheet):\n${lines}`;
}

function buildAttendancePrompt(
  symbolConfig: SymbolRule[],
  grade?: string,
  className?: string,
  rosterHint = ''
): string {
  const symbolLines = symbolConfig
    .map((s) => `- "${s.symbol}" means "${s.meaning}"`)
    .join('\n');

  return `You are an expert OCR and handwriting recognition assistant for Al-Furkhan Muslim Maha Vidyalaya (Galewela, Sri Lanka).
Analyze the uploaded handwritten school attendance register image/PDF carefully.

Target context: Grade "${grade || 'Not specified'}", Class "${className || 'Not specified'}".

School-configured attendance symbol mapping (DO NOT assume meanings outside this table):
${symbolLines}
${rosterHint}

Strict rules:
1. Extract every visible student row from top to bottom.
2. Read the exact Admission Number if present, Student Name as written, and the handwritten attendance mark/symbol.
3. Map the symbol ONLY according to the configured mapping above. Note that a handwritten tick (✓/✔) maps to the tick rule if configured, and a cross (✗/×/X) maps to the cross rule if configured. If a mark is ambiguous, crossed out, smudged, blank, or does not match any configured symbol, set interpretedStatus to "Unclear", needsReview to true, and explain why in uncertaintyReason.
4. Provide a confidence score from 0 to 100 for each row. Set needsReview=true whenever confidence < 85 or the handwriting is ambiguous.
5. Estimate a normalized boundingBox { x, y, width, height } on a 0-1000 coordinate scale (0=left/top, 1000=right/bottom) for each row so teachers can click a row and see it highlighted on the original scan.
6. Never fabricate students that are not visible on the document.`;
}

interface HandwrittenLayoutPassResult {
  layoutType?: string;
  separators?: string;
  detectedExamTitle?: string;
  detectedSubject?: string;
  detectedGrade?: string;
  detectedClass?: string;
  detectedAcademicYear?: string;
  detectedTerm?: string;
  detectedMaxMarks?: number;
  estimatedRowCount?: number;
  layoutNotes?: string;
}

function buildHandwrittenMarksPrompt(
  grade?: string,
  className?: string,
  subject?: string,
  maxMarks?: number,
  rosterHint = ''
): string {
  return `You are an expert Document Layout Analyzer and High-Precision Row-by-Row Handwriting Extraction Engine for Al-Furkhan Muslim Maha Vidyalaya (Galewela, Sri Lanka).

Target context hints: Grade "${grade || 'Detect from sheet'}", Class "${className || 'Detect from sheet'}", Subject "${subject || 'Detect from sheet'}", Maximum Marks "${maxMarks ?? 'Detect or 100'}".
${rosterHint}

STAGE 1 — LAYOUT & HEADER ANALYSIS (populate layoutAnalysis FIRST):
1. Identify header metadata: Class/Grade (e.g. "CLASS: 11 A"), Subject, Exam Title, Term (e.g. Term 1/2/3), Academic Year, and Maximum Marks.
2. Identify layout & separators: bordered table, ruled notebook lines, dash-separated rows ("5805 - Ashraf - 50"), pipe-separated ("5805 | Ashraf | 50"), or whitespace-aligned columns.
3. Estimate total visible student rows across all pages and note any crossed-out marks, circled final marks, or faint/skewed regions.

STAGE 2 — STRICT LINE-BY-LINE ROW EXTRACTION (populate records):
1. Read STRICTLY line-by-line from top to bottom (and page by page if multi-page PDF, setting pageNumber=1,2,...). NEVER merge two students, skip a row, or shift a mark up/down to an adjacent student.
2. Support all row formats: table columns, ruled lines, dashes ("5805 - Ashraf - 50"), pipes ("5805 | Ashraf | 50"), or spaced columns. Extract admission number (digits/alphanumeric), student name, and mark separately.
3. Pay extreme attention to similar handwritten digits: 1 vs 7 (including crossed 7), 3 vs 5 vs 8, 4 vs 9, 0 vs 6.
4. Crossed-out / overwritten / circled corrections:
   - If a number is crossed out and another number is written beside/above/circled, put the crossed-out number(s) in crossedOutValues, the final intended mark in rawMarkText & numericMark, set hasHandwrittenCorrection=true, and describe it in ambiguousDigitsNote.
   - If overwritten or unclear, set needsReview=true and fieldConfidence.marks="Low" (or "Medium").
5. Blank vs Absent ("AB" / "Absent"):
   - NEVER convert a blank cell, dash ("-" / "--"), or "AB" / "Absent" into zero (0)!
   - If explicitly marked "AB" / "Abs" / "Absent": set isAbsent=true, isBlank=true, omit numericMark, rawMarkText="AB".
   - If left empty or "-": set isAbsent=false, isBlank=true, omit numericMark, rawMarkText="".
6. Field-level confidence: Set fieldConfidence.admission, fieldConfidence.name, and fieldConfidence.marks each to one of "High", "Medium", "Low", or "Unreadable", plus overall numeric confidence (0-100).
7. Estimate normalized boundingBox { x, y, width, height } on a 0-1000 coordinate scale covering the entire student row horizontally so clicking a row crops and zooms straight to that handwritten line.
8. Never fabricate students that are not visibly written on the document.`;
}

function buildPrintedMarksPrompt(
  grade?: string,
  className?: string,
  maxMarks?: number,
  rosterHint = ''
): string {
  return `You are an expert tabular document OCR assistant for Al-Furkhan Muslim Maha Vidyalaya (Galewela, Sri Lanka).
Analyze the uploaded computer-printed examination marks sheet, register, or spreadsheet printout.

Target context: Grade "${grade || 'Not specified'}", Class "${className || 'Not specified'}", Default Max Marks "${maxMarks ?? 100}".
${rosterHint}

Strict rules:
1. Detect student rows and ONLY individual academic subject columns (e.g., Mathematics, Science, English, Islam, Tamil, History). DO NOT include summary columns such as "Total", "Grand Total", "Average", "Avg", "Percentage", "%", "Rank", "Position", or "Remarks" in detectedColumns or marksBySubject.
2. Maintain strict horizontal row alignment so every mark stays paired with the exact right student and exact right subject column.
3. NEVER convert blank cells, "-", or "AB" into 0. Use isBlank=true and omit numericMark for blank/missing/absent entries.
4. Flag any smudged, cut-off, or low-confidence print characters with needsReview=true and confidence < 85.
5. Return normalized boundingBox { x, y, width, height } (0-1000 scale) for each row.
6. Never fabricate students that are not visible on the document.`;
}

const SUMMARY_COLUMN_PATTERN = /^(total|grand\s*total|sum|average|avg|mean|percentage|percent|%|rank|position|place|grade|remarks?|comment|status)$/i;

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/ai/scan-document', verifyFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body as {
        mode?: string;
        fileBase64?: string;
        mimeType?: string;
        grade?: string;
        className?: string;
        subject?: string;
        maxMarks?: number;
        symbolConfig?: SymbolRule[];
        studentRoster?: RosterStudent[];
      };

      const mode = body.mode;
      if (mode !== 'handwritten_attendance' && mode !== 'handwritten_marks' && mode !== 'printed_marks') {
        res.status(400).json({ error: 'Invalid scanner mode specified.' });
        return;
      }

      if (!body.fileBase64 || typeof body.fileBase64 !== 'string') {
        res.status(400).json({ error: 'Document file data is required.' });
        return;
      }
      if (body.fileBase64.length > MAX_BASE64_LENGTH) {
        res.status(413).json({ error: 'Uploaded document exceeds the maximum allowed size of 13 MB.' });
        return;
      }

      const mimeType = (body.mimeType || '').toLowerCase();
      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        res.status(400).json({ error: 'Unsupported file format. Please upload JPG, PNG, WebP, or PDF.' });
        return;
      }

      const cleanBase64 = body.fileBase64.includes(',')
        ? body.fileBase64.split(',')[1]
        : body.fileBase64;
      if (!cleanBase64 || cleanBase64.length < 32) {
        res.status(400).json({ error: 'Uploaded document appears empty or corrupted.' });
        return;
      }
      const normalizedMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;

      const ai = getAiClient();
      const roster = Array.isArray(body.studentRoster) ? body.studentRoster.slice(0, 600) : [];
      const rosterHint = formatRosterHint(roster, body.className);

      const bboxSchema = {
        type: Type.OBJECT,
        properties: {
          x: { type: Type.NUMBER },
          y: { type: Type.NUMBER },
          width: { type: Type.NUMBER },
          height: { type: Type.NUMBER },
        },
      };

      if (mode === 'handwritten_attendance') {
        const symbols: SymbolRule[] =
          Array.isArray(body.symbolConfig) && body.symbolConfig.length > 0
            ? body.symbolConfig
            : [
                { symbol: 'P', meaning: 'Present' },
                { symbol: 'A', meaning: 'Absent' },
                { symbol: 'L', meaning: 'Late' },
                { symbol: 'E', meaning: 'Excused' },
                { symbol: '✓', meaning: 'Present' },
                { symbol: '✗', meaning: 'Absent' },
              ];

        const response = await generateWithModelFallback((model) =>
          ai.models.generateContent({
            model,
            contents: {
              parts: [
                { inlineData: { mimeType: normalizedMime, data: cleanBase64 } },
                { text: buildAttendancePrompt(symbols, body.grade, body.className, rosterHint) },
              ],
            },
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  detectedDate: { type: Type.STRING },
                  detectedGrade: { type: Type.STRING },
                  detectedClass: { type: Type.STRING },
                  pageNotes: { type: Type.STRING },
                  records: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        rowIndex: { type: Type.INTEGER },
                        extractedAdmissionNo: { type: Type.STRING },
                        extractedName: { type: Type.STRING },
                        rawSymbol: { type: Type.STRING },
                        interpretedStatus: { type: Type.STRING },
                        confidence: { type: Type.NUMBER },
                        needsReview: { type: Type.BOOLEAN },
                        uncertaintyReason: { type: Type.STRING },
                        boundingBox: bboxSchema,
                      },
                      required: ['rowIndex', 'extractedName', 'rawSymbol', 'interpretedStatus', 'confidence', 'needsReview'],
                    },
                  },
                },
                required: ['records'],
              },
            },
          })
        );

        const parsed = parseJsonResponse<{
          detectedDate?: string;
          detectedGrade?: string;
          detectedClass?: string;
          pageNotes?: string;
          records?: Array<{
            rowIndex: number;
            extractedAdmissionNo?: string;
            extractedName: string;
            rawSymbol: string;
            interpretedStatus: string;
            confidence: number;
            needsReview: boolean;
            uncertaintyReason?: string;
            boundingBox?: { x: number; y: number; width: number; height: number };
          }>;
        }>(response.text, { records: [] });

        const enriched = (parsed.records || []).map((rec, idx) => {
          const match = matchStudentAgainstRoster(
            rec.extractedName,
            rec.extractedAdmissionNo || '',
            roster,
            body.className
          );
          const validStatus = ['Present', 'Absent', 'Late', 'Excused', 'Unclear'].includes(rec.interpretedStatus)
            ? rec.interpretedStatus
            : 'Unclear';
          const needsReview =
            rec.needsReview ||
            rec.confidence < 85 ||
            validStatus === 'Unclear' ||
            match.matchStatus === 'similar_name' ||
            match.matchStatus === 'unmatched';
          return {
            id: `row_${idx + 1}`,
            rowIndex: rec.rowIndex ?? idx + 1,
            extractedAdmissionNo: rec.extractedAdmissionNo || '',
            extractedName: rec.extractedName || '',
            rawSymbol: rec.rawSymbol || '',
            interpretedStatus: validStatus,
            confidence: Math.max(0, Math.min(100, Math.round(rec.confidence || 0))),
            needsReview,
            uncertaintyReason: rec.uncertaintyReason || '',
            boundingBox: rec.boundingBox || null,
            verificationStatus: 'Pending',
            ...match,
          };
        });

        res.json({
          mode,
          metadata: {
            detectedDate: parsed.detectedDate || '',
            detectedGrade: parsed.detectedGrade || body.grade || '',
            detectedClass: parsed.detectedClass || body.className || '',
            pageNotes: parsed.pageNotes || '',
          },
          records: enriched,
        });
        return;
      }

      if (mode === 'handwritten_marks') {
        // Single unified two-stage call: Stage 1 layout analysis + Stage 2 row extraction
        const response = await generateWithModelFallback((model) =>
          ai.models.generateContent({
            model,
            contents: {
              parts: [
                { inlineData: { mimeType: normalizedMime, data: cleanBase64 } },
                {
                  text: buildHandwrittenMarksPrompt(
                    body.grade,
                    body.className,
                    body.subject,
                    body.maxMarks,
                    rosterHint
                  ),
                },
              ],
            },
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  layoutAnalysis: {
                    type: Type.OBJECT,
                    properties: {
                      layoutType: { type: Type.STRING },
                      separators: { type: Type.STRING },
                      detectedExamTitle: { type: Type.STRING },
                      detectedSubject: { type: Type.STRING },
                      detectedGrade: { type: Type.STRING },
                      detectedClass: { type: Type.STRING },
                      detectedAcademicYear: { type: Type.STRING },
                      detectedTerm: { type: Type.STRING },
                      detectedMaxMarks: { type: Type.NUMBER },
                      estimatedRowCount: { type: Type.INTEGER },
                      layoutNotes: { type: Type.STRING },
                    },
                  },
                  detectedExamTitle: { type: Type.STRING },
                  detectedSubject: { type: Type.STRING },
                  detectedGrade: { type: Type.STRING },
                  detectedClass: { type: Type.STRING },
                  detectedAcademicYear: { type: Type.STRING },
                  detectedTerm: { type: Type.STRING },
                  detectedMaxMarks: { type: Type.NUMBER },
                  pageNotes: { type: Type.STRING },
                  records: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        rowIndex: { type: Type.INTEGER },
                        pageNumber: { type: Type.INTEGER },
                        extractedAdmissionNo: { type: Type.STRING },
                        extractedName: { type: Type.STRING },
                        extractedSubject: { type: Type.STRING },
                        rawMarkText: { type: Type.STRING },
                        numericMark: { type: Type.NUMBER },
                        isBlank: { type: Type.BOOLEAN },
                        isAbsent: { type: Type.BOOLEAN },
                        hasHandwrittenCorrection: { type: Type.BOOLEAN },
                        crossedOutValues: { type: Type.STRING },
                        fieldConfidence: {
                          type: Type.OBJECT,
                          properties: {
                            admission: { type: Type.STRING },
                            name: { type: Type.STRING },
                            marks: { type: Type.STRING },
                          },
                        },
                        confidence: { type: Type.NUMBER },
                        needsReview: { type: Type.BOOLEAN },
                        ambiguousDigitsNote: { type: Type.STRING },
                        boundingBox: bboxSchema,
                      },
                      required: [
                        'rowIndex',
                        'extractedName',
                        'rawMarkText',
                        'isBlank',
                        'hasHandwrittenCorrection',
                        'confidence',
                        'needsReview',
                      ],
                    },
                  },
                },
                required: ['records'],
              },
            },
          })
        );

        const parsed = parseJsonResponse<{
          layoutAnalysis?: HandwrittenLayoutPassResult;
          detectedExamTitle?: string;
          detectedSubject?: string;
          detectedGrade?: string;
          detectedClass?: string;
          detectedAcademicYear?: string;
          detectedTerm?: string;
          detectedMaxMarks?: number;
          pageNotes?: string;
          records?: Array<{
            rowIndex: number;
            pageNumber?: number;
            extractedAdmissionNo?: string;
            extractedName: string;
            extractedSubject?: string;
            rawMarkText: string;
            numericMark?: number | null;
            isBlank: boolean;
            isAbsent?: boolean;
            hasHandwrittenCorrection: boolean;
            crossedOutValues?: string;
            fieldConfidence?: {
              admission?: string;
              name?: string;
              marks?: string;
            };
            confidence: number;
            needsReview: boolean;
            ambiguousDigitsNote?: string;
            boundingBox?: { x: number; y: number; width: number; height: number };
          }>;
        }>(response.text, { records: [] });

        const layoutPass: HandwrittenLayoutPassResult = parsed.layoutAnalysis || {};
        const effectiveClass = body.className || parsed.detectedClass || layoutPass.detectedClass;
        const effectiveMax = Number(body.maxMarks || parsed.detectedMaxMarks || layoutPass.detectedMaxMarks || 100);
        const normalizeFieldLevel = (lvl?: string, fallbackScore = 80): 'High' | 'Medium' | 'Low' | 'Unreadable' => {
          if (lvl === 'High' || lvl === 'Medium' || lvl === 'Low' || lvl === 'Unreadable') return lvl;
          if (fallbackScore >= 85) return 'High';
          if (fallbackScore >= 65) return 'Medium';
          if (fallbackScore >= 30) return 'Low';
          return 'Unreadable';
        };

        // Track duplicate admission numbers across extracted rows
        const admRowCounts = new Map<string, number>();
        for (const rec of parsed.records || []) {
          const admNorm = normalizeAdm(rec.extractedAdmissionNo || '');
          if (admNorm) admRowCounts.set(admNorm, (admRowCounts.get(admNorm) || 0) + 1);
        }

        const matchedStudentCounts = new Map<string, number>();
        const preEnriched = (parsed.records || []).map((rec, idx) => {
          const match = matchStudentAgainstRoster(
            rec.extractedName,
            rec.extractedAdmissionNo || '',
            roster,
            effectiveClass
          );
          if (match.matchedStudentId) {
            matchedStudentCounts.set(
              match.matchedStudentId,
              (matchedStudentCounts.get(match.matchedStudentId) || 0) + 1
            );
          }
          return { rec, idx, match };
        });

        const enriched = preEnriched.map(({ rec, idx, match }) => {
          const rawTrim = (rec.rawMarkText || '').trim();
          const isAbsent = Boolean(rec.isAbsent || /^(ab|abs|absent)$/i.test(rawTrim));
          const blankFromText =
            rawTrim === '' || /^(-+|ab|abs|absent|n\/a|nil)$/i.test(rawTrim);
          const isBlank = Boolean(rec.isBlank || blankFromText || isAbsent);
          const numericMark = isBlank
            ? null
            : typeof rec.numericMark === 'number' && !Number.isNaN(rec.numericMark)
            ? rec.numericMark
            : null;
          const outOfRange =
            numericMark !== null && (numericMark < 0 || numericMark > effectiveMax);

          const admNorm = normalizeAdm(rec.extractedAdmissionNo || '');
          const isDuplicateOnSheet =
            (admNorm.length > 0 && (admRowCounts.get(admNorm) || 0) > 1) ||
            (match.matchedStudentId ? (matchedStudentCounts.get(match.matchedStudentId) || 0) > 1 : false);

          const finalMatch: StudentMatchResult = isDuplicateOnSheet
            ? {
                matchStatus: 'duplicate_admission',
                matchedStudentId: null,
                matchedAdmissionNumber: null,
                matchedStudentName: null,
                candidates: match.matchedStudentId
                  ? [
                      {
                        studentId: match.matchedStudentId,
                        admissionNumber: match.matchedAdmissionNumber || '',
                        fullName: match.matchedStudentName || '',
                        score: 100,
                      },
                    ]
                  : match.candidates,
              }
            : match;

          const confScore = Math.max(0, Math.min(100, Math.round(rec.confidence || 0)));
          const fc = {
            admission: normalizeFieldLevel(
              rec.fieldConfidence?.admission,
              rec.extractedAdmissionNo ? confScore : 45
            ),
            name: normalizeFieldLevel(rec.fieldConfidence?.name, confScore),
            marks: normalizeFieldLevel(
              rec.fieldConfidence?.marks,
              rec.hasHandwrittenCorrection ? 55 : confScore
            ),
          };

          const hasLowField =
            fc.admission === 'Low' ||
            fc.admission === 'Unreadable' ||
            fc.name === 'Low' ||
            fc.name === 'Unreadable' ||
            fc.marks === 'Low' ||
            fc.marks === 'Unreadable';

          const needsReview =
            rec.needsReview ||
            rec.hasHandwrittenCorrection ||
            hasLowField ||
            outOfRange ||
            (!isBlank && numericMark === null) ||
            confScore < 85 ||
            finalMatch.matchStatus === 'similar_name' ||
            finalMatch.matchStatus === 'duplicate_admission' ||
            finalMatch.matchStatus === 'unmatched';

          const notes: string[] = [];
          if (rec.ambiguousDigitsNote) notes.push(rec.ambiguousDigitsNote);
          if (rec.crossedOutValues) notes.push(`Crossed-out: ${rec.crossedOutValues}`);
          if (rec.hasHandwrittenCorrection && !rec.ambiguousDigitsNote) {
            notes.push('Handwritten correction / overwrite detected');
          }
          if (outOfRange) notes.push(`Mark ${numericMark} exceeds max (${effectiveMax}) or is negative`);
          if (isDuplicateOnSheet) notes.push('Duplicate admission number / student on sheet');

          return {
            id: `row_${idx + 1}`,
            rowIndex: rec.rowIndex ?? idx + 1,
            pageNumber: rec.pageNumber ?? 1,
            extractedAdmissionNo: rec.extractedAdmissionNo || '',
            extractedName: rec.extractedName || '',
            extractedSubject:
              rec.extractedSubject ||
              parsed.detectedSubject ||
              layoutPass.detectedSubject ||
              body.subject ||
              '',
            rawMarkText: isAbsent ? 'AB' : rec.rawMarkText || '',
            numericMark,
            isBlank,
            isAbsent,
            hasHandwrittenCorrection: Boolean(rec.hasHandwrittenCorrection),
            crossedOutValues: rec.crossedOutValues || '',
            fieldConfidence: fc,
            confidence: confScore,
            needsReview,
            uncertaintyReason: notes.join(' · '),
            boundingBox: rec.boundingBox || null,
            verificationStatus: 'Pending',
            ...finalMatch,
          };
        });

        const layoutSummary = [
          layoutPass.layoutType ? `Layout: ${layoutPass.layoutType}` : '',
          layoutPass.separators ? `Separators: ${layoutPass.separators}` : '',
          layoutPass.estimatedRowCount ? `Est. rows: ${layoutPass.estimatedRowCount}` : '',
          layoutPass.layoutNotes || '',
        ]
          .filter(Boolean)
          .join(' | ');

        res.json({
          mode,
          metadata: {
            detectedExamTitle: parsed.detectedExamTitle || layoutPass.detectedExamTitle || '',
            detectedSubject:
              parsed.detectedSubject || layoutPass.detectedSubject || body.subject || '',
            detectedGrade: parsed.detectedGrade || layoutPass.detectedGrade || body.grade || '',
            detectedClass: parsed.detectedClass || layoutPass.detectedClass || body.className || '',
            detectedAcademicYear:
              parsed.detectedAcademicYear || layoutPass.detectedAcademicYear || '',
            detectedTerm: parsed.detectedTerm || layoutPass.detectedTerm || '',
            detectedMaxMarks:
              parsed.detectedMaxMarks || layoutPass.detectedMaxMarks || body.maxMarks || 100,
            layoutSummary,
            pageNotes: parsed.pageNotes || layoutPass.layoutNotes || '',
          },
          records: enriched,
        });
        return;
      }

      // Mode C: Computer-Printed Examination Marks
      const response = await generateWithModelFallback((model) =>
        ai.models.generateContent({
          model,
          contents: {
            parts: [
              { inlineData: { mimeType: normalizedMime, data: cleanBase64 } },
              { text: buildPrintedMarksPrompt(body.grade, body.className, body.maxMarks, rosterHint) },
            ],
          },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                detectedExamTitle: { type: Type.STRING },
                detectedGrade: { type: Type.STRING },
                detectedClass: { type: Type.STRING },
                detectedMaxMarks: { type: Type.NUMBER },
                detectedColumns: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                pageNotes: { type: Type.STRING },
                records: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      rowIndex: { type: Type.INTEGER },
                      extractedAdmissionNo: { type: Type.STRING },
                      extractedName: { type: Type.STRING },
                      marksBySubject: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            subject: { type: Type.STRING },
                            rawText: { type: Type.STRING },
                            numericMark: { type: Type.NUMBER },
                            isBlank: { type: Type.BOOLEAN },
                            confidence: { type: Type.NUMBER },
                            needsReview: { type: Type.BOOLEAN },
                          },
                          required: ['subject', 'rawText', 'isBlank', 'confidence', 'needsReview'],
                        },
                      },
                      confidence: { type: Type.NUMBER },
                      needsReview: { type: Type.BOOLEAN },
                      boundingBox: bboxSchema,
                    },
                    required: ['rowIndex', 'extractedName', 'marksBySubject', 'confidence', 'needsReview'],
                  },
                },
              },
              required: ['detectedColumns', 'records'],
            },
          },
        })
      );

      const parsed = parseJsonResponse<{
        detectedExamTitle?: string;
        detectedGrade?: string;
        detectedClass?: string;
        detectedMaxMarks?: number;
        detectedColumns?: string[];
        pageNotes?: string;
        records?: Array<{
          rowIndex: number;
          extractedAdmissionNo?: string;
          extractedName: string;
          marksBySubject: Array<{
            subject: string;
            rawText: string;
            numericMark?: number | null;
            isBlank: boolean;
            confidence: number;
            needsReview: boolean;
          }>;
          confidence: number;
          needsReview: boolean;
          boundingBox?: { x: number; y: number; width: number; height: number };
        }>;
      }>(response.text, { detectedColumns: [], records: [] });

      const cleanDetectedCols = (parsed.detectedColumns || []).filter(
        (col) => col && !SUMMARY_COLUMN_PATTERN.test(col.trim())
      );

      const enriched = (parsed.records || []).map((rec, idx) => {
        const match = matchStudentAgainstRoster(
          rec.extractedName,
          rec.extractedAdmissionNo || '',
          roster,
          body.className
        );
        const subjects = (rec.marksBySubject || [])
          .filter((m) => m.subject && !SUMMARY_COLUMN_PATTERN.test(m.subject.trim()))
          .map((m) => {
            const rawTrim = (m.rawText || '').trim();
            const blankFromText =
              rawTrim === '' || /^(-+|ab|abs|absent|n\/a|nil)$/i.test(rawTrim);
            const isBlank = Boolean(m.isBlank || blankFromText);
            const numericMark = isBlank
              ? null
              : typeof m.numericMark === 'number' && !Number.isNaN(m.numericMark)
              ? m.numericMark
              : null;
            return {
              subject: m.subject.trim(),
              rawText: m.rawText || '',
              numericMark,
              isBlank,
              confidence: Math.max(0, Math.min(100, Math.round(m.confidence || 0))),
              needsReview: Boolean(m.needsReview || (!isBlank && numericMark === null) || (m.confidence || 0) < 85),
            };
          });
        const anyMarkNeedsReview = subjects.some((s) => s.needsReview);
        return {
          id: `row_${idx + 1}`,
          rowIndex: rec.rowIndex ?? idx + 1,
          extractedAdmissionNo: rec.extractedAdmissionNo || '',
          extractedName: rec.extractedName || '',
          marksBySubject: subjects,
          confidence: Math.max(0, Math.min(100, Math.round(rec.confidence || 0))),
          needsReview:
            rec.needsReview ||
            anyMarkNeedsReview ||
            rec.confidence < 85 ||
            match.matchStatus === 'similar_name' ||
            match.matchStatus === 'unmatched',
          uncertaintyReason: anyMarkNeedsReview ? 'Check highlighted subject mark(s)' : '',
          boundingBox: rec.boundingBox || null,
          verificationStatus: 'Pending',
          ...match,
        };
      });

      const finalDetectedCols =
        cleanDetectedCols.length > 0
          ? cleanDetectedCols
          : Array.from(new Set(enriched.flatMap((r) => (r.marksBySubject || []).map((m) => m.subject))));

      res.json({
        mode,
        metadata: {
          detectedExamTitle: parsed.detectedExamTitle || '',
          detectedGrade: parsed.detectedGrade || body.grade || '',
          detectedClass: parsed.detectedClass || body.className || '',
          detectedMaxMarks: parsed.detectedMaxMarks || body.maxMarks || 100,
          detectedColumns: finalDetectedCols,
          pageNotes: parsed.pageNotes || '',
        },
        records: enriched,
      });
    } catch (error) {
      console.error('AI Document Scan error:', error);
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/reprocess-row', verifyFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body as {
        cropBase64?: string;
        mimeType?: string;
        grade?: string;
        className?: string;
        subject?: string;
        maxMarks?: number;
        currentAdmissionNo?: string;
        currentName?: string;
        currentRawMark?: string;
        studentRoster?: RosterStudent[];
      };

      if (!body.cropBase64 || typeof body.cropBase64 !== 'string') {
        res.status(400).json({ error: 'Cropped row image data is required.' });
        return;
      }
      const cleanBase64 = body.cropBase64.includes(',')
        ? body.cropBase64.split(',')[1]
        : body.cropBase64;
      const mimeType = (body.mimeType || 'image/jpeg').toLowerCase();
      const normalizedMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;
      if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
        res.status(400).json({ error: 'Unsupported cropped image mimeType.' });
        return;
      }

      const ai = getAiClient();
      const roster = Array.isArray(body.studentRoster) ? body.studentRoster.slice(0, 600) : [];
      const rosterHint = formatRosterHint(roster, body.className);
      const effectiveMax = Number(body.maxMarks || 100);

      const prompt = `You are re-reading a single cropped horizontal row from a handwritten examination marksheet for Al-Furkhan Muslim Maha Vidyalaya.
Previous low-confidence reading: Admission "${body.currentAdmissionNo || ''}", Name "${body.currentName || ''}", Raw Mark "${body.currentRawMark || ''}".
Context: Class "${body.className || ''}", Subject "${body.subject || ''}", Max Marks ${effectiveMax}.
${rosterHint}

Look closely at every ink stroke, crossed-out digit, overwritten stroke, or dash/AB.
- Distinguish 1 vs 7, 3 vs 5 vs 8, 4 vs 9, 0 vs 6 carefully.
- If a number was crossed out and another written beside/above it, record crossedOutValues and extract the intended final mark.
- Never convert blank, dash "-", or "AB" into 0. Set isAbsent=true for AB/Absent and isBlank=true for blank/absent.
- Provide fieldConfidence ("High"|"Medium"|"Low"|"Unreadable") for admission, name, and marks.`;

      const response = await generateWithModelFallback((model) =>
        ai.models.generateContent({
          model,
          contents: {
            parts: [
              { inlineData: { mimeType: normalizedMime, data: cleanBase64 } },
              { text: prompt },
            ],
          },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                extractedAdmissionNo: { type: Type.STRING },
                extractedName: { type: Type.STRING },
                rawMarkText: { type: Type.STRING },
                numericMark: { type: Type.NUMBER },
                isBlank: { type: Type.BOOLEAN },
                isAbsent: { type: Type.BOOLEAN },
                hasHandwrittenCorrection: { type: Type.BOOLEAN },
                crossedOutValues: { type: Type.STRING },
                fieldConfidence: {
                  type: Type.OBJECT,
                  properties: {
                    admission: { type: Type.STRING },
                    name: { type: Type.STRING },
                    marks: { type: Type.STRING },
                  },
                },
                confidence: { type: Type.NUMBER },
                needsReview: { type: Type.BOOLEAN },
                ambiguousDigitsNote: { type: Type.STRING },
              },
              required: ['extractedName', 'rawMarkText', 'isBlank', 'hasHandwrittenCorrection', 'confidence', 'needsReview'],
            },
          },
        })
      );

      const parsed = parseJsonResponse<{
        extractedAdmissionNo?: string;
        extractedName: string;
        rawMarkText: string;
        numericMark?: number | null;
        isBlank: boolean;
        isAbsent?: boolean;
        hasHandwrittenCorrection: boolean;
        crossedOutValues?: string;
        fieldConfidence?: { admission?: string; name?: string; marks?: string };
        confidence: number;
        needsReview: boolean;
        ambiguousDigitsNote?: string;
      }>(response.text, {
        extractedName: body.currentName || '',
        rawMarkText: body.currentRawMark || '',
        isBlank: true,
        hasHandwrittenCorrection: false,
        confidence: 50,
        needsReview: true,
      });

      const match = matchStudentAgainstRoster(
        parsed.extractedName,
        parsed.extractedAdmissionNo || '',
        roster,
        body.className
      );
      const rawTrim = (parsed.rawMarkText || '').trim();
      const isAbsent = Boolean(parsed.isAbsent || /^(ab|abs|absent)$/i.test(rawTrim));
      const blankFromText = rawTrim === '' || /^(-+|ab|abs|absent|n\/a|nil)$/i.test(rawTrim);
      const isBlank = Boolean(parsed.isBlank || blankFromText || isAbsent);
      const numericMark = isBlank
        ? null
        : typeof parsed.numericMark === 'number' && !Number.isNaN(parsed.numericMark)
        ? parsed.numericMark
        : null;
      const confScore = Math.max(0, Math.min(100, Math.round(parsed.confidence || 0)));

      const normLvl = (lvl?: string): 'High' | 'Medium' | 'Low' | 'Unreadable' =>
        lvl === 'High' || lvl === 'Medium' || lvl === 'Low' || lvl === 'Unreadable'
          ? lvl
          : confScore >= 85
          ? 'High'
          : confScore >= 65
          ? 'Medium'
          : 'Low';

      const notes: string[] = [];
      if (parsed.ambiguousDigitsNote) notes.push(parsed.ambiguousDigitsNote);
      if (parsed.crossedOutValues) notes.push(`Crossed-out: ${parsed.crossedOutValues}`);
      if (numericMark !== null && (numericMark < 0 || numericMark > effectiveMax)) {
        notes.push(`Mark ${numericMark} outside 0..${effectiveMax}`);
      }

      res.json({
        extractedAdmissionNo: parsed.extractedAdmissionNo || '',
        extractedName: parsed.extractedName || '',
        rawMarkText: isAbsent ? 'AB' : parsed.rawMarkText || '',
        numericMark,
        isBlank,
        isAbsent,
        hasHandwrittenCorrection: Boolean(parsed.hasHandwrittenCorrection),
        crossedOutValues: parsed.crossedOutValues || '',
        fieldConfidence: {
          admission: normLvl(parsed.fieldConfidence?.admission),
          name: normLvl(parsed.fieldConfidence?.name),
          marks: normLvl(parsed.fieldConfidence?.marks),
        },
        confidence: confScore,
        needsReview:
          parsed.needsReview ||
          parsed.hasHandwrittenCorrection ||
          confScore < 85 ||
          match.matchStatus === 'similar_name' ||
          match.matchStatus === 'duplicate_admission' ||
          match.matchStatus === 'unmatched',
        uncertaintyReason: notes.join(' · '),
        ...match,
      });
    } catch (error) {
      console.error('AI Row Reprocess error:', error);
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/analyze-results', verifyFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body as {
        examTitle?: string;
        grade?: string;
        className?: string;
        classAverage?: number;
        passRate?: number;
        totalStudents?: number;
        subjectSummaries?: Array<{ subject: string; average: number; highest: number; lowest: number; passRate: number }>;
        gradeDistribution?: Record<string, number>;
      };

      if (!body.examTitle || !Array.isArray(body.subjectSummaries) || body.subjectSummaries.length === 0) {
        res.status(400).json({ error: 'Verified examination summary metrics are required.' });
        return;
      }

      const ai = getAiClient();
      const prompt = `You are an academic assessment advisor for Al-Furkhan Muslim Maha Vidyalaya – Galewela, Sri Lanka.
Generate a balanced, constructive, professional analysis based strictly on these verified examination metrics (no student PII is included):
- Examination: ${body.examTitle}
- Grade / Class: ${body.grade || ''} ${body.className || ''}
- Students Assessed: ${body.totalStudents || 0}
- Overall Class Average: ${body.classAverage ?? 0}%
- Overall Pass Rate: ${body.passRate ?? 0}%
- Grade Distribution: ${JSON.stringify(body.gradeDistribution || {})}
- Subject Summaries: ${JSON.stringify(body.subjectSummaries)}

Write an objective, encouraging summary suitable for teachers and school leadership. Note that AI summaries are advisory only and must be reviewed by teachers before publishing.`;

      const response = await generateWithModelFallback((model) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                overallSummary: { type: Type.STRING },
                strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                improvementAreas: { type: Type.ARRAY, items: { type: Type.STRING } },
                teacherGuidanceNote: { type: Type.STRING },
              },
              required: ['overallSummary', 'strengths', 'improvementAreas', 'teacherGuidanceNote'],
            },
          },
        })
      );

      const parsed = parseJsonResponse(response.text, {
        overallSummary: '',
        strengths: [],
        improvementAreas: [],
        teacherGuidanceNote: '',
      });
      res.json(parsed);
    } catch (error) {
      console.error('AI Result Analysis error:', error);
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Al-Furkhan SMS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
