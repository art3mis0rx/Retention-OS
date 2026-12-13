import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Layers, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { Mistake, Severity, TrapPrefill } from '../types';
import { MathText } from './MathText';

interface MistakesViewProps {
  mistakes: Mistake[];
  onOpenTrapModal: (prefill?: TrapPrefill) => void;
  onStartTrapFlashcards: () => void;
  onCycleSeverity: (id: string) => void;
  onDeleteMistake: (id: string) => void;
}

const SEVERITY_LABEL: Record<Severity, { text: string; colorClass: string }> = {
  HIGH: { text: 'High risk', colorClass: 'text-rose-700 dark:text-rose-300' },
  MED: { text: 'Medium risk', colorClass: 'text-amber-700 dark:text-amber-300' },
  FIXED: { text: 'Fixed', colorClass: 'text-emerald-700 dark:text-emerald-300' },
};

export function MistakesView({
  mistakes,
  onOpenTrapModal,
  onStartTrapFlashcards,
  onCycleSeverity,
  onDeleteMistake,
}: MistakesViewProps) {
  const [filter, setFilter] = useState<Severity | 'ALL'>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const highCount = mistakes.filter((m) => m.sev === 'HIGH').length;
  const filtered = mistakes.filter((m) => filter === 'ALL' || m.sev === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            Trap Diary
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 tabular-nums">
            {mistakes.length} trap{mistakes.length === 1 ? '' : 's'} logged · {highCount} high risk
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onStartTrapFlashcards}
            className="min-h-[44px] inline-flex items-center gap-1.5 ui-btn-tonal px-4 py-2 text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <Layers className="w-4 h-4" />
            Flashcard review
          </button>
          <button
            type="button"
            onClick={() => onOpenTrapModal()}
            className="min-h-[44px] inline-flex items-center gap-1.5 ui-btn-amber px-4 py-2 text-sm font-bold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Log trap
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="inline-flex items-center gap-1 p-1 ui-segmented">
        {(['ALL', 'HIGH', 'MED', 'FIXED'] as const).map((sev) => (
          <button
            key={sev}
            type="button"
            data-active={filter === sev}
            onClick={() => setFilter(sev)}
            className="min-h-[36px] px-3.5 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
          >
            {sev === 'ALL' ? 'All traps' : SEVERITY_LABEL[sev].text}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="liquid-glass p-8 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {mistakes.length === 0
              ? 'No traps logged yet. Every wrong mock answer you record becomes a mark saved on exam day.'
              : 'No traps match this risk filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {filtered.map((m) => {
            const sevMeta = SEVERITY_LABEL[m.sev];
            const isConfirming = confirmDeleteId === m.id;

            return (
              <article
                key={m.id}
                className={`liquid-glass p-5 space-y-3.5 ${
                  m.sev === 'HIGH'
                    ? 'ring-1 ring-rose-600/20 dark:ring-rose-400/30'
                    : m.sev === 'FIXED'
                      ? 'ring-1 ring-emerald-600/20 dark:ring-emerald-400/30'
                      : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="ui-accent-text font-semibold">{m.sub}</span>
                    <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                    <span>{m.ch}</span>
                    <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                    <span>{m.cat}</span>
                  </div>
                  <span className={`inline-flex items-center gap-1 font-bold ${sevMeta.colorClass}`}>
                    {m.sev === 'FIXED' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {sevMeta.text}
                  </span>
                </div>

                {m.cn && (
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {m.cn}
                  </h3>
                )}

                <div className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  <MathText text={m.what} mode="prose" />
                </div>

                {m.rule && (
                  <div className="rounded-xl border border-emerald-600/25 bg-emerald-500/10 px-3.5 py-2.5 text-sm font-medium text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-500/18 dark:text-emerald-100 leading-relaxed">
                    <span className="font-bold text-emerald-800 dark:text-emerald-200">
                      Golden rule:{' '}
                    </span>
                    <MathText text={m.rule} mode="prose" className="inline" />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onCycleSeverity(m.id)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 ui-btn-secondary px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Change risk
                  </button>

                  {!isConfirming ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(m.id)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 ui-btn-danger px-4 py-2 text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          onDeleteMistake(m.id);
                        }}
                        className="min-h-[40px] ui-btn-danger-solid px-4 py-2 text-xs font-bold cursor-pointer"
                      >
                        Confirm delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[40px] ui-btn-secondary px-3.5 py-2 text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
