import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { decryptJsonWithKey, encryptJsonWithKey } from './crypto';
import {
  DEFAULT_GOALS,
  LIMITS,
  recomputeEntryTotals,
  type ActivityItem,
  type DiaryEntry,
  type DiaryPhoto,
  type ExerciseItem,
  type MealItem,
  type MoodCheckin,
  type UserProfile,
} from '../types/diary';

interface SensitiveEntryPayload {
  title: string;
  notes: string;
  moodCheckins: MoodCheckin[];
  activities: ActivityItem[];
  exercises: ExerciseItem[];
  meals: MealItem[];
}

interface SensitivePhotoPayload {
  dataUrl: string;
  caption: string;
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: user.uid,
        displayName: String(data.displayName || user.displayName || 'Journal Writer'),
        vaultEnabled: Boolean(data.vaultEnabled),
        vaultSalt: String(data.vaultSalt || ''),
        vaultVerifier: String(data.vaultVerifier || ''),
        dailyCalorieGoal: Number(data.dailyCalorieGoal || DEFAULT_GOALS.dailyCalorieGoal),
        dailyWaterGoal: Number(data.dailyWaterGoal || DEFAULT_GOALS.dailyWaterGoal),
        dailyExerciseGoal: Number(data.dailyExerciseGoal || DEFAULT_GOALS.dailyExerciseGoal),
      };
    }

    const displayName = (user.displayName || 'Journal Writer').slice(0, LIMITS.DISPLAY_NAME_MAX);
    const initialDoc = {
      uid: user.uid,
      displayName,
      vaultEnabled: false,
      vaultSalt: '',
      vaultVerifier: '',
      dailyCalorieGoal: DEFAULT_GOALS.dailyCalorieGoal,
      dailyWaterGoal: DEFAULT_GOALS.dailyWaterGoal,
      dailyExerciseGoal: DEFAULT_GOALS.dailyExerciseGoal,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, initialDoc);
    return {
      uid: user.uid,
      displayName,
      vaultEnabled: false,
      vaultSalt: '',
      vaultVerifier: '',
      dailyCalorieGoal: DEFAULT_GOALS.dailyCalorieGoal,
      dailyWaterGoal: DEFAULT_GOALS.dailyWaterGoal,
      dailyExerciseGoal: DEFAULT_GOALS.dailyExerciseGoal,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateCloudUserGoals(
  uid: string,
  updates: {
    displayName: string;
    dailyCalorieGoal: number;
    dailyWaterGoal: number;
    dailyExerciseGoal: number;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: updates.displayName.slice(0, LIMITS.DISPLAY_NAME_MAX),
      dailyCalorieGoal: Math.min(
        LIMITS.CALORIE_GOAL_MAX,
        Math.max(LIMITS.CALORIE_GOAL_MIN, Math.round(updates.dailyCalorieGoal))
      ),
      dailyWaterGoal: Math.min(
        LIMITS.WATER_GOAL_MAX,
        Math.max(LIMITS.WATER_GOAL_MIN, Math.round(updates.dailyWaterGoal))
      ),
      dailyExerciseGoal: Math.min(
        LIMITS.EXERCISE_GOAL_MAX,
        Math.max(LIMITS.EXERCISE_GOAL_MIN, Math.round(updates.dailyExerciseGoal))
      ),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudVaultConfig(
  uid: string,
  config: { vaultEnabled: boolean; vaultSalt: string; vaultVerifier: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      vaultEnabled: config.vaultEnabled,
      vaultSalt: config.vaultSalt.slice(0, 64),
      vaultVerifier: config.vaultVerifier.slice(0, 256),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertCloudEntry(
  uid: string,
  rawEntry: DiaryEntry,
  vaultKey: CryptoKey | null
): Promise<void> {
  if (!LIMITS.DATE_REGEX.test(rawEntry.date)) return;
  const entry = recomputeEntryTotals(rawEntry);
  const path = `users/${uid}/entries/${entry.date}`;
  const ref = doc(db, 'users', uid, 'entries', entry.date);

  let isEncrypted = false;
  let encryptedData = '';
  let encryptedIv = '';
  let title = entry.title;
  let notes = entry.notes;
  let moodCheckins = entry.moodCheckins;
  let activities = entry.activities;
  let exercises = entry.exercises;
  let meals = entry.meals;

  if (vaultKey) {
    const sensitive: SensitiveEntryPayload = {
      title: entry.title,
      notes: entry.notes,
      moodCheckins: entry.moodCheckins,
      activities: entry.activities,
      exercises: entry.exercises,
      meals: entry.meals,
    };
    const enc = await encryptJsonWithKey(sensitive, vaultKey);
    if (enc.ciphertext.length <= LIMITS.ENCRYPTED_ENTRY_MAX) {
      isEncrypted = true;
      encryptedData = enc.ciphertext;
      encryptedIv = enc.iv;
      title = '';
      notes = '';
      moodCheckins = [];
      activities = [];
      exercises = [];
      meals = [];
    }
  }

  const mutableFields = {
    moodScore: entry.moodScore,
    moodLabel: entry.moodLabel.slice(0, LIMITS.MOOD_LABEL_MAX),
    exerciseMinutes: entry.exerciseMinutes,
    caloriesIn: entry.caloriesIn,
    caloriesOut: entry.caloriesOut,
    waterGlasses: entry.waterGlasses,
    activityCount: entry.activityCount,
    photoCount: entry.photoCount,
    isEncrypted,
    encryptedData,
    encryptedIv,
    title: title.slice(0, LIMITS.TITLE_MAX),
    notes: notes.slice(0, LIMITS.NOTES_MAX),
    moodCheckins: moodCheckins.slice(0, LIMITS.MOOD_CHECKINS_MAX),
    activities: activities.slice(0, LIMITS.ACTIVITIES_MAX),
    exercises: exercises.slice(0, LIMITS.EXERCISES_MAX),
    meals: meals.slice(0, LIMITS.MEALS_MAX),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        userId: uid,
        date: entry.date,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudEntry(uid: string, entryId: string): Promise<void> {
  const path = `users/${uid}/entries/${entryId}`;
  try {
    // Delete any subcollection photos first
    const photosCol = collection(db, 'users', uid, 'entries', entryId, 'photos');
    const q = query(photosCol, where('userId', '==', uid), where('entryId', '==', entryId));
    const photoSnaps = await getDocs(q);
    for (const ps of photoSnaps.docs) {
      await deleteDoc(ps.ref);
    }
    await deleteDoc(doc(db, 'users', uid, 'entries', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertCloudPhoto(
  uid: string,
  photo: DiaryPhoto,
  vaultKey: CryptoKey | null
): Promise<void> {
  if (!LIMITS.DATE_REGEX.test(photo.entryId) || !LIMITS.ID_REGEX.test(photo.id)) return;
  const path = `users/${uid}/entries/${photo.entryId}/photos/${photo.id}`;
  const ref = doc(db, 'users', uid, 'entries', photo.entryId, 'photos', photo.id);

  let isEncrypted = false;
  let dataUrl = photo.dataUrl.slice(0, LIMITS.PHOTO_DATAURL_MAX);
  let caption = photo.caption.slice(0, LIMITS.PHOTO_CAPTION_MAX);
  let encryptedData = '';
  let encryptedIv = '';

  if (vaultKey) {
    const enc = await encryptJsonWithKey(
      { dataUrl, caption } satisfies SensitivePhotoPayload,
      vaultKey
    );
    if (enc.ciphertext.length <= LIMITS.ENCRYPTED_PHOTO_MAX) {
      isEncrypted = true;
      encryptedData = enc.ciphertext;
      encryptedIv = enc.iv;
      dataUrl = '';
      caption = '';
    }
  }

  const mutableFields = {
    isEncrypted,
    dataUrl,
    encryptedData,
    encryptedIv,
    caption,
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        userId: uid,
        entryId: photo.entryId,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudPhoto(
  uid: string,
  entryId: string,
  photoId: string
): Promise<void> {
  const path = `users/${uid}/entries/${entryId}/photos/${photoId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'entries', entryId, 'photos', photoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function decodeCloudEntry(
  data: Record<string, unknown>,
  vaultKey: CryptoKey | null
): Promise<DiaryEntry> {
  const isEncrypted = Boolean(data.isEncrypted);
  let title = String(data.title || '');
  let notes = String(data.notes || '');
  let moodCheckins = Array.isArray(data.moodCheckins) ? (data.moodCheckins as MoodCheckin[]) : [];
  let activities = Array.isArray(data.activities) ? (data.activities as ActivityItem[]) : [];
  let exercises = Array.isArray(data.exercises) ? (data.exercises as ExerciseItem[]) : [];
  let meals = Array.isArray(data.meals) ? (data.meals as MealItem[]) : [];
  let locked = false;

  const rawEncryptedData = String(data.encryptedData || '');
  const rawEncryptedIv = String(data.encryptedIv || '');

  if (isEncrypted && rawEncryptedData && rawEncryptedIv) {
    if (vaultKey) {
      try {
        const decoded = await decryptJsonWithKey<SensitiveEntryPayload>(
          rawEncryptedData,
          rawEncryptedIv,
          vaultKey
        );
        title = decoded.title || '';
        notes = decoded.notes || '';
        moodCheckins = Array.isArray(decoded.moodCheckins) ? decoded.moodCheckins : [];
        activities = Array.isArray(decoded.activities) ? decoded.activities : [];
        exercises = Array.isArray(decoded.exercises) ? decoded.exercises : [];
        meals = Array.isArray(decoded.meals) ? decoded.meals : [];
      } catch {
        locked = true;
      }
    } else {
      locked = true;
    }
  }

  return {
    date: String(data.date),
    title,
    notes,
    moodScore: Number(data.moodScore || 0),
    moodLabel: String(data.moodLabel || ''),
    moodCheckins,
    activities,
    exercises,
    meals,
    waterGlasses: Number(data.waterGlasses || 0),
    exerciseMinutes: Number(data.exerciseMinutes || 0),
    caloriesIn: Number(data.caloriesIn || 0),
    caloriesOut: Number(data.caloriesOut || 0),
    activityCount: Number(data.activityCount || 0),
    photoCount: Number(data.photoCount || 0),
    isEncrypted,
    locked,
    rawEncryptedData: locked ? rawEncryptedData : undefined,
    rawEncryptedIv: locked ? rawEncryptedIv : undefined,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
    syncStatus: 'synced',
    existsInCloud: true,
  };
}

export async function decodeCloudPhoto(
  id: string,
  data: Record<string, unknown>,
  vaultKey: CryptoKey | null
): Promise<DiaryPhoto> {
  const isEncrypted = Boolean(data.isEncrypted);
  let dataUrl = String(data.dataUrl || '');
  let caption = String(data.caption || '');
  let locked = false;

  if (isEncrypted && data.encryptedData && data.encryptedIv) {
    if (vaultKey) {
      try {
        const decoded = await decryptJsonWithKey<SensitivePhotoPayload>(
          String(data.encryptedData),
          String(data.encryptedIv),
          vaultKey
        );
        dataUrl = decoded.dataUrl || '';
        caption = decoded.caption || '';
      } catch {
        locked = true;
      }
    } else {
      locked = true;
    }
  }

  return {
    id,
    entryId: String(data.entryId),
    dataUrl,
    caption,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
    isEncrypted,
    cloudSynced: true,
    locked,
  };
}

export function subscribeCloudEntries(
  uid: string,
  onRawDocs: (docs: Record<string, unknown>[]) => void
): Unsubscribe {
  const path = `users/${uid}/entries`;
  const q = query(collection(db, 'users', uid, 'entries'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as Record<string, unknown>);
      onRawDocs(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchCloudPhotosForEntry(
  uid: string,
  entryId: string,
  vaultKey: CryptoKey | null
): Promise<DiaryPhoto[]> {
  const path = `users/${uid}/entries/${entryId}/photos`;
  try {
    const q = query(
      collection(db, 'users', uid, 'entries', entryId, 'photos'),
      where('userId', '==', uid),
      where('entryId', '==', entryId)
    );
    const snap = await getDocs(q);
    const photos: DiaryPhoto[] = [];
    for (const d of snap.docs) {
      photos.push(await decodeCloudPhoto(d.id, d.data() as Record<string, unknown>, vaultKey));
    }
    return photos.sort((a, b) => a.createdAtMs - b.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
