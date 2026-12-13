/**
 * Payload-First Security Test Suite for JEE Recall OS Firestore Rules.
 * Verifies all 12 adversarial ("Dirty Dozen") payloads are rejected with PERMISSION_DENIED.
 *
 * Run against the Firebase Emulator Suite with @firebase/rules-unit-testing installed.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actorUid: string | null;
  emailVerified: boolean;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated profile and accessControl read',
    actorUid: null,
    emailVerified: false,
    operation: 'get',
    path: 'users/alice',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified admin email spoof attempting accessControl list',
    actorUid: 'spoofAdmin',
    emailVerified: false,
    operation: 'list',
    path: 'accessControl',
    payload: { email: 'abhisheknvs1744@gmail.com' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Student self-approval on accessControl create',
    actorUid: 'bob',
    emailVerified: true,
    operation: 'create',
    path: 'accessControl/bob',
    payload: { uid: 'bob', status: 'approved', blockReason: '', reviewedBy: '' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Blocked student self-unblock attempt on accessControl update',
    actorUid: 'blockedBob',
    emailVerified: true,
    operation: 'update',
    path: 'accessControl/blockedBob',
    payload: { status: 'pending', blockReason: '', reviewedBy: '' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Pending or blocked student reading or writing study concepts',
    actorUid: 'pendingBob',
    emailVerified: true,
    operation: 'create',
    path: 'users/pendingBob/concepts/c1',
    payload: { ownerId: 'pendingBob', sub: 'Physics', ch: 'Optics', t: 'Snell law' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Non-admin cross-user inbox and PII scraping',
    actorUid: 'bob',
    emailVerified: true,
    operation: 'list',
    path: 'developerMessages',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Client admin self-escalation on /admins collection',
    actorUid: 'bob',
    emailVerified: true,
    operation: 'create',
    path: 'admins/bob',
    payload: { uid: 'bob', role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Student forging developer reply or resolved status on developerMessages',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'create',
    path: 'developerMessages/msg1',
    payload: {
      ownerId: 'alice',
      type: 'bug',
      title: 'Test',
      body: 'Details',
      status: 'RESOLVED',
      adminReply: 'Forged reply',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Owner ID spoofing on concept create',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'create',
    path: 'users/alice/concepts/c1',
    payload: { ownerId: 'bob', sub: 'Physics', ch: 'Optics', t: 'Snell law' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable ownerId / createdAt tampering and timestamp spoofing',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'update',
    path: 'users/alice/concepts/c1',
    payload: { ownerId: 'bob', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Document ID and value poisoning with invalid chars and oversized body',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'create',
    path: 'developerMessages/bad$id!invalid',
    payload: { ownerId: 'alice', body: 'A'.repeat(3000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Backlog date mismatch and inconsistent total',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'create',
    path: 'users/alice/backlogLogs/2026-12-12',
    payload: {
      ownerId: 'alice',
      date: '2026-12-11',
      physics: 2,
      physicalChem: 1,
      organicChem: 0,
      inorganicChem: 0,
      maths: 0,
      total: 999,
      note: '',
    },
    expected: 'PERMISSION_DENIED',
  },
];
