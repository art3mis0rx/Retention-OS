import { useMemo, useState } from 'react';
import {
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
import type { Concept, StreamId, Subject } from '../types';
import { conceptRetention, todayISO } from '../utils/scheduler';
import { getEffectiveSubjects, getSubjectsForStream } from '../utils/streams';

interface SubjectSuccessChartProps {
  concepts: Concept[];
  stream: StreamId;
  isDark?: boolean;
  onOpenCapture?: () => void;
}

interface SubjectStat {
  subject: Subject;
  count: number;
  mastered: number;
  stagesPassed: number;
  stagesTotal: number;
  cycleRate: number;
  masteryRate: number;
  rate: number;
  lapses: number;
  dueToday: number;
  avgRetention: number;
  statusLabel: 'Strong' | 'Building' | 'Needs focus' | 'No concepts';
  color: string;
}

function getStatusMeta(
  count: number,
  rate: number,
  isDark: boolean,
): { label: SubjectStat['statusLabel']; color: string } {
  if (count === 0) {
    return {
      label: 'No concepts',
      color: isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.14)',
    };
  }
  if (isDark) {
    if (rate >= 70) return { label: 'Strong', color: '#34d399' };
    if (rate >= 40) return { label: 'Building', color: '#fbbf24' };
    return { label: 'Needs focus', color: '#fb7185' };
  }
  if (rate >= 70) return { label: 'Strong', color: '#059669' };
  if (rate >= 40) return { label: 'Building', color: '#d97706' };
  return { label: 'Needs focus', color: '#e11d48' };
}

export function SubjectSuccessChart({
  concepts,
  stream,
  isDark = false,
  onOpenCapture,
}: SubjectSuccessChartProps) {
  const [mode, setMode] = useState<'cycle' | 'mastered'>('cycle');
  const today = todayISO();

  const { rows, overallRate, totalMastered, attentionSubject } = useMemo(() => {
    const activeSubjectList = getEffectiveSubjects(
      stream,
      concepts.map((c) => c.sub),
    );
    const stats: SubjectStat[] = activeSubjectList.map((subject) => {
      const items = concepts.filter((c) => c.sub === subject);
      const count = items.length;
      const mastered = items.filter((c) => c.k >= 4).length;
      const stagesPassed = items.reduce((sum, c) => sum + Math.min(4, Math.max(0, c.k)), 0);
      const stagesTotal = count * 4;
      const cycleRate = stagesTotal > 0 ? Math.round((stagesPassed / stagesTotal) * 100) : 0;
      const masteryRate = count > 0 ? Math.round((mastered / count) * 100) : 0;
      const rate = mode === 'cycle' ? cycleRate : masteryRate;
      const lapses = items.reduce((sum, c) => sum + (c.rc || 0), 0);
      const dueToday = items.filter((c) => c.k < 4 && c.due && c.due <= today).length;
      const avgRetention =
        count > 0
          ? Math.round(
              items.reduce((sum, c) => sum + conceptRetention(c), 0) / count,
            )
          : 0;
      const { label, color } = getStatusMeta(count, rate, isDark);

      return {
        subject,
        count,
        mastered,
        stagesPassed,
        stagesTotal,
        cycleRate,
        masteryRate,
        rate,
        lapses,
        dueToday,
        avgRetention,
        statusLabel: label,
        color,
      };
    });

    const totalConcepts = concepts.length;
    const totalM = concepts.filter((c) => c.k >= 4).length;
    const totalStagesPassed = concepts.reduce(
      (sum, c) => sum + Math.min(4, Math.max(0, c.k)),
      0,
    );
    const overall =
      totalConcepts === 0
        ? 0
        : mode === 'cycle'
          ? Math.round((totalStagesPassed / (totalConcepts * 4)) * 100)
          : Math.round((totalM / totalConcepts) * 100);

    const activeSubjects = stats.filter((s) => s.count > 0);
    const weakest = activeSubjects.length
      ? [...activeSubjects].sort(
          (a, b) =>
            a.rate - b.rate ||
            b.lapses - a.lapses ||
            a.avgRetention - b.avgRetention,
        )[0]
      : null;

    return {
      rows: stats,
      overallRate: overall,
      totalMastered: totalM,
      attentionSubject: weakest && weakest.rate < 70 ? weakest : null,
    };
  }, [concepts, stream, mode, today, isDark]);

  if (concepts.length === 0) {
    const sampleSubjectNames = getSubjectsForStream(stream).slice(0, 3).join(', ');
    return (
      <section className="liquid-glass p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              1-3-7-21 success by subject
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Capture concepts across {sampleSubjectNames} to see which subjects need more attention.
            </p>
          </div>
          {onOpenCapture && (
            <button
              type="button"
              onClick={onOpenCapture}
              className="min-h-[40px] self-start sm:self-auto ui-btn-secondary px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Capture concept
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="liquid-glass p-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-4">
        <div className="min-w-0">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            1-3-7-21 success by subject
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <span className="font-bold text-slate-900 dark:text-white">
              {overallRate}% {mode === 'cycle' ? 'cycle completion' : 'fully mastered'}
            </span>
            <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
            <span>
              {totalMastered} / {concepts.length} finished all 4 stages
            </span>
            {attentionSubject && (
              <>
                <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
                <span
                  className="font-bold"
                  style={{ color: attentionSubject.color }}
                >
                  Needs focus: {attentionSubject.subject} ({attentionSubject.rate}%)
                </span>
              </>
            )}
          </div>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 ui-segmented self-start shrink-0"
          role="tablist"
          aria-label="Subject completion metric"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'cycle'}
            data-active={mode === 'cycle'}
            onClick={() => setMode('cycle')}
            className="min-h-[34px] px-3 py-1 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cycle progress
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'mastered'}
            data-active={mode === 'mastered'}
            onClick={() => setMode('mastered')}
            className="min-h-[34px] px-3 py-1 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
          >
            Mastered only
          </button>
        </div>
      </div>

      <div
        className="w-full min-w-0"
        style={{ height: `${Math.max(224, rows.length * 42)}px` }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ top: 6, right: 16, left: 4, bottom: 0 }}
            barCategoryGap="24%"
          >
            <CartesianGrid
              stroke={isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(15, 23, 42, 0.10)'}
              strokeDasharray="3 3"
              horizontal={false}
            />
            <XAxis
              type="number"
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tickFormatter={(v: number) => `${v}%`}
              tick={{ fill: isDark ? '#cbd5e1' : '#475569', fontSize: 11, fontWeight: 500 }}
              axisLine={{ stroke: isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.14)' }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="subject"
              width={118}
              tick={{ fill: isDark ? '#f1f5f9' : '#0f172a', fontSize: 12, fontWeight: 700 }}
              axisLine={false}
              tickLine={false}
            />
            <ReferenceLine
              x={70}
              stroke={isDark ? 'rgba(52, 211, 153, 0.55)' : 'rgba(5, 150, 105, 0.55)'}
              strokeDasharray="4 4"
            />
            <Tooltip
              cursor={{ fill: isDark ? 'rgba(129, 140, 248, 0.14)' : 'rgba(79, 70, 229, 0.08)' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const item = payload[0].payload as SubjectStat;
                return (
                  <div className="liquid-glass-strong rounded-xl! px-3.5 py-3 text-xs tabular-nums space-y-1.5 min-w-[200px]">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-extrabold text-slate-900 dark:text-white">{item.subject}</span>
                      <span
                        className="font-bold"
                        style={{
                          color:
                            item.count === 0
                              ? isDark
                                ? '#94a3b8'
                                : '#64748b'
                              : item.color,
                        }}
                      >
                        {item.statusLabel}
                      </span>
                    </div>

                    {item.count === 0 ? (
                      <p className="text-slate-600 dark:text-slate-300">No concepts logged yet.</p>
                    ) : (
                      <div className="space-y-1 text-slate-600 dark:text-slate-300">
                        <div className="flex items-center justify-between gap-4">
                          <span>1-3-7-21 progress</span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {item.cycleRate}% ({item.stagesPassed}/{item.stagesTotal} stages)
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span>Mastered (Day 21 done)</span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {item.mastered}/{item.count} ({item.masteryRate}%)
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span>Avg retention</span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {item.avgRetention}%
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span>Resets (forgot)</span>
                          <span
                            className={`font-bold ${
                              item.lapses > 0
                                ? 'text-rose-700 dark:text-rose-300'
                                : 'text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {item.lapses}
                          </span>
                        </div>
                        {item.dueToday > 0 && (
                          <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-900/10 dark:border-white/12">
                            <span>Due today</span>
                            <span className="font-bold text-amber-700 dark:text-amber-300">
                              {item.dueToday} review{item.dueToday === 1 ? '' : 's'}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              }}
            />
            <Bar
              dataKey="rate"
              radius={[0, 6, 6, 0]}
              maxBarSize={20}
              background={{
                fill: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.06)',
                radius: 6,
              }}
            >
              {rows.map((entry) => (
                <Cell key={entry.subject} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Unboxed Dual-Coded Status Key & Per-Subject Counts */}
      <div className="mt-4 pt-3.5 border-t border-slate-900/10 dark:border-white/12 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-emerald-700 dark:text-emerald-300 font-bold">70%+ Strong</span>
          <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
          <span className="text-amber-700 dark:text-amber-300 font-bold">40–69% Building</span>
          <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
          <span className="text-rose-700 dark:text-rose-300 font-bold">&lt;40% Needs focus</span>
        </div>
        <span>Dashed line marks 70% mastery benchmark</span>
      </div>
    </section>
  );
}
