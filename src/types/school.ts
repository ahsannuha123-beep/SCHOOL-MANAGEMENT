export const SCHOOL_ID = 'al-furkhan-galewela';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'ahsannuha123@gmail.com';

export type NavSectionId =
  | 'dashboard'
  | 'students'
  | 'teachers'
  | 'staff'
  | 'parents'
  | 'academics'
  | 'classes'
  | 'subjects'
  | 'attendance'
  | 'scanner'
  | 'examinations'
  | 'results'
  | 'timetable'
  | 'homework'
  | 'fees'
  | 'library'
  | 'achievements'
  | 'events'
  | 'transport'
  | 'documents'
  | 'notifications'
  | 'reports'
  | 'users'
  | 'settings';

export type UserRole =
  | 'Super Administrator'
  | 'Principal'
  | 'Vice Principal'
  | 'Section Head'
  | 'Teacher'
  | 'Accountant'
  | 'Librarian'
  | 'Administrative Staff';

export interface AppUser {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  status: 'Active' | 'Suspended' | 'Pending';
  assignedClasses?: string[];
  schoolId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface RolePermission {
  id: string;
  role: UserRole;
  modules: NavSectionId[];
  canApproveScans: boolean;
  canManageFinance: boolean;
  canManageUsers: boolean;
  schoolId: string;
  updatedAt?: string;
}

export interface GradingRule {
  grade: string;
  minMark: number;
  maxMark: number;
  remark: string;
}

export interface AttendanceSymbolRule {
  symbol: string;
  meaning: 'Present' | 'Absent' | 'Late' | 'Excused';
  description?: string;
}

export interface SchoolSettings {
  schoolId: string;
  schoolName: string;
  subtitle: string;
  address: string;
  telephone: string;
  email: string;
  website: string;
  principalName: string;
  schoolCode: string;
  activeAcademicYear: string;
  workingDays: string[];
  openingDate: string;
  logoDataUrl?: string;
  transportEnabled: boolean;
  passMark: number;
  gradingScale: GradingRule[];
  attendanceSymbols: AttendanceSymbolRule[];
  updatedAt?: string;
}

export interface ThemeColors {
  primary: string;
  secondary: string;
  accent: string;
  sidebarBg: string;
  sidebarText: string;
  activeNav: string;
  pageBg: string;
  cardBg: string;
  headingText: string;
  bodyText: string;
  borderColor: string;
  buttonColor: string;
  success: string;
  warning: string;
  error: string;
}

export interface ThemeSettings {
  schoolId: string;
  presetName: string;
  mode: 'light' | 'dark' | 'system';
  colors: ThemeColors;
  sidebarMode: 'expanded' | 'collapsed' | 'icon-only';
  sidebarStyle: 'solid' | 'tinted' | 'bordered';
  density: 'compact' | 'comfortable' | 'spacious';
  cardStyle: 'rounded' | 'square' | 'shadow' | 'minimal';
  borderRadius: number;
  fontHeading: string;
  fontBody: string;
  headingSize: 'sm' | 'md' | 'lg';
  bodySize: 'sm' | 'md' | 'lg';
  fontWeight: 'normal' | 'medium' | 'semibold';
  iconSize: 'sm' | 'md' | 'lg';
  iconStyle: 'thin' | 'regular' | 'bold';
  iconColor: string;
  navIcons: Record<string, string>;
  chartStyle: 'bar' | 'line' | 'minimal';
  updatedAt?: string;
}

export interface UserPreference {
  uid: string;
  widgetOrder: string[];
  hiddenWidgets: string[];
  updatedAt?: string;
}

export interface Student {
  id: string;
  schoolId: string;
  admissionNumber: string;
  fullName: string;
  nameWithInitials?: string;
  dateOfBirth?: string;
  gender: 'Male' | 'Female';
  address?: string;
  contactNumber?: string;
  email?: string;
  nationality?: string;
  admissionDate?: string;
  academicYear?: string;
  grade: string;
  className: string;
  section?: string;
  classTeacher?: string;
  previousSchool?: string;
  status: 'Active' | 'Archived' | 'Transferred' | 'Graduated';
  fatherName?: string;
  motherName?: string;
  guardianName?: string;
  guardianRelationship?: string;
  guardianPhone?: string;
  guardianEmail?: string;
  guardianAddress?: string;
  emergencyContact?: string;
  medicalNotes?: string;
  supportNotes?: string;
  photoUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Teacher {
  id: string;
  schoolId: string;
  employeeId: string;
  fullName: string;
  dateOfBirth?: string;
  gender?: 'Male' | 'Female';
  address?: string;
  contactNumber?: string;
  email?: string;
  qualifications?: string;
  specialization?: string;
  joiningDate?: string;
  status: 'Active' | 'On Leave' | 'Resigned' | 'Retired';
  assignedClasses?: string[];
  assignedSubjects?: string[];
  photoUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface StaffMember {
  id: string;
  schoolId: string;
  employeeId: string;
  fullName: string;
  designation: string;
  department?: string;
  contactNumber?: string;
  email?: string;
  joiningDate?: string;
  status: 'Active' | 'On Leave' | 'Resigned';
  createdAt?: string;
}

export interface ParentCommunication {
  id: string;
  date: string;
  channel: string;
  summary: string;
  loggedBy: string;
}

export interface ParentRecord {
  id: string;
  schoolId: string;
  fullName: string;
  relationship?: string;
  contactNumber: string;
  email?: string;
  address?: string;
  emergencyContact?: string;
  linkedStudentIds?: string[];
  communicationHistory?: ParentCommunication[];
  createdAt?: string;
}

export interface AcademicTerm {
  name: string;
  startDate: string;
  endDate: string;
}

export interface AcademicYear {
  id: string;
  schoolId: string;
  name: string;
  startDate: string;
  endDate: string;
  status: 'Active' | 'Upcoming' | 'Archived';
  terms?: AcademicTerm[];
  createdAt?: string;
}

export interface SchoolClass {
  id: string;
  schoolId: string;
  grade: string;
  className: string;
  section?: string;
  classTeacherId?: string;
  classTeacherName?: string;
  room?: string;
  capacity: number;
  academicYear?: string;
}

export interface Subject {
  id: string;
  schoolId: string;
  code: string;
  name: string;
  category: string;
  grades?: string[];
  assignedTeachers?: string[];
}

export interface StudentAttendance {
  id: string;
  schoolId: string;
  studentId: string;
  admissionNumber?: string;
  studentName?: string;
  grade?: string;
  className?: string;
  date: string;
  session: 'Morning' | 'Full Day' | 'Afternoon';
  status: 'Present' | 'Absent' | 'Late' | 'Excused';
  source?: 'Manual' | 'AI_Scanner';
  scanJobId?: string;
  markedBy?: string;
  correctionReason?: string;
  updatedAt?: string;
}

export interface EmployeeAttendance {
  id: string;
  schoolId: string;
  employeeId: string;
  employeeType: 'Teacher' | 'Staff';
  employeeName?: string;
  date: string;
  status: 'Present' | 'Absent' | 'Late' | 'Leave';
  markedBy?: string;
}

export interface Examination {
  id: string;
  schoolId: string;
  title: string;
  examType: string;
  academicYear?: string;
  term?: string;
  grade: string;
  className?: string;
  subjects?: string[];
  maxMarks: number;
  examDate?: string;
  status: 'Scheduled' | 'Marks Entry' | 'Published';
  aiSummary?: string;
  createdAt?: string;
}

export interface ExaminationResult {
  id: string;
  schoolId: string;
  examId: string;
  examTitle?: string;
  academicYear?: string;
  term?: string;
  studentId: string;
  admissionNumber?: string;
  studentName?: string;
  grade?: string;
  className?: string;
  subject: string;
  marksObtained: number;
  maxMarks: number;
  isAbsent?: boolean;
  gradeLetter?: string;
  remarks?: string;
  source?: 'Manual' | 'AI_Handwritten' | 'AI_Printed';
  scanJobId?: string;
  verifiedBy?: string;
  updatedAt?: string;
}

export type ScannerMode = 'handwritten_attendance' | 'handwritten_marks' | 'printed_marks';

export type ScanWorkflowStatus =
  | 'Uploaded'
  | 'Processing'
  | 'Extracted'
  | 'Needs Review'
  | 'Draft'
  | 'Verified'
  | 'Approved'
  | 'Saved'
  | 'Failed';

export type FieldConfidenceLevel = 'High' | 'Medium' | 'Low' | 'Unreadable';

export interface FieldConfidenceMap {
  admission: FieldConfidenceLevel;
  name: FieldConfidenceLevel;
  marks: FieldConfidenceLevel;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MatchCandidate {
  studentId: string;
  admissionNumber: string;
  fullName: string;
  className?: string;
  score: number;
}

export interface PrintedSubjectMark {
  subject: string;
  rawText: string;
  numericMark: number | null;
  isBlank: boolean;
  isAbsent?: boolean;
  confidence: number;
  needsReview: boolean;
}

export interface ExtractedScanRow {
  id: string;
  rowIndex: number;
  pageNumber?: number;
  extractedAdmissionNo: string;
  extractedName: string;
  rawSymbol?: string;
  interpretedStatus?: 'Present' | 'Absent' | 'Late' | 'Excused' | 'Unclear';
  extractedSubject?: string;
  rawMarkText?: string;
  numericMark?: number | null;
  isBlank?: boolean;
  isAbsent?: boolean;
  hasHandwrittenCorrection?: boolean;
  crossedOutValues?: string;
  marksBySubject?: PrintedSubjectMark[];
  confidence: number;
  fieldConfidence?: FieldConfidenceMap;
  needsReview: boolean;
  uncertaintyReason?: string;
  boundingBox?: BoundingBox | null;
  rowCropUrl?: string;
  matchStatus:
    | 'exact_admission'
    | 'exact_name'
    | 'similar_name'
    | 'duplicate_admission'
    | 'unmatched';
  matchedStudentId: string | null;
  matchedAdmissionNumber: string | null;
  matchedStudentName: string | null;
  candidates?: MatchCandidate[];
  verificationStatus: 'Pending' | 'Accepted' | 'Corrected' | 'Rejected';
}

export interface DocumentUpload {
  id: string;
  schoolId: string;
  documentName: string;
  mode: ScannerMode;
  academicYear?: string;
  term?: string;
  examId?: string;
  subject?: string;
  maxMarks?: number;
  grade?: string;
  className?: string;
  targetDateOrExam?: string;
  uploadedBy: string;
  uploadedByUid?: string;
  status: ScanWorkflowStatus;
  totalRecords?: number;
  correctionsCount?: number;
  extractedRows?: ExtractedScanRow[];
  previewThumbnail?: string;
  processedPreviewThumbnail?: string;
  layoutSummary?: string;
  draftSavedAt?: string;
  verifiedBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  createdAt?: string;
}

export interface TimetableSlot {
  id: string;
  schoolId: string;
  grade?: string;
  className: string;
  dayOfWeek: string;
  period: number;
  startTime?: string;
  endTime?: string;
  subject?: string;
  teacherId?: string;
  teacherName?: string;
  room?: string;
  isBreak?: boolean;
}

export interface HomeworkSubmission {
  studentId: string;
  studentName: string;
  submittedAt: string;
  status: 'Submitted' | 'Reviewed';
  feedback?: string;
  grade?: string;
}

export interface Homework {
  id: string;
  schoolId: string;
  title: string;
  grade?: string;
  className: string;
  subject: string;
  dueDate: string;
  instructions?: string;
  attachmentName?: string;
  teacherName?: string;
  submissions?: HomeworkSubmission[];
  createdAt?: string;
}

export interface FeeStructure {
  id: string;
  schoolId: string;
  category: string;
  grade: string;
  amountLkr: number;
  frequency?: string;
  dueDate?: string;
}

export interface StudentFee {
  id: string;
  schoolId: string;
  studentId: string;
  admissionNumber?: string;
  studentName?: string;
  className?: string;
  category: string;
  amountLkr: number;
  discountLkr?: number;
  paidLkr?: number;
  dueDate?: string;
  status: 'Unpaid' | 'Partial' | 'Paid' | 'Waived';
  createdAt?: string;
}

export interface Payment {
  id: string;
  schoolId: string;
  receiptNumber: string;
  studentFeeId?: string;
  studentId: string;
  admissionNumber?: string;
  studentName?: string;
  category?: string;
  amountLkr: number;
  method: 'Cash' | 'Bank Transfer' | 'Card' | 'Cheque';
  reference?: string;
  paidDate: string;
  collectedBy?: string;
  createdAt?: string;
}

export interface LibraryBook {
  id: string;
  schoolId: string;
  bookCode: string;
  isbn?: string;
  title: string;
  author: string;
  publisher?: string;
  category?: string;
  totalCopies: number;
  availableCopies: number;
}

export interface BookTransaction {
  id: string;
  schoolId: string;
  bookId: string;
  bookTitle?: string;
  borrowerId?: string;
  borrowerName: string;
  borrowDate: string;
  dueDate: string;
  returnDate?: string;
  status: 'Borrowed' | 'Returned' | 'Overdue';
}

export interface Achievement {
  id: string;
  schoolId: string;
  studentId?: string;
  studentName: string;
  className?: string;
  title: string;
  category: 'Academic' | 'Sports' | 'Arts' | 'Competitions' | 'Leadership' | 'Other';
  date: string;
  description?: string;
  imageUrl?: string;
}

export interface SchoolEvent {
  id: string;
  schoolId: string;
  title: string;
  category: 'School Event' | 'Examination' | 'Holiday' | 'Meeting' | 'Sports' | 'Announcement';
  date: string;
  endDate?: string;
  time?: string;
  location?: string;
  description?: string;
}

export interface TransportVehicle {
  id: string;
  schoolId: string;
  registrationNumber: string;
  vehicleModel?: string;
  capacity?: number;
  driverName: string;
  driverPhone: string;
  emergencyContact?: string;
  status?: 'Active' | 'Maintenance' | 'Inactive';
}

export interface TransportRoute {
  id: string;
  schoolId: string;
  routeName: string;
  vehicleId?: string;
  vehicleReg?: string;
  stops?: string[];
  assignedStudents?: string[];
}

export interface SchoolDocument {
  id: string;
  schoolId: string;
  title: string;
  category: 'Student' | 'Teacher' | 'Staff' | 'Certificate' | 'Admission' | 'School';
  relatedEntityName?: string;
  fileName: string;
  mimeType?: string;
  accessLevel: 'Admins Only' | 'Staff' | 'Teachers';
  fileDataUrl?: string;
  uploadedBy?: string;
  createdAt?: string;
}

export interface SchoolNotification {
  id: string;
  schoolId: string;
  title: string;
  category: 'Admissions' | 'Attendance' | 'Examinations' | 'Events' | 'Fee Reminders' | 'Announcements';
  message: string;
  isRead: boolean;
  createdBy?: string;
  createdAt?: string;
}

export interface AuditLog {
  id: string;
  schoolId: string;
  actorUid: string;
  actorName?: string;
  actorEmail?: string;
  action: string;
  module: string;
  targetId?: string;
  details?: string;
  timestamp: string;
}
