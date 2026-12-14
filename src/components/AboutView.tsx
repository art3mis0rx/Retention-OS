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

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            About {brandPrefix} Recall OS
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            A focused active-recall workspace designed to turn daily class notes, mock test mistakes, and syllabus backlogs into durable exam-day memory.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenPlaybook}
            className="min-h-[40px] inline-flex items-center gap-2 ui-btn-secondary px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Study Playbook
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[40px] inline-flex items-center gap-2 ui-btn-primary px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            Open Settings
          </button>
        </div>
      </div>

      {/* Active Track Summary */}
      <section className="liquid-glass p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-lg liquid-glass-inset p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
              <GraduationCap className="w-4 h-4 ui-accent-text shrink-0" />
              Your active stream
            </div>
            <p className="mt-1.5 text-base font-extrabold text-slate-900 dark:text-white">
              {activeStream.label}
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              {activeStream.description}
            </p>
          </div>

          <div className="rounded-lg liquid-glass-inset p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
              <Sparkles className="w-4 h-4 ui-accent-text shrink-0" />
              Assigned target exam
            </div>
            <p className="mt-1.5 text-base font-extrabold text-slate-900 dark:text-white">
              {formatExamLabel(examTarget)}
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Subjects, drills, and reference guides automatically adapt to this track.
            </p>
          </div>

          <div className="rounded-lg liquid-glass-inset p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
              <RefreshCw className="w-4 h-4 ui-accent-text shrink-0" />
              Core retention loop
            </div>
            <p className="mt-1.5 text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
              1 – 3 – 7 – 21 Days
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Spaced active recall timed just before memory decay peaks.
            </p>
          </div>
        </div>
      </section>

      {/* How the 1-3-7-21 Engine Works */}
      <section className="liquid-glass p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            How the 1-3-7-21 recall cycle works
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            Instead of passive re-reading, every concept moves through four deliberate retrieval checkpoints.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {RECALL_STAGES.map((stage, idx) => (
            <div key={stage.step} className="rounded-lg liquid-glass-inset p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider ui-accent-text tabular-nums">
                  {stage.step}
                </span>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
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
      <section className="liquid-glass p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Built for daily exam preparation
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            Every workspace tool is connected so captured concepts, mistakes, and drills stay in one calm rhythm.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {CORE_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <div key={mod.title} className="rounded-lg liquid-glass-inset p-4 space-y-1.5">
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Supported Streams */}
        <section className="lg:col-span-7 liquid-glass p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Supported streams &amp; exam tracks
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Each student selects their stream on initial sign-in; subjects, boards, and competitive tracks tailor automatically.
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
                  className={`rounded-lg liquid-glass-inset p-3.5 space-y-1.5 border ${
                    isCurrent
                      ? 'border-slate-900/25 dark:border-white/30'
                      : 'border-transparent'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">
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
        <section className="lg:col-span-5 liquid-glass p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 dark:text-white">
            <ShieldCheck className="w-4 h-4 ui-accent-text shrink-0" />
            <h2 className="text-base font-bold">Privacy &amp; architecture</h2>
          </div>

          <ul className="space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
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
                <strong className="text-slate-900 dark:text-white">Need a stream update or spotted a bug?</strong>{' '}
                Reach the developer directly from the Developer tab for track changes, bug reports, or feature requests.
              </span>
            </li>
          </ul>

          <div className="pt-2 border-t border-slate-900/10 dark:border-white/10 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenDeveloper}
              className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-secondary px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5" />
              Contact Developer
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-secondary px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              Open Settings
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
