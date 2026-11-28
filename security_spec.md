# Security Specification & Payload-First Security TDD

## 1. Data Invariants
1. All authenticated operations require `request.auth != null` and `request.auth.token.email_verified == true`.
2. Privilege escalation is impossible: only the bootstrapped Super Administrator (`ahsannuha123@gmail.com`) or an active Super Administrator / Principal can modify user roles or `roles` permission matrices. Self-registration in `/users/{uid}` is constrained strictly to `uid == request.auth.uid`, `role == 'Teacher'`, and `status == 'Pending'` (unless bootstrapped admin).
3. All document IDs (`{studentId}`, `{examId}`, etc.) must satisfy `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
4. Every string field enforces strict `.size()` bounds; every array enforces `.size() <= MAX` bounds to prevent resource exhaustion ("Denial of Wallet").
5. Audit logs (`/audit_logs`) are append-only (`allow update, delete: if false;`) and `actorUid` must equal `request.auth.uid`.
6. Payment transactions (`/payments`) cannot be silently tampered with or deleted by non-admins (`allow delete: if isAdmin()`).
7. Every `allow list` rule evaluates `resource.data` directly without `get()` or `exists()` lookups.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Student Creation**: `{}` without `request.auth` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: `email: 'ahsannuha123@gmail.com'`, `email_verified: false` -> `PERMISSION_DENIED`.
3. **Self-Role Escalation**: User creates `/users/{uid}` with `role: 'Super Administrator'` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on Student**: Valid student + `isVerifiedAdmin: true` -> `PERMISSION_DENIED`.
5. **ID Poisoning**: Creating `/students/` with 500-char ID or `../evil` -> `PERMISSION_DENIED`.
6. **Value Poisoning on Marks**: `marksObtained: "100"` (string instead of number) or `marksObtained: 999999` -> `PERMISSION_DENIED`.
7. **PII Blanket Read on `/users`**: Non-admin querying another user's `/users/{otherUid}` -> `PERMISSION_DENIED`.
8. **Audit Log Tampering**: Attempting `update` or `delete` on `/audit_logs/{logId}` -> `PERMISSION_DENIED`.
9. **Audit Log Actor Spoof**: Creating audit log with `actorUid: 'someone_else'` -> `PERMISSION_DENIED`.
10. **Unbounded Array Bomb**: Passing 500 elements in `assignedClasses` -> `PERMISSION_DENIED`.
11. **Approved Scan Mutation by Non-Admin**: Modifying an already `Saved` AI document upload -> `PERMISSION_DENIED`.
12. **Blanket List Query Without School Filter**: Listing `/students` without `schoolId == 'al-furkhan-galewela'` -> `PERMISSION_DENIED`.
