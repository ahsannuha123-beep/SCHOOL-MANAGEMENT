import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  AcademicYear,
  Achievement,
  AppUser,
  AuditLog,
  BookTransaction,
  BOOTSTRAPPED_ADMIN_EMAIL,
  DocumentUpload,
  EmployeeAttendance,
  Examination,
  ExaminationResult,
  FeeStructure,
  Homework,
  LibraryBook,
  NavSectionId,
  ParentRecord,
  Payment,
  RolePermission,
  SCHOOL_ID,
  SchoolClass,
  SchoolDocument,
  SchoolEvent,
  SchoolNotification,
  SchoolSettings,
  StaffMember,
  Student,
  StudentAttendance,
  StudentFee,
  Subject,
  Teacher,
  ThemeSettings,
  TimetableSlot,
  TransportRoute,
  TransportVehicle,
  UserPreference,
  UserRole,
} from '../types/school';
import {
  auth,
  db,
  getDocumentViaRest,
  googleProvider,
  handleFirestoreError,
  OperationType,
  querySchoolCollectionViaRest,
  saveDocumentViaRest,
} from '../lib/firebase';
import { applyThemeToDocument, DEFAULT_THEME_SETTINGS } from '../lib/themes';
import { sanitizeId } from '../lib/exportUtils';

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  schoolId: SCHOOL_ID,
  schoolName: 'AL-FURKHAN MUSLIM MAHA VIDYALAYA',
  subtitle: 'GALEWELA, SRI LANKA',
  address: 'Main Street, Galewela, Matale District, Sri Lanka',
  telephone: '+94 66 228 9412',
  email: 'office@alfurkhanmmv.lk',
  website: 'https://alfurkhanmmv.lk',
  principalName: 'M.S.M. Fazil (SLPS I)',
  schoolCode: 'CP-MT-GW-042',
  activeAcademicYear: '2026',
  workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
  openingDate: '2026-01-05',
  transportEnabled: true,
  passMark: 35,
  gradingScale: [
    { grade: 'A', minMark: 75, maxMark: 100, remark: 'Distinction' },
    { grade: 'B', minMark: 65, maxMark: 74, remark: 'Very Good' },
    { grade: 'C', minMark: 50, maxMark: 64, remark: 'Credit Pass' },
    { grade: 'S', minMark: 35, maxMark: 49, remark: 'Ordinary Pass' },
    { grade: 'W', minMark: 0, maxMark: 34, remark: 'Needs Support' },
  ],
  attendanceSymbols: [
    { symbol: 'P', meaning: 'Present', description: 'Standard letter P' },
    { symbol: 'A', meaning: 'Absent', description: 'Standard letter A' },
    { symbol: 'L', meaning: 'Late', description: 'Arrived after assembly' },
    { symbol: 'E', meaning: 'Excused', description: 'Approved leave note' },
    { symbol: '✓', meaning: 'Present', description: 'Handwritten tick mark' },
    { symbol: '✗', meaning: 'Absent', description: 'Handwritten cross mark' },
  ],
};

export const ALL_MODULES: NavSectionId[] = [
  'dashboard',
  'students',
  'teachers',
  'staff',
  'parents',
  'academics',
  'classes',
  'subjects',
  'attendance',
  'scanner',
  'examinations',
  'results',
  'timetable',
  'homework',
  'fees',
  'library',
  'achievements',
  'events',
  'transport',
  'documents',
  'notifications',
  'reports',
  'users',
  'settings',
];

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, NavSectionId[]> = {
  'Super Administrator': ALL_MODULES,
  Principal: ALL_MODULES,
  'Vice Principal': ALL_MODULES.filter((m) => m !== 'users'),
  'Section Head': [
    'dashboard', 'students', 'teachers', 'parents', 'academics', 'classes', 'subjects',
    'attendance', 'scanner', 'examinations', 'results', 'timetable', 'homework',
    'achievements', 'events', 'documents', 'notifications', 'reports', 'settings',
  ],
  Teacher: [
    'dashboard', 'students', 'parents', 'classes', 'subjects', 'attendance', 'scanner',
    'examinations', 'results', 'timetable', 'homework', 'achievements', 'events',
    'documents', 'notifications', 'reports', 'settings',
  ],
  Accountant: [
    'dashboard', 'students', 'parents', 'fees', 'reports', 'notifications', 'documents', 'settings',
  ],
  Librarian: [
    'dashboard', 'students', 'teachers', 'library', 'events', 'notifications', 'reports', 'settings',
  ],
  'Administrative Staff': [
    'dashboard', 'students', 'teachers', 'staff', 'parents', 'events', 'transport',
    'documents', 'notifications', 'reports', 'settings',
  ],
};

export const DEFAULT_WIDGET_ORDER = [
  'kpis',
  'students_by_grade',
  'gender_distribution',
  'monthly_attendance',
  'class_attendance',
  'exam_performance',
  'recent_admissions',
  'upcoming_events',
  'upcoming_exams',
  'recent_notifications',
];

export interface ToastMessage {
  id: string;
  text: string;
  type: 'success' | 'error' | 'info';
}

interface AppContextValue {
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  currentUser: AppUser | null;
  isBootstrappedAdmin: boolean;
  dataLoading: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  getIdToken: () => Promise<string>;
  schoolSettings: SchoolSettings;
  themeSettings: ThemeSettings;
  setLocalThemePreview: (theme: ThemeSettings) => void;
  userPreferences: UserPreference;
  rolePermissions: RolePermission[];
  users: AppUser[];
  academicYears: AcademicYear[];
  classes: SchoolClass[];
  subjects: Subject[];
  students: Student[];
  teachers: Teacher[];
  staff: StaffMember[];
  parents: ParentRecord[];
  studentAttendance: StudentAttendance[];
  employeeAttendance: EmployeeAttendance[];
  examinations: Examination[];
  examinationResults: ExaminationResult[];
  documentUploads: DocumentUpload[];
  timetables: TimetableSlot[];
  homework: Homework[];
  feeStructures: FeeStructure[];
  studentFees: StudentFee[];
  payments: Payment[];
  libraryBooks: LibraryBook[];
  bookTransactions: BookTransaction[];
  achievements: Achievement[];
  schoolEvents: SchoolEvent[];
  transportVehicles: TransportVehicle[];
  transportRoutes: TransportRoute[];
  documents: SchoolDocument[];
  notifications: SchoolNotification[];
  auditLogs: AuditLog[];
  canAccessModule: (moduleId: NavSectionId) => boolean;
  isAdminRole: boolean;
  saveRecord: (col: string, id: string, data: Record<string, unknown>) => Promise<void>;
  deleteRecord: (col: string, id: string) => Promise<void>;
  logAudit: (action: string, module: string, targetId?: string, details?: string) => Promise<void>;
  toasts: ToastMessage[];
  notify: (text: string, type?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [dataLoading, setDataLoading] = useState(false);

  const [schoolSettings, setSchoolSettings] = useState<SchoolSettings>(DEFAULT_SCHOOL_SETTINGS);
  const [themeSettings, setThemeSettings] = useState<ThemeSettings>(() => {
    try {
      const cached = localStorage.getItem('af_theme_settings_v4');
      if (cached) {
        return { ...DEFAULT_THEME_SETTINGS, ...JSON.parse(cached) } as ThemeSettings;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_THEME_SETTINGS;
  });
  const [userPreferences, setUserPreferences] = useState<UserPreference>({
    uid: '',
    widgetOrder: DEFAULT_WIDGET_ORDER,
    hiddenWidgets: [],
  });

  const [rolePermissions, setRolePermissions] = useState<RolePermission[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [parents, setParents] = useState<ParentRecord[]>([]);
  const [studentAttendance, setStudentAttendance] = useState<StudentAttendance[]>([]);
  const [employeeAttendance, setEmployeeAttendance] = useState<EmployeeAttendance[]>([]);
  const [examinations, setExaminations] = useState<Examination[]>([]);
  const [examinationResults, setExaminationResults] = useState<ExaminationResult[]>([]);
  const [documentUploads, setDocumentUploads] = useState<DocumentUpload[]>([]);
  const [timetables, setTimetables] = useState<TimetableSlot[]>([]);
  const [homework, setHomework] = useState<Homework[]>([]);
  const [feeStructures, setFeeStructures] = useState<FeeStructure[]>([]);
  const [studentFees, setStudentFees] = useState<StudentFee[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [libraryBooks, setLibraryBooks] = useState<LibraryBook[]>([]);
  const [bookTransactions, setBookTransactions] = useState<BookTransaction[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [schoolEvents, setSchoolEvents] = useState<SchoolEvent[]>([]);
  const [transportVehicles, setTransportVehicles] = useState<TransportVehicle[]>([]);
  const [transportRoutes, setTransportRoutes] = useState<TransportRoute[]>([]);
  const [documents, setDocuments] = useState<SchoolDocument[]>([]);
  const [notifications, setNotifications] = useState<SchoolNotification[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    applyThemeToDocument(themeSettings);
    try {
      localStorage.setItem('af_theme_settings_v4', JSON.stringify(themeSettings));
    } catch {
      // ignore storage quota
    }
  }, [themeSettings]);

  const setLocalThemePreview = useCallback((theme: ThemeSettings) => {
    setThemeSettings(theme);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setCurrentUser(null);
        setAuthReady(true);
        return;
      }

      const isAdminEmail =
        user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() && user.emailVerified;

      try {
        const userRef = doc(db, 'users', user.uid);
        let loadedProfile: (Omit<AppUser, 'id'> & { id?: string }) | null = null;
        let usedRestFallback = false;

        try {
          const snap = await getDoc(userRef);
          if (snap.exists()) {
            loadedProfile = snap.data() as Omit<AppUser, 'id'>;
          }
        } catch (sdkErr) {
          const msg = sdkErr instanceof Error ? sdkErr.message : String(sdkErr);
          if (/offline|unavailable|network/i.test(msg)) {
            const idToken = await user.getIdToken();
            loadedProfile = await getDocumentViaRest<Omit<AppUser, 'id'>>(
              `users/${user.uid}`,
              idToken
            );
            usedRestFallback = true;
          } else {
            throw sdkErr;
          }
        }

        const now = new Date().toISOString();

        if (!loadedProfile) {
          const newProfile: Omit<AppUser, 'id'> = {
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || user.email || 'School User',
            photoURL: user.photoURL || '',
            role: isAdminEmail ? 'Super Administrator' : 'Teacher',
            status: isAdminEmail ? 'Active' : 'Pending',
            assignedClasses: [],
            schoolId: SCHOOL_ID,
            createdAt: now,
            updatedAt: now,
          };
          if (usedRestFallback) {
            const idToken = await user.getIdToken();
            await saveDocumentViaRest(`users/${user.uid}`, idToken, newProfile as Record<string, unknown>);
          } else {
            await setDoc(userRef, newProfile);
          }
          setCurrentUser({ id: user.uid, ...newProfile });
        } else {
          if (
            isAdminEmail &&
            (loadedProfile.role !== 'Super Administrator' || loadedProfile.status !== 'Active')
          ) {
            const updated = {
              ...loadedProfile,
              role: 'Super Administrator' as const,
              status: 'Active' as const,
              updatedAt: now,
            };
            if (usedRestFallback) {
              const idToken = await user.getIdToken();
              await saveDocumentViaRest(`users/${user.uid}`, idToken, updated as Record<string, unknown>);
            } else {
              await setDoc(userRef, updated, { merge: true });
            }
            setCurrentUser({ id: user.uid, ...updated });
          } else {
            setCurrentUser({ id: user.uid, ...loadedProfile });
          }
        }
      } catch (err) {
        console.error('Error loading user profile:', err);
        if (isAdminEmail) {
          setCurrentUser({
            id: user.uid,
            uid: user.uid,
            email: user.email || BOOTSTRAPPED_ADMIN_EMAIL,
            displayName: user.displayName || 'Super Administrator',
            photoURL: user.photoURL || '',
            role: 'Super Administrator',
            status: 'Active',
            schoolId: SCHOOL_ID,
          });
        }
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  const isBootstrappedAdmin = Boolean(
    firebaseUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
      firebaseUser.emailVerified
  );

  const isActiveAccess = Boolean(
    firebaseUser && (isBootstrappedAdmin || currentUser?.status === 'Active')
  );

  // Attach real-time Firestore listeners only when authenticated & active
  useEffect(() => {
    if (!authReady || !firebaseUser || !isActiveAccess) {
      return;
    }
    setDataLoading(true);

    const unsubs: Array<() => void> = [];

    // Singletons via direct get/onSnapshot
    unsubs.push(
      onSnapshot(
        doc(db, 'school_settings', 'profile'),
        (snap) => {
          if (snap.exists()) {
            setSchoolSettings({ ...DEFAULT_SCHOOL_SETTINGS, ...(snap.data() as SchoolSettings) });
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'school_settings/profile')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'theme_settings', 'active'),
        (snap) => {
          if (snap.exists()) {
            const incoming = snap.data() as ThemeSettings;
            const isLegacyAlFurkhan =
              incoming.presetName === 'Al-Furkhan Official' &&
              incoming.colors?.pageBg?.toLowerCase() === '#f8f8f8';
            if (isLegacyAlFurkhan) {
              setThemeSettings((prev) => ({
                ...prev,
                ...incoming,
                mode: 'dark',
                borderRadius: 16,
                colors: DEFAULT_THEME_SETTINGS.colors,
              }));
            } else {
              setThemeSettings((prev) => ({ ...prev, ...incoming }));
            }
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'theme_settings/active')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'user_preferences', firebaseUser.uid),
        (snap) => {
          if (snap.exists()) {
            const pref = snap.data() as UserPreference;
            setUserPreferences({
              uid: firebaseUser.uid,
              widgetOrder: pref.widgetOrder?.length ? pref.widgetOrder : DEFAULT_WIDGET_ORDER,
              hiddenWidgets: pref.hiddenWidgets || [],
              updatedAt: pref.updatedAt,
            });
          } else {
            setUserPreferences({
              uid: firebaseUser.uid,
              widgetOrder: DEFAULT_WIDGET_ORDER,
              hiddenWidgets: [],
            });
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `user_preferences/${firebaseUser.uid}`)
      )
    );

    const timers: number[] = [];

    function subscribeCollection<T extends { id: string }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>
    ): void {
      let receivedFromSnapshot = false;
      const q = query(collection(db, colName), where('schoolId', '==', SCHOOL_ID));
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            receivedFromSnapshot = true;
            const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T);
            setter(items);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, colName)
        )
      );

      // If WebChannel hasn't delivered initial state after 3.5s, hydrate via Firestore REST
      const fallbackTimer = window.setTimeout(async () => {
        if (receivedFromSnapshot || !auth.currentUser) return;
        try {
          const idToken = await auth.currentUser.getIdToken();
          const restItems = await querySchoolCollectionViaRest<T>(colName, SCHOOL_ID, idToken);
          if (!receivedFromSnapshot && restItems.length > 0) {
            setter(restItems);
          }
        } catch {
          // ignore REST fallback errors; onSnapshot remains active
        }
      }, 3500);
      timers.push(fallbackTimer);
    }

    subscribeCollection<RolePermission>('roles', setRolePermissions);
    subscribeCollection<AcademicYear>('academic_years', setAcademicYears);
    subscribeCollection<SchoolClass>('classes', setClasses);
    subscribeCollection<Subject>('subjects', setSubjects);
    subscribeCollection<Student>('students', setStudents);
    subscribeCollection<Teacher>('teachers', setTeachers);
    subscribeCollection<StaffMember>('staff', setStaff);
    subscribeCollection<ParentRecord>('parents', setParents);
    subscribeCollection<StudentAttendance>('student_attendance', setStudentAttendance);
    subscribeCollection<EmployeeAttendance>('employee_attendance', setEmployeeAttendance);
    subscribeCollection<Examination>('examinations', setExaminations);
    subscribeCollection<ExaminationResult>('examination_results', setExaminationResults);
    subscribeCollection<DocumentUpload>('document_uploads', setDocumentUploads);
    subscribeCollection<TimetableSlot>('timetables', setTimetables);
    subscribeCollection<Homework>('homework', setHomework);
    subscribeCollection<FeeStructure>('fee_structures', setFeeStructures);
    subscribeCollection<StudentFee>('student_fees', setStudentFees);
    subscribeCollection<Payment>('payments', setPayments);
    subscribeCollection<LibraryBook>('library_books', setLibraryBooks);
    subscribeCollection<BookTransaction>('book_transactions', setBookTransactions);
    subscribeCollection<Achievement>('achievements', setAchievements);
    subscribeCollection<SchoolEvent>('school_events', setSchoolEvents);
    subscribeCollection<TransportVehicle>('transport_vehicles', setTransportVehicles);
    subscribeCollection<TransportRoute>('transport_routes', setTransportRoutes);
    subscribeCollection<SchoolDocument>('documents', setDocuments);
    subscribeCollection<SchoolNotification>('notifications', setNotifications);

    if (isBootstrappedAdmin) {
      subscribeCollection<AppUser>('users', setUsers);
      subscribeCollection<AuditLog>('audit_logs', setAuditLogs);
    } else if (currentUser) {
      setUsers([currentUser]);
    }

    setDataLoading(false);
    return () => {
      for (const u of unsubs) u();
      for (const t of timers) window.clearTimeout(t);
    };
  }, [authReady, firebaseUser, isActiveAccess, isBootstrappedAdmin]);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Signed in to Al-Furkhan School Management System', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      notify(msg, 'error');
    }
  }, [notify]);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    setCurrentUser(null);
    notify('Signed out safely', 'info');
  }, [notify]);

  const getIdToken = useCallback(async () => {
    if (!auth.currentUser) throw new Error('Not authenticated');
    return auth.currentUser.getIdToken();
  }, []);

  const saveRecord = useCallback(
    async (col: string, id: string, data: Record<string, unknown>) => {
      const stripUndefined = (val: unknown): unknown => {
        if (Array.isArray(val)) {
          return val.map(stripUndefined);
        }
        if (val && typeof val === 'object' && Object.getPrototypeOf(val) === Object.prototype) {
          const out: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
            if (v !== undefined) {
              out[k] = stripUndefined(v);
            }
          }
          return out;
        }
        return val;
      };
      const safeId = sanitizeId(id);
      const pathStr = `${col}/${safeId}`;
      const cleaned = stripUndefined(data) as Record<string, unknown>;
      try {
        await setDoc(doc(db, col, safeId), cleaned);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        if (/offline|unavailable|network/i.test(msg) && auth.currentUser) {
          try {
            const idToken = await auth.currentUser.getIdToken();
            await saveDocumentViaRest(pathStr, idToken, cleaned);
            return;
          } catch (restErr) {
            handleFirestoreError(restErr, OperationType.WRITE, pathStr);
          }
        }
        handleFirestoreError(error, OperationType.WRITE, pathStr);
      }
    },
    []
  );

  const deleteRecord = useCallback(async (col: string, id: string) => {
    const safeId = sanitizeId(id);
    const pathStr = `${col}/${safeId}`;
    try {
      await deleteDoc(doc(db, col, safeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, pathStr);
    }
  }, []);

  const logAudit = useCallback(
    async (action: string, module: string, targetId = '', details = '') => {
      if (!firebaseUser) return;
      const id = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const entry: Omit<AuditLog, 'id'> = {
        schoolId: SCHOOL_ID,
        actorUid: firebaseUser.uid,
        actorName: currentUser?.displayName || firebaseUser.displayName || 'User',
        actorEmail: firebaseUser.email || '',
        action: action.slice(0, 120),
        module: module.slice(0, 80),
        targetId: targetId.slice(0, 128),
        details: details.slice(0, 500),
        timestamp: new Date().toISOString(),
      };
      try {
        await setDoc(doc(db, 'audit_logs', id), entry);
      } catch (err) {
        console.warn('Audit log write skipped:', err);
      }
    },
    [firebaseUser, currentUser]
  );

  const isAdminRole = Boolean(
    isBootstrappedAdmin ||
      currentUser?.role === 'Super Administrator' ||
      currentUser?.role === 'Principal'
  );

  const canAccessModule = useCallback(
    (moduleId: NavSectionId): boolean => {
      if (isBootstrappedAdmin || currentUser?.role === 'Super Administrator') return true;
      if (moduleId === 'transport' && !schoolSettings.transportEnabled) return false;
      const role = currentUser?.role || 'Teacher';
      const custom = rolePermissions.find((r) => r.role === role);
      if (custom) {
        return custom.modules.includes(moduleId);
      }
      return DEFAULT_ROLE_PERMISSIONS[role]?.includes(moduleId) ?? false;
    },
    [isBootstrappedAdmin, currentUser, rolePermissions, schoolSettings.transportEnabled]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      authReady,
      firebaseUser,
      currentUser,
      isBootstrappedAdmin,
      dataLoading,
      signInWithGoogle,
      signOutUser,
      getIdToken,
      schoolSettings,
      themeSettings,
      setLocalThemePreview,
      userPreferences,
      rolePermissions,
      users,
      academicYears,
      classes,
      subjects,
      students,
      teachers,
      staff,
      parents,
      studentAttendance,
      employeeAttendance,
      examinations,
      examinationResults,
      documentUploads,
      timetables,
      homework,
      feeStructures,
      studentFees,
      payments,
      libraryBooks,
      bookTransactions,
      achievements,
      schoolEvents,
      transportVehicles,
      transportRoutes,
      documents,
      notifications,
      auditLogs,
      canAccessModule,
      isAdminRole,
      saveRecord,
      deleteRecord,
      logAudit,
      toasts,
      notify,
      dismissToast,
    }),
    [
      authReady,
      firebaseUser,
      currentUser,
      isBootstrappedAdmin,
      dataLoading,
      signInWithGoogle,
      signOutUser,
      getIdToken,
      schoolSettings,
      themeSettings,
      setLocalThemePreview,
      userPreferences,
      rolePermissions,
      users,
      academicYears,
      classes,
      subjects,
      students,
      teachers,
      staff,
      parents,
      studentAttendance,
      employeeAttendance,
      examinations,
      examinationResults,
      documentUploads,
      timetables,
      homework,
      feeStructures,
      studentFees,
      payments,
      libraryBooks,
      bookTransactions,
      achievements,
      schoolEvents,
      transportVehicles,
      transportRoutes,
      documents,
      notifications,
      auditLogs,
      canAccessModule,
      isAdminRole,
      saveRecord,
      deleteRecord,
      logAudit,
      toasts,
      notify,
      dismissToast,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
