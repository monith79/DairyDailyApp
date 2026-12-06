import React, { useMemo } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDateISO, getTodayISO, type DiaryEntry } from '../types/diary';

interface DateStripProps {
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  entriesMap: Record<string, DiaryEntry>;
}

function addDays(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + delta);
  return formatDateISO(dt);
}

export const DateStrip: React.FC<DateStripProps> = ({
  selectedDate,
  onSelectDate,
  entriesMap,
}) => {
  const todayIso = getTodayISO();

  const days = useMemo(() => {
    const result: { iso: string; weekday: string; dayNum: string; hasEntry: boolean }[] = [];
    // Show 11-day window ending 2 days after selectedDate (clamped reasonably)
    for (let offset = -6; offset <= 4; offset++) {
      const iso = addDays(selectedDate, offset);
      const [y, m, d] = iso.split('-').map(Number);
      const dt = new Date(y, (m || 1) - 1, d || 1);
      const entry = entriesMap[iso];
      const hasEntry = Boolean(
        entry &&
          (entry.title ||
            entry.notes ||
            entry.moodCheckins.length > 0 ||
            entry.exercises.length > 0 ||
            entry.meals.length > 0 ||
            entry.activities.length > 0 ||
            entry.photoCount > 0 ||
            entry.locked)
      );
      result.push({
        iso,
        weekday: dt.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: String(d),
        hasEntry,
      });
    }
    return result;
  }, [selectedDate, entriesMap]);

  return (
    <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectDate(addDays(selectedDate, -7))}
            aria-label="Previous week"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onSelectDate(addDays(selectedDate, 7))}
            aria-label="Next week"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          {selectedDate !== todayIso && (
            <button
              type="button"
              onClick={() => onSelectDate(todayIso)}
              className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Jump to Today
            </button>
          )}
        </div>

        <label className="relative inline-flex items-center gap-2 min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors">
          <Calendar className="h-3.5 w-3.5 text-slate-500" />
          <span className="font-mono tabular-nums">{selectedDate}</span>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) onSelectDate(e.target.value);
            }}
            aria-label="Pick calendar date"
            className="absolute inset-0 opacity-0 cursor-pointer"
          />
        </label>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        {days.map((d) => {
          const isSelected = d.iso === selectedDate;
          const isToday = d.iso === todayIso;
          return (
            <button
              key={d.iso}
              type="button"
              onClick={() => onSelectDate(d.iso)}
              className={`flex flex-col items-center justify-center min-w-[54px] flex-1 min-h-[58px] rounded-xl px-2 py-1.5 transition-colors shrink-0 ${
                isSelected
                  ? 'bg-slate-900 dark:bg-blue-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span
                className={`text-[11px] font-medium ${
                  isSelected
                    ? 'text-slate-300 dark:text-blue-100'
                    : isToday
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {d.weekday}
              </span>
              <span className="font-mono text-sm font-semibold tabular-nums mt-0.5">
                {d.dayNum}
              </span>
              <span
                className={`mt-1 h-1 w-4 rounded-full ${
                  d.hasEntry
                    ? isSelected
                      ? 'bg-blue-400 dark:bg-white'
                      : 'bg-blue-600 dark:bg-blue-400'
                    : 'bg-transparent'
                }`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
};
