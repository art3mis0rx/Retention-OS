import { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bell,
  Calendar,
  Download,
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
import type { AppState, ExamTarget, Subject, UserPreferences } from '../types';
import {
  SUBJECTS,
  daysDiff,
  normalizeBacklogEntries,
  normalizePrefs,
  playChime,
  todayISO,
} from '../utils/scheduler';
import { isDeveloperAccount } from '../utils/firestoreSync';
import { PWAInstallButton } from './PWAInstallButton';
import { GlassLabLockModal, LiquidGlassLabPanel } from './LiquidGlassLab';
import { GoogleSignInButton } from './GoogleSignInButton';
import { DeveloperPerformancePanel } from './DeveloperPerformancePanel';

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
  onClearAll: () => void;
  onLoadSample: () => void;
  onToast: (msg: string) => void;
}

const EXAM_OPTIONS: ExamTarget[] = ['JEE Main', 'JEE Advanced', 'Both'];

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
  onClearAll,
  onLoadSample,
  onToast,
}: SettingsViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmSample, setConfirmSample] = useState(false);

  // Hidden Liquid Glass Lab unlock state (re-locks on leaving Settings or reloading)
  const tapCountRef = useRef(0);
  const lastTapAtRef = useRef(0);
  const [lockModalOpen, setLockModalOpen] = useState(false);
  const [labUnlocked, setLabUnlocked] = useState(false);
  const [devPanelOpen, setDevPanelOpen] = useState(false);

  const isDevAdmin = isDeveloperAccount(googleUser);

  const handleSecretTitleTap = () => {
    if (labUnlocked) return;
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

      {/* Hidden UI Theme Lab (Only rendered once unlocked via time-based passcode) */}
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
                  {prefs.uiStyle === 'material-you'
                    ? 'Switch between sunlit tonal light surfaces and deep Material You dark mode.'
                    : 'Switch between bright luminous Diamond glass and deep obsidian dark mode.'}
                </p>
              </div>
              <div
                className="inline-flex items-center gap-1 p-1 ui-segmented shrink-0 self-start sm:self-auto"
                role="radiogroup"
                aria-label="Appearance theme"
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

            {/* Target Exam */}
            <div className="space-y-2 pt-4 border-t border-slate-900/10 dark:border-white/12">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Target exam
              </label>
              <div
                className="inline-flex flex-wrap items-center gap-1 p-1 ui-segmented"
                role="radiogroup"
                aria-label="Target exam"
              >
                {EXAM_OPTIONS.map((option) => {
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
                      className="min-h-[38px] px-3.5 py-1.5 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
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
                value={prefs.defaultSubject}
                onChange={(e) =>
                  onUpdatePrefs({ defaultSubject: e.target.value as Subject })
                }
                className="min-h-[44px] sm:w-52 ui-input px-3.5 text-sm font-medium text-slate-900 dark:text-slate-100"
              >
                {SUBJECTS.map((s) => (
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
          </section>
        </div>

        {/* Right Column: Data, Backup & App */}
        <div className="lg:col-span-5 space-y-6">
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

          {/* Offline App Install */}
          <section className="liquid-glass p-6 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Offline app
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Install JEE Recall OS on your phone or laptop for full-screen launch and offline access to your 1-3-7-21 reviews, Vault, and Trap Diary.
            </p>
            <div className="pt-1">
              <PWAInstallButton variant="drawer" />
            </div>
          </section>
        </div>
      </div>

      {/* Stealth Passcode Lock Modal */}
      {lockModalOpen && (
        <GlassLabLockModal
          onUnlock={() => {
            setLockModalOpen(false);
            setLabUnlocked(true);
            if (isDevAdmin) {
              setDevPanelOpen(true);
              onToast('Developer options & Theme Lab unlocked');
            } else {
              onToast('UI Theme Lab unlocked');
            }
          }}
          onClose={() => setLockModalOpen(false)}
        />
      )}
    </div>
  );
}
