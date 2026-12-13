import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, toISO, todayISO } from '../utils/scheduler';

interface StudyIntensityHeatmapProps {
  log: Record<string, number>;
  dailyGoal: number;
}

type HeatmapView = 'month' | 'quarter';
type IntensityLevel = 0 | 1 | 2 | 3 | 4;

interface DayCell {
  dateKey: string;
  dayNum: number;
  weekdayIndex: number;
  weekdayLabel: string;
  fullDate: string;
  sessions: number;
  level: IntensityLevel;
  intensityName: string;
  isToday: boolean;
  isFuture: boolean;
  inCurrentMonth: boolean;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTH_SHORT = [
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
const MONTH_FULL = [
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

const LEVEL_STYLES: Record<
  IntensityLevel,
  { cell: string; text: string; label: string; dotText: string }
> = {
  0: {
    cell: 'bg-white/45 border-slate-900/10 hover:border-slate-900/25 dark:bg-white/8 dark:border-white/12 dark:hover:border-white/30',
    text: 'text-slate-600 dark:text-slate-300',
    label: 'Rest day',
    dotText: 'text-slate-600 dark:text-slate-300',
  },
  1: {
    cell: 'bg-emerald-500/20 border-emerald-600/25 hover:border-emerald-600/55 dark:bg-emerald-500/20 dark:border-emerald-400/30 dark:hover:border-emerald-400/60',
    text: 'text-emerald-950 dark:text-emerald-200',
    label: 'Light',
    dotText: 'text-emerald-700 dark:text-emerald-300',
  },
  2: {
    cell: 'bg-emerald-500/42 border-emerald-600/40 hover:border-emerald-700/70 dark:bg-emerald-500/40 dark:border-emerald-400/50 dark:hover:border-emerald-300/80',
    text: 'text-emerald-950 dark:text-emerald-100',
    label: 'Steady',
    dotText: 'text-emerald-700 dark:text-emerald-300',
  },
  3: {
    cell: 'bg-emerald-600/75 border-emerald-700/60 hover:border-emerald-800 dark:bg-emerald-500/72 dark:border-emerald-300/60 dark:hover:border-emerald-200',
    text: 'text-white',
    label: 'Strong',
    dotText: 'text-emerald-700 dark:text-emerald-300',
  },
  4: {
    cell: 'bg-emerald-600 border-emerald-700 hover:border-emerald-900 dark:bg-emerald-500 dark:border-emerald-300 dark:hover:border-emerald-100',
    text: 'text-white dark:text-slate-950',
    label: 'Goal met',
    dotText: 'text-emerald-700 dark:text-emerald-300',
  },
};

function parseLocalISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function getIntensityLevel(sessions: number, dailyGoal: number): IntensityLevel {
  if (sessions <= 0) return 0;
  const goal = Math.max(1, dailyGoal);
  const ratio = sessions / goal;
  if (ratio >= 1) return 4;
  if (ratio >= 0.7) return 3;
  if (ratio >= 0.4) return 2;
  return 1;
}

function buildDayCell(
  date: Date,
  todayKey: string,
  log: Record<string, number>,
  dailyGoal: number,
  inCurrentMonth: boolean,
): DayCell {
  const dateKey = toISO(date);
  const sessions = log[dateKey] || 0;
  const isToday = dateKey === todayKey;
  const isFuture = dateKey > todayKey;
  const level: IntensityLevel = isFuture
    ? 0
    : getIntensityLevel(sessions, dailyGoal);

  return {
    dateKey,
    dayNum: date.getDate(),
    weekdayIndex: date.getDay(),
    weekdayLabel: WEEKDAY_SHORT[date.getDay()],
    fullDate: `${MONTH_SHORT[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`,
    sessions,
    level,
    intensityName: isFuture ? 'Upcoming' : LEVEL_STYLES[level].label,
    isToday,
    isFuture,
    inCurrentMonth,
  };
}

export function StudyIntensityHeatmap({
  log,
  dailyGoal,
}: StudyIntensityHeatmapProps) {
  const [view, setView] = useState<HeatmapView>('month');
  const [monthOffset, setMonthOffset] = useState(0);
  const [inspectedDateKey, setInspectedDateKey] = useState<string | null>(null);

  const today = todayISO();
  const goal = Math.max(1, dailyGoal || 5);

  const {
    monthTitle,
    monthCells,
    monthStats,
    quarterWeeks,
    quarterMonthMarkers,
    quarterStats,
    cellByDate,
  } = useMemo(() => {
    const todayDate = parseLocalISO(today);
    const lookup = new Map<string, DayCell>();

    // 1. Selected Calendar Month Grid (Sun-Sat weeks)
    const targetMonth = new Date(
      todayDate.getFullYear(),
      todayDate.getMonth() + monthOffset,
      1,
    );
    const year = targetMonth.getFullYear();
    const monthIndex = targetMonth.getMonth();
    const firstWeekday = targetMonth.getDay(); // 0 = Sun
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const totalSlots = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

    const mCells: DayCell[] = [];
    let mActive = 0;
    let mSessions = 0;
    let mGoalDays = 0;
    let mPeak = 0;

    for (let slot = 0; slot < totalSlots; slot++) {
      const dayOffset = slot - firstWeekday + 1;
      const dt = new Date(year, monthIndex, dayOffset);
      const inMonth = dt.getMonth() === monthIndex;
      const cell = buildDayCell(dt, today, log, goal, inMonth);
      mCells.push(cell);
      lookup.set(cell.dateKey, cell);

      if (inMonth && !cell.isFuture) {
        if (cell.sessions > 0) mActive += 1;
        if (cell.sessions >= goal) mGoalDays += 1;
        mSessions += cell.sessions;
        if (cell.sessions > mPeak) mPeak = cell.sessions;
      }
    }

    // 2. Rolling 16-Week Overview Grid (Sun-Sat columns, ending on current week's Saturday)
    const weeksCount = 16;
    const todayWeekday = todayDate.getDay();
    const endOfThisWeek = addDays(today, 6 - todayWeekday);
    const gridStartKey = addDays(endOfThisWeek, -(weeksCount * 7 - 1));

    const qWeeks: DayCell[][] = [];
    const qMonthMarkers: { weekIndex: number; label: string }[] = [];
    let qActive = 0;
    let qSessions = 0;
    let qGoalDays = 0;
    let lastLabeledMonth = -1;

    for (let w = 0; w < weeksCount; w++) {
      const weekCol: DayCell[] = [];
      let monthShownForCol: number | null = null;

      for (let d = 0; d < 7; d++) {
        const key = addDays(gridStartKey, w * 7 + d);
        const dt = parseLocalISO(key);
        const cell = buildDayCell(dt, today, log, goal, true);
        weekCol.push(cell);
        lookup.set(cell.dateKey, cell);

        if (!cell.isFuture) {
          if (cell.sessions > 0) qActive += 1;
          if (cell.sessions >= goal) qGoalDays += 1;
          qSessions += cell.sessions;
        }

        if (dt.getDate() === 1) {
          monthShownForCol = dt.getMonth();
        }
      }

      if (w === 0) {
        const firstDt = parseLocalISO(weekCol[0].dateKey);
        lastLabeledMonth = firstDt.getMonth();
        qMonthMarkers.push({
          weekIndex: 0,
          label: MONTH_SHORT[firstDt.getMonth()],
        });
      } else if (
        monthShownForCol !== null &&
        monthShownForCol !== lastLabeledMonth
      ) {
        lastLabeledMonth = monthShownForCol;
        qMonthMarkers.push({
          weekIndex: w,
          label: MONTH_SHORT[monthShownForCol],
        });
      }

      qWeeks.push(weekCol);
    }

    return {
      monthTitle: `${MONTH_FULL[monthIndex]} ${year}`,
      monthCells: mCells,
      monthStats: {
        activeDays: mActive,
        totalSessions: mSessions,
        goalDays: mGoalDays,
        peak: mPeak,
      },
      quarterWeeks: qWeeks,
      quarterMonthMarkers: qMonthMarkers,
      quarterStats: {
        activeDays: qActive,
        totalSessions: qSessions,
        goalDays: qGoalDays,
      },
      cellByDate: lookup,
    };
  }, [log, monthOffset, today, goal]);

  const activeStats = view === 'month' ? monthStats : quarterStats;
  const inspectedCell: DayCell =
    (inspectedDateKey && cellByDate.get(inspectedDateKey)) ||
    cellByDate.get(today) ||
    buildDayCell(parseLocalISO(today), today, log, goal, true);

  const markerMap = useMemo(() => {
    const map = new Map<number, string>();
    quarterMonthMarkers.forEach((m) => map.set(m.weekIndex, m.label));
    return map;
  }, [quarterMonthMarkers]);

  return (
    <section className="liquid-glass p-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-4">
        <div className="min-w-0">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Study intensity calendar
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <span className="font-bold text-emerald-700 dark:text-emerald-300">
              {activeStats.activeDays} active{' '}
              {activeStats.activeDays === 1 ? 'day' : 'days'}
            </span>
            <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
            <span>
              {activeStats.totalSessions} review
              {activeStats.totalSessions === 1 ? '' : 's'}
            </span>
            <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
            <span>
              {activeStats.goalDays} goal{' '}
              {activeStats.goalDays === 1 ? 'day' : 'days'} ({goal}+/day)
            </span>
          </div>
        </div>

        {/* View Switcher */}
        <div
          className="inline-flex items-center gap-1 p-1 ui-segmented self-start shrink-0"
          role="tablist"
          aria-label="Study intensity calendar view"
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === 'month'}
            data-active={view === 'month'}
            onClick={() => setView('month')}
            className="min-h-[34px] px-3 py-1 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
          >
            Month
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'quarter'}
            data-active={view === 'quarter'}
            onClick={() => setView('quarter')}
            className="min-h-[34px] px-3 py-1 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
          >
            16 weeks
          </button>
        </div>
      </div>

      {/* Month Calendar View */}
      {view === 'month' ? (
        <div>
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
              {monthOffset < 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMonthOffset(0);
                    setInspectedDateKey(today);
                  }}
                  className="min-h-[34px] ml-1 px-3 ui-btn-tonal text-[11px] font-bold whitespace-nowrap cursor-pointer"
                >
                  Today
                </button>
              )}
            </div>

            {monthStats.peak > 0 && (
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                Best day: {monthStats.peak} review
                {monthStats.peak === 1 ? '' : 's'}
              </span>
            )}
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 mb-1.5">
            {WEEKDAY_SHORT.map((day) => (
              <div
                key={day}
                className="text-center text-[11px] font-bold text-slate-600 dark:text-slate-300 py-1"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Calendar Day Cells */}
          <div
            className="grid grid-cols-7 gap-1.5"
            onMouseLeave={() => setInspectedDateKey(null)}
          >
            {monthCells.map((cell) => {
              const style = LEVEL_STYLES[cell.level];
              const isSelected = inspectedCell.dateKey === cell.dateKey;

              if (!cell.inCurrentMonth) {
                return (
                  <div
                    key={cell.dateKey}
                    aria-hidden="true"
                    className="h-10 sm:h-11 ui-day-tile bg-white/15 dark:bg-white/4 border border-transparent opacity-45 flex items-center justify-center text-[11px] text-slate-500 dark:text-slate-400 tabular-nums select-none"
                  >
                    {cell.dayNum}
                  </div>
                );
              }

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onMouseEnter={() => setInspectedDateKey(cell.dateKey)}
                  onFocus={() => setInspectedDateKey(cell.dateKey)}
                  onClick={() => setInspectedDateKey(cell.dateKey)}
                  aria-label={`${cell.weekdayLabel}, ${cell.fullDate}: ${
                    cell.isFuture
                      ? 'Upcoming day'
                      : `${cell.sessions} review${cell.sessions === 1 ? '' : 's'}, ${cell.intensityName}`
                  }`}
                  className={`relative h-10 sm:h-11 ui-day-tile border flex flex-col items-center justify-center tabular-nums cursor-pointer focus-visible:outline-2 focus-visible:outline-indigo-600 focus-visible:outline-offset-1 ${
                    cell.isFuture
                      ? 'bg-white/20 border-slate-900/[0.06] text-slate-400 dark:bg-white/[0.03] dark:border-white/[0.06] dark:text-slate-500'
                      : `${style.cell} ${style.text}`
                  } ${
                    cell.isToday
                      ? 'ring-2 ring-indigo-600 dark:ring-indigo-400 ring-offset-1 ring-offset-white/70 dark:ring-offset-slate-900'
                      : isSelected
                        ? 'ring-1 ring-slate-900/50 dark:ring-white/60'
                        : ''
                  }`}
                >
                  <span className="text-xs font-bold leading-none">
                    {cell.dayNum}
                  </span>
                  {!cell.isFuture && cell.sessions > 0 && (
                    <span className="mt-0.5 text-[10px] font-bold leading-none opacity-90">
                      {cell.sessions}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* Rolling 16-Week Panorama Grid */
        <div
          className="overflow-x-auto pb-1"
          onMouseLeave={() => setInspectedDateKey(null)}
        >
          <div className="min-w-[460px]">
            {/* Month Labels aligned above week columns */}
            <div className="grid grid-cols-[28px_repeat(16,minmax(0,1fr))] gap-1 mb-1.5 items-end">
              <div />
              {quarterWeeks.map((_, wIdx) => (
                <div
                  key={wIdx}
                  className="text-[10px] font-bold text-slate-600 dark:text-slate-300 truncate"
                >
                  {markerMap.get(wIdx) || ''}
                </div>
              ))}
            </div>

            {/* 7 Weekday Rows × 16 Week Columns */}
            <div className="space-y-1">
              {WEEKDAY_SHORT.map((dayLabel, rowIdx) => (
                <div
                  key={dayLabel}
                  className="grid grid-cols-[28px_repeat(16,minmax(0,1fr))] gap-1 items-center"
                >
                  <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 pr-1 text-right select-none">
                    {rowIdx === 1 || rowIdx === 3 || rowIdx === 5
                      ? dayLabel.slice(0, 3)
                      : ''}
                  </span>
                  {quarterWeeks.map((weekCol) => {
                    const cell = weekCol[rowIdx];
                    const style = LEVEL_STYLES[cell.level];
                    const isSelected = inspectedCell.dateKey === cell.dateKey;
                    return (
                      <button
                        key={cell.dateKey}
                        type="button"
                        onMouseEnter={() => setInspectedDateKey(cell.dateKey)}
                        onFocus={() => setInspectedDateKey(cell.dateKey)}
                        onClick={() => setInspectedDateKey(cell.dateKey)}
                        aria-label={`${cell.weekdayLabel}, ${cell.fullDate}: ${
                          cell.isFuture
                            ? 'Upcoming day'
                            : `${cell.sessions} review${cell.sessions === 1 ? '' : 's'}, ${cell.intensityName}`
                        }`}
                        className={`aspect-square w-full rounded-[5px] border transition-transform duration-150 hover:scale-110 cursor-pointer focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                          cell.isFuture
                            ? 'bg-white/20 border-slate-900/[0.06] dark:bg-white/[0.03] dark:border-white/[0.06]'
                            : style.cell
                        } ${
                          cell.isToday
                            ? 'ring-2 ring-indigo-600 dark:ring-indigo-400 ring-offset-1 ring-offset-white/70 dark:ring-offset-slate-900'
                            : isSelected
                              ? 'ring-1 ring-slate-900/55 dark:ring-white/60'
                              : ''
                        }`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Live Day Inspector Strip */}
      <div className="mt-4 pt-3.5 border-t border-slate-900/10 dark:border-white/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs tabular-nums">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
          <span className="font-extrabold text-slate-900 dark:text-white">
            {inspectedCell.isToday ? 'Today · ' : ''}
            {inspectedCell.weekdayLabel}, {inspectedCell.fullDate}
          </span>
          <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">
            ·
          </span>
          {inspectedCell.isFuture ? (
            <span className="text-slate-600 dark:text-slate-300">Upcoming day</span>
          ) : (
            <>
              <span
                className={`font-bold ${LEVEL_STYLES[inspectedCell.level].dotText}`}
              >
                {inspectedCell.sessions} review
                {inspectedCell.sessions === 1 ? '' : 's'} ({inspectedCell.intensityName})
              </span>
              <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                {inspectedCell.sessions >= goal
                  ? `Goal reached (${inspectedCell.sessions}/${goal})`
                  : `${inspectedCell.sessions}/${goal} daily goal`}
              </span>
            </>
          )}
        </div>

        {/* Dual-Coded Intensity Legend */}
        <div
          className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0"
          aria-label={`Intensity scale from 0 to ${goal} or more daily reviews`}
        >
          <span>Rest</span>
          {([0, 1, 2, 3, 4] as IntensityLevel[]).map((lvl) => (
            <span
              key={lvl}
              title={
                lvl === 0
                  ? '0 reviews (Rest)'
                  : lvl === 4
                    ? `${goal}+ reviews (Goal met)`
                    : LEVEL_STYLES[lvl].label
              }
              className={`w-3.5 h-3.5 rounded-[4px] border ${LEVEL_STYLES[lvl].cell}`}
            />
          ))}
          <span>{goal}+ Goal</span>
        </div>
      </div>
    </section>
  );
}
