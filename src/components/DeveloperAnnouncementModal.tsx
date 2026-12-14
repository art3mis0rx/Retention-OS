import { AlertTriangle, Bell, Check, Mail, Megaphone, X } from 'lucide-react';
import type { DeveloperAnnouncementRecord } from '../types';
import { getStreamConfig } from '../utils/streams';

interface DeveloperAnnouncementModalProps {
  announcements: DeveloperAnnouncementRecord[];
  onDismissOne: (id: string) => void;
  onDismissAll: () => void;
  onOpenDeveloperTab: (id: string) => void;
}

function formatNoticeTime(ms: number | null): string {
  if (!ms) return 'Just now';
  try {
    return new Date(ms).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Just now';
  }
}

export function DeveloperAnnouncementModal({
  announcements,
  onDismissOne,
  onDismissAll,
  onOpenDeveloperTab,
}: DeveloperAnnouncementModalProps) {
  if (announcements.length === 0) return null;

  const current = announcements[0];
  const remainingCount = announcements.length;
  const isPersonal = current.targetScope === 'user';
  const streamLabel =
    current.targetScope === 'stream' && current.targetStream
      ? getStreamConfig(current.targetStream).shortLabel
      : '';

  const scopeLabel = isPersonal
    ? 'Personal message from developer'
    : streamLabel
      ? `${streamLabel} broadcast`
      : 'Developer announcement';

  const priorityMeta =
    current.priority === 'urgent'
      ? {
          label: 'Urgent',
          icon: AlertTriangle,
          toneClass: 'text-rose-700 dark:text-rose-300',
          iconBoxClass:
            'bg-rose-500/14 text-rose-700 dark:text-rose-300 border-rose-500/25',
        }
      : current.priority === 'important'
        ? {
            label: 'Important',
            icon: Bell,
            toneClass: 'text-amber-700 dark:text-amber-300',
            iconBoxClass:
              'bg-amber-500/14 text-amber-700 dark:text-amber-300 border-amber-500/25',
          }
        : {
            label: isPersonal ? 'Direct note' : 'Update',
            icon: isPersonal ? Mail : Megaphone,
            toneClass: 'ui-accent-text',
            iconBoxClass:
              'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/20',
          };

  const HeaderIcon = isPersonal ? Mail : Megaphone;
  const PriorityIcon = priorityMeta.icon;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dev-announcement-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onDismissOne(current.id);
        }
      }}
    >
      <div className="w-full max-w-lg liquid-glass-strong p-5 sm:p-6 shadow-2xl">
        {/* Top Row: Scope & Dismiss */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${priorityMeta.iconBoxClass}`}
            >
              <HeaderIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold">
                <span className="text-slate-900 dark:text-white">{scopeLabel}</span>
                <span className="text-slate-400 dark:text-slate-500">·</span>
                <span className={`inline-flex items-center gap-1 ${priorityMeta.toneClass}`}>
                  <PriorityIcon className="w-3.5 h-3.5" />
                  {priorityMeta.label}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                From {current.senderName || 'Developer'} · {formatNoticeTime(current.createdAtMs)}
                {remainingCount > 1 ? ` · 1 of ${remainingCount} unread` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onDismissOne(current.id)}
            aria-label="Close announcement"
            className="min-h-[36px] min-w-[36px] shrink-0 flex items-center justify-center ui-icon-btn cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Message Title & Body */}
        <div className="mt-4 rounded-xl liquid-glass-inset p-4">
          <h2
            id="dev-announcement-modal-title"
            className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white"
          >
            {current.title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words max-h-[45dvh] overflow-y-auto lab-scroll">
            {current.body}
          </p>
        </div>

        {/* Persistence Hint */}
        <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
          This {isPersonal ? 'message' : 'announcement'} stays saved in your{' '}
          <strong className="font-semibold text-slate-800 dark:text-slate-100">
            Developer
          </strong>{' '}
          tab so you can revisit it anytime.
        </p>

        {/* Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenDeveloperTab(current.id)}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ui-btn-secondary whitespace-nowrap cursor-pointer"
            >
              Open Developer tab
            </button>
            {remainingCount > 1 && (
              <button
                type="button"
                onClick={onDismissAll}
                className="min-h-[40px] inline-flex items-center justify-center px-2.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                Mark all {remainingCount} read
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onDismissOne(current.id)}
            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold ui-btn-primary whitespace-nowrap cursor-pointer"
          >
            <Check className="w-4 h-4 shrink-0" />
            {remainingCount > 1 ? `Got it (${remainingCount - 1} more)` : 'Got it'}
          </button>
        </div>
      </div>
    </div>
  );
}
