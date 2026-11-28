import { writeBatch, doc } from 'firebase/firestore';
import { db } from './firebase';
import { SCHOOL_ID } from '../types/school';
import { DEFAULT_SCHOOL_SETTINGS } from '../contexts/AppContext';

export async function seedSchoolDemonstrationData(actorName: string): Promise<void> {
  const batch = writeBatch(db);
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  // 1. School Settings
  batch.set(doc(db, 'school_settings', 'profile'), {
    ...DEFAULT_SCHOOL_SETTINGS,
    updatedAt: now,
  });

  // 2. Academic Years
  batch.set(doc(db, 'academic_years', 'ay_2026'), {
    schoolId: SCHOOL_ID,
    name: '2026',
    startDate: '2026-01-05',
    endDate: '2026-12-04',
    status: 'Active',
    terms: [
      { name: 'Term 1', startDate: '2026-01-05', endDate: '2026-04-08' },
      { name: 'Term 2', startDate: '2026-04-27', endDate: '2026-08-14' },
      { name: 'Term 3', startDate: '2026-09-07', endDate: '2026-12-04' },
    ],
    createdAt: now,
  });
  batch.set(doc(db, 'academic_years', 'ay_2025'), {
    schoolId: SCHOOL_ID,
    name: '2025',
    startDate: '2025-01-06',
    endDate: '2025-12-05',
    status: 'Archived',
    terms: [
      { name: 'Term 1', startDate: '2025-01-06', endDate: '2025-04-09' },
      { name: 'Term 2', startDate: '2025-04-28', endDate: '2025-08-15' },
      { name: 'Term 3', startDate: '2025-09-08', endDate: '2025-12-05' },
    ],
    createdAt: now,
  });

  // 3. Teachers
  const teachers = [
    { id: 't_1', employeeId: 'EMP-101', fullName: 'M.R.M. Rizan', gender: 'Male', email: 'rizan@alfurkhanmmv.lk', contactNumber: '077-4128890', qualifications: 'B.Sc. (Hons), PGDE', specialization: 'Mathematics', joiningDate: '2016-03-01', status: 'Active', assignedClasses: ['10-A', '11-A'], assignedSubjects: ['Mathematics'] },
    { id: 't_2', employeeId: 'EMP-102', fullName: 'F.N. Fathima Rizna', gender: 'Female', email: 'rizna@alfurkhanmmv.lk', contactNumber: '071-8834210', qualifications: 'B.A. (English), Dip. Ed', specialization: 'English Language', joiningDate: '2018-01-15', status: 'Active', assignedClasses: ['10-A', '10-B', '9-A'], assignedSubjects: ['English Language'] },
    { id: 't_3', employeeId: 'EMP-103', fullName: 'A.H.M. Nawaz', gender: 'Male', email: 'nawaz@alfurkhanmmv.lk', contactNumber: '076-2291104', qualifications: 'B.Sc. Bio Science', specialization: 'Science', joiningDate: '2019-06-10', status: 'Active', assignedClasses: ['10-A', '11-A'], assignedSubjects: ['Science'] },
    { id: 't_4', employeeId: 'EMP-104', fullName: 'M.I.F. Shabana', gender: 'Female', email: 'shabana@alfurkhanmmv.lk', contactNumber: '077-9901245', qualifications: 'B.A. Islamic Studies', specialization: 'Islam & Arabic', joiningDate: '2015-02-01', status: 'Active', assignedClasses: ['10-A', '10-B', '6-A'], assignedSubjects: ['Islam', 'Arabic'] },
    { id: 't_5', employeeId: 'EMP-105', fullName: 'K.M.M. Ashraff', gender: 'Male', email: 'ashraff@alfurkhanmmv.lk', contactNumber: '075-3310982', qualifications: 'BIT (UCSC), HNDIT', specialization: 'ICT', joiningDate: '2021-01-04', status: 'Active', assignedClasses: ['10-A', '11-A', '12-A'], assignedSubjects: ['ICT'] },
  ];
  for (const t of teachers) {
    batch.set(doc(db, 'teachers', t.id), { ...t, schoolId: SCHOOL_ID, createdAt: now, updatedAt: now });
  }

  // 4. Staff
  const staff = [
    { id: 'st_1', employeeId: 'STF-01', fullName: 'M.A.M. Siddeek', designation: 'Senior School Clerk', department: 'Administration', contactNumber: '077-3041122', email: 'siddeek@alfurkhanmmv.lk', joiningDate: '2014-05-01', status: 'Active' },
    { id: 'st_2', employeeId: 'STF-02', fullName: 'S.M.F. Nazeera', designation: 'Library Assistant', department: 'Library', contactNumber: '071-5528819', email: 'library@alfurkhanmmv.lk', joiningDate: '2019-09-01', status: 'Active' },
    { id: 'st_3', employeeId: 'STF-03', fullName: 'H.M. Jamaldeen', designation: 'Accounts Officer', department: 'Finance', contactNumber: '077-6120045', email: 'accounts@alfurkhanmmv.lk', joiningDate: '2017-02-15', status: 'Active' },
  ];
  for (const s of staff) {
    batch.set(doc(db, 'staff', s.id), { ...s, schoolId: SCHOOL_ID, createdAt: now });
  }

  // 5. Classes
  const classes = [
    { id: 'cls_6a', grade: 'Grade 6', className: '6-A', section: 'Junior Secondary', classTeacherId: 't_4', classTeacherName: 'M.I.F. Shabana', room: 'Block A - 102', capacity: 38, academicYear: '2026' },
    { id: 'cls_9a', grade: 'Grade 9', className: '9-A', section: 'Middle Secondary', classTeacherId: 't_2', classTeacherName: 'F.N. Fathima Rizna', room: 'Block B - 201', capacity: 40, academicYear: '2026' },
    { id: 'cls_10a', grade: 'Grade 10', className: '10-A', section: 'O/L Section', classTeacherId: 't_1', classTeacherName: 'M.R.M. Rizan', room: 'Block B - 204', capacity: 40, academicYear: '2026' },
    { id: 'cls_10b', grade: 'Grade 10', className: '10-B', section: 'O/L Section', classTeacherId: 't_2', classTeacherName: 'F.N. Fathima Rizna', room: 'Block B - 205', capacity: 38, academicYear: '2026' },
    { id: 'cls_11a', grade: 'Grade 11', className: '11-A', section: 'O/L Section', classTeacherId: 't_3', classTeacherName: 'A.H.M. Nawaz', room: 'Block C - 301', capacity: 36, academicYear: '2026' },
    { id: 'cls_12a', grade: 'Grade 12', className: '12-A', section: 'A/L Commerce & Tech', classTeacherId: 't_5', classTeacherName: 'K.M.M. Ashraff', room: 'Block D - 101', capacity: 32, academicYear: '2026' },
  ];
  for (const c of classes) {
    batch.set(doc(db, 'classes', c.id), { ...c, schoolId: SCHOOL_ID });
  }

  // 6. Subjects
  const subjects = [
    { id: 'sub_math', code: 'MTH-10', name: 'Mathematics', category: 'Core', grades: ['Grade 6', 'Grade 9', 'Grade 10', 'Grade 11'], assignedTeachers: ['M.R.M. Rizan'] },
    { id: 'sub_eng', code: 'ENG-10', name: 'English Language', category: 'Languages', grades: ['Grade 6', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'], assignedTeachers: ['F.N. Fathima Rizna'] },
    { id: 'sub_sci', code: 'SCI-10', name: 'Science', category: 'Science', grades: ['Grade 6', 'Grade 9', 'Grade 10', 'Grade 11'], assignedTeachers: ['A.H.M. Nawaz'] },
    { id: 'sub_isl', code: 'ISL-10', name: 'Islam', category: 'Religion', grades: ['Grade 6', 'Grade 9', 'Grade 10', 'Grade 11'], assignedTeachers: ['M.I.F. Shabana'] },
    { id: 'sub_ict', code: 'ICT-10', name: 'ICT', category: 'Technology', grades: ['Grade 10', 'Grade 11', 'Grade 12'], assignedTeachers: ['K.M.M. Ashraff'] },
    { id: 'sub_tam', code: 'TAM-10', name: 'Tamil Language', category: 'Languages', grades: ['Grade 6', 'Grade 9', 'Grade 10', 'Grade 11'], assignedTeachers: ['M.I.F. Shabana'] },
  ];
  for (const sub of subjects) {
    batch.set(doc(db, 'subjects', sub.id), { ...sub, schoolId: SCHOOL_ID });
  }

  // 7. Students
  const students = [
    { id: 'stu_1001', admissionNumber: 'AF-2021-001', fullName: 'Mohamed Ahamed Zaid', nameWithInitials: 'M.A. Zaid', dateOfBirth: '2011-03-14', gender: 'Male', grade: 'Grade 10', className: '10-A', section: 'O/L Section', classTeacher: 'M.R.M. Rizan', status: 'Active', guardianName: 'M.N. Ahamed', guardianRelationship: 'Father', guardianPhone: '077-1122334', address: '14 Kandy Road, Galewela', academicYear: '2026', admissionDate: '2021-01-12', nationality: 'Sri Lankan' },
    { id: 'stu_1002', admissionNumber: 'AF-2021-002', fullName: 'Fathima Aisha Niyas', nameWithInitials: 'F.A. Niyas', dateOfBirth: '2011-05-22', gender: 'Female', grade: 'Grade 10', className: '10-A', section: 'O/L Section', classTeacher: 'M.R.M. Rizan', status: 'Active', guardianName: 'A.M. Niyas', guardianRelationship: 'Father', guardianPhone: '077-2233445', address: '82 Mosque Lane, Galewela', academicYear: '2026', admissionDate: '2021-01-12', nationality: 'Sri Lankan' },
    { id: 'stu_1003', admissionNumber: 'AF-2021-003', fullName: 'Abdul Rahman Farhan', nameWithInitials: 'A.R. Farhan', dateOfBirth: '2011-08-09', gender: 'Male', grade: 'Grade 10', className: '10-A', section: 'O/L Section', classTeacher: 'M.R.M. Rizan', status: 'Active', guardianName: 'M.F. Farhan', guardianRelationship: 'Father', guardianPhone: '071-4455667', address: '21 Dambulla Road, Galewela', academicYear: '2026', admissionDate: '2021-01-14', nationality: 'Sri Lankan' },
    { id: 'stu_1004', admissionNumber: 'AF-2021-004', fullName: 'Zainab Mariyam Rauff', nameWithInitials: 'Z.M. Rauff', dateOfBirth: '2011-01-30', gender: 'Female', grade: 'Grade 10', className: '10-A', section: 'O/L Section', classTeacher: 'M.R.M. Rizan', status: 'Active', guardianName: 'M.R. Rauff', guardianRelationship: 'Father', guardianPhone: '076-5566778', address: '07 Kurunegala Road, Galewela', academicYear: '2026', admissionDate: '2021-01-15', nationality: 'Sri Lankan' },
    { id: 'stu_1005', admissionNumber: 'AF-2021-005', fullName: 'Ibrahim Hamza Cassim', nameWithInitials: 'I.H. Cassim', dateOfBirth: '2011-11-18', gender: 'Male', grade: 'Grade 10', className: '10-A', section: 'O/L Section', classTeacher: 'M.R.M. Rizan', status: 'Active', guardianName: 'M.H. Cassim', guardianRelationship: 'Father', guardianPhone: '077-6677889', address: '39 Palapatwela, Galewela', academicYear: '2026', admissionDate: '2021-01-16', nationality: 'Sri Lankan' },
    { id: 'stu_1006', admissionNumber: 'AF-2021-006', fullName: 'Hafsa Noorul Ameen', nameWithInitials: 'H.N. Ameen', dateOfBirth: '2011-07-04', gender: 'Female', grade: 'Grade 10', className: '10-A', section: 'O/L Section', classTeacher: 'M.R.M. Rizan', status: 'Active', guardianName: 'M.A. Ameen', guardianRelationship: 'Father', guardianPhone: '075-7788990', address: '54 Matale Road, Galewela', academicYear: '2026', admissionDate: '2021-01-18', nationality: 'Sri Lankan' },
    { id: 'stu_1007', admissionNumber: 'AF-2021-007', fullName: 'Yusuf Salman Harris', nameWithInitials: 'Y.S. Harris', dateOfBirth: '2011-04-12', gender: 'Male', grade: 'Grade 10', className: '10-B', section: 'O/L Section', classTeacher: 'F.N. Fathima Rizna', status: 'Active', guardianName: 'A.H. Harris', guardianRelationship: 'Father', guardianPhone: '077-8899001', address: '19 Madawala Ulpotha, Galewela', academicYear: '2026', admissionDate: '2021-02-01', nationality: 'Sri Lankan' },
    { id: 'stu_1008', admissionNumber: 'AF-2021-008', fullName: 'Amina Safiya Shareef', nameWithInitials: 'A.S. Shareef', dateOfBirth: '2011-09-25', gender: 'Female', grade: 'Grade 10', className: '10-B', section: 'O/L Section', classTeacher: 'F.N. Fathima Rizna', status: 'Active', guardianName: 'M.S. Shareef', guardianRelationship: 'Father', guardianPhone: '071-9900112', address: '42 Station Road, Galewela', academicYear: '2026', admissionDate: '2021-02-03', nationality: 'Sri Lankan' },
    { id: 'stu_1009', admissionNumber: 'AF-2020-014', fullName: 'Umar Farook Ismail', nameWithInitials: 'U.F. Ismail', dateOfBirth: '2010-06-11', gender: 'Male', grade: 'Grade 11', className: '11-A', section: 'O/L Section', classTeacher: 'A.H.M. Nawaz', status: 'Active', guardianName: 'M.I. Ismail', guardianRelationship: 'Father', guardianPhone: '077-3112244', address: '11 Galewela Town', academicYear: '2026', admissionDate: '2020-01-10', nationality: 'Sri Lankan' },
    { id: 'stu_1010', admissionNumber: 'AF-2020-015', fullName: 'Ruqaiya Fathima Azeez', nameWithInitials: 'R.F. Azeez', dateOfBirth: '2010-12-03', gender: 'Female', grade: 'Grade 11', className: '11-A', section: 'O/L Section', classTeacher: 'A.H.M. Nawaz', status: 'Active', guardianName: 'A. Azeez', guardianRelationship: 'Father', guardianPhone: '076-4112255', address: '28 Dewahuwa Road, Galewela', academicYear: '2026', admissionDate: '2020-01-11', nationality: 'Sri Lankan' },
    { id: 'stu_1011', admissionNumber: 'AF-2022-021', fullName: 'Bilal Mohamed Haniffa', nameWithInitials: 'B.M. Haniffa', dateOfBirth: '2012-02-19', gender: 'Male', grade: 'Grade 9', className: '9-A', section: 'Middle Secondary', classTeacher: 'F.N. Fathima Rizna', status: 'Active', guardianName: 'M. Haniffa', guardianRelationship: 'Father', guardianPhone: '077-5112266', address: '63 Yatigalpotta, Galewela', academicYear: '2026', admissionDate: '2022-01-17', nationality: 'Sri Lankan' },
    { id: 'stu_1012', admissionNumber: 'AF-2025-041', fullName: 'Sumaiya Fathima Latheef', nameWithInitials: 'S.F. Latheef', dateOfBirth: '2015-05-08', gender: 'Female', grade: 'Grade 6', className: '6-A', section: 'Junior Secondary', classTeacher: 'M.I.F. Shabana', status: 'Active', guardianName: 'M.L. Latheef', guardianRelationship: 'Father', guardianPhone: '071-6112277', address: '91 Main Street, Galewela', academicYear: '2026', admissionDate: '2025-01-08', nationality: 'Sri Lankan' },
  ];
  for (const st of students) {
    batch.set(doc(db, 'students', st.id), { ...st, schoolId: SCHOOL_ID, createdAt: now, updatedAt: now });
  }

  // 8. Parents
  const parents = [
    { id: 'par_1', fullName: 'M.N. Ahamed', relationship: 'Father', contactNumber: '077-1122334', email: 'ahamed.family@example.lk', address: '14 Kandy Road, Galewela', emergencyContact: '077-1122335', linkedStudentIds: ['stu_1001'], communicationHistory: [{ id: 'comm_1', date: today, channel: 'Phone Call', summary: 'Confirmed O/L Mathematics extra seminar schedule.', loggedBy: actorName }] },
    { id: 'par_2', fullName: 'A.M. Niyas', relationship: 'Father', contactNumber: '077-2233445', email: 'niyas.galewela@example.lk', address: '82 Mosque Lane, Galewela', emergencyContact: '077-2233449', linkedStudentIds: ['stu_1002'], communicationHistory: [] },
    { id: 'par_3', fullName: 'M.F. Farhan', relationship: 'Father', contactNumber: '071-4455667', address: '21 Dambulla Road, Galewela', emergencyContact: '071-4455668', linkedStudentIds: ['stu_1003'], communicationHistory: [] },
  ];
  for (const p of parents) {
    batch.set(doc(db, 'parents', p.id), { ...p, schoolId: SCHOOL_ID, createdAt: now });
  }

  // 9. Today's Attendance for 10-A
  const attStatuses = ['Present', 'Present', 'Present', 'Late', 'Present', 'Absent'] as const;
  students.slice(0, 6).forEach((s, idx) => {
    const docId = `${today}_Morning_${s.id}`;
    batch.set(doc(db, 'student_attendance', docId), {
      schoolId: SCHOOL_ID,
      studentId: s.id,
      admissionNumber: s.admissionNumber,
      studentName: s.fullName,
      grade: s.grade,
      className: s.className,
      date: today,
      session: 'Morning',
      status: attStatuses[idx],
      source: 'Manual',
      markedBy: actorName,
      updatedAt: now,
    });
  });

  // 10. Examinations & Results
  batch.set(doc(db, 'examinations', 'exam_term1_10a'), {
    schoolId: SCHOOL_ID,
    title: 'First Term Evaluation 2026',
    examType: 'Term Examination',
    academicYear: '2026',
    grade: 'Grade 10',
    className: '10-A',
    subjects: ['Mathematics', 'Science', 'English Language', 'Islam', 'ICT'],
    maxMarks: 100,
    examDate: '2026-03-20',
    status: 'Published',
    aiSummary: 'Grade 10-A demonstrated solid proficiency in Mathematics (avg 79%) and Islam (avg 84%). Targeted revision workshops are recommended in English Language comprehension for selected students.',
    createdAt: now,
  });

  const sampleMarks = [
    { stu: students[0], sub: 'Mathematics', mark: 86 },
    { stu: students[0], sub: 'Science', mark: 78 },
    { stu: students[0], sub: 'English Language', mark: 72 },
    { stu: students[1], sub: 'Mathematics', mark: 91 },
    { stu: students[1], sub: 'Science', mark: 88 },
    { stu: students[1], sub: 'English Language', mark: 82 },
    { stu: students[2], sub: 'Mathematics', mark: 68 },
    { stu: students[2], sub: 'Science', mark: 71 },
    { stu: students[2], sub: 'English Language', mark: 59 },
    { stu: students[3], sub: 'Mathematics', mark: 77 },
    { stu: students[3], sub: 'Science', mark: 75 },
    { stu: students[3], sub: 'English Language', mark: 84 },
    { stu: students[4], sub: 'Mathematics', mark: 64 },
    { stu: students[4], sub: 'Science', mark: 60 },
    { stu: students[4], sub: 'English Language', mark: 54 },
    { stu: students[5], sub: 'Mathematics', mark: 89 },
    { stu: students[5], sub: 'Science', mark: 81 },
    { stu: students[5], sub: 'English Language', mark: 76 },
  ];
  sampleMarks.forEach((m, idx) => {
    const gradeLetter = m.mark >= 75 ? 'A' : m.mark >= 65 ? 'B' : m.mark >= 50 ? 'C' : m.mark >= 35 ? 'S' : 'W';
    batch.set(doc(db, 'examination_results', `res_t1_${idx}`), {
      schoolId: SCHOOL_ID,
      examId: 'exam_term1_10a',
      examTitle: 'First Term Evaluation 2026',
      studentId: m.stu.id,
      admissionNumber: m.stu.admissionNumber,
      studentName: m.stu.fullName,
      grade: m.stu.grade,
      className: m.stu.className,
      subject: m.sub,
      marksObtained: m.mark,
      maxMarks: 100,
      gradeLetter,
      source: 'Manual',
      verifiedBy: actorName,
      updatedAt: now,
    });
  });

  // 11. Timetable Slots for 10-A
  const slots = [
    { id: 'tt_1', grade: 'Grade 10', className: '10-A', dayOfWeek: 'Monday', period: 1, startTime: '07:50', endTime: '08:30', subject: 'Mathematics', teacherId: 't_1', teacherName: 'M.R.M. Rizan', room: 'Block B - 204', isBreak: false },
    { id: 'tt_2', grade: 'Grade 10', className: '10-A', dayOfWeek: 'Monday', period: 2, startTime: '08:30', endTime: '09:10', subject: 'English Language', teacherId: 't_2', teacherName: 'F.N. Fathima Rizna', room: 'Block B - 204', isBreak: false },
    { id: 'tt_3', grade: 'Grade 10', className: '10-A', dayOfWeek: 'Monday', period: 3, startTime: '09:10', endTime: '09:50', subject: 'Science', teacherId: 't_3', teacherName: 'A.H.M. Nawaz', room: 'Science Lab 1', isBreak: false },
    { id: 'tt_4', grade: 'Grade 10', className: '10-A', dayOfWeek: 'Monday', period: 4, startTime: '09:50', endTime: '10:15', subject: 'Interval Break', isBreak: true },
    { id: 'tt_5', grade: 'Grade 10', className: '10-A', dayOfWeek: 'Tuesday', period: 1, startTime: '07:50', endTime: '08:30', subject: 'Islam', teacherId: 't_4', teacherName: 'M.I.F. Shabana', room: 'Block B - 204', isBreak: false },
    { id: 'tt_6', grade: 'Grade 10', className: '10-A', dayOfWeek: 'Wednesday', period: 1, startTime: '07:50', endTime: '08:30', subject: 'ICT', teacherId: 't_5', teacherName: 'K.M.M. Ashraff', room: 'Computer Lab', isBreak: false },
  ];
  for (const sl of slots) {
    batch.set(doc(db, 'timetables', sl.id), { ...sl, schoolId: SCHOOL_ID });
  }

  // 12. Homework
  batch.set(doc(db, 'homework', 'hw_1'), {
    schoolId: SCHOOL_ID,
    title: 'Quadratic Equations Practice Sheet 04',
    grade: 'Grade 10',
    className: '10-A',
    subject: 'Mathematics',
    dueDate: '2026-12-03',
    instructions: 'Complete exercises 4.2 questions 1 to 10 in your exercise book and show all factorization steps.',
    teacherName: 'M.R.M. Rizan',
    submissions: [
      { studentId: 'stu_1001', studentName: 'Mohamed Ahamed Zaid', submittedAt: today, status: 'Reviewed', grade: 'A', feedback: 'Clear working shown.' },
      { studentId: 'stu_1002', studentName: 'Fathima Aisha Niyas', submittedAt: today, status: 'Submitted' },
    ],
    createdAt: now,
  });

  // 13. Fees (LKR)
  batch.set(doc(db, 'fee_structures', 'fs_fac_10'), {
    schoolId: SCHOOL_ID,
    category: 'Facilities & Development Fee',
    grade: 'Grade 10',
    amountLkr: 2500,
    frequency: 'Annual',
    dueDate: '2026-03-31',
  });
  batch.set(doc(db, 'fee_structures', 'fs_lab_10'), {
    schoolId: SCHOOL_ID,
    category: 'ICT & Science Lab Levy',
    grade: 'Grade 10',
    amountLkr: 1500,
    frequency: 'Termly',
    dueDate: '2026-04-15',
  });

  batch.set(doc(db, 'student_fees', 'sf_1'), {
    schoolId: SCHOOL_ID,
    studentId: 'stu_1001',
    admissionNumber: 'AF-2021-001',
    studentName: 'Mohamed Ahamed Zaid',
    className: '10-A',
    category: 'Facilities & Development Fee',
    amountLkr: 2500,
    discountLkr: 0,
    paidLkr: 2500,
    dueDate: '2026-03-31',
    status: 'Paid',
    createdAt: now,
  });
  batch.set(doc(db, 'student_fees', 'sf_2'), {
    schoolId: SCHOOL_ID,
    studentId: 'stu_1002',
    admissionNumber: 'AF-2021-002',
    studentName: 'Fathima Aisha Niyas',
    className: '10-A',
    category: 'Facilities & Development Fee',
    amountLkr: 2500,
    discountLkr: 0,
    paidLkr: 1000,
    dueDate: '2026-03-31',
    status: 'Partial',
    createdAt: now,
  });
  batch.set(doc(db, 'student_fees', 'sf_3'), {
    schoolId: SCHOOL_ID,
    studentId: 'stu_1003',
    admissionNumber: 'AF-2021-003',
    studentName: 'Abdul Rahman Farhan',
    className: '10-A',
    category: 'ICT & Science Lab Levy',
    amountLkr: 1500,
    discountLkr: 0,
    paidLkr: 0,
    dueDate: '2026-04-15',
    status: 'Unpaid',
    createdAt: now,
  });

  batch.set(doc(db, 'payments', 'pay_1'), {
    schoolId: SCHOOL_ID,
    receiptNumber: 'AF-RCP-2026-0001',
    studentFeeId: 'sf_1',
    studentId: 'stu_1001',
    admissionNumber: 'AF-2021-001',
    studentName: 'Mohamed Ahamed Zaid',
    category: 'Facilities & Development Fee',
    amountLkr: 2500,
    method: 'Cash',
    reference: 'Counter Receipt',
    paidDate: today,
    collectedBy: actorName,
    createdAt: now,
  });

  // 14. Library Books
  batch.set(doc(db, 'library_books', 'bk_1'), {
    schoolId: SCHOOL_ID,
    bookCode: 'LIB-SCI-014',
    isbn: '978-955-0012-44-2',
    title: 'G.C.E. O/L Integrated Science Companion',
    author: 'Dr. S. Wijeratne',
    publisher: 'Educational Publications Dept.',
    category: 'Science',
    totalCopies: 15,
    availableCopies: 14,
  });
  batch.set(doc(db, 'library_books', 'bk_2'), {
    schoolId: SCHOOL_ID,
    bookCode: 'LIB-MTH-009',
    isbn: '978-955-0088-11-9',
    title: 'Mastering Secondary Mathematics',
    author: 'Prof. A.M. Cassim',
    publisher: 'Colombo Academic Press',
    category: 'Mathematics',
    totalCopies: 12,
    availableCopies: 12,
  });

  batch.set(doc(db, 'book_transactions', 'btx_1'), {
    schoolId: SCHOOL_ID,
    bookId: 'bk_1',
    bookTitle: 'G.C.E. O/L Integrated Science Companion',
    borrowerId: 'stu_1001',
    borrowerName: 'Mohamed Ahamed Zaid (AF-2021-001)',
    borrowDate: '2026-11-10',
    dueDate: '2026-11-24',
    status: 'Overdue',
  });

  // 15. Achievements
  batch.set(doc(db, 'achievements', 'ach_1'), {
    schoolId: SCHOOL_ID,
    studentId: 'stu_1002',
    studentName: 'Fathima Aisha Niyas',
    className: '10-A',
    title: 'Matale Zonal Science Olympiad – 1st Place',
    category: 'Academic',
    date: '2026-10-18',
    description: 'Awarded Gold Medal in the Matale District Secondary Science Olympiad held in Dambulla.',
  });
  batch.set(doc(db, 'achievements', 'ach_2'), {
    schoolId: SCHOOL_ID,
    studentId: 'stu_1009',
    studentName: 'Umar Farook Ismail',
    className: '11-A',
    title: 'Central Province Under-17 Cricket Championship',
    category: 'Sports',
    date: '2026-09-29',
    description: 'Captained Al-Furkhan MMV Under-17 team to Zonal Semi-Finals.',
  });

  // 16. Events
  batch.set(doc(db, 'school_events', 'evt_1'), {
    schoolId: SCHOOL_ID,
    title: 'Annual Prize Giving & Academic Excellence Ceremony',
    category: 'School Event',
    date: '2026-12-03',
    time: '09:00 AM',
    location: 'Al-Furkhan Main Auditorium',
    description: 'Annual awards ceremony honoring top academic and co-curricular achievers.',
  });
  batch.set(doc(db, 'school_events', 'evt_2'), {
    schoolId: SCHOOL_ID,
    title: 'Third Term Final Examination Begins',
    category: 'Examination',
    date: '2026-11-30',
    time: '08:00 AM',
    location: 'All Examination Halls',
    description: 'Grades 6–13 Third Term evaluation schedule.',
  });

  // 17. Transport
  batch.set(doc(db, 'transport_vehicles', 'veh_1'), {
    schoolId: SCHOOL_ID,
    registrationNumber: 'CP-ND-4582',
    vehicleModel: 'Rosa School Coach (32-Seater)',
    capacity: 32,
    driverName: 'A.B.M. Razik',
    driverPhone: '077-8123456',
    emergencyContact: '077-8123457',
    status: 'Active',
  });
  batch.set(doc(db, 'transport_routes', 'rte_1'), {
    schoolId: SCHOOL_ID,
    routeName: 'Dambulla – Galewela Morning Route',
    vehicleId: 'veh_1',
    vehicleReg: 'CP-ND-4582',
    stops: ['Dambulla Clock Tower', 'Pahalawewa', 'Makulugaswewa', 'Al-Furkhan MMV Gate'],
    assignedStudents: ['Mohamed Ahamed Zaid', 'Abdul Rahman Farhan'],
  });

  // 18. Notifications
  batch.set(doc(db, 'notifications', 'not_1'), {
    schoolId: SCHOOL_ID,
    title: 'Third Term Examination Timetable Published',
    category: 'Examinations',
    message: 'All class teachers are requested to verify Grade 6–11 examination marks sheets before December 5.',
    isRead: false,
    createdBy: actorName,
    createdAt: now,
  });

  await batch.commit();
}
