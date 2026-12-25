import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bell,
  BellOff,
  BellRing,
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  HardDrive,
  ImagePlus,
  KeyRound,
  Lock,
  LogOut,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  Shield,
  Sliders,
  Sun,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type { AppState, StreamId, Subject, UserPreferences } from '../types';
import {
  SUBJECTS,
  daysDiff,
  normalizeBacklogEntries,
  normalizePrefs,
  playChime,
  todayISO,
} from '../utils/scheduler';
import {
  ALL_STREAMS,
  coerceExamForStream,
  formatExamLabel,
  getExamsForStream,
  getStreamConfig,
  getSubjectsForStream,
} from '../utils/streams';
import {
  formatBytesCompact,
  formatMegabytes,
  formatStorageQuota,
  isDeveloperAccount,
} from '../utils/firestoreSync';
import {
  GEMINI_API_KEY_PORTAL_URL,
  clearStudentApiKey,
  getStudentApiKey,
  isPlausibleGeminiApiKey,
  maskApiKey,
  saveStudentApiKey,
} from '../utils/userApiKey';
import type { BackupPhotoConceptLike } from '../utils/image';
import { PWAInstallButton } from './PWAInstallButton';
import { GlassLabLockModal, LiquidGlassLabPanel } from './LiquidGlassLab';
import { CrimsonAtelierPanel } from './CrimsonAtelier';
import { GoogleSignInButton } from './GoogleSignInButton';
import { DeveloperPerformancePanel } from './DeveloperPerformancePanel';
import { BacklogWidgetFeedCard } from './BacklogWidgetFeedCard';
import {
  disablePushNotificationsForDevice,
  enablePushNotificationsForDevice,
  fetchPushServerStatus,
  getActivePushSubscription,
  getPushDeviceDiagnostics,
  isIosNonStandalone,
  isWebPushSupported,
  sendLocalTestNotification,
  sendTestPushToMyDevices,
} from '../utils/pushNotifications';
import { BUILD_INFO } from '../utils/buildInfo';

interface SettingsViewProps {
  state: AppState;
  isDark?: boolean;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onResetPrefs: () => void;
  onUpdateReminderTime: (time: string) => void;
  onExportAllCalendar: () => void;
  googleUser: User | null;
  needsGoogleAuth: boolean;
  isGoogleSigningIn: boolean;
  onGoogleSignIn: () => Promise<void>;
  onConnectGoogleCalendar: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onOpenBacklogCheckin: () => void;
  onExportJSON: () => void;
  onImportJSON: (data: AppState) => void;
  onImportPhotosOnly: (backupConcepts: BackupPhotoConceptLike[]) => void;
  onClearAll: () => void;
  onLoadSample: () => void;
  cloudStorageInfo?: {
    usedBytes: number;
    quotaKb: number | null;
    isDevAdmin: boolean;
  };
  onOpenDeveloper?: () => void;
  onWidgetTokenChange?: (token: string | null) => void;
  onToast: (msg: string) => void;
}


export function SettingsView({
  state,
  isDark = false,
  onUpdatePrefs,
  onResetPrefs,
  onUpdateReminderTime,
  onExportAllCalendar,
  googleUser,
  needsGoogleAuth,
  isGoogleSigningIn,
  onGoogleSignIn,
  onConnectGoogleCalendar,
  onGoogleSignOut,
  onOpenBacklogCheckin,
  onExportJSON,
  onImportJSON,
  onImportPhotosOnly,
  onClearAll,
  onLoadSample,
  cloudStorageInfo,
  onOpenDeveloper,
  onWidgetTokenChange,
  onToast,
}: SettingsViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const photoFileRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmSample, setConfirmSample] = useState(false);

  // Per-student personal Gemini API key (stored strictly in this browser, never synced to Firestore)
  const [savedApiKey, setSavedApiKey] = useState(() => getStudentApiKey(googleUser?.uid));
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showApiKeyInput, setShowApiKeyInput] = useState(false);

  // Hidden Liquid Glass Lab unlock state (re-locks on leaving Settings or reloading)
  const tapCountRef = useRef(0);
  const lastTapAtRef = useRef(0);
  const [lockModalOpen, setLockModalOpen] = useState(false);
  const [labUnlocked, setLabUnlocked] = useState(false);
  const [atelierUnlocked, setAtelierUnlocked] = useState(false);
  const [devPanelOpen, setDevPanelOpen] = useState(false);

  // Per-device background Web Push state
  const pushSupported = isWebPushSupported();
  const iosNeedsInstall = isIosNonStandalone();
  const [pushServerEnabled, setPushServerEnabled] = useState<boolean | null>(null);
  const [pushActive, setPushActive] = useState(false);
  const [pushKeyMismatch, setPushKeyMismatch] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushResult, setPushResult] = useState<{
    tone: 'ok' | 'warn' | 'err';
    text: string;
  } | null>(null);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(
    () => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'),
  );

  useEffect(() => {
    let cancelled = false;
    if (!pushSupported) {
      setPushServerEnabled(false);
      return;
    }
    void Promise.all([fetchPushServerStatus(), getActivePushSubscription()]).then(
      async ([status, sub]) => {
        if (cancelled) return;
        setPushServerEnabled(status.enabled);
        setPushActive(Boolean(sub));
        const diag = await getPushDeviceDiagnostics(status.publicKey);
        if (cancelled) return;
        setPushKeyMismatch(diag.keyMismatch);
        if (typeof Notification !== 'undefined') {
          setPushPermission(Notification.permission);
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [pushSupported, googleUser?.uid]);

  const handleTogglePush = async () => {
    if (!googleUser) {
      onToast('Sign in with Google first to enable notifications');
      return;
    }
    setPushBusy(true);
    try {
      if (pushActive) {
        await disablePushNotificationsForDevice();
        setPushActive(false);
        setPushKeyMismatch(false);
        setPushResult(null);
        onToast('Push notifications turned off on this device');
      } else {
        const res = await enablePushNotificationsForDevice(googleUser, state.prefs.stream);
        setPushActive(true);
        setPushKeyMismatch(false);
        setPushPermission('granted');
        const msg = res.refreshedKey
          ? 'Enabled with refreshed server key. Tap Send test to verify.'
          : 'Push notifications enabled on this device. Tap Send test to verify.';
        setPushResult({ tone: 'ok', text: msg });
        onToast(msg);
      }
    } catch (err) {
      if (typeof Notification !== 'undefined') {
        setPushPermission(Notification.permission);
      }
      const msg = err instanceof Error ? err.message : 'Could not update notification settings';
      setPushResult({ tone: 'err', text: msg });
      onToast(msg);
    } finally {
      setPushBusy(false);
    }
  };

  const handleRepairPushKey = async () => {
    if (!googleUser) return;
    setPushBusy(true);
    try {
      await enablePushNotificationsForDevice(googleUser, state.prefs.stream, true);
      setPushActive(true);
      setPushKeyMismatch(false);
      setPushPermission('granted');
      const msg = 'Subscription reset with current Vercel VAPID key. Tap Send test now.';
      setPushResult({ tone: 'ok', text: msg });
      onToast(msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not repair push subscription';
      setPushResult({ tone: 'err', text: msg });
      onToast(msg);
    } finally {
      setPushBusy(false);
    }
  };

  const handleLocalTestPush = async () => {
    setPushBusy(true);
    try {
      await sendLocalTestNotification();
      const msg = 'Local alert fired directly from this phone. Pull down shade to check Chrome notifications.';
      setPushResult({ tone: 'ok', text: msg });
      onToast('Local test fired — check notification shade');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Local notification failed on this browser';
      setPushResult({ tone: 'err', text: msg });
      onToast(msg);
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendTestPush = async () => {
    if (!googleUser) return;
    setPushBusy(true);
    try {
      const res = await sendTestPushToMyDevices(googleUser);
      if (res.sent > 0 && res.failed === 0) {
        const msg = `Server sent test push (${res.sent}/${res.totalMatched}). Pull down shade or lock phone to check.`;
        setPushResult({ tone: 'ok', text: msg });
        onToast(`Test push sent to ${res.sent} device${res.sent === 1 ? '' : 's'} — check shade`);
      } else if (res.totalMatched === 0) {
        const msg = 'No active push subscription found for this account yet. Tap Turn off then Enable again.';
        setPushResult({ tone: 'warn', text: msg });
        onToast('No active push subscription found for this account yet');
      } else {
        const msg = res.lastError || `Push failed (${res.sent} sent, ${res.failed} failed). Tap Repair key below.`;
        setPushResult({ tone: 'err', text: msg });
        onToast(msg);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not send test push';
      setPushResult({ tone: 'err', text: msg });
      onToast(msg);
    } finally {
      setPushBusy(false);
    }
  };

  const isDevAdmin = isDeveloperAccount(googleUser);

  const handleSaveApiKey = (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = apiKeyInput.trim();
    if (!candidate) {
      onToast('Paste your Gemini API key first');
      return;
    }
    if (!isPlausibleGeminiApiKey(candidate)) {
      onToast('That does not look like a valid Gemini API key');
      return;
    }
    const ok = saveStudentApiKey(googleUser?.uid, candidate);
    if (ok) {
      setSavedApiKey(candidate);
      setApiKeyInput('');
      setShowApiKeyInput(false);
      onToast('Personal Gemini API key saved on this device');
    } else {
      onToast('Could not save API key in browser storage');
    }
  };

  const handleRemoveApiKey = () => {
    clearStudentApiKey(googleUser?.uid);
    setSavedApiKey('');
    setApiKeyInput('');
    onToast('Personal Gemini API key removed');
  };

  const handleSecretTitleTap = () => {
    if (labUnlocked && atelierUnlocked) return;
    const now = Date.now();
    if (now - lastTapAtRef.current > 2400) {
      tapCountRef.current = 1;
    } else {
      tapCountRef.current += 1;
    }
    lastTapAtRef.current = now;

    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      setLockModalOpen(true);
    }
  };

  const { prefs } = state;
  const activeStreamConfig = getStreamConfig(prefs.stream);
  const streamExamOptions = getExamsForStream(prefs.stream);
  const streamSubjectOptions = getSubjectsForStream(prefs.stream);

  const handleStreamSelect = (nextStream: StreamId) => {
    const nextExam = coerceExamForStream(nextStream, prefs.examTarget);
    const nextSubjects = getSubjectsForStream(nextStream);
    const nextDefaultSubject = nextSubjects.includes(prefs.defaultSubject)
      ? prefs.defaultSubject
      : nextSubjects[0];
    onUpdatePrefs({
      stream: nextStream,
      examTarget: nextExam,
      defaultSubject: nextDefaultSubject,
    });
  };
  const completedCount = state.c.filter((c) => c.k >= 4).length;
  const activeDaysCount = Object.keys(state.log).filter(
    (k) => (state.log[k] || 0) > 0,
  ).length;
  const hasStudyData =
    state.c.length > 0 || state.m.length > 0 || state.bl.length > 0;

  const examDaysAway = prefs.examDate
    ? daysDiff(prefs.examDate, todayISO())
    : null;

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.c) || !Array.isArray(parsed.m)) {
          throw new Error('Invalid format');
        }
        onImportJSON({
          sample: parsed.sample ?? 0,
          c: parsed.c,
          m: parsed.m,
          bl: normalizeBacklogEntries(parsed.bl),
          log: parsed.log ?? {},
          st: {
            streak: parsed.st?.streak ?? 0,
            last: parsed.st?.last ?? '',
            lm: parsed.st?.lm ?? '',
            lb: parsed.st?.lb ?? '',
            ...(SUBJECTS.includes(parsed.st?.lastSub)
              ? { lastSub: parsed.st.lastSub as Subject }
              : {}),
            ...(typeof parsed.st?.lastCh === 'string' && parsed.st.lastCh.trim()
              ? { lastCh: parsed.st.lastCh.trim() }
              : {}),
          },
          rt: parsed.rt || '20:00',
          prefs: normalizePrefs(parsed.prefs),
        });
      } catch {
        onToast('Invalid backup file');
      } finally {
        if (fileRef.current) fileRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleImportPhotosFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.c)) {
          throw new Error('Invalid format');
        }
        onImportPhotosOnly(parsed.c as BackupPhotoConceptLike[]);
      } catch {
        onToast('Invalid backup file');
      } finally {
        if (photoFileRef.current) photoFileRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1
            onClick={handleSecretTitleTap}
            className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white select-none"
          >
            Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Customize your appearance, study targets, daily check-in behavior, calendar reminders, and local backups.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          {isDevAdmin && (
            <button
              type="button"
              onClick={() => setDevPanelOpen((open) => !open)}
              className="min-h-[40px] inline-flex items-center gap-2 ui-btn-tonal px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              {devPanelOpen ? 'Hide developer' : 'Developer options'}
            </button>
          )}
          <button
            type="button"
            onClick={onResetPrefs}
            className="min-h-[40px] inline-flex items-center gap-2 ui-btn-secondary px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset defaults
          </button>
        </div>
      </div>

      {/* Developer Options: Fleet Learner Performance Dashboard (Admin-Only) */}
      {isDevAdmin && devPanelOpen && googleUser && (
        <DeveloperPerformancePanel
          currentUid={googleUser.uid}
          onClose={() => setDevPanelOpen(false)}
          onToast={onToast}
        />
      )}

      {/* Hidden UI Theme Lab (App Customisation unlocked via time-based passcode) */}
      {labUnlocked && (
        <LiquidGlassLabPanel
          uiStyle={prefs.uiStyle}
          config={prefs.glass}
          materialYou={prefs.materialYou}
          isDark={isDark}
          onChangeUiStyle={(uiStyle) => onUpdatePrefs({ uiStyle })}
          onChange={(glass) => onUpdatePrefs({ glass })}
          onChangeMaterialYou={(materialYou) => onUpdatePrefs({ materialYou })}
          onLock={() => {
            setLabUnlocked(false);
            onToast('Theme Lab locked');
          }}
          onToast={onToast}
        />
      )}

      {/* Secret Crimson Atelier Theme Studio (unlocked with dedicated code) */}
      {atelierUnlocked && (
        <CrimsonAtelierPanel
          isDark={isDark}
          isActive={prefs.uiStyle === 'crimson-atelier'}
          onSetTheme={(theme) => onUpdatePrefs({ theme })}
          onActivate={() => onUpdatePrefs({ uiStyle: 'crimson-atelier' })}
          onReturnStandard={() => {
            onUpdatePrefs({ uiStyle: 'material-you' });
            onToast('Returned to standard theme');
          }}
          onLock={() => {
            setAtelierUnlocked(false);
            onToast('Crimson Atelier locked');
          }}
          onToast={onToast}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Primary Column: Study Preferences + Check-in & Reminders */}
        <div className="lg:col-span-7 space-y-6">
          {/* Study Preferences */}
          <section className="liquid-glass p-6 space-y-6">
            <div className="flex items-center gap-2.5 text-slate-900 dark:text-white">
              <Sliders className="w-4 h-4 ui-accent-text shrink-0" />
              <h2 className="text-base font-bold">Study preferences</h2>
            </div>

            {/* Appearance: Light / Dark */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Appearance
                </span>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Switch between light and dark mode for comfortable day or night study.
                </p>
              </div>
              <div
                className="inline-flex items-center gap-1 p-1 ui-segmented shrink-0 self-start sm:self-auto"
                role="radiogroup"
                aria-label="Color mode"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={prefs.theme === 'light'}
                  data-active={prefs.theme === 'light'}
                  onClick={() => onUpdatePrefs({ theme: 'light' })}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sun className="w-3.5 h-3.5 shrink-0" />
                  Light
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={prefs.theme === 'dark'}
                  data-active={prefs.theme === 'dark'}
                  onClick={() => onUpdatePrefs({ theme: 'dark' })}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Moon className="w-3.5 h-3.5 shrink-0" />
                  Dark
                </button>
              </div>
            </div>

            {/* Academic Stream & Target Exam: Interactive for Developer, Locked Read-Only for Students */}
            <div className="pt-4 border-t border-slate-900/10 dark:border-white/12 space-y-5">
            {isDevAdmin ? (
              <>
                {/* Academic Stream */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Academic stream (developer)
                    </label>
                    <span className="text-[11px] font-semibold ui-accent-text">
                      {activeStreamConfig.label}
                    </span>
                  </div>
                  <div
                    className="flex flex-wrap items-center gap-1.5 p-1.5 ui-segmented ui-segmented-box"
                    role="radiogroup"
                    aria-label="Academic stream"
                  >
                    {ALL_STREAMS.map((id) => {
                      const cfg = getStreamConfig(id);
                      const active = prefs.stream === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-active={active}
                          data-tone="primary"
                          onClick={() => handleStreamSelect(id)}
                          className="min-h-[36px] px-3 py-1.5 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {cfg.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {activeStreamConfig.description}
                  </p>
                </div>

                {/* Target Exam (Filtered to Active Stream + Boards) */}
                <div className="space-y-2 pt-4 border-t border-slate-900/10 dark:border-white/12">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Target exam · {activeStreamConfig.shortLabel} &amp; Boards
                  </label>
                  <div
                    className="flex flex-wrap items-center gap-1.5 p-1.5 ui-segmented ui-segmented-box"
                    role="radiogroup"
                    aria-label="Target exam"
                  >
                    {streamExamOptions.map((option) => {
                      const active = prefs.examTarget === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-active={active}
                          data-tone="primary"
                          onClick={() => onUpdatePrefs({ examTarget: option })}
                          className="min-h-[36px] px-3 py-1.5 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {formatExamLabel(option)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-lg liquid-glass-inset p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Lock className="w-4 h-4 ui-accent-text shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        Academic stream &amp; target exam
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                        Locked after your first sign-in. Only the developer can update your assigned stream or target exam.
                      </p>
                    </div>
                  </div>
                  {onOpenDeveloper && (
                    <button
                      type="button"
                      onClick={onOpenDeveloper}
                      className="min-h-[34px] shrink-0 ui-btn-secondary px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      Request change
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-900/10 dark:border-white/10">
                  <div className="rounded-lg bg-white/55 dark:bg-white/5 border border-slate-900/10 dark:border-white/10 px-3 py-2">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Academic stream
                    </div>
                    <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                      {activeStreamConfig.label}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white/55 dark:bg-white/5 border border-slate-900/10 dark:border-white/10 px-3 py-2">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Target exam
                    </div>
                    <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                      {formatExamLabel(prefs.examTarget)}
                    </div>
                  </div>
                </div>
              </div>
            )}
            </div>

            {/* Target Exam Date */}
            <div className="space-y-2 pt-4 border-t border-slate-900/10 dark:border-white/12">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="settings-exam-date"
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Target exam date · optional
                </label>
                {examDaysAway !== null && (
                  <span className="text-xs font-bold ui-accent-text tabular-nums">
                    {examDaysAway > 0
                      ? `${examDaysAway} day${examDaysAway === 1 ? '' : 's'} remaining`
                      : examDaysAway === 0
                        ? 'Exam day today'
                        : `${Math.abs(examDaysAway)} day${Math.abs(examDaysAway) === 1 ? '' : 's'} ago`}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  id="settings-exam-date"
                  type="date"
                  value={prefs.examDate}
                  onChange={(e) => onUpdatePrefs({ examDate: e.target.value })}
                  className="min-h-[44px] flex-1 min-w-[180px] ui-input px-3.5 text-sm text-slate-900 dark:text-slate-100 tabular-nums"
                />
                {prefs.examDate && (
                  <button
                    type="button"
                    onClick={() => onUpdatePrefs({ examDate: '' })}
                    className="min-h-[44px] ui-btn-secondary px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Clear date
                  </button>
                )}
              </div>
            </div>

            {/* Daily Review Goal */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-900/10 dark:border-white/12">
              <div>
                <label
                  htmlFor="settings-daily-goal"
                  className="text-sm font-bold text-slate-900 dark:text-white"
                >
                  Daily review goal
                </label>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Sets your target benchmark line in the Home weekly Progress chart.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={prefs.dailyGoal <= 1}
                  onClick={() =>
                    onUpdatePrefs({ dailyGoal: Math.max(1, prefs.dailyGoal - 1) })
                  }
                  aria-label="Decrease daily review goal"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center ui-icon-btn disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  id="settings-daily-goal"
                  type="number"
                  min={1}
                  max={30}
                  inputMode="numeric"
                  value={prefs.dailyGoal}
                  onChange={(e) => {
                    const n = parseInt(e.target.value || '1', 10);
                    if (Number.isFinite(n)) {
                      onUpdatePrefs({
                        dailyGoal: Math.min(30, Math.max(1, n)),
                      });
                    }
                  }}
                  className="w-16 min-h-[40px] ui-input text-center text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                />
                <button
                  type="button"
                  disabled={prefs.dailyGoal >= 30}
                  onClick={() =>
                    onUpdatePrefs({
                      dailyGoal: Math.min(30, prefs.dailyGoal + 1),
                    })
                  }
                  aria-label="Increase daily review goal"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center ui-icon-btn disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Default Capture Subject */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-900/10 dark:border-white/12">
              <div>
                <label
                  htmlFor="settings-default-subject"
                  className="text-sm font-bold text-slate-900 dark:text-white"
                >
                  Default subject
                </label>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Pre-selected when you capture a new concept or log a trap.
                </p>
              </div>
              <select
                id="settings-default-subject"
                value={
                  streamSubjectOptions.includes(prefs.defaultSubject)
                    ? prefs.defaultSubject
                    : streamSubjectOptions[0]
                }
                onChange={(e) =>
                  onUpdatePrefs({ defaultSubject: e.target.value as Subject })
                }
                className="min-h-[44px] sm:w-52 ui-input px-3.5 text-sm font-medium text-slate-900 dark:text-slate-100"
              >
                {streamSubjectOptions.map((s) => (
                  <option
                    key={s}
                    value={s}
                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {s}
                  </option>
                ))}
              </select>
            </div>

            {/* Replay Chime Sound */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-900/10 dark:border-white/12">
              <div>
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  2-minute replay chime
                </span>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Play a soft tone when your post-capture mental replay timer finishes.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    playChime();
                    onToast('Played replay chime');
                  }}
                  className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-secondary px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Test
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.replaySound}
                  onClick={() =>
                    onUpdatePrefs({ replaySound: !prefs.replaySound })
                  }
                  className="inline-flex items-center gap-2.5 cursor-pointer"
                >
                  <span
                    className="ui-switch-track"
                    data-checked={prefs.replaySound}
                  >
                    <span className="ui-switch-thumb" />
                  </span>
                  <span
                    className={`text-xs font-bold w-7 text-left ${
                      prefs.replaySound
                        ? 'ui-accent-text'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {prefs.replaySound ? 'On' : 'Off'}
                  </span>
                </button>
              </div>
            </div>
          </section>

          {/* Daily Check-in & Calendar Reminders */}
          <section className="liquid-glass p-6 space-y-6">
            <div className="flex items-center gap-2.5 text-slate-900 dark:text-white">
              <Bell className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
              <h2 className="text-base font-bold">Daily check-in &amp; reminders</h2>
            </div>

            {/* Automatic Daily Backlog Prompt */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Daily backlog prompt on first visit
                </span>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Ask for your subject-wise backlog the first time you open the app each day.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={onOpenBacklogCheckin}
                  className="min-h-[38px] ui-btn-tonal px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  Check in now
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.backlogAutoPrompt}
                  onClick={() =>
                    onUpdatePrefs({
                      backlogAutoPrompt: !prefs.backlogAutoPrompt,
                    })
                  }
                  className="inline-flex items-center gap-2.5 cursor-pointer"
                >
                  <span
                    className="ui-switch-track"
                    data-checked={prefs.backlogAutoPrompt}
                  >
                    <span className="ui-switch-thumb" />
                  </span>
                  <span
                    className={`text-xs font-bold w-7 text-left ${
                      prefs.backlogAutoPrompt
                        ? 'ui-accent-text'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {prefs.backlogAutoPrompt ? 'On' : 'Off'}
                  </span>
                </button>
              </div>
            </div>

            {/* Calendar Reminder Time & Google Calendar */}
            <div className="pt-4 border-t border-slate-900/10 dark:border-white/12 space-y-3">
              <div>
                <label
                  htmlFor="settings-reminder-time"
                  className="text-sm font-bold text-slate-900 dark:text-white"
                >
                  Google Calendar reminders
                </label>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Used whenever you add 1-3-7-21 recall events directly to your Google Calendar (or download an .ics file).
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="settings-reminder-time"
                  type="time"
                  value={state.rt}
                  onChange={(e) => onUpdateReminderTime(e.target.value)}
                  className="min-h-[44px] sm:w-44 ui-input px-3.5 text-sm text-slate-900 dark:text-slate-100 tabular-nums"
                />
                <button
                  type="button"
                  onClick={onExportAllCalendar}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 ui-btn-tonal px-4 py-2 text-sm font-semibold whitespace-nowrap cursor-pointer"
                >
                  <Calendar className="w-4 h-4 shrink-0" />
                  Add all due reviews to Google Calendar
                </button>
              </div>

              <div className="rounded-xl liquid-glass-inset px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                {needsGoogleAuth || !googleUser ? (
                  <>
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Sign in once to sync study reminders directly to Google Calendar.
                    </span>
                    <GoogleSignInButton
                      onClick={() => void onConnectGoogleCalendar()}
                      loading={isGoogleSigningIn}
                      label="Sign in with Google"
                    />
                  </>
                ) : (
                  <>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        Google Calendar connected
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                        {googleUser.email || googleUser.displayName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onGoogleSignOut()}
                      className="min-h-[36px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign out
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Background Web Push Notifications */}
            <div className="pt-4 border-t border-slate-900/10 dark:border-white/12 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                    {pushActive ? (
                      <BellRing className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <BellOff className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                    )}
                    Device push notifications
                  </span>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Receive developer announcements and personal notes on this device—even when the app is closed.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {pushSupported && (
                    <button
                      type="button"
                      disabled={pushBusy || pushPermission === 'denied'}
                      onClick={() => void handleLocalTestPush()}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 ui-btn-secondary px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      Local test
                    </button>
                  )}
                  {pushActive && pushServerEnabled === true && googleUser && (
                    <>
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={() => void handleRepairPushKey()}
                        className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                          pushKeyMismatch ? 'ui-btn-primary' : 'ui-btn-secondary'
                        }`}
                      >
                        Repair key
                      </button>
                      <button
                        type="button"
                        disabled={pushBusy}
                        onClick={() => void handleSendTestPush()}
                        className="min-h-[40px] inline-flex items-center justify-center gap-1.5 ui-btn-tonal px-3.5 py-2 text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        <BellRing className="w-3.5 h-3.5" />
                        Send test
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={
                      pushBusy ||
                      !pushSupported ||
                      !googleUser ||
                      (!pushActive && pushServerEnabled !== true) ||
                      (!pushActive && pushPermission === 'denied')
                    }
                    onClick={() => void handleTogglePush()}
                    className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      pushActive ? 'ui-btn-secondary' : 'ui-btn-primary'
                    }`}
                  >
                    {pushActive ? <BellOff className="w-3.5 h-3.5" /> : <BellRing className="w-3.5 h-3.5" />}
                    {pushBusy
                      ? 'Updating...'
                      : pushActive
                        ? 'Turn off'
                        : 'Enable on this device'}
                  </button>
                </div>
              </div>

              <div className="rounded-xl liquid-glass-inset px-3.5 py-2.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed space-y-1.5">
                {!pushSupported ? (
                  iosNeedsInstall ? (
                    <span>
                      On iPhone or iPad, tap <strong>Share → Add to Home Screen</strong> first, then open Recall OS from your home screen to enable push notifications.
                    </span>
                  ) : (
                    <span>
                      This browser does not support background Web Push. Use Chrome or Edge on desktop/Android, or install the app to your home screen.
                    </span>
                  )
                ) : pushKeyMismatch ? (
                  <span className="font-semibold text-rose-700 dark:text-rose-300">
                    This device is subscribed with an older push key. Tap <strong>Repair key</strong> above so Vercel push notifications reach this phone.
                  </span>
                ) : pushActive ? (
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                    Active on this device. Real alerts show the topic and full message—separate from Chrome/JioSphere&apos;s &ldquo;Tap to copy the URL for this app&rdquo; bar.
                  </span>
                ) : pushPermission === 'denied' ? (
                  <span className="text-rose-700 dark:text-rose-300">
                    Notifications are blocked in your browser settings. Allow notifications for this site in Chrome settings, then try again.
                  </span>
                ) : pushServerEnabled === false ? (
                  <span>
                    Waiting for server setup: the developer needs to configure <span className="font-mono">VAPID_PUBLIC_KEY</span> and <span className="font-mono">VAPID_PRIVATE_KEY</span> environment variables to turn on background push.
                  </span>
                ) : !googleUser ? (
                  <span>Sign in with Google above to subscribe this device.</span>
                ) : (
                  <span>
                    Off on this device. Turn it on to receive important broadcasts and personal notes right away.
                  </span>
                )}
              </div>

              {pushResult && (
                <div
                  role="status"
                  className={`rounded-xl px-3.5 py-2.5 text-[11px] font-medium leading-relaxed ${
                    pushResult.tone === 'ok'
                      ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-200 border border-emerald-500/25'
                      : pushResult.tone === 'warn'
                        ? 'bg-amber-500/12 text-amber-800 dark:text-amber-200 border border-amber-500/25'
                        : 'bg-rose-500/12 text-rose-800 dark:text-rose-200 border border-rose-500/25'
                  }`}
                >
                  {pushResult.text}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Personal Gemini API Key, Data & App */}
        <div className="lg:col-span-5 space-y-6">
          {/* Personal Gemini API Key (BYOK for AI Mixed Quizzes) */}
          <section className="liquid-glass p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <KeyRound className="w-4 h-4 ui-accent-text shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Personal Gemini API key
                  </h2>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Each student uses their own Gemini API key to power AI Mixed Quizzes. Create a free key via the link below, or paste an existing key you already have.
                  </p>
                </div>
              </div>
            </div>

            <a
              href={GEMINI_API_KEY_PORTAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 ui-btn-tonal px-4 py-2 text-xs font-bold whitespace-nowrap"
            >
              Generate your Gemini API key
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>

            {savedApiKey ? (
              <div className="rounded-xl liquid-glass-inset px-3.5 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    API key saved on this device
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    {maskApiKey(savedApiKey)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveApiKey}
                  className="min-h-[34px] inline-flex items-center gap-1.5 ui-btn-danger px-3 py-1 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              </div>
            ) : (
              <div className="rounded-xl liquid-glass-inset px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                No personal API key added yet. AI Mixed Quizzes will unlock once you save your key below.
              </div>
            )}

            <form onSubmit={handleSaveApiKey} className="space-y-2.5">
              <label
                htmlFor="settings-gemini-api-key"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {savedApiKey ? 'Replace with another Gemini API key' : 'Paste your Gemini API key'}
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    id="settings-gemini-api-key"
                    type={showApiKeyInput ? 'text' : 'password'}
                    autoComplete="off"
                    spellCheck={false}
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder="AIzaSy..."
                    className="w-full min-h-[42px] ui-input pl-3.5 pr-10 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKeyInput((s) => !s)}
                    aria-label={showApiKeyInput ? 'Hide API key' : 'Show API key'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                  >
                    {showApiKeyInput ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <button
                  type="submit"
                  className="min-h-[42px] ui-btn-primary px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Save key
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Stored only in this browser&apos;s local storage — never saved to Firebase or included in JSON backups.
              </p>
            </form>
          </section>

          <section className="liquid-glass p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Cloud sync &amp; backup
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Sign in with Google to sync your concepts, traps, backlog logs, streaks, and preferences across devices. Attached diagram photos stay on this device; export a JSON backup anytime.
              </p>
            </div>

            <div className="rounded-xl liquid-glass-inset px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              {googleUser ? (
                <>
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
                    onClick={() => void onGoogleSignOut()}
                    className="min-h-[36px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Sign in to back up and sync your study vault in Firebase.
                  </span>
                  <GoogleSignInButton
                    onClick={() => void onGoogleSignIn()}
                    loading={isGoogleSigningIn}
                    label="Sign in with Google"
                  />
                </>
              )}
            </div>

            {/* Read-only Cloud Storage Allocation Meter */}
            {googleUser && cloudStorageInfo && (() => {
              const { usedBytes, quotaKb, isDevAdmin: isAdminUser } = cloudStorageInfo;
              const isPaused = !isAdminUser && quotaKb === 0;
              const quotaBytes = !isAdminUser && quotaKb !== null ? quotaKb * 1024 : 0;
              const usedPct =
                !isAdminUser && quotaBytes > 0
                  ? Math.min(100, Math.round((usedBytes / quotaBytes) * 100))
                  : isPaused
                    ? 100
                    : 0;
              const isFull = !isAdminUser && quotaBytes > 0 && usedBytes >= quotaBytes;

              return (
                <div className="rounded-xl liquid-glass-inset px-4 py-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                      <HardDrive className="w-3.5 h-3.5 ui-accent-text" />
                      Cloud storage access
                    </span>
                    {isAdminUser ? (
                      <span className="font-semibold ui-accent-text">
                        {formatBytesCompact(usedBytes)} · Unlimited (Developer)
                      </span>
                    ) : isPaused ? (
                      <span className="font-bold text-rose-600 dark:text-rose-400">
                        Paused by developer (0 MB)
                      </span>
                    ) : (
                      <span
                        className={`font-semibold ${
                          isFull
                            ? 'text-rose-600 dark:text-rose-400'
                            : usedPct >= 75
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {formatMegabytes(usedBytes, 3)} / {formatStorageQuota(quotaKb ?? 0)} ({usedPct}%)
                      </span>
                    )}
                  </div>

                  {!isAdminUser && (
                    <>
                      <div className="h-1.5 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isPaused || isFull
                              ? 'bg-rose-600 dark:bg-rose-400'
                              : usedPct >= 75
                                ? 'bg-amber-500 dark:bg-amber-400'
                                : 'bg-indigo-600 dark:bg-indigo-400'
                          }`}
                          style={{ width: `${Math.max(usedBytes > 0 || isPaused ? 2 : 0, usedPct)}%` }}
                        />
                      </div>
                      {isPaused ? (
                        <p className="text-[11px] text-rose-700 dark:text-rose-300 leading-relaxed">
                          New cloud writes are currently paused for your account. Your study data still saves locally on this device, and you can delete old records or contact the developer to request storage.
                        </p>
                      ) : isFull ? (
                        <p className="text-[11px] text-rose-700 dark:text-rose-300 leading-relaxed">
                          You have reached your assigned cloud storage limit. Delete old records to free up cloud space, or message the developer to request a higher limit.
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                          Your cloud storage limit is managed by the developer. Attached diagram photos stay on this device and do not count toward your cloud quota.
                        </p>
                      )}
                    </>
                  )}
                </div>
              );
            })()}

            {/* Clean Unboxed Storage Summary */}
            <div className="rounded-xl liquid-glass-inset px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1.5">
              <span className="text-slate-900 dark:text-white font-bold">
                {state.c.length} concepts
              </span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
              <span>{completedCount} completed</span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
              <span>{state.m.length} traps</span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
              <span>{state.bl.length} backlog logs</span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
              <span>{activeDaysCount} active days</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onExportJSON}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 ui-btn-primary px-4 py-2 text-sm font-bold whitespace-nowrap cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" />
                Export JSON
              </button>

              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 ui-btn-secondary px-4 py-2 text-sm font-bold whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-4 h-4 shrink-0" />
                Import JSON
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => photoFileRef.current?.click()}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 ui-btn-tonal px-4 py-2 text-sm font-bold whitespace-nowrap cursor-pointer"
              >
                <ImagePlus className="w-4 h-4 shrink-0" />
                Import photos only from JSON
              </button>
              <input
                ref={photoFileRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportPhotosFile}
                className="hidden"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Adds only matching Vault diagram photos from a backup JSON onto this device—leaves all concepts, progress, traps, backlogs, streaks, and cloud data untouched.
              </p>
            </div>

            {/* Sample Data & Clear Local Data */}
            <div className="pt-4 border-t border-slate-900/10 dark:border-white/12 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Starter concepts
                </span>
                {!hasStudyData ? (
                  <button
                    type="button"
                    onClick={onLoadSample}
                    className="min-h-[38px] ui-btn-tonal px-4 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Restore sample data
                  </button>
                ) : !confirmSample ? (
                  <button
                    type="button"
                    onClick={() => setConfirmSample(true)}
                    className="min-h-[38px] ui-btn-secondary px-4 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Reset to sample data
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadSample();
                        setConfirmSample(false);
                      }}
                      className="min-h-[38px] ui-btn-primary px-4 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      Replace with sample
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmSample(false)}
                      className="min-h-[38px] ui-btn-secondary px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-900/10 dark:border-white/12">
                <span className="text-xs font-bold text-rose-700 dark:text-rose-300">
                  Danger zone
                </span>
                {!confirmClear ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-danger px-4 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear all study data
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClearAll();
                        setConfirmClear(false);
                      }}
                      className="min-h-[38px] ui-btn-danger-solid px-4 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      Confirm erase
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="min-h-[38px] ui-btn-secondary px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Read-only Backlog Widget Feed (Android / KWGT) */}
          <BacklogWidgetFeedCard
            googleUser={googleUser}
            state={state}
            isStoragePaused={
              Boolean(
                cloudStorageInfo &&
                  !cloudStorageInfo.isDevAdmin &&
                  cloudStorageInfo.quotaKb === 0,
              )
            }
            onTokenChange={(tok) => onWidgetTokenChange?.(tok)}
            onToast={onToast}
          />

          {/* Offline App Install */}
          <section className="liquid-glass p-6 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Offline app
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Install Recall OS on your phone or laptop for full-screen launch and offline access to your 1-3-7-21 reviews, Vault, and Trap Diary.
            </p>
            <div className="pt-1">
              <PWAInstallButton variant="drawer" />
            </div>
            <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>App version</span>
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                v{BUILD_INFO.version} · {BUILD_INFO.commitSha || BUILD_INFO.buildCode} · {BUILD_INFO.shortDate}
              </span>
            </div>
          </section>
        </div>
      </div>

      {/* Stealth Passcode Lock Modal (Unlocks Theme Lab for all users; Developer panel only for admin) */}
      {lockModalOpen && (
        <GlassLabLockModal
          onUnlock={() => {
            setLockModalOpen(false);
            setLabUnlocked(true);
            if (isDevAdmin) {
              setDevPanelOpen(true);
              onToast('Developer options & Theme Lab unlocked');
            } else {
              onToast('Theme Lab unlocked');
            }
          }}
          onUnlockAtelier={() => {
            setLockModalOpen(false);
            setAtelierUnlocked(true);
            onUpdatePrefs({ uiStyle: 'crimson-atelier' });
            onToast('Crimson Atelier unlocked');
          }}
          onClose={() => setLockModalOpen(false)}
        />
      )}
    </div>
  );
}
