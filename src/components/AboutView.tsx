import {
  BookOpen,
  Calendar,
  Code2,
  Database,
  Flame,
  GraduationCap,
  KeyRound,
  Library,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TriangleAlert,
  Zap,
} from 'lucide-react';
import type { ExamTarget, StreamId } from '../types';
import { BUILD_INFO } from '../utils/buildInfo';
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
  onOpenPlaybook: () => void;
  onOpenSettings: () => void;
  onOpenDeveloper: () => void;
}

const RECALL_STAGES = [
  {
    step: 'Day 1',
    title: 'Capture & 2-minute replay',
    detail: 'Log a concept with its core formula, rule, or diagram, then do a closed-book 2-minute replay.',
  },
  {
    step: 'Day 3',
    title: 'First memory rescue',
    detail: 'Recall before the steepest drop on the forgetting curve. Missing it resets safely to Day 1.',
  },
  {
    step: 'Day 7',
    title: 'Weekly consolidation',
    detail: 'Verify you can reconstruct derivations, accounting rules, or cases without peeking.',
  },
  {
    step: 'Day 21',
    title: 'Long-term mastery',
    detail: 'Pass the final check to graduate the concept to your Completed Vault with lasting retention.',
  },
];

const CORE_MODULES = [
  {
    icon: Library,
    title: 'Concept Vault',
    description:
      'Store formulas, derivations, sections, and optional diagram snapshots organized by subject and chapter.',
  },
  {
    icon: TriangleAlert,
    title: 'Trap Diary',
    description:
      'Track every silly mistake, sign slip, or rule mix-up alongside the golden rule that prevents it next time.',
  },
  {
    icon: TrendingDown,
    title: 'Backlog Burn-Down',
    description:
      'Log pending chapters per subject daily and watch your backlog trend down with clear visual momentum.',
  },
  {
    icon: Zap,
    title: 'Interleaved Drills & AI Quizzes',
    description:
      'Mix chapters in rapid recall flashcards or generate fresh practice MCQs using your own Gemini API key.',
  },
  {
    icon: Calendar,
    title: 'Calendar Sync & Reminders',
    description:
      'Push upcoming 1-3-7-21 review checkpoints straight to Google Calendar or export a universal .ics schedule.',
  },
  {
    icon: Flame,
    title: 'Daily Streaks & Goals',
    description:
      'Build steady revision momentum with configurable daily review targets, weekly progress tracking, and heatmaps.',
  },
];

export function AboutView({
  stream,
  examTarget,
  onOpenPlaybook,
  onOpenSettings,
  onOpenDeveloper,
}: AboutViewProps) {
  const activeStream = getStreamConfig(stream);
  const brandPrefix = getBrandPrefix(stream, examTarget);
  const envLabel =
    BUILD_INFO.environment === 'production'
      ? 'Production'
      : BUILD_INFO.environment === 'preview'
        ? 'Preview'
        : 'Local';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 sanctuary-reveal">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-slate-900 dark:text-white leading-tight text-balance">
            About {brandPrefix} Recall OS
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            A calm active-recall sanctuary designed to turn daily class notes, mock test mistakes, and syllabus backlogs into durable exam-day memory.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenPlaybook}
            className="min-h-[40px] inline-flex items-center gap-2 ui-btn-secondary sanctuary-press px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Study Playbook
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[40px] inline-flex items-center gap-2 ui-btn-primary sanctuary-press px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            Open Settings
          </button>
        </div>
      </div>

      {/* Release & Build Craft Milestone Section (Automatic Deployment Versioning) */}
      <section className="liquid-glass sanctuary-card sanctuary-reveal sanctuary-reveal-1 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-slate-900/10 dark:border-white/10">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Release &amp; build craft
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tabular-nums">
              Version {BUILD_INFO.version}
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
            Updated {BUILD_INFO.fullDate} · {envLabel}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 text-sm">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Shipped iterations
            </p>
            <p className="mt-1 font-display text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {BUILD_INFO.buildNumber !== null ? BUILD_INFO.buildNumber : BUILD_INFO.baseVersion}
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              {BUILD_INFO.buildNumber !== null
                ? 'Automatically counted on every deployment.'
                : 'Stamped automatically on each build.'}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Build signature
            </p>
            <p className="mt-1 font-mono text-lg font-semibold ui-accent-text tabular-nums">
              {BUILD_INFO.commitSha || BUILD_INFO.buildCode}
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Identifies this exact live release.
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Craft principle
            </p>
            <p className="mt-1 font-display text-xl font-semibold text-slate-900 dark:text-white">
              Quiet momentum
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Every update stays light, calm, and distraction-free.
            </p>
          </div>
        </div>
      </section>

      {/* Active Track Summary */}
      <section className="liquid-glass sanctuary-card sanctuary-reveal sanctuary-reveal-2 p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:divide-x divide-slate-900/10 dark:divide-white/10">
          <div className="md:pr-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <GraduationCap className="w-4 h-4 ui-accent-text shrink-0" />
              Active stream
            </div>
            <p className="mt-2 font-display text-xl font-semibold text-slate-900 dark:text-white">
              {activeStream.label}
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {activeStream.description}
            </p>
          </div>

          <div className="md:px-6">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <Sparkles className="w-4 h-4 ui-accent-text shrink-0" />
              Target exam
            </div>
            <p className="mt-2 font-display text-xl font-semibold text-slate-900 dark:text-white">
              {formatExamLabel(examTarget)}
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Subjects, drills, and reference guides automatically adapt to this track.
            </p>
          </div>

          <div className="md:pl-6">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <RefreshCw className="w-4 h-4 ui-accent-text shrink-0" />
              Core retention loop
            </div>
            <p className="mt-2 font-display text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
              1 – 3 – 7 – 21 Days
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Spaced active recall timed just before memory decay peaks.
            </p>
          </div>
        </div>
      </section>

      {/* How the 1-3-7-21 Engine Works */}
      <section className="liquid-glass sanctuary-card sanctuary-reveal sanctuary-reveal-3 p-6 space-y-5">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            How the 1-3-7-21 recall cycle works
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Instead of passive re-reading, every concept moves through four deliberate retrieval checkpoints.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {RECALL_STAGES.map((stage, idx) => (
            <div
              key={stage.step}
              className="pt-3 border-t border-slate-900/12 dark:border-white/12 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                <span className="font-bold ui-accent-text">{stage.step}</span>
                <span className="text-slate-500 dark:text-slate-400">
                  Stage {idx + 1}/4
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {stage.title}
              </h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {stage.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Core Modules */}
      <section className="liquid-glass sanctuary-card sanctuary-reveal sanctuary-reveal-4 p-6 space-y-5">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            Built for daily exam preparation
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Every workspace tool is connected so captured concepts, mistakes, and drills stay in one calm rhythm.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5">
          {CORE_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <div
                key={mod.title}
                className="pt-3.5 border-t border-slate-900/10 dark:border-white/10 space-y-1.5"
              >
                <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                  <Icon className="w-4 h-4 ui-accent-text shrink-0" />
                  <h3 className="text-sm font-bold">{mod.title}</h3>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {mod.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Supported Streams & Privacy Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start sanctuary-reveal sanctuary-reveal-5">
        {/* Supported Streams */}
        <section className="lg:col-span-7 liquid-glass sanctuary-card p-6 space-y-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Supported streams &amp; exam tracks
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Each student selects their stream on initial sign-in; subjects, boards, and competitive tracks tailor automatically.
            </p>
          </div>

          <div className="divide-y divide-slate-900/10 dark:divide-white/10">
            {ALL_STREAMS.map((id) => {
              const cfg = getStreamConfig(id);
              const exams = getExamsForStream(id);
              const isCurrent = id === stream;
              return (
                <div key={id} className="py-3 first:pt-1 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {cfg.label}
                    </span>
                    {isCurrent && (
                      <span className="text-[11px] font-bold ui-accent-text shrink-0">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {exams.map((ex) => formatExamLabel(ex)).join(' · ')}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Privacy, Storage & Support */}
        <section className="lg:col-span-5 liquid-glass sanctuary-card p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 dark:text-white">
            <ShieldCheck className="w-4 h-4 ui-accent-text shrink-0" />
            <h2 className="font-display text-xl font-semibold">Privacy &amp; craft</h2>
          </div>

          <ul className="space-y-3.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <li className="flex items-start gap-2.5">
              <Database className="w-4 h-4 ui-accent-text shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-900 dark:text-white">Offline-ready &amp; cloud synced:</strong>{' '}
                Your concepts, traps, backlog logs, and streaks sync privately to your Google account while staying accessible offline as a PWA.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <KeyRound className="w-4 h-4 ui-accent-text shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-900 dark:text-white">Bring your own AI key:</strong>{' '}
                Personal Gemini API keys and attached diagram photos stay strictly on your own device and are never uploaded to shared storage.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Code2 className="w-4 h-4 ui-accent-text shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-900 dark:text-white">Need a stream update or spotted an issue?</strong>{' '}
                Reach the developer directly from the Developer tab for track changes, fixes, or feature ideas.
              </span>
            </li>
          </ul>

          <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenDeveloper}
              className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-secondary sanctuary-press px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5" />
              Contact Developer
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-secondary sanctuary-press px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              Open Settings
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
