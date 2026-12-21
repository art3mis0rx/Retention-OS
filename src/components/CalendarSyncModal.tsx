import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  LogOut,
  X,
} from 'lucide-react';
import type { Concept } from '../types';
import { exportICS } from '../utils/scheduler';
import {
  CalendarAuthExpiredError,
  buildPlannedCalendarEvents,
  getSafeTimeZone,
  syncEventsToGoogleCalendar,
  type CalendarSyncResult,
} from '../utils/googleCalendar';
import { GoogleSignInButton } from './GoogleSignInButton';

interface CalendarSyncModalProps {
  concepts: Concept[];
  reminderTime: string;
  googleUser: User | null;
  needsAuth: boolean;
  isSigningIn: boolean;
  onUpdateReminderTime: (time: string) => void;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onAuthExpired: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

function formatReadableDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function formatReadableTime(hhmm: string): string {
  const [hhStr, mmStr] = (hhmm || '20:00').split(':');
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return hhmm;
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 || 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${suffix}`;
}

export function CalendarSyncModal({
  concepts,
  reminderTime,
  googleUser,
  needsAuth,
  isSigningIn,
  onUpdateReminderTime,
  onGoogleSignIn,
  onGoogleSignOut,
  onAuthExpired,
  onClose,
  onToast,
}: CalendarSyncModalProps) {
  const [syncing, setSyncing] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<CalendarSyncResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const plannedEvents = useMemo(
    () => buildPlannedCalendarEvents(concepts, reminderTime),
    [concepts, reminderTime],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !syncing) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, syncing]);

  // Clear previous result if user changes reminder time
  useEffect(() => {
    setResult(null);
    setErrorMsg(null);
  }, [reminderTime]);

  const handleConfirmSync = async () => {
    if (plannedEvents.length === 0 || syncing) return;
    setErrorMsg(null);
    setResult(null);
    setSyncing(true);
    setProgress({ done: 0, total: plannedEvents.length });

    try {
      const syncResult = await syncEventsToGoogleCalendar(
        plannedEvents,
        (done, total) => setProgress({ done, total }),
      );
      setResult(syncResult);

      if (syncResult.failed === 0) {
        const parts: string[] = [];
        if (syncResult.created > 0) parts.push(`${syncResult.created} added`);
        if (syncResult.updated > 0) parts.push(`${syncResult.updated} updated`);
        if (syncResult.unchanged > 0) parts.push(`${syncResult.unchanged} already synced`);
        onToast(`Google Calendar: ${parts.join(', ') || 'up to date'}`);
      } else {
        const base = `${syncResult.failed} event${syncResult.failed === 1 ? '' : 's'} could not be synced.`;
        setErrorMsg(
          syncResult.lastError
            ? `${base} ${syncResult.lastError}`
            : `${base} You can try again.`,
        );
      }
    } catch (err) {
      if (err instanceof CalendarAuthExpiredError) {
        onAuthExpired();
        setErrorMsg(err.message);
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Could not connect to Google Calendar. Please try again.',
        );
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleDownloadICS = () => {
    const count = exportICS(concepts, reminderTime);
    if (count === 0) {
      onToast('No upcoming 1-3-7-21 reviews to export');
    } else {
      onToast(`Downloaded .ics file (${count} reminder${count === 1 ? '' : 's'})`);
    }
  };

  const singleConcept = concepts.length === 1 ? concepts[0] : null;
  const userTimeZone = getSafeTimeZone();
  const syncedCount = result
    ? result.created + result.updated + result.unchanged
    : 0;
  const allFailed = Boolean(result && result.failed > 0 && syncedCount === 0);
  const partialSuccess = Boolean(result && result.failed > 0 && syncedCount > 0);
  const fullSuccess = Boolean(result && result.failed === 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-xs p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !syncing) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="calendar-sync-title"
    >
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto liquid-glass-strong ui-modal-sheet p-6 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 ui-accent-text shrink-0" />
              <h2
                id="calendar-sync-title"
                className="text-lg font-extrabold text-slate-900 dark:text-white"
              >
                Add to Google Calendar
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {singleConcept
                ? `Schedule upcoming 1-3-7-21 recall reminders for "${singleConcept.t}" directly on your primary Google Calendar.`
                : 'Schedule upcoming 1-3-7-21 recall reminders directly on your primary Google Calendar with popup alerts.'}
            </p>
          </div>
          <button
            type="button"
            disabled={syncing}
            onClick={onClose}
            aria-label="Close dialog"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center ui-icon-btn disabled:opacity-50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {plannedEvents.length === 0 ? (
          <div className="rounded-xl liquid-glass-inset p-5 text-center space-y-2">
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              No upcoming reviews to schedule
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              All selected concepts have already completed their 1-3-7-21 cycle. Capture a new concept or restart one from the Vault to schedule calendar reminders.
            </p>
          </div>
        ) : (
          <>
            {/* Reminder Time Control */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl liquid-glass-inset px-4 py-3">
              <div>
                <label
                  htmlFor="modal-calendar-time"
                  className="block text-xs font-bold text-slate-900 dark:text-white"
                >
                  Reminder time
                </label>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  15-min block · 10 min &amp; start popup alerts · {userTimeZone}
                </p>
              </div>
              <input
                id="modal-calendar-time"
                type="time"
                disabled={syncing}
                value={reminderTime}
                onChange={(e) => onUpdateReminderTime(e.target.value)}
                className="min-h-[40px] sm:w-36 ui-input px-3 text-sm font-semibold text-slate-900 dark:text-white tabular-nums"
              />
            </div>

            {/* Event Preview List (Explicit Confirmation Details) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-900 dark:text-white">
                  Events to add or update ({plannedEvents.length})
                </span>
                <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                  {formatReadableTime(reminderTime)}
                </span>
              </div>

              <div className="max-h-52 overflow-y-auto lab-scroll rounded-xl liquid-glass-inset divide-y divide-slate-900/10 dark:divide-white/10">
                {plannedEvents.map((ev) => (
                  <div
                    key={ev.key}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white truncate">
                        {ev.conceptTitle}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                        {ev.stageLabel} · {ev.subject} · {ev.chapter}
                      </p>
                    </div>
                    <span className="text-[11px] font-bold ui-accent-text whitespace-nowrap shrink-0 tabular-nums">
                      {formatReadableDate(ev.dateISO)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Google Account Connection / Auth Status */}
            {needsAuth || !googleUser ? (
              <div className="rounded-xl liquid-glass-inset p-4 space-y-3">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 leading-relaxed">
                  Connect your Google account so Recall OS can add these {plannedEvents.length}{' '}
                  event{plannedEvents.length === 1 ? '' : 's'} directly to your primary Google Calendar.
                </p>
                <div className="flex justify-start">
                  <GoogleSignInButton
                    onClick={() => {
                      setErrorMsg(null);
                      void onGoogleSignIn();
                    }}
                    loading={isSigningIn}
                    label="Sign in with Google"
                  />
                </div>
              </div>
            ) : (
              <div className="rounded-xl liquid-glass-inset px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    Connected: {googleUser.displayName || googleUser.email}
                  </p>
                  {googleUser.email && googleUser.displayName && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      {googleUser.email}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => {
                    setResult(null);
                    setErrorMsg(null);
                    void onGoogleSignOut();
                  }}
                  className="min-h-[34px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </div>
            )}

            {/* Live Sync Progress */}
            {syncing && progress && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                  <span>Syncing events to Google Calendar...</span>
                  <span>
                    {progress.done} / {progress.total}
                  </span>
                </div>
                <div className="h-2 w-full ui-progress-track">
                  <div
                    className="h-full ui-progress-fill"
                    style={{
                      width: `${Math.max(
                        6,
                        Math.round((progress.done / Math.max(1, progress.total)) * 100),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Error Notice */}
            {errorMsg && (
              <div className="rounded-xl border border-rose-600/30 bg-rose-500/10 dark:border-rose-400/30 dark:bg-rose-500/18 px-3.5 py-3 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Success / Partial Sync Summary (never shown when all events failed) */}
            {result && !syncing && !allFailed && (
              <div
                className={
                  partialSuccess
                    ? 'rounded-xl border border-amber-600/30 bg-amber-500/10 dark:border-amber-400/30 dark:bg-amber-500/18 px-4 py-3.5 space-y-2.5'
                    : 'rounded-xl border border-emerald-600/30 bg-emerald-500/10 dark:border-emerald-400/30 dark:bg-emerald-500/18 px-4 py-3.5 space-y-2.5'
                }
              >
                <div
                  className={
                    partialSuccess
                      ? 'flex items-start gap-2.5 text-amber-900 dark:text-amber-100'
                      : 'flex items-start gap-2.5 text-emerald-900 dark:text-emerald-100'
                  }
                >
                  {partialSuccess ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  )}
                  <div className="text-xs space-y-0.5">
                    <p className="font-bold">
                      {partialSuccess
                        ? 'Google Calendar partially synced'
                        : 'Google Calendar synced'}
                    </p>
                    <p
                      className={
                        partialSuccess
                          ? 'text-amber-800 dark:text-amber-200 tabular-nums'
                          : 'text-emerald-800 dark:text-emerald-200 tabular-nums'
                      }
                    >
                      {result.created} created · {result.updated} updated · {result.unchanged}{' '}
                      already up to date
                      {partialSuccess ? ` · ${result.failed} failed` : ''}
                    </p>
                  </div>
                </div>
                <a
                  href={result.firstEventUrl || 'https://calendar.google.com/calendar/r'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold ui-accent-text hover:opacity-80 transition-opacity"
                >
                  Open Google Calendar
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </>
        )}

        {/* Footer Actions */}
        <div className="pt-2 border-t border-slate-900/10 dark:border-white/12 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
          {plannedEvents.length > 0 ? (
            <button
              type="button"
              disabled={syncing}
              onClick={handleDownloadICS}
              className="inline-flex items-center justify-center sm:justify-start gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Download .ics file instead
            </button>
          ) : (
            <div />
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={syncing}
              onClick={onClose}
              className="min-h-[44px] ui-btn-secondary px-4 py-2 text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {fullSuccess ? 'Done' : 'Cancel'}
            </button>

            {plannedEvents.length > 0 && !needsAuth && googleUser && !fullSuccess && (
              <button
                type="button"
                disabled={syncing}
                onClick={handleConfirmSync}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 ui-btn-primary px-5 py-2 text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                <Calendar className="w-4 h-4" />
                {syncing
                  ? 'Adding...'
                  : result && result.failed > 0
                    ? 'Try again'
                    : `Confirm & add ${plannedEvents.length} event${plannedEvents.length === 1 ? '' : 's'}`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
