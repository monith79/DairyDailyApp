import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Clock,
  Droplets,
  Dumbbell,
  FileDown,
  Image as ImageIcon,
  ListChecks,
  Minus,
  Plus,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { useDiary } from '../context/DiaryContext';
import { compressImageFile } from '../lib/imageUtils';
import { computeEndTime, formatDurationLabel, formatTime12h } from '../lib/timeUtils';
import {
  ACTIVITY_PRESETS,
  EXERCISE_TYPES,
  getCurrentTimeHHMM,
  getTodayISO,
  LIMITS,
  MOOD_OPTIONS,
  type DiaryPhoto,
  type ExerciseIntensity,
  type MealSlot,
  type MoodOption,
} from '../types/diary';
import { DailyTimeline } from './DailyTimeline';
import { DateStrip } from './DateStrip';
import { VaultLockScreen } from './VaultLockScreen';

interface TodayViewProps {
  onOpenExport: () => void;
}

const DEFAULT_MEAL_TIMES: Record<MealSlot, string> = {
  Breakfast: '08:00',
  Lunch: '12:30',
  Dinner: '19:00',
  Snack: '15:30',
};

function formatLongDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

const ProgressRing: React.FC<{ progress: number; strokeClass: string }> = ({
  progress,
  strokeClass,
}) => {
  const clamped = Math.max(0, Math.min(1, progress));
  const r = 16;
  const c = 2 * Math.PI * r;
  return (
    <svg className="h-10 w-10 -rotate-90 shrink-0" viewBox="0 0 40 40" aria-hidden="true">
      <circle
        cx="20"
        cy="20"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="3.5"
        className="text-slate-200 dark:text-slate-800"
      />
      <circle
        cx="20"
        cy="20"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - clamped)}
        className={strokeClass}
      />
    </svg>
  );
};

export const TodayView: React.FC<TodayViewProps> = ({ onOpenExport }) => {
  const {
    profile,
    entriesMap,
    entriesList,
    selectedDate,
    setSelectedDate,
    currentEntry,
    currentPhotos,
    vaultLocked,
    saveEntry,
    addPhoto,
    updatePhotoCaption,
    removePhoto,
    loadSampleDay,
    showToast,
  } = useDiary();

  const [viewMode, setViewMode] = useState<'logs' | 'timeline'>('logs');
  const [liveTime, setLiveTime] = useState<string>(() => getCurrentTimeHHMM());

  // Draft journal title & notes (debounced save)
  const [titleDraft, setTitleDraft] = useState(currentEntry.title);
  const [notesDraft, setNotesDraft] = useState(currentEntry.notes);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const saveTimerRef = useRef<number | null>(null);

  // Mood quick-checkin form
  const [selectedMood, setSelectedMood] = useState<MoodOption>(MOOD_OPTIONS[1]);
  const [moodTime, setMoodTime] = useState<string>(() => getCurrentTimeHHMM());
  const [moodNote, setMoodNote] = useState('');

  // Activity form with explicit time & duration
  const [customActivity, setCustomActivity] = useState('');
  const [activityTime, setActivityTime] = useState<string>(() => getCurrentTimeHHMM());
  const [activityDuration, setActivityDuration] = useState<string>('30');

  // Exercise form with start time
  const [showExerciseForm, setShowExerciseForm] = useState(false);
  const [exType, setExType] = useState<string>(EXERCISE_TYPES[0]);
  const [exTime, setExTime] = useState<string>(() => getCurrentTimeHHMM());
  const [exMinutes, setExMinutes] = useState('30');
  const [exIntensity, setExIntensity] = useState<ExerciseIntensity>('Moderate');
  const [exCalories, setExCalories] = useState('240');
  const [exNote, setExNote] = useState('');

  // Meal form with time
  const [showMealForm, setShowMealForm] = useState(false);
  const [mealSlot, setMealSlot] = useState<MealSlot>('Lunch');
  const [mealTime, setMealTime] = useState<string>(() => getCurrentTimeHHMM());
  const [mealName, setMealName] = useState('');
  const [mealCalories, setMealCalories] = useState('');
  const [mealProtein, setMealProtein] = useState('');
  const [mealNote, setMealNote] = useState('');

  // Photos
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<DiaryPhoto | null>(null);
  const [captionDraft, setCaptionDraft] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);

  // Live local clock update every 30s
  useEffect(() => {
    const timer = window.setInterval(() => {
      setLiveTime(getCurrentTimeHHMM());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Keep draft inputs in sync when switching dates or unlocking
  useEffect(() => {
    setTitleDraft(currentEntry.title);
    setNotesDraft(currentEntry.notes);
    setSaveState('idle');
    const now = getCurrentTimeHHMM();
    setMoodTime(now);
    setActivityTime(now);
    setExTime(now);
    setMealTime(now);
  }, [selectedDate, currentEntry.locked, currentEntry.title, currentEntry.notes]);

  const sortedMoods = useMemo(
    () => [...currentEntry.moodCheckins].sort((a, b) => a.time.localeCompare(b.time)),
    [currentEntry.moodCheckins]
  );

  const sortedActivities = useMemo(
    () => [...currentEntry.activities].sort((a, b) => a.time.localeCompare(b.time)),
    [currentEntry.activities]
  );

  const sortedExercises = useMemo(
    () => [...currentEntry.exercises].sort((a, b) => a.time.localeCompare(b.time)),
    [currentEntry.exercises]
  );

  const sortedMeals = useMemo(
    () => [...currentEntry.meals].sort((a, b) => a.time.localeCompare(b.time)),
    [currentEntry.meals]
  );

  const totalActivityMinutes = useMemo(
    () => currentEntry.activities.reduce((sum, a) => sum + (a.durationMinutes || 0), 0),
    [currentEntry.activities]
  );

  const totalMomentsCount =
    currentEntry.moodCheckins.length +
    currentEntry.activities.length +
    currentEntry.exercises.length +
    currentEntry.meals.length +
    currentPhotos.length;

  const scheduleJournalSave = (nextTitle: string, nextNotes: string) => {
    setSaveState('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      await saveEntry({
        ...currentEntry,
        title: nextTitle,
        notes: nextNotes,
      });
      setSaveState('saved');
    }, 550);
  };

  const handleLogMood = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentEntry.moodCheckins.length >= LIMITS.MOOD_CHECKINS_MAX) {
      showToast(`Maximum ${LIMITS.MOOD_CHECKINS_MAX} mood check-ins per day.`);
      return;
    }
    const chosenTime = moodTime || getCurrentTimeHHMM();
    const checkin = {
      id: `mc_${Date.now()}`,
      time: chosenTime,
      moodId: selectedMood.id,
      label: selectedMood.label,
      score: selectedMood.score,
      note: moodNote.trim().slice(0, 240),
    };
    await saveEntry({
      ...currentEntry,
      title: titleDraft,
      notes: notesDraft,
      moodCheckins: [...currentEntry.moodCheckins, checkin],
    });
    setMoodNote('');
    setMoodTime(getCurrentTimeHHMM());
    showToast(`Logged ${selectedMood.label} at ${formatTime12h(chosenTime)}.`);
  };

  const handleDeleteMood = async (id: string) => {
    await saveEntry({
      ...currentEntry,
      title: titleDraft,
      notes: notesDraft,
      moodCheckins: currentEntry.moodCheckins.filter((m) => m.id !== id),
    });
  };

  const handleAddPresetActivity = async (label: string) => {
    if (currentEntry.activities.length >= LIMITS.ACTIVITIES_MAX) {
      showToast(`Up to ${LIMITS.ACTIVITIES_MAX} activities per day.`);
      return;
    }
    const chosenTime = activityTime || getCurrentTimeHHMM();
    const dur = Math.max(0, Math.min(720, parseInt(activityDuration, 10) || 0));
    await saveEntry({
      ...currentEntry,
      title: titleDraft,
      notes: notesDraft,
      activities: [
        ...currentEntry.activities,
        {
          id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          label,
          time: chosenTime,
          durationMinutes: dur > 0 ? dur : undefined,
          category: 'Daily',
        },
      ],
    });
    setActivityTime(getCurrentTimeHHMM());
    showToast(`Added ${label} at ${formatTime12h(chosenTime)}.`);
  };

  const handleAddCustomActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customActivity.trim().slice(0, 60);
    if (!cleaned) return;
    if (currentEntry.activities.length >= LIMITS.ACTIVITIES_MAX) {
      showToast(`Up to ${LIMITS.ACTIVITIES_MAX} activities per day.`);
      return;
    }
    const chosenTime = activityTime || getCurrentTimeHHMM();
    const dur = Math.max(0, Math.min(720, parseInt(activityDuration, 10) || 0));
    await saveEntry({
      ...currentEntry,
      title: titleDraft,
      notes: notesDraft,
      activities: [
        ...currentEntry.activities,
        {
          id: `act_${Date.now()}`,
          label: cleaned,
          time: chosenTime,
          durationMinutes: dur > 0 ? dur : undefined,
          category: 'Custom',
        },
      ],
    });
    setCustomActivity('');
    setActivityTime(getCurrentTimeHHMM());
  };

  const handleDeleteActivity = async (id: string) => {
    await saveEntry({
      ...currentEntry,
      title: titleDraft,
      notes: notesDraft,
      activities: currentEntry.activities.filter((a) => a.id !== id),
    });
  };

  const handleAddExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Math.max(1, Math.min(600, parseInt(exMinutes, 10) || 0));
    const cals = Math.max(0, Math.min(5000, parseInt(exCalories, 10) || 0));
    if (currentEntry.exercises.length >= LIMITS.EXERCISES_MAX) {
      showToast(`Up to ${LIMITS.EXERCISES_MAX} workouts per day.`);
      return;
    }
    const chosenTime = exTime || getCurrentTimeHHMM();
    await saveEntry({
      ...currentEntry,
      title: titleDraft,
      notes: notesDraft,
      exercises: [
        ...currentEntry.exercises,
        {
          id: `ex_${Date.now()}`,
          type: exType,
          minutes: mins,
          intensity: exIntensity,
          calories: cals,
          time: chosenTime,
          note: exNote.trim().slice(0, 180),
        },
      ],
    });
    setExNote('');
    setExTime(getCurrentTimeHHMM());
    setShowExerciseForm(false);
    showToast(`Added ${exType} at ${formatTime12h(chosenTime)}.`);
  };

  const handleDeleteExercise = async (id: string) => {
    await saveEntry({
      ...currentEntry,
      title: titleDraft,
      notes: notesDraft,
      exercises: currentEntry.exercises.filter((x) => x.id !== id),
    });
  };

  const handleSelectMealSlot = (slot: MealSlot) => {
    setMealSlot(slot);
    setMealTime(slot === 'Snack' ? getCurrentTimeHHMM() : DEFAULT_MEAL_TIMES[slot]);
  };

  const handleAddMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = mealName.trim().slice(0, 120);
    if (!cleanedName) return;
    if (currentEntry.meals.length >= LIMITS.MEALS_MAX) {
      showToast(`Up to ${LIMITS.MEALS_MAX} meals per day.`);
      return;
    }
    const cals = Math.max(0, Math.min(6000, parseInt(mealCalories, 10) || 0));
    const protein = mealProtein.trim()
      ? Math.max(0, Math.min(400, parseInt(mealProtein, 10) || 0))
      : undefined;
    const chosenTime = mealTime || getCurrentTimeHHMM();

    await saveEntry({
      ...currentEntry,
      title: titleDraft,
      notes: notesDraft,
      meals: [
        ...currentEntry.meals,
        {
          id: `meal_${Date.now()}`,
          slot: mealSlot,
          name: cleanedName,
          calories: cals,
          proteinGrams: protein,
          time: chosenTime,
          note: mealNote.trim().slice(0, 160),
        },
      ],
    });
    setMealName('');
    setMealCalories('');
    setMealProtein('');
    setMealNote('');
    setShowMealForm(false);
    showToast(`Logged ${mealSlot.toLowerCase()} at ${formatTime12h(chosenTime)}.`);
  };

  const handleDeleteMeal = async (id: string) => {
    await saveEntry({
      ...currentEntry,
      title: titleDraft,
      notes: notesDraft,
      meals: currentEntry.meals.filter((m) => m.id !== id),
    });
  };

  const handleWaterDelta = async (delta: number) => {
    const next = Math.max(0, Math.min(50, currentEntry.waterGlasses + delta));
    await saveEntry({
      ...currentEntry,
      title: titleDraft,
      notes: notesDraft,
      waterGlasses: next,
    });
  };

  const handlePhotoFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const remainingSlots = LIMITS.PHOTOS_MAX - currentPhotos.length;
    if (remainingSlots <= 0) {
      showToast(`Up to ${LIMITS.PHOTOS_MAX} photos per day.`);
      e.target.value = '';
      return;
    }

    setUploadingPhoto(true);
    try {
      const selected = Array.from(files).slice(0, remainingSlots);
      for (const file of selected) {
        if (!file.type.startsWith('image/')) continue;
        const compressed = await compressImageFile(file);
        await addPhoto(selectedDate, compressed, '');
      }
    } catch {
      showToast('Could not process selected photo.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleLoadSample = async () => {
    setLoadingSample(true);
    try {
      await loadSampleDay(selectedDate);
    } finally {
      setLoadingSample(false);
    }
  };

  if (vaultLocked) {
    return <VaultLockScreen />;
  }

  const isToday = selectedDate === getTodayISO();
  const isBrandNewEmpty = entriesList.length === 0;
  const exerciseProgress = currentEntry.exerciseMinutes / Math.max(1, profile.dailyExerciseGoal);
  const calorieProgress = currentEntry.caloriesIn / Math.max(1, profile.dailyCalorieGoal);
  const waterProgress = currentEntry.waterGlasses / Math.max(1, profile.dailyWaterGoal);
  const moodProgress = currentEntry.moodScore / 5;

  return (
    <div className="space-y-6">
      {/* Horizontal Date Scroller */}
      <DateStrip
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        entriesMap={entriesMap}
      />

      {/* Editorial Day Header with Live Time & View Switch */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {isToday ? (
              <>
                <span className="font-mono font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                  {formatTime12h(liveTime)}
                </span>
                <span aria-hidden="true"> · </span>
              </>
            ) : null}
            {currentEntry.syncStatus === 'synced'
              ? 'Backed up to cloud'
              : currentEntry.syncStatus === 'pending'
              ? 'Queued for cloud sync'
              : 'Encrypted on device'}
            {totalActivityMinutes + currentEntry.exerciseMinutes > 0
              ? ` · ${formatDurationLabel(totalActivityMinutes + currentEntry.exerciseMinutes)} tracked`
              : ''}
            {saveState === 'saving'
              ? ' · Saving...'
              : saveState === 'saved'
              ? ' · Saved'
              : ''}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {formatLongDate(selectedDate)}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setViewMode('logs')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'logs'
                  ? 'bg-slate-900 dark:bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ListChecks className="h-3.5 w-3.5" />
              <span>Journal & Logs</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                viewMode === 'timeline'
                  ? 'bg-slate-900 dark:bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>
                Daily Timeline{totalMomentsCount > 0 ? ` (${totalMomentsCount})` : ''}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenExport}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <FileDown className="h-4 w-4 text-slate-500" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* First-Time Editorial Welcome Banner (only when diary has 0 entries) */}
      {isBrandNewEmpty && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-5 relative min-h-[180px] bg-slate-100 dark:bg-slate-800">
            {!heroImgFailed ? (
              <img
                src="/src/assets/images/diary_morning_desk_1796267864909.jpg"
                alt="Open linen daily journal with fountain pen on a sunlit slate desk"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-200 to-slate-100 dark:from-slate-800 dark:to-slate-900 p-6">
                <span className="font-display text-lg text-slate-500">Daymark Journal</span>
              </div>
            )}
          </div>
          <div className="md:col-span-7 p-6 flex flex-col justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                Your private daily log is ready
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Record moods, activities, workouts, meals, and exact times throughout your day,
                attach photos, and export clean PDF reports. Everything is encrypted locally on your
                device and works offline.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={loadingSample}
                onClick={handleLoadSample}
                className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-slate-900 dark:bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {loadingSample ? 'Preparing sample day...' : 'Load sample day'}
              </button>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Or start logging directly below
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 4-Column Daily Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-slate-500 dark:text-slate-400">Mood</p>
            <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
              {currentEntry.moodLabel || 'Unlogged'}
            </p>
            <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {currentEntry.moodScore > 0 ? `${currentEntry.moodScore} / 5 avg` : 'Tap below'}
            </p>
          </div>
          <ProgressRing progress={moodProgress} strokeClass="text-blue-600 dark:text-blue-400" />
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-slate-500 dark:text-slate-400">Exercise</p>
            <p className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {currentEntry.exerciseMinutes} min
            </p>
            <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Goal {profile.dailyExerciseGoal} min · {currentEntry.caloriesOut} kcal
            </p>
          </div>
          <ProgressRing
            progress={exerciseProgress}
            strokeClass="text-emerald-600 dark:text-emerald-400"
          />
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-slate-500 dark:text-slate-400">Nutrition</p>
            <p className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {currentEntry.caloriesIn.toLocaleString()} kcal
            </p>
            <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Goal {profile.dailyCalorieGoal.toLocaleString()} · {currentEntry.meals.length} meals
            </p>
          </div>
          <ProgressRing
            progress={calorieProgress}
            strokeClass="text-amber-600 dark:text-amber-400"
          />
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-slate-500 dark:text-slate-400">Hydration</p>
            <p className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {currentEntry.waterGlasses} / {profile.dailyWaterGoal}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Glasses of water
            </p>
          </div>
          <ProgressRing progress={waterProgress} strokeClass="text-sky-600 dark:text-sky-400" />
        </div>
      </div>

      {/* Conditional Content: Daily Timeline vs Journal & Logs */}
      {viewMode === 'timeline' ? (
        <DailyTimeline
          entry={currentEntry}
          photos={currentPhotos}
          onSwitchToEdit={() => setViewMode('logs')}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Mood, Journal, Activities, Photos */}
          <div className="lg:col-span-7 space-y-6">
            {/* Mood Tracker */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
              <div className="flex items-baseline justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Mood Check-in
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Log shifts in mood with exact time throughout your day
                  </p>
                </div>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {currentEntry.moodCheckins.length} today
                </span>
              </div>

              <form onSubmit={handleLogMood} className="mt-4 space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {MOOD_OPTIONS.map((m) => {
                    const active = selectedMood.id === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMood(m)}
                        className={`min-h-[44px] rounded-xl border px-3 py-2 text-left transition-colors ${
                          active
                            ? `${m.softBgClass} ${m.accentClass} font-semibold`
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs whitespace-nowrap">{m.label}</span>
                          <span className="font-mono text-[11px] opacity-70 tabular-nums">
                            {m.score}/5
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="time"
                    value={moodTime}
                    onChange={(e) => setMoodTime(e.target.value)}
                    aria-label="Mood check-in time"
                    className="sm:w-32 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <input
                    type="text"
                    value={moodNote}
                    onChange={(e) => setMoodNote(e.target.value)}
                    maxLength={240}
                    placeholder={`What is shaping your ${selectedMood.label.toLowerCase()} mood?`}
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-4 rounded-xl bg-blue-600 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    Log Mood
                  </button>
                </div>
              </form>

              {sortedMoods.length > 0 && (
                <div className="mt-5 border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                  {sortedMoods.map((mc) => (
                    <div key={mc.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatTime12h(mc.time)}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                            ·
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {mc.label}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                            ·
                          </span>
                          <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {mc.score}/5
                          </span>
                        </div>
                        {mc.note && (
                          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 break-words">
                            {mc.note}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteMood(mc.id)}
                        aria-label={`Remove ${mc.label} mood entry`}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-rose-600 transition-colors shrink-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Daily Journal & Activities */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Journal Reflection
                </h2>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {notesDraft.length.toLocaleString()} / {LIMITS.NOTES_MAX.toLocaleString()}
                </span>
              </div>

              <div className="mt-4 space-y-3">
                <input
                  type="text"
                  value={titleDraft}
                  maxLength={LIMITS.TITLE_MAX}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTitleDraft(val);
                    scheduleJournalSave(val, notesDraft);
                  }}
                  placeholder="Give today a short headline..."
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 text-base font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <textarea
                  rows={6}
                  value={notesDraft}
                  maxLength={LIMITS.NOTES_MAX}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNotesDraft(val);
                    scheduleJournalSave(titleDraft, val);
                  }}
                  placeholder="Write freely about highlights, energy, lessons, or moments worth remembering..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 resize-y"
                />
              </div>

              {/* Activities Picker with Start Time & Duration */}
              <div className="mt-6 border-t border-slate-100 dark:border-slate-800 pt-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Daily Activities & Time Blocks
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Set start time and duration, then tap a preset or add your own
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {currentEntry.activities.length} logged
                    {totalActivityMinutes > 0
                      ? ` · ${formatDurationLabel(totalActivityMinutes)}`
                      : ''}
                  </span>
                </div>

                {/* Activity Time & Duration Controls */}
                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 mb-3">
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      Start time
                    </label>
                    <input
                      type="time"
                      value={activityTime}
                      onChange={(e) => setActivityTime(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      Duration (min)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={720}
                      step={5}
                      value={activityDuration}
                      onChange={(e) => setActivityDuration(e.target.value)}
                      placeholder="30"
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <form onSubmit={handleAddCustomActivity} className="col-span-2 sm:col-span-5 flex items-end gap-2">
                    <div className="flex-1 min-w-0">
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        Custom activity
                      </label>
                      <input
                        type="text"
                        value={customActivity}
                        onChange={(e) => setCustomActivity(e.target.value)}
                        maxLength={60}
                        placeholder="e.g. Guitar practice"
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
                    >
                      Add
                    </button>
                  </form>
                </div>

                <div className="flex flex-wrap gap-2">
                  {ACTIVITY_PRESETS.map((preset) => {
                    const count = currentEntry.activities.filter((a) => a.label === preset).length;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => void handleAddPresetActivity(preset)}
                        className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          count > 0
                            ? 'border-blue-600/40 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {count > 0 ? (
                          <Check className="inline h-3.5 w-3.5 mr-1 -mt-0.5" />
                        ) : (
                          <Plus className="inline h-3 w-3 mr-1 -mt-0.5 opacity-60" />
                        )}
                        {preset}
                      </button>
                    );
                  })}
                </div>

                {sortedActivities.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                    {sortedActivities.map((act) => {
                      const hasDur = Boolean(act.durationMinutes && act.durationMinutes > 0);
                      const timeText = hasDur
                        ? `${formatTime12h(act.time)} – ${formatTime12h(
                            computeEndTime(act.time, act.durationMinutes!)
                          )}`
                        : formatTime12h(act.time);
                      return (
                        <div key={act.id} className="flex items-center justify-between gap-3 py-2.5">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {act.label}
                            </p>
                            <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {timeText}
                              {hasDur ? ` · ${formatDurationLabel(act.durationMinutes!)}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteActivity(act.id)}
                            aria-label={`Remove ${act.label}`}
                            className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-rose-600 shrink-0"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* Photo Attachments */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Photo Attachments
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {currentPhotos.length} of {LIMITS.PHOTOS_MAX} photos attached · Auto-compressed
                    for offline & cloud sync
                  </p>
                </div>
                <button
                  type="button"
                  disabled={uploadingPhoto || currentPhotos.length >= LIMITS.PHOTOS_MAX}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Camera className="h-4 w-4" />
                  <span>{uploadingPhoto ? 'Compressing...' : 'Add Photo'}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotoFiles}
                  className="hidden"
                />
              </div>

              {currentPhotos.length === 0 ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 w-full rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 p-6 text-center hover:border-blue-500 transition-colors"
                >
                  <ImageIcon className="mx-auto h-6 w-6 text-slate-400" />
                  <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                    Attach a photo from your camera or library
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Included automatically in your encrypted backup and PDF reports
                  </p>
                </button>
              ) : (
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {currentPhotos.map((photo) => (
                    <div
                      key={photo.id}
                      className="group overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setLightboxPhoto(photo);
                          setCaptionDraft(photo.caption);
                        }}
                        className="block w-full aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-800"
                      >
                        {photo.dataUrl ? (
                          <img
                            src={photo.dataUrl}
                            alt={photo.caption || 'Diary attachment'}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                            Encrypted photo
                          </div>
                        )}
                      </button>
                      <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                        <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                          {photo.caption || 'Tap photo to add caption'}
                        </p>
                        <button
                          type="button"
                          onClick={() => void removePhoto(selectedDate, photo.id)}
                          aria-label="Delete photo"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-rose-600 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Exercise & Food/Hydration */}
          <div className="lg:col-span-5 space-y-6">
            {/* Exercise Log */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Dumbbell className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                      Exercise Log
                    </h2>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatDurationLabel(currentEntry.exerciseMinutes)} ·{' '}
                      {currentEntry.caloriesOut} kcal burned
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowExerciseForm((v) => !v)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{showExerciseForm ? 'Close' : 'Log Workout'}</span>
                </button>
              </div>

              {showExerciseForm && (
                <form
                  onSubmit={handleAddExercise}
                  className="mt-4 space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4"
                >
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                        Activity
                      </label>
                      <select
                        value={exType}
                        onChange={(e) => setExType(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
                      >
                        {EXERCISE_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                        Start time
                      </label>
                      <input
                        type="time"
                        value={exTime}
                        onChange={(e) => setExTime(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                        Minutes
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={600}
                        required
                        value={exMinutes}
                        onChange={(e) => setExMinutes(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                        Intensity
                      </label>
                      <select
                        value={exIntensity}
                        onChange={(e) => setExIntensity(e.target.value as ExerciseIntensity)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-xs text-slate-900 dark:text-slate-100"
                      >
                        <option value="Light">Light</option>
                        <option value="Moderate">Moderate</option>
                        <option value="Vigorous">Vigorous</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                        kcal
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        value={exCalories}
                        onChange={(e) => setExCalories(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={exNote}
                    onChange={(e) => setExNote(e.target.value)}
                    maxLength={180}
                    placeholder="Distance, route, or notes (optional)"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />

                  <button
                    type="submit"
                    className="w-full min-h-[44px] rounded-xl bg-emerald-600 text-sm font-medium text-white hover:bg-emerald-700 transition-colors"
                  >
                    Save Workout
                  </button>
                </form>
              )}

              {sortedExercises.length === 0 ? (
                <p className="mt-4 border-t border-slate-100 dark:border-slate-800 pt-4 text-xs text-slate-500 dark:text-slate-400">
                  No workouts logged for this day yet.
                </p>
              ) : (
                <div className="mt-4 border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                  {sortedExercises.map((ex) => {
                    const end = computeEndTime(ex.time, ex.minutes);
                    return (
                      <div key={ex.id} className="flex items-start justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {ex.type}
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatTime12h(ex.time)} – {formatTime12h(end)} ·{' '}
                            {formatDurationLabel(ex.minutes)} · {ex.intensity} · {ex.calories} kcal
                          </p>
                          {ex.note && (
                            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                              {ex.note}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteExercise(ex.id)}
                          aria-label={`Remove ${ex.type} workout`}
                          className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-rose-600 shrink-0"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Food & Hydration Log */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Utensils className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                      Food & Hydration
                    </h2>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {currentEntry.caloriesIn.toLocaleString()} /{' '}
                      {profile.dailyCalorieGoal.toLocaleString()} kcal
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMealForm((v) => !v)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{showMealForm ? 'Close' : 'Log Meal'}</span>
                </button>
              </div>

              {/* Water Stepper */}
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 pt-4">
                <div className="flex items-center gap-2.5">
                  <Droplets className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Water Intake
                    </p>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {currentEntry.waterGlasses} of {profile.dailyWaterGoal} glasses (
                      {(currentEntry.waterGlasses * 0.25).toFixed(2)} L)
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleWaterDelta(-1)}
                    aria-label="Decrease water glasses"
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleWaterDelta(1)}
                    aria-label="Add water glass"
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-sky-600 text-white hover:bg-sky-700"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {showMealForm && (
                <form
                  onSubmit={handleAddMeal}
                  className="mt-4 space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4"
                >
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['Breakfast', 'Lunch', 'Dinner', 'Snack'] as MealSlot[]).map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => handleSelectMealSlot(slot)}
                        className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors ${
                          mealSlot === slot
                            ? 'bg-slate-900 dark:bg-blue-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    required
                    value={mealName}
                    onChange={(e) => setMealName(e.target.value)}
                    maxLength={120}
                    placeholder="What did you eat? (e.g. Avocado toast & eggs)"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                        Time
                      </label>
                      <input
                        type="time"
                        value={mealTime}
                        onChange={(e) => setMealTime(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                        Calories
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={6000}
                        value={mealCalories}
                        onChange={(e) => setMealCalories(e.target.value)}
                        placeholder="450"
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                        Protein (g)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={400}
                        value={mealProtein}
                        onChange={(e) => setMealProtein(e.target.value)}
                        placeholder="24"
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={mealNote}
                    onChange={(e) => setMealNote(e.target.value)}
                    maxLength={160}
                    placeholder="Notes (optional)"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />

                  <button
                    type="submit"
                    className="w-full min-h-[44px] rounded-xl bg-blue-600 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
                  >
                    Save Meal
                  </button>
                </form>
              )}

              {sortedMeals.length === 0 ? (
                <p className="mt-4 border-t border-slate-100 dark:border-slate-800 pt-4 text-xs text-slate-500 dark:text-slate-400">
                  No meals logged for this day yet.
                </p>
              ) : (
                <div className="mt-4 border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                  {sortedMeals.map((meal) => (
                    <div key={meal.id} className="flex items-start justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {meal.slot}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formatTime12h(meal.time)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{meal.calories} kcal</span>
                          {meal.proteinGrams ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{meal.proteinGrams}g P</span>
                            </>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                          {meal.name}
                        </p>
                        {meal.note && (
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {meal.note}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteMeal(meal.id)}
                        aria-label={`Remove ${meal.name}`}
                        className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-rose-600 shrink-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* Photo Lightbox & Caption Editor */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-700 bg-white dark:bg-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative bg-slate-950 flex items-center justify-center max-h-[65vh]">
              <img
                src={lightboxPhoto.dataUrl}
                alt={lightboxPhoto.caption || 'Diary attachment'}
                referrerPolicy="no-referrer"
                className="max-h-[65vh] w-auto object-contain"
              />
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Close photo preview"
                className="absolute top-3 right-3 flex h-10 w-10 items-center justify-center rounded-full bg-slate-900/75 text-white hover:bg-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4 flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={captionDraft}
                maxLength={LIMITS.PHOTO_CAPTION_MAX}
                onChange={(e) => setCaptionDraft(e.target.value)}
                placeholder="Write a caption for this moment..."
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={async () => {
                  await updatePhotoCaption(selectedDate, lightboxPhoto.id, captionDraft);
                  setLightboxPhoto(null);
                  showToast('Caption updated.');
                }}
                className="min-h-[44px] px-4 rounded-xl bg-blue-600 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
              >
                Save Caption
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
