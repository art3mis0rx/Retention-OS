import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  ChevronDown,
  Code2,
  Database,
  Flame,
  KeyRound,
  Layers,
  Library,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TriangleAlert,
  Zap,
} from 'lucide-react';
import type { ExamTarget, StreamId } from '../types';
import { BUILD_INFO } from '../utils/buildInfo';
import { CHANGELOG, type ChangelogTag } from '../utils/changelog';
import {
  ALL_STREAMS,
  formatExamLabel,
  getBrandPrefix,
  getExamsForStream,
  getStreamConfig,
} from '../utils/streams';

interface AboutViewProps {
  stream: StreamId;
  examTarget: ExamTarget;
  isDevAdmin?: boolean;
  hiddenChangelogVersions?: string[];
  onUpdateHiddenChangelogVersions?: (nextVersions: string[]) => Promise<void>;
  onOpenPlaybook: () => void;
  onOpenSettings: () => void;
  onOpenDeveloper: () => void;
  onToast?: (msg: string) => void;
}

const FEATURES = [
  {
    icon: Library,
    title: 'Concept Vault',
    description:
      'Organize formulas, derivations, and editable 2D/3D vector sketches by chapter on a 1-3-7-21 spaced recall schedule.',
  },
  {
    icon: Layers,
    title: 'Chapter Revision',
    description:
      'Review everything in a chapter at once with formula sheets, hide-to-test mode, diagrams, traps, and chapter-only flashcards.',
  },
  {
    icon: TriangleAlert,
    title: 'Trap Diary',
    description:
      'Log sign slips, unit mistakes, and forgotten boundary conditions alongside the golden rule that prevents repeating them.',
  },
  {
    icon: TrendingDown,
    title: 'Backlog Burn-Down',
    description:
      'Track pending chapters across subjects daily and visualize your progress trend over time.',
  },
  {
    icon: Zap,
    title: 'Interleaved Drills',
    description:
      'Mix concepts and unresolved traps into fast active-recall sprints or generate fresh MCQs with your own Gemini API key.',
  },
  {
    icon: Calendar,
    title: 'Calendar & Streaks',
    description:
      'Sync upcoming checkpoints to Google Calendar or .ics and keep steady revision habits with daily goals and heatmaps.',
  },
];

const TAG_STYLES: Record<ChangelogTag, string> = {
  New: 'bg-indigo-500/12 text-indigo-700 border-indigo-500/30 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-300/30',
  Improved: 'bg-emerald-500/12 text-emerald-700 border-emerald-500/30 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-300/30',
  Fixed: 'bg-amber-500/12 text-amber-800 border-amber-500/30 dark:bg-amber-400/15 dark:text-amber-300 dark:border-amber-300/30',
};

export function AboutView({
  stream,
  examTarget,
  isDevAdmin = false,
  hiddenChangelogVersions = [],
  onUpdateHiddenChangelogVersions,
  onOpenPlaybook,
  onOpenSettings,
  onOpenDeveloper,
  onToast,
}: AboutViewProps) {
  const [showHistory, setShowHistory] = useState(false);
  const [confirmDeleteVer, setConfirmDeleteVer] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [savingHistory, setSavingHistory] = useState(false);
  const activeStream = getStreamConfig(stream);
  const brandPrefix = getBrandPrefix(stream, examTarget);
  const [latestRelease, ...allPreviousReleases] = CHANGELOG;
  const hiddenSet = new Set(hiddenChangelogVersions);
  const visiblePreviousReleases = allPreviousReleases.filter((r) => !hiddenSet.has(r.version));
  const hiddenPreviousCount = allPreviousReleases.length - visiblePreviousReleases.length;
  const canManageHistory = Boolean(isDevAdmin && onUpdateHiddenChangelogVersions);

  const handleDeletePrevious = async (version: string) => {
    if (!onUpdateHiddenChangelogVersions) return;
    setSavingHistory(true);
    try {
      const next = Array.from(new Set([...hiddenChangelogVersions, version]));
      await onUpdateHiddenChangelogVersions(next);
      setConfirmDeleteVer(null);
      onToast?.(`Removed v${version} from previous releases`);
    } finally {
      setSavingHistory(false);
    }
  };

  const handleClearAllPrevious = async () => {
    if (!onUpdateHiddenChangelogVersions) return;
    setSavingHistory(true);
    try {
      const allPrevVersions = allPreviousReleases.map((r) => r.version);
      const next = Array.from(new Set([...hiddenChangelogVersions, ...allPrevVersions]));
      await onUpdateHiddenChangelogVersions(next);
      setConfirmClearAll(false);
      setShowHistory(false);
      onToast?.("Cleared all previous What's New releases");
    } finally {
      setSavingHistory(false);
    }
  };

  const handleRestoreAllPrevious = async () => {
    if (!onUpdateHiddenChangelogVersions) return;
    setSavingHistory(true);
    try {
      await onUpdateHiddenChangelogVersions([]);
      onToast?.("Restored previous What's New releases");
    } finally {
      setSavingHistory(false);
    }
  };
  const envLabel =
    BUILD_INFO.environment === 'production'
      ? 'Production'
      : BUILD_INFO.environment === 'preview'
        ? 'Preview'
        : 'Local';

  return (
    <div className="space-y-6 pb-8">
      {/* Header Overview Card */}
      <section className="liquid-glass sanctuary-reveal sanctuary-card p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold ui-accent-text">
            <Flame className="w-4 h-4 shrink-0" />
            <span>
              {activeStream.shortLabel} · {formatExamLabel(examTarget)}
            </span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {brandPrefix} Recall OS
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            A calm, focused active-recall workspace designed to turn lecture notes, mock-test traps,
            and chapter backlogs into reliable exam-day memory.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenPlaybook}
            className="min-h-[42px] inline-flex items-center gap-2 ui-btn-primary sanctuary-press px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Study Playbook
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[42px] inline-flex items-center gap-2 ui-btn-secondary sanctuary-press px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            Settings
          </button>
          <button
            type="button"
            onClick={onOpenDeveloper}
            className="min-h-[42px] inline-flex items-center gap-2 ui-btn-secondary sanctuary-press px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5" />
            Contact Developer
          </button>
        </div>
      </section>

      {/* Release Snapshot */}
      <section
        aria-label="Release details"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 sanctuary-reveal sanctuary-reveal-1"
      >
        <div className="liquid-glass glide-tile p-4 sm:p-5">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Version</p>
          <p className="mt-1 text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            v{BUILD_INFO.version}
          </p>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{envLabel} build</p>
        </div>
        <div className="liquid-glass glide-tile p-4 sm:p-5">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Build Date</p>
          <p className="mt-1 text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tabular-nums truncate">
            {BUILD_INFO.fullDate}
          </p>
          <p className="mt-0.5 text-xs font-mono text-slate-600 dark:text-slate-300 truncate">
            {BUILD_INFO.commitSha || BUILD_INFO.buildCode}
          </p>
        </div>
        <div className="liquid-glass glide-tile p-4 sm:p-5">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Vector Library</p>
          <p className="mt-1 text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            111 Shapes
          </p>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">2D &amp; 3D (≤ 8 KB each)</p>
        </div>
        <div className="liquid-glass glide-tile p-4 sm:p-5">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Schedule</p>
          <p className="mt-1 text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            1-3-7-21
          </p>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">Offline PWA + Sync</p>
        </div>
      </section>

      {/* What's New in This Update */}
      {latestRelease && (
        <section className="liquid-glass p-6 space-y-4 sanctuary-reveal sanctuary-reveal-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold ui-accent-text">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>What&apos;s New · v{BUILD_INFO.version}</span>
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {latestRelease.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                {latestRelease.summary}
              </p>
            </div>
            <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              {BUILD_INFO.shortDate} · {BUILD_INFO.commitSha || BUILD_INFO.buildCode}
            </span>
          </div>

          <ul className="space-y-2.5 pt-1">
            {latestRelease.items.map((item) => (
              <li
                key={item.text}
                className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed"
              >
                <span
                  className={`mt-0.5 inline-flex items-center justify-center rounded-full border px-2 py-0.5 text-[10px] font-bold shrink-0 ${TAG_STYLES[item.tag]}`}
                >
                  {item.tag}
                </span>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>

          {(visiblePreviousReleases.length > 0 || (canManageHistory && hiddenPreviousCount > 0)) && (
            <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {visiblePreviousReleases.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowHistory((open) => !open);
                      setConfirmDeleteVer(null);
                      setConfirmClearAll(false);
                    }}
                    aria-expanded={showHistory}
                    className="inline-flex items-center gap-1.5 text-xs font-bold ui-accent-text hover:opacity-80 transition-opacity cursor-pointer"
                  >
                    <span>
                      {showHistory
                        ? 'Hide previous releases'
                        : `View previous releases (${visiblePreviousReleases.length})`}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-200 ${
                        showHistory ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    All previous releases have been removed.
                  </span>
                )}

                {canManageHistory && (
                  <div className="flex flex-wrap items-center gap-2">
                    {hiddenPreviousCount > 0 && (
                      <button
                        type="button"
                        disabled={savingHistory}
                        onClick={() => void handleRestoreAllPrevious()}
                        className="min-h-[30px] inline-flex items-center gap-1 ui-btn-secondary px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Restore ({hiddenPreviousCount})
                      </button>
                    )}

                    {showHistory && visiblePreviousReleases.length > 1 && (
                      !confirmClearAll ? (
                        <button
                          type="button"
                          disabled={savingHistory}
                          onClick={() => {
                            setConfirmClearAll(true);
                            setConfirmDeleteVer(null);
                          }}
                          className="min-h-[30px] inline-flex items-center gap-1 ui-btn-danger px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete all previous
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={savingHistory}
                            onClick={() => void handleClearAllPrevious()}
                            className="min-h-[30px] ui-btn-danger-solid px-2.5 py-1 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                          >
                            Confirm clear
                          </button>
                          <button
                            type="button"
                            disabled={savingHistory}
                            onClick={() => setConfirmClearAll(false)}
                            className="min-h-[30px] ui-btn-secondary px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>

              {showHistory && visiblePreviousReleases.length > 0 && (
                <div className="mt-2 space-y-4">
                  {visiblePreviousReleases.map((rel) => {
                    const isConfirming = confirmDeleteVer === rel.version;
                    return (
                      <div
                        key={rel.version}
                        className="rounded-xl liquid-glass-inset p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="font-mono text-xs font-bold ui-accent-text tabular-nums">
                              v{rel.version}
                            </span>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                              {rel.title}
                            </h3>
                          </div>

                          {canManageHistory && (
                            !isConfirming ? (
                              <button
                                type="button"
                                disabled={savingHistory}
                                onClick={() => {
                                  setConfirmDeleteVer(rel.version);
                                  setConfirmClearAll(false);
                                }}
                                aria-label={`Delete v${rel.version} release note`}
                                className="min-h-[30px] inline-flex items-center gap-1 ui-btn-danger px-2.5 py-1 text-[11px] font-semibold shrink-0 disabled:opacity-50 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                Delete
                              </button>
                            ) : (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={savingHistory}
                                  onClick={() => void handleDeletePrevious(rel.version)}
                                  className="min-h-[30px] ui-btn-danger-solid px-2.5 py-1 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  disabled={savingHistory}
                                  onClick={() => setConfirmDeleteVer(null)}
                                  className="min-h-[30px] ui-btn-secondary px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            )
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {rel.summary}
                        </p>
                        <ul className="space-y-1.5">
                          {rel.items.map((item) => (
                            <li
                              key={item.text}
                              className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200 leading-relaxed"
                            >
                              <span
                                className={`mt-0.5 inline-flex items-center justify-center rounded-full border px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${TAG_STYLES[item.tag]}`}
                              >
                                {item.tag}
                              </span>
                              <span>{item.text}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Core Modules */}
      <section className="space-y-4 sanctuary-reveal sanctuary-reveal-2">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            What&apos;s inside Recall OS
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
            Everything built to help you capture clearly, revise by chapter, and retain under exam pressure.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="liquid-glass glide-tile glide-sheen p-5 space-y-2.5"
              >
                <div className="inline-flex items-center justify-center w-9 h-9 rounded-xl liquid-glass-inset">
                  <Icon className="w-4 h-4 ui-accent-text glide-icon" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Supported Streams & Privacy */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start sanctuary-reveal sanctuary-reveal-3">
        <section className="lg:col-span-7 liquid-glass p-6 space-y-4">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Supported study tracks
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Subjects, terminology, and mistake categories adapt automatically to your assigned stream.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ALL_STREAMS.map((id) => {
              const cfg = getStreamConfig(id);
              const exams = getExamsForStream(id);
              const isCurrent = id === stream;
              return (
                <div
                  key={id}
                  className={`rounded-xl liquid-glass-inset p-3.5 space-y-1 ${
                    isCurrent ? 'ring-1 ring-indigo-500/45 dark:ring-sky-300/45' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {cfg.label}
                    </span>
                    {isCurrent && (
                      <span className="text-[10px] font-bold ui-accent-text shrink-0">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {exams.map((ex) => formatExamLabel(ex)).join(' · ')}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 liquid-glass p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 dark:text-white">
            <ShieldCheck className="w-4 h-4 ui-accent-text shrink-0" />
            <h2 className="text-base font-extrabold">Privacy &amp; storage</h2>
          </div>
          <div className="space-y-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <div className="flex items-start gap-2.5">
              <Database className="w-4 h-4 ui-accent-text shrink-0 mt-0.5" />
              <span>
                Your notes, traps, backlog logs, and vector diagrams sync privately to your signed-in
                Google account and remain accessible offline as an installable PWA.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <KeyRound className="w-4 h-4 ui-accent-text shrink-0 mt-0.5" />
              <span>
                If you enable AI-generated practice quizzes, your personal Gemini API key is stored
                only in your own browser on this device.
              </span>
            </div>
          </div>
          <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Release {BUILD_INFO.footerLabel}
          </div>
        </section>
      </div>
    </div>
  );
}
