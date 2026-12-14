import { useEffect, useState } from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';
import type { ExamTarget } from '../types';
import { PLAYBOOK_RULES, formatTimer, playChime } from '../utils/scheduler';
import { formatExamLabel } from '../utils/streams';

interface PlaybookViewProps {
  examTarget?: ExamTarget;
  isDark?: boolean;
  onToast: (msg: string) => void;
}

export function PlaybookView({
  examTarget,
  isDark = false,
  onToast,
}: PlaybookViewProps) {
  const [secondsLeft, setSecondsLeft] = useState(600);
  const [running, setRunning] = useState(false);
  const [recallNotes, setRecallNotes] = useState('');

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setRunning(false);
          playChime();
          onToast('Time is up. Check your sheet with a red pen.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, onToast]);

  const handleReset = () => {
    setRunning(false);
    setSecondsLeft(600);
  };

  const targetExamText = examTarget ? formatExamLabel(examTarget) : 'exam';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
          Recall Playbook
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Why 1-3-7-21 active recall flattens the forgetting curve before {targetExamText} day.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Curve + Core Rules */}
        <div className="lg:col-span-7 space-y-6">
          <section className="liquid-glass p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              Why passive notes fade vs. 1-3-7-21 recall
            </h2>
            <svg viewBox="0 0 320 165" className="w-full h-auto" role="img" aria-label="Forgetting curve comparison">
              <path
                d="M30 12V138H310"
                stroke={isDark ? 'rgba(226, 232, 240, 0.28)' : 'rgba(15, 23, 42, 0.22)'}
                strokeWidth="1.2"
                fill="none"
              />
              {/* Passive Lecture Curve */}
              <path
                d="M30 14C45 62 65 82 86 88S160 110 190 116 260 126 300 130"
                fill="none"
                stroke={isDark ? '#fb7185' : '#e11d48'}
                strokeWidth="2.2"
                strokeDasharray="5 4"
              />
              {/* 1-3-7-21 Active Recall Curve */}
              <path
                d="M30 14 86 88 90 20 140 64 144 20 215 54 219 19 300 32"
                fill="none"
                stroke={isDark ? '#34d399' : '#059669'}
                strokeWidth="2.6"
              />
              <g
                fill={isDark ? '#cbd5e1' : '#475569'}
                fontSize="9.5"
                fontWeight="600"
                className="tabular-nums font-sans"
              >
                <text x="28" y="153">D0</text>
                <text x="82" y="153">D1</text>
                <text x="138" y="153">D3</text>
                <text x="212" y="153">D7</text>
                <text x="288" y="153">D21</text>
              </g>
            </svg>
            <div className="mt-3 flex flex-wrap gap-4 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-2">
                <span className="inline-block w-4 h-0.5 bg-rose-600 dark:bg-rose-400" />
                Passive lectures (~10% left by Day 21)
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="inline-block w-4 h-0.5 bg-emerald-600 dark:bg-emerald-400" />
                1-3-7-21 active recall (resets &amp; flattens curve)
              </span>
            </div>
          </section>

          <section className="liquid-glass p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              Six non-negotiable rules
            </h2>
            <ol className="space-y-3">
              {PLAYBOOK_RULES.map((rule, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-200 leading-relaxed"
                >
                  <span className="font-mono text-xs font-bold ui-accent-text mt-0.5 tabular-nums shrink-0">
                    0{idx + 1}.
                  </span>
                  <span>{rule}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        {/* Right: 10-Minute Closed-Book Test */}
        <div className="lg:col-span-5">
          <section className="liquid-glass p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                10-minute closed-book test
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Pick one chapter. Close every book and dump all derivations and edge cases before time runs out.
              </p>
            </div>

            <div className="py-2 text-center">
              <div className="text-5xl font-extrabold tracking-tight tabular-nums ui-timer-text">
                {formatTimer(secondsLeft)}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  if (secondsLeft === 0) setSecondsLeft(600);
                  setRunning((r) => !r);
                }}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 ui-btn-primary px-4 py-2.5 text-sm font-bold cursor-pointer"
              >
                {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {running ? 'Pause' : secondsLeft === 600 ? 'Start' : 'Resume'}
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 ui-btn-secondary px-4 py-2.5 text-sm font-bold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Reset
              </button>
            </div>

            <textarea
              value={recallNotes}
              onChange={(e) => setRecallNotes(e.target.value)}
              placeholder="Write everything you recall from memory..."
              aria-label="Closed-book recall scratchpad"
              className="w-full min-h-[180px] ui-input p-4 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 resize-y"
            />
          </section>
        </div>
      </div>
    </div>
  );
}
