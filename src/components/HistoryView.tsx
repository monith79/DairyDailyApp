import React, { useMemo, useState } from 'react';
import { ChevronRight, Image as ImageIcon, Lock, Search, Trash2 } from 'lucide-react';
import { useDiary } from '../context/DiaryContext';
import { MOOD_OPTIONS, type MoodId } from '../types/diary';
import { VaultLockScreen } from './VaultLockScreen';

interface HistoryViewProps {
  onSelectEntry: (date: string) => void;
}

function formatReadableDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const HistoryView: React.FC<HistoryViewProps> = ({ onSelectEntry }) => {
  const { entriesList, photosByEntry, vaultLocked, removeEntry } = useDiary();
  const [query, setQuery] = useState('');
  const [moodFilter, setMoodFilter] = useState<'all' | MoodId>('all');
  const [confirmDeleteDate, setConfirmDeleteDate] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entriesList.filter((entry) => {
      if (moodFilter !== 'all') {
        const matchesMood =
          entry.moodCheckins.some((m) => m.moodId === moodFilter) ||
          entry.moodLabel.toLowerCase() === moodFilter;
        if (!matchesMood) return false;
      }
      if (!q) return true;
      const haystack = [
        entry.date,
        entry.title,
        entry.notes,
        entry.moodLabel,
        ...entry.activities.map((a) => a.label),
        ...entry.exercises.map((e) => `${e.type} ${e.note}`),
        ...entry.meals.map((m) => `${m.name} ${m.slot}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [entriesList, query, moodFilter]);

  if (vaultLocked) {
    return <VaultLockScreen />;
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Archive · <span className="font-mono tabular-nums">{entriesList.length}</span> logged{' '}
          {entriesList.length === 1 ? 'day' : 'days'}
        </p>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Diary History
        </h1>
      </div>

      {/* Search & Mood Filter */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes, workouts, meals, or activities..."
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setMoodFilter('all')}
            className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              moodFilter === 'all'
                ? 'bg-slate-900 dark:bg-blue-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            All Moods
          </button>
          {MOOD_OPTIONS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMoodFilter(m.id)}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                moodFilter === m.id
                  ? 'bg-slate-900 dark:bg-blue-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <p className="font-display text-lg font-medium text-slate-900 dark:text-slate-100">
            No matching diary entries
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {entriesList.length === 0
              ? 'Start logging your mood, exercise, or meals in Today to build your archive.'
              : 'Try adjusting your search keywords or mood filter.'}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.map((entry) => {
            const entryPhotos = photosByEntry[entry.date] || [];
            const firstThumb = entryPhotos[0]?.dataUrl;
            const isConfirming = confirmDeleteDate === entry.date;

            return (
              <div
                key={entry.date}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelectEntry(entry.date)}
                  className="flex-1 flex items-start gap-4 text-left min-w-0"
                >
                  {firstThumb && (
                    <img
                      src={firstThumb}
                      alt={entry.title || `Photo from ${entry.date}`}
                      referrerPolicy="no-referrer"
                      className="h-16 w-20 rounded-xl object-cover shrink-0 bg-slate-100 dark:bg-slate-800"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                        {formatReadableDate(entry.date)}
                      </span>
                      {entry.moodLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-blue-600 dark:text-blue-400">
                            {entry.moodLabel} ({entry.moodScore}/5)
                          </span>
                        </>
                      )}
                      {entry.isEncrypted && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Lock className="h-3 w-3" /> Encrypted
                          </span>
                        </>
                      )}
                    </div>

                    <p className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {entry.title || 'Untitled Daily Entry'}
                    </p>

                    {entry.notes && (
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                        {entry.notes}
                      </p>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{entry.exerciseMinutes} min exercise</span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.caloriesIn.toLocaleString()} kcal</span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.waterGlasses} water</span>
                      {entry.photoCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <ImageIcon className="h-3 w-3" /> {entry.photoCount}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </button>

                <div className="flex items-center justify-end gap-2 shrink-0">
                  {isConfirming ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          void removeEntry(entry.date);
                          setConfirmDeleteDate(null);
                        }}
                        className="min-h-[38px] rounded-lg bg-rose-600 px-3 text-xs font-medium text-white hover:bg-rose-700"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDate(null)}
                        className="min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDate(entry.date)}
                        aria-label={`Delete entry for ${entry.date}`}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectEntry(entry.date)}
                        aria-label={`Open entry for ${entry.date}`}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
