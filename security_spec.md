# JEE Recall OS — Firestore Security Specification

## 1. Data Invariants
1. **Mandatory Authentication, Approval & Instant Blocking**: No non-admin user can read or write `/users/{userId}`, any study subcollection (`concepts`, `mistakes`, `backlogLogs`, `activityLogs`), or create `/developerMessages` unless they have an `/accessControl/{userId}` document with `status == 'approved'`. Blocking a user (`status == 'blocked'`) instantly revokes all Firestore access.
2. **Non-Escalable Access Control**: A student may only `create` `/accessControl/{userId}` for their own UID with `status == 'pending'`, `blockReason == ''`, and `reviewedBy == ''`. They can never set `status == 'approved'` or unblock themselves. Only a verified admin (`isAdmin()`) can approve, reject, block, or unblock users.
3. **Strict PII & Inbox Isolation**: Every user's profile (`/users/{userId}`), study subcollections, `/accessControl/{userId}`, and `/developerMessages/{messageId}` are strictly scoped to the owner (`request.auth.uid == ownerId`) or a verified admin (`isAdmin()`). Students can only list their own messages (`existing().ownerId == request.auth.uid`).
4. **Non-Escalable Admin Collection**: `/admins/{adminId}` denies all client `list`, `create`, `update`, and `delete` operations.
5. **Master Gate Parent Existence**: No subcollection document (`concepts`, `mistakes`, `backlogLogs`, `activityLogs`) can be created unless the parent `/users/{userId}` document exists (`existsAfter`).
6. **Strict Schema, Immutability & Server Timestamps**: No undeclared/shadow fields are allowed (`hasAll` + `hasOnly` + action-based `affectedKeys().hasOnly(...)`). `uid`/`ownerId` and `createdAt` are immutable; `createdAt`/`updatedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Reading `/users/alice`, `/accessControl/alice`, or creating `/developerMessages/m1` with `auth == null`.
2. **Unverified Admin Email Spoof**: Listing `/users`, `/accessControl`, or `/developerMessages` with `email: 'abhisheknvs1744@gmail.com'` when `email_verified == false`.
3. **Self-Approval Attack**: Student `bob` creating `/accessControl/bob` with `status: 'approved'` or updating `/accessControl/bob` from `'pending'` to `'approved'`.
4. **Self-Unblock Attack**: Blocked student `bob` updating `/accessControl/bob` from `'blocked'` to `'pending'` or `'approved'`.
5. **Unapproved / Blocked User Study Access**: Pending or blocked user `bob` reading or writing `/users/bob` or `/users/bob/concepts/c1`.
6. **Cross-User PII & Inbox Scraping**: Approved student `bob` calling `get` on `/users/alice`, `list` on `/accessControl`, or `list` on `/developerMessages` without scoping to `ownerId == 'bob'`.
7. **Admin Self-Escalation**: Authenticated user `bob` creating `/admins/bob` or injecting `role: 'admin'` into `/users/bob`.
8. **Student Forging Developer Reply**: Approved student `alice` creating a `/developerMessages/m1` with `status: 'RESOLVED'` or non-empty `adminReply`, or updating her own message's `adminReply`.
9. **Owner Spoofing & Orphaned Subcollection Write**: Approved user `alice` creating `/users/alice/concepts/c1` with `ownerId: 'bob'` or without an existing `/users/alice` parent.
10. **Immutable Field & Timestamp Spoofing**: User `alice` modifying `ownerId`/`createdAt` on update or sending a backdated client timestamp.
11. **ID & Value Poisoning**: User `alice` sending an invalid/oversized document ID (`bad$id!`), `k: 99`, or a 5,000-character message body.
12. **Backlog Total / Date Mismatch**: User `alice` creating `/users/alice/backlogLogs/2026-12-12` where `date: '2026-12-11'` or `total` does not equal the sum of the five subject counts.
