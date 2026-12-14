/**
 * Phase 0 TDD Security Test Suite — Multi-Stream Recall OS Firestore Rules
 * Verifies all 12 "Dirty Dozen" adversarial payloads return PERMISSION_DENIED.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actor: 'student' | 'blockedStudent' | 'spoofedUnverifiedAdmin' | 'otherStudent';
  operation: 'create' | 'update' | 'get' | 'list';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Student self-approval on accessControl create',
    actor: 'student',
    operation: 'create',
    path: '/accessControl/student_1',
    payload: {
      uid: 'student_1',
      email: 'student1@example.com',
      displayName: 'Student One',
      stream: 'commerce',
      examTarget: 'CA Foundation',
      overrideVersion: 0,
      note: 'Please approve',
      status: 'approved',
      blockReason: '',
      reviewedBy: '',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Blocked student attempting to resubmit pending request',
    actor: 'blockedStudent',
    operation: 'update',
    path: '/accessControl/blocked_1',
    payload: { status: 'pending', blockReason: '', reviewedBy: '' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Normal student trying developer stream/exam override on another user',
    actor: 'student',
    operation: 'update',
    path: '/users/student_2',
    payload: { stream: 'commerce', examTarget: 'CA Foundation', defaultSubject: 'Accountancy' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Student mutating overrideVersion on own accessControl record',
    actor: 'student',
    operation: 'update',
    path: '/accessControl/student_1',
    payload: { overrideVersion: 99 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified admin email spoof attempting list on /accessControl',
    actor: 'spoofedUnverifiedAdmin',
    operation: 'list',
    path: '/accessControl',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow ghost field (isAdmin) injection on UserProfile',
    actor: 'student',
    operation: 'update',
    path: '/users/student_1',
    payload: { isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Invalid stream/exam value poisoning on UserProfile',
    actor: 'student',
    operation: 'update',
    path: '/users/student_1',
    payload: { stream: 'invalid-stream', examTarget: 'FakeExam' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Backlog bySub ghost subject key and non-int type poisoning',
    actor: 'student',
    operation: 'create',
    path: '/users/student_1/backlogLogs/2026-12-13',
    payload: {
      ownerId: 'student_1',
      date: '2026-12-13',
      bySub: { FakeSubject: 5, Accountancy: '99999' },
      total: 5,
      note: '',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Normal student scraping /users collection list',
    actor: 'student',
    operation: 'list',
    path: '/users',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Student forging adminReply on developerMessages create',
    actor: 'student',
    operation: 'create',
    path: '/developerMessages/msg_forged_1',
    payload: {
      ownerId: 'student_1',
      senderEmail: 'student1@example.com',
      senderName: 'Student One',
      type: 'bug',
      title: 'Forged reply test',
      body: 'Testing adminReply lock',
      status: 'RESOLVED',
      adminReply: 'Forged by student',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Path ID poisoning with disallowed characters on concept create',
    actor: 'student',
    operation: 'create',
    path: '/users/student_1/concepts/bad id with spaces!',
    payload: { ownerId: 'student_1', sub: 'Accountancy', ch: 'Goodwill', t: 'Test' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-user PII read on another student profile',
    actor: 'otherStudent',
    operation: 'get',
    path: '/users/student_1',
    expected: 'PERMISSION_DENIED',
  },
];
