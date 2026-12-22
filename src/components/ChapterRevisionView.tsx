import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Eye,
  EyeOff,
  Layers,
  PenTool,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
  TriangleAlert,
} from 'lucide-react';
import type {
  Concept,
  Mistake,
  Severity,
  StreamId,
  Subject,
  TrapPrefill,
} from '../types';
import {
  STAGE_NAMES,
  conceptRetention,
  retentionColor,
  shuffleArray,
} from '../utils/scheduler';
import { getEffectiveSubjects, getStreamConfig } from '../utils/streams';
import { ConceptDiagram } from './ConceptDiagram';
import { ConceptImages } from './ConceptImages';
import { DiagramEditorModal } from './DiagramEditorModal';
import { MathText } from './MathText';

interface ChapterRevisionViewProps {
  concepts: Concept[];
  mistakes: Mistake[];
  stream: StreamId;
  isDark?: boolean;
  canEditDiagrams?: boolean;
  onUpdateConceptDiagram?: (id: string, diagram: string) => void;
  onRestartConcept: (id: string) => void;
  onCycleSeverity: (id: string) => void;
  onOpenCaptureForChapter: (sub: Subject, ch: string) => void;
  onOpenTrapForChapter: (prefill: TrapPrefill) => void;
  onToast: (msg: string) => void;
}

interface ChapterGroup {
  key: string;
  sub: Subject;
  ch: string;
  concepts: Concept[];
  mistakes: Mistake[];
  avgRetention: number | null;
  masteredCount: number;
  unresolvedTraps: number;
  highTraps: number;
  forgotTotal: number;
  mediaCount: number;
  needsAttention: boolean;
}

type ChapterSort = 'weakest' | 'items' | 'alpha';
type SheetMode = 'sheet' | 'recall';
type RecallFilter = 'all' | 'concepts' | 'traps';
type RecallItem = { kind: 'c'; data: Concept } | { kind: 'm'; data: Mistake };

const SEVERITY_STYLES: Record<Severity, string> = {
  HIGH: 'bg-rose-500/12 text-rose-700 border-rose-500/35 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-400/35',
  MED: 'bg-amber-500/12 text-amber-800 border-amber-500/35 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-400/35',
  FIXED: 'bg-emerald-500/12 text-emerald-700 border-emerald-500/35 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-400/35',
};

function makeChapterKey(sub: Subject, ch: string): string {
  const normalized = (ch || 'General').trim() || 'General';
  return `${sub}::${normalized.toLowerCase()}`;
}

export function ChapterRevisionView({
  concepts,
  mistakes,
  stream,
  isDark = false,
  canEditDiagrams = false,
  onUpdateConceptDiagram,
  onRestartConcept,
  onCycleSeverity,
  onOpenCaptureForChapter,
  onOpenTrapForChapter,
  onToast,
}: ChapterRevisionViewProps) {
  const streamConfig = getStreamConfig(stream);
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<Subject | 'ALL'>('ALL');
  const [sortBy, setSortBy] = useState<ChapterSort>('weakest');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [sheetMode, setSheetMode] = useState<SheetMode>('sheet');

  // Self-test hiding controls for Formula Sheet mode
  const [hideAllAnswers, setHideAllAnswers] = useState(false);
  const [peekedIds, setPeekedIds] = useState<Set<string>>(() => new Set());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [editingDiagramConceptId, setEditingDiagramConceptId] = useState<string | null>(null);

  // Chapter-scoped Recall Cards state (non-destructive cram mode)
  const [recallFilter, setRecallFilter] = useState<RecallFilter>('all');
  const [deck, setDeck] = useState<RecallItem[]>([]);
  const [deckIndex, setDeckIndex] = useState(0);
  const [deckRevealed, setDeckRevealed] = useState(false);
  const [deckScratch, setDeckScratch] = useState('');
  const [gotCount, setGotCount] = useState(0);
  const [missedItems, setMissedItems] = useState<RecallItem[]>([]);

  const visibleSubjects = useMemo(
    () =>
      getEffectiveSubjects(stream, [
        ...concepts.map((c) => c.sub),
        ...mistakes.map((m) => m.sub),
      ]),
    [stream, concepts, mistakes],
  );

  const effectiveSubjectFilter =
    subjectFilter === 'ALL' || visibleSubjects.includes(subjectFilter)
      ? subjectFilter
      : 'ALL';

  const chapters = useMemo<ChapterGroup[]>(() => {
    const map = new Map<string, { sub: Subject; ch: string; concepts: Concept[]; mistakes: Mistake[] }>();

    for (const c of concepts) {
      const chName = (c.ch || 'General').trim() || 'General';
      const key = makeChapterKey(c.sub, chName);
      let entry = map.get(key);
      if (!entry) {
        entry = { sub: c.sub, ch: chName, concepts: [], mistakes: [] };
        map.set(key, entry);
      }
      entry.concepts.push(c);
    }

    for (const m of mistakes) {
      const chName = (m.ch || 'General').trim() || 'General';
      const key = makeChapterKey(m.sub, chName);
      let entry = map.get(key);
      if (!entry) {
        entry = { sub: m.sub, ch: chName, concepts: [], mistakes: [] };
        map.set(key, entry);
      }
      entry.mistakes.push(m);
    }

    return Array.from(map.entries()).map(([key, entry]) => {
      const retentions = entry.concepts.map((c) => conceptRetention(c));
      const avgRetention =
        retentions.length > 0
          ? Math.round(retentions.reduce((acc, v) => acc + v, 0) / retentions.length)
          : null;
      const masteredCount = entry.concepts.filter((c) => c.k >= 4).length;
      const unresolvedTraps = entry.mistakes.filter((m) => m.sev !== 'FIXED').length;
      const highTraps = entry.mistakes.filter((m) => m.sev === 'HIGH').length;
      const forgotTotal = entry.concepts.reduce((acc, c) => acc + (c.rc || 0), 0);
      const mediaCount = entry.concepts.reduce(
        (acc, c) => acc + (c.diagram ? 1 : 0) + (c.imgs?.length || 0),
        0,
      );
      const needsAttention = (avgRetention !== null && avgRetention < 60) || highTraps > 0;

      return {
        key,
        sub: entry.sub,
        ch: entry.ch,
        concepts: entry.concepts,
        mistakes: entry.mistakes,
        avgRetention,
        masteredCount,
        unresolvedTraps,
        highTraps,
        forgotTotal,
        mediaCount,
        needsAttention,
      };
    });
  }, [concepts, mistakes]);

  const filteredChapters = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = chapters.filter((grp) => {
      const matchesSub = effectiveSubjectFilter === 'ALL' || grp.sub === effectiveSubjectFilter;
      if (!matchesSub) return false;
      if (!q) return true;
      if (`${grp.sub} ${grp.ch}`.toLowerCase().includes(q)) return true;
      if (grp.concepts.some((c) => `${c.t} ${c.f} ${c.h}`.toLowerCase().includes(q))) return true;
      if (grp.mistakes.some((m) => `${m.cn} ${m.what} ${m.rule}`.toLowerCase().includes(q))) return true;
      return false;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'alpha') {
        const subCmp = a.sub.localeCompare(b.sub);
        return subCmp !== 0 ? subCmp : a.ch.localeCompare(b.ch);
      }
      if (sortBy === 'items') {
        const countDiff =
          b.concepts.length + b.mistakes.length - (a.concepts.length + a.mistakes.length);
        return countDiff !== 0 ? countDiff : a.ch.localeCompare(b.ch);
      }
      // weakest first: high traps > low retention > forgotten count > alphabetical
      const riskA =
        (a.avgRetention ?? 55) - a.highTraps * 18 - a.unresolvedTraps * 5 - Math.min(20, a.forgotTotal * 3);
      const riskB =
        (b.avgRetention ?? 55) - b.highTraps * 18 - b.unresolvedTraps * 5 - Math.min(20, b.forgotTotal * 3);
      if (riskA !== riskB) return riskA - riskB;
      return a.ch.localeCompare(b.ch);
    });
  }, [chapters, query, effectiveSubjectFilter, sortBy]);

  const totalUnresolvedTraps = useMemo(
    () => mistakes.filter((m) => m.sev !== 'FIXED').length,
    [mistakes],
  );
  const weakChapterCount = useMemo(
    () => chapters.filter((grp) => grp.needsAttention).length,
    [chapters],
  );

  const activeChapter = selectedKey
    ? chapters.find((grp) => grp.key === selectedKey) || null
    : null;

  const buildRecallDeck = (grp: ChapterGroup, filter: RecallFilter): RecallItem[] => {
    const cItems: RecallItem[] =
      filter === 'traps' ? [] : grp.concepts.map((data) => ({ kind: 'c', data }));
    const mItems: RecallItem[] =
      filter === 'concepts' ? [] : grp.mistakes.map((data) => ({ kind: 'm', data }));
    return shuffleArray([...cItems, ...mItems]);
  };

  const openChapter = (grp: ChapterGroup, mode: SheetMode) => {
    setSelectedKey(grp.key);
    setSheetMode(mode);
    setHideAllAnswers(false);
    setPeekedIds(new Set());
    if (mode === 'recall') {
      const nextFilter: RecallFilter =
        grp.concepts.length > 0 && grp.mistakes.length > 0
          ? 'all'
          : grp.concepts.length > 0
            ? 'concepts'
            : 'traps';
      setRecallFilter(nextFilter);
      setDeck(buildRecallDeck(grp, nextFilter));
      setDeckIndex(0);
      setDeckRevealed(false);
      setDeckScratch('');
      setGotCount(0);
      setMissedItems([]);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startRecallWithFilter = (grp: ChapterGroup, filter: RecallFilter) => {
    setRecallFilter(filter);
    setDeck(buildRecallDeck(grp, filter));
    setDeckIndex(0);
    setDeckRevealed(false);
    setDeckScratch('');
    setGotCount(0);
    setMissedItems([]);
    setSheetMode('recall');
  };

  const retryMissedDeck = () => {
    setDeck(shuffleArray(missedItems));
    setDeckIndex(0);
    setDeckRevealed(false);
    setDeckScratch('');
    setGotCount(0);
    setMissedItems([]);
  };

  const togglePeek = (id: string) => {
    setPeekedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopyChapterSheet = async (grp: ChapterGroup) => {
    const lines: string[] = [`# ${grp.sub} — ${grp.ch}`, ''];
    if (grp.concepts.length > 0) {
      lines.push('## Key Concepts & Formulas');
      grp.concepts.forEach((c, i) => {
        lines.push(`${i + 1}. ${c.t} [${STAGE_NAMES[c.k]}]`);
        if (c.f) lines.push(`   Formula: ${c.f}`);
        if (c.h) lines.push(`   Note: ${c.h}`);
      });
      lines.push('');
    }
    if (grp.mistakes.length > 0) {
      lines.push('## Traps & Common Mistakes');
      grp.mistakes.forEach((m, i) => {
        lines.push(`${i + 1}. [${m.sev}] ${m.cat}${m.cn ? ` (${m.cn})` : ''}`);
        if (m.what) lines.push(`   Trap: ${m.what}`);
        if (m.rule) lines.push(`   Golden rule: ${m.rule}`);
      });
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedKey(grp.key);
      onToast(`Copied ${grp.ch} revision sheet`);
      window.setTimeout(() => setCopiedKey((k) => (k === grp.key ? null : k)), 2000);
    } catch {
      onToast('Could not copy automatically on this browser');
    }
  };

  // =====================================================================
  // DETAIL VIEW — Focused Chapter Sheet & Chapter-Only Flashcard Recall
  // =====================================================================
  if (activeChapter) {
    const totalItems = activeChapter.concepts.length + activeChapter.mistakes.length;
    const isRecallDone = sheetMode === 'recall' && deckIndex >= deck.length;
    const currentItem = sheetMode === 'recall' && !isRecallDone ? deck[deckIndex] : null;
    const deckProgressPct =
      deck.length > 0 ? Math.round((deckIndex / deck.length) * 100) : 0;

    return (
      <div className="space-y-6 pb-8">
        {/* Top Header */}
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setSelectedKey(null)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            All chapters
          </button>

          <div className="liquid-glass p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="ui-accent-text font-bold">{activeChapter.sub}</span>
                {activeChapter.avgRetention !== null && (
                  <>
                    <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                    <span
                      className="font-bold tabular-nums"
                      style={{ color: retentionColor(activeChapter.avgRetention, isDark) }}
                    >
                      {activeChapter.avgRetention}% avg retention
                    </span>
                  </>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-tight break-words">
                {activeChapter.ch}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                {activeChapter.concepts.length} concept{activeChapter.concepts.length === 1 ? '' : 's'}
                {activeChapter.concepts.length > 0
                  ? ` (${activeChapter.masteredCount} mastered)`
                  : ''}
                {' · '}
                {activeChapter.mistakes.length} trap{activeChapter.mistakes.length === 1 ? '' : 's'}
                {activeChapter.unresolvedTraps > 0
                  ? ` (${activeChapter.unresolvedTraps} active)`
                  : ''}
              </p>
            </div>

            {/* Mode Switch */}
            <div
              className="inline-flex items-center gap-1 p-1 ui-segmented shrink-0 w-fit"
              role="tablist"
              aria-label="Chapter revision mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={sheetMode === 'sheet'}
                data-active={sheetMode === 'sheet'}
                onClick={() => setSheetMode('sheet')}
                className="min-h-[38px] px-4 py-1.5 text-xs sm:text-sm ui-segment whitespace-nowrap cursor-pointer"
              >
                Revision Sheet
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sheetMode === 'recall'}
                data-active={sheetMode === 'recall'}
                onClick={() => {
                  if (sheetMode !== 'recall') {
                    startRecallWithFilter(activeChapter, recallFilter);
                  }
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm ui-segment whitespace-nowrap tabular-nums cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5 shrink-0" />
                Recall Cards ({totalItems})
              </button>
            </div>
          </div>
        </div>

        {/* Mode 1: Exam-Eve Revision Sheet */}
        {sheetMode === 'sheet' && (
          <div className="space-y-6">
            {/* Sheet Action Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setHideAllAnswers((h) => !h);
                    setPeekedIds(new Set());
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 ui-btn-secondary px-3.5 py-2 text-xs font-bold cursor-pointer"
                >
                  {hideAllAnswers ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  {hideAllAnswers ? 'Show all answers' : 'Hide formulas to self-test'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyChapterSheet(activeChapter)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 ui-btn-secondary px-3.5 py-2 text-xs font-semibold cursor-pointer"
                >
                  {copiedKey === activeChapter.key ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />
                  ) : (
                    <ClipboardCopy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === activeChapter.key ? 'Copied!' : 'Copy sheet'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenCaptureForChapter(activeChapter.sub, activeChapter.ch)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 ui-btn-primary px-3.5 py-2 text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add concept
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenTrapForChapter({
                      sub: activeChapter.sub,
                      ch: activeChapter.ch,
                      cat: streamConfig.mistakeCategories[0] || 'Formula forgotten',
                    })
                  }
                  className="min-h-[40px] inline-flex items-center gap-1.5 ui-btn-tonal px-3.5 py-2 text-xs font-semibold cursor-pointer"
                >
                  <TriangleAlert className="w-3.5 h-3.5" />
                  Log trap
                </button>
              </div>
            </div>

            {/* Chapter Concepts */}
            {activeChapter.concepts.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Concepts &amp; Formulas ({activeChapter.concepts.length})
                </h2>
                <div className="space-y-4">
                  {activeChapter.concepts.map((c, idx) => {
                    const ret = conceptRetention(c);
                    const isCompleted = c.k >= 4;
                    const hidden = hideAllAnswers && !peekedIds.has(c.id);

                    return (
                      <article
                        key={c.id}
                        className={`liquid-glass p-5 space-y-3.5 ${
                          isCompleted ? 'ring-1 ring-emerald-600/20 dark:ring-emerald-400/25' : ''
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
                              <span className="font-mono text-slate-500 dark:text-slate-400">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <span
                                className="font-bold"
                                style={{ color: retentionColor(ret, isDark) }}
                              >
                                {ret}%
                              </span>
                              <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                              <span
                                className={
                                  isCompleted
                                    ? 'inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-bold'
                                    : 'text-slate-600 dark:text-slate-300'
                                }
                              >
                                {isCompleted && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                                {STAGE_NAMES[c.k]}
                              </span>
                              {c.rc > 0 && (
                                <>
                                  <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                                  <span className="text-rose-700 dark:text-rose-300 font-bold">
                                    Forgot ×{c.rc}
                                  </span>
                                </>
                              )}
                            </div>
                            <h3 className="mt-1 text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                              {c.t}
                            </h3>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {hideAllAnswers && (
                              <button
                                type="button"
                                onClick={() => togglePeek(c.id)}
                                className="min-h-[34px] inline-flex items-center gap-1 ui-btn-tonal px-3 py-1.5 text-xs font-bold cursor-pointer"
                              >
                                {hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                                {hidden ? 'Reveal' : 'Hide'}
                              </button>
                            )}
                            {isCompleted && (
                              <button
                                type="button"
                                onClick={() => onRestartConcept(c.id)}
                                className="min-h-[34px] inline-flex items-center gap-1 ui-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
                                title="Put this concept back into 1-3-7-21 schedule"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Re-queue
                              </button>
                            )}
                          </div>
                        </div>

                        {hidden ? (
                          <button
                            type="button"
                            onClick={() => togglePeek(c.id)}
                            className="w-full min-h-[56px] rounded-xl border border-dashed border-slate-900/20 dark:border-white/20 bg-slate-900/[0.03] dark:bg-white/[0.04] hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] px-4 py-3 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                          >
                            <Eye className="w-4 h-4 ui-accent-text" />
                            Formula &amp; notes hidden — recall from memory, then tap to reveal
                          </button>
                        ) : (
                          <div className="space-y-3">
                            {c.f && (
                              <div className="rounded-xl liquid-glass-inset p-3.5 font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 leading-relaxed overflow-x-auto">
                                <MathText text={c.f} mode="formula" />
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
                              canEditDiagrams &&
                              onUpdateConceptDiagram && (
                                <button
                                  type="button"
                                  onClick={() => setEditingDiagramConceptId(c.id)}
                                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-900/20 dark:border-white/20 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white transition-colors cursor-pointer"
                                >
                                  <PenTool className="w-3.5 h-3.5 ui-accent-text" />
                                  Add diagram
                                </button>
                              )
                            )}

                            {c.h && (
                              <div className="rounded-xl liquid-glass-inset p-3.5 text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                                <MathText text={c.h} mode="prose" />
                              </div>
                            )}

                            <ConceptImages images={c.imgs} conceptTitle={c.t} />
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Chapter Traps / Mistakes */}
            {activeChapter.mistakes.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Traps &amp; Mistakes to Avoid ({activeChapter.mistakes.length})
                </h2>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {activeChapter.mistakes.map((m) => {
                    const hidden = hideAllAnswers && !peekedIds.has(m.id);
                    return (
                      <article key={m.id} className="liquid-glass p-5 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                              {m.cat}
                            </span>
                            {m.cn && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {m.cn}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onCycleSeverity(m.id)}
                            title="Tap to change status (HIGH → MED → FIXED)"
                            className={`text-[10px] font-bold px-2.5 py-1 rounded-full border shrink-0 cursor-pointer ${SEVERITY_STYLES[m.sev]}`}
                          >
                            {m.sev}
                          </button>
                        </div>

                        {m.what && (
                          <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                            <span className="font-bold text-rose-700 dark:text-rose-300">Trap: </span>
                            <MathText text={m.what} mode="prose" />
                          </div>
                        )}

                        {hidden ? (
                          <button
                            type="button"
                            onClick={() => togglePeek(m.id)}
                            className="w-full min-h-[42px] rounded-xl border border-dashed border-slate-900/20 dark:border-white/20 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 ui-accent-text" />
                            Tap to reveal golden rule
                          </button>
                        ) : (
                          m.rule && (
                            <div className="rounded-xl liquid-glass-inset p-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
                              <span className="font-bold text-emerald-700 dark:text-emerald-300">
                                Golden rule:{' '}
                              </span>
                              <MathText text={m.rule} mode="prose" />
                            </div>
                          )
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {/* Mode 2: Chapter-Only Active Recall Deck */}
        {sheetMode === 'recall' && (
          <div className="max-w-3xl mx-auto space-y-5">
            {/* Deck Filter Switch */}
            {activeChapter.concepts.length > 0 && activeChapter.mistakes.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 ui-segmented">
                  <button
                    type="button"
                    data-active={recallFilter === 'all'}
                    onClick={() => startRecallWithFilter(activeChapter, 'all')}
                    className="min-h-[34px] px-3 py-1 text-xs ui-segment cursor-pointer"
                  >
                    All ({totalItems})
                  </button>
                  <button
                    type="button"
                    data-active={recallFilter === 'concepts'}
                    onClick={() => startRecallWithFilter(activeChapter, 'concepts')}
                    className="min-h-[34px] px-3 py-1 text-xs ui-segment cursor-pointer"
                  >
                    Concepts ({activeChapter.concepts.length})
                  </button>
                  <button
                    type="button"
                    data-active={recallFilter === 'traps'}
                    onClick={() => startRecallWithFilter(activeChapter, 'traps')}
                    className="min-h-[34px] px-3 py-1 text-xs ui-segment cursor-pointer"
                  >
                    Traps ({activeChapter.mistakes.length})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => startRecallWithFilter(activeChapter, recallFilter)}
                  className="min-h-[34px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Reshuffle
                </button>
              </div>
            )}

            {isRecallDone ? (
              <div className="liquid-glass p-8 text-center space-y-4">
                <div className="mx-auto w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-600/35 dark:bg-emerald-500/20 dark:border-emerald-400/35 flex items-center justify-center text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                    {deck.length > 0
                      ? `${gotCount} / ${deck.length} recalled (${Math.round((gotCount / deck.length) * 100)}%)`
                      : 'No cards in this filter'}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    Your 1-3-7-21 schedule stays untouched — this was a quick exam-prep pass for{' '}
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {activeChapter.ch}
                    </span>
                    .
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  {missedItems.length > 0 && (
                    <button
                      type="button"
                      onClick={retryMissedDeck}
                      className="min-h-[42px] inline-flex items-center gap-2 ui-btn-primary px-5 py-2 text-xs sm:text-sm font-bold cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Retry missed ({missedItems.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startRecallWithFilter(activeChapter, recallFilter)}
                    className="min-h-[42px] inline-flex items-center gap-2 ui-btn-secondary px-4 py-2 text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    <Shuffle className="w-4 h-4" />
                    Practice again
                  </button>
                  <button
                    type="button"
                    onClick={() => setSheetMode('sheet')}
                    className="min-h-[42px] ui-btn-tonal px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    Back to sheet
                  </button>
                </div>
              </div>
            ) : currentItem ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                  <span>
                    Card {deckIndex + 1} of {deck.length}
                  </span>
                  <span>{deckProgressPct}% done</span>
                </div>
                <div className="h-2 w-full ui-progress-track">
                  <div
                    className="h-full ui-progress-fill"
                    style={{ width: `${deckProgressPct}%` }}
                  />
                </div>

                <section className="liquid-glass p-6 sm:p-7 space-y-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <span
                      className={
                        currentItem.kind === 'm'
                          ? 'text-rose-700 dark:text-rose-300 font-bold'
                          : 'ui-accent-text font-bold'
                      }
                    >
                      {currentItem.kind === 'm' ? 'Chapter Trap' : 'Concept'}
                    </span>
                    <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                    <span className="text-slate-600 dark:text-slate-300">{activeChapter.ch}</span>
                    {currentItem.kind === 'c' && (
                      <>
                        <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {STAGE_NAMES[currentItem.data.k]}
                        </span>
                      </>
                    )}
                  </div>

                  <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-snug">
                    {currentItem.kind === 'c'
                      ? currentItem.data.t
                      : `${currentItem.data.cat}${currentItem.data.cn ? ` — ${currentItem.data.cn}` : ''}`}
                  </h2>

                  {currentItem.kind === 'm' && currentItem.data.what && (
                    <div className="rounded-xl liquid-glass-inset p-3.5 text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                      <MathText text={currentItem.data.what} mode="prose" />
                    </div>
                  )}

                  {!deckRevealed ? (
                    <div className="space-y-4">
                      <textarea
                        value={deckScratch}
                        onChange={(e) => setDeckScratch(e.target.value)}
                        placeholder={
                          currentItem.kind === 'c'
                            ? 'Write the formula, edge cases, or derivation from memory...'
                            : 'Write the golden rule to avoid this trap...'
                        }
                        className="w-full min-h-[110px] ui-input p-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 resize-y"
                      />
                      <div className="flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => setDeckRevealed(true)}
                          className="min-h-[44px] inline-flex items-center gap-2 ui-btn-primary px-5 py-2.5 text-sm font-bold cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                          Reveal &amp; check
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {deckScratch.trim() && (
                        <div>
                          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Your recall attempt
                          </p>
                          <div className="rounded-xl liquid-glass-inset p-3 text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                            {deckScratch}
                          </div>
                        </div>
                      )}

                      {currentItem.kind === 'c' ? (() => {
                        const liveConcept =
                          concepts.find((c) => c.id === currentItem.data.id) || currentItem.data;
                        return (
                        <>
                          {liveConcept.f && (
                            <div>
                              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                {streamConfig.formulaLabel}
                              </p>
                              <div className="rounded-xl liquid-glass-inset p-3.5 font-mono text-sm text-slate-900 dark:text-slate-100 overflow-x-auto">
                                <MathText text={liveConcept.f} mode="formula" />
                              </div>
                            </div>
                          )}
                          {liveConcept.diagram && (
                            <ConceptDiagram
                              diagram={liveConcept.diagram}
                              conceptTitle={liveConcept.t}
                              isDark={isDark}
                              canEdit={canEditDiagrams && Boolean(onUpdateConceptDiagram)}
                              onEdit={() => setEditingDiagramConceptId(liveConcept.id)}
                              onResize={
                                onUpdateConceptDiagram
                                  ? (serialized) => onUpdateConceptDiagram(liveConcept.id, serialized)
                                  : undefined
                              }
                            />
                          )}
                          {liveConcept.h && (
                            <div>
                              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                {streamConfig.hintLabel}
                              </p>
                              <div className="rounded-xl liquid-glass-inset p-3.5 text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                                <MathText text={liveConcept.h} mode="prose" />
                              </div>
                            </div>
                          )}
                          <ConceptImages images={liveConcept.imgs} conceptTitle={liveConcept.t} />
                        </>
                        );
                      })() : (
                        <div className="rounded-xl liquid-glass-inset p-4 text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
                          <span className="font-bold text-emerald-700 dark:text-emerald-300">
                            Golden rule:{' '}
                          </span>
                          <MathText text={currentItem.data.rule || '—'} mode="prose" />
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                        <button
                          type="button"
                          data-tone="rose"
                          onClick={() => {
                            setMissedItems((prev) => [...prev, currentItem]);
                            setDeckIndex((i) => i + 1);
                            setDeckRevealed(false);
                            setDeckScratch('');
                          }}
                          className="min-h-[52px] ui-grade-card px-4 py-3 text-left cursor-pointer"
                        >
                          <div className="text-sm font-bold">Need another look</div>
                          <div className="text-xs opacity-80 mt-0.5">Add to missed retry pile</div>
                        </button>
                        <button
                          type="button"
                          data-tone="emerald"
                          onClick={() => {
                            setGotCount((n) => n + 1);
                            setDeckIndex((i) => i + 1);
                            setDeckRevealed(false);
                            setDeckScratch('');
                          }}
                          className="min-h-[52px] ui-grade-card px-4 py-3 text-left cursor-pointer"
                        >
                          <div className="text-sm font-bold">Got it cleanly</div>
                          <div className="text-xs opacity-80 mt-0.5">Solid for exam day</div>
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            ) : null}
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
              onToast={onToast}
            />
          );
        })()}
      </div>
    );
  }

  // =====================================================================
  // DIRECTORY VIEW — All Chapters Sorted for Exam Prep
  // =====================================================================
  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <Layers className="w-6 h-6 ui-accent-text shrink-0" />
            Chapter-wise Revision
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 tabular-nums">
            {chapters.length} chapter{chapters.length === 1 ? '' : 's'} · {concepts.length} concept
            {concepts.length === 1 ? '' : 's'} · {totalUnresolvedTraps} unresolved trap
            {totalUnresolvedTraps === 1 ? '' : 's'}
            {weakChapterCount > 0 ? ` · ${weakChapterCount} need focus` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onOpenCaptureForChapter(
              effectiveSubjectFilter === 'ALL'
                ? streamConfig.subjects[0]
                : effectiveSubjectFilter,
              '',
            )
          }
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 ui-btn-primary px-4 py-2 text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add concept
        </button>
      </div>

      {/* Search + Sort + Subject Filters */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search chapter, formula, concept, or trap..."
              aria-label="Search chapters"
              className="w-full min-h-[44px] ui-input pl-10 pr-4 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400"
            />
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 ui-segmented w-fit shrink-0"
            role="tablist"
            aria-label="Sort chapters"
          >
            <button
              type="button"
              data-active={sortBy === 'weakest'}
              onClick={() => setSortBy('weakest')}
              className="min-h-[36px] px-3 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
            >
              Weakest first
            </button>
            <button
              type="button"
              data-active={sortBy === 'items'}
              onClick={() => setSortBy('items')}
              className="min-h-[36px] px-3 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
            >
              Most items
            </button>
            <button
              type="button"
              data-active={sortBy === 'alpha'}
              onClick={() => setSortBy('alpha')}
              className="min-h-[36px] px-3 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
            >
              A–Z
            </button>
          </div>
        </div>

        <div
          className="flex items-center gap-1 p-1 ui-segmented overflow-x-auto w-fit max-w-full"
          role="tablist"
          aria-label="Filter chapters by subject"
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

      {/* Chapter Cards */}
      {filteredChapters.length === 0 ? (
        <div className="liquid-glass p-8 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
            {chapters.length === 0
              ? 'No chapters yet. Once you capture concepts or log traps with a chapter name, they are grouped here automatically into exam-ready revision sheets.'
              : 'No chapters match your current search or subject filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredChapters.map((grp) => {
            const retColor =
              grp.avgRetention !== null ? retentionColor(grp.avgRetention, isDark) : undefined;
            const totalItems = grp.concepts.length + grp.mistakes.length;

            return (
              <div
                key={grp.key}
                className={`liquid-glass glide-tile p-5 flex flex-col justify-between gap-4 ${
                  grp.highTraps > 0
                    ? 'ring-1 ring-rose-500/25 dark:ring-rose-400/25'
                    : ''
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <span className="ui-accent-text font-bold">{grp.sub}</span>
                        {grp.needsAttention && (
                          <>
                            <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                            <span className="text-rose-700 dark:text-rose-300 font-bold">
                              Priority review
                            </span>
                          </>
                        )}
                      </div>
                      <h2 className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white leading-snug break-words">
                        {grp.ch}
                      </h2>
                    </div>

                    {grp.avgRetention !== null && (
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-lg font-extrabold" style={{ color: retColor }}>
                          {grp.avgRetention}%
                        </div>
                        <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                          retention
                        </div>
                      </div>
                    )}
                  </div>

                  {grp.avgRetention !== null && (
                    <div className="h-2 w-full ui-progress-track">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(4, Math.min(100, grp.avgRetention))}%`,
                          backgroundColor: retColor,
                        }}
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                    <span>
                      {grp.concepts.length} concept{grp.concepts.length === 1 ? '' : 's'}
                      {grp.concepts.length > 0 ? ` (${grp.masteredCount} mastered)` : ''}
                    </span>
                    <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                    <span
                      className={
                        grp.unresolvedTraps > 0
                          ? 'text-rose-700 dark:text-rose-300 font-semibold'
                          : ''
                      }
                    >
                      {grp.unresolvedTraps} active trap{grp.unresolvedTraps === 1 ? '' : 's'}
                    </span>
                    {grp.mediaCount > 0 && (
                      <>
                        <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                        <span>
                          {grp.mediaCount} visual{grp.mediaCount === 1 ? '' : 's'}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-900/10 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => openChapter(grp, 'sheet')}
                    className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 ui-btn-primary px-3.5 py-2 text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    Revision Sheet
                  </button>
                  <button
                    type="button"
                    disabled={totalItems === 0}
                    onClick={() => openChapter(grp, 'recall')}
                    className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 ui-btn-secondary px-3.5 py-2 text-xs font-bold whitespace-nowrap disabled:opacity-50 cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5 shrink-0" />
                    Recall ({totalItems})
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
