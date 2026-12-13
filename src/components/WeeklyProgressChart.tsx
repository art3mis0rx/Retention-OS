import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { addDays, toISO, todayISO } from '../utils/scheduler';

interface WeeklyProgressChartProps {
  log: Record<string, number>;
  dailyGoal?: number;
  isDark?: boolean;
}

interface DailyPoint {
  dateKey: string;
  label: string;
  dayNum: number;
  weekday: string;
  fullDate: string;
  sessions: number;
  isToday: boolean;
  isFuture: boolean;
}

interface WeeklyPoint {
  label: string;
  rangeLabel: string;
  activeDays: number;
  consistency: number;
  sessions: number;
}

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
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
const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function parseLocalDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatShortDate(iso: string): string {
  const d = parseLocalDate(iso);
  return `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`;
}

export function WeeklyProgressChart({
  log,
  dailyGoal = 5,
  isDark = false,
}: WeeklyProgressChartProps) {
  const [range, setRange] = useState<'month' | '7d' | '4w'>('month');
  const [monthOffset, setMonthOffset] = useState(0); // 0 = current month, -1 = previous month, etc.

  const today = todayISO();
  const todayDate = parseLocalDate(today);

  const {
    monthTitle,
    monthlyData,
    monthlyActiveDays,
    monthlyTotalSessions,
    monthlyPeak,
    monthlyConsistencyPct,
    monthlyAvgActive,
    dailyData,
    weeklyData,
    currentWeekActive,
    currentWeekSessions,
    currentWeekPct,
  } = useMemo(() => {
    // 1. Selected calendar month daily overview
    const targetMonthDate = new Date(
      todayDate.getFullYear(),
      todayDate.getMonth() + monthOffset,
      1,
    );
    const year = targetMonthDate.getFullYear();
    const monthIndex = targetMonthDate.getMonth();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const mTitle = `${FULL_MONTHS[monthIndex]} ${year}`;

    let mActive = 0;
    let mTotal = 0;
    let mPeak = 0;
    let elapsedDaysInMonth = 0;

    const mData: DailyPoint[] = Array.from({ length: daysInMonth }, (_, i) => {
      const dayNum = i + 1;
      const dt = new Date(year, monthIndex, dayNum);
      const dateKey = toISO(dt);
      const sessions = log[dateKey] || 0;
      const isToday = dateKey === today;
      const isFuture = dateKey > today;

      if (!isFuture) {
        elapsedDaysInMonth += 1;
        if (sessions > 0) mActive += 1;
        mTotal += sessions;
        if (sessions > mPeak) mPeak = sessions;
      }

      return {
        dateKey,
        label: String(dayNum),
        dayNum,
        weekday: SHORT_DAYS[dt.getDay()],
        fullDate: `${SHORT_MONTHS[monthIndex]} ${dayNum}, ${year}`,
        sessions,
        isToday,
        isFuture,
      };
    });

    const mConsistency =
      elapsedDaysInMonth > 0
        ? Math.round((mActive / elapsedDaysInMonth) * 100)
        : 0;
    const mAvg = mActive > 0 ? Number((mTotal / mActive).toFixed(1)) : 0;

    // 2. Last 7 days daily view
    const daily: DailyPoint[] = Array.from({ length: 7 }, (_, idx) => {
      const offset = idx - 6;
      const dateKey = addDays(today, offset);
      const dt = parseLocalDate(dateKey);
      const sessions = log[dateKey] || 0;
      const isToday = offset === 0;
      return {
        dateKey,
        label: isToday ? 'Today' : SHORT_DAYS[dt.getDay()],
        dayNum: dt.getDate(),
        weekday: SHORT_DAYS[dt.getDay()],
        fullDate: `${SHORT_MONTHS[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()}`,
        sessions,
        isToday,
        isFuture: false,
      };
    });

    // 3. 4-week rolling consistency trend
    const weekLabels = ['3 wks ago', '2 wks ago', 'Last wk', 'This wk'];
    const weekly: WeeklyPoint[] = Array.from({ length: 4 }, (_, wIdx) => {
      const startOffset = -27 + wIdx * 7;
      let activeDays = 0;
      let sessions = 0;
      for (let d = 0; d < 7; d++) {
        const key = addDays(today, startOffset + d);
        const count = log[key] || 0;
        if (count > 0) activeDays += 1;
        sessions += count;
      }
      const startIso = addDays(today, startOffset);
      const endIso = addDays(today, startOffset + 6);
      return {
        label: weekLabels[wIdx],
        rangeLabel: `${formatShortDate(startIso)} – ${formatShortDate(endIso)}`,
        activeDays,
        consistency: Math.round((activeDays / 7) * 100),
        sessions,
      };
    });

    const thisWeek = weekly[3];

    return {
      monthTitle: mTitle,
      monthlyData: mData,
      monthlyActiveDays: mActive,
      monthlyTotalSessions: mTotal,
      monthlyPeak: mPeak,
      monthlyConsistencyPct: mConsistency,
      monthlyAvgActive: mAvg,
      dailyData: daily,
      weeklyData: weekly,
      currentWeekActive: thisWeek.activeDays,
      currentWeekSessions: thisWeek.sessions,
      currentWeekPct: thisWeek.consistency,
    };
  }, [log, monthOffset, today, todayDate]);

  const maxMonthlySessions = Math.max(4, monthlyPeak);
  const maxDailySessions = Math.max(3, dailyGoal, ...dailyData.map((d) => d.sessions));

  const gridStroke = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(15, 23, 42, 0.10)';
  const axisStroke = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.14)';
  const tickFill = isDark ? '#cbd5e1' : '#475569';
  const cursorFill = isDark ? 'rgba(129, 140, 248, 0.14)' : 'rgba(79, 70, 229, 0.08)';
  const zeroBarFill = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.10)';
  const futureBarFill = isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(15, 23, 42, 0.04)';
  const todayFill = isDark ? '#818cf8' : '#4f46e5';
  const activeFill = isDark ? '#34d399' : '#059669';
  const activeMidFill = isDark ? 'rgba(52, 211, 153, 0.72)' : 'rgba(5, 150, 105, 0.72)';
  const refLineMagenta = isDark ? 'rgba(232, 121, 249, 0.65)' : 'rgba(192, 38, 211, 0.55)';

  return (
    <section className="liquid-glass p-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-4">
        <div className="min-w-0">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Progress</h3>
          {range === 'month' ? (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <span className="font-bold text-emerald-700 dark:text-emerald-300">
                {monthlyTotalSessions} completion{monthlyTotalSessions === 1 ? '' : 's'}
              </span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
              <span>{monthlyActiveDays} active {monthlyActiveDays === 1 ? 'day' : 'days'}</span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
              <span>{monthlyConsistencyPct}% consistency</span>
              {monthlyPeak > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                  <span>Peak {monthlyPeak}/day</span>
                </>
              )}
            </div>
          ) : (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <span className="font-bold text-emerald-700 dark:text-emerald-300">
                {currentWeekPct}% weekly consistency
              </span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
              <span>{currentWeekActive} / 7 active days</span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
              <span>
                {currentWeekSessions} completion{currentWeekSessions === 1 ? '' : 's'} this week
              </span>
            </div>
          )}
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 ui-segmented self-start shrink-0"
          role="tablist"
          aria-label="Progress timeframe"
        >
          <button
            type="button"
            role="tab"
            aria-selected={range === 'month'}
            data-active={range === 'month'}
            onClick={() => setRange('month')}
            className="min-h-[34px] px-3 py-1 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
          >
            Monthly
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={range === '7d'}
            data-active={range === '7d'}
            onClick={() => setRange('7d')}
            className="min-h-[34px] px-3 py-1 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
          >
            This week
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={range === '4w'}
            data-active={range === '4w'}
            onClick={() => setRange('4w')}
            className="min-h-[34px] px-3 py-1 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
          >
            4-week trend
          </button>
        </div>
      </div>

      {/* Month navigator when Monthly view is active */}
      {range === 'month' && (
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMonthOffset((m) => m - 1)}
              aria-label="Previous month"
              className="min-h-[34px] min-w-[34px] flex items-center justify-center ui-icon-btn cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs font-extrabold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
              {monthTitle}
            </span>
            <button
              type="button"
              disabled={monthOffset >= 0}
              onClick={() => setMonthOffset((m) => Math.min(0, m + 1))}
              aria-label="Next month"
              className="min-h-[34px] min-w-[34px] flex items-center justify-center ui-icon-btn disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {monthlyAvgActive > 0 && (
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
              Active-day avg: {monthlyAvgActive}/day
            </span>
          )}
        </div>
      )}

      <div className="h-56 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          {range === 'month' ? (
            <BarChart
              data={monthlyData}
              margin={{ top: 8, right: 6, left: -24, bottom: 0 }}
              barCategoryGap="22%"
            >
              <CartesianGrid
                stroke={gridStroke}
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                interval={4}
                tick={{ fill: tickFill, fontSize: 11, fontWeight: 500 }}
                axisLine={{ stroke: axisStroke }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                domain={[0, maxMonthlySessions]}
                tick={{ fill: tickFill, fontSize: 11, fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
              />
              {monthlyAvgActive > 0 && (
                <ReferenceLine
                  y={monthlyAvgActive}
                  stroke={refLineMagenta}
                  strokeDasharray="4 4"
                />
              )}
              <Tooltip
                cursor={{ fill: cursorFill }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const point = payload[0].payload as DailyPoint;
                  return (
                    <div className="liquid-glass-strong rounded-xl! px-3.5 py-2.5 text-xs tabular-nums">
                      <div className="font-extrabold text-slate-900 dark:text-white">
                        {point.weekday}, {point.fullDate}
                        {point.isToday ? ' · Today' : ''}
                      </div>
                      {point.isFuture ? (
                        <div className="mt-1 text-slate-600 dark:text-slate-300">Upcoming day</div>
                      ) : point.sessions > 0 ? (
                        <>
                          <div className="mt-1 font-bold text-emerald-700 dark:text-emerald-300">
                            {point.sessions} completion{point.sessions === 1 ? '' : 's'}
                          </div>
                          <div className="mt-0.5 text-slate-600 dark:text-slate-300">
                            Active study day recorded
                          </div>
                        </>
                      ) : (
                        <div className="mt-1 text-slate-600 dark:text-slate-300">
                          0 completions logged
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              <Bar dataKey="sessions" radius={[4, 4, 1, 1]} maxBarSize={14}>
                {monthlyData.map((entry) => (
                  <Cell
                    key={entry.dateKey}
                    fill={
                      entry.isFuture
                        ? futureBarFill
                        : entry.sessions === 0
                          ? zeroBarFill
                          : entry.isToday
                            ? todayFill
                            : entry.sessions >= 3
                              ? activeFill
                              : activeMidFill
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          ) : range === '7d' ? (
            <BarChart
              data={dailyData}
              margin={{ top: 8, right: 6, left: -22, bottom: 0 }}
            >
              <CartesianGrid
                stroke={gridStroke}
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fill: tickFill, fontSize: 11, fontWeight: 500 }}
                axisLine={{ stroke: axisStroke }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                domain={[0, maxDailySessions]}
                tick={{ fill: tickFill, fontSize: 11, fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
              />
              {dailyGoal > 0 && (
                <ReferenceLine
                  y={dailyGoal}
                  stroke={refLineMagenta}
                  strokeDasharray="4 4"
                />
              )}
              <Tooltip
                cursor={{ fill: cursorFill }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const point = payload[0].payload as DailyPoint;
                  return (
                    <div className="liquid-glass-strong rounded-xl! px-3.5 py-2.5 text-xs tabular-nums">
                      <div className="font-extrabold text-slate-900 dark:text-white">
                        {point.weekday}, {point.fullDate}
                      </div>
                      <div
                        className={`mt-1 font-bold ${
                          point.sessions > 0
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {point.sessions} completion{point.sessions === 1 ? '' : 's'} logged
                      </div>
                    </div>
                  );
                }}
              />
              <Bar dataKey="sessions" radius={[6, 6, 2, 2]} maxBarSize={36}>
                {dailyData.map((entry) => (
                  <Cell
                    key={entry.dateKey}
                    fill={
                      entry.sessions === 0
                        ? zeroBarFill
                        : entry.isToday
                          ? todayFill
                          : activeFill
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          ) : (
            <AreaChart
              data={weeklyData}
              margin={{ top: 8, right: 10, left: -18, bottom: 0 }}
            >
              <defs>
                <linearGradient id="consistencyFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={todayFill} stopOpacity={0.34} />
                  <stop offset="95%" stopColor={todayFill} stopOpacity={0.03} />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke={gridStroke}
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fill: tickFill, fontSize: 11, fontWeight: 500 }}
                axisLine={{ stroke: axisStroke }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                ticks={[0, 50, 100]}
                tickFormatter={(v: number) => `${v}%`}
                tick={{ fill: tickFill, fontSize: 11, fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
              />
              <ReferenceLine
                y={71}
                stroke={isDark ? 'rgba(52, 211, 153, 0.55)' : 'rgba(5, 150, 105, 0.55)'}
                strokeDasharray="4 4"
              />
              <Tooltip
                cursor={{ stroke: isDark ? 'rgba(129, 140, 248, 0.55)' : 'rgba(79, 70, 229, 0.4)', strokeWidth: 1 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const point = payload[0].payload as WeeklyPoint;
                  return (
                    <div className="liquid-glass-strong rounded-xl! px-3.5 py-2.5 text-xs tabular-nums">
                      <div className="font-extrabold text-slate-900 dark:text-white">
                        {point.label} ({point.rangeLabel})
                      </div>
                      <div className="mt-1 ui-accent-text font-bold">
                        {point.consistency}% consistency ({point.activeDays}/7 days)
                      </div>
                      <div className="mt-0.5 text-slate-600 dark:text-slate-300">
                        {point.sessions} total completion{point.sessions === 1 ? '' : 's'}
                      </div>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="consistency"
                stroke={todayFill}
                strokeWidth={2.5}
                fill="url(#consistencyFill)"
                dot={{ r: 4, fill: isDark ? '#0f172a' : '#ffffff', stroke: todayFill, strokeWidth: 2 }}
                activeDot={{ r: 5, fill: '#e879f9', stroke: isDark ? '#0f172a' : '#ffffff', strokeWidth: 2 }}
              />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>

      <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
        {range === 'month'
          ? monthlyTotalSessions === 0
            ? `No completions logged in ${monthTitle} yet. Hover any day to inspect daily counts.`
            : 'Daily completions across the month (indigo bar marks today; dashed line shows active-day average).'
          : range === '7d'
            ? `Daily completions logged over the past 7 days (dashed line marks your ${dailyGoal}/day goal).`
            : 'Share of days studied per 7-day block (dashed line marks a 5-day/week target).'}
      </p>
    </section>
  );
}
