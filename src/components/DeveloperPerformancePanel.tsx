import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Flame,
  RefreshCw,
  Search,
  Shield,
  TrendingDown,
  TriangleAlert,
  Users,
  X,
} from 'lucide-react';
import {
  fetchAllLearnersForDeveloper,
  fetchLearnerDetailForDeveloper,
  type DeveloperUserDetail,
  type DeveloperUserSummary,
} from '../utils/firestoreSync';
import { addDays, daysDiff, todayISO } from '../utils/scheduler';
import {
  SUBJECT_SHORT_LABELS,
  formatExamLabel,
  getEffectiveSubjects,
  getStreamConfig,
} from '../utils/streams';

interface DeveloperPerformancePanelProps {
  currentUid: string;
  onClose: () => void;
  onToast: (msg: string) => void;
}

type SortKey = 'streak' | 'reviews' | 'mastered' | 'recent' | 'backlog';
type FilterKey = 'all' | 'active7d' | 'inactive' | 'highBacklog';

function formatRelativeDate(dateISO: string, today: string): string {
  if (!dateISO) return 'Never';
  const diff = daysDiff(today, dateISO);
  if (diff <= 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff < 30) return `${diff}d ago`;
  return dateISO;
}

export function DeveloperPerformancePanel({
  currentUid,
  onClose,
  onToast,
}: DeveloperPerformancePanelProps) {
  const [learners, setLearners] = useState<DeveloperUserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('streak');
  const [filterBy, setFilterBy] = useState<FilterKey>('all');
  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [detailsByUid, setDetailsByUid] = useState<Record<string, DeveloperUserDetail>>({});
  const [loadingDetailUid, setLoadingDetailUid] = useState<string | null>(null);

  const today = todayISO();

  const loadLearners = useCallback(
    async (isRefresh = false) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const rows = await fetchAllLearnersForDeveloper(200);
        setLearners(rows);
        if (isRefresh) {
          setDetailsByUid({});
          onToast(`Loaded ${rows.length} learner${rows.length === 1 ? '' : 's'}`);
        }
      } catch (err) {
        const raw = err instanceof Error ? err.message : String(err);
        if (raw.toLowerCase().includes('quota exceeded')) {
          setErrorMsg('Daily Firestore read limit reached. Try again tomorrow.');
        } else if (raw.toLowerCase().includes('permission')) {
          setErrorMsg(
            'Admin read permission was denied. Make sure you are signed in with the verified developer Google account.',
          );
        } else {
          setErrorMsg('Could not load learner performance data. Please retry.');
        }
      } finally {
        setLoading(false);
      }
    },
    [onToast],
  );

  useEffect(() => {
    void loadLearners(false);
  }, [loadLearners]);

  const toggleExpandLearner = async (uid: string) => {
    if (expandedUid === uid) {
      setExpandedUid(null);
      return;
    }
    setExpandedUid(uid);
    if (detailsByUid[uid]) return;

    setLoadingDetailUid(uid);
    try {
      const detail = await fetchLearnerDetailForDeveloper(uid);
      setDetailsByUid((prev) => ({ ...prev, [uid]: detail }));
    } catch {
      onToast('Could not load learner breakdown');
    } finally {
      setLoadingDetailUid((prev) => (prev === uid ? null : prev));
    }
  };

  const fleetStats = useMemo(() => {
    const totalUsers = learners.length;
    let activeToday = 0;
    let active7d = 0;
    let streakSum = 0;
    let totalReviews = 0;
    let totalConcepts = 0;
    let totalMastered = 0;
    let totalActiveTraps = 0;
    let totalBacklog = 0;

    learners.forEach((u) => {
      if (u.lastActiveDate) {
        const diff = daysDiff(today, u.lastActiveDate);
        if (diff <= 0) activeToday += 1;
        if (diff <= 6) active7d += 1;
      }
      streakSum += u.streak;
      totalReviews += u.totalReviews;
      totalConcepts += u.conceptsTotal;
      totalMastered += u.conceptsMastered;
      totalActiveTraps += u.trapsActive;
      totalBacklog += u.backlogTotal;
    });

    const avgStreak = totalUsers > 0 ? Math.round((streakSum / totalUsers) * 10) / 10 : 0;
    const masteryPct =
      totalConcepts > 0 ? Math.round((totalMastered / totalConcepts) * 100) : 0;

    return {
      totalUsers,
      activeToday,
      active7d,
      avgStreak,
      totalReviews,
      totalConcepts,
      totalMastered,
      masteryPct,
      totalActiveTraps,
      totalBacklog,
    };
  }, [learners, today]);

  const filteredLearners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = learners.filter((u) => {
      if (q) {
        const streamLabel = getStreamConfig(u.stream).label.toLowerCase();
        const match =
          u.displayName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.examTarget.toLowerCase().includes(q) ||
          formatExamLabel(u.examTarget).toLowerCase().includes(q) ||
          streamLabel.includes(q);
        if (!match) return false;
      }
      if (filterBy === 'active7d') {
        return Boolean(u.lastActiveDate && daysDiff(today, u.lastActiveDate) <= 6);
      }
      if (filterBy === 'inactive') {
        return !u.lastActiveDate || daysDiff(today, u.lastActiveDate) > 6;
      }
      if (filterBy === 'highBacklog') {
        return u.backlogTotal >= 10;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'streak') {
        return b.streak - a.streak || b.totalReviews - a.totalReviews;
      }
      if (sortBy === 'reviews') {
        return b.totalReviews - a.totalReviews || b.streak - a.streak;
      }
      if (sortBy === 'mastered') {
        return b.conceptsMastered - a.conceptsMastered || b.conceptsTotal - a.conceptsTotal;
      }
      if (sortBy === 'backlog') {
        return b.backlogTotal - a.backlogTotal || b.trapsActive - a.trapsActive;
      }
      // recent
      return (b.lastActiveDate || '').localeCompare(a.lastActiveDate || '');
    });
  }, [learners, searchQuery, filterBy, sortBy, today]);

  const last14Days = useMemo(() => {
    const dates: string[] = [];
    for (let i = 13; i >= 0; i--) {
      dates.push(addDays(today, -i));
    }
    return dates;
  }, [today]);

  return (
    <section
      aria-label="Developer performance dashboard"
      className="liquid-glass-strong p-5 sm:p-6 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl liquid-glass-inset flex items-center justify-center ui-accent-text shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              Developer Options · Learner Performance
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Admin-only read view across all signed-in Recall OS learners. Click any learner to inspect subject mastery, 14-day consistency, traps, and backlog.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadLearners(true)}
            disabled={loading}
            className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-secondary px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close developer options"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center ui-icon-btn cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Fleet Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl liquid-glass-inset p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
            <span>Total learners</span>
            <Users className="w-3.5 h-3.5 ui-accent-text" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {fleetStats.totalUsers}
          </p>
          <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
            {fleetStats.activeToday} today · {fleetStats.active7d} in 7d
          </p>
        </div>

        <div className="rounded-xl liquid-glass-inset p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
            <span>Reviews logged</span>
            <Flame className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {fleetStats.totalReviews}
          </p>
          <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
            Avg streak: {fleetStats.avgStreak}d
          </p>
        </div>

        <div className="rounded-xl liquid-glass-inset p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
            <span>Concepts mastered</span>
            <span className="text-[11px] font-bold ui-accent-text tabular-nums">
              {fleetStats.masteryPct}%
            </span>
          </div>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {fleetStats.totalMastered}
            <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
              {' '}
              / {fleetStats.totalConcepts}
            </span>
          </p>
          <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
            Completed 1-3-7-21 cycle
          </p>
        </div>

        <div className="rounded-xl liquid-glass-inset p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
            <span>Open traps &amp; backlog</span>
            <TrendingDown className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {fleetStats.totalActiveTraps}
            <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
              {' '}
              traps
            </span>
          </p>
          <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
            {fleetStats.totalBacklog} pending backlog items
          </p>
        </div>
      </div>

      {/* Search, Filter & Sort Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search learners by name, email, stream, or exam..."
            className="w-full min-h-[42px] pl-10 pr-3.5 py-2 text-xs font-medium ui-input"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 gap-1 ui-segmented" role="tablist" aria-label="Filter learners">
            {(
              [
                ['all', 'All'],
                ['active7d', 'Active 7d'],
                ['inactive', 'Inactive'],
                ['highBacklog', 'Backlog 10+'],
              ] as [FilterKey, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filterBy === key}
                data-active={filterBy === key}
                onClick={() => setFilterBy(key)}
                className="min-h-[34px] px-2.5 py-1 text-xs ui-segment whitespace-nowrap cursor-pointer"
              >
                {label}
              </button>
            ))}
          </div>

          <select
            aria-label="Sort learners"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="min-h-[42px] px-3 py-2 text-xs font-semibold ui-input cursor-pointer"
          >
            <option value="streak">Sort: Top streak</option>
            <option value="reviews">Sort: Most reviews</option>
            <option value="mastered">Sort: Most mastered</option>
            <option value="recent">Sort: Most recent</option>
            <option value="backlog">Sort: Highest backlog</option>
          </select>
        </div>
      </div>

      {/* Error / Loading / Empty / Learner List */}
      {errorMsg ? (
        <div className="rounded-xl liquid-glass-inset p-4 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
          <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      ) : loading ? (
        <div className="rounded-xl liquid-glass-inset p-8 text-center text-xs font-medium text-slate-600 dark:text-slate-300">
          Loading learner performance across Firestore...
        </div>
      ) : filteredLearners.length === 0 ? (
        <div className="rounded-xl liquid-glass-inset p-8 text-center text-xs font-medium text-slate-600 dark:text-slate-300">
          {learners.length === 0
            ? 'No signed-in learners found yet. Users appear here as soon as they sign in with Google.'
            : 'No learners match the current filter.'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredLearners.map((learner, index) => {
            const isExpanded = expandedUid === learner.uid;
            const detail = detailsByUid[learner.uid];
            const isLoadingDetail = loadingDetailUid === learner.uid;
            const masteryPct =
              learner.conceptsTotal > 0
                ? Math.round((learner.conceptsMastered / learner.conceptsTotal) * 100)
                : 0;

            return (
              <div
                key={learner.uid}
                className="rounded-xl liquid-glass-inset overflow-hidden transition-colors"
              >
                <button
                  type="button"
                  onClick={() => void toggleExpandLearner(learner.uid)}
                  className="w-full p-4 text-left hover:bg-white/35 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                    {/* Learner Identity */}
                    <div className="md:col-span-4 min-w-0 flex items-center gap-3">
                      <span className="w-7 h-7 rounded-lg liquid-glass flex items-center justify-center text-xs font-extrabold tabular-nums text-slate-700 dark:text-slate-200 shrink-0">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {learner.displayName}
                          </p>
                          {learner.uid === currentUid && (
                            <span className="text-[10px] font-bold uppercase tracking-wide ui-accent-text shrink-0">
                              You
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                          {learner.email || learner.uid} ·{' '}
                          {getStreamConfig(learner.stream).shortLabel} ·{' '}
                          {formatExamLabel(learner.examTarget)}
                        </p>
                      </div>
                    </div>

                    {/* Streak & Activity */}
                    <div className="md:col-span-2 flex md:flex-col items-baseline md:items-start justify-between gap-1">
                      <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums inline-flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        {learner.streak}d streak
                      </span>
                      <span className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        Active: {formatRelativeDate(learner.lastActiveDate, today)}
                      </span>
                    </div>

                    {/* Concept Mastery */}
                    <div className="md:col-span-3 space-y-1">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                          {learner.conceptsMastered}/{learner.conceptsTotal} mastered
                        </span>
                        <span className="text-[11px] text-slate-600 dark:text-slate-300">
                          {learner.conceptsDue > 0 ? `${learner.conceptsDue} due` : `${masteryPct}%`}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-900/10 dark:bg-white/12 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400 transition-all"
                          style={{ width: `${masteryPct}%` }}
                        />
                      </div>
                    </div>

                    {/* Reviews, Traps & Backlog */}
                    <div className="md:col-span-2 flex md:flex-col items-baseline md:items-end justify-between gap-1 text-xs tabular-nums">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {learner.totalReviews} reviews
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          {' '}
                          ({learner.activeDays}d)
                        </span>
                      </span>
                      <span className="text-[11px] text-slate-600 dark:text-slate-300">
                        {learner.trapsActive} traps · {learner.backlogTotal} backlog
                      </span>
                    </div>

                    {/* Expand Indicator */}
                    <div className="hidden md:flex md:col-span-1 justify-end text-slate-500 dark:text-slate-400">
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </div>
                  </div>
                </button>

                {/* On-demand Detailed Breakdown */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-3 border-t border-slate-900/10 dark:border-white/12 space-y-4">
                    {isLoadingDetail || !detail ? (
                      <p className="text-xs text-slate-600 dark:text-slate-300 py-2">
                        Loading learner breakdown...
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                        {/* Subject Mastery Breakdown */}
                        <div className="space-y-2.5">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Subject mastery ({detail.concepts.length})
                          </h3>
                          <div className="space-y-2">
                            {getEffectiveSubjects(
                              learner.stream,
                              detail.concepts.map((c) => c.sub),
                            ).map((sub) => {
                              const subConcepts = detail.concepts.filter((c) => c.sub === sub);
                              const mastered = subConcepts.filter((c) => c.k >= 4).length;
                              const pct =
                                subConcepts.length > 0
                                  ? Math.round((mastered / subConcepts.length) * 100)
                                  : 0;
                              return (
                                <div key={sub} className="space-y-1">
                                  <div className="flex items-center justify-between text-xs tabular-nums">
                                    <span className="font-medium text-slate-700 dark:text-slate-200">
                                      {sub}
                                    </span>
                                    <span className="text-slate-600 dark:text-slate-300">
                                      {mastered}/{subConcepts.length}
                                    </span>
                                  </div>
                                  <div className="h-1.5 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                                    <div
                                      className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* 14-Day Activity Consistency */}
                        <div className="space-y-2.5">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Last 14 days activity
                          </h3>
                          {(() => {
                            const maxDay = Math.max(
                              1,
                              ...last14Days.map((d) => detail.activity[d] || 0),
                            );
                            const sum14 = last14Days.reduce(
                              (acc, d) => acc + (detail.activity[d] || 0),
                              0,
                            );
                            return (
                              <div className="space-y-2">
                                <div className="h-20 flex items-end gap-1 pt-2">
                                  {last14Days.map((d) => {
                                    const count = detail.activity[d] || 0;
                                    const hPct = count > 0 ? Math.max(14, Math.round((count / maxDay) * 100)) : 6;
                                    return (
                                      <div
                                        key={d}
                                        title={`${d}: ${count} review${count === 1 ? '' : 's'}`}
                                        className="flex-1 h-full flex items-end"
                                      >
                                        <div
                                          className={`w-full rounded-t ${
                                            count > 0
                                              ? 'bg-indigo-600 dark:bg-indigo-400'
                                              : 'bg-slate-900/10 dark:bg-white/10'
                                          }`}
                                          style={{ height: `${hPct}%` }}
                                        />
                                      </div>
                                    );
                                  })}
                                </div>
                                <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                                  <span>{last14Days[0].slice(5)}</span>
                                  <span className="font-semibold text-slate-900 dark:text-white">
                                    {sum14} reviews in 14d · Goal {learner.dailyGoal}/day
                                  </span>
                                  <span>Today</span>
                                </div>
                              </div>
                            );
                          })()}

                          {/* Latest Backlog Breakdown */}
                          {detail.backlog.length > 0 && (
                            <div className="pt-2 border-t border-slate-900/10 dark:border-white/10">
                              <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                Latest backlog ({detail.backlog[detail.backlog.length - 1].date}):
                              </p>
                              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-700 dark:text-slate-200 tabular-nums">
                                {(() => {
                                  const latest = detail.backlog[detail.backlog.length - 1];
                                  const blSubs = getEffectiveSubjects(
                                    learner.stream,
                                    Object.keys(latest.bySub || {}),
                                  );
                                  return blSubs.map((sub) => {
                                    const val = latest.bySub[sub] || 0;
                                    return (
                                      <span key={sub}>
                                        {SUBJECT_SHORT_LABELS[sub] || sub}: <strong>{val}</strong>
                                      </span>
                                    );
                                  });
                                })()}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Unresolved Traps */}
                        <div className="space-y-2.5">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Unresolved traps ({detail.mistakes.filter((m) => m.sev !== 'FIXED').length})
                          </h3>
                          {detail.mistakes.filter((m) => m.sev !== 'FIXED').length === 0 ? (
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                              No unresolved traps logged.
                            </p>
                          ) : (
                            <ul className="space-y-1.5">
                              {detail.mistakes
                                .filter((m) => m.sev !== 'FIXED')
                                .slice(0, 4)
                                .map((m) => (
                                  <li
                                    key={m.id}
                                    className="text-xs rounded-lg bg-white/40 dark:bg-white/5 px-2.5 py-2"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-bold text-slate-900 dark:text-white truncate">
                                        {m.sub} · {m.ch}
                                      </span>
                                      <span
                                        className={`text-[10px] font-bold shrink-0 ${
                                          m.sev === 'HIGH'
                                            ? 'text-rose-600 dark:text-rose-400'
                                            : 'text-amber-600 dark:text-amber-400'
                                        }`}
                                      >
                                        {m.sev}
                                      </span>
                                    </div>
                                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                                      {m.what}
                                    </p>
                                  </li>
                                ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
