import { useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  PenTool,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type { Concept, StreamId, Subject } from '../types';
import {
  STAGE_NAMES,
  conceptRetention,
  retentionColor,
  retentionStateText,
} from '../utils/scheduler';
import { getEffectiveSubjects, getStreamConfig } from '../utils/streams';
import { ConceptImages } from './ConceptImages';
import { ConceptDiagram } from './ConceptDiagram';
import { DiagramEditorModal } from './DiagramEditorModal';
import { MathText } from './MathText';

export type VaultTab = 'active' | 'completed';

const MASTERY_WIDTH_CLASS = ['w-0', 'w-1/4', 'w-1/2', 'w-3/4', 'w-full'] as const;
const MILESTONE_LABELS = ['Day 1', 'Day 3', 'Day 7', 'Day 21'] as const;

interface VaultViewProps {
  concepts: Concept[];
  stream: StreamId;
  isDark?: boolean;
  canEditDiagrams?: boolean;
  activeTab: VaultTab;
  onTabChange: (tab: VaultTab) => void;
  onDeleteConcept: (id: string) => void;
  onRestartConcept: (id: string) => void;
  onUpdateConceptDiagram?: (id: string, diagram: string) => void;
  onExportConceptCalendar: (id: string) => void;
  onOpenCapture: () => void;
  onToast?: (msg: string) => void;
}

export function VaultView({
  concepts,
  stream,
  isDark = false,
  canEditDiagrams = false,
  activeTab,
  onTabChange,
  onDeleteConcept,
  onRestartConcept,
  onUpdateConceptDiagram,
  onExportConceptCalendar,
  onOpenCapture,
  onToast,
}: VaultViewProps) {
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<Subject | 'ALL'>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingDiagramConceptId, setEditingDiagramConceptId] = useState<string | null>(null);

  const streamConfig = getStreamConfig(stream);
  const visibleSubjects = getEffectiveSubjects(
    stream,
    concepts.map((c) => c.sub),
  );
  const effectiveSubjectFilter =
    subjectFilter === 'ALL' || visibleSubjects.includes(subjectFilter)
      ? subjectFilter
      : 'ALL';

  const activeConcepts = concepts.filter((c) => c.k < 4);
  const completedConcepts = concepts.filter((c) => c.k >= 4);
  const tabPool = activeTab === 'completed' ? completedConcepts : activeConcepts;

  const q = query.trim().toLowerCase();
  const filtered = tabPool.filter((c) => {
    const matchesSubject = effectiveSubjectFilter === 'ALL' || c.sub === effectiveSubjectFilter;
    const matchesQuery =
      !q || `${c.t} ${c.ch} ${c.f} ${c.h}`.toLowerCase().includes(q);
    return matchesSubject && matchesQuery;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            Concept Vault
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 tabular-nums">
            {activeConcepts.length} active in 1-3-7-21 · {completedConcepts.length} completed
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCapture}
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 ui-btn-primary px-4 py-2 text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Capture concept
        </button>
      </div>

      {/* Active vs Completed Tabs */}
      <div
        className="inline-flex items-center gap-1 p-1 ui-segmented"
        role="tablist"
        aria-label="Concept Vault status tabs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'active'}
          data-active={activeTab === 'active'}
          onClick={() => {
            onTabChange('active');
            setConfirmDeleteId(null);
          }}
          className="min-h-[40px] px-4 py-2 text-xs sm:text-sm ui-segment whitespace-nowrap shrink-0 tabular-nums cursor-pointer"
        >
          In progress ({activeConcepts.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'completed'}
          data-active={activeTab === 'completed'}
          data-tone="emerald"
          onClick={() => {
            onTabChange('completed');
            setConfirmDeleteId(null);
          }}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm ui-segment whitespace-nowrap shrink-0 tabular-nums cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          Completed ({completedConcepts.length})
        </button>
      </div>

      {/* Search & Subject Filter */}
      <div className="flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              activeTab === 'completed'
                ? 'Search completed concepts, chapters, or formulas...'
                : 'Search active concepts, chapters, or formulas...'
            }
            aria-label="Search concepts"
            className="w-full min-h-[44px] ui-input pl-10 pr-4 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400"
          />
        </div>

        <div
          className="flex items-center gap-1 p-1 ui-segmented overflow-x-auto"
          role="tablist"
          aria-label="Filter by subject"
        >
          <button
            type="button"
            data-active={effectiveSubjectFilter === 'ALL'}
            onClick={() => setSubjectFilter('ALL')}
            className="min-h-[36px] px-3 py-1.5 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
          >
            All
          </button>
          {visibleSubjects.map((sub) => (
            <button
              key={sub}
              type="button"
              data-active={effectiveSubjectFilter === sub}
              onClick={() => setSubjectFilter(sub)}
              className="min-h-[36px] px-3 py-1.5 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
            >
              {sub}
            </button>
          ))}
        </div>
      </div>

      {/* Concept List */}
      {filtered.length === 0 ? (
        <div className="liquid-glass p-8 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
            {activeTab === 'completed'
              ? completedConcepts.length === 0
                ? 'No concepts have finished the 1-3-7-21 cycle yet. Completed concepts are archived safely here—never auto-deleted—so you can review or delete them anytime.'
                : 'No completed concepts match your current search or subject filter.'
              : activeConcepts.length === 0
                ? 'No active concepts in progress right now. Tap Capture concept after your next lecture.'
                : 'No active concepts match your current search or subject filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {filtered.map((c) => {
            const isCompleted = c.k >= 4;
            const p = conceptRetention(c);
            const clr = retentionColor(p, isDark);
            const isOpen = expandedId === c.id;
            const isConfirming = confirmDeleteId === c.id;

            return (
              <div
                key={c.id}
                className={`liquid-glass p-5 transition-all ${
                  isCompleted ? 'ring-1 ring-emerald-600/25 dark:ring-emerald-400/30' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : c.id)}
                  aria-expanded={isOpen}
                  className="w-full text-left flex items-start justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                      {isCompleted ? (
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          Completed 1-3-7-21
                        </span>
                      ) : (
                        <span className="font-bold" style={{ color: clr }}>
                          {p}% · {retentionStateText(p)}
                        </span>
                      )}
                      <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                      <span className="font-semibold ui-accent-text">{c.sub}</span>
                      <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                      <span>{c.ch}</span>
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-slate-900 dark:text-white leading-snug">
                      {c.t}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      {isCompleted
                        ? `Finished${c.doneAt ? ` ${c.doneAt}` : c.lr ? ` ${c.lr}` : ''} · Retained ${p}%`
                        : `Stage: ${STAGE_NAMES[c.k]}${c.due ? ` · Next due ${c.due}` : ''}`}
                      {c.rc > 0 ? ` · Forgot ×${c.rc}` : ''}
                      {c.diagram ? ' · diagram' : ''}
                      {c.imgs?.length
                        ? ` · ${c.imgs.length} image${c.imgs.length === 1 ? '' : 's'}`
                        : ''}
                    </p>
                  </div>
                  <ChevronDown
                    className={`w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0 mt-1 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-slate-900 dark:text-white' : ''
                    }`}
                  />
                </button>

                {/* 1-3-7-21 Mastery Progress Bar */}
                {(() => {
                  const completedStages = Math.min(4, Math.max(0, c.k));
                  const masteryPct = completedStages * 25;
                  const remaining = 4 - completedStages;
                  return (
                    <div className="mt-4 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                        <span className="font-semibold text-slate-600 dark:text-slate-300">
                          1-3-7-21 mastery ·{' '}
                          <span
                            className={
                              isCompleted
                                ? 'text-emerald-700 dark:text-emerald-300 font-bold'
                                : 'text-slate-900 dark:text-white font-bold'
                            }
                          >
                            {completedStages}/4 stages
                          </span>
                        </span>
                        <span
                          className={`font-bold ${
                            isCompleted
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'ui-accent-text'
                          }`}
                        >
                          {masteryPct}%{' '}
                          <span className="font-medium text-slate-600 dark:text-slate-300">
                            {isCompleted
                              ? '· Mastered'
                              : `· ${remaining} left`}
                          </span>
                        </span>
                      </div>

                      <div
                        role="progressbar"
                        aria-label={`1-3-7-21 mastery progress for ${c.t}`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={masteryPct}
                        className="relative h-2 w-full ui-progress-track"
                      >
                        <div
                          data-complete={isCompleted}
                          className={`h-full ui-progress-fill ${MASTERY_WIDTH_CLASS[completedStages]}`}
                        />
                        {/* Subtle stage divider ticks at 25%, 50%, 75% */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 grid grid-cols-4"
                        >
                          <div className="border-r border-white/80 dark:border-slate-900/80" />
                          <div className="border-r border-white/80 dark:border-slate-900/80" />
                          <div className="border-r border-white/80 dark:border-slate-900/80" />
                          <div />
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-1 text-[11px] tabular-nums">
                        {MILESTONE_LABELS.map((label, step) => {
                          const done = completedStages > step;
                          const current = !isCompleted && completedStages === step;
                          return (
                            <div
                              key={label}
                              className={`flex items-center justify-center gap-1 whitespace-nowrap ${
                                done
                                  ? 'text-emerald-700 dark:text-emerald-300 font-bold'
                                  : current
                                    ? 'ui-accent-text font-bold'
                                    : 'text-slate-500 dark:text-slate-400 font-medium'
                              }`}
                            >
                              {done && <Check className="w-3 h-3 shrink-0" />}
                              <span>{label}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Quick delete control visible directly on Completed cards */}
                {isCompleted && !isOpen && (
                  <div className="mt-4 pt-3 border-t border-slate-900/10 dark:border-white/12 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedId(c.id)}
                      className="min-h-[36px] text-xs font-bold ui-accent-text hover:opacity-80 transition-opacity cursor-pointer"
                    >
                      View notes
                    </button>

                    {!isConfirming ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(c.id)}
                        className="min-h-[36px] inline-flex items-center gap-1.5 ui-btn-danger px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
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
                            onDeleteConcept(c.id);
                          }}
                          className="min-h-[36px] ui-btn-danger-solid px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                        >
                          Confirm delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[36px] ui-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {isOpen && (
                  <div className="mt-4 pt-4 border-t border-slate-900/10 dark:border-white/12 space-y-3">
                    {c.f && (
                      <div>
                        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          {streamConfig.formulaLabel}
                        </p>
                        <div className="rounded-xl liquid-glass-inset p-3 font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 leading-relaxed overflow-x-auto">
                          <MathText text={c.f} mode="formula" />
                        </div>
                      </div>
                    )}
                    {c.diagram ? (
                      <ConceptDiagram
                        diagram={c.diagram}
                        conceptTitle={c.t}
                        isDark={isDark}
                        canEdit={canEditDiagrams && Boolean(onUpdateConceptDiagram)}
                        onEdit={() => setEditingDiagramConceptId(c.id)}
                        onResize={
                          onUpdateConceptDiagram
                            ? (serialized) => onUpdateConceptDiagram(c.id, serialized)
                            : undefined
                        }
                      />
                    ) : (
                      canEditDiagrams && onUpdateConceptDiagram && (
                        <button
                          type="button"
                          onClick={() => setEditingDiagramConceptId(c.id)}
                          className="w-full min-h-[44px] rounded-xl border border-dashed border-slate-900/20 bg-white/40 hover:border-indigo-500/60 hover:bg-white/70 dark:border-white/20 dark:bg-white/6 dark:hover:border-indigo-400/60 dark:hover:bg-white/10 px-3 py-2 flex items-center justify-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white transition-colors cursor-pointer"
                        >
                          <PenTool className="w-3.5 h-3.5 ui-accent-text" />
                          Add JEE diagram
                        </button>
                      )
                    )}
                    {c.h && (
                      <div>
                        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          {streamConfig.hintLabel}
                        </p>
                        <div className="rounded-xl liquid-glass-inset p-3 text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                          <MathText text={c.h} mode="prose" />
                        </div>
                      </div>
                    )}
                    <ConceptImages images={c.imgs} conceptTitle={c.t} />

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {!isCompleted ? (
                        <button
                          type="button"
                          onClick={() => onExportConceptCalendar(c.id)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 ui-btn-tonal px-4 py-2 text-xs font-semibold cursor-pointer"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          Add to Google Calendar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onRestartConcept(c.id)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 ui-btn-tonal px-4 py-2 text-xs font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Restart 1-3-7-21
                        </button>
                      )}

                      {!isConfirming ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(c.id)}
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
                              onDeleteConcept(c.id);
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
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {editingDiagramConceptId && (() => {
        const target = concepts.find((c) => c.id === editingDiagramConceptId);
        if (!target || !onUpdateConceptDiagram) return null;
        return (
          <DiagramEditorModal
            initialDiagram={target.diagram}
            conceptTitle={target.t}
            isDark={isDark}
            onSave={(serialized) => {
              onUpdateConceptDiagram(target.id, serialized);
              setEditingDiagramConceptId(null);
            }}
            onClose={() => setEditingDiagramConceptId(null)}
            onToast={onToast || (() => {})}
          />
        );
      })()}
    </div>
  );
}
