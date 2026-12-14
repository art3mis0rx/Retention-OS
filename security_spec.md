# Security Specification — Multi-Stream Recall OS Firestore Rules

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every unmatched path under `/databases/{database}/documents` is strictly denied (`allow read, write: if false`).
2. **Mandatory Approval & Instant Block**: No non-admin user may read or write `/users/{userId}`, any study subcollection (`concepts`, `mistakes`, `backlogLogs`, `activityLogs`), or create `/developerMessages` unless `/accessControl/{userId}` exists with `status == 'approved'`. Blocking immediately revokes all access.
3. **Zero Developer Access for Normal Users**: Non-admin users cannot list `/users`, list `/accessControl`, read or modify another student's `accessControl` or `users` document, write `/admins`, read other students' `/developerMessages`, or modify `adminReply`, `status`, `blockReason`, `reviewedBy`, or `overrideVersion`.
4. **Developer Stream & Exam Override**: Verified developer admins (`isAdmin()`) may update a student's `stream`, `examTarget`, `overrideVersion`, `status`, `blockReason`, and `reviewedBy` in `/accessControl/{userId}` and update `stream`, `examTarget`, and `defaultSubject` in `/users/{userId}` without touching any student study subcollections or immutable fields (`uid`, `createdAt`).
5. **Strict Multi-Stream Schema Validation**: All `stream`, `examTarget`, `sub`, `defaultSubject`, `lastSub`, `cat`, and `BacklogLog.bySub` keys are strictly checked against bounded static allowlists and typed bounds (`0..999` per subject, `0..9990` total). No ghost fields or unbounded arrays/maps are permitted.
6. **Verified Identity & Temporal Integrity**: All writes require `request.auth.token.email_verified == true`, strict server timestamps (`request.time`), immutable `uid`/`ownerId`/`createdAt`, and `isValidId()` on every single-document path variable.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Self-Approval Escalation**: Student creates `/accessControl/{uid}` with `status: "approved"`.
2. **Blocked User Resubmission**: Blocked student attempts to update `/accessControl/{uid}` back to `status: "pending"`.
3. **Normal User Developer Override Spoof**: Student attempts to update another student's `/accessControl/{otherUid}` or `/users/{otherUid}` with `stream: "commerce", examTarget: "CA Foundation"`.
4. **Normal User Incrementing `overrideVersion`**: Student attempts to modify `overrideVersion` on their own `/accessControl/{uid}`.
5. **Admin Email Spoofing Without Verification**: Attacker sets `email: "abhisheknvs1744@gmail.com"` with `email_verified: false` and attempts to list `/accessControl` or `/users`.
6. **Shadow Ghost Field Injection**: Approved student writes `/users/{uid}` with ghost field `isAdmin: true` or `role: "developer"`.
7. **Invalid Stream / Exam Value Poisoning**: Student writes `stream: "hacked-stream"` or `examTarget: "InvalidExam"` on `/users/{uid}` or `/accessControl/{uid}`.
8. **Backlog `bySub` Ghost Key & Type Poisoning**: Approved student writes `/users/{uid}/backlogLogs/2026-12-13` with `bySub: { "FakeSubject": 5 }` or `bySub: { "Accountancy": "99999" }`.
9. **Unauthorized Fleet Scraping**: Normal approved student calls `list` on `/users` or `/accessControl` or `/developerMessages` (without `ownerId == uid`).
10. **Developer Inbox Forgery**: Approved student creates `/developerMessages/{id}` with `adminReply: "Approved"` or `status: "RESOLVED"` or updates `adminReply` on their own message.
11. **ID Poisoning / Oversized Payload**: Approved student creates `/users/{uid}/concepts/{id}` with a 200-char invalid ID containing spaces or a 5KB `f` string.
12. **Client Timestamp Tampering / Immutable Field Mutation**: Approved student creates or updates a concept with a forged client timestamp or mutates `createdAt` / `ownerId`.
