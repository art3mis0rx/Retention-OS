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
  AppState,
  BacklogEntry,
  Concept,
  DeveloperMessageRecord,
  DeveloperMessageStatus,
  DeveloperMessageType,
  ExamTarget,
  Mistake,
  MistakeCategory,
  Severity,
  Subject,
  ThemeMode,
  UiStyle,
} from '../types';
import {
  DEFAULT_PREFS,
  MISTAKE_CATEGORIES,
  SUBJECTS,
  emptySubjectCounts,
  getDueConcepts,
  sumSubjectCounts,
} from './scheduler';

export const DEVELOPER_ADMIN_EMAIL = 'abhisheknvs1744@gmail.com';

export function isDeveloperAccount(user: User | null): boolean {
  return Boolean(
    user &&
      typeof user.email === 'string' &&
      user.email.toLowerCase() === DEVELOPER_ADMIN_EMAIL,
  );
}

export interface DeveloperUserSummary {
  uid: string;
  email: string;
  displayName: string;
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
const EXAM_TARGETS: ExamTarget[] = ['JEE Main', 'JEE Advanced', 'Both'];
const SEVERITIES: Severity[] = ['HIGH', 'MED', 'FIXED'];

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

function sanitizeSubject(val: unknown): Subject {
  return SUBJECTS.includes(val as Subject) ? (val as Subject) : 'Physics';
}

function sanitizeOptionalSubject(val: unknown): Subject | '' {
  return SUBJECTS.includes(val as Subject) ? (val as Subject) : '';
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
  return EXAM_TARGETS.includes(val as ExamTarget) ? (val as ExamTarget) : 'JEE Main';
}

function sanitizeTheme(val: unknown): ThemeMode {
  return val === 'dark' ? 'dark' : 'light';
}

function sanitizeUiStyle(val: unknown): UiStyle {
  return val === 'material-you' ? 'material-you' : 'liquid-glass';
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
    backlogTotal = clampInt(latest?.total ?? 0, 0, 4995, 0);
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
  const base = {
    uid: user.uid,
    email: clampStr(user.email, 254),
    displayName: clampStr(user.displayName, 120),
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

function buildBacklogPayload(uid: string, entry: BacklogEntry, isCreate: boolean) {
  const physics = clampInt(entry.bySub?.Physics, 0, 999, 0);
  const physicalChem = clampInt(entry.bySub?.['Physical Chem'], 0, 999, 0);
  const organicChem = clampInt(entry.bySub?.['Organic Chem'], 0, 999, 0);
  const inorganicChem = clampInt(entry.bySub?.['Inorganic Chem'], 0, 999, 0);
  const maths = clampInt(entry.bySub?.Maths, 0, 999, 0);
  const total = physics + physicalChem + organicChem + inorganicChem + maths;

  const base = {
    ownerId: uid,
    date: entry.date,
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
      const d = docSnap.data();
      const bySub: Record<Subject, number> = {
        ...emptySubjectCounts(),
        Physics: clampInt(d.physics, 0, 999, 0),
        'Physical Chem': clampInt(d.physicalChem, 0, 999, 0),
        'Organic Chem': clampInt(d.organicChem, 0, 999, 0),
        'Inorganic Chem': clampInt(d.inorganicChem, 0, 999, 0),
        Maths: clampInt(d.maths, 0, 999, 0),
      };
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
      examTarget: sanitizeExamTarget(profileData.examTarget),
      examDate: sanitizeOptionalDate(profileData.examDate),
      theme: sanitizeTheme(profileData.theme),
      uiStyle: sanitizeUiStyle(profileData.uiStyle),
    },
  };

  // Backfill summary performance metrics on legacy profile documents once
  if (typeof profileData.conceptsTotal !== 'number') {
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
        const { uid: _u, ...updateFields } = buildUserProfilePayload(user, state, false);
        void _u;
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

  await migrateStateToCloud(user, nextState, false);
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
): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      email: clampStr(user.email, 254),
      displayName: clampStr(user.displayName, 120),
      reminderTime: sanitizeTimeHHMM(rt),
      dailyGoal: clampInt(prefs.dailyGoal, 1, 100, DEFAULT_PREFS.dailyGoal),
      defaultSubject: sanitizeSubject(prefs.defaultSubject),
      backlogAutoPrompt: Boolean(prefs.backlogAutoPrompt),
      replaySound: Boolean(prefs.replaySound),
      examTarget: sanitizeExamTarget(prefs.examTarget),
      examDate: sanitizeOptionalDate(prefs.examDate),
      theme: sanitizeTheme(prefs.theme),
      uiStyle: sanitizeUiStyle(prefs.uiStyle),
      updatedAt: serverTimestamp(),
    });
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
      return {
        uid: docSnap.id,
        email: clampStr(d.email, 254),
        displayName: clampStr(d.displayName, 120) || 'Unnamed Learner',
        examTarget: sanitizeExamTarget(d.examTarget),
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
        backlogTotal: clampInt(d.backlogTotal, 0, 4995, 0),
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
      const d = docSnap.data();
      const bySub: Record<Subject, number> = {
        ...emptySubjectCounts(),
        Physics: clampInt(d.physics, 0, 999, 0),
        'Physical Chem': clampInt(d.physicalChem, 0, 999, 0),
        'Organic Chem': clampInt(d.organicChem, 0, 999, 0),
        'Inorganic Chem': clampInt(d.inorganicChem, 0, 999, 0),
        Maths: clampInt(d.maths, 0, 999, 0),
      };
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

function parseAccessControlDoc(uid: string, d: Record<string, unknown>): AccessControlRecord {
  return {
    uid,
    email: clampStr(d.email, 254),
    displayName: clampStr(d.displayName, 120) || 'Student',
    examTarget: sanitizeExamTarget(d.examTarget),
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
  payload: { displayName: string; examTarget: ExamTarget; note: string },
): Promise<void> {
  const safeUid = sanitizeDocId(user.uid);
  const path = `accessControl/${safeUid}`;
  const ref = doc(db, 'accessControl', safeUid);

  const safeName = clampNonEmpty(payload.displayName || user.displayName, 'Student', 120);
  const safeTarget = sanitizeExamTarget(payload.examTarget);
  const safeNote = clampStr(payload.note, 500);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (existingData.status === 'rejected') {
        await updateDoc(ref, {
          displayName: safeName,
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
      examTarget: safeTarget,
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
      byUid.set(docSnap.id, {
        uid: docSnap.id,
        email,
        displayName: clampStr(d.displayName, 120) || 'Legacy Learner',
        examTarget: sanitizeExamTarget(d.examTarget),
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
        examTarget: sanitizeExamTarget(target.examTarget),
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
