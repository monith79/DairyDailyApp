import React, { useMemo, useState } from 'react';
import { useDiary } from '../context/DiaryContext';
import { formatDateISO } from '../types/diary';
import { VaultLockScreen } from './VaultLockScreen';

export const InsightsView: React.FC = () => {
  const { entriesMap, profile, vaultLocked } = useDiary();
  const [windowDays, setWindowDays] = useState<7 | 14 | 30>(14);

  const series = useMemo(() => {
    const today = new Date();
    const list: {
      date: string;
      shortLabel: string;
      moodScore: number;
      exerciseMinutes: number;
      caloriesIn: number;
      waterGlasses: number;
      activities: string[];
    }[] = [];

    for (let i = windowDays - 1; i >= 0; i--) {
      const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const iso = formatDateISO(dt);
      const entry = entriesMap[iso];
      list.push({
        date: iso,
        shortLabel: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        moodScore: entry && !entry.locked ? entry.moodScore : 0,
        exerciseMinutes: entry && !entry.locked ? entry.exerciseMinutes : 0,
        caloriesIn: entry && !entry.locked ? entry.caloriesIn : 0,
        waterGlasses: entry && !entry.locked ? entry.waterGlasses : 0,
        activities: entry && !entry.locked ? entry.activities.map((a) => a.label) : [],
      });
    }
    return list;
  }, [entriesMap, windowDays]);

  const stats = useMemo(() => {
    const moodDays = series.filter((d) => d.moodScore > 0);
    const avgMood =
      moodDays.length > 0
        ? (moodDays.reduce((s, d) => s + d.moodScore, 0) / moodDays.length).toFixed(1)
        : '—';
    const totalExercise = series.reduce((s, d) => s + d.exerciseMinutes, 0);
    const activeDays = series.filter((d) => d.exerciseMinutes > 0).length;
    const calDays = series.filter((d) => d.caloriesIn > 0);
    const avgCalories =
      calDays.length > 0
        ? Math.round(calDays.reduce((s, d) => s + d.caloriesIn, 0) / calDays.length)
        : 0;
    const waterDays = series.filter((d) => d.waterGlasses > 0);
    const avgWater =
      waterDays.length > 0
        ? (waterDays.reduce((s, d) => s + d.waterGlasses, 0) / waterDays.length).toFixed(1)
        : '0';

    const activityCounts = new Map<string, number>();
    for (const day of series) {
      for (const label of day.activities) {
        activityCounts.set(label, (activityCounts.get(label) || 0) + 1);
      }
    }
    const topActivities = Array.from(activityCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    return { avgMood, totalExercise, activeDays, avgCalories, avgWater, topActivities };
  }, [series]);

  if (vaultLocked) {
    return <VaultLockScreen />;
  }

  // Build SVG polyline points for mood trend
  const chartW = 560;
  const chartH = 150;
  const padX = 16;
  const padY = 16;
  const moodPoints = series
    .map((d, idx) => {
      if (d.moodScore <= 0) return null;
      const x =
        padX + (series.length > 1 ? (idx / (series.length - 1)) * (chartW - padX * 2) : 0);
      const y = chartH - padY - ((d.moodScore - 1) / 4) * (chartH - padY * 2);
      return { x, y, date: d.shortLabel, score: d.moodScore };
    })
    .filter((p): p is { x: number; y: number; date: string; score: number } => p !== null);

  const maxEx = Math.max(profile.dailyExerciseGoal, ...series.map((d) => d.exerciseMinutes), 30);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Wellness Trends · Last {windowDays} days
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Insights & Patterns
          </h1>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 self-start sm:self-auto">
          {([7, 14, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setWindowDays(days)}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                windowDays === days
                  ? 'bg-slate-900 dark:bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {days} days
            </button>
          ))}
        </div>
      </div>

      {/* 4-column overview metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Average Mood</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {stats.avgMood}
            {stats.avgMood !== '—' && <span className="text-sm text-slate-400"> / 5</span>}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Exercise</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {stats.totalExercise} <span className="text-sm text-slate-400">min</span>
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Across {stats.activeDays} active {stats.activeDays === 1 ? 'day' : 'days'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Avg Daily Calories</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {stats.avgCalories.toLocaleString()}{' '}
            <span className="text-sm text-slate-400">kcal</span>
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Avg Water Intake</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {stats.avgWater} <span className="text-sm text-slate-400">glasses</span>
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Mood Trajectory */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Mood Trajectory
            </h2>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">Scale 1–5</span>
          </div>

          {moodPoints.length === 0 ? (
            <p className="mt-8 mb-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Log mood check-ins to visualize your emotional rhythm over time.
            </p>
          ) : (
            <div className="mt-4">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="w-full h-44 overflow-visible"
                role="img"
                aria-label="Mood trajectory chart"
              >
                {[1, 2, 3, 4, 5].map((level) => {
                  const y = chartH - padY - ((level - 1) / 4) * (chartH - padY * 2);
                  return (
                    <line
                      key={level}
                      x1={padX}
                      x2={chartW - padX}
                      y1={y}
                      y2={y}
                      stroke="currentColor"
                      strokeDasharray="3 4"
                      className="text-slate-200 dark:text-slate-800"
                    />
                  );
                })}
                {moodPoints.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    className="text-blue-600 dark:text-blue-400"
                    points={moodPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                  />
                )}
                {moodPoints.map((p) => (
                  <circle
                    key={p.date}
                    cx={p.x}
                    cy={p.y}
                    r="4.5"
                    className="fill-blue-600 dark:fill-blue-400 stroke-white dark:stroke-slate-900"
                    strokeWidth="2"
                  >
                    <title>{`${p.date}: ${p.score}/5`}</title>
                  </circle>
                ))}
              </svg>
              <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-slate-400 tabular-nums">
                <span>{series[0]?.shortLabel}</span>
                <span>{series[Math.floor(series.length / 2)]?.shortLabel}</span>
                <span>{series[series.length - 1]?.shortLabel}</span>
              </div>
            </div>
          )}
        </section>

        {/* Top Activities */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Frequent Activities
          </h2>
          {stats.topActivities.length === 0 ? (
            <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
              Your most frequent daily activities will appear here once logged.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {stats.topActivities.map(([label, count]) => {
                const pct = Math.round((count / Math.max(1, stats.topActivities[0][1])) * 100);
                return (
                  <div key={label}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {label}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {count} {count === 1 ? 'day' : 'days'}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-600 dark:bg-blue-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Exercise Minutes Bar Chart */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Daily Exercise Minutes
          </h2>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Target {profile.dailyExerciseGoal} min / day
          </span>
        </div>

        <div className="mt-5 flex items-end gap-1.5 h-36">
          {series.map((d) => {
            const pct = Math.max(4, Math.round((d.exerciseMinutes / maxEx) * 100));
            const metGoal = d.exerciseMinutes >= profile.dailyExerciseGoal;
            return (
              <div
                key={d.date}
                title={`${d.shortLabel}: ${d.exerciseMinutes} min`}
                className="flex-1 h-full flex flex-col justify-end items-center"
              >
                <div
                  className={`w-full rounded-t-md transition-colors ${
                    d.exerciseMinutes === 0
                      ? 'bg-slate-100 dark:bg-slate-800'
                      : metGoal
                      ? 'bg-emerald-600 dark:bg-emerald-400'
                      : 'bg-blue-500 dark:bg-blue-500/80'
                  }`}
                  style={{ height: `${d.exerciseMinutes === 0 ? 4 : pct}%` }}
                />
              </div>
            );
          })}
        </div>
        <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-slate-400 tabular-nums">
          <span>{series[0]?.shortLabel}</span>
          <span>{series[series.length - 1]?.shortLabel}</span>
        </div>
      </section>
    </div>
  );
};
