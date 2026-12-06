export type MoodId = 'energized' | 'calm' | 'content' | 'reflective' | 'tired' | 'stressed' | 'low';

export interface MoodOption {
  id: MoodId;
  label: string;
  score: number; // 1 to 5
  accentClass: string;
  softBgClass: string;
  dotColor: string;
  description: string;
}

export const MOOD_OPTIONS: MoodOption[] = [
  {
    id: 'energized',
    label: 'Energized',
    score: 5,
    accentClass: 'text-emerald-700 dark:text-emerald-300',
    softBgClass: 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/70',
    dotColor: '#10B981',
    description: 'High clarity and momentum',
  },
  {
    id: 'calm',
    label: 'Calm',
    score: 4,
    accentClass: 'text-blue-700 dark:text-blue-300',
    softBgClass: 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800/70',
    dotColor: '#3B82F6',
    description: 'Grounded and steady',
  },
  {
    id: 'content',
    label: 'Content',
    score: 4,
    accentClass: 'text-teal-700 dark:text-teal-300',
    softBgClass: 'bg-teal-50 dark:bg-teal-950/50 border-teal-200 dark:border-teal-800/70',
    dotColor: '#14B8A6',
    description: 'Balanced and appreciative',
  },
  {
    id: 'reflective',
    label: 'Reflective',
    score: 3,
    accentClass: 'text-indigo-700 dark:text-indigo-300',
    softBgClass: 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800/70',
    dotColor: '#6366F1',
    description: 'Quiet and thoughtful',
  },
  {
    id: 'tired',
    label: 'Tired',
    score: 2,
    accentClass: 'text-amber-700 dark:text-amber-300',
    softBgClass: 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/70',
    dotColor: '#D97706',
    description: 'Low energy, needing rest',
  },
  {
    id: 'stressed',
    label: 'Stressed',
    score: 2,
    accentClass: 'text-orange-700 dark:text-orange-300',
    softBgClass: 'bg-orange-50 dark:bg-orange-950/50 border-orange-200 dark:border-orange-800/70',
    dotColor: '#EA580C',
    description: 'Tense or stretched thin',
  },
  {
    id: 'low',
    label: 'Low',
    score: 1,
    accentClass: 'text-rose-700 dark:text-rose-300',
    softBgClass: 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/70',
    dotColor: '#E11D48',
    description: 'Heavy or drained',
  },
];

export const ACTIVITY_PRESETS = [
  'Deep Work',
  'Reading',
  'Outdoor Walk',
  'Meditation',
  'Cooking',
  'Family & Friends',
  'Creative Project',
  'Journaling',
  'Learning',
  'Errands',
  'Music',
  'Rest & Recovery',
];

export const EXERCISE_TYPES = [
  'Run',
  'Walk',
  'Strength',
  'Cycling',
  'Yoga',
  'Swimming',
  'HIIT',
  'Pilates',
  'Hiking',
  'Stretching',
] as const;

export type ExerciseIntensity = 'Light' | 'Moderate' | 'Vigorous';
export type MealSlot = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';

export interface MoodCheckin {
  id: string;
  time: string; // HH:mm
  moodId: MoodId;
  label: string;
  score: number; // 1-5
  note: string;
}

export interface ActivityItem {
  id: string;
  label: string;
  time: string; // HH:mm
  durationMinutes?: number;
  category: string;
}

export interface ExerciseItem {
  id: string;
  type: string;
  minutes: number;
  intensity: ExerciseIntensity;
  calories: number;
  time: string;
  note: string;
}

export interface MealItem {
  id: string;
  slot: MealSlot;
  name: string;
  calories: number;
  proteinGrams?: number;
  time: string;
  note: string;
}

export interface DiaryPhoto {
  id: string;
  entryId: string; // YYYY-MM-DD
  dataUrl: string;
  caption: string;
  createdAtMs: number;
  updatedAtMs: number;
  isEncrypted?: boolean;
  cloudSynced?: boolean;
  locked?: boolean;
}

export interface DiaryEntry {
  date: string; // YYYY-MM-DD
  title: string;
  notes: string;
  moodScore: number; // 0-5
  moodLabel: string;
  moodCheckins: MoodCheckin[];
  activities: ActivityItem[];
  exercises: ExerciseItem[];
  meals: MealItem[];
  waterGlasses: number;
  exerciseMinutes: number;
  caloriesIn: number;
  caloriesOut: number;
  activityCount: number;
  photoCount: number;
  isEncrypted: boolean;
  locked?: boolean; // True when remote entry is encrypted and vault passphrase is not unlocked
  rawEncryptedData?: string;
  rawEncryptedIv?: string;
  updatedAtMs: number;
  createdAtMs: number;
  syncStatus: 'synced' | 'pending' | 'local';
  existsInCloud?: boolean;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  vaultEnabled: boolean;
  vaultSalt: string;
  vaultVerifier: string;
  dailyCalorieGoal: number;
  dailyWaterGoal: number;
  dailyExerciseGoal: number;
}

// Blueprint-synchronized validation boundaries (matching firebase-blueprint.json & firestore.rules)
export const LIMITS = {
  DISPLAY_NAME_MAX: 100,
  TITLE_MAX: 200,
  NOTES_MAX: 10000,
  MOOD_LABEL_MAX: 32,
  MOOD_CHECKINS_MAX: 20,
  ACTIVITIES_MAX: 30,
  EXERCISES_MAX: 20,
  MEALS_MAX: 20,
  PHOTOS_MAX: 4,
  PHOTO_CAPTION_MAX: 300,
  PHOTO_DATAURL_MAX: 260000,
  ENCRYPTED_ENTRY_MAX: 80000,
  ENCRYPTED_PHOTO_MAX: 360000,
  CALORIE_GOAL_MIN: 500,
  CALORIE_GOAL_MAX: 10000,
  WATER_GOAL_MIN: 1,
  WATER_GOAL_MAX: 30,
  EXERCISE_GOAL_MIN: 5,
  EXERCISE_GOAL_MAX: 600,
  DATE_REGEX: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  ID_REGEX: /^[a-zA-Z0-9_-]{1,128}$/,
} as const;

export const DEFAULT_GOALS = {
  dailyCalorieGoal: 2100,
  dailyWaterGoal: 8,
  dailyExerciseGoal: 40,
};

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO(): string {
  return formatDateISO(new Date());
}

export function getCurrentTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function createEmptyEntry(date: string): DiaryEntry {
  const now = Date.now();
  return {
    date,
    title: '',
    notes: '',
    moodScore: 0,
    moodLabel: '',
    moodCheckins: [],
    activities: [],
    exercises: [],
    meals: [],
    waterGlasses: 0,
    exerciseMinutes: 0,
    caloriesIn: 0,
    caloriesOut: 0,
    activityCount: 0,
    photoCount: 0,
    isEncrypted: false,
    updatedAtMs: now,
    createdAtMs: now,
    syncStatus: 'local',
    existsInCloud: false,
  };
}

export function recomputeEntryTotals(entry: DiaryEntry): DiaryEntry {
  const exerciseMinutes = Math.min(
    1440,
    entry.exercises.reduce((sum, ex) => sum + Math.max(0, Number(ex.minutes) || 0), 0)
  );
  const caloriesOut = Math.min(
    15000,
    entry.exercises.reduce((sum, ex) => sum + Math.max(0, Number(ex.calories) || 0), 0)
  );
  const caloriesIn = Math.min(
    25000,
    entry.meals.reduce((sum, m) => sum + Math.max(0, Number(m.calories) || 0), 0)
  );
  const activityCount = Math.min(50, entry.activities.length);

  let moodScore = entry.moodScore;
  let moodLabel = entry.moodLabel;
  if (entry.moodCheckins.length > 0) {
    const avg =
      entry.moodCheckins.reduce((acc, m) => acc + m.score, 0) / entry.moodCheckins.length;
    moodScore = Math.round(avg * 10) / 10;
    moodLabel = entry.moodCheckins[entry.moodCheckins.length - 1].label;
  } else {
    moodScore = 0;
    moodLabel = '';
  }

  return {
    ...entry,
    title: entry.title.slice(0, LIMITS.TITLE_MAX),
    notes: entry.notes.slice(0, LIMITS.NOTES_MAX),
    moodLabel: moodLabel.slice(0, LIMITS.MOOD_LABEL_MAX),
    moodScore: Math.max(0, Math.min(5, moodScore)),
    moodCheckins: entry.moodCheckins.slice(0, LIMITS.MOOD_CHECKINS_MAX),
    activities: entry.activities.slice(0, LIMITS.ACTIVITIES_MAX),
    exercises: entry.exercises.slice(0, LIMITS.EXERCISES_MAX),
    meals: entry.meals.slice(0, LIMITS.MEALS_MAX),
    waterGlasses: Math.max(0, Math.min(50, Math.round(entry.waterGlasses))),
    exerciseMinutes,
    caloriesIn,
    caloriesOut,
    activityCount,
    photoCount: Math.max(0, Math.min(LIMITS.PHOTOS_MAX, entry.photoCount)),
  };
}
