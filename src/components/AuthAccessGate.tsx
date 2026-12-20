import { useState } from 'react';
import type { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  Ban,
  Clock,
  Flame,
  GraduationCap,
  LogOut,
  Moon,
  Send,
  ShieldAlert,
  Sun,
  UserPlus,
} from 'lucide-react';
import sanctuaryArtLight from '../assets/images/sanctuary_art_light_1797776093383.jpg';
import sanctuaryArtDark from '../assets/images/sanctuary_art_dark_1797776098461.jpg';
import type { AccessControlRecord, ExamTarget, StreamId } from '../types';
import type { GoogleAuthErrorInfo } from '../utils/googleCalendar';
import { BUILD_INFO } from '../utils/buildInfo';
import { GoogleSignInButton } from './GoogleSignInButton';
import { submitAccessRequest } from '../utils/firestoreSync';
import {
  ALL_STREAMS,
  coerceExamForStream,
  formatExamLabel,
  getBrandPrefix,
  getExamsForStream,
  getStreamConfig,
} from '../utils/streams';

interface AuthAccessGateProps {
  authReady: boolean;
  googleUser: User | null;
  accessLoading: boolean;
  accessRecord: AccessControlRecord | null;
  isSigningIn: boolean;
  authError: GoogleAuthErrorInfo | null;
  isDark: boolean;
  isMaterialYou: boolean;
  onToggleTheme: () => void;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onToast: (msg: string) => void;
}

const EASE_CALM: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function AuthAccessGate({
  authReady,
  googleUser,
  accessLoading,
  accessRecord,
  isSigningIn,
  authError,
  isDark,
  isMaterialYou,
  onToggleTheme,
  onGoogleSignIn,
  onGoogleSignOut,
  onToast,
}: AuthAccessGateProps) {
  const [displayName, setDisplayName] = useState(
    () => accessRecord?.displayName || googleUser?.displayName || '',
  );
  const [stream, setStream] = useState<StreamId>(
    () => accessRecord?.stream || 'science-pcm',
  );
  const [examTarget, setExamTarget] = useState<ExamTarget>(() =>
    coerceExamForStream(
      accessRecord?.stream || 'science-pcm',
      accessRecord?.examTarget || 'JEE Main',
    ),
  );
  const [note, setNote] = useState(() => accessRecord?.note || '');
  const [submitting, setSubmitting] = useState(false);

  const streamConfig = getStreamConfig(stream);
  const streamExams = getExamsForStream(stream);
  const brandPrefix = googleUser ? getBrandPrefix(stream, examTarget) : '';

  const gateKey =
    !authReady || (googleUser && accessLoading)
      ? 'loading'
      : !googleUser
        ? 'signin'
        : accessRecord?.status === 'blocked'
          ? 'blocked'
          : accessRecord?.status === 'pending'
            ? 'pending'
            : 'request';

  const handleStreamChange = (nextStream: StreamId) => {
    setStream(nextStream);
    setExamTarget((prev) => coerceExamForStream(nextStream, prev));
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleUser) return;
    setSubmitting(true);
    try {
      await submitAccessRequest(googleUser, {
        displayName: displayName.trim() || googleUser.displayName || 'Student',
        stream,
        examTarget: coerceExamForStream(stream, examTarget),
        note: note.trim(),
      });
      onToast('Join request sent to developer');
    } catch {
      onToast('Could not submit request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh w-full relative overflow-x-clip flex items-center justify-center p-4 sm:p-6 lg:p-10">
      {/* Calm breathing ambience */}
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -inset-[15%] sanctuary-ambient-bg sanctuary-orb-a" />
        <div className="absolute -inset-[15%] sanctuary-ambient-bg-alt sanctuary-orb-b" />
      </div>
      <div aria-hidden="true" className="sanctuary-grain" />

      {/* Top-right Light / Dark toggle */}
      <motion.button
        type="button"
        onClick={onToggleTheme}
        whileTap={{ scale: 0.92 }}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className="fixed top-4 right-4 sm:top-6 sm:right-6 z-20 min-h-[44px] min-w-[44px] flex items-center justify-center ui-icon-btn cursor-pointer"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={isDark ? 'sun' : 'moon'}
            initial={{ opacity: 0, rotate: -25, scale: 0.8 }}
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            exit={{ opacity: 0, rotate: 25, scale: 0.8 }}
            transition={{ duration: 0.18, ease: EASE_CALM }}
            className="flex items-center justify-center"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-300" />
            ) : (
              <Moon className="w-4 h-4 ui-accent-text" />
            )}
          </motion.span>
        </AnimatePresence>
      </motion.button>

      {/* Main Editorial Sanctuary Container */}
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.988 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: EASE_CALM }}
        className="relative z-10 w-full max-w-5xl liquid-glass-strong overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch"
      >
        {/* Atmospheric Sanctuary Artwork Panel */}
        <div className="relative lg:col-span-5 min-h-[190px] sm:min-h-[240px] lg:min-h-[580px] overflow-hidden bg-stone-200 dark:bg-stone-900">
          <img
            src={isDark ? sanctuaryArtDark : sanctuaryArtLight}
            alt="Serene architectural paper and clay arches evoking a calm study sanctuary"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
          />
          {/* Measured gradient scrim for effortless legibility */}
          <div
            aria-hidden="true"
            className={
              isDark
                ? 'absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/15'
                : 'absolute inset-0 bg-gradient-to-t from-stone-950/72 via-stone-950/20 to-transparent'
            }
          />
          <div className="relative h-full flex flex-col justify-between p-6 sm:p-8 text-white">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-white/90">
              <Flame className="w-4 h-4 text-amber-200 shrink-0" />
              <span>{brandPrefix ? `${brandPrefix} Recall OS` : 'Recall OS'}</span>
            </div>

            <div className="space-y-2.5 max-w-xs">
              <p className="font-display text-2xl sm:text-3xl font-medium leading-[1.15] text-balance text-white">
                Calm rhythm beats frantic cramming.
              </p>
              <p className="text-xs sm:text-sm leading-relaxed text-white/85">
                Every concept reviewed at the right moment quietly stays with you until exam morning.
              </p>
            </div>
          </div>
        </div>

        {/* Right Interactive Column */}
        <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
          <div className="space-y-6">
            {/* Editorial Brand Header */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.08, ease: EASE_CALM }}
              className="space-y-2"
            >
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-slate-900 dark:text-white leading-[1.12] text-balance">
                {gateKey === 'signin' ? (
                  <>
                    A quiet desk for{' '}
                    <span
                      className={
                        isMaterialYou
                          ? 'm3-accent-text'
                          : 'bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 dark:from-indigo-300 dark:via-violet-300 dark:to-fuchsia-300 bg-clip-text text-transparent'
                      }
                    >
                      durable memory
                    </span>
                    .
                  </>
                ) : (
                  <>
                    {brandPrefix ? `${brandPrefix} ` : ''}
                    <span
                      className={
                        isMaterialYou
                          ? 'm3-accent-text'
                          : 'bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 dark:from-indigo-300 dark:via-violet-300 dark:to-fuchsia-300 bg-clip-text text-transparent'
                      }
                    >
                      Recall OS
                    </span>
                  </>
                )}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                1-3-7-21 Active Recall · Trap Diary · Live Backlog Tracker
              </p>
            </motion.div>

            {/* Animated State Body */}
            <AnimatePresence mode="wait">
              {gateKey === 'loading' ? (
                <motion.div
                  key="loading"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.25, ease: EASE_CALM }}
                  className="py-12 text-center space-y-3"
                >
                  <div className="w-8 h-8 mx-auto rounded-full border-2 border-slate-300 dark:border-slate-600 border-t-current ui-accent-text animate-spin" />
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Preparing your study sanctuary...
                  </p>
                </motion.div>
              ) : gateKey === 'signin' ? (
                <motion.div
                  key="signin"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.35, ease: EASE_CALM }}
                  className="space-y-6"
                >
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed max-w-md">
                    Built for Science (JEE, NEET), Commerce (CA, CS, IPM), Humanities (CLAT, CUET, UPSC), and Class 11 &amp; 12 Board students. Sign in with Google to sync your private vault or request access.
                  </p>

                  {/* Calm unboxed three-step rhythm */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 pb-4 border-y border-slate-900/10 dark:border-white/10">
                    <div className="space-y-1">
                      <p className="text-xs font-bold ui-accent-text tabular-nums">01. Capture</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                        Log key formulas, rules, and diagrams right after class.
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-bold ui-accent-text tabular-nums">02. Recall</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                        Review on Days 1, 3, 7, and 21 before memory slips away.
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-bold ui-accent-text tabular-nums">03. Steady</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                        Track mistakes and backlog gently—even on your home screen.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <GoogleSignInButton
                      onClick={() => void onGoogleSignIn()}
                      loading={isSigningIn}
                      label="Sign in with Google"
                      className="w-full"
                    />
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                      Your notes, traps, and diagrams remain private to your account.
                    </p>
                  </div>

                  {authError && (
                    <div
                      role="alert"
                      className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-3.5 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200"
                    >
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold">{authError.title}</span>
                          {authError.code && (
                            <code className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px]">
                              {authError.code}
                            </code>
                          )}
                        </div>
                        <p className="leading-relaxed opacity-90 break-words">{authError.detail}</p>
                      </div>
                    </div>
                  )}
                </motion.div>
              ) : gateKey === 'blocked' && googleUser && accessRecord ? (
                <motion.div
                  key="blocked"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.3, ease: EASE_CALM }}
                  className="space-y-5"
                >
                  <div className="rounded-xl liquid-glass-inset p-5 space-y-3 text-center">
                    <div className="w-11 h-11 mx-auto rounded-xl bg-rose-500/12 flex items-center justify-center text-rose-600 dark:text-rose-400">
                      <Ban className="w-5 h-5" />
                    </div>
                    <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                      Access paused
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Your account ({googleUser.email}) has been blocked by the developer from accessing Recall OS.
                    </p>
                    {accessRecord.blockReason && (
                      <p className="text-xs font-medium text-rose-700 dark:text-rose-300 rounded-lg bg-rose-500/10 px-3 py-2">
                        Reason: {accessRecord.blockReason}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void onGoogleSignOut()}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 ui-btn-secondary sanctuary-press px-4 py-2 text-sm font-semibold cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign out
                  </button>
                </motion.div>
              ) : gateKey === 'pending' && googleUser && accessRecord ? (
                <motion.div
                  key="pending"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.3, ease: EASE_CALM }}
                  className="space-y-5"
                >
                  <div className="rounded-xl liquid-glass-inset p-5 space-y-3 text-center">
                    <div className="w-11 h-11 mx-auto rounded-xl bg-amber-500/12 flex items-center justify-center text-amber-600 dark:text-amber-400">
                      <Clock className="w-5 h-5" />
                    </div>
                    <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                      Waiting for approval
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      Your request to join as{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {accessRecord.displayName}
                      </strong>{' '}
                      ({googleUser.email}) is with the developer. As soon as it is approved, your desk opens automatically.
                    </p>
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold ui-accent-text">
                      <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {getStreamConfig(accessRecord.stream).label} ·{' '}
                        {formatExamLabel(accessRecord.examTarget)}
                      </span>
                    </p>
                    {accessRecord.note && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                        &ldquo;{accessRecord.note}&rdquo;
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void onGoogleSignOut()}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 ui-btn-secondary sanctuary-press px-4 py-2 text-sm font-semibold cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign out
                  </button>
                </motion.div>
              ) : (
                <motion.form
                  key="request"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.3, ease: EASE_CALM }}
                  onSubmit={(e) => void handleRequestSubmit(e)}
                  className="space-y-4"
                >
                  {accessRecord?.status === 'rejected' ? (
                    <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 p-3.5 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Previous request was not approved</p>
                        {accessRecord.blockReason && (
                          <p className="mt-0.5 opacity-90">{accessRecord.blockReason}</p>
                        )}
                        <p className="mt-1 opacity-90">
                          Update your details below and submit a new request.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl liquid-glass-inset p-3.5 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                      <UserPlus className="w-4 h-4 ui-accent-text shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          Request access to join
                        </p>
                        <p className="mt-0.5 leading-relaxed">
                          Signed in as <span className="font-semibold">{googleUser?.email}</span>. Choose your stream &amp; target exam so Recall OS tailors your subjects, drills, and formula guide.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                      Your name
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Aarav Sharma"
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm ui-input"
                    />
                  </div>

                  {/* Stream Selector */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                      Your stream
                    </label>
                    <div
                      className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-1.5 ui-segmented ui-segmented-box"
                      role="radiogroup"
                      aria-label="Academic stream"
                    >
                      {ALL_STREAMS.map((id) => {
                        const cfg = getStreamConfig(id);
                        const active = stream === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            data-active={active}
                            onClick={() => handleStreamChange(id)}
                            className="min-h-[36px] px-2 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
                          >
                            {cfg.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {streamConfig.description}
                    </p>
                  </div>

                  {/* Stream-filtered Exam Target Selector */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                      Target exam{' '}
                      <span className="font-normal text-slate-500">
                        ({streamConfig.shortLabel} &amp; Boards)
                      </span>
                    </label>
                    <div
                      className="flex flex-wrap gap-1.5 p-1.5 ui-segmented ui-segmented-box"
                      role="radiogroup"
                      aria-label="Target exam"
                    >
                      {streamExams.map((target) => {
                        const active = examTarget === target;
                        return (
                          <button
                            key={target}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            data-active={active}
                            onClick={() => setExamTarget(target)}
                            className="min-h-[34px] px-2.5 py-1 text-xs ui-segment whitespace-nowrap cursor-pointer"
                          >
                            {formatExamLabel(target)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                      Short note for the developer{' '}
                      <span className="font-normal text-slate-500">(batch, class, or referral)</span>
                    </label>
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={streamConfig.sampleNotePlaceholder}
                      className="w-full px-3.5 py-2 text-sm ui-input resize-none"
                    />
                  </div>

                  <div className="space-y-2 pt-1">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 ui-btn-primary sanctuary-press px-4 py-2.5 text-sm font-bold cursor-pointer disabled:opacity-60"
                    >
                      <Send className="w-4 h-4" />
                      {submitting ? 'Sending request...' : 'Request access'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void onGoogleSignOut()}
                      className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 ui-btn-secondary sanctuary-press px-4 py-2 text-xs font-semibold cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Use a different Google account
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          </div>

          {/* Quiet Editorial Footer inside Sign-In Sanctuary */}
          <div className="pt-4 border-t border-slate-900/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Recall OS · Calm Active Recall</span>
            <span className="font-mono tabular-nums">{BUILD_INFO.footerLabel}</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
