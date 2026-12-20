import { Calendar, CheckCircle2, Flame, ArrowRight, Plus, AlertTriangle, Sparkles } from 'lucide-react';
import type { AppState, Concept, TrapPrefill } from '../types';
import {
  STAGE_NAMES,
  addDays,
  brainRetention,
  conceptRetention,
  daysDiff,
  getDueConcepts,
  retentionColor,
  retentionStateText,
  todayISO,
} from '../utils/scheduler';
import { formatExamLabel, getStreamConfig } from '../utils/streams';
import { RetentionRing } from './RetentionRing';
import { StudyIntensityHeatmap } from './StudyIntensityHeatmap';
import { WeeklyProgressChart } from './WeeklyProgressChart';
import { SubjectSuccessChart } from './SubjectSuccessChart';
import { StreakFlameCard } from './StreakFlameCard';

interface HomeViewProps {
  state: AppState;
  isDark: boolean;
  onStartReview: () => void;
  onOpenCapture: () => void;
  onOpenMistakeModal: (prefill?: TrapPrefill) => void;
  onStartSundayTrapDrill: () => void;
  onUpdateReminderTime: (time: string) => void;
  onExportAllCalendar: () => void;
  onOpenDataModal: () => void;
  onOpenCompletedVault: () => void;
  onOpenBacklog: () => void;
}

export function HomeView({
  state,
  isDark,
  onStartReview,
  onOpenCapture,
  onOpenMistakeModal,
  onStartSundayTrapDrill,
  onUpdateReminderTime,
  onExportAllCalendar,
  onOpenDataModal,
  onOpenCompletedVault,
  onOpenBacklog,
}: HomeViewProps) {
  const due = getDueConcepts(state.c);
  const completedCount = state.c.filter((c) => c.k >= 4).length;
  const latestBacklog =
    state.bl.length > 0
      ? [...state.bl].sort((a, b) => a.date.localeCompare(b.date))[state.bl.length - 1]
      : null;
  const brain = brainRetention(state.c);
  const today = todayISO();
  const examDaysLeft = state.prefs.examDate
    ? daysDiff(state.prefs.examDate, today)
    : null;
  const isStreakAlive =
    state.st.last === today || state.st.last === addDays(today, -1);
  const activeStreak = isStreakAlive ? state.st.streak : 0;

  const fadingFastest: Concept[] = state.c
    .filter((c) => c.k < 4)
    .sort((a, b) => conceptRetention(a) - conceptRetention(b))
    .slice(0, 4);

  const isSunday = new Date().getDay() === 0;
  const needsTrapToday = state.st.lm !== today;

  const statusMessage = !state.c.length
    ? 'Begin gently—log one concept right after your next class.'
    : brain >= 70
      ? 'Your recall is calm and steady. Keep this quiet rhythm.'
      : brain >= 40
        ? 'A few ideas are softening. Five quiet minutes now saves hours later.'
        : 'Welcome back. One short session today restores clarity effortlessly.';

  return (
    <div className="space-y-6">
      {state.sample === 1 && (
        <div className="liquid-glass sanctuary-reveal flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm text-slate-700 dark:text-slate-200">
          <span>Sample concepts loaded so you can explore the 1-3-7-21 recall loop.</span>
          <button
            type="button"
            onClick={onOpenDataModal}
            className="min-h-[36px] text-xs font-bold ui-accent-text hover:opacity-80 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            Manage or clear data
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Main Column */}
        <div className="lg:col-span-7 space-y-6">
          {/* Brain Retention Hero */}
          <section className="liquid-glass sanctuary-card sanctuary-reveal sanctuary-reveal-1 p-6 sm:p-7">
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 text-center sm:text-left">
              <RetentionRing percent={brain} size={118} strokeWidth={10} isDark={isDark} />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold tracking-wide text-slate-600 dark:text-slate-300 tabular-nums">
                  Memory retention · {getStreamConfig(state.prefs.stream).shortLabel} ·{' '}
                  <span className="ui-accent-text font-bold">
                    {formatExamLabel(state.prefs.examTarget)}
                    {examDaysLeft !== null && examDaysLeft >= 0
                      ? examDaysLeft === 0
                        ? ' today'
                        : ` in ${examDaysLeft}d`
                      : ''}
                  </span>
                </p>
                <h1 className="mt-2 font-display text-2xl sm:text-[1.75rem] font-semibold text-slate-900 dark:text-white leading-[1.2] text-balance">
                  {statusMessage}
                </h1>
                <div className="mt-4 flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 tabular-nums">
                  <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-bold">
                    <Flame className="w-4 h-4" />
                    {activeStreak}-day streak
                  </span>
                  <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                  <span>{state.c.length} logged</span>
                  <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                  <button
                    type="button"
                    onClick={onOpenCompletedVault}
                    className="text-emerald-700 hover:text-emerald-950 dark:text-emerald-300 dark:hover:text-emerald-100 font-bold transition-colors cursor-pointer"
                  >
                    {completedCount} mastered
                  </button>
                  <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                  <span>{state.m.filter((m) => m.sev !== 'FIXED').length} traps</span>
                  <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                  <button
                    type="button"
                    onClick={onOpenBacklog}
                    className="ui-accent-text hover:opacity-80 font-bold transition-opacity cursor-pointer"
                  >
                    {latestBacklog ? `${latestBacklog.total} backlog` : 'Log backlog'}
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Primary Action Card: Due Reviews */}
          {due.length > 0 ? (
            <section className="liquid-glass sanctuary-card ui-highlight-card sanctuary-reveal sanctuary-reveal-2 p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
                    {due.length} review{due.length > 1 ? 's' : ''} waiting today
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                    About {Math.max(2, due.length * 2)} quiet minutes. Recall from blank paper first, then verify.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onStartReview}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 ui-btn-primary sanctuary-press px-5 py-2.5 text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Begin review
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </section>
          ) : (
            <section className="liquid-glass sanctuary-card sanctuary-reveal sanctuary-reveal-2 p-6 ring-1 ring-emerald-600/20 dark:ring-emerald-400/25">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" />
                  <div>
                    <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                      All caught up
                    </h2>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                      Your desk is clear. Capture something new whenever you finish a lecture.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenCapture}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 ui-btn-secondary sanctuary-press px-4 py-2 text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4 ui-accent-text" />
                  Capture concept
                </button>
              </div>
            </section>
          )}

          {/* Contextual Trap Prompts */}
          {(needsTrapToday || isSunday) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sanctuary-reveal sanctuary-reveal-3">
              {needsTrapToday && (
                <section className="liquid-glass sanctuary-card p-5 flex flex-col justify-between gap-4 ring-1 ring-amber-600/20 dark:ring-amber-400/25">
                  <div>
                    <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">Any trap today?</h3>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      Every mistake written down kindly now is a mark saved calmly on exam day.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenMistakeModal()}
                    className="min-h-[44px] w-full ui-btn-amber sanctuary-press px-4 py-2 text-sm font-bold whitespace-nowrap cursor-pointer"
                  >
                    + Log a mistake
                  </button>
                </section>
              )}

              {isSunday && (
                <section className="liquid-glass sanctuary-card p-5 flex flex-col justify-between gap-4 ring-1 ring-indigo-600/20 dark:ring-indigo-400/25">
                  <div>
                    <div className="flex items-center gap-2 ui-accent-text">
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">Sunday trap review</h3>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      Sweep gently through unresolved traps before the new week begins.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onStartSundayTrapDrill}
                    className="min-h-[44px] w-full ui-btn-tonal sanctuary-press px-4 py-2 text-sm font-bold whitespace-nowrap cursor-pointer"
                  >
                    Start flashcards
                  </button>
                </section>
              )}
            </div>
          )}

          {/* Calendar-Style Daily Study Intensity Heat Map */}
          <div className="sanctuary-reveal sanctuary-reveal-4">
            <StudyIntensityHeatmap
              log={state.log}
              dailyGoal={state.prefs.dailyGoal}
            />
          </div>

          {/* Weekly Consistency Progress Chart (Recharts) */}
          <div className="sanctuary-reveal sanctuary-reveal-5">
            <WeeklyProgressChart
              log={state.log}
              dailyGoal={state.prefs.dailyGoal}
              isDark={isDark}
            />
          </div>

          {/* 1-3-7-21 Concept Completion Success Rate by Subject (Recharts) */}
          <div className="sanctuary-reveal sanctuary-reveal-6">
            <SubjectSuccessChart
              concepts={state.c}
              stream={state.prefs.stream}
              isDark={isDark}
              onOpenCapture={onOpenCapture}
            />
          </div>
        </div>

        {/* Right Secondary Column */}
        <div className="lg:col-span-5 space-y-6">
          {/* Animated Review Streak Flame */}
          <div className="sanctuary-reveal sanctuary-reveal-2">
            <StreakFlameCard
              log={state.log}
              st={state.st}
              hasDueReviews={due.length > 0}
              isDark={isDark}
              onAction={due.length > 0 ? onStartReview : onOpenCapture}
            />
          </div>

          {/* Fading Fastest */}
          {fadingFastest.length > 0 && (
            <section className="liquid-glass sanctuary-card sanctuary-reveal sanctuary-reveal-3 p-6">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-4">
                Worth revisiting soon
              </h3>
              <div className="space-y-4">
                {fadingFastest.map((c) => {
                  const p = conceptRetention(c);
                  const clr = retentionColor(p, isDark);
                  return (
                    <div
                      key={c.id}
                      className="pb-4 border-b border-slate-900/10 dark:border-white/12 last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                          {c.t}
                        </span>
                        <span
                          className="text-xs font-extrabold tabular-nums whitespace-nowrap shrink-0"
                          style={{ color: clr }}
                        >
                          {p}% · {retentionStateText(p)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        {c.ch} · {STAGE_NAMES[c.k]} · next{' '}
                        {c.due <= today ? 'today' : c.due.slice(5)}
                      </p>
                      <div className="mt-2 h-1.5 w-full rounded-full bg-slate-900/10 dark:bg-white/12 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${p}%`, backgroundColor: clr }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Phone Calendar Reminders */}
          {state.c.length > 0 && (
            <section className="liquid-glass sanctuary-card sanctuary-reveal sanctuary-reveal-4 p-6">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                <Calendar className="w-4 h-4 ui-accent-text shrink-0" />
                <h3 className="font-display text-lg font-semibold">Google Calendar reminders</h3>
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Place upcoming 1-3-7-21 reviews gently onto your calendar so your phone nudges you only when it matters.
              </p>
              <div className="mt-4">
                <label
                  htmlFor="home-reminder-time"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Remind me at
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    id="home-reminder-time"
                    type="time"
                    value={state.rt}
                    onChange={(e) => onUpdateReminderTime(e.target.value)}
                    className="min-h-[44px] flex-1 ui-input px-3.5 py-2 text-sm font-medium text-slate-900 dark:text-white tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={onExportAllCalendar}
                    className="min-h-[44px] ui-btn-tonal sanctuary-press px-4 py-2 text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Add to calendar
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
