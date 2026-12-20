import { useMemo, useState } from 'react';
import {
  Minus,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
  ArrowRight,
  CalendarClock,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BacklogEntry, StreamId, Subject } from '../types';
import {
  addDays,
  emptySubjectCounts,
  todayISO,
} from '../utils/scheduler';
import {
  SUBJECT_COLOR_PALETTE,
  getEffectiveSubjects,
  getStreamConfig,
} from '../utils/streams';

interface BacklogViewProps {
  entries: BacklogEntry[];
  stream: StreamId;
  isDark?: boolean;
  onOpenCheckin: () => void;
  onQuickAdjust: (subject: Subject, delta: number) => void;
  onDeleteEntry: (date: string) => void;
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${SHORT_MONTHS[dt.getMonth()]} ${dt.getDate()}`;
}

interface ChartPoint {
  date: string;
  label: string;
  total: number;
  delta: number | null;
  note?: string;
  [subject: string]: string | number | null | undefined;
}

export function BacklogView({
  entries,
  stream,
  isDark = false,
  onOpenCheckin,
  onQuickAdjust,
  onDeleteEntry,
}: BacklogViewProps) {
  const [chartMode, setChartMode] = useState<'total' | 'subject'>('total');
  const [windowRange, setWindowRange] = useState<'14d' | '30d' | 'all'>('30d');
  const [selectedSubject, setSelectedSubject] = useState<Subject | 'ALL'>('ALL');
  const [confirmDeleteDate, setConfirmDeleteDate] = useState<string | null>(null);

  const streamConfig = getStreamConfig(stream);
  const activeSubjects = useMemo(
    () =>
      getEffectiveSubjects(
        stream,
        entries.flatMap((e) => Object.keys(e.bySub || {})),
      ),
    [stream, entries],
  );

  const getSubjectColor = (sub: Subject) =>
    SUBJECT_COLOR_PALETTE[sub] || (isDark ? '#818cf8' : '#4f46e5');

  const gridStroke = isDark ? 'rgba(226, 232, 240, 0.12)' : 'rgba(15, 23, 42, 0.10)';
  const axisTickFill = isDark ? '#cbd5e1' : '#475569';
  const axisLineStroke = isDark ? 'rgba(226, 232, 240, 0.18)' : 'rgba(15, 23, 42, 0.14)';
  const cursorStroke = isDark ? 'rgba(226, 232, 240, 0.28)' : 'rgba(15, 23, 42, 0.22)';
  const dotBg = isDark ? '#0f172a' : '#ffffff';

  const today = todayISO();
  const sorted = useMemo(
    () => [...entries].sort((a, b) => a.date.localeCompare(b.date)),
    [entries],
  );

  const latest = sorted.length > 0 ? sorted[sorted.length - 1] : null;
  const previous = sorted.length > 1 ? sorted[sorted.length - 2] : null;
  const first = sorted.length > 0 ? sorted[0] : null;
  const hasLoggedToday = latest?.date === today;

  const latestBySub = latest ? latest.bySub : emptySubjectCounts(activeSubjects);
  const currentTotal = latest ? latest.total : 0;
  const prevDelta = latest && previous ? latest.total - previous.total : null;
  const overallDelta = latest && first && sorted.length > 1 ? latest.total - first.total : null;

  const heaviestSubject = useMemo(() => {
    let topSub: Subject | null = null;
    let topVal = 0;
    for (const s of activeSubjects) {
      const val = latestBySub[s] || 0;
      if (val > topVal) {
        topVal = val;
        topSub = s;
      }
    }
    return topSub ? { subject: topSub, count: topVal } : null;
  }, [latestBySub, activeSubjects]);

  const chartData: ChartPoint[] = useMemo(() => {
    const cutoff =
      windowRange === '14d'
        ? addDays(today, -13)
        : windowRange === '30d'
          ? addDays(today, -29)
          : '';

    const visible = cutoff
      ? sorted.filter((e) => e.date >= cutoff)
      : sorted;

    const listToPlot = visible.length > 0 ? visible : sorted;

    return listToPlot.map((entry, idx) => {
      const globalIdx = sorted.findIndex((e) => e.date === entry.date);
      const prevEntry = globalIdx > 0 ? sorted[globalIdx - 1] : null;
      const delta = prevEntry ? entry.total - prevEntry.total : null;
      const point: ChartPoint = {
        date: entry.date,
        label: entry.date === today ? 'Today' : formatShortDate(entry.date),
        total: entry.total,
        delta: idx === 0 && !prevEntry ? null : delta,
        note: entry.note,
      };
      for (const s of activeSubjects) {
        point[s] = entry.bySub[s] || 0;
      }
      return point;
    });
  }, [sorted, windowRange, today, activeSubjects]);

  const trendState: 'down' | 'up' | 'flat' =
    prevDelta !== null
      ? prevDelta < 0
        ? 'down'
        : prevDelta > 0
          ? 'up'
          : 'flat'
      : currentTotal === 0
        ? 'down'
        : 'flat';

  const trendStroke =
    trendState === 'down'
      ? isDark
        ? '#34d399'
        : '#059669'
      : trendState === 'up'
        ? isDark
          ? '#fb7185'
          : '#e11d48'
        : isDark
          ? '#fbbf24'
          : '#d97706';

  const effectiveSelectedSubject =
    selectedSubject === 'ALL' || activeSubjects.includes(selectedSubject)
      ? selectedSubject
      : 'ALL';

  const visibleSubjects =
    effectiveSelectedSubject === 'ALL'
      ? activeSubjects
      : [effectiveSelectedSubject];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 sanctuary-reveal">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-slate-900 dark:text-white leading-tight">
            Backlog Tracker
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 tabular-nums">
            {latest
              ? `Last check-in ${latest.date === today ? 'today' : formatShortDate(latest.date)} · ${currentTotal} pending item${currentTotal === 1 ? '' : 's'}`
              : `Track daily backlog across ${streamConfig.shortLabel} subjects and watch it shrink over time.`}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCheckin}
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 ui-btn-primary px-4 py-2 text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <CalendarClock className="w-4 h-4" />
          {hasLoggedToday ? 'Update today’s backlog' : 'Log today’s backlog'}
        </button>
      </div>

      {/* 3 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <section className="liquid-glass p-5">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Current backlog
          </p>
          <div className="mt-2 flex items-baseline gap-2.5 tabular-nums">
            <span className="text-3xl font-extrabold text-slate-900 dark:text-white">
              {currentTotal}
            </span>
            <span className="text-xs text-slate-600 dark:text-slate-300">
              {currentTotal === 1 ? 'topic' : 'topics'}
            </span>
          </div>
          <p
            className={`mt-2 inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${
              prevDelta === null
                ? 'text-slate-600 dark:text-slate-300'
                : prevDelta < 0
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : prevDelta > 0
                    ? 'text-rose-700 dark:text-rose-300'
                    : 'text-amber-700 dark:text-amber-300'
            }`}
          >
            {prevDelta === null ? (
              'Log a second day to see daily trend'
            ) : prevDelta < 0 ? (
              <>
                <TrendingDown className="w-3.5 h-3.5" />
                Decreasing · {Math.abs(prevDelta)} cleared since last check-in
              </>
            ) : prevDelta > 0 ? (
              <>
                <TrendingUp className="w-3.5 h-3.5" />
                Increasing · +{prevDelta} added since last check-in
              </>
            ) : (
              <>
                <ArrowRight className="w-3.5 h-3.5" />
                Steady · unchanged from last check-in
              </>
            )}
          </p>
        </section>

        <section className="liquid-glass p-5">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Net change over time
          </p>
          <div className="mt-2 flex items-baseline gap-2.5 tabular-nums">
            <span
              className={`text-3xl font-extrabold ${
                overallDelta === null
                  ? 'text-slate-900 dark:text-white'
                  : overallDelta < 0
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : overallDelta > 0
                      ? 'text-rose-700 dark:text-rose-300'
                      : 'text-amber-700 dark:text-amber-300'
              }`}
            >
              {overallDelta === null
                ? '—'
                : overallDelta > 0
                  ? `+${overallDelta}`
                  : overallDelta}
            </span>
            <span className="text-xs text-slate-600 dark:text-slate-300">
              {overallDelta === null
                ? 'needs 2+ check-ins'
                : overallDelta < 0
                  ? 'cleared overall'
                  : overallDelta > 0
                    ? 'added overall'
                    : 'net zero'}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            {first && latest && sorted.length > 1
              ? `From ${formatShortDate(first.date)} (${first.total}) to ${latest.date === today ? 'today' : formatShortDate(latest.date)} (${latest.total})`
              : `${sorted.length} check-in${sorted.length === 1 ? '' : 's'} recorded`}
          </p>
        </section>

        <section className="liquid-glass p-5">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Heaviest subject
          </p>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="text-2xl font-extrabold text-slate-900 dark:text-white truncate">
              {heaviestSubject ? heaviestSubject.subject : 'None'}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            {heaviestSubject
              ? `${heaviestSubject.count} pending · ${Math.round((heaviestSubject.count / Math.max(1, currentTotal)) * 100)}% of total backlog`
              : currentTotal === 0 && latest
                ? 'Zero backlog across all subjects'
                : 'Log your first daily check-in'}
          </p>
        </section>
      </div>

      {/* Main Recharts Graph */}
      <section className="liquid-glass p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Backlog trend over time
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {chartMode === 'total'
                ? 'Watch whether your total backlog is falling or rising across check-ins.'
                : `Compare backlog growth or reduction across individual ${streamConfig.shortLabel} subjects.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mode Switcher */}
            <div
              className="inline-flex items-center gap-1 p-1 ui-segmented"
              role="tablist"
              aria-label="Backlog chart view"
            >
              <button
                type="button"
                role="tab"
                aria-selected={chartMode === 'total'}
                data-active={chartMode === 'total'}
                onClick={() => setChartMode('total')}
                className="min-h-[34px] px-3 py-1 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
              >
                Total trend
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={chartMode === 'subject'}
                data-active={chartMode === 'subject'}
                onClick={() => setChartMode('subject')}
                className="min-h-[34px] px-3 py-1 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
              >
                By subject
              </button>
            </div>

            {/* Range Switcher */}
            <div
              className="inline-flex items-center gap-1 p-1 ui-segmented"
              role="tablist"
              aria-label="Backlog time range"
            >
              {(['14d', '30d', 'all'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  role="tab"
                  aria-selected={windowRange === r}
                  data-active={windowRange === r}
                  onClick={() => setWindowRange(r)}
                  className="min-h-[34px] px-2.5 py-1 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {r === 'all' ? 'All' : r}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Subject filter strip for "By subject" mode */}
        {chartMode === 'subject' && (
          <div className="flex flex-wrap items-center gap-1.5 mb-4">
            <button
              type="button"
              data-active={effectiveSelectedSubject === 'ALL'}
              onClick={() => setSelectedSubject('ALL')}
              className="min-h-[32px] px-3 py-1 text-xs ui-chip whitespace-nowrap cursor-pointer"
            >
              All subjects
            </button>
            {activeSubjects.map((sub) => {
              const active = effectiveSelectedSubject === sub;
              return (
                <button
                  key={sub}
                  type="button"
                  data-active={active}
                  onClick={() => setSelectedSubject(active ? 'ALL' : sub)}
                  className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 text-xs ui-chip whitespace-nowrap cursor-pointer"
                >
                  <span
                    className="w-2.5 h-0.5 rounded-full shrink-0"
                    style={{ backgroundColor: getSubjectColor(sub) }}
                  />
                  {sub}
                </button>
              );
            })}
          </div>
        )}

        {chartData.length === 0 ? (
          <div className="h-60 rounded-xl border border-dashed border-slate-900/15 bg-white/35 dark:border-white/15 dark:bg-white/5 flex flex-col items-center justify-center p-6 text-center gap-3">
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md">
              No backlog check-ins recorded yet. Log today’s backlog to start plotting how it rises or drops over time.
            </p>
            <button
              type="button"
              onClick={onOpenCheckin}
              className="min-h-[42px] ui-btn-tonal px-4 py-2 text-xs font-bold cursor-pointer"
            >
              Log first check-in
            </button>
          </div>
        ) : (
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'total' ? (
                <AreaChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: -20, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="backlogAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={trendStroke} stopOpacity={0.28} />
                      <stop offset="95%" stopColor={trendStroke} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke={gridStroke}
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: axisTickFill, fontSize: 11, fontWeight: 600 }}
                    axisLine={{ stroke: axisLineStroke }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, 'auto']}
                    tick={{ fill: axisTickFill, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ stroke: cursorStroke, strokeWidth: 1 }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as ChartPoint;
                      const activeSubs = activeSubjects.filter((s) => Number(pt[s] || 0) > 0);
                      return (
                        <div className="liquid-glass-strong rounded-xl! px-3.5 py-2.5 text-xs tabular-nums max-w-xs">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {pt.label} · {pt.date}
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">
                              Total: {pt.total}
                            </span>
                            {pt.delta !== null && (
                              <span
                                className={
                                  pt.delta < 0
                                    ? 'text-emerald-700 dark:text-emerald-300 font-semibold'
                                    : pt.delta > 0
                                      ? 'text-rose-700 dark:text-rose-300 font-semibold'
                                      : 'text-slate-600 dark:text-slate-300'
                                }
                              >
                                {pt.delta < 0
                                  ? `↓ ${Math.abs(pt.delta)} cleared`
                                  : pt.delta > 0
                                    ? `↑ +${pt.delta} added`
                                    : 'No change'}
                              </span>
                            )}
                          </div>
                          {activeSubs.length > 0 && (
                            <div className="mt-1.5 pt-1.5 border-t border-slate-900/10 dark:border-white/12 space-y-0.5 text-slate-700 dark:text-slate-200">
                              {activeSubs.map((s) => (
                                <div key={s} className="flex justify-between gap-4">
                                  <span className="font-semibold" style={{ color: getSubjectColor(s) }}>
                                    {s}
                                  </span>
                                  <span className="font-bold text-slate-900 dark:text-white">
                                    {Number(pt[s] || 0)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                          {pt.note && (
                            <p className="mt-1.5 pt-1.5 border-t border-slate-900/10 dark:border-white/12 text-slate-600 dark:text-slate-300">
                              {pt.note}
                            </p>
                          )}
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke={trendStroke}
                    strokeWidth={2.5}
                    fill="url(#backlogAreaFill)"
                    dot={{ r: 4, fill: dotBg, stroke: trendStroke, strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: trendStroke, stroke: dotBg, strokeWidth: 2 }}
                  />
                </AreaChart>
              ) : (
                <LineChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: -20, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke={gridStroke}
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: axisTickFill, fontSize: 11, fontWeight: 600 }}
                    axisLine={{ stroke: axisLineStroke }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, 'auto']}
                    tick={{ fill: axisTickFill, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ stroke: cursorStroke, strokeWidth: 1 }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as ChartPoint;
                      return (
                        <div className="liquid-glass-strong rounded-xl! px-3.5 py-2.5 text-xs tabular-nums">
                          <div className="font-bold text-slate-900 dark:text-white mb-1.5">
                            {pt.label} · {pt.date}
                          </div>
                          <div className="space-y-1">
                            {visibleSubjects.map((sub) => (
                              <div
                                key={sub}
                                className="flex items-center justify-between gap-5"
                              >
                                <span className="font-semibold" style={{ color: getSubjectColor(sub) }}>
                                  {sub}
                                </span>
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {Number(pt[sub] || 0)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    }}
                  />
                  {visibleSubjects.map((sub) => (
                    <Line
                      key={sub}
                      type="monotone"
                      dataKey={sub}
                      stroke={getSubjectColor(sub)}
                      strokeWidth={2.2}
                      dot={{ r: 3.5, fill: dotBg, stroke: getSubjectColor(sub), strokeWidth: 2 }}
                      activeDot={{ r: 5, fill: getSubjectColor(sub), stroke: dotBg, strokeWidth: 2 }}
                    />
                  ))}
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Bottom 2-Column Split: Subject Quick Adjust & History Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Subject Breakdown & Quick Adjust */}
        <section className="lg:col-span-5 liquid-glass p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              By subject today
            </h2>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
              Quick adjust
            </span>
          </div>

          <div className="space-y-4">
            {activeSubjects.map((sub) => {
              const count = latestBySub[sub] || 0;
              const pct =
                currentTotal > 0 ? Math.round((count / currentTotal) * 100) : 0;

              return (
                <div key={sub} className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {sub}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        {count} pending{currentTotal > 0 ? ` · ${pct}%` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={count <= 0}
                        onClick={() => onQuickAdjust(sub, -1)}
                        aria-label={`Decrease ${sub} backlog`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center ui-icon-btn disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                        {count}
                      </span>
                      <button
                        type="button"
                        onClick={() => onQuickAdjust(sub, 1)}
                        aria-label={`Increase ${sub} backlog`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center ui-icon-btn cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-slate-900/10 dark:bg-white/12 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: getSubjectColor(sub),
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Check-in History */}
        <section className="lg:col-span-7 liquid-glass p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Daily check-in log
            </h2>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
              {sorted.length} entr{sorted.length === 1 ? 'y' : 'ies'}
            </span>
          </div>

          {sorted.length === 0 ? (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Each daily check-in you save appears here with day-over-day changes.
            </p>
          ) : (
            <div className="space-y-3">
              {[...sorted].reverse().map((entry) => {
                const idx = sorted.findIndex((e) => e.date === entry.date);
                const prev = idx > 0 ? sorted[idx - 1] : null;
                const delta = prev ? entry.total - prev.total : null;
                const activeSubs = activeSubjects.filter((s) => (entry.bySub[s] || 0) > 0);
                const isConfirming = confirmDeleteDate === entry.date;

                return (
                  <div
                    key={entry.date}
                    className="rounded-xl liquid-glass-inset p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {entry.date === today
                            ? `Today (${entry.date})`
                            : `${formatShortDate(entry.date)} · ${entry.date}`}
                        </span>
                        <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                        <span className="font-bold ui-accent-text">
                          Total {entry.total}
                        </span>
                        {delta !== null && (
                          <>
                            <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                            <span
                              className={`font-semibold ${
                                delta < 0
                                  ? 'text-emerald-700 dark:text-emerald-300'
                                  : delta > 0
                                    ? 'text-rose-700 dark:text-rose-300'
                                    : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {delta < 0
                                ? `↓ ${Math.abs(delta)}`
                                : delta > 0
                                  ? `↑ +${delta}`
                                  : 'Steady'}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        {activeSubs.length > 0
                          ? activeSubs.map((s) => `${s}: ${entry.bySub[s]}`).join(' · ')
                          : 'Zero backlog across all subjects'}
                      </div>

                      {entry.note && (
                        <p className="text-xs text-slate-700 dark:text-slate-200 pt-0.5">
                          {entry.note}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 self-end sm:self-start">
                      {!isConfirming ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteDate(entry.date)}
                          aria-label={`Delete backlog entry for ${entry.date}`}
                          className="min-h-[36px] inline-flex items-center gap-1 ui-btn-danger px-3 py-1.5 text-xs font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteDate(null);
                              onDeleteEntry(entry.date);
                            }}
                            className="min-h-[36px] ui-btn-danger-solid px-3 py-1.5 text-xs font-bold cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDate(null)}
                            className="min-h-[36px] ui-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
