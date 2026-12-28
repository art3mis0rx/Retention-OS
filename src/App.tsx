import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  BookOpen,
  Code2,
  Database,
  Flame,
  Home,
  Info,
  Layers,
  Library,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings,
  Sigma,
  Sun,
  TrendingDown,
  TriangleAlert,
  X,
  Zap,
} from 'lucide-react';
import backdropDiamondLight from './assets/images/backdrop_diamond_light_1795818472218.jpg';
import backdropDiamondDark from './assets/images/backdrop_diamond_dark_1795818471982.jpg';
import type {
  AccessControlRecord,
  AppState,
  BacklogEntry,
  Concept,
  DeveloperAnnouncementRecord,
  DrillItem,
  DrillSession,
  Mistake,
  MistakeCategory,
  QuizQuestion,
  ReviewSession,
  Severity,
  Subject,
  TrapPrefill,
  UserPreferences,
  ViewId,
} from './types';
import {
  DEFAULT_PREFS,
  SUBJECTS,
  addDays,
  bumpStreakAndLog,
  createSeedState,
  emptySubjectCounts,
  getDueConcepts,
  getMaterialYouPalette,
  getUiThemeDefinition,
  loadState,
  saveState,
  shuffleArray,
  sumSubjectCounts,
  todayISO,
  uid,
} from './utils/scheduler';
import {
  coerceExamForStream,
  formatExamLabel,
  getBrandPrefix,
  getStreamConfig,
  getSubjectsForStream,
  isJeeExamTarget,
} from './utils/streams';
import { HomeView } from './components/HomeView';
import { ReviewSessionView } from './components/ReviewSessionView';
import { VaultView, type VaultTab } from './components/VaultView';
import { ChapterRevisionView } from './components/ChapterRevisionView';
import { MistakesView } from './components/MistakesView';
import { BacklogView } from './components/BacklogView';
import { DrillView } from './components/DrillView';
import { PlaybookView } from './components/PlaybookView';
import { FormulaGuideView } from './components/FormulaGuideView';
import { SettingsView } from './components/SettingsView';
import {
  BacklogCheckinModal,
  CaptureConceptModal,
  DataBackupModal,
  ForgotPromptModal,
  LogTrapModal,
  ReplayModal,
} from './components/Modals';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ConfettiBurst } from './components/ConfettiBurst';
import { CalendarSyncModal } from './components/CalendarSyncModal';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { AuthAccessGate } from './components/AuthAccessGate';
import { DeveloperView } from './components/DeveloperView';
import { DeveloperAnnouncementModal } from './components/DeveloperAnnouncementModal';
import { AboutView } from './components/AboutView';
import { CrimsonAtelierBackdrop } from './components/CrimsonAtelier';
import { BUILD_INFO } from './utils/buildInfo';
import {
  mergeConceptPhotosFromBackup,
  type BackupPhotoConceptLike,
} from './utils/image';
import {
  clearAccessToken,
  connectGoogleCalendar,
  describeGoogleAuthError,
  googleSignIn,
  initAuth,
  logout as googleLogout,
  type GoogleAuthErrorInfo,
} from './utils/googleCalendar';
import {
  DEFAULT_USER_STORAGE_QUOTA_KB,
  clearAndReplaceCloudState,
  createConceptInCloud,
  createMistakeInCloud,
  deleteBacklogLogInCloud,
  deleteConceptInCloud,
  deleteMistakeInCloud,
  estimateLocalStateCloudBytes,
  fetchMyWidgetFeed,
  formatStorageQuota,
  isDeveloperAccount,
  loadOrInitializeUserCloudState,
  recordAnnouncementReadInCloud,
  saveHiddenChangelogVersionsByDeveloper,
  subscribeToHiddenChangelogVersions,
  subscribeToMyAccessControl,
  subscribeToStudentDeveloperAnnouncements,
  syncProfilePrefsInCloud,
  syncProfileStatsInCloud,
  syncWidgetFeedInCloud,
  updateConceptDiagramInCloud,
  updateConceptScheduleInCloud,
  updateMistakeSeverityInCloud,
  upsertActivityLogInCloud,
  upsertBacklogLogInCloud,
} from './utils/firestoreSync';

const NAV_ITEMS: { id: ViewId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'vault', label: 'Vault', icon: Library },
  { id: 'chapters', label: 'Chapters', icon: Layers },
  { id: 'mist', label: 'Trap Diary', icon: TriangleAlert },
  { id: 'backlog', label: 'Backlog', icon: TrendingDown },
  { id: 'drill', label: 'Drill', icon: Zap },
  { id: 'formulas', label: 'LaTeX Guide', icon: Sigma },
  { id: 'play', label: 'Playbook', icon: BookOpen },
  { id: 'developer', label: 'Developer', icon: Code2 },
  { id: 'about', label: 'About', icon: Info },
];

type ActiveModal =
  | { type: 'capture'; prefillSub?: Subject; prefillCh?: string }
  | { type: 'replay'; concept: Concept }
  | { type: 'trap'; prefill?: TrapPrefill }
  | { type: 'forgot'; concept: Concept }
  | { type: 'backlog'; isDailyAuto: boolean }
  | { type: 'calendar'; conceptIds: string[] }
  | { type: 'data' }
  | null;

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [view, setView] = useState<ViewId>('home');
  const [vaultTab, setVaultTab] = useState<VaultTab>('active');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [reviewSession, setReviewSession] = useState<ReviewSession | null>(null);
  const [drillSession, setDrillSession] = useState<DrillSession | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [confettiTrigger, setConfettiTrigger] = useState(0);
  const [authReady, setAuthReady] = useState(false);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [needsGoogleAuth, setNeedsGoogleAuth] = useState(true);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const [authError, setAuthError] = useState<GoogleAuthErrorInfo | null>(null);
  const [accessLoading, setAccessLoading] = useState(true);
  const [accessRecord, setAccessRecord] = useState<AccessControlRecord | null>(null);
  const [cloudHydratedUid, setCloudHydratedUid] = useState<string | null>(null);
  const [devAnnouncements, setDevAnnouncements] = useState<DeveloperAnnouncementRecord[]>([]);
  const [seenAnnouncementIds, setSeenAnnouncementIds] = useState<Set<string>>(() => new Set());
  const [hiddenChangelogVersions, setHiddenChangelogVersions] = useState<string[]>([]);

  const isDevAdmin = isDeveloperAccount(googleUser);
  const hasAppAccess = Boolean(
    authReady &&
      googleUser &&
      (isDevAdmin || (!accessLoading && accessRecord?.status === 'approved')),
  );

  const stateRef = useRef<AppState>(state);
  stateRef.current = state;
  const hydratedUidRef = useRef<string | null>(null);
  const lastSyncedPrefsKeyRef = useRef<string>('');
  const cloudPausedRef = useRef(false);
  const lastQuotaToastAtRef = useRef(0);
  const widgetFeedTokenRef = useRef<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  const estimatedCloudBytes = useMemo(
    () => (googleUser?.uid ? estimateLocalStateCloudBytes(googleUser.uid, state) : 0),
    [googleUser?.uid, state],
  );
  const studentQuotaKb = isDevAdmin
    ? null
    : (accessRecord?.storageQuotaKb ?? DEFAULT_USER_STORAGE_QUOTA_KB);
  const isStoragePaused = !isDevAdmin && studentQuotaKb === 0;
  const isOverStorageQuota =
    !isDevAdmin &&
    studentQuotaKb !== null &&
    (studentQuotaKb === 0 || estimatedCloudBytes >= studentQuotaKb * 1024);

  const notifyQuotaBlocked = useCallback(() => {
    const now = Date.now();
    if (now - lastQuotaToastAtRef.current < 8000) return;
    lastQuotaToastAtRef.current = now;
    if (isStoragePaused) {
      showToast('Cloud storage is paused by developer — saved locally on this device');
    } else if (studentQuotaKb !== null) {
      showToast(
        `Cloud storage limit (${formatStorageQuota(studentQuotaKb)}) reached — delete old items or keep locally`,
      );
    }
  }, [isStoragePaused, studentQuotaKb, showToast]);

  const buildSyncedPrefsKey = (rt: string, prefs: UserPreferences) =>
    JSON.stringify({
      rt,
      stream: prefs.stream,
      dailyGoal: prefs.dailyGoal,
      defaultSubject: prefs.defaultSubject,
      backlogAutoPrompt: prefs.backlogAutoPrompt,
      replaySound: prefs.replaySound,
      examTarget: prefs.examTarget,
      examDate: prefs.examDate,
      theme: prefs.theme,
      uiStyle: prefs.uiStyle,
    });

  const handleCloudError = useCallback(
    (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.toLowerCase().includes('quota exceeded') ||
        msg.toLowerCase().includes('resource-exhausted')
      ) {
        cloudPausedRef.current = true;
        showToast('Daily cloud limit reached — changes stay saved locally');
      } else {
        showToast('Could not sync to cloud — changes kept locally');
      }
    },
    [showToast],
  );

  const runCloudWrite = useCallback(
    (
      task: (user: User) => Promise<void>,
      options?: { allowWhenOverQuota?: boolean; projectedState?: AppState },
    ) => {
      if (
        !hasAppAccess ||
        !googleUser ||
        hydratedUidRef.current !== googleUser.uid ||
        cloudPausedRef.current
      ) {
        return;
      }
      if (!options?.allowWhenOverQuota && !isDevAdmin && studentQuotaKb !== null) {
        if (studentQuotaKb === 0) {
          notifyQuotaBlocked();
          return;
        }
        const bytesToCheck = options?.projectedState
          ? estimateLocalStateCloudBytes(googleUser.uid, options.projectedState)
          : estimatedCloudBytes;
        if (bytesToCheck > studentQuotaKb * 1024) {
          notifyQuotaBlocked();
          return;
        }
      }
      void task(googleUser).catch(handleCloudError);
    },
    [
      hasAppAccess,
      googleUser,
      isDevAdmin,
      studentQuotaKb,
      estimatedCloudBytes,
      notifyQuotaBlocked,
      handleCloudError,
    ],
  );

  useEffect(() => {
    const unsubscribe = initAuth((user, hasCalendarToken) => {
      setAuthReady(true);
      setGoogleUser(user);
      setNeedsGoogleAuth(!hasCalendarToken);
      if (!user) {
        hydratedUidRef.current = null;
        setCloudHydratedUid(null);
        setAccessRecord(null);
        setAccessLoading(false);
        cloudPausedRef.current = false;
        widgetFeedTokenRef.current = null;
      }
    });
    return unsubscribe;
  }, []);

  // Load user's read-only widget feed token once after cloud hydration (if enabled)
  useEffect(() => {
    if (!hasAppAccess || !googleUser?.uid || cloudHydratedUid !== googleUser.uid) {
      return;
    }
    let cancelled = false;
    void fetchMyWidgetFeed(googleUser.uid)
      .then((feed) => {
        if (!cancelled) {
          widgetFeedTokenRef.current = feed?.token ?? null;
        }
      })
      .catch(() => {
        // Non-blocking: ignore transient lookup error
      });
    return () => {
      cancelled = true;
    };
  }, [hasAppAccess, googleUser?.uid, cloudHydratedUid]);

  // Live single-doc listener for student join approval / instant block status
  useEffect(() => {
    if (!authReady || !googleUser?.uid) {
      setAccessRecord(null);
      setAccessLoading(false);
      return;
    }
    if (isDevAdmin) {
      setAccessRecord(null);
      setAccessLoading(false);
      return;
    }

    setAccessLoading(true);
    const unsubscribe = subscribeToMyAccessControl(
      googleUser.uid,
      (record) => {
        setAccessRecord(record);
        setAccessLoading(false);
        if (!record || record.status !== 'approved') {
          hydratedUidRef.current = null;
          setCloudHydratedUid(null);
        }
      },
      (err) => {
        setAccessLoading(false);
        handleCloudError(err);
      },
    );
    return unsubscribe;
  }, [authReady, googleUser?.uid, isDevAdmin, handleCloudError]);

  // Load seen developer announcement IDs per user from localStorage
  useEffect(() => {
    if (!googleUser?.uid || isDevAdmin) {
      setSeenAnnouncementIds(new Set());
      setDevAnnouncements([]);
      return;
    }
    try {
      const raw = window.localStorage.getItem(`recall_seen_dev_ann_${googleUser.uid}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setSeenAnnouncementIds(
            new Set(parsed.filter((x): x is string => typeof x === 'string').slice(-200)),
          );
          return;
        }
      }
    } catch {
      // Ignore storage read errors
    }
    setSeenAnnouncementIds(new Set());
  }, [googleUser?.uid, isDevAdmin]);

  // Live subscription to active developer broadcasts & private personal messages
  useEffect(() => {
    if (!hasAppAccess || isDevAdmin || !googleUser?.uid) {
      setDevAnnouncements([]);
      return;
    }
    const studentStream = accessRecord?.stream || state.prefs.stream;
    const unsubscribe = subscribeToStudentDeveloperAnnouncements(
      googleUser.uid,
      studentStream,
      (records) => {
        setDevAnnouncements(records);
      },
      () => {
        // Non-blocking: ignore transient listener errors so study flow stays uninterrupted
      },
    );
    return unsubscribe;
  }, [hasAppAccess, isDevAdmin, googleUser?.uid, accessRecord?.stream, state.prefs.stream]);

  // Live subscription to developer-managed hidden previous What's New releases
  useEffect(() => {
    if (!hasAppAccess || !googleUser?.uid) {
      setHiddenChangelogVersions([]);
      return;
    }
    const unsubscribe = subscribeToHiddenChangelogVersions(
      (versions) => {
        setHiddenChangelogVersions(versions);
      },
      () => {
        // Non-blocking: ignore transient listener error before rules propagate
      },
    );
    return unsubscribe;
  }, [hasAppAccess, googleUser?.uid]);

  const handleUpdateHiddenChangelogVersions = useCallback(
    async (nextVersions: string[]) => {
      if (!isDevAdmin || !googleUser) return;
      const previous = hiddenChangelogVersions;
      setHiddenChangelogVersions(nextVersions);
      try {
        const saved = await saveHiddenChangelogVersionsByDeveloper(googleUser, nextVersions);
        setHiddenChangelogVersions(saved);
      } catch (err) {
        setHiddenChangelogVersions(previous);
        handleCloudError(err);
      }
    },
    [isDevAdmin, googleUser, hiddenChangelogVersions, handleCloudError],
  );

  const persistSeenAnnouncementIds = useCallback(
    (nextSet: Set<string>) => {
      if (!googleUser?.uid) return;
      try {
        const arr = Array.from(nextSet).slice(-200);
        window.localStorage.setItem(
          `recall_seen_dev_ann_${googleUser.uid}`,
          JSON.stringify(arr),
        );
      } catch {
        // Ignore storage write errors
      }
    },
    [googleUser?.uid],
  );

  const markAnnouncementSeen = useCallback(
    (id: string) => {
      let newlySeen = false;
      setSeenAnnouncementIds((prev) => {
        if (prev.has(id)) return prev;
        newlySeen = true;
        const next = new Set(prev);
        next.add(id);
        persistSeenAnnouncementIds(next);
        return next;
      });
      if (newlySeen && !isDevAdmin && googleUser && hasAppAccess) {
        void recordAnnouncementReadInCloud(googleUser, id, state.prefs.stream);
      }
    },
    [persistSeenAnnouncementIds, isDevAdmin, googleUser, hasAppAccess, state.prefs.stream],
  );

  const markAllAnnouncementsSeen = useCallback(() => {
    const newlySeenIds: string[] = [];
    setSeenAnnouncementIds((prev) => {
      const next = new Set(prev);
      devAnnouncements.forEach((a) => {
        if (!next.has(a.id)) {
          newlySeenIds.push(a.id);
          next.add(a.id);
        }
      });
      persistSeenAnnouncementIds(next);
      return next;
    });
    if (!isDevAdmin && googleUser && hasAppAccess && newlySeenIds.length > 0) {
      newlySeenIds.forEach((id) => {
        void recordAnnouncementReadInCloud(googleUser, id, state.prefs.stream);
      });
    }
  }, [devAnnouncements, persistSeenAnnouncementIds, isDevAdmin, googleUser, hasAppAccess, state.prefs.stream]);

  const unseenAnnouncements = useMemo(() => {
    if (isDevAdmin) return [];
    const priorityRank: Record<DeveloperAnnouncementRecord['priority'], number> = {
      urgent: 0,
      important: 1,
      info: 2,
    };
    return devAnnouncements
      .filter((a) => !seenAnnouncementIds.has(a.id))
      .sort((a, b) => {
        // Personal messages surface before general broadcasts
        const scopeDiff =
          (a.targetScope === 'user' ? 0 : 1) - (b.targetScope === 'user' ? 0 : 1);
        if (scopeDiff !== 0) return scopeDiff;
        const prioDiff = priorityRank[a.priority] - priorityRank[b.priority];
        if (prioDiff !== 0) return prioDiff;
        return (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0);
      });
  }, [devAnnouncements, seenAnnouncementIds, isDevAdmin]);

  // Hydrate or migrate Firestore data once per approved authenticated user session
  useEffect(() => {
    if (!hasAppAccess || !googleUser?.uid || cloudPausedRef.current) return;
    if (hydratedUidRef.current === googleUser.uid) return;

    let cancelled = false;
    const uidToLoad = googleUser.uid;
    hydratedUidRef.current = uidToLoad;

    // Ensure first-time cloud profile creation immediately persists the student's chosen stream/exam from onboarding
    let initialLocalState = stateRef.current;
    if (!isDevAdmin && accessRecord?.stream) {
      const targetStream = accessRecord.stream;
      const targetExam = coerceExamForStream(targetStream, accessRecord.examTarget);
      const streamSubs = getSubjectsForStream(targetStream);
      const nextDefaultSub = streamSubs.includes(initialLocalState.prefs.defaultSubject)
        ? initialLocalState.prefs.defaultSubject
        : streamSubs[0];
      initialLocalState = {
        ...initialLocalState,
        prefs: {
          ...initialLocalState.prefs,
          stream: targetStream,
          examTarget: targetExam,
          defaultSubject: nextDefaultSub,
        },
      };
    }

    void loadOrInitializeUserCloudState(googleUser, initialLocalState, !isStoragePaused)
      .then(({ state: cloudState, migratedLocal }) => {
        if (cancelled) return;
        const nextCloudState = cloudState;

        lastSyncedPrefsKeyRef.current = buildSyncedPrefsKey(
          nextCloudState.rt,
          nextCloudState.prefs,
        );
        setState(nextCloudState);
        setCloudHydratedUid(uidToLoad);
        showToast(
          migratedLocal
            ? 'Study data backed up to your Google account'
            : 'Study data loaded from your Google account',
        );
      })
      .catch((err) => {
        if (cancelled) return;
        hydratedUidRef.current = null;
        handleCloudError(err);
      });

    return () => {
      cancelled = true;
    };
  }, [hasAppAccess, googleUser, accessRecord, isDevAdmin, isStoragePaused, handleCloudError, showToast]);

  // Apply live developer stream/exam overrides whenever overrideVersion advances
  useEffect(() => {
    if (
      !hasAppAccess ||
      !googleUser?.uid ||
      isDevAdmin ||
      !accessRecord ||
      accessRecord.status !== 'approved' ||
      cloudHydratedUid !== googleUser.uid
    ) {
      return;
    }

    const incomingVersion = accessRecord.overrideVersion || 0;
    if (incomingVersion <= 0) return;

    const versionKey = `recall_override_v_${googleUser.uid}`;
    let appliedVersion = 0;
    try {
      appliedVersion = Number(window.localStorage.getItem(versionKey) || '0') || 0;
    } catch {
      appliedVersion = 0;
    }

    if (incomingVersion <= appliedVersion) return;

    const targetStream = accessRecord.stream;
    const targetExam = coerceExamForStream(targetStream, accessRecord.examTarget);
    const streamSubs = getSubjectsForStream(targetStream);

    try {
      window.localStorage.setItem(versionKey, String(incomingVersion));
    } catch {
      // Ignore storage write failure
    }

    setState((prev) => {
      const nextDefaultSub = streamSubs.includes(prev.prefs.defaultSubject)
        ? prev.prefs.defaultSubject
        : streamSubs[0];
      return {
        ...prev,
        prefs: {
          ...prev.prefs,
          stream: targetStream,
          examTarget: targetExam,
          defaultSubject: nextDefaultSub,
        },
      };
    });

    showToast(
      `Developer updated your track to ${getStreamConfig(targetStream).shortLabel} · ${formatExamLabel(targetExam)}`,
    );
  }, [
    hasAppAccess,
    googleUser?.uid,
    isDevAdmin,
    accessRecord,
    cloudHydratedUid,
    showToast,
  ]);

  // Debounced sync of user preferences & reminder time (skips local-only lab sliders and no-op renders)
  const syncedPrefsKey = buildSyncedPrefsKey(state.rt, state.prefs);
  useEffect(() => {
    if (
      !hasAppAccess ||
      !googleUser ||
      cloudHydratedUid !== googleUser.uid ||
      cloudPausedRef.current ||
      isStoragePaused ||
      isOverStorageQuota
    ) {
      return;
    }
    if (syncedPrefsKey === lastSyncedPrefsKeyRef.current) {
      return;
    }

    const timer = window.setTimeout(() => {
      lastSyncedPrefsKeyRef.current = syncedPrefsKey;
      void syncProfilePrefsInCloud(
        googleUser,
        stateRef.current.rt,
        stateRef.current.prefs,
        isDevAdmin,
      ).catch(handleCloudError);
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [
    hasAppAccess,
    googleUser,
    isDevAdmin,
    cloudHydratedUid,
    isStoragePaused,
    isOverStorageQuota,
    syncedPrefsKey,
    handleCloudError,
  ]);

  const handleGoogleSignIn = useCallback(async () => {
    setIsGoogleSigningIn(true);
    setAuthError(null);
    try {
      const result = await googleSignIn();
      if (result) {
        cloudPausedRef.current = false;
        setAuthReady(true);
        setGoogleUser(result.user);
        setAuthError(null);
        showToast(
          `Signed in as ${result.user.email || result.user.displayName || 'Google account'}`,
        );
      }
    } catch (err) {
      const info = describeGoogleAuthError(err);
      console.error('Google sign-in failed:', info.code, err);
      setAuthError(info);
      showToast(info.title);
    } finally {
      setIsGoogleSigningIn(false);
    }
  }, [showToast]);

  const handleConnectGoogleCalendar = useCallback(async () => {
    setIsGoogleSigningIn(true);
    try {
      const result = await connectGoogleCalendar();
      if (result) {
        cloudPausedRef.current = false;
        setGoogleUser(result.user);
        setNeedsGoogleAuth(false);
        showToast('Google Calendar connected');
      }
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        showToast('Google Calendar connection cancelled');
      } else {
        showToast('Could not connect Google Calendar. You can also download an .ics file.');
      }
    } finally {
      setIsGoogleSigningIn(false);
    }
  }, [showToast]);

  const handleGoogleSignOut = useCallback(async () => {
    await googleLogout();
    hydratedUidRef.current = null;
    setCloudHydratedUid(null);
    cloudPausedRef.current = false;
    setGoogleUser(null);
    setAuthError(null);
    setNeedsGoogleAuth(true);
    showToast('Signed out of Google account');
  }, [showToast]);

  const handleGoogleAuthExpired = useCallback(() => {
    clearAccessToken();
    setNeedsGoogleAuth(true);
  }, []);

  const isDark = state.prefs.theme === 'dark';
  const isGlassTheme = state.prefs.uiStyle === 'liquid-glass';
  const isAtelierTheme = state.prefs.uiStyle === 'crimson-atelier';
  const isSolidTheme = !isGlassTheme;

  const setTheme = (theme: 'light' | 'dark') => {
    setState((prev) => ({
      ...prev,
      prefs: { ...prev.prefs, theme },
    }));
  };

  const toggleTheme = () => {
    setTheme(isDark ? 'light' : 'dark');
  };

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.setAttribute('data-ui', state.prefs.uiStyle);
    root.setAttribute('data-m3-contrast', state.prefs.materialYou.contrast);
    root.setAttribute('data-m3-shape', state.prefs.materialYou.controlShape);

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      if (state.prefs.uiStyle === 'material-you') {
        const palette = getMaterialYouPalette(state.prefs.materialYou.seed);
        metaTheme.setAttribute(
          'content',
          isDark ? palette.dark.surface : palette.light.surface,
        );
      } else {
        const def = getUiThemeDefinition(state.prefs.uiStyle);
        metaTheme.setAttribute(
          'content',
          isDark ? def.darkMetaColor : def.lightMetaColor,
        );
      }
    }
  }, [
    isDark,
    state.prefs.uiStyle,
    state.prefs.materialYou.seed,
    state.prefs.materialYou.contrast,
    state.prefs.materialYou.controlShape,
  ]);

  // Sync Material You (Material Design 3) dynamic tonal palette & geometry tokens
  useEffect(() => {
    const root = document.documentElement;
    const m3 = state.prefs.materialYou;
    const palette = getMaterialYouPalette(m3.seed);
    const tone = isDark ? palette.dark : palette.light;
    const elevFactor = m3.tonalElevation / 100;

    root.style.setProperty('--m3-radius', `${m3.cornerRadius}px`);
    root.style.setProperty('--m3-surface', tone.surface);
    root.style.setProperty('--m3-surface-low', tone.surfaceLow);
    root.style.setProperty('--m3-surface-container', tone.surfaceContainer);
    root.style.setProperty('--m3-surface-high', tone.surfaceHigh);
    root.style.setProperty('--m3-surface-highest', tone.surfaceHighest);
    root.style.setProperty('--m3-surface-inset', tone.surfaceInset);
    root.style.setProperty('--m3-outline-variant', tone.outlineVariant);
    root.style.setProperty('--m3-outline-subtle', tone.outlineSubtle);
    root.style.setProperty('--m3-primary', tone.primary);
    root.style.setProperty('--m3-on-primary', tone.onPrimary);
    root.style.setProperty('--m3-primary-container', tone.primaryContainer);
    root.style.setProperty('--m3-on-primary-container', tone.onPrimaryContainer);
    root.style.setProperty('--m3-secondary-container', tone.secondaryContainer);
    root.style.setProperty('--m3-on-secondary-container', tone.onSecondaryContainer);
    root.style.setProperty('--m3-on-surface', tone.onSurface);
    root.style.setProperty('--m3-on-surface-variant', tone.onSurfaceVariant);

    if (elevFactor <= 0.02) {
      root.style.setProperty('--m3-shadow-card', 'none');
    } else if (isDark) {
      const a1 = (0.28 * elevFactor).toFixed(2);
      const a2 = (0.18 * elevFactor).toFixed(2);
      root.style.setProperty(
        '--m3-shadow-card',
        `0 1px 3px rgba(0, 0, 0, ${a1}), 0 6px 16px -6px rgba(0, 0, 0, ${a2})`,
      );
    } else {
      const a1 = (0.07 * elevFactor).toFixed(3);
      const a2 = (0.09 * elevFactor).toFixed(3);
      root.style.setProperty(
        '--m3-shadow-card',
        `0 1px 2px rgba(15, 23, 42, ${a1}), 0 6px 16px -6px rgba(15, 23, 42, ${a2})`,
      );
    }

    root.style.setProperty(
      '--m3-shadow-modal',
      isDark
        ? '0 14px 36px -8px rgba(0, 0, 0, 0.58), 0 2px 8px rgba(0, 0, 0, 0.36)'
        : '0 10px 30px -6px rgba(15, 23, 42, 0.16), 0 2px 6px rgba(15, 23, 42, 0.08)',
    );
  }, [state.prefs.materialYou, isDark]);

  // Sync Vitra Lab optical glass parameters live to CSS custom properties and SVG displacement map
  useEffect(() => {
    const g = state.prefs.glass;
    const root = document.documentElement;
    const isDefaultDiamond = g.preset === 'diamond';
    const bgAlpha = isDark
      ? isDefaultDiamond
        ? 0.42
        : Math.min(0.88, Math.max(0.12, g.tintOpacity + 0.07))
      : g.tintOpacity;
    const borderAlpha = isDark
      ? isDefaultDiamond
        ? 0.16
        : Math.min(0.65, Math.max(0.06, g.borderOpacity * 0.65))
      : g.borderOpacity;
    const sat = isDark && isDefaultDiamond ? 145 : g.saturation;
    const refractionPrefix = g.useRefraction ? 'url(#vitra-refraction) ' : '';

    root.style.setProperty('--glass-radius', `${g.radius}px`);
    root.style.setProperty(
      '--glass-bg',
      isDark
        ? `rgba(15, 23, 42, ${bgAlpha.toFixed(2)})`
        : `rgba(255, 255, 255, ${bgAlpha.toFixed(2)})`,
    );
    root.style.setProperty(
      '--glass-border',
      `rgba(255, 255, 255, ${borderAlpha.toFixed(2)})`,
    );
    root.style.setProperty(
      '--glass-backdrop',
      `${refractionPrefix}blur(${g.blur.toFixed(1)}px) saturate(${sat}%)`,
    );
    root.style.setProperty(
      '--glass-webkit-backdrop',
      `blur(${g.blur.toFixed(1)}px) saturate(${sat}%)`,
    );
    root.style.setProperty('--grid-opacity', String(g.gridOpacity));

    const dispMap =
      document.getElementById('vitra-displacement-map') ||
      document.querySelector('#vitra-refraction feDisplacementMap');
    if (dispMap) {
      dispMap.setAttribute(
        'scale',
        String(isGlassTheme && g.useRefraction ? g.refractionScale : 0),
      );
    }
  }, [state.prefs.glass, isDark, isGlassTheme]);

  useEffect(() => {
    const saved = saveState(state);
    if (!saved) {
      showToast('Browser storage is full — remove old images or export backup');
    }
  }, [state, showToast]);

  useEffect(() => {
    if (!toastMsg) return;
    const id = window.setTimeout(() => setToastMsg(null), 2400);
    return () => window.clearTimeout(id);
  }, [toastMsg]);

  // First time entering the app each day: prompt for daily backlog check-in (when enabled in Settings)
  // Wait until any unseen developer announcement/personal message popup has been acknowledged first.
  useEffect(() => {
    if (!hasAppAccess || !state.prefs.backlogAutoPrompt) return;
    if (unseenAnnouncements.length > 0) return;

    const checkDailyBacklog = () => {
      const today = todayISO();
      if (state.st.lb !== today && !activeModal) {
        setActiveModal({ type: 'backlog', isDailyAuto: true });
      }
    };

    checkDailyBacklog();

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkDailyBacklog();
      }
    };
    window.addEventListener('focus', onVisibilityOrFocus);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    return () => {
      window.removeEventListener('focus', onVisibilityOrFocus);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
    };
  }, [
    hasAppAccess,
    state.prefs.backlogAutoPrompt,
    state.st.lb,
    activeModal,
    unseenAnnouncements.length,
  ]);

  const navigate = (nextView: ViewId) => {
    setView(nextView);
    setReviewSession(null);
    setDrillSession(null);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Review session handlers
  const startReview = () => {
    const dueIds = getDueConcepts(state.c).map((c) => c.id);
    if (!dueIds.length) {
      showToast('All caught up for today');
      return;
    }
    setReviewSession({ q: dueIds, i: 0, ph: 0, n: 0 });
    setDrillSession(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const revealReviewCard = () => {
    setReviewSession((prev) => (prev ? { ...prev, ph: 1 } : null));
  };

  const gradeReviewCard = (grade: 0 | 1 | 2) => {
    if (!reviewSession) return;
    const conceptId = reviewSession.q[reviewSession.i];
    const targetConcept = state.c.find((c) => c.id === conceptId);
    if (!targetConcept) return;

    const t = todayISO();
    const willComplete = grade === 2 && targetConcept.k + 1 >= 4;
    const dueBefore = getDueConcepts(state.c);
    const updatedConcepts = state.c.map((c) => {
      if (c.id !== conceptId) return c;
      if (grade === 0) {
        return { ...c, lr: t, k: 0, due: addDays(t, 1), rc: c.rc + 1 };
      }
      if (grade === 1) {
        return { ...c, lr: t, due: addDays(t, 1) };
      }
      const nextK = c.k + 1;
      const nextDue = nextK >= 4 ? '' : addDays(t, [0, 2, 4, 14][nextK]);
      return {
        ...c,
        lr: t,
        k: nextK,
        due: nextDue,
        ...(nextK >= 4 ? { doneAt: t } : {}),
      };
    });
    const finishedAllDueToday =
      dueBefore.length > 0 && getDueConcepts(updatedConcepts).length === 0;
    const updatedConcept = updatedConcepts.find((c) => c.id === conceptId);
    const nextState = bumpStreakAndLog({ ...state, c: updatedConcepts });

    setState(nextState);

    if (updatedConcept) {
      runCloudWrite(async (user) => {
        await Promise.all([
          updateConceptScheduleInCloud(user.uid, updatedConcept),
          syncProfileStatsInCloud(user.uid, nextState),
          upsertActivityLogInCloud(user.uid, t, nextState.log[t] || 1),
        ]);
      });
    }

    setReviewSession((prev) =>
      prev ? { ...prev, i: prev.i + 1, ph: 0, n: prev.n + 1 } : null,
    );

    if (finishedAllDueToday) {
      setConfettiTrigger((n) => n + 1);
      showToast(
        willComplete
          ? 'All reviews done for today & concept completed!'
          : 'All scheduled reviews complete for today!',
      );
    } else if (willComplete) {
      showToast('Finished 1-3-7-21! Saved in Vault → Completed');
    }

    if (grade === 0) {
      setActiveModal({ type: 'forgot', concept: targetConcept });
    }
  };

  // Concept capture & deletion
  const handleSaveConcept = (payload: {
    sub: Subject;
    ch: string;
    t: string;
    f: string;
    h: string;
    imgs?: string[];
    diagram?: string;
  }) => {
    const t = todayISO();
    const newConcept: Concept = {
      id: uid(),
      sub: payload.sub,
      ch: payload.ch,
      t: payload.t,
      f: payload.f,
      h: payload.h,
      k: 0,
      lr: t,
      due: addDays(t, 1),
      rc: 0,
      ...(payload.imgs && payload.imgs.length > 0 ? { imgs: payload.imgs } : {}),
      ...(payload.diagram ? { diagram: payload.diagram } : {}),
    };

    const rememberedChapter =
      payload.ch && payload.ch !== 'General' ? payload.ch : '';

    const nextState = bumpStreakAndLog({
      ...state,
      sample: 0,
      c: [newConcept, ...state.c],
      st: {
        ...state.st,
        lastSub: payload.sub,
        lastCh: rememberedChapter,
      },
    });
    setState(nextState);
    runCloudWrite(
      async (user) => {
        await Promise.all([
          createConceptInCloud(user.uid, newConcept),
          syncProfileStatsInCloud(user.uid, nextState),
          upsertActivityLogInCloud(user.uid, t, nextState.log[t] || 1),
        ]);
      },
      { projectedState: nextState },
    );
    setActiveModal({ type: 'replay', concept: newConcept });
  };

  const handleDeleteConcept = (id: string) => {
    const nextState: AppState = {
      ...state,
      c: state.c.filter((c) => c.id !== id),
    };
    setState(nextState);
    runCloudWrite(
      async (user) => {
        if (isStoragePaused) {
          await deleteConceptInCloud(user.uid, id);
        } else {
          await Promise.all([
            deleteConceptInCloud(user.uid, id),
            syncProfileStatsInCloud(user.uid, nextState),
          ]);
        }
      },
      { allowWhenOverQuota: true },
    );
    showToast('Concept deleted');
  };

  const handleRestartConcept = (id: string) => {
    const t = todayISO();
    const existing = state.c.find((c) => c.id === id);
    const restarted: Concept | null = existing
      ? { ...existing, k: 0, lr: t, due: addDays(t, 1), doneAt: undefined }
      : null;

    const nextState: AppState = {
      ...state,
      c: state.c.map((c) =>
        c.id === id
          ? { ...c, k: 0, lr: t, due: addDays(t, 1), doneAt: undefined }
          : c,
      ),
    };
    setState(nextState);
    if (restarted) {
      runCloudWrite(async (user) => {
        await Promise.all([
          updateConceptScheduleInCloud(user.uid, restarted),
          syncProfileStatsInCloud(user.uid, nextState),
        ]);
      });
    }
    setVaultTab('active');
    showToast('Restarted 1-3-7-21 schedule (due tomorrow)');
  };

  const handleUpdateConceptDiagram = (id: string, diagram: string) => {
    const cleaned = diagram.trim();
    const nextState: AppState = {
      ...state,
      c: state.c.map((c) => {
        if (c.id !== id) return c;
        if (!cleaned) {
          const rest = { ...c };
          delete rest.diagram;
          return rest;
        }
        return { ...c, diagram: cleaned };
      }),
    };
    setState(nextState);
    runCloudWrite(
      async (user) => {
        await updateConceptDiagramInCloud(user.uid, id, cleaned || undefined);
      },
      { projectedState: nextState },
    );
    showToast(cleaned ? 'Diagram saved' : 'Diagram removed');
  };

  // Trap Diary handlers
  const handleSaveTrap = (payload: {
    sub: Subject;
    ch: string;
    cn: string;
    cat: MistakeCategory;
    what: string;
    rule: string;
  }) => {
    const newMistake: Mistake = {
      id: uid(),
      sub: payload.sub,
      ch: payload.ch,
      cn: payload.cn,
      cat: payload.cat,
      what: payload.what,
      rule: payload.rule,
      sev: 'HIGH',
    };
    const t = todayISO();
    const nextState: AppState = {
      ...state,
      sample: 0,
      m: [newMistake, ...state.m],
      st: { ...state.st, lm: t },
    };
    setState(nextState);
    runCloudWrite(
      async (user) => {
        await Promise.all([
          createMistakeInCloud(user.uid, newMistake),
          syncProfileStatsInCloud(user.uid, nextState),
        ]);
      },
      { projectedState: nextState },
    );
    setActiveModal(null);
    showToast('Trap saved to Diary');
  };

  const handleCycleSeverity = (id: string) => {
    const nextMap: Record<Severity, Severity> = {
      HIGH: 'MED',
      MED: 'FIXED',
      FIXED: 'HIGH',
    };
    const current = state.m.find((m) => m.id === id);
    const nextSev = current ? nextMap[current.sev] : null;
    const nextState: AppState = {
      ...state,
      m: state.m.map((m) => (m.id === id ? { ...m, sev: nextMap[m.sev] } : m)),
    };
    setState(nextState);
    if (nextSev) {
      runCloudWrite(async (user) => {
        await Promise.all([
          updateMistakeSeverityInCloud(user.uid, id, nextSev),
          syncProfileStatsInCloud(user.uid, nextState),
        ]);
      });
    }
  };

  const handleDeleteMistake = (id: string) => {
    const nextState: AppState = {
      ...state,
      m: state.m.filter((m) => m.id !== id),
    };
    setState(nextState);
    runCloudWrite(
      async (user) => {
        if (isStoragePaused) {
          await deleteMistakeInCloud(user.uid, id);
        } else {
          await Promise.all([
            deleteMistakeInCloud(user.uid, id),
            syncProfileStatsInCloud(user.uid, nextState),
          ]);
        }
      },
      { allowWhenOverQuota: true },
    );
    showToast('Trap removed');
  };

  // Drill deck handlers
  const startDrillDeck = (mode: 'mixed' | 'traps') => {
    const activeTraps: DrillItem[] = state.m
      .filter((m) => m.sev !== 'FIXED')
      .map((x) => ({ k: 'm', x }));

    let deckItems: DrillItem[] = [];
    if (mode === 'traps') {
      deckItems = shuffleArray(activeTraps);
    } else {
      const grouped: Record<string, DrillItem[]> = {};
      const pool: DrillItem[] = shuffleArray([
        ...state.c.map((x): DrillItem => ({ k: 'c', x })),
        ...activeTraps,
      ]);
      pool.forEach((item) => {
        const ch = item.x.ch || 'General';
        (grouped[ch] = grouped[ch] || []).push(item);
      });
      const keys = shuffleArray(Object.keys(grouped));
      let hasMore = true;
      while (hasMore) {
        hasMore = false;
        keys.forEach((k) => {
          if (grouped[k].length) {
            deckItems.push(grouped[k].shift()!);
            hasMore = true;
          }
        });
      }
      deckItems = deckItems.slice(0, 5);
    }

    if (!deckItems.length) {
      showToast('Add a concept or unresolved trap first');
      return;
    }

    setReviewSession(null);
    setDrillSession({
      it: deckItems,
      i: 0,
      s: false,
      ok: 0,
      origin: mode === 'traps' ? 'mist' : 'drill',
    });
    setView('drill');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const revealDrillCard = () => {
    setDrillSession((prev) => (prev ? { ...prev, s: true } : null));
  };

  const gradeDrillCard = (remembered: boolean) => {
    if (!drillSession) return;
    const item = drillSession.it[drillSession.i];
    if (item.k === 'm') {
      const targetId = item.x.id;
      const nextSev: Severity = remembered ? 'FIXED' : 'HIGH';
      const nextState: AppState = {
        ...state,
        m: state.m.map((m) => (m.id === targetId ? { ...m, sev: nextSev } : m)),
      };
      setState(nextState);
      runCloudWrite(async (user) => {
        await Promise.all([
          updateMistakeSeverityInCloud(user.uid, targetId, nextSev),
          syncProfileStatsInCloud(user.uid, nextState),
        ]);
      });
    }

    setDrillSession((prev) =>
      prev
        ? {
            ...prev,
            i: prev.i + 1,
            s: false,
            ok: prev.ok + (remembered ? 1 : 0),
          }
        : null,
    );
  };

  const handleSaveQuizTrap = (q: QuizQuestion) => {
    const streamSubjects = getSubjectsForStream(state.prefs.stream);
    const matchedSubject =
      streamSubjects.find((s) => s.toLowerCase() === q.subject.toLowerCase()) ||
      SUBJECTS.find((s) => s.toLowerCase() === q.subject.toLowerCase()) ||
      state.prefs.defaultSubject ||
      streamSubjects[0];
    const streamMistakeCats = getStreamConfig(state.prefs.stream).mistakeCategories;
    const newTrap: Mistake = {
      id: uid(),
      sub: matchedSubject,
      ch: q.chapter || 'General',
      cn: '',
      cat: streamMistakeCats[0] || 'Sign / unit trap',
      what: q.trap,
      rule: q.sol,
      sev: 'HIGH',
    };
    const t = todayISO();
    const nextState: AppState = {
      ...state,
      sample: 0,
      m: [newTrap, ...state.m],
      st: { ...state.st, lm: t },
    };
    setState(nextState);
    runCloudWrite(
      async (user) => {
        await Promise.all([
          createMistakeInCloud(user.uid, newTrap),
          syncProfileStatsInCloud(user.uid, nextState),
        ]);
      },
      { projectedState: nextState },
    );
    showToast('Saved to Trap Diary');
  };

  // Open Google Calendar sync confirmation modal (with optional .ics fallback)
  const handleExportCalendar = (ids: string[]) => {
    setActiveModal({ type: 'calendar', conceptIds: ids });
  };

  // JSON Export / Import / Clear
  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `recall-os-${todayISO()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Backup downloaded');
  };

  const handleImportJSON = (data: AppState) => {
    // Non-developer students cannot overwrite their locked stream/exam via JSON backup restore
    const sanitizedData: AppState = isDevAdmin
      ? data
      : {
          ...data,
          prefs: {
            ...data.prefs,
            stream: state.prefs.stream,
            examTarget: state.prefs.examTarget,
          },
        };
    lastSyncedPrefsKeyRef.current = buildSyncedPrefsKey(
      sanitizedData.rt,
      sanitizedData.prefs,
    );
    setState(sanitizedData);
    runCloudWrite(
      (user) => clearAndReplaceCloudState(user, sanitizedData, true, isDevAdmin),
      { projectedState: sanitizedData },
    );
    showToast('Backup restored');
  };

  const handleImportPhotosOnly = (backupConcepts: BackupPhotoConceptLike[]) => {
    const result = mergeConceptPhotosFromBackup(stateRef.current.c, backupConcepts);

    if (result.totalSourcePhotos === 0) {
      showToast('No photos found in that JSON backup');
      return;
    }

    if (result.photosAdded === 0) {
      if (result.duplicatePhotos > 0 && result.unmatchedConcepts === 0) {
        showToast('All photos from that backup are already in your Vault');
      } else if (result.unmatchedConcepts > 0) {
        showToast(
          `No new photos added (${result.unmatchedConcepts} concept${result.unmatchedConcepts === 1 ? '' : 's'} not found in Vault)`,
        );
      } else if (result.skippedAtLimit > 0) {
        showToast('Matching concepts already have the max 4 photos');
      } else {
        showToast('No new photos added');
      }
      return;
    }

    const nextState: AppState = {
      ...stateRef.current,
      c: result.nextConcepts,
    };

    if (!saveState(nextState)) {
      showToast('Browser storage is full — could not save imported photos');
      return;
    }

    setState(nextState);
    const extra: string[] = [];
    if (result.duplicatePhotos > 0) extra.push(`${result.duplicatePhotos} already present`);
    if (result.unmatchedConcepts > 0) extra.push(`${result.unmatchedConcepts} unmatched`);
    if (result.skippedAtLimit > 0) extra.push(`${result.skippedAtLimit} over limit`);
    const suffix = extra.length > 0 ? ` (${extra.join(', ')})` : '';
    showToast(
      `Added ${result.photosAdded} photo${result.photosAdded === 1 ? '' : 's'} to ${result.conceptsUpdated} concept${result.conceptsUpdated === 1 ? '' : 's'}${suffix}`,
    );
  };

  // Backlog handlers
  const handleSaveBacklog = (bySub: Partial<Record<Subject, number>>, note: string) => {
    const today = todayISO();
    const total = sumSubjectCounts(bySub);
    const entry: BacklogEntry = {
      date: today,
      bySub,
      total,
      ...(note ? { note } : {}),
    };
    const others = state.bl.filter((e) => e.date !== today);
    const nextBl = [...others, entry].sort((a, b) => a.date.localeCompare(b.date));
    const nextState: AppState = {
      ...state,
      bl: nextBl,
      st: { ...state.st, lb: today },
    };

    setState(nextState);
    runCloudWrite(
      async (user) => {
        const tasks: Promise<unknown>[] = [
          upsertBacklogLogInCloud(user.uid, entry),
          syncProfileStatsInCloud(user.uid, nextState),
        ];
        if (widgetFeedTokenRef.current) {
          tasks.push(syncWidgetFeedInCloud(widgetFeedTokenRef.current, nextState));
        }
        await Promise.all(tasks);
      },
      { projectedState: nextState },
    );
    setActiveModal(null);
    showToast(`Backlog logged for today (${total} pending)`);
  };

  const handleSkipBacklogToday = () => {
    const today = todayISO();
    const nextState: AppState = {
      ...state,
      st: { ...state.st, lb: today },
    };
    setState(nextState);
    runCloudWrite((user) => syncProfileStatsInCloud(user.uid, nextState));
    setActiveModal(null);
  };

  const handleQuickAdjustBacklog = (subject: Subject, delta: number) => {
    const today = todayISO();
    const streamSubjects = getSubjectsForStream(state.prefs.stream);
    const sorted = [...state.bl].sort((a, b) => a.date.localeCompare(b.date));
    const todayEntry = sorted.find((e) => e.date === today);
    const latestEntry = sorted.length > 0 ? sorted[sorted.length - 1] : null;
    const base = todayEntry
      ? { ...emptySubjectCounts(streamSubjects), ...todayEntry.bySub }
      : latestEntry
        ? { ...emptySubjectCounts(streamSubjects), ...latestEntry.bySub }
        : emptySubjectCounts(streamSubjects);

    const nextVal = Math.max(0, Math.min(999, (base[subject] || 0) + delta));
    const nextBySub: Partial<Record<Subject, number>> = { ...base, [subject]: nextVal };
    const total = sumSubjectCounts(nextBySub);
    const updatedEntry: BacklogEntry = {
      date: today,
      bySub: nextBySub,
      total,
      ...(todayEntry?.note ? { note: todayEntry.note } : {}),
    };

    const others = state.bl.filter((e) => e.date !== today);
    const nextState: AppState = {
      ...state,
      bl: [...others, updatedEntry].sort((a, b) => a.date.localeCompare(b.date)),
      st: { ...state.st, lb: today },
    };

    setState(nextState);
    runCloudWrite(
      async (user) => {
        const tasks: Promise<unknown>[] = [
          upsertBacklogLogInCloud(user.uid, updatedEntry),
          syncProfileStatsInCloud(user.uid, nextState),
        ];
        if (widgetFeedTokenRef.current) {
          tasks.push(syncWidgetFeedInCloud(widgetFeedTokenRef.current, nextState));
        }
        await Promise.all(tasks);
      },
      { projectedState: nextState },
    );
  };

  const handleDeleteBacklogEntry = (date: string) => {
    const nextState: AppState = {
      ...state,
      bl: state.bl.filter((e) => e.date !== date),
    };
    setState(nextState);
    runCloudWrite(
      async (user) => {
        if (isStoragePaused) {
          await deleteBacklogLogInCloud(user.uid, date);
        } else {
          const tasks: Promise<unknown>[] = [
            deleteBacklogLogInCloud(user.uid, date),
            syncProfileStatsInCloud(user.uid, nextState),
          ];
          if (widgetFeedTokenRef.current) {
            tasks.push(syncWidgetFeedInCloud(widgetFeedTokenRef.current, nextState));
          }
          await Promise.all(tasks);
        }
      },
      { allowWhenOverQuota: true },
    );
    showToast('Backlog entry deleted');
  };

  const handleUpdatePrefs = (patch: Partial<UserPreferences>) => {
    setState((prev) => {
      if (!isDevAdmin) {
        const { stream: _s, examTarget: _e, ...allowedPatch } = patch;
        void _s;
        void _e;
        return {
          ...prev,
          prefs: { ...prev.prefs, ...allowedPatch },
        };
      }
      return {
        ...prev,
        prefs: { ...prev.prefs, ...patch },
      };
    });
  };

  const handleResetPrefs = () => {
    setState((prev) => {
      if (!isDevAdmin) {
        const streamSubs = getSubjectsForStream(prev.prefs.stream);
        return {
          ...prev,
          rt: '20:00',
          prefs: {
            ...DEFAULT_PREFS,
            stream: prev.prefs.stream,
            examTarget: prev.prefs.examTarget,
            defaultSubject: streamSubs[0],
          },
        };
      }
      return {
        ...prev,
        rt: '20:00',
        prefs: { ...DEFAULT_PREFS },
      };
    });
    showToast('Settings reset to defaults');
  };

  const handleClearAll = () => {
    const clearedState: AppState = {
      sample: 0,
      c: [],
      m: [],
      bl: [],
      log: {},
      st: { streak: 0, last: '', lm: '', lb: todayISO() },
      rt: state.rt || '20:00',
      prefs: state.prefs,
    };
    lastSyncedPrefsKeyRef.current = buildSyncedPrefsKey(clearedState.rt, clearedState.prefs);
    setState(clearedState);
    runCloudWrite(
      (user) => clearAndReplaceCloudState(user, clearedState, !isStoragePaused, isDevAdmin),
      { allowWhenOverQuota: true },
    );
    setReviewSession(null);
    setDrillSession(null);
    showToast(googleUser ? 'All synced data cleared' : 'All local data cleared');
  };

  const handleLoadSample = () => {
    const seed = createSeedState(state.prefs.stream, state.prefs.examTarget);
    const seedState: AppState = {
      ...seed,
      prefs: {
        ...seed.prefs,
        theme: state.prefs.theme,
        uiStyle: state.prefs.uiStyle,
        glass: state.prefs.glass,
        materialYou: state.prefs.materialYou,
      },
    };
    lastSyncedPrefsKeyRef.current = buildSyncedPrefsKey(seedState.rt, seedState.prefs);
    setState(seedState);
    runCloudWrite(
      (user) => clearAndReplaceCloudState(user, seedState, true, isDevAdmin),
      { projectedState: seedState },
    );
    showToast(`Sample ${getStreamConfig(state.prefs.stream).shortLabel} pack loaded`);
  };

  const streamConfig = getStreamConfig(state.prefs.stream);
  const brandPrefix = getBrandPrefix(state.prefs.stream, state.prefs.examTarget);
  const canUseDiagrams = isJeeExamTarget(state.prefs.examTarget);

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-dvh flex flex-col md:flex-row relative overflow-x-clip text-slate-900 dark:text-slate-100">
      {/* Calm breathing ambient warmth & subtle tactile surface grain */}
      {isSolidTheme && !isAtelierTheme && hasAppAccess && googleUser && (
        <div aria-hidden="true" className="fixed inset-0 -z-10 pointer-events-none overflow-hidden select-none">
          <div className="absolute -inset-[18%] sanctuary-ambient-bg sanctuary-orb-a" />
          <div className="absolute -inset-[18%] sanctuary-ambient-bg-alt sanctuary-orb-b" />
        </div>
      )}
      {isAtelierTheme && <CrimsonAtelierBackdrop isDark={isDark} />}
      {hasAppAccess && googleUser && <div aria-hidden="true" className="sanctuary-grain" />}

      {/* High-Definition Sculptural Prism Studio Backdrop & Crisp Optical Grid (Liquid Glass mode only) */}
      {isGlassTheme && (
        <div className="fixed inset-0 -z-10 pointer-events-none overflow-hidden select-none">
          {/* Light Mode Studio Prism Wallpaper */}
          <img
            src={backdropDiamondLight}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 ${
              isDark ? 'opacity-0' : 'opacity-100'
            }`}
          />
          {/* Dark Mode Obsidian Prism Wallpaper */}
          <img
            src={backdropDiamondDark}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 ${
              isDark ? 'opacity-100' : 'opacity-0'
            }`}
          />
          {/* Subtle balanced veil to preserve vivid prism caustics while ensuring crisp typography legibility */}
          <div
            className={`absolute inset-0 transition-colors duration-300 ${
              isDark
                ? 'bg-gradient-to-br from-slate-950/35 via-transparent to-indigo-950/35'
                : 'bg-gradient-to-br from-white/25 via-transparent to-sky-100/25'
            }`}
          />
          {/* Crisp Architectural Coordinate Grid — bends visibly at every 22px liquid-glass bevel */}
          <div className="ambient-grid absolute inset-0" />
          <div className="ambient-grid-fine absolute inset-0" />
        </div>
      )}

      {/* Mandatory Sign-In & Student Approval Gate */}
      {!hasAppAccess || !googleUser ? (
        <AuthAccessGate
          authReady={authReady}
          googleUser={googleUser}
          accessLoading={accessLoading}
          accessRecord={accessRecord}
          isSigningIn={isGoogleSigningIn}
          authError={authError}
          isDark={isDark}
          isMaterialYou={isSolidTheme}
          onToggleTheme={toggleTheme}
          onGoogleSignIn={handleGoogleSignIn}
          onGoogleSignOut={handleGoogleSignOut}
          onToast={showToast}
        />
      ) : (
        <>
      {/* Desktop Persistent Sidebar (Floating Diamond Glass or Solid Theme Navigation Drawer) */}
      <aside
        aria-label="Sidebar navigation"
        className="hidden md:flex md:flex-col w-60 shrink-0 sticky top-3 z-30 md:self-start h-[calc(100dvh-1.5rem)] ml-3 my-3 liquid-glass m3-sidebar p-4"
      >
        <div className="px-2 pt-1 pb-4">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap cursor-pointer"
          >
            {brandPrefix}{' '}
            <span
              className={
                isSolidTheme
                  ? 'm3-accent-text'
                  : 'bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 dark:from-indigo-400 dark:via-violet-400 dark:to-fuchsia-400 bg-clip-text text-transparent'
              }
            >
              Recall OS
            </span>
          </button>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {streamConfig.shortLabel} · {formatExamLabel(state.prefs.examTarget)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveModal({ type: 'capture' })}
          className={
            isSolidTheme
              ? 'mb-5 w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold m3-fab active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer'
              : 'mb-5 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-indigo-600/25 hover:brightness-105 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer'
          }
        >
          <Plus className="w-4 h-4 shrink-0" />
          Capture concept
        </button>

        <nav className="space-y-1 flex-1 overflow-y-auto lab-scroll" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = !reviewSession && view === item.id;
            const itemLabel =
              item.id === 'formulas'
                ? streamConfig.referenceNavLabel
                : item.id === 'developer' && unseenAnnouncements.length > 0
                  ? `${item.label} (${unseenAnnouncements.length})`
                  : item.label;
            return (
              <motion.button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                whileHover={{ x: 3 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className={`relative isolate w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? isSolidTheme
                      ? 'text-[var(--th-on-primary-soft,var(--m3-on-secondary-container))] font-bold'
                      : 'text-slate-950 dark:text-white font-bold'
                    : isSolidTheme
                      ? 'm3-nav-idle text-slate-700 hover:text-slate-950 hover:bg-black/5 dark:text-slate-200 dark:hover:text-white dark:hover:bg-white/8'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-white/45 dark:text-slate-200 dark:hover:text-white dark:hover:bg-white/10'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="activeDesktopNavGlide"
                    aria-hidden="true"
                    transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.85 }}
                    className={`absolute inset-0 z-0 ${
                      isSolidTheme
                        ? 'm3-nav-pill'
                        : 'rounded-xl bg-white/80 shadow-sm border border-white/85 dark:bg-white/16 dark:border-white/20'
                    }`}
                  />
                )}
                <Icon
                  className={`relative z-10 w-4 h-4 shrink-0 transition-transform duration-200 ${
                    isActive
                      ? isSolidTheme
                        ? 'text-current scale-105'
                        : 'text-indigo-600 dark:text-indigo-300 scale-105'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                <span className="relative z-10">{itemLabel}</span>
              </motion.button>
            );
          })}
        </nav>

        <div className="mt-4 pt-4 border-t border-slate-900/10 dark:border-white/12 space-y-2">
          {/* Light / Dark Mode Switch */}
          <div
            className="grid grid-cols-2 gap-1 p-1 ui-segmented"
            role="radiogroup"
            aria-label="Color theme"
          >
            <button
              type="button"
              role="radio"
              aria-checked={!isDark}
              data-active={!isDark}
              onClick={() => setTheme('light')}
              className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
            >
              <Sun className="w-3.5 h-3.5 shrink-0" />
              Light
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={isDark}
              data-active={isDark}
              onClick={() => setTheme('dark')}
              className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
            >
              <Moon className="w-3.5 h-3.5 shrink-0" />
              Dark
            </button>
          </div>

          {/* Google Account & Cloud Sync */}
          {googleUser ? (
            <div className="rounded-xl liquid-glass-inset px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {googleUser.displayName || 'Google account'}
                </p>
                {googleUser.email && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                    {googleUser.email}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void handleGoogleSignOut()}
                aria-label="Sign out"
                title="Sign out"
                className="min-h-[32px] min-w-[32px] shrink-0 flex items-center justify-center ui-icon-btn cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <GoogleSignInButton
              onClick={() => void handleGoogleSignIn()}
              loading={isGoogleSigningIn}
              label="Sign in with Google"
              className="w-full"
            />
          )}

          <button
            type="button"
            onClick={() => navigate('settings')}
            className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
              !reviewSession && view === 'settings'
                ? isSolidTheme
                  ? 'm3-nav-pill font-bold border border-transparent'
                  : 'bg-white/80 text-slate-950 shadow-sm border border-white/85 dark:bg-white/16 dark:text-white dark:border-white/20'
                : isSolidTheme
                  ? 'm3-nav-idle text-slate-700 hover:text-slate-950 hover:bg-black/5 border border-transparent dark:text-slate-200 dark:hover:text-white dark:hover:bg-white/8'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-white/45 border border-transparent dark:text-slate-200 dark:hover:text-white dark:hover:bg-white/10'
            }`}
          >
            <Settings
              className={`w-4 h-4 shrink-0 ${
                !reviewSession && view === 'settings'
                  ? isSolidTheme
                    ? 'text-current'
                    : 'text-indigo-600 dark:text-indigo-300'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            />
            <span>Settings</span>
          </button>
          <PWAInstallButton variant="drawer" />
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-2 z-40 mx-3 mt-2 h-14 liquid-glass m3-sidebar">
        <div className="h-full px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-slate-800 hover:bg-white/50 dark:text-slate-100 dark:hover:bg-white/10 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              {brandPrefix}{' '}
              <span
                className={
                  isSolidTheme
                    ? 'm3-accent-text'
                    : 'bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 dark:from-indigo-400 dark:via-violet-400 dark:to-fuchsia-400 bg-clip-text text-transparent'
                }
              >
                Recall
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center ui-icon-btn cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 ui-accent-text" />}
            </button>
            <button
              type="button"
              onClick={() => setActiveModal({ type: 'capture' })}
              className={
                isSolidTheme
                  ? 'min-h-[40px] inline-flex items-center gap-1.5 m3-fab px-4 py-2 text-xs font-bold active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer'
                  : 'min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-indigo-600/20 hover:brightness-105 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer'
              }
            >
              <Plus className="w-4 h-4" />
              Capture
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
      {drawerOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 md:hidden bg-slate-950/45 backdrop-blur-xs p-2"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <motion.aside
            initial={{ x: '-100%', opacity: 0.7 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '-100%', opacity: 0.6 }}
            transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.9 }}
            className="w-72 h-full liquid-glass-strong p-5 flex flex-col"
          >
            <div className="flex items-center justify-between mb-6">
              <div>
                <span className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {brandPrefix}{' '}
                  <span
                    className={
                      isSolidTheme
                        ? 'm3-accent-text'
                        : 'bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 dark:from-indigo-400 dark:via-violet-400 dark:to-fuchsia-400 bg-clip-text text-transparent'
                    }
                  >
                    Recall OS
                  </span>
                </span>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {streamConfig.shortLabel} · {formatExamLabel(state.prefs.examTarget)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center ui-icon-btn cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="space-y-1.5 flex-1 overflow-y-auto lab-scroll">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = !reviewSession && view === item.id;
                const itemLabel =
                  item.id === 'formulas'
                    ? streamConfig.referenceNavLabel
                    : item.id === 'developer' && unseenAnnouncements.length > 0
                      ? `${item.label} (${unseenAnnouncements.length})`
                      : item.label;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full min-h-[48px] flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                      isActive
                        ? isSolidTheme
                          ? 'm3-nav-pill font-bold'
                          : 'bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white font-bold shadow-md shadow-indigo-600/20'
                        : isSolidTheme
                          ? 'm3-nav-idle text-slate-700 hover:text-slate-950 hover:bg-black/5 dark:text-slate-200 dark:hover:text-white dark:hover:bg-white/8'
                          : 'text-slate-700 hover:text-slate-950 hover:bg-white/60 dark:text-slate-200 dark:hover:text-white dark:hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span>{itemLabel}</span>
                  </button>
                );
              })}
            </nav>

            <div className="pt-4 border-t border-slate-900/10 dark:border-white/12 space-y-2">
              <div
                className="grid grid-cols-2 gap-1 p-1 ui-segmented"
                role="radiogroup"
                aria-label="Color theme"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={!isDark}
                  data-active={!isDark}
                  onClick={() => setTheme('light')}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
                >
                  <Sun className="w-3.5 h-3.5 shrink-0" />
                  Light
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={isDark}
                  data-active={isDark}
                  onClick={() => setTheme('dark')}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
                >
                  <Moon className="w-3.5 h-3.5 shrink-0" />
                  Dark
                </button>
              </div>

              {googleUser ? (
                <div className="rounded-xl liquid-glass-inset px-3 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {googleUser.displayName || 'Google account'}
                    </p>
                    {googleUser.email && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                        {googleUser.email}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleGoogleSignOut()}
                    aria-label="Sign out"
                    title="Sign out"
                    className="min-h-[36px] min-w-[36px] shrink-0 flex items-center justify-center ui-icon-btn cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <GoogleSignInButton
                  onClick={() => void handleGoogleSignIn()}
                  loading={isGoogleSigningIn}
                  label="Sign in with Google"
                  className="w-full"
                />
              )}

              <button
                type="button"
                onClick={() => navigate('settings')}
                className={`w-full min-h-[48px] flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                  !reviewSession && view === 'settings'
                    ? isSolidTheme
                      ? 'm3-nav-pill font-bold'
                      : 'bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white font-bold shadow-md shadow-indigo-600/20'
                    : isSolidTheme
                      ? 'm3-nav-idle text-slate-700 hover:text-slate-950 hover:bg-black/5 dark:text-slate-200 dark:hover:text-white dark:hover:bg-white/8'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-white/60 dark:text-slate-200 dark:hover:text-white dark:hover:bg-white/10'
                }`}
              >
                <Settings className="w-5 h-5 shrink-0" />
                <span>Settings</span>
              </button>
              <PWAInstallButton variant="drawer" />
            </div>
          </motion.aside>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Main Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={reviewSession ? 'review-session' : view}
            initial={{ opacity: 0, y: 12, scale: 0.996 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.998 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          >
          {reviewSession ? (
            <ReviewSessionView
              session={reviewSession}
              concepts={state.c}
              allCaughtUpToday={getDueConcepts(state.c).length === 0}
              isDark={isDark}
              canEditDiagrams={canUseDiagrams}
              onUpdateConceptDiagram={handleUpdateConceptDiagram}
              onToast={showToast}
              onReveal={revealReviewCard}
              onGrade={gradeReviewCard}
              onFinish={() => {
                setReviewSession(null);
                setView('home');
              }}
            />
          ) : view === 'home' ? (
            <HomeView
              state={state}
              isDark={isDark}
              onStartReview={startReview}
              onOpenCapture={() => setActiveModal({ type: 'capture' })}
              onOpenMistakeModal={(prefill) =>
                setActiveModal({ type: 'trap', prefill })
              }
              onStartSundayTrapDrill={() => startDrillDeck('traps')}
              onUpdateReminderTime={(time) =>
                setState((prev) => ({ ...prev, rt: time }))
              }
              onExportAllCalendar={() =>
                handleExportCalendar(state.c.map((c) => c.id))
              }
              onOpenDataModal={() => setActiveModal({ type: 'data' })}
              onOpenCompletedVault={() => {
                setVaultTab('completed');
                setReviewSession(null);
                setDrillSession(null);
                setView('vault');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenBacklog={() => navigate('backlog')}
            />
          ) : view === 'vault' ? (
            <VaultView
              concepts={state.c}
              stream={state.prefs.stream}
              isDark={isDark}
              canEditDiagrams={canUseDiagrams}
              activeTab={vaultTab}
              onTabChange={setVaultTab}
              onDeleteConcept={handleDeleteConcept}
              onRestartConcept={handleRestartConcept}
              onUpdateConceptDiagram={handleUpdateConceptDiagram}
              onExportConceptCalendar={(id) => handleExportCalendar([id])}
              onOpenCapture={() => setActiveModal({ type: 'capture' })}
              onToast={showToast}
            />
          ) : view === 'chapters' ? (
            <ChapterRevisionView
              concepts={state.c}
              mistakes={state.m}
              stream={state.prefs.stream}
              isDark={isDark}
              canEditDiagrams={canUseDiagrams}
              onUpdateConceptDiagram={handleUpdateConceptDiagram}
              onRestartConcept={handleRestartConcept}
              onCycleSeverity={handleCycleSeverity}
              onOpenCaptureForChapter={(sub, ch) =>
                setActiveModal({ type: 'capture', prefillSub: sub, prefillCh: ch })
              }
              onOpenTrapForChapter={(prefill) =>
                setActiveModal({ type: 'trap', prefill })
              }
              onToast={showToast}
            />
          ) : view === 'mist' ? (
            <MistakesView
              mistakes={state.m}
              onOpenTrapModal={(prefill) =>
                setActiveModal({ type: 'trap', prefill })
              }
              onStartTrapFlashcards={() => startDrillDeck('traps')}
              onCycleSeverity={handleCycleSeverity}
              onDeleteMistake={handleDeleteMistake}
            />
          ) : view === 'backlog' ? (
            <BacklogView
              entries={state.bl}
              stream={state.prefs.stream}
              isDark={isDark}
              onOpenCheckin={() =>
                setActiveModal({ type: 'backlog', isDailyAuto: false })
              }
              onQuickAdjust={handleQuickAdjustBacklog}
              onDeleteEntry={handleDeleteBacklogEntry}
            />
          ) : view === 'drill' ? (
            <DrillView
              concepts={state.c}
              mistakes={state.m}
              deck={drillSession}
              stream={state.prefs.stream}
              examTarget={state.prefs.examTarget}
              userUid={googleUser.uid}
              isDark={isDark}
              canEditDiagrams={canUseDiagrams}
              onUpdateConceptDiagram={handleUpdateConceptDiagram}
              onToast={showToast}
              onStartDeck={startDrillDeck}
              onRevealDeckCard={revealDrillCard}
              onGradeDeckCard={gradeDrillCard}
              onCloseDeck={() => {
                const backTo = drillSession?.origin === 'mist' ? 'mist' : 'drill';
                setDrillSession(null);
                setView(backTo);
              }}
              onSaveQuizTrap={handleSaveQuizTrap}
              onOpenSettings={() => navigate('settings')}
            />
          ) : view === 'formulas' ? (
            <FormulaGuideView stream={state.prefs.stream} onToast={showToast} />
          ) : view === 'developer' ? (
            <DeveloperView
              googleUser={googleUser}
              onToast={showToast}
              announcements={devAnnouncements}
              seenAnnouncementIds={seenAnnouncementIds}
              onMarkAnnouncementSeen={markAnnouncementSeen}
              onMarkAllAnnouncementsSeen={markAllAnnouncementsSeen}
            />
          ) : view === 'about' ? (
            <AboutView
              stream={state.prefs.stream}
              examTarget={state.prefs.examTarget}
              isDevAdmin={isDevAdmin}
              hiddenChangelogVersions={hiddenChangelogVersions}
              onUpdateHiddenChangelogVersions={handleUpdateHiddenChangelogVersions}
              onOpenPlaybook={() => navigate('play')}
              onOpenSettings={() => navigate('settings')}
              onOpenDeveloper={() => navigate('developer')}
              onToast={showToast}
            />
          ) : view === 'settings' ? (
            <SettingsView
              state={state}
              isDark={isDark}
              onUpdatePrefs={handleUpdatePrefs}
              onResetPrefs={handleResetPrefs}
              onUpdateReminderTime={(time) =>
                setState((prev) => ({ ...prev, rt: time }))
              }
              onExportAllCalendar={() =>
                handleExportCalendar(state.c.map((c) => c.id))
              }
              googleUser={googleUser}
              needsGoogleAuth={needsGoogleAuth}
              isGoogleSigningIn={isGoogleSigningIn}
              onGoogleSignIn={handleGoogleSignIn}
              onConnectGoogleCalendar={handleConnectGoogleCalendar}
              onGoogleSignOut={handleGoogleSignOut}
              onOpenBacklogCheckin={() =>
                setActiveModal({ type: 'backlog', isDailyAuto: false })
              }
              onExportJSON={handleExportJSON}
              onImportJSON={handleImportJSON}
              onImportPhotosOnly={handleImportPhotosOnly}
              onClearAll={handleClearAll}
              onLoadSample={handleLoadSample}
              cloudStorageInfo={{
                usedBytes: estimatedCloudBytes,
                quotaKb: studentQuotaKb,
                isDevAdmin,
              }}
              onOpenDeveloper={() => navigate('developer')}
              onWidgetTokenChange={(tok) => {
                widgetFeedTokenRef.current = tok;
              }}
              onToast={showToast}
            />
          ) : (
            <PlaybookView
              examTarget={state.prefs.examTarget}
              isDark={isDark}
              onToast={showToast}
            />
          )}
          </motion.div>
          </AnimatePresence>
        </main>

        {/* Quiet Luminous Footer */}
        <footer className="border-t border-slate-900/10 dark:border-white/12 py-5 mt-8">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Flame className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                {brandPrefix} Recall OS · 1-3-7-21 Active Recall
              </span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
              <button
                type="button"
                onClick={() => navigate('about')}
                title="View release details and build count"
                className="font-mono text-[11px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors tabular-nums cursor-pointer"
              >
                {BUILD_INFO.footerLabel}
              </button>
            </div>
            <div className="flex items-center gap-5">
              <PWAInstallButton variant="footer" />
              <button
                type="button"
                onClick={() => navigate('settings')}
                className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white transition-colors cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                Settings
              </button>
              <button
                type="button"
                onClick={() => setActiveModal({ type: 'data' })}
                className="inline-flex items-center gap-1.5 font-semibold ui-accent-text hover:opacity-80 transition-opacity cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" />
                Data &amp; Backup
              </button>
            </div>
          </div>
        </footer>
      </div>

      <OfflineIndicator />

      {/* Active Modals */}
      {activeModal?.type === 'capture' && (
        <CaptureConceptModal
          stream={state.prefs.stream}
          isDark={isDark}
          canUseDiagrams={canUseDiagrams}
          defaultSubject={activeModal.prefillSub || state.st.lastSub || state.prefs.defaultSubject}
          defaultChapter={activeModal.prefillCh !== undefined ? activeModal.prefillCh : state.st.lastCh || ''}
          onOpenFormulaGuide={() => {
            setActiveModal(null);
            navigate('formulas');
          }}
          onClose={() => setActiveModal(null)}
          onSave={handleSaveConcept}
          onToast={showToast}
        />
      )}

      {activeModal?.type === 'replay' && (
        <ReplayModal
          concept={activeModal.concept}
          reminderTime={state.rt}
          replaySound={state.prefs.replaySound}
          onUpdateReminderTime={(time) =>
            setState((prev) => ({ ...prev, rt: time }))
          }
          onExportConceptCalendar={(id) => handleExportCalendar([id])}
          onClose={() => setActiveModal(null)}
          onToast={showToast}
        />
      )}

      {activeModal?.type === 'trap' && (
        <LogTrapModal
          stream={state.prefs.stream}
          prefill={activeModal.prefill}
          defaultSubject={state.prefs.defaultSubject}
          onClose={() => setActiveModal(null)}
          onSave={handleSaveTrap}
          onToast={showToast}
        />
      )}

      {activeModal?.type === 'forgot' && (
        <ForgotPromptModal
          concept={activeModal.concept}
          onLogTrap={() =>
            setActiveModal({
              type: 'trap',
              prefill: {
                sub: activeModal.concept.sub,
                ch: activeModal.concept.ch,
                cn: activeModal.concept.t,
                cat: streamConfig.mistakeCategories[0] || 'Formula forgotten',
              },
            })
          }
          onSkip={() => setActiveModal(null)}
        />
      )}

      {activeModal?.type === 'backlog' && (
        <BacklogCheckinModal
          entries={state.bl}
          stream={state.prefs.stream}
          isDailyAuto={activeModal.isDailyAuto}
          onSave={handleSaveBacklog}
          onSkip={
            activeModal.isDailyAuto
              ? handleSkipBacklogToday
              : () => setActiveModal(null)
          }
        />
      )}

      {activeModal?.type === 'calendar' && (
        <CalendarSyncModal
          concepts={state.c.filter((c) => activeModal.conceptIds.includes(c.id))}
          reminderTime={state.rt}
          googleUser={googleUser}
          needsAuth={needsGoogleAuth}
          isSigningIn={isGoogleSigningIn}
          onUpdateReminderTime={(time) =>
            setState((prev) => ({ ...prev, rt: time }))
          }
          onGoogleSignIn={handleConnectGoogleCalendar}
          onGoogleSignOut={handleGoogleSignOut}
          onAuthExpired={handleGoogleAuthExpired}
          onClose={() => setActiveModal(null)}
          onToast={showToast}
        />
      )}

      {activeModal?.type === 'data' && (
        <DataBackupModal
          state={state}
          onExportJSON={handleExportJSON}
          onImportJSON={handleImportJSON}
          onImportPhotosOnly={handleImportPhotosOnly}
          onClearAll={handleClearAll}
          onLoadSample={handleLoadSample}
          onClose={() => setActiveModal(null)}
          onToast={showToast}
        />
      )}

      {/* Developer Broadcast & Personal Message Popup (shown first to students) */}
      {!isDevAdmin && !activeModal && !reviewSession && unseenAnnouncements.length > 0 && (
        <DeveloperAnnouncementModal
          announcements={unseenAnnouncements}
          onDismissOne={markAnnouncementSeen}
          onDismissAll={markAllAnnouncementsSeen}
          onOpenDeveloperTab={(id) => {
            markAnnouncementSeen(id);
            navigate('developer');
          }}
        />
      )}

      {/* Daily Review Completion Confetti */}
      <ConfettiBurst triggerId={confettiTrigger} />
        </>
      )}

      {/* Toast Notification */}
      <AnimatePresence>
      {toastMsg && (
        <motion.div
          key={toastMsg}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: -18, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -14, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 460, damping: 32 }}
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[60] max-w-[calc(100vw-2rem)] liquid-glass-strong rounded-full! px-5 py-2.5 text-center text-xs sm:text-sm font-bold text-slate-900 dark:text-white"
        >
          {toastMsg}
        </motion.div>
      )}
      </AnimatePresence>
    </div>
    </MotionConfig>
  );
}
