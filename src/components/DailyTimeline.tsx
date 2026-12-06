import React, { useMemo } from 'react';
import {
  Activity,
  Camera,
  Clock,
  Dumbbell,
  Smile,
  Sunrise,
  Sun,
  Sunset,
  Moon,
  Utensils,
} from 'lucide-react';
import type { DiaryEntry, DiaryPhoto } from '../types/diary';
import {
  computeEndTime,
  formatDurationLabel,
  formatTime12h,
  getDayPeriod,
  type DayPeriod,
} from '../lib/timeUtils';

interface DailyTimelineProps {
  entry: DiaryEntry;
  photos: DiaryPhoto[];
  onSwitchToEdit: () => void;
}

interface TimelineEvent {
  id: string;
  time: string; // HH:mm
  endTime?: string;
  durationMinutes?: number;
  kind: 'mood' | 'activity' | 'exercise' | 'meal' | 'photo';
  title: string;
  subtitle?: string;
  note?: string;
  thumbnail?: string;
}

const PERIOD_META: Record<
  DayPeriod,
  { label: string; range: string; icon: React.FC<{ className?: string }> }
> = {
  morning: { label: 'Morning', range: '5:00 AM – 11:59 AM', icon: Sunrise },
  afternoon: { label: 'Afternoon', range: '12:00 PM – 4:59 PM', icon: Sun },
  evening: { label: 'Evening', range: '5:00 PM – 8:59 PM', icon: Sunset },
  night: { label: 'Night', range: '9:00 PM – 4:59 AM', icon: Moon },
};

const PERIOD_ORDER: DayPeriod[] = ['morning', 'afternoon', 'evening', 'night'];

const KIND_STYLE: Record<
  TimelineEvent['kind'],
  { label: string; icon: React.FC<{ className?: string }>; colorClass: string }
> = {
  mood: {
    label: 'Mood',
    icon: Smile,
    colorClass: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
  },
  activity: {
    label: 'Activity',
    icon: Activity,
    colorClass: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60',
  },
  exercise: {
    label: 'Exercise',
    icon: Dumbbell,
    colorClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
  },
  meal: {
    label: 'Meal',
    icon: Utensils,
    colorClass: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60',
  },
  photo: {
    label: 'Photo',
    icon: Camera,
    colorClass: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
  },
};

export const DailyTimeline: React.FC<DailyTimelineProps> = ({
  entry,
  photos,
  onSwitchToEdit,
}) => {
  const { events, grouped, totalTrackedMinutes, activeSpan } = useMemo(() => {
    const list: TimelineEvent[] = [];

    for (const m of entry.moodCheckins) {
      list.push({
        id: `m_${m.id}`,
        time: m.time || '09:00',
        kind: 'mood',
        title: `Felt ${m.label}`,
        subtitle: `Rating ${m.score}/5`,
        note: m.note || undefined,
      });
    }

    for (const a of entry.activities) {
      const dur = a.durationMinutes && a.durationMinutes > 0 ? a.durationMinutes : undefined;
      list.push({
        id: `a_${a.id}`,
        time: a.time || '09:00',
        endTime: dur ? computeEndTime(a.time || '09:00', dur) : undefined,
        durationMinutes: dur,
        kind: 'activity',
        title: a.label,
        subtitle: dur ? formatDurationLabel(dur) : a.category || 'Activity',
      });
    }

    for (const ex of entry.exercises) {
      list.push({
        id: `ex_${ex.id}`,
        time: ex.time || '08:00',
        endTime: computeEndTime(ex.time || '08:00', ex.minutes),
        durationMinutes: ex.minutes,
        kind: 'exercise',
        title: ex.type,
        subtitle: `${formatDurationLabel(ex.minutes)} · ${ex.intensity} · ${ex.calories} kcal`,
        note: ex.note || undefined,
      });
    }

    for (const meal of entry.meals) {
      const protein = meal.proteinGrams ? ` · ${meal.proteinGrams}g protein` : '';
      list.push({
        id: `f_${meal.id}`,
        time: meal.time || '12:00',
        kind: 'meal',
        title: `${meal.slot}: ${meal.name}`,
        subtitle: `${meal.calories} kcal${protein}`,
        note: meal.note || undefined,
      });
    }

    for (const photo of photos) {
      if (photo.locked) continue;
      const dt = new Date(photo.createdAtMs);
      const hhmm = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
      list.push({
        id: `p_${photo.id}`,
        time: hhmm,
        kind: 'photo',
        title: photo.caption || 'Photo moment captured',
        subtitle: 'Attachment',
        thumbnail: photo.dataUrl,
      });
    }

    list.sort((a, b) => a.time.localeCompare(b.time));

    const buckets: Record<DayPeriod, TimelineEvent[]> = {
      morning: [],
      afternoon: [],
      evening: [],
      night: [],
    };
    for (const ev of list) {
      buckets[getDayPeriod(ev.time)].push(ev);
    }

    const activityMins = entry.activities.reduce((s, a) => s + (a.durationMinutes || 0), 0);
    const totalMins = activityMins + entry.exerciseMinutes;
    const span =
      list.length >= 2
        ? `${formatTime12h(list[0].time)} – ${formatTime12h(list[list.length - 1].time)}`
        : list.length === 1
        ? formatTime12h(list[0].time)
        : '—';

    return {
      events: list,
      grouped: buckets,
      totalTrackedMinutes: totalMins,
      activeSpan: span,
    };
  }, [entry, photos]);

  if (events.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
        <Clock className="mx-auto h-7 w-7 text-slate-400" />
        <h2 className="mt-3 font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          No timestamped moments yet
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Log a mood check-in, activity, workout, or meal with its time to see your complete
          hour-by-hour daily timeline here.
        </p>
        <button
          type="button"
          onClick={onSwitchToEdit}
          className="mt-5 inline-flex min-h-[42px] items-center justify-center rounded-xl bg-slate-900 dark:bg-blue-600 px-4 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors"
        >
          Log First Moment
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Daily Time Summary Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Logged Day Span</p>
            <p className="mt-1 font-mono text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {activeSpan}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Tracked Time (Activities & Exercise)</p>
            <p className="mt-1 font-mono text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {totalTrackedMinutes > 0 ? formatDurationLabel(totalTrackedMinutes) : 'No durations logged'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Timestamped Moments</p>
            <p className="mt-1 font-mono text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {events.length} {events.length === 1 ? 'event' : 'events'}
            </p>
          </div>
        </div>

        {/* Time-of-Day Distribution */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {PERIOD_ORDER.map((period) => {
            const meta = PERIOD_META[period];
            const Icon = meta.icon;
            const count = grouped[period].length;
            const periodMins = grouped[period].reduce((s, e) => s + (e.durationMinutes || 0), 0);
            return (
              <div
                key={period}
                className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3"
              >
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-medium">{meta.label}</span>
                  <Icon className="h-3.5 w-3.5 text-slate-400" />
                </div>
                <p className="mt-1.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {count} {count === 1 ? 'entry' : 'entries'}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {periodMins > 0 ? formatDurationLabel(periodMins) : meta.range}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Period-Grouped Chronological Feed */}
      <div className="space-y-5">
        {PERIOD_ORDER.map((period) => {
          const items = grouped[period];
          if (items.length === 0) return null;
          const meta = PERIOD_META[period];
          const PeriodIcon = meta.icon;

          return (
            <section
              key={period}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6"
            >
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <PeriodIcon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    {meta.label}
                  </h2>
                </div>
                <span className="font-mono text-xs text-slate-400 tabular-nums">{meta.range}</span>
              </div>

              <ol className="mt-4 space-y-4">
                {items.map((ev) => {
                  const style = KIND_STYLE[ev.kind];
                  const KindIcon = style.icon;
                  return (
                    <li key={ev.id} className="flex items-start gap-3.5">
                      <div className="w-24 sm:w-28 shrink-0 pt-0.5">
                        <p className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatTime12h(ev.time)}
                        </p>
                        {ev.endTime && (
                          <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                            to {formatTime12h(ev.endTime)}
                          </p>
                        )}
                      </div>

                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-lg shrink-0 ${style.colorClass}`}
                      >
                        <KindIcon className="h-4 w-4" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {ev.title}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {style.label}
                            {ev.subtitle ? ` · ${ev.subtitle}` : ''}
                          </span>
                        </div>
                        {ev.note && (
                          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {ev.note}
                          </p>
                        )}
                        {ev.thumbnail && (
                          <img
                            src={ev.thumbnail}
                            alt={ev.title}
                            referrerPolicy="no-referrer"
                            className="mt-2 h-24 w-32 rounded-lg object-cover border border-slate-200 dark:border-slate-800"
                          />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
};
