import { ArrowRight, Check } from 'lucide-react';
import type { AppState } from '../types';
import { computeStreakStats } from '../utils/scheduler';

interface StreakFlameCardProps {
  log: AppState['log'];
  st: AppState['st'];
  hasDueReviews: boolean;
  isDark?: boolean;
  onAction: () => void;
}

export function StreakFlameCard({
  log,
  st,
  hasDueReviews,
  isDark = false,
  onAction,
}: StreakFlameCardProps) {
  const { current, best, todayDone, todayCount, last7 } = computeStreakStats(
    log,
    st,
  );

  const isLit = current > 0 && todayDone;
  const isAtRisk = current > 0 && !todayDone;

  const statusLabel = isLit
    ? `Secured today · ${todayCount} review${todayCount === 1 ? '' : 's'} logged`
    : isAtRisk
      ? `At risk · Complete 1 review today for ${current + 1} days`
      : 'Unlit · Complete 1 review today to start your streak';

  const statusColor = isLit
    ? 'text-amber-700 dark:text-amber-300'
    : isAtRisk
      ? 'text-rose-700 dark:text-rose-300'
      : 'text-slate-600 dark:text-slate-300';

  return (
    <section
      aria-label="Daily review streak"
      className={`liquid-glass p-6 transition-all ${
        isLit
          ? 'ring-1 ring-amber-500/35 dark:ring-amber-400/35'
          : isAtRisk
            ? 'ring-1 ring-rose-500/35 dark:ring-rose-400/35'
            : ''
      }`}
    >
      <div className="flex items-center gap-5">
        {/* Animated Flame Emblem */}
        <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
          {(isLit || isAtRisk) && (
            <div
              aria-hidden="true"
              className={`absolute inset-1 rounded-full blur-xl animate-flame-aura ${
                isLit ? 'bg-amber-400/50' : 'bg-rose-400/40'
              }`}
            />
          )}

          <svg
            viewBox="0 0 64 64"
            className="relative w-14 h-14 overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="streakFlameOuter" x1="50%" y1="0%" x2="50%" y2="100%">
                <stop offset="0%" stopColor={isLit ? '#fbbf24' : '#f59e0b'} />
                <stop offset="52%" stopColor={isLit ? '#ea580c' : '#e11d48'} />
                <stop offset="100%" stopColor={isLit ? '#be123c' : '#9f1239'} />
              </linearGradient>
              <linearGradient id="streakFlameInner" x1="50%" y1="0%" x2="50%" y2="100%">
                <stop offset="0%" stopColor="#fffbeb" />
                <stop offset="65%" stopColor="#fde047" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
            </defs>

            {isLit && (
              <>
                <circle
                  cx="22"
                  cy="22"
                  r="2.2"
                  fill="#f59e0b"
                  className="animate-ember-1"
                />
                <circle
                  cx="43"
                  cy="19"
                  r="1.8"
                  fill="#ea580c"
                  className="animate-ember-2"
                />
              </>
            )}

            {current > 0 ? (
              <>
                <path
                  d="M32 6C32 6 46 18.5 46 34.5C46 45 39.8 54 32 54C24.2 54 18 45 18 34.5C18 28.5 21 22.8 24.5 19C24.2 23.2 26.2 25.5 26.2 25.5C26.2 25.5 25.5 16.5 32 6Z"
                  fill="url(#streakFlameOuter)"
                  className={isLit ? 'animate-flame-outer' : 'opacity-85'}
                />
                <path
                  d="M32 24C32 24 39.5 31.5 39.5 39.5C39.5 45.6 36.2 50.5 32 50.5C27.8 50.5 24.5 45.6 24.5 39.5C24.5 35.8 26.5 32.5 28.5 30.5C28.5 33 29.8 34.3 29.8 34.3C29.8 34.3 29.2 29.4 32 24Z"
                  fill="url(#streakFlameInner)"
                  className={isLit ? 'animate-flame-inner' : 'opacity-80'}
                />
              </>
            ) : (
              <path
                d="M32 8C32 8 45.5 19.5 45.5 35C45.5 45 39.6 53.5 32 53.5C24.4 53.5 18.5 45 18.5 35C18.5 29.3 21.4 23.8 24.7 20.2C24.4 24.2 26.4 26.4 26.4 26.4C26.4 26.4 25.7 17.8 32 8Z"
                fill={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.45)'}
                stroke={isDark ? 'rgba(226,232,240,0.38)' : 'rgba(15,23,42,0.28)'}
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
            )}
          </svg>
        </div>

        {/* Streak Counter & Status */}
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-semibold tracking-wide text-slate-600 dark:text-slate-300">
              Review Streak
            </p>
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap shrink-0">
              Best {best}d
            </span>
          </div>

          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white leading-none">
              {current}
            </span>
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              consecutive {current === 1 ? 'day' : 'days'}
            </span>
          </div>

          <p className={`mt-1.5 text-xs font-semibold ${statusColor}`}>
            {statusLabel}
          </p>
        </div>
      </div>

      {/* 7-Day Consecutive Chain Strip */}
      <div className="mt-5 pt-4 border-t border-slate-900/10 dark:border-white/12">
        <div className="grid grid-cols-7 gap-2" aria-label="Last 7 days streak status">
          {last7.map((day) => (
            <div
              key={day.dateKey}
              title={`${day.dateKey}: ${day.done ? 'Completed review' : 'No review logged'}`}
              className="flex flex-col items-center gap-1.5"
            >
              <div
                className={`w-8 h-8 ui-day-tile flex items-center justify-center border ${
                  day.done
                    ? 'border-amber-600/35 bg-amber-500/18 text-amber-800 dark:border-amber-400/40 dark:bg-amber-500/22 dark:text-amber-200'
                    : day.isToday
                      ? 'border-indigo-600/45 border-dashed bg-white/55 ui-accent-text dark:border-indigo-400/55 dark:bg-white/10'
                      : 'border-slate-900/10 bg-white/40 text-slate-400 dark:border-white/12 dark:bg-white/6 dark:text-slate-500'
                }`}
              >
                {day.done ? (
                  <Check className="w-4 h-4 stroke-[2.5]" />
                ) : (
                  <span className="text-[11px] font-semibold">·</span>
                )}
              </div>
              <span
                className={`text-[11px] font-semibold tabular-nums ${
                  day.isToday
                    ? 'text-slate-950 dark:text-white font-bold'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {day.isToday ? 'Now' : day.dayShort}
              </span>
            </div>
          ))}
        </div>

        {!todayDone && (
          <button
            type="button"
            onClick={onAction}
            className="mt-4 min-h-[40px] w-full inline-flex items-center justify-center gap-1.5 ui-btn-amber px-4 py-2 text-xs font-bold cursor-pointer"
          >
            {hasDueReviews ? 'Complete a review to light today’s flame' : 'Capture a concept to light today’s flame'}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </section>
  );
}
