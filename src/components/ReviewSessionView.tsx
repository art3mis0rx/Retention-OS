import { useState } from 'react';
import { CheckCircle2, Eye } from 'lucide-react';
import type { Concept, ReviewSession } from '../types';
import { STAGE_NAMES } from '../utils/scheduler';
import { ConceptImages } from './ConceptImages';
import { ConceptDiagram } from './ConceptDiagram';
import { DiagramEditorModal } from './DiagramEditorModal';
import { MathText } from './MathText';

interface ReviewSessionViewProps {
  session: ReviewSession;
  concepts: Concept[];
  allCaughtUpToday: boolean;
  isDark?: boolean;
  canEditDiagrams?: boolean;
  onUpdateConceptDiagram?: (id: string, diagram: string) => void;
  onToast?: (msg: string) => void;
  onReveal: () => void;
  onGrade: (grade: 0 | 1 | 2) => void;
  onFinish: () => void;
}

export function ReviewSessionView({
  session,
  concepts,
  allCaughtUpToday,
  isDark = false,
  canEditDiagrams = false,
  onUpdateConceptDiagram,
  onToast,
  onReveal,
  onGrade,
  onFinish,
}: ReviewSessionViewProps) {
  const [scratchpad, setScratchpad] = useState('');
  const [editingDiagram, setEditingDiagram] = useState(false);

  if (session.i >= session.q.length) {
    return (
      <div className="max-w-2xl mx-auto liquid-glass ring-1 ring-emerald-600/25 dark:ring-emerald-400/30 p-8 text-center">
        <div className="mx-auto w-14 h-14 rounded-full bg-emerald-500/15 border border-emerald-600/35 dark:bg-emerald-500/20 dark:border-emerald-400/35 flex items-center justify-center text-emerald-700 dark:text-emerald-300 mb-4">
          <CheckCircle2 className="w-7 h-7" />
        </div>
        {allCaughtUpToday && (
          <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 mb-1.5">
            Daily schedule complete
          </p>
        )}
        <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums text-balance">
          {allCaughtUpToday
            ? 'All reviews finished for today'
            : `${session.n} concept${session.n === 1 ? '' : 's'} reviewed`}
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 tabular-nums">
          {allCaughtUpToday
            ? `${session.n} concept${session.n === 1 ? '' : 's'} reviewed in this session. Each active recall just flattened your forgetting curve.`
            : 'Each active recall just flattened your forgetting curve.'}
        </p>
        <div className="mt-6">
          <button
            type="button"
            onClick={onFinish}
            className="min-h-[44px] ui-btn-primary px-6 py-2.5 text-sm font-bold cursor-pointer"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  const currentConcept = concepts.find((c) => c.id === session.q[session.i]);
  if (!currentConcept) {
    return (
      <div className="max-w-2xl mx-auto liquid-glass p-8 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-300">Concept was removed.</p>
        <button
          type="button"
          onClick={onFinish}
          className="mt-4 min-h-[44px] ui-btn-secondary px-5 py-2 text-sm font-bold cursor-pointer"
        >
          Back to Home
        </button>
      </div>
    );
  }

  const nextGap = [2, 4, 14][currentConcept.k] ?? 14;
  const progressPct = Math.round((session.i / session.q.length) * 100);

  const handleGrade = (g: 0 | 1 | 2) => {
    setScratchpad('');
    onGrade(g);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
        <span>
          Card {session.i + 1} of {session.q.length}
        </span>
        <span>{progressPct}% complete</span>
      </div>
      <div className="h-2 w-full ui-progress-track">
        <div
          className="h-full ui-progress-fill"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <section className="liquid-glass p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span className="ui-accent-text font-bold">
            {currentConcept.sub}
          </span>
          <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
          <span>{currentConcept.ch}</span>
          <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
          <span className="text-amber-700 dark:text-amber-300 font-bold">
            {STAGE_NAMES[currentConcept.k]} review
          </span>
        </div>

        <h2 className="mt-3 text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-snug">
          {currentConcept.t}
        </h2>

        {session.ph === 0 ? (
          <div className="mt-5 space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Close your eyes for 10 seconds. Then write everything you remember. Effort now is what builds the memory.
            </p>
            <textarea
              value={scratchpad}
              onChange={(e) => setScratchpad(e.target.value)}
              placeholder="Formula, derivation, sign conventions..."
              className="w-full min-h-[120px] ui-input p-4 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 resize-y"
            />
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onFinish}
                className="min-h-[44px] ui-btn-secondary px-4 py-2 text-sm font-semibold cursor-pointer"
              >
                Exit session
              </button>
              <button
                type="button"
                onClick={onReveal}
                className="min-h-[44px] inline-flex items-center gap-2 ui-btn-primary px-5 py-2.5 text-sm font-bold cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                Reveal &amp; check
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {scratchpad.trim() && (
              <div>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Your recall attempt
                </p>
                <div className="rounded-xl liquid-glass-inset p-3.5 text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                  {scratchpad}
                </div>
              </div>
            )}

            <div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Formula / core notes
              </p>
              <div className="rounded-xl liquid-glass-inset p-4 font-mono text-sm text-slate-900 dark:text-slate-100 leading-relaxed overflow-x-auto">
                {currentConcept.f ? (
                  <MathText text={currentConcept.f} mode="formula" />
                ) : (
                  '—'
                )}
              </div>
            </div>

            {currentConcept.diagram && (
              <ConceptDiagram
                diagram={currentConcept.diagram}
                conceptTitle={currentConcept.t}
                isDark={isDark}
                canEdit={canEditDiagrams && Boolean(onUpdateConceptDiagram)}
                onEdit={() => setEditingDiagram(true)}
                onResize={
                  onUpdateConceptDiagram
                    ? (serialized) => onUpdateConceptDiagram(currentConcept.id, serialized)
                    : undefined
                }
              />
            )}

            <div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Why it works
              </p>
              <div className="rounded-xl liquid-glass-inset p-4 text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                {currentConcept.h ? (
                  <MathText text={currentConcept.h} mode="prose" />
                ) : (
                  '—'
                )}
              </div>
            </div>

            <ConceptImages
              images={currentConcept.imgs}
              conceptTitle={currentConcept.t}
            />

            <div className="pt-2">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-3">
                How did your recall compare?
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  data-tone="rose"
                  onClick={() => handleGrade(0)}
                  className="min-h-[56px] ui-grade-card px-4 py-3 text-left cursor-pointer"
                >
                  <div className="text-sm font-bold">
                    Forgot
                  </div>
                  <div className="text-xs opacity-80 mt-0.5">
                    Restart · tomorrow
                  </div>
                </button>
                <button
                  type="button"
                  data-tone="amber"
                  onClick={() => handleGrade(1)}
                  className="min-h-[56px] ui-grade-card px-4 py-3 text-left cursor-pointer"
                >
                  <div className="text-sm font-bold">
                    Shaky
                  </div>
                  <div className="text-xs opacity-80 mt-0.5">
                    Again tomorrow
                  </div>
                </button>
                <button
                  type="button"
                  data-tone="emerald"
                  onClick={() => handleGrade(2)}
                  className="min-h-[56px] ui-grade-card px-4 py-3 text-left cursor-pointer"
                >
                  <div className="text-sm font-bold">
                    Nailed it
                  </div>
                  <div className="text-xs opacity-80 mt-0.5">
                    {currentConcept.k >= 3 ? 'Move to Completed tab' : `Next in ${nextGap} days`}
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {editingDiagram && onUpdateConceptDiagram && (
        <DiagramEditorModal
          initialDiagram={currentConcept.diagram}
          conceptTitle={currentConcept.t}
          isDark={isDark}
          onSave={(serialized) => {
            onUpdateConceptDiagram(currentConcept.id, serialized);
            setEditingDiagram(false);
          }}
          onClose={() => setEditingDiagram(false)}
          onToast={onToast || (() => {})}
        />
      )}
    </div>
  );
}
