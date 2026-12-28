import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AccessControlRecord,
  AccessStatus,
  AnnouncementReadRecord,
  AppState,
  BacklogEntry,
  Concept,
  DeveloperAnnouncementPriority,
  DeveloperAnnouncementRecord,
  DeveloperAnnouncementScope,
  DeveloperMessageRecord,
  DeveloperMessageStatus,
  DeveloperMessageType,
  ExamTarget,
  Mistake,
  MistakeCategory,
  Severity,
  StreamId,
  Subject,
  ThemeMode,
  UiStyle,
  WidgetFeedRecord,
} from '../types';
import {
  DEFAULT_PREFS,
  MISTAKE_CATEGORIES,
  getDueConcepts,
  sumSubjectCounts,
} from './scheduler';
import {
  ALL_EXAM_TARGETS,
  ALL_SUBJECTS,
  coerceExamForStream,
  getStreamConfig,
  getSubjectsForStream,
  inferStreamFromExam,
  isValidStreamId,
} from './streams';

export const DEVELOPER_ADMIN_EMAIL = 'abhisheknvs1744@gmail.com';

export function isDeveloperAccount(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified === true &&
      typeof user.email === 'string' &&
      user.email.toLowerCase() === DEVELOPER_ADMIN_EMAIL,
  );
}

export interface DeveloperUserSummary {
  uid: string;
  email: string;
  displayName: string;
  stream: StreamId;
  examTarget: ExamTarget;
  examDate: string;
  dailyGoal: number;
  reminderTime: string;
  streak: number;
  lastActiveDate: string;
  lastMistakeDate: string;
  lastBacklogDate: string;
  conceptsTotal: number;
  conceptsMastered: number;
  conceptsDue: number;
  trapsTotal: number;
  trapsActive: number;
  backlogTotal: number;
  totalReviews: number;
  activeDays: number;
  hasSummaryBackfilled: boolean;
  updatedAtMs: number | null;
}

export interface DeveloperUserDetail {
  concepts: Concept[];
  mistakes: Mistake[];
  backlog: BacklogEntry[];
  activity: Record<string, number>;
}

// Blueprint-synchronized validation constants (matching firebase-blueprint.json & firestore.rules)
const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const TIME_REGEX = /^[0-2][0-9]:[0-5][0-9]$/;
const SEVERITIES: Severity[] = ['HIGH', 'MED', 'FIXED'];
export const MAX_DIAGRAM_JSON_BYTES = 8192;

function sanitizeDiagram(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (utf8ByteLength(trimmed) > MAX_DIAGRAM_JSON_BYTES) return '';
  return trimmed;
}

function clampStr(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function clampNonEmpty(val: unknown, fallback: string, maxLen: number): string {
  const s = clampStr(val, maxLen);
  return s.length > 0 ? s : fallback;
}

function clampInt(val: unknown, min: number, max: number, fallback = min): number {
  const n = typeof val === 'number' ? Math.round(val) : Number.parseInt(String(val ?? ''), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeOptionalDate(val: unknown): string {
  const s = String(val ?? '').trim();
  return DATE_REGEX.test(s) ? s : '';
}

function sanitizeTimeHHMM(val: unknown): string {
  const s = String(val ?? '').trim();
  return TIME_REGEX.test(s) ? s : '20:00';
}

function sanitizeStream(val: unknown, fallbackExam?: unknown): StreamId {
  if (isValidStreamId(val)) return val;
  if (fallbackExam !== undefined) return inferStreamFromExam(fallbackExam);
  return 'science-pcm';
}

function sanitizeSubject(val: unknown): Subject {
  return ALL_SUBJECTS.includes(val as Subject) ? (val as Subject) : 'Physics';
}

function sanitizeOptionalSubject(val: unknown): Subject | '' {
  return ALL_SUBJECTS.includes(val as Subject) ? (val as Subject) : '';
}

function sanitizeCategory(val: unknown): MistakeCategory {
  return MISTAKE_CATEGORIES.includes(val as MistakeCategory)
    ? (val as MistakeCategory)
    : MISTAKE_CATEGORIES[0];
}

function sanitizeSeverity(val: unknown): Severity {
  return SEVERITIES.includes(val as Severity) ? (val as Severity) : 'HIGH';
}

function sanitizeExamTarget(val: unknown): ExamTarget {
  return ALL_EXAM_TARGETS.includes(val as ExamTarget) ? (val as ExamTarget) : 'JEE Main';
}

function sanitizeTheme(val: unknown): ThemeMode {
  return val === 'dark' ? 'dark' : 'light';
}

const VALID_UI_STYLES: UiStyle[] = [
  'material-you',
  'liquid-glass',
  'paper-editorial',
  'nordic-slate',
  'obsidian-focus',
  'crimson-atelier',
];

function sanitizeUiStyle(val: unknown): UiStyle {
  return VALID_UI_STYLES.includes(val as UiStyle) ? (val as UiStyle) : 'material-you';
}

export function sanitizeDocId(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return ID_REGEX.test(cleaned) ? cleaned : `id_${Date.now().toString(36)}`;
}

function computeProfileSummary(state: AppState) {
  const conceptsTotal = clampInt(state.c.length, 0, 5000, 0);
  const conceptsMastered = clampInt(
    state.c.filter((c) => c.k >= 4).length,
    0,
    5000,
    0,
  );
  const conceptsDue = clampInt(getDueConcepts(state.c).length, 0, 5000, 0);
  const trapsTotal = clampInt(state.m.length, 0, 5000, 0);
  const trapsActive = clampInt(
    state.m.filter((m) => m.sev !== 'FIXED').length,
    0,
    5000,
    0,
  );

  let backlogTotal = 0;
  if (state.bl.length > 0) {
    const sorted = [...state.bl].sort((a, b) => a.date.localeCompare(b.date));
    const latest = sorted[sorted.length - 1];
    backlogTotal = clampInt(latest?.total ?? 0, 0, 9990, 0);
  }

  let totalReviews = 0;
  let activeDays = 0;
  Object.values(state.log).forEach((count) => {
    const n = clampInt(count, 0, 1000, 0);
    if (n > 0) {
      totalReviews += n;
      activeDays += 1;
    }
  });

  return {
    conceptsTotal,
    conceptsMastered,
    conceptsDue,
    trapsTotal,
    trapsActive,
    backlogTotal,
    totalReviews: clampInt(totalReviews, 0, 100000, 0),
    activeDays: clampInt(activeDays, 0, 10000, 0),
  };
}

function buildUserProfilePayload(user: User, state: AppState, isCreate: boolean) {
  const summary = computeProfileSummary(state);
  const stream = sanitizeStream(state.prefs.stream, state.prefs.examTarget);
  const base = {
    uid: user.uid,
    email: clampStr(user.email, 254),
    displayName: clampStr(user.displayName, 120),
    stream,
    reminderTime: sanitizeTimeHHMM(state.rt),
    streak: clampInt(state.st.streak, 0, 10000, 0),
    lastActiveDate: sanitizeOptionalDate(state.st.last),
    lastMistakeDate: sanitizeOptionalDate(state.st.lm),
    lastBacklogDate: sanitizeOptionalDate(state.st.lb),
    lastSub: sanitizeOptionalSubject(state.st.lastSub),
    lastCh: clampStr(state.st.lastCh, 120),
    dailyGoal: clampInt(state.prefs.dailyGoal, 1, 100, DEFAULT_PREFS.dailyGoal),
    defaultSubject: sanitizeSubject(state.prefs.defaultSubject),
    backlogAutoPrompt: Boolean(state.prefs.backlogAutoPrompt),
    replaySound: Boolean(state.prefs.replaySound),
    examTarget: sanitizeExamTarget(state.prefs.examTarget),
    examDate: sanitizeOptionalDate(state.prefs.examDate),
    theme: sanitizeTheme(state.prefs.theme),
    uiStyle: sanitizeUiStyle(state.prefs.uiStyle),
    ...summary,
    updatedAt: serverTimestamp(),
  };

  return isCreate ? { ...base, createdAt: serverTimestamp() } : base;
}

function buildConceptPayload(uid: string, c: Concept, isCreate: boolean) {
  const diagram = sanitizeDiagram(c.diagram);
  const base = {
    ownerId: uid,
    sub: sanitizeSubject(c.sub),
    ch: clampNonEmpty(c.ch, 'General', 120),
    t: clampNonEmpty(c.t, 'Untitled Concept', 200),
    f: clampStr(c.f, 1500),
    h: clampStr(c.h, 1500),
    k: clampInt(c.k, 0, 4, 0),
    lr: sanitizeOptionalDate(c.lr),
    due: sanitizeOptionalDate(c.due),
    rc: clampInt(c.rc, 0, 1000, 0),
    doneAt: sanitizeOptionalDate(c.doneAt),
    ...(diagram ? { diagram } : {}),
    updatedAt: serverTimestamp(),
  };

  return isCreate ? { ...base, createdAt: serverTimestamp() } : base;
}

function buildMistakePayload(uid: string, m: Mistake, isCreate: boolean) {
  const base = {
    ownerId: uid,
    sub: sanitizeSubject(m.sub),
    ch: clampNonEmpty(m.ch, 'General', 120),
    cn: clampStr(m.cn, 200),
    cat: sanitizeCategory(m.cat),
    what: clampNonEmpty(m.what, 'Mistake logged', 1500),
    rule: clampStr(m.rule, 1500),
    sev: sanitizeSeverity(m.sev),
    updatedAt: serverTimestamp(),
  };

  return isCreate ? { ...base, createdAt: serverTimestamp() } : base;
}

function parseBacklogBySub(d: Record<string, unknown>): Partial<Record<Subject, number>> {
  const bySub: Partial<Record<Subject, number>> = {};
  if (d.bySub && typeof d.bySub === 'object') {
    const raw = d.bySub as Record<string, unknown>;
    for (const s of ALL_SUBJECTS) {
      const val = clampInt(raw[s], 0, 999, 0);
      if (val > 0) bySub[s] = val;
    }
    return bySub;
  }
  const legacy: Array<[Subject, unknown]> = [
    ['Physics', d.physics],
    ['Physical Chem', d.physicalChem],
    ['Organic Chem', d.organicChem],
    ['Inorganic Chem', d.inorganicChem],
    ['Maths', d.maths],
  ];
  for (const [sub, rawVal] of legacy) {
    const val = clampInt(rawVal, 0, 999, 0);
    if (val > 0) bySub[sub] = val;
  }
  return bySub;
}

function buildBacklogPayload(uid: string, entry: BacklogEntry, isCreate: boolean) {
  const bySub: Partial<Record<Subject, number>> = {};
  for (const s of ALL_SUBJECTS) {
    const val = clampInt(entry.bySub?.[s], 0, 999, 0);
    if (val > 0) bySub[s] = val;
  }
  const physics = clampInt(bySub.Physics, 0, 999, 0);
  const physicalChem = clampInt(bySub['Physical Chem'], 0, 999, 0);
  const organicChem = clampInt(bySub['Organic Chem'], 0, 999, 0);
  const inorganicChem = clampInt(bySub['Inorganic Chem'], 0, 999, 0);
  const maths = clampInt(bySub.Maths, 0, 999, 0);
  const total = clampInt(sumSubjectCounts(bySub), 0, 9990, 0);

  const base = {
    ownerId: uid,
    date: entry.date,
    bySub,
    physics,
    physicalChem,
    organicChem,
    inorganicChem,
    maths,
    total,
    note: clampStr(entry.note, 500),
    updatedAt: serverTimestamp(),
  };

  return isCreate ? { ...base, createdAt: serverTimestamp() } : base;
}

export async function loadOrInitializeUserCloudState(
  user: User,
  localState: AppState,
  allowCloudWrites = true,
): Promise<{ state: AppState; migratedLocal: boolean }> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let profileSnap;
  try {
    profileSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  // First-time sign-in: initialize cloud profile and migrate local concepts/traps/backlog/log
  if (!profileSnap.exists()) {
    if (!allowCloudWrites) {
      return { state: localState, migratedLocal: false };
    }
    await migrateStateToCloud(user, localState, true);
    return { state: localState, migratedLocal: true };
  }

  const profileData = profileSnap.data();

  // Read subcollections with bounded, owner-scoped queries matching security rules
  const conceptsPath = `users/${uid}/concepts`;
  const mistakesPath = `users/${uid}/mistakes`;
  const backlogPath = `users/${uid}/backlogLogs`;
  const activityPath = `users/${uid}/activityLogs`;

  let conceptsSnap;
  let mistakesSnap;
  let backlogSnap;
  let activitySnap;

  try {
    [conceptsSnap, mistakesSnap, backlogSnap, activitySnap] = await Promise.all([
      getDocs(query(collection(db, conceptsPath), where('ownerId', '==', uid), limit(500))),
      getDocs(query(collection(db, mistakesPath), where('ownerId', '==', uid), limit(500))),
      getDocs(query(collection(db, backlogPath), where('ownerId', '==', uid), limit(365))),
      getDocs(query(collection(db, activityPath), where('ownerId', '==', uid), limit(365))),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}`);
  }

  // Preserve locally cached diagram images (base64 images are intentionally kept out of Firestore)
  const localImgsById = new Map<string, string[]>();
  localState.c.forEach((c) => {
    if (c.imgs && c.imgs.length > 0) {
      localImgsById.set(c.id, c.imgs);
    }
  });

  const concepts: Concept[] = conceptsSnap.docs.map((docSnap) => {
    const d = docSnap.data();
    const imgs = localImgsById.get(docSnap.id);
    const diagram = sanitizeDiagram(d.diagram);
    return {
      id: docSnap.id,
      sub: sanitizeSubject(d.sub),
      ch: clampNonEmpty(d.ch, 'General', 120),
      t: clampNonEmpty(d.t, 'Untitled Concept', 200),
      f: clampStr(d.f, 1500),
      h: clampStr(d.h, 1500),
      k: clampInt(d.k, 0, 4, 0),
      lr: sanitizeOptionalDate(d.lr),
      due: sanitizeOptionalDate(d.due),
      rc: clampInt(d.rc, 0, 1000, 0),
      ...(d.doneAt ? { doneAt: sanitizeOptionalDate(d.doneAt) } : {}),
      ...(diagram ? { diagram } : {}),
      ...(imgs ? { imgs } : {}),
    };
  });

  const mistakes: Mistake[] = mistakesSnap.docs.map((docSnap) => {
    const d = docSnap.data();
    return {
      id: docSnap.id,
      sub: sanitizeSubject(d.sub),
      ch: clampNonEmpty(d.ch, 'General', 120),
      cn: clampStr(d.cn, 200),
      cat: sanitizeCategory(d.cat),
      what: clampNonEmpty(d.what, 'Mistake logged', 1500),
      rule: clampStr(d.rule, 1500),
      sev: sanitizeSeverity(d.sev),
    };
  });

  const backlog: BacklogEntry[] = backlogSnap.docs
    .map((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const bySub = parseBacklogBySub(d);
      const note = clampStr(d.note, 500);
      return {
        date: sanitizeOptionalDate(d.date) || docSnap.id,
        bySub,
        total: sumSubjectCounts(bySub),
        ...(note ? { note } : {}),
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const log: Record<string, number> = {};
  activitySnap.docs.forEach((docSnap) => {
    const d = docSnap.data();
    const dateKey = sanitizeOptionalDate(d.date) || docSnap.id;
    const count = clampInt(d.count, 0, 1000, 0);
    if (DATE_REGEX.test(dateKey) && count > 0) {
      log[dateKey] = count;
    }
  });

  const lastSub = sanitizeOptionalSubject(profileData.lastSub);
  const lastCh = clampStr(profileData.lastCh, 120);
  const resolvedStream = sanitizeStream(profileData.stream, profileData.examTarget);
  const resolvedExamTarget = coerceExamForStream(resolvedStream, profileData.examTarget);

  const mergedState: AppState = {
    sample: 0,
    c: concepts,
    m: mistakes,
    bl: backlog,
    log,
    st: {
      streak: clampInt(profileData.streak, 0, 10000, 0),
      last: sanitizeOptionalDate(profileData.lastActiveDate),
      lm: sanitizeOptionalDate(profileData.lastMistakeDate),
      lb: sanitizeOptionalDate(profileData.lastBacklogDate),
      ...(lastSub ? { lastSub } : {}),
      ...(lastCh ? { lastCh } : {}),
    },
    rt: sanitizeTimeHHMM(profileData.reminderTime),
    prefs: {
      ...localState.prefs,
      stream: resolvedStream,
      dailyGoal: clampInt(profileData.dailyGoal, 1, 100, DEFAULT_PREFS.dailyGoal),
      defaultSubject: sanitizeSubject(profileData.defaultSubject),
      backlogAutoPrompt:
        typeof profileData.backlogAutoPrompt === 'boolean'
          ? profileData.backlogAutoPrompt
          : DEFAULT_PREFS.backlogAutoPrompt,
      replaySound:
        typeof profileData.replaySound === 'boolean'
          ? profileData.replaySound
          : DEFAULT_PREFS.replaySound,
      examTarget: resolvedExamTarget,
      examDate: sanitizeOptionalDate(profileData.examDate),
      theme: sanitizeTheme(profileData.theme),
      uiStyle: sanitizeUiStyle(profileData.uiStyle),
    },
  };

  // Backfill summary performance metrics on legacy profile documents once
  if (allowCloudWrites && typeof profileData.conceptsTotal !== 'number') {
    void syncProfileStatsInCloud(uid, mergedState).catch(() => {
      // Non-blocking backfill; next user mutation will also sync summary stats
    });
  }

  return { state: mergedState, migratedLocal: false };
}

export async function migrateStateToCloud(
  user: User,
  state: AppState,
  createProfile: boolean,
  allowStreamExamUpdate = true,
): Promise<void> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  // Ensure profile exists or is updated first
  try {
    if (createProfile) {
      await setDoc(userRef, buildUserProfilePayload(user, state, true));
    } else {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const { uid: _u, stream: _s, examTarget: _e, ...safeFields } =
          buildUserProfilePayload(user, state, false);
        void _u;
        const updateFields = allowStreamExamUpdate
          ? { ...safeFields, stream: _s, examTarget: _e }
          : safeFields;
        await updateDoc(userRef, updateFields);
      } else {
        await setDoc(userRef, buildUserProfilePayload(user, state, true));
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  // Write subcollections in safe chunks (<= 400 operations per batch)
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  state.c.slice(0, 500).forEach((c) => {
    const id = sanitizeDocId(c.id);
    const ref = doc(db, 'users', uid, 'concepts', id);
    ops.push((b) => b.set(ref, buildConceptPayload(uid, c, true)));
  });

  state.m.slice(0, 500).forEach((m) => {
    const id = sanitizeDocId(m.id);
    const ref = doc(db, 'users', uid, 'mistakes', id);
    ops.push((b) => b.set(ref, buildMistakePayload(uid, m, true)));
  });

  state.bl
    .filter((entry) => DATE_REGEX.test(entry.date))
    .slice(0, 365)
    .forEach((entry) => {
      const ref = doc(db, 'users', uid, 'backlogLogs', entry.date);
      ops.push((b) => b.set(ref, buildBacklogPayload(uid, entry, true)));
    });

  Object.entries(state.log)
    .filter(([dateKey, count]) => DATE_REGEX.test(dateKey) && count > 0)
    .slice(0, 365)
    .forEach(([dateKey, count]) => {
      const ref = doc(db, 'users', uid, 'activityLogs', dateKey);
      ops.push((b) =>
        b.set(ref, {
          ownerId: uid,
          date: dateKey,
          count: clampInt(count, 0, 1000, 1),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    });

  const CHUNK_SIZE = 350;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    ops.slice(i, i + CHUNK_SIZE).forEach((fn) => fn(batch));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }
  }
}

export async function clearAndReplaceCloudState(
  user: User,
  nextState: AppState,
  writeReplacement = true,
  allowStreamExamUpdate = false,
): Promise<void> {
  const uid = user.uid;

  // Delete existing docs in subcollections before writing replacement state
  const subcollections = ['concepts', 'mistakes', 'backlogLogs', 'activityLogs'] as const;
  const deleteRefs: DocumentReference[] = [];

  try {
    for (const sub of subcollections) {
      const colPath = `users/${uid}/${sub}`;
      const snap = await getDocs(
        query(collection(db, colPath), where('ownerId', '==', uid), limit(500)),
      );
      snap.docs.forEach((d) => deleteRefs.push(d.ref));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}`);
  }

  const CHUNK_SIZE = 350;
  for (let i = 0; i < deleteRefs.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    deleteRefs.slice(i, i + CHUNK_SIZE).forEach((ref) => batch.delete(ref));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
    }
  }

  if (writeReplacement) {
    await migrateStateToCloud(user, nextState, false, allowStreamExamUpdate);
  }
}

export async function syncProfileStatsInCloud(
  uid: string,
  state: AppState,
): Promise<void> {
  const path = `users/${uid}`;
  const st = state.st;
  const summary = computeProfileSummary(state);
  try {
    await updateDoc(doc(db, 'users', uid), {
      streak: clampInt(st.streak, 0, 10000, 0),
      lastActiveDate: sanitizeOptionalDate(st.last),
      lastMistakeDate: sanitizeOptionalDate(st.lm),
      lastBacklogDate: sanitizeOptionalDate(st.lb),
      lastSub: sanitizeOptionalSubject(st.lastSub),
      lastCh: clampStr(st.lastCh, 120),
      ...summary,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncProfilePrefsInCloud(
  user: User,
  rt: string,
  prefs: AppState['prefs'],
  allowStreamExamUpdate = false,
): Promise<void> {
  const path = `users/${user.uid}`;
  const stream = sanitizeStream(prefs.stream, prefs.examTarget);
  const payload: Record<string, unknown> = {
    email: clampStr(user.email, 254),
    displayName: clampStr(user.displayName, 120),
    reminderTime: sanitizeTimeHHMM(rt),
    dailyGoal: clampInt(prefs.dailyGoal, 1, 100, DEFAULT_PREFS.dailyGoal),
    defaultSubject: sanitizeSubject(prefs.defaultSubject),
    backlogAutoPrompt: Boolean(prefs.backlogAutoPrompt),
    replaySound: Boolean(prefs.replaySound),
    examDate: sanitizeOptionalDate(prefs.examDate),
    theme: sanitizeTheme(prefs.theme),
    uiStyle: sanitizeUiStyle(prefs.uiStyle),
    updatedAt: serverTimestamp(),
  };
  if (allowStreamExamUpdate) {
    payload.stream = stream;
    payload.examTarget = sanitizeExamTarget(prefs.examTarget);
  }
  try {
    await updateDoc(doc(db, 'users', user.uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createConceptInCloud(uid: string, concept: Concept): Promise<void> {
  const id = sanitizeDocId(concept.id);
  const path = `users/${uid}/concepts/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'concepts', id), buildConceptPayload(uid, concept, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateConceptScheduleInCloud(
  uid: string,
  concept: Concept,
): Promise<void> {
  const id = sanitizeDocId(concept.id);
  const path = `users/${uid}/concepts/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'concepts', id), {
      k: clampInt(concept.k, 0, 4, 0),
      lr: sanitizeOptionalDate(concept.lr),
      due: sanitizeOptionalDate(concept.due),
      rc: clampInt(concept.rc, 0, 1000, 0),
      doneAt: sanitizeOptionalDate(concept.doneAt),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateConceptDiagramInCloud(
  uid: string,
  conceptId: string,
  diagram?: string,
): Promise<void> {
  const id = sanitizeDocId(conceptId);
  const path = `users/${uid}/concepts/${id}`;
  const safeDiagram = sanitizeDiagram(diagram);
  try {
    await updateDoc(doc(db, 'users', uid, 'concepts', id), {
      diagram: safeDiagram,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteConceptInCloud(uid: string, conceptId: string): Promise<void> {
  const id = sanitizeDocId(conceptId);
  const path = `users/${uid}/concepts/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'concepts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createMistakeInCloud(uid: string, mistake: Mistake): Promise<void> {
  const id = sanitizeDocId(mistake.id);
  const path = `users/${uid}/mistakes/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'mistakes', id), buildMistakePayload(uid, mistake, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMistakeSeverityInCloud(
  uid: string,
  mistakeId: string,
  sev: Severity,
): Promise<void> {
  const id = sanitizeDocId(mistakeId);
  const path = `users/${uid}/mistakes/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'mistakes', id), {
      sev: sanitizeSeverity(sev),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMistakeInCloud(uid: string, mistakeId: string): Promise<void> {
  const id = sanitizeDocId(mistakeId);
  const path = `users/${uid}/mistakes/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'mistakes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertBacklogLogInCloud(
  uid: string,
  entry: BacklogEntry,
): Promise<void> {
  if (!DATE_REGEX.test(entry.date)) return;
  const path = `users/${uid}/backlogLogs/${entry.date}`;
  const ref = doc(db, 'users', uid, 'backlogLogs', entry.date);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const payload = buildBacklogPayload(uid, entry, false);
      const { ownerId: _o, date: _d, ...updateFields } = payload;
      void _o;
      void _d;
      await updateDoc(ref, updateFields);
    } else {
      await setDoc(ref, buildBacklogPayload(uid, entry, true));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteBacklogLogInCloud(uid: string, dateKey: string): Promise<void> {
  if (!DATE_REGEX.test(dateKey)) return;
  const path = `users/${uid}/backlogLogs/${dateKey}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'backlogLogs', dateKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertActivityLogInCloud(
  uid: string,
  dateKey: string,
  count: number,
): Promise<void> {
  if (!DATE_REGEX.test(dateKey)) return;
  const path = `users/${uid}/activityLogs/${dateKey}`;
  const ref = doc(db, 'users', uid, 'activityLogs', dateKey);
  const safeCount = clampInt(count, 0, 1000, 1);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        count: safeCount,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        date: dateKey,
        count: safeCount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAllLearnersForDeveloper(
  maxUsers = 200,
): Promise<DeveloperUserSummary[]> {
  const safeLimit = clampInt(maxUsers, 1, 500, 200);
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(safeLimit)));
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      let updatedAtMs: number | null = null;
      if (d.updatedAt && typeof d.updatedAt.toMillis === 'function') {
        updatedAtMs = d.updatedAt.toMillis();
      }
      const stream = sanitizeStream(d.stream, d.examTarget);
      return {
        uid: docSnap.id,
        email: clampStr(d.email, 254),
        displayName: clampStr(d.displayName, 120) || 'Unnamed Learner',
        stream,
        examTarget: coerceExamForStream(stream, d.examTarget),
        examDate: sanitizeOptionalDate(d.examDate),
        dailyGoal: clampInt(d.dailyGoal, 1, 100, DEFAULT_PREFS.dailyGoal),
        reminderTime: sanitizeTimeHHMM(d.reminderTime),
        streak: clampInt(d.streak, 0, 10000, 0),
        lastActiveDate: sanitizeOptionalDate(d.lastActiveDate),
        lastMistakeDate: sanitizeOptionalDate(d.lastMistakeDate),
        lastBacklogDate: sanitizeOptionalDate(d.lastBacklogDate),
        conceptsTotal: clampInt(d.conceptsTotal, 0, 5000, 0),
        conceptsMastered: clampInt(d.conceptsMastered, 0, 5000, 0),
        conceptsDue: clampInt(d.conceptsDue, 0, 5000, 0),
        trapsTotal: clampInt(d.trapsTotal, 0, 5000, 0),
        trapsActive: clampInt(d.trapsActive, 0, 5000, 0),
        backlogTotal: clampInt(d.backlogTotal, 0, 9990, 0),
        totalReviews: clampInt(d.totalReviews, 0, 100000, 0),
        activeDays: clampInt(d.activeDays, 0, 10000, 0),
        hasSummaryBackfilled: typeof d.conceptsTotal === 'number',
        updatedAtMs,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchLearnerDetailForDeveloper(
  targetUid: string,
): Promise<DeveloperUserDetail> {
  const safeUid = sanitizeDocId(targetUid);
  const conceptsPath = `users/${safeUid}/concepts`;
  const mistakesPath = `users/${safeUid}/mistakes`;
  const backlogPath = `users/${safeUid}/backlogLogs`;
  const activityPath = `users/${safeUid}/activityLogs`;

  let conceptsSnap;
  let mistakesSnap;
  let backlogSnap;
  let activitySnap;

  try {
    [conceptsSnap, mistakesSnap, backlogSnap, activitySnap] = await Promise.all([
      getDocs(query(collection(db, conceptsPath), limit(250))),
      getDocs(query(collection(db, mistakesPath), limit(250))),
      getDocs(query(collection(db, backlogPath), limit(90))),
      getDocs(query(collection(db, activityPath), limit(90))),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${safeUid}`);
  }

  const concepts: Concept[] = conceptsSnap.docs.map((docSnap) => {
    const d = docSnap.data();
    const diagram = sanitizeDiagram(d.diagram);
    return {
      id: docSnap.id,
      sub: sanitizeSubject(d.sub),
      ch: clampNonEmpty(d.ch, 'General', 120),
      t: clampNonEmpty(d.t, 'Untitled Concept', 200),
      f: clampStr(d.f, 1500),
      h: clampStr(d.h, 1500),
      k: clampInt(d.k, 0, 4, 0),
      lr: sanitizeOptionalDate(d.lr),
      due: sanitizeOptionalDate(d.due),
      rc: clampInt(d.rc, 0, 1000, 0),
      ...(d.doneAt ? { doneAt: sanitizeOptionalDate(d.doneAt) } : {}),
      ...(diagram ? { diagram } : {}),
    };
  });

  const mistakes: Mistake[] = mistakesSnap.docs.map((docSnap) => {
    const d = docSnap.data();
    return {
      id: docSnap.id,
      sub: sanitizeSubject(d.sub),
      ch: clampNonEmpty(d.ch, 'General', 120),
      cn: clampStr(d.cn, 200),
      cat: sanitizeCategory(d.cat),
      what: clampNonEmpty(d.what, 'Mistake logged', 1500),
      rule: clampStr(d.rule, 1500),
      sev: sanitizeSeverity(d.sev),
    };
  });

  const backlog: BacklogEntry[] = backlogSnap.docs
    .map((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const bySub = parseBacklogBySub(d);
      const note = clampStr(d.note, 500);
      return {
        date: sanitizeOptionalDate(d.date) || docSnap.id,
        bySub,
        total: sumSubjectCounts(bySub),
        ...(note ? { note } : {}),
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const activity: Record<string, number> = {};
  activitySnap.docs.forEach((docSnap) => {
    const d = docSnap.data();
    const dateKey = sanitizeOptionalDate(d.date) || docSnap.id;
    const count = clampInt(d.count, 0, 1000, 0);
    if (DATE_REGEX.test(dateKey) && count > 0) {
      activity[dateKey] = count;
    }
  });

  return { concepts, mistakes, backlog, activity };
}

// ============================================================================
// Access Control (Student Join Requests, Developer Approval & Instant Blocking)
// ============================================================================
const ACCESS_STATUSES: AccessStatus[] = ['pending', 'approved', 'rejected', 'blocked'];
const MESSAGE_TYPES: DeveloperMessageType[] = ['message', 'bug', 'suggestion'];
const MESSAGE_STATUSES: DeveloperMessageStatus[] = ['OPEN', 'REVIEWED', 'RESOLVED'];

function sanitizeAccessStatus(val: unknown): AccessStatus {
  return ACCESS_STATUSES.includes(val as AccessStatus) ? (val as AccessStatus) : 'pending';
}

function sanitizeMessageType(val: unknown): DeveloperMessageType {
  return MESSAGE_TYPES.includes(val as DeveloperMessageType)
    ? (val as DeveloperMessageType)
    : 'message';
}

function sanitizeMessageStatus(val: unknown): DeveloperMessageStatus {
  return MESSAGE_STATUSES.includes(val as DeveloperMessageStatus)
    ? (val as DeveloperMessageStatus)
    : 'OPEN';
}

function parseTimestampMs(val: unknown): number | null {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return null;
}

/** Default per-student Firestore cloud storage limit (5 MB = 5,120 KB). */
export const DEFAULT_USER_STORAGE_QUOTA_KB = 5120;

/** Maximum allocatable per-user storage limit (1,024 MB = 1 GiB Spark free tier). */
export const MAX_USER_STORAGE_QUOTA_KB = 1048576;

function parseAccessControlDoc(uid: string, d: Record<string, unknown>): AccessControlRecord {
  const stream = sanitizeStream(d.stream, d.examTarget);
  const storageQuotaKb =
    typeof d.storageQuotaKb === 'number' && Number.isFinite(d.storageQuotaKb)
      ? clampInt(d.storageQuotaKb, 0, MAX_USER_STORAGE_QUOTA_KB, DEFAULT_USER_STORAGE_QUOTA_KB)
      : DEFAULT_USER_STORAGE_QUOTA_KB;
  return {
    uid,
    email: clampStr(d.email, 254),
    displayName: clampStr(d.displayName, 120) || 'Student',
    stream,
    examTarget: coerceExamForStream(stream, d.examTarget),
    overrideVersion: clampInt(d.overrideVersion, 0, 10000, 0),
    storageQuotaKb,
    note: clampStr(d.note, 500),
    status: sanitizeAccessStatus(d.status),
    blockReason: clampStr(d.blockReason, 300),
    reviewedBy: clampStr(d.reviewedBy, 254),
    createdAtMs: parseTimestampMs(d.createdAt),
    updatedAtMs: parseTimestampMs(d.updatedAt),
  };
}

export function subscribeToMyAccessControl(
  uid: string,
  onUpdate: (record: AccessControlRecord | null) => void,
  onError: (err: unknown) => void,
): () => void {
  const safeUid = sanitizeDocId(uid);
  const path = `accessControl/${safeUid}`;
  const ref = doc(db, 'accessControl', safeUid);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
      } else {
        onUpdate(parseAccessControlDoc(snap.id, snap.data() as Record<string, unknown>));
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (handled) {
        onError(handled);
      }
    },
  );
}

export async function submitAccessRequest(
  user: User,
  payload: { displayName: string; stream: StreamId; examTarget: ExamTarget; note: string },
): Promise<void> {
  const safeUid = sanitizeDocId(user.uid);
  const path = `accessControl/${safeUid}`;
  const ref = doc(db, 'accessControl', safeUid);

  const safeName = clampNonEmpty(payload.displayName || user.displayName, 'Student', 120);
  const safeStream = sanitizeStream(payload.stream, payload.examTarget);
  const safeTarget = coerceExamForStream(safeStream, payload.examTarget);
  const safeNote = clampStr(payload.note, 500);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (existingData.status === 'rejected') {
        await updateDoc(ref, {
          displayName: safeName,
          stream: safeStream,
          examTarget: safeTarget,
          note: safeNote,
          status: 'pending',
          blockReason: '',
          reviewedBy: '',
          updatedAt: serverTimestamp(),
        });
        return;
      }
      // Pending, approved, or blocked — do not overwrite
      return;
    }

    await setDoc(ref, {
      uid: safeUid,
      email: clampStr(user.email, 254),
      displayName: safeName,
      stream: safeStream,
      examTarget: safeTarget,
      overrideVersion: 0,
      note: safeNote,
      status: 'pending',
      blockReason: '',
      reviewedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAllAccessControlsForDeveloper(
  maxRecords = 250,
): Promise<AccessControlRecord[]> {
  const safeLimit = clampInt(maxRecords, 1, 500, 250);
  try {
    const [accessSnap, usersSnap] = await Promise.all([
      getDocs(query(collection(db, 'accessControl'), limit(safeLimit))),
      getDocs(query(collection(db, 'users'), limit(safeLimit))),
    ]);

    const byUid = new Map<string, AccessControlRecord>();
    accessSnap.docs.forEach((docSnap) => {
      byUid.set(
        docSnap.id,
        parseAccessControlDoc(docSnap.id, docSnap.data() as Record<string, unknown>),
      );
    });

    // Also include any legacy /users docs that do not yet have an /accessControl record
    usersSnap.docs.forEach((docSnap) => {
      if (byUid.has(docSnap.id)) return;
      const d = docSnap.data();
      const email = clampStr(d.email, 254);
      if (email.toLowerCase() === DEVELOPER_ADMIN_EMAIL) return;
      const stream = sanitizeStream(d.stream, d.examTarget);
      byUid.set(docSnap.id, {
        uid: docSnap.id,
        email,
        displayName: clampStr(d.displayName, 120) || 'Legacy Learner',
        stream,
        examTarget: coerceExamForStream(stream, d.examTarget),
        overrideVersion: 0,
        storageQuotaKb: DEFAULT_USER_STORAGE_QUOTA_KB,
        note: 'Existing account before approval gate',
        status: 'pending',
        blockReason: '',
        reviewedBy: '',
        createdAtMs: parseTimestampMs(d.createdAt),
        updatedAtMs: parseTimestampMs(d.updatedAt),
      });
    });

    return Array.from(byUid.values()).sort(
      (a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'accessControl');
  }
}

export async function setUserAccessStatusByDeveloper(
  adminUser: User,
  target: {
    uid: string;
    email: string;
    displayName: string;
    stream?: StreamId;
    examTarget: ExamTarget;
    note?: string;
  },
  nextStatus: AccessStatus,
  blockReason = '',
): Promise<void> {
  const safeUid = sanitizeDocId(target.uid);
  const path = `accessControl/${safeUid}`;
  const ref = doc(db, 'accessControl', safeUid);
  const safeReason = nextStatus === 'approved' ? '' : clampStr(blockReason, 300);
  const reviewedBy = clampStr(adminUser.email || adminUser.uid, 254);
  const safeStream = sanitizeStream(target.stream, target.examTarget);
  const safeTarget = coerceExamForStream(safeStream, target.examTarget);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        status: sanitizeAccessStatus(nextStatus),
        blockReason: safeReason,
        reviewedBy,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: safeUid,
        email: clampStr(target.email, 254),
        displayName: clampNonEmpty(target.displayName, 'Student', 120),
        stream: safeStream,
        examTarget: safeTarget,
        overrideVersion: 0,
        note: clampStr(target.note ?? '', 500),
        status: sanitizeAccessStatus(nextStatus),
        blockReason: safeReason,
        reviewedBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateStudentStreamExamByDeveloper(
  adminUser: User,
  target: {
    uid: string;
    email: string;
    displayName: string;
    status: AccessStatus;
    overrideVersion?: number;
    note?: string;
  },
  nextStream: StreamId,
  nextExamTarget: ExamTarget,
): Promise<void> {
  const safeUid = sanitizeDocId(target.uid);
  const accessPath = `accessControl/${safeUid}`;
  const accessRef = doc(db, 'accessControl', safeUid);
  const userPath = `users/${safeUid}`;
  const userRef = doc(db, 'users', safeUid);

  const safeStream = sanitizeStream(nextStream, nextExamTarget);
  const safeExam = coerceExamForStream(safeStream, nextExamTarget);
  const nextDefaultSubject = getSubjectsForStream(safeStream)[0];
  const reviewedBy = clampStr(adminUser.email || adminUser.uid, 254);

  try {
    const accessSnap = await getDoc(accessRef);
    if (accessSnap.exists()) {
      const currentVersion = clampInt(accessSnap.data().overrideVersion, 0, 9999, 0);
      await updateDoc(accessRef, {
        stream: safeStream,
        examTarget: safeExam,
        overrideVersion: currentVersion + 1,
        reviewedBy,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(accessRef, {
        uid: safeUid,
        email: clampStr(target.email, 254),
        displayName: clampNonEmpty(target.displayName, 'Student', 120),
        stream: safeStream,
        examTarget: safeExam,
        overrideVersion: 1,
        note: clampStr(target.note ?? '', 500),
        status: sanitizeAccessStatus(target.status),
        blockReason: '',
        reviewedBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, accessPath);
  }

  // Also propagate to /users/{uid} immediately if the student already has a profile doc
  try {
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      await updateDoc(userRef, {
        stream: safeStream,
        examTarget: safeExam,
        defaultSubject: nextDefaultSubject,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

/**
 * Admin-only: Sets a per-user Firestore cloud storage quota in KB (0 KB disables
 * cloud writes while still allowing the student to read/delete existing records).
 */
export async function updateUserStorageQuotaByDeveloper(
  adminUser: User,
  target: {
    uid: string;
    email: string;
    displayName: string;
    stream?: StreamId;
    examTarget?: ExamTarget;
    status?: AccessStatus | 'none';
    note?: string;
  },
  nextQuotaKb: number,
): Promise<number> {
  const safeUid = sanitizeDocId(target.uid);
  const path = `accessControl/${safeUid}`;
  const ref = doc(db, 'accessControl', safeUid);
  const safeQuotaKb = clampInt(
    Math.round(nextQuotaKb),
    0,
    MAX_USER_STORAGE_QUOTA_KB,
    DEFAULT_USER_STORAGE_QUOTA_KB,
  );
  const reviewedBy = clampStr(adminUser.email || adminUser.uid, 254);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        storageQuotaKb: safeQuotaKb,
        reviewedBy,
        updatedAt: serverTimestamp(),
      });
    } else {
      const safeStream = sanitizeStream(target.stream, target.examTarget);
      const safeTarget = coerceExamForStream(safeStream, target.examTarget);
      const safeStatus: AccessStatus =
        target.status && target.status !== 'none'
          ? sanitizeAccessStatus(target.status)
          : 'approved';
      await setDoc(ref, {
        uid: safeUid,
        email: clampStr(target.email, 254),
        displayName: clampNonEmpty(target.displayName, 'Student', 120),
        stream: safeStream,
        examTarget: safeTarget,
        overrideVersion: 0,
        storageQuotaKb: safeQuotaKb,
        note: clampStr(target.note ?? '', 500),
        status: safeStatus,
        blockReason: '',
        reviewedBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return safeQuotaKb;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ============================================================================
// Developer Inbox (Messages, Bug Reports & Update Suggestions)
// ============================================================================
function parseDeveloperMessageDoc(
  id: string,
  d: Record<string, unknown>,
): DeveloperMessageRecord {
  return {
    id,
    ownerId: clampStr(d.ownerId, 128),
    senderEmail: clampStr(d.senderEmail, 254),
    senderName: clampStr(d.senderName, 120) || 'Student',
    type: sanitizeMessageType(d.type),
    title: clampNonEmpty(d.title, 'Message', 160),
    body: clampNonEmpty(d.body, '', 2000),
    status: sanitizeMessageStatus(d.status),
    adminReply: clampStr(d.adminReply, 2000),
    createdAtMs: parseTimestampMs(d.createdAt),
    updatedAtMs: parseTimestampMs(d.updatedAt),
  };
}

export async function submitDeveloperMessage(
  user: User,
  payload: { type: DeveloperMessageType; title: string; body: string },
): Promise<string> {
  const msgId = sanitizeDocId(`msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`);
  const path = `developerMessages/${msgId}`;
  const ref = doc(db, 'developerMessages', msgId);

  try {
    await setDoc(ref, {
      ownerId: user.uid,
      senderEmail: clampStr(user.email, 254),
      senderName: clampNonEmpty(user.displayName, 'Student', 120),
      type: sanitizeMessageType(payload.type),
      title: clampNonEmpty(payload.title, 'Feedback', 160),
      body: clampNonEmpty(payload.body, 'No details provided', 2000),
      status: 'OPEN',
      adminReply: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return msgId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMyDeveloperMessages(
  uid: string,
): Promise<DeveloperMessageRecord[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'developerMessages'),
        where('ownerId', '==', uid),
        limit(50),
      ),
    );
    return snap.docs
      .map((docSnap) =>
        parseDeveloperMessageDoc(docSnap.id, docSnap.data() as Record<string, unknown>),
      )
      .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'developerMessages');
  }
}

export async function fetchAllDeveloperMessagesForDeveloper(
  maxMsgs = 200,
): Promise<DeveloperMessageRecord[]> {
  const safeLimit = clampInt(maxMsgs, 1, 500, 200);
  try {
    const snap = await getDocs(
      query(collection(db, 'developerMessages'), limit(safeLimit)),
    );
    return snap.docs
      .map((docSnap) =>
        parseDeveloperMessageDoc(docSnap.id, docSnap.data() as Record<string, unknown>),
      )
      .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'developerMessages');
  }
}

export async function updateDeveloperMessageByAdmin(
  messageId: string,
  status: DeveloperMessageStatus,
  adminReply: string,
): Promise<void> {
  const safeId = sanitizeDocId(messageId);
  const path = `developerMessages/${safeId}`;
  try {
    await updateDoc(doc(db, 'developerMessages', safeId), {
      status: sanitizeMessageStatus(status),
      adminReply: clampStr(adminReply, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDeveloperMessageInCloud(messageId: string): Promise<void> {
  const safeId = sanitizeDocId(messageId);
  const path = `developerMessages/${safeId}`;
  try {
    await deleteDoc(doc(db, 'developerMessages', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Developer Broadcast Announcements & Personal Direct Messages
// ============================================================================

const ANNOUNCEMENT_SCOPES: DeveloperAnnouncementScope[] = ['all', 'stream', 'user'];
const ANNOUNCEMENT_PRIORITIES: DeveloperAnnouncementPriority[] = [
  'info',
  'important',
  'urgent',
];

function sanitizeAnnouncementScope(val: unknown): DeveloperAnnouncementScope {
  return ANNOUNCEMENT_SCOPES.includes(val as DeveloperAnnouncementScope)
    ? (val as DeveloperAnnouncementScope)
    : 'all';
}

function sanitizeAnnouncementPriority(val: unknown): DeveloperAnnouncementPriority {
  return ANNOUNCEMENT_PRIORITIES.includes(val as DeveloperAnnouncementPriority)
    ? (val as DeveloperAnnouncementPriority)
    : 'info';
}

function parseDeveloperAnnouncementDoc(
  id: string,
  data: Record<string, unknown>,
): DeveloperAnnouncementRecord {
  const targetScope = sanitizeAnnouncementScope(data.targetScope);
  const rawStream = typeof data.targetStream === 'string' ? data.targetStream : '';
  const targetStream: StreamId | '' =
    targetScope === 'stream' && isValidStreamId(rawStream) ? rawStream : '';

  return {
    id,
    senderUid: clampStr(data.senderUid, 128),
    senderName: clampNonEmpty(data.senderName, 'Developer', 120),
    targetScope,
    targetStream,
    targetUid: targetScope === 'user' ? clampStr(data.targetUid, 128) : '',
    targetName: targetScope === 'user' ? clampStr(data.targetName, 120) : '',
    targetEmail: targetScope === 'user' ? clampStr(data.targetEmail, 254) : '',
    priority: sanitizeAnnouncementPriority(data.priority),
    title: clampNonEmpty(data.title, 'Developer notice', 160),
    body: clampNonEmpty(data.body, '', 2000),
    active: data.active !== false,
    createdAtMs: parseTimestampMs(data.createdAt),
    updatedAtMs: parseTimestampMs(data.updatedAt),
  };
}

export async function createDeveloperAnnouncementByAdmin(
  adminUser: User,
  payload: {
    targetScope: DeveloperAnnouncementScope;
    targetStream?: StreamId | '';
    targetUid?: string;
    targetName?: string;
    targetEmail?: string;
    priority: DeveloperAnnouncementPriority;
    title: string;
    body: string;
  },
): Promise<string> {
  const annId = sanitizeDocId(
    `ann_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
  );
  const path = `developerAnnouncements/${annId}`;
  const scope = sanitizeAnnouncementScope(payload.targetScope);
  const targetStream =
    scope === 'stream' && isValidStreamId(payload.targetStream)
      ? payload.targetStream
      : '';
  const targetUid = scope === 'user' ? sanitizeDocId(payload.targetUid || '') : '';

  if (scope === 'stream' && !targetStream) {
    throw new Error('Select a valid academic stream for this broadcast.');
  }
  if (scope === 'user' && !payload.targetUid?.trim()) {
    throw new Error('Select a student recipient for this personal message.');
  }

  try {
    await setDoc(doc(db, 'developerAnnouncements', annId), {
      senderUid: adminUser.uid,
      senderName: clampNonEmpty(adminUser.displayName, 'Developer', 120),
      targetScope: scope,
      targetStream,
      targetUid,
      targetName: scope === 'user' ? clampStr(payload.targetName, 120) : '',
      targetEmail: scope === 'user' ? clampStr(payload.targetEmail, 254) : '',
      priority: sanitizeAnnouncementPriority(payload.priority),
      title: clampNonEmpty(payload.title, 'Developer announcement', 160),
      body: clampNonEmpty(payload.body, 'No details provided', 2000),
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return annId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAllDeveloperAnnouncementsForDeveloper(
  maxCount = 150,
): Promise<DeveloperAnnouncementRecord[]> {
  const safeLimit = clampInt(maxCount, 1, 300, 150);
  try {
    const snap = await getDocs(
      query(collection(db, 'developerAnnouncements'), limit(safeLimit)),
    );
    return snap.docs
      .map((docSnap) =>
        parseDeveloperAnnouncementDoc(
          docSnap.id,
          docSnap.data() as Record<string, unknown>,
        ),
      )
      .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'developerAnnouncements');
  }
}

export async function setDeveloperAnnouncementActiveByAdmin(
  announcementId: string,
  active: boolean,
): Promise<void> {
  const safeId = sanitizeDocId(announcementId);
  const path = `developerAnnouncements/${safeId}`;
  try {
    await updateDoc(doc(db, 'developerAnnouncements', safeId), {
      active: Boolean(active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDeveloperAnnouncementByAdmin(
  announcementId: string,
): Promise<void> {
  const safeId = sanitizeDocId(announcementId);
  const path = `developerAnnouncements/${safeId}`;
  try {
    // Best-effort cleanup of read receipt subcollection before deleting parent notice
    const readsSnap = await getDocs(
      query(collection(db, 'developerAnnouncements', safeId, 'reads'), limit(350)),
    ).catch(() => null);
    if (readsSnap && !readsSnap.empty) {
      const batch = writeBatch(db);
      readsSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit().catch(() => {
        // Proceed with deleting parent announcement even if child cleanup partially failed
      });
    }
    await deleteDoc(doc(db, 'developerAnnouncements', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Live student subscription to active developer announcements & personal direct messages.
 * Uses 3 bounded equality-only queries (zero composite indexes, 100% security-rule compliant)
 * and merges them into a single newest-first stream.
 */
export function subscribeToStudentDeveloperAnnouncements(
  uid: string,
  stream: StreamId,
  onChange: (records: DeveloperAnnouncementRecord[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const safeUid = sanitizeDocId(uid);
  const safeStream: StreamId = isValidStreamId(stream) ? stream : DEFAULT_PREFS.stream;

  const buckets: {
    all: DeveloperAnnouncementRecord[];
    stream: DeveloperAnnouncementRecord[];
    user: DeveloperAnnouncementRecord[];
  } = {
    all: [],
    stream: [],
    user: [],
  };

  const emitMerged = () => {
    const merged = new Map<string, DeveloperAnnouncementRecord>();
    [...buckets.all, ...buckets.stream, ...buckets.user].forEach((item) => {
      if (item.active) {
        merged.set(item.id, item);
      }
    });
    const sorted = Array.from(merged.values()).sort(
      (a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0),
    );
    onChange(sorted);
  };

  const handleErr = (err: unknown) => {
    try {
      handleFirestoreError(err, OperationType.LIST, 'developerAnnouncements');
    } catch (wrapped) {
      onError?.(wrapped);
    }
  };

  const unsubAll = onSnapshot(
    query(
      collection(db, 'developerAnnouncements'),
      where('active', '==', true),
      where('targetScope', '==', 'all'),
      limit(30),
    ),
    (snap) => {
      buckets.all = snap.docs.map((d) =>
        parseDeveloperAnnouncementDoc(d.id, d.data() as Record<string, unknown>),
      );
      emitMerged();
    },
    handleErr,
  );

  const unsubStream = onSnapshot(
    query(
      collection(db, 'developerAnnouncements'),
      where('active', '==', true),
      where('targetScope', '==', 'stream'),
      where('targetStream', '==', safeStream),
      limit(30),
    ),
    (snap) => {
      buckets.stream = snap.docs.map((d) =>
        parseDeveloperAnnouncementDoc(d.id, d.data() as Record<string, unknown>),
      );
      emitMerged();
    },
    handleErr,
  );

  const unsubUser = onSnapshot(
    query(
      collection(db, 'developerAnnouncements'),
      where('active', '==', true),
      where('targetScope', '==', 'user'),
      where('targetUid', '==', safeUid),
      limit(30),
    ),
    (snap) => {
      buckets.user = snap.docs.map((d) =>
        parseDeveloperAnnouncementDoc(d.id, d.data() as Record<string, unknown>),
      );
      emitMerged();
    },
    handleErr,
  );

  return () => {
    unsubAll();
    unsubStream();
    unsubUser();
  };
}

// ============================================================================
// Developer Storage Monitor & Cleanup Helpers (Admin-Only)
// ============================================================================

/** Firebase Spark free tier provides 1 GiB (1,024 MiB) of Firestore document storage. */
export const FIREBASE_FREE_STORAGE_BYTES = 1024 * 1024 * 1024;

export interface UserStorageBreakdown {
  profileBytes: number;
  conceptsBytes: number;
  conceptsCount: number;
  mistakesBytes: number;
  mistakesCount: number;
  backlogBytes: number;
  backlogCount: number;
  activityBytes: number;
  activityCount: number;
  messagesBytes: number;
  messagesCount: number;
  accessBytes: number;
  accessCount: number;
}

export interface UserStorageReport {
  uid: string;
  displayName: string;
  email: string;
  stream: StreamId;
  examTarget: ExamTarget;
  accessStatus: AccessStatus | 'none';
  hasProfile: boolean;
  storageQuotaKb: number;
  hasCustomQuota: boolean;
  totalBytes: number;
  totalDocs: number;
  breakdown: UserStorageBreakdown;
}

export interface FirestoreStorageSummary {
  scannedAtMs: number;
  freeTierBytes: number;
  totalUsedBytes: number;
  totalAllocatedBytes: number;
  remainingBytes: number;
  usedPercent: number;
  totalDocs: number;
  users: UserStorageReport[];
  isTruncated: boolean;
}

const utf8Encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

function utf8ByteLength(str: string): number {
  if (!str) return 0;
  if (utf8Encoder) return utf8Encoder.encode(str).length;
  return str.length * 2;
}

/**
 * Estimates Firestore storage bytes for a single value following Google Cloud
 * Firestore's documented storage size specification.
 */
function estimateFirestoreValueBytes(value: unknown): number {
  if (value === null || value === undefined) return 1;
  if (typeof value === 'boolean') return 1;
  if (typeof value === 'number') return 8;
  if (typeof value === 'string') return utf8ByteLength(value) + 1;
  if (value instanceof Date) return 8;

  if (Array.isArray(value)) {
    let total = 0;
    for (let i = 0; i < value.length; i += 1) {
      total += estimateFirestoreValueBytes(value[i]);
    }
    return total;
  }

  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    // Firestore Timestamp
    if (
      typeof obj.toMillis === 'function' ||
      (typeof obj.seconds === 'number' && typeof obj.nanoseconds === 'number')
    ) {
      return 8;
    }
    // Firestore GeoPoint
    if (typeof obj.latitude === 'number' && typeof obj.longitude === 'number') {
      return 16;
    }
    // Firestore DocumentReference
    if (typeof obj.path === 'string' && typeof obj.id === 'string' && obj.firestore) {
      return estimateDocNameBytes(obj.path);
    }
    // Plain map object
    let total = 0;
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined) continue;
      total += utf8ByteLength(k) + 1 + estimateFirestoreValueBytes(v);
    }
    return total;
  }

  return 0;
}

function estimateDocNameBytes(docPath: string): number {
  const segments = docPath.split('/').filter(Boolean);
  let total = 16;
  for (const seg of segments) {
    total += utf8ByteLength(seg) + 1;
  }
  return total;
}

export function estimateFirestoreDocBytes(
  docPath: string,
  data: Record<string, unknown>,
): number {
  return estimateDocNameBytes(docPath) + 32 + estimateFirestoreValueBytes(data);
}

export function formatBytesCompact(bytes: number): string {
  const safe = Math.max(0, bytes);
  if (safe >= 1024 * 1024) {
    return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
  }
  if (safe >= 1024) {
    return `${(safe / 1024).toFixed(1)} KB`;
  }
  return `${Math.round(safe)} B`;
}

export function formatMegabytes(bytes: number, decimals = 2): string {
  return `${(Math.max(0, bytes) / (1024 * 1024)).toFixed(decimals)} MB`;
}

export function formatStorageQuota(quotaKb: number): string {
  const safe = Math.max(0, Math.round(quotaKb));
  if (safe === 0) return '0 MB (Paused)';
  if (safe < 1024) return `${safe} KB`;
  const mb = safe / 1024;
  return Number.isInteger(mb) ? `${mb} MB` : `${mb.toFixed(1)} MB`;
}

/**
 * Estimates the logged-in user's current Firestore cloud footprint directly from
 * their in-memory AppState without issuing extra Firestore reads.
 */
export function estimateLocalStateCloudBytes(uid: string, state: AppState): number {
  const safeUid = sanitizeDocId(uid);
  const nowPlaceholder = new Date();
  let total = 0;

  // Profile document estimate
  total += estimateFirestoreDocBytes(`users/${safeUid}`, {
    uid: safeUid,
    stream: state.prefs.stream,
    reminderTime: state.rt,
    streak: state.st.streak,
    lastActiveDate: state.st.last,
    lastMistakeDate: state.st.lm,
    lastBacklogDate: state.st.lb,
    lastSub: state.st.lastSub || '',
    lastCh: state.st.lastCh || '',
    dailyGoal: state.prefs.dailyGoal,
    defaultSubject: state.prefs.defaultSubject,
    backlogAutoPrompt: state.prefs.backlogAutoPrompt,
    replaySound: state.prefs.replaySound,
    examTarget: state.prefs.examTarget,
    examDate: state.prefs.examDate,
    theme: state.prefs.theme,
    uiStyle: state.prefs.uiStyle,
    conceptsTotal: state.c.length,
    conceptsCompleted: 0,
    conceptsDue: 0,
    trapsTotal: state.m.length,
    trapsUnresolved: 0,
    latestBacklogTotal: 0,
    reviewsTotal: 0,
    activeDays: Object.keys(state.log).length,
    createdAt: nowPlaceholder,
    updatedAt: nowPlaceholder,
  });

  state.c.slice(0, 500).forEach((c) => {
    total += estimateFirestoreDocBytes(`users/${safeUid}/concepts/${sanitizeDocId(c.id)}`, {
      ownerId: safeUid,
      sub: c.sub,
      ch: c.ch,
      t: c.t,
      f: c.f,
      h: c.h,
      k: c.k,
      lr: c.lr,
      due: c.due,
      rc: c.rc,
      doneAt: c.doneAt || '',
      ...(c.diagram ? { diagram: c.diagram } : {}),
      createdAt: nowPlaceholder,
      updatedAt: nowPlaceholder,
    });
  });

  state.m.slice(0, 500).forEach((m) => {
    total += estimateFirestoreDocBytes(`users/${safeUid}/mistakes/${sanitizeDocId(m.id)}`, {
      ownerId: safeUid,
      sub: m.sub,
      ch: m.ch,
      cn: m.cn,
      cat: m.cat,
      what: m.what,
      rule: m.rule,
      sev: m.sev,
      createdAt: nowPlaceholder,
      updatedAt: nowPlaceholder,
    });
  });

  state.bl.slice(0, 365).forEach((b) => {
    total += estimateFirestoreDocBytes(`users/${safeUid}/backlogLogs/${b.date}`, {
      ownerId: safeUid,
      date: b.date,
      bySub: b.bySub,
      physics: b.bySub.Physics || 0,
      physicalChem: b.bySub['Physical Chem'] || 0,
      organicChem: b.bySub['Organic Chem'] || 0,
      inorganicChem: b.bySub['Inorganic Chem'] || 0,
      maths: b.bySub.Maths || 0,
      total: b.total,
      note: b.note || '',
      createdAt: nowPlaceholder,
      updatedAt: nowPlaceholder,
    });
  });

  Object.entries(state.log)
    .filter(([, count]) => count > 0)
    .slice(0, 365)
    .forEach(([dateKey, count]) => {
      total += estimateFirestoreDocBytes(`users/${safeUid}/activityLogs/${dateKey}`, {
        ownerId: safeUid,
        date: dateKey,
        count,
        createdAt: nowPlaceholder,
        updatedAt: nowPlaceholder,
      });
    });

  return total;
}

function createEmptyStorageBreakdown(): UserStorageBreakdown {
  return {
    profileBytes: 0,
    conceptsBytes: 0,
    conceptsCount: 0,
    mistakesBytes: 0,
    mistakesCount: 0,
    backlogBytes: 0,
    backlogCount: 0,
    activityBytes: 0,
    activityCount: 0,
    messagesBytes: 0,
    messagesCount: 0,
    accessBytes: 0,
    accessCount: 0,
  };
}

/**
 * Admin-only on-demand scan of Firestore documents across /users (plus 4 study
 * subcollections), /accessControl, and /developerMessages to compute per-user
 * MB storage usage and remaining Firebase Spark free-tier capacity.
 */
export async function scanFirestoreStorageForDeveloper(
  maxUsers = 150,
): Promise<FirestoreStorageSummary> {
  const safeMaxUsers = clampInt(maxUsers, 1, 300, 150);
  const accessLimit = 250;
  const messagesLimit = 300;
  const subDocLimit = 400;

  let isTruncated = false;

  const [usersSnap, accessSnap, messagesSnap] = await Promise.all([
    getDocs(query(collection(db, 'users'), limit(safeMaxUsers))).catch((error) =>
      handleFirestoreError(error, OperationType.LIST, 'users'),
    ),
    getDocs(query(collection(db, 'accessControl'), limit(accessLimit))).catch((error) =>
      handleFirestoreError(error, OperationType.LIST, 'accessControl'),
    ),
    getDocs(query(collection(db, 'developerMessages'), limit(messagesLimit))).catch((error) =>
      handleFirestoreError(error, OperationType.LIST, 'developerMessages'),
    ),
  ]);

  if (
    usersSnap.size >= safeMaxUsers ||
    accessSnap.size >= accessLimit ||
    messagesSnap.size >= messagesLimit
  ) {
    isTruncated = true;
  }

  const reportMap = new Map<string, UserStorageReport>();

  const ensureReport = (uid: string): UserStorageReport => {
    let existing = reportMap.get(uid);
    if (!existing) {
      existing = {
        uid,
        displayName: 'Student',
        email: '',
        stream: DEFAULT_PREFS.stream,
        examTarget: DEFAULT_PREFS.examTarget,
        accessStatus: 'none',
        hasProfile: false,
        storageQuotaKb: DEFAULT_USER_STORAGE_QUOTA_KB,
        hasCustomQuota: false,
        totalBytes: 0,
        totalDocs: 0,
        breakdown: createEmptyStorageBreakdown(),
      };
      reportMap.set(uid, existing);
    }
    return existing;
  };

  // 1. Access control records
  accessSnap.docs.forEach((docSnap) => {
    const data = docSnap.data() as Record<string, unknown>;
    const rec = parseAccessControlDoc(docSnap.id, data);
    const report = ensureReport(rec.uid);
    const bytes = estimateFirestoreDocBytes(`accessControl/${docSnap.id}`, data);
    report.displayName = rec.displayName || report.displayName;
    report.email = rec.email || report.email;
    report.stream = rec.stream;
    report.examTarget = rec.examTarget;
    report.accessStatus = rec.status;
    report.storageQuotaKb = rec.storageQuotaKb;
    report.hasCustomQuota = typeof data.storageQuotaKb === 'number';
    report.breakdown.accessBytes += bytes;
    report.breakdown.accessCount += 1;
    report.totalBytes += bytes;
    report.totalDocs += 1;
  });

  // 2. User profiles
  const profileUids: string[] = [];
  usersSnap.docs.forEach((docSnap) => {
    const uid = docSnap.id;
    const data = docSnap.data() as Record<string, unknown>;
    const report = ensureReport(uid);
    const bytes = estimateFirestoreDocBytes(`users/${uid}`, data);
    const rawExam = sanitizeExamTarget(data.examTarget);
    const rawStream = isValidStreamId(data.stream)
      ? data.stream
      : inferStreamFromExam(rawExam);
    const displayName = clampStr(data.displayName, 120).trim();
    const email = clampStr(data.email, 200).trim();

    if (displayName) report.displayName = displayName;
    if (email) report.email = email;
    report.stream = rawStream;
    report.examTarget = coerceExamForStream(rawStream, rawExam);
    report.hasProfile = true;
    report.breakdown.profileBytes += bytes;
    report.totalBytes += bytes;
    report.totalDocs += 1;
    profileUids.push(uid);
  });

  // 3. Developer messages attributed to each sender
  messagesSnap.docs.forEach((docSnap) => {
    const data = docSnap.data() as Record<string, unknown>;
    const msg = parseDeveloperMessageDoc(docSnap.id, data);
    const uid = msg.ownerId || 'unknown';
    const report = ensureReport(uid);
    const bytes = estimateFirestoreDocBytes(`developerMessages/${docSnap.id}`, data);
    if (report.displayName === 'Student' && msg.senderName) {
      report.displayName = msg.senderName;
    }
    if (!report.email && msg.senderEmail) {
      report.email = msg.senderEmail;
    }
    report.breakdown.messagesBytes += bytes;
    report.breakdown.messagesCount += 1;
    report.totalBytes += bytes;
    report.totalDocs += 1;
  });

  // 4. Scan subcollections for every user with a profile (batched in groups of 6)
  const batchSize = 6;
  for (let i = 0; i < profileUids.length; i += batchSize) {
    const slice = profileUids.slice(i, i + batchSize);
    await Promise.all(
      slice.map(async (uid) => {
        const report = ensureReport(uid);
        const [conceptsSnap, mistakesSnap, backlogSnap, activitySnap] = await Promise.all([
          getDocs(
            query(collection(db, 'users', uid, 'concepts'), limit(subDocLimit)),
          ).catch((error) =>
            handleFirestoreError(error, OperationType.LIST, `users/${uid}/concepts`),
          ),
          getDocs(
            query(collection(db, 'users', uid, 'mistakes'), limit(subDocLimit)),
          ).catch((error) =>
            handleFirestoreError(error, OperationType.LIST, `users/${uid}/mistakes`),
          ),
          getDocs(
            query(collection(db, 'users', uid, 'backlogLogs'), limit(subDocLimit)),
          ).catch((error) =>
            handleFirestoreError(error, OperationType.LIST, `users/${uid}/backlogLogs`),
          ),
          getDocs(
            query(collection(db, 'users', uid, 'activityLogs'), limit(subDocLimit)),
          ).catch((error) =>
            handleFirestoreError(error, OperationType.LIST, `users/${uid}/activityLogs`),
          ),
        ]);

        if (
          conceptsSnap.size >= subDocLimit ||
          mistakesSnap.size >= subDocLimit ||
          backlogSnap.size >= subDocLimit ||
          activitySnap.size >= subDocLimit
        ) {
          isTruncated = true;
        }

        conceptsSnap.docs.forEach((d) => {
          const bytes = estimateFirestoreDocBytes(
            `users/${uid}/concepts/${d.id}`,
            d.data() as Record<string, unknown>,
          );
          report.breakdown.conceptsBytes += bytes;
          report.breakdown.conceptsCount += 1;
          report.totalBytes += bytes;
          report.totalDocs += 1;
        });

        mistakesSnap.docs.forEach((d) => {
          const bytes = estimateFirestoreDocBytes(
            `users/${uid}/mistakes/${d.id}`,
            d.data() as Record<string, unknown>,
          );
          report.breakdown.mistakesBytes += bytes;
          report.breakdown.mistakesCount += 1;
          report.totalBytes += bytes;
          report.totalDocs += 1;
        });

        backlogSnap.docs.forEach((d) => {
          const bytes = estimateFirestoreDocBytes(
            `users/${uid}/backlogLogs/${d.id}`,
            d.data() as Record<string, unknown>,
          );
          report.breakdown.backlogBytes += bytes;
          report.breakdown.backlogCount += 1;
          report.totalBytes += bytes;
          report.totalDocs += 1;
        });

        activitySnap.docs.forEach((d) => {
          const bytes = estimateFirestoreDocBytes(
            `users/${uid}/activityLogs/${d.id}`,
            d.data() as Record<string, unknown>,
          );
          report.breakdown.activityBytes += bytes;
          report.breakdown.activityCount += 1;
          report.totalBytes += bytes;
          report.totalDocs += 1;
        });
      }),
    );
  }

  const users = Array.from(reportMap.values()).sort(
    (a, b) => b.totalBytes - a.totalBytes || b.totalDocs - a.totalDocs,
  );

  let totalUsedBytes = 0;
  let totalAllocatedBytes = 0;
  let totalDocs = 0;
  users.forEach((u) => {
    totalUsedBytes += u.totalBytes;
    totalDocs += u.totalDocs;
    if (u.email.toLowerCase() !== DEVELOPER_ADMIN_EMAIL) {
      totalAllocatedBytes += Math.max(0, u.storageQuotaKb) * 1024;
    }
  });

  const remainingBytes = Math.max(0, FIREBASE_FREE_STORAGE_BYTES - totalUsedBytes);
  const usedPercent = Math.min(
    100,
    (totalUsedBytes / FIREBASE_FREE_STORAGE_BYTES) * 100,
  );

  return {
    scannedAtMs: Date.now(),
    freeTierBytes: FIREBASE_FREE_STORAGE_BYTES,
    totalUsedBytes,
    totalAllocatedBytes,
    remainingBytes,
    usedPercent,
    totalDocs,
    users,
    isTruncated,
  };
}

async function deleteSubcollectionInChunks(
  uid: string,
  subName: 'concepts' | 'mistakes' | 'backlogLogs' | 'activityLogs',
): Promise<number> {
  const safeUid = sanitizeDocId(uid);
  const colPath = `users/${safeUid}/${subName}`;
  let totalDeleted = 0;

  while (true) {
    let snap;
    try {
      snap = await getDocs(
        query(collection(db, 'users', safeUid, subName), limit(350)),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
    if (!snap || snap.empty) break;

    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, colPath);
    }
    totalDeleted += snap.size;
    if (snap.size < 350) break;
  }

  return totalDeleted;
}

/**
 * Admin-only: Deletes a user's study subcollections (concepts, mistakes,
 * backlogLogs, activityLogs) and profile document (/users/{uid}) to free
 * Firestore storage. Preserves their /accessControl status.
 */
export async function deleteUserStudyDataByDeveloper(
  targetUid: string,
): Promise<{ deletedDocs: number }> {
  const safeUid = sanitizeDocId(targetUid);
  let deletedDocs = 0;

  deletedDocs += await deleteSubcollectionInChunks(safeUid, 'concepts');
  deletedDocs += await deleteSubcollectionInChunks(safeUid, 'mistakes');
  deletedDocs += await deleteSubcollectionInChunks(safeUid, 'backlogLogs');
  deletedDocs += await deleteSubcollectionInChunks(safeUid, 'activityLogs');

  const userRef = doc(db, 'users', safeUid);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      await deleteDoc(userRef);
      deletedDocs += 1;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${safeUid}`);
  }

  return { deletedDocs };
}

/**
 * Admin-only: Deletes all /developerMessages created by a specific user.
 */
export async function deleteUserMessagesByDeveloper(
  targetUid: string,
): Promise<{ deletedDocs: number }> {
  const safeUid = sanitizeDocId(targetUid);
  let deletedDocs = 0;

  while (true) {
    let snap;
    try {
      snap = await getDocs(
        query(
          collection(db, 'developerMessages'),
          where('ownerId', '==', safeUid),
          limit(350),
        ),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'developerMessages');
    }
    if (!snap || snap.empty) break;

    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'developerMessages');
    }
    deletedDocs += snap.size;
    if (snap.size < 350) break;
  }

  return { deletedDocs };
}

/**
 * Admin-only: Deletes all study data, developer messages, and optionally the
 * /accessControl record for a given user.
 */
export async function deleteAllUserDataByDeveloper(
  targetUid: string,
  includeAccessRecord = false,
): Promise<{ deletedDocs: number }> {
  const safeUid = sanitizeDocId(targetUid);
  let deletedDocs = 0;

  const studyRes = await deleteUserStudyDataByDeveloper(safeUid);
  deletedDocs += studyRes.deletedDocs;

  const msgRes = await deleteUserMessagesByDeveloper(safeUid);
  deletedDocs += msgRes.deletedDocs;

  if (includeAccessRecord) {
    const accessRef = doc(db, 'accessControl', safeUid);
    try {
      const snap = await getDoc(accessRef);
      if (snap.exists()) {
        await deleteDoc(accessRef);
        deletedDocs += 1;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `accessControl/${safeUid}`);
    }
  }

  return { deletedDocs };
}

// ============================================================================
// Read-Only Backlog Widget Feed Helpers (KWGT / Android Home-Screen Widgets)
// ============================================================================

const WIDGET_TOKEN_REGEX = /^wf_[a-f0-9]{48}$/;
const WIDGET_HISTORY_ENTRY_REGEX = /^(\d{4}-\d{2}-\d{2}):(\d{1,4})$/;

export function isValidWidgetFeedToken(token: string): boolean {
  return WIDGET_TOKEN_REGEX.test(token);
}

export function generateWidgetFeedToken(): string {
  const bytes = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    throw new Error('Secure random generator is unavailable in this browser.');
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `wf_${hex}`;
}

export function buildWidgetFeedSnapshot(state: AppState): {
  total: number;
  date: string;
  streamLabel: string;
  bySub: Partial<Record<Subject, number>>;
  topSubject: Subject | '';
  topCount: number;
  history: Array<{ date: string; total: number }>;
  historyRaw: string[];
  subHistory: Array<{ date: string; bySub: Partial<Record<Subject, number>> }>;
  subHistoryRaw: string[];
} {
  const sorted = [...state.bl]
    .filter((entry) => DATE_REGEX.test(entry.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted.length > 0 ? sorted[sorted.length - 1] : null;
  const streamSubjects = getSubjectsForStream(state.prefs.stream);
  const bySub: Partial<Record<Subject, number>> = {};

  streamSubjects.forEach((sub) => {
    const raw = latest?.bySub?.[sub] ?? 0;
    bySub[sub] = clampInt(raw, 0, 999, 0);
  });

  if (latest?.bySub) {
    Object.entries(latest.bySub).forEach(([subKey, val]) => {
      if (ALL_SUBJECTS.includes(subKey as Subject) && !(subKey in bySub)) {
        const clamped = clampInt(val, 0, 999, 0);
        if (clamped > 0) {
          bySub[subKey as Subject] = clamped;
        }
      }
    });
  }

  let topSubject: Subject | '' = '';
  let topCount = 0;
  Object.entries(bySub).forEach(([subKey, count]) => {
    const n = count ?? 0;
    if (n > topCount) {
      topCount = n;
      topSubject = subKey as Subject;
    }
  });

  const total = clampInt(sumSubjectCounts(bySub), 0, 9990, 0);
  const streamLabel = clampStr(getStreamConfig(state.prefs.stream).shortLabel, 60);
  const date = latest?.date && DATE_REGEX.test(latest.date) ? latest.date : '';

  const recent = sorted.slice(-30);
  const history = recent.map((entry) => ({
    date: entry.date,
    total: clampInt(entry.total, 0, 9990, 0),
  }));
  const historyRaw = history.map((h) => `${h.date}:${h.total}`);

  const subHistory: Array<{ date: string; bySub: Partial<Record<Subject, number>> }> = [];
  const subHistoryRaw: string[] = [];
  recent.forEach((entry) => {
    const cleanMap: Partial<Record<Subject, number>> = {};
    const pairs: string[] = [];
    const entrySubs = entry.bySub ?? {};
    streamSubjects.forEach((sub) => {
      const val = clampInt(entrySubs[sub] ?? 0, 0, 999, 0);
      cleanMap[sub] = val;
      pairs.push(`${sub}=${val}`);
    });
    Object.entries(entrySubs).forEach(([subKey, rawVal]) => {
      if (ALL_SUBJECTS.includes(subKey as Subject) && !(subKey in cleanMap)) {
        const val = clampInt(rawVal, 0, 999, 0);
        if (val > 0) {
          cleanMap[subKey as Subject] = val;
          pairs.push(`${subKey}=${val}`);
        }
      }
    });
    const encoded = `${entry.date}|${pairs.join(',')}`.slice(0, 400);
    subHistory.push({ date: entry.date, bySub: cleanMap });
    subHistoryRaw.push(encoded);
  });

  return {
    total,
    date,
    streamLabel,
    bySub,
    topSubject,
    topCount: clampInt(topCount, 0, 999, 0),
    history,
    historyRaw,
    subHistory,
    subHistoryRaw,
  };
}

const WIDGET_SUB_HISTORY_ENTRY_REGEX = /^(\d{4}-\d{2}-\d{2})\|(.*)$/;

function parseWidgetHistory(raw: unknown): Array<{ date: string; total: number }> {
  if (!Array.isArray(raw)) return [];
  const parsed: Array<{ date: string; total: number }> = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const match = WIDGET_HISTORY_ENTRY_REGEX.exec(item.trim());
    if (!match) continue;
    parsed.push({
      date: match[1],
      total: clampInt(match[2], 0, 9990, 0),
    });
  }
  return parsed.sort((a, b) => a.date.localeCompare(b.date)).slice(-30);
}

function parseWidgetSubHistory(
  raw: unknown,
): Array<{ date: string; bySub: Partial<Record<Subject, number>> }> {
  if (!Array.isArray(raw)) return [];
  const parsed: Array<{ date: string; bySub: Partial<Record<Subject, number>> }> = [];
  for (const item of raw) {
    if (typeof item !== 'string' || item.length > 400) continue;
    const match = WIDGET_SUB_HISTORY_ENTRY_REGEX.exec(item.trim());
    if (!match) continue;
    const bySub: Partial<Record<Subject, number>> = {};
    if (match[2]) {
      for (const pair of match[2].split(',')) {
        const eqIdx = pair.indexOf('=');
        if (eqIdx <= 0) continue;
        const subName = pair.slice(0, eqIdx).trim();
        const valStr = pair.slice(eqIdx + 1).trim();
        if (ALL_SUBJECTS.includes(subName as Subject)) {
          bySub[subName as Subject] = clampInt(valStr, 0, 999, 0);
        }
      }
    }
    parsed.push({ date: match[1], bySub });
  }
  return parsed.sort((a, b) => a.date.localeCompare(b.date)).slice(-30);
}

function parseWidgetFeedDoc(
  token: string,
  data: Record<string, unknown>,
): WidgetFeedRecord {
  const bySub: Partial<Record<Subject, number>> = {};
  if (data.bySub && typeof data.bySub === 'object') {
    Object.entries(data.bySub as Record<string, unknown>).forEach(([k, v]) => {
      if (ALL_SUBJECTS.includes(k as Subject)) {
        bySub[k as Subject] = clampInt(v, 0, 999, 0);
      }
    });
  }
  const rawTop = typeof data.topSubject === 'string' ? data.topSubject : '';
  const topSubject: Subject | '' = ALL_SUBJECTS.includes(rawTop as Subject)
    ? (rawTop as Subject)
    : '';

  return {
    token,
    ownerId: clampStr(data.ownerId, 128),
    total: clampInt(data.total, 0, 9990, 0),
    date: sanitizeOptionalDate(data.date),
    streamLabel: clampStr(data.streamLabel, 60),
    bySub,
    topSubject,
    topCount: clampInt(data.topCount, 0, 999, 0),
    history: parseWidgetHistory(data.history),
    subHistory: parseWidgetSubHistory(data.subHistory),
    createdAtMs: parseTimestampMs(data.createdAt),
    updatedAtMs: parseTimestampMs(data.updatedAt),
  };
}

export async function fetchMyWidgetFeed(
  uid: string,
): Promise<WidgetFeedRecord | null> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'widgetFeeds'),
        where('ownerId', '==', uid),
        limit(1),
      ),
    );
    if (snap.empty) return null;
    const docSnap = snap.docs[0];
    return parseWidgetFeedDoc(
      docSnap.id,
      docSnap.data() as Record<string, unknown>,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'widgetFeeds');
  }
}

export async function createWidgetFeedInCloud(
  uid: string,
  state: AppState,
): Promise<WidgetFeedRecord> {
  const token = generateWidgetFeedToken();
  const path = `widgetFeeds/${token}`;
  const snapshot = buildWidgetFeedSnapshot(state);

  try {
    await setDoc(doc(db, 'widgetFeeds', token), {
      ownerId: uid,
      total: snapshot.total,
      date: snapshot.date,
      streamLabel: snapshot.streamLabel,
      bySub: snapshot.bySub,
      topSubject: snapshot.topSubject,
      topCount: snapshot.topCount,
      history: snapshot.historyRaw,
      subHistory: snapshot.subHistoryRaw,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      token,
      ownerId: uid,
      total: snapshot.total,
      date: snapshot.date,
      streamLabel: snapshot.streamLabel,
      bySub: snapshot.bySub,
      topSubject: snapshot.topSubject,
      topCount: snapshot.topCount,
      history: snapshot.history,
      subHistory: snapshot.subHistory,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncWidgetFeedInCloud(
  token: string,
  state: AppState,
): Promise<WidgetFeedRecord | null> {
  if (!isValidWidgetFeedToken(token)) return null;
  const path = `widgetFeeds/${token}`;
  const snapshot = buildWidgetFeedSnapshot(state);

  try {
    await updateDoc(doc(db, 'widgetFeeds', token), {
      total: snapshot.total,
      date: snapshot.date,
      streamLabel: snapshot.streamLabel,
      bySub: snapshot.bySub,
      topSubject: snapshot.topSubject,
      topCount: snapshot.topCount,
      history: snapshot.historyRaw,
      subHistory: snapshot.subHistoryRaw,
      updatedAt: serverTimestamp(),
    });
    return {
      token,
      ownerId: '',
      total: snapshot.total,
      date: snapshot.date,
      streamLabel: snapshot.streamLabel,
      bySub: snapshot.bySub,
      topSubject: snapshot.topSubject,
      topCount: snapshot.topCount,
      history: snapshot.history,
      subHistory: snapshot.subHistory,
      createdAtMs: null,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWidgetFeedInCloud(token: string): Promise<void> {
  if (!isValidWidgetFeedToken(token)) return;
  const path = `widgetFeeds/${token}`;
  try {
    await deleteDoc(doc(db, 'widgetFeeds', token));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function rotateWidgetFeedInCloud(
  uid: string,
  oldToken: string | null,
  state: AppState,
): Promise<WidgetFeedRecord> {
  const nextFeed = await createWidgetFeedInCloud(uid, state);
  if (oldToken && isValidWidgetFeedToken(oldToken) && oldToken !== nextFeed.token) {
    await deleteWidgetFeedInCloud(oldToken).catch(() => {
      // Old token cleanup best-effort; new token is already active
    });
  }
  return nextFeed;
}

// ============================================================================
// App Config: Developer-Managed Hidden/Deleted Previous What's New Releases
// ============================================================================
const CHANGELOG_VERSION_REGEX = /^[a-zA-Z0-9._-]{1,24}$/;

function sanitizeHiddenVersions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!CHANGELOG_VERSION_REGEX.test(trimmed)) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= 50) break;
  }
  return out;
}

export function subscribeToHiddenChangelogVersions(
  onUpdate: (versions: string[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const path = 'appConfig/changelog';
  const ref = doc(db, 'appConfig', 'changelog');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate([]);
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      onUpdate(sanitizeHiddenVersions(d.hiddenVersions));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (handled) {
        onError?.(handled);
      }
    },
  );
}

export async function saveHiddenChangelogVersionsByDeveloper(
  adminUser: User,
  versions: string[],
): Promise<string[]> {
  const path = 'appConfig/changelog';
  const safeVersions = sanitizeHiddenVersions(versions);
  const updatedBy = clampStr(adminUser.email || adminUser.uid, 254);
  try {
    await setDoc(doc(db, 'appConfig', 'changelog'), {
      hiddenVersions: safeVersions,
      updatedBy,
      updatedAt: serverTimestamp(),
    });
    return safeVersions;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ============================================================================
// Web Push Subscriptions (Per-Device Background Notifications)
// ============================================================================

export async function upsertPushSubscriptionInCloud(
  user: User,
  stream: StreamId,
  payload: {
    subId: string;
    endpoint: string;
    p256dh: string;
    auth: string;
  },
): Promise<void> {
  const safeSubId = sanitizeDocId(payload.subId);
  const safeUid = sanitizeDocId(user.uid);
  const safeStream: StreamId = isValidStreamId(stream) ? stream : DEFAULT_PREFS.stream;
  const endpoint = clampStr(payload.endpoint, 1024);
  const p256dh = clampStr(payload.p256dh, 256);
  const auth = clampStr(payload.auth, 128);
  if (!endpoint.startsWith('https://') || p256dh.length < 16 || auth.length < 8) {
    throw new Error('Invalid push subscription returned by this browser.');
  }

  const path = `pushSubscriptions/${safeSubId}`;
  const ref = doc(db, 'pushSubscriptions', safeSubId);
  try {
    try {
      await setDoc(ref, {
        ownerId: safeUid,
        stream: safeStream,
        endpoint,
        p256dh,
        auth,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      await updateDoc(ref, {
        stream: safeStream,
        endpoint,
        p256dh,
        auth,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePushSubscriptionInCloud(subId: string): Promise<void> {
  const safeSubId = sanitizeDocId(subId);
  const path = `pushSubscriptions/${safeSubId}`;
  try {
    await deleteDoc(doc(db, 'pushSubscriptions', safeSubId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Announcement Read Receipts ("Seen by")
// ============================================================================

export async function recordAnnouncementReadInCloud(
  user: User,
  announcementId: string,
  stream: StreamId,
): Promise<void> {
  const safeAnnId = sanitizeDocId(announcementId);
  const safeUid = sanitizeDocId(user.uid);
  const safeStream: StreamId = isValidStreamId(stream) ? stream : DEFAULT_PREFS.stream;
  const displayName = clampStr(user.displayName || user.email?.split('@')[0] || 'Student', 120);
  const email = clampStr(user.email || '', 254);

  const path = `developerAnnouncements/${safeAnnId}/reads/${safeUid}`;
  try {
    await setDoc(doc(db, 'developerAnnouncements', safeAnnId, 'reads', safeUid), {
      uid: safeUid,
      displayName,
      email,
      stream: safeStream,
      readAt: serverTimestamp(),
    });
  } catch {
    // Immutable create: silently ignore if receipt already exists or user is offline
  }
}

export async function fetchAnnouncementReadsForDeveloper(
  announcementId: string,
  maxRows = 150,
): Promise<AnnouncementReadRecord[]> {
  const safeAnnId = sanitizeDocId(announcementId);
  const safeLimit = clampInt(maxRows, 1, 300, 150);
  const path = `developerAnnouncements/${safeAnnId}/reads`;
  try {
    const snap = await getDocs(
      query(collection(db, 'developerAnnouncements', safeAnnId, 'reads'), limit(safeLimit)),
    );
    const items: AnnouncementReadRecord[] = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const rawStream = typeof data.stream === 'string' ? data.stream : '';
      return {
        uid: clampStr(data.uid || d.id, 128),
        displayName: clampStr(data.displayName || 'Student', 120),
        email: clampStr(data.email || '', 254),
        stream: isValidStreamId(rawStream) ? rawStream : DEFAULT_PREFS.stream,
        readAtMs: parseTimestampMs(data.readAt),
      };
    });
    return items.sort((a, b) => (b.readAtMs ?? 0) - (a.readAtMs ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}


