import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import {
  createVaultVerifier,
  deriveKeyFromPassphrase,
  generateSaltBase64,
  verifyVaultKey,
} from '../lib/crypto';
import {
  deleteLocalEntry,
  deleteLocalPhoto,
  getAllLocalEntries,
  getAllLocalPhotos,
  saveLocalEntry,
  saveLocalPhoto,
} from '../lib/localVault';
import {
  decodeCloudEntry,
  deleteCloudEntry,
  deleteCloudPhoto,
  ensureUserProfile,
  fetchCloudPhotosForEntry,
  subscribeCloudEntries,
  updateCloudUserGoals,
  updateCloudVaultConfig,
  upsertCloudEntry,
  upsertCloudPhoto,
} from '../lib/cloudSync';
import { compressImageUrl } from '../lib/imageUtils';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  createEmptyEntry,
  DEFAULT_GOALS,
  getTodayISO,
  LIMITS,
  recomputeEntryTotals,
  type DiaryEntry,
  type DiaryPhoto,
  type UserProfile,
} from '../types/diary';

const LOCAL_PREFS_KEY = 'daymark-local-profile-v1';

interface LocalVaultMeta {
  displayName: string;
  vaultEnabled: boolean;
  vaultSalt: string;
  vaultVerifier: string;
  dailyCalorieGoal: number;
  dailyWaterGoal: number;
  dailyExerciseGoal: number;
}

function loadLocalProfileMeta(): LocalVaultMeta {
  try {
    const raw = localStorage.getItem(LOCAL_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalVaultMeta>;
      return {
        displayName: parsed.displayName || 'Personal Diary',
        vaultEnabled: Boolean(parsed.vaultEnabled),
        vaultSalt: parsed.vaultSalt || '',
        vaultVerifier: parsed.vaultVerifier || '',
        dailyCalorieGoal: parsed.dailyCalorieGoal || DEFAULT_GOALS.dailyCalorieGoal,
        dailyWaterGoal: parsed.dailyWaterGoal || DEFAULT_GOALS.dailyWaterGoal,
        dailyExerciseGoal: parsed.dailyExerciseGoal || DEFAULT_GOALS.dailyExerciseGoal,
      };
    }
  } catch {
    // Ignore parse error
  }
  return {
    displayName: 'Personal Diary',
    vaultEnabled: false,
    vaultSalt: '',
    vaultVerifier: '',
    ...DEFAULT_GOALS,
  };
}

function saveLocalProfileMeta(meta: LocalVaultMeta) {
  try {
    localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage error
  }
}

interface DiaryContextValue {
  user: User | null;
  authReady: boolean;
  profile: UserProfile;
  entriesMap: Record<string, DiaryEntry>;
  entriesList: DiaryEntry[];
  photosByEntry: Record<string, DiaryPhoto[]>;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  currentEntry: DiaryEntry;
  currentPhotos: DiaryPhoto[];
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncedAt: number | null;
  pendingCount: number;
  vaultLocked: boolean;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  signInWithGoogle: () => Promise<void>;
  signOutAccount: () => Promise<void>;
  saveEntry: (updated: DiaryEntry) => Promise<void>;
  removeEntry: (date: string) => Promise<void>;
  addPhoto: (entryDate: string, dataUrl: string, caption?: string) => Promise<void>;
  updatePhotoCaption: (entryDate: string, photoId: string, caption: string) => Promise<void>;
  removePhoto: (entryDate: string, photoId: string) => Promise<void>;
  updateGoals: (goals: {
    displayName: string;
    dailyCalorieGoal: number;
    dailyWaterGoal: number;
    dailyExerciseGoal: number;
  }) => Promise<void>;
  enableVaultEncryption: (passphrase: string) => Promise<void>;
  unlockVault: (passphrase: string) => Promise<boolean>;
  lockVault: () => void;
  disableVaultEncryption: () => Promise<void>;
  syncNow: () => Promise<void>;
  loadSampleDay: (targetDate?: string) => Promise<void>;
  exportLocalBackupJson: () => string;
  importLocalBackupJson: (jsonText: string) => Promise<number>;
}

const DiaryContext = createContext<DiaryContextValue | null>(null);

export const DiaryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isOnline = useOnlineStatus();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [profile, setProfile] = useState<UserProfile>(() => ({
    uid: 'local',
    ...loadLocalProfileMeta(),
  }));

  const [entriesMap, setEntriesMap] = useState<Record<string, DiaryEntry>>({});
  const [photosByEntry, setPhotosByEntry] = useState<Record<string, DiaryPhoto[]>>({});
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayISO());
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const rawCloudDocsRef = useRef<Record<string, unknown>[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const loadedCloudPhotosRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

  // 1. Load encrypted local IndexedDB data immediately on mount (offline-first)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [localEntries, localPhotos] = await Promise.all([
          getAllLocalEntries(),
          getAllLocalPhotos(),
        ]);
        if (!active) return;

        const nextEntries: Record<string, DiaryEntry> = {};
        for (const e of localEntries) {
          nextEntries[e.date] = e;
        }
        setEntriesMap(nextEntries);

        const nextPhotos: Record<string, DiaryPhoto[]> = {};
        for (const p of localPhotos) {
          if (!nextPhotos[p.entryId]) nextPhotos[p.entryId] = [];
          nextPhotos[p.entryId].push(p);
        }
        Object.values(nextPhotos).forEach((arr) =>
          arr.sort((a, b) => a.createdAtMs - b.createdAtMs)
        );
        setPhotosByEntry(nextPhotos);
      } catch (err) {
        console.error('Failed to hydrate local encrypted vault:', err);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // 2. Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const cloudProfile = await ensureUserProfile(nextUser);
          setProfile(cloudProfile);
          saveLocalProfileMeta({
            displayName: cloudProfile.displayName,
            vaultEnabled: cloudProfile.vaultEnabled,
            vaultSalt: cloudProfile.vaultSalt,
            vaultVerifier: cloudProfile.vaultVerifier,
            dailyCalorieGoal: cloudProfile.dailyCalorieGoal,
            dailyWaterGoal: cloudProfile.dailyWaterGoal,
            dailyExerciseGoal: cloudProfile.dailyExerciseGoal,
          });
        } catch (err) {
          console.error('Error initializing cloud user profile:', err);
        }
      } else {
        loadedCloudPhotosRef.current.clear();
        rawCloudDocsRef.current = [];
        setProfile({ uid: 'local', ...loadLocalProfileMeta() });
      }
    });
    return unsub;
  }, []);

  // Helper to decode & merge cloud docs whenever snapshot updates or vaultKey unlocks
  const applyCloudDocs = useCallback(
    async (docs: Record<string, unknown>[], activeKey: CryptoKey | null) => {
      const decodedList = await Promise.all(docs.map((d) => decodeCloudEntry(d, activeKey)));
      setEntriesMap((prev) => {
        const merged = { ...prev };
        for (const remote of decodedList) {
          const local = prev[remote.date];
          // Prefer local if pending local edits are newer than remote
          if (local && local.syncStatus === 'pending' && local.updatedAtMs > remote.updatedAtMs) {
            merged[remote.date] = { ...local, existsInCloud: true };
          } else {
            merged[remote.date] = remote;
            void saveLocalEntry(remote);
          }
        }
        return merged;
      });
      setLastSyncedAt(Date.now());
    },
    []
  );

  // 3. Subscribe to Firestore entries when authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = subscribeCloudEntries(user.uid, (rawDocs) => {
      rawCloudDocsRef.current = rawDocs;
      void applyCloudDocs(rawDocs, vaultKey);
    });
    return unsub;
  }, [authReady, user, vaultKey, applyCloudDocs]);

  // 4. Fetch cloud photos for the currently selected date when needed
  useEffect(() => {
    if (!authReady || !user) return;
    const entry = entriesMap[selectedDate];
    if (!entry || !entry.existsInCloud || entry.photoCount === 0) return;

    const cacheKey = `${selectedDate}:${vaultKey ? 'unlocked' : 'locked'}`;
    if (loadedCloudPhotosRef.current.has(cacheKey)) return;

    let active = true;
    (async () => {
      try {
        const remotePhotos = await fetchCloudPhotosForEntry(user.uid, selectedDate, vaultKey);
        if (!active) return;
        loadedCloudPhotosRef.current.add(cacheKey);
        setPhotosByEntry((prev) => {
          const existingLocal = prev[selectedDate] || [];
          const byId = new Map<string, DiaryPhoto>();
          for (const p of existingLocal) byId.set(p.id, p);
          for (const rp of remotePhotos) {
            byId.set(rp.id, rp);
            if (!rp.locked) void saveLocalPhoto(rp);
          }
          const combined = Array.from(byId.values()).sort(
            (a, b) => a.createdAtMs - b.createdAtMs
          );
          return { ...prev, [selectedDate]: combined };
        });
      } catch (err) {
        console.error('Failed to fetch cloud photos:', err);
      }
    })();

    return () => {
      active = false;
    };
  }, [authReady, user, selectedDate, entriesMap, vaultKey]);

  const syncNow = useCallback(async () => {
    if (!user || !isOnline) return;
    if (profile.vaultEnabled && !vaultKey) {
      showToast('Unlock your encryption vault before syncing.');
      return;
    }
    setIsSyncing(true);
    try {
      await ensureUserProfile(user);
      const pendingEntries = Object.values(entriesMap).filter(
        (e) => e.syncStatus !== 'synced' && !e.locked
      );
      for (const entry of pendingEntries) {
        await upsertCloudEntry(user.uid, entry, profile.vaultEnabled ? vaultKey : null);
        const syncedEntry: DiaryEntry = {
          ...entry,
          syncStatus: 'synced',
          existsInCloud: true,
        };
        await saveLocalEntry(syncedEntry);
        setEntriesMap((prev) => ({ ...prev, [entry.date]: syncedEntry }));

        const entryPhotos = photosByEntry[entry.date] || [];
        for (const p of entryPhotos) {
          if (!p.cloudSynced && !p.locked) {
            await upsertCloudPhoto(user.uid, p, profile.vaultEnabled ? vaultKey : null);
            const syncedPhoto: DiaryPhoto = { ...p, cloudSynced: true };
            await saveLocalPhoto(syncedPhoto);
            setPhotosByEntry((prev) => ({
              ...prev,
              [entry.date]: (prev[entry.date] || []).map((item) =>
                item.id === p.id ? syncedPhoto : item
              ),
            }));
          }
        }
      }
      setLastSyncedAt(Date.now());
    } catch (err) {
      console.error('Cloud sync error:', err);
      showToast('Sync paused — changes stay safely encrypted on this device.');
    } finally {
      setIsSyncing(false);
    }
  }, [user, isOnline, profile.vaultEnabled, vaultKey, entriesMap, photosByEntry, showToast]);

  // Auto-sync whenever user signs in or comes back online
  useEffect(() => {
    if (!user || !isOnline || (profile.vaultEnabled && !vaultKey)) return;
    const hasPending = Object.values(entriesMap).some(
      (e) => e.syncStatus !== 'synced' && !e.locked
    );
    if (hasPending) {
      void syncNow();
    }
  }, [user, isOnline, profile.vaultEnabled, vaultKey, entriesMap, syncNow]);

  const saveEntry = useCallback(
    async (raw: DiaryEntry) => {
      const normalized = recomputeEntryTotals({
        ...raw,
        updatedAtMs: Date.now(),
        isEncrypted: profile.vaultEnabled,
        syncStatus: user && isOnline ? 'pending' : user ? 'pending' : 'local',
      });

      setEntriesMap((prev) => ({ ...prev, [normalized.date]: normalized }));
      await saveLocalEntry(normalized);

      if (user && isOnline && (!profile.vaultEnabled || vaultKey)) {
        try {
          setIsSyncing(true);
          await ensureUserProfile(user);
          await upsertCloudEntry(user.uid, normalized, profile.vaultEnabled ? vaultKey : null);
          const synced: DiaryEntry = {
            ...normalized,
            syncStatus: 'synced',
            existsInCloud: true,
          };
          setEntriesMap((prev) => ({ ...prev, [synced.date]: synced }));
          await saveLocalEntry(synced);
          setLastSyncedAt(Date.now());
        } catch (err) {
          console.error('Entry cloud backup queued:', err);
        } finally {
          setIsSyncing(false);
        }
      }
    },
    [user, isOnline, profile.vaultEnabled, vaultKey]
  );

  const removeEntry = useCallback(
    async (date: string) => {
      setEntriesMap((prev) => {
        const copy = { ...prev };
        delete copy[date];
        return copy;
      });
      setPhotosByEntry((prev) => {
        const copy = { ...prev };
        delete copy[date];
        return copy;
      });
      await deleteLocalEntry(date);
      if (user && isOnline) {
        try {
          await deleteCloudEntry(user.uid, date);
        } catch (err) {
          console.error('Failed to delete cloud entry:', err);
        }
      }
      showToast('Diary entry deleted.');
    },
    [user, isOnline, showToast]
  );

  const addPhoto = useCallback(
    async (entryDate: string, dataUrl: string, caption = '') => {
      const existingPhotos = photosByEntry[entryDate] || [];
      if (existingPhotos.length >= LIMITS.PHOTOS_MAX) {
        showToast(`Up to ${LIMITS.PHOTOS_MAX} photos per day are supported.`);
        return;
      }

      const now = Date.now();
      const photo: DiaryPhoto = {
        id: `ph_${now}_${Math.random().toString(36).slice(2, 8)}`,
        entryId: entryDate,
        dataUrl: dataUrl.slice(0, LIMITS.PHOTO_DATAURL_MAX),
        caption: caption.slice(0, LIMITS.PHOTO_CAPTION_MAX),
        createdAtMs: now,
        updatedAtMs: now,
        isEncrypted: profile.vaultEnabled,
        cloudSynced: false,
      };

      const nextList = [...existingPhotos, photo];
      setPhotosByEntry((prev) => ({ ...prev, [entryDate]: nextList }));
      await saveLocalPhoto(photo);

      const baseEntry = entriesMap[entryDate] || createEmptyEntry(entryDate);
      const updatedEntry: DiaryEntry = {
        ...baseEntry,
        photoCount: nextList.length,
      };
      await saveEntry(updatedEntry);

      if (user && isOnline && (!profile.vaultEnabled || vaultKey)) {
        try {
          await upsertCloudPhoto(user.uid, photo, profile.vaultEnabled ? vaultKey : null);
          const syncedPhoto: DiaryPhoto = { ...photo, cloudSynced: true };
          await saveLocalPhoto(syncedPhoto);
          setPhotosByEntry((prev) => ({
            ...prev,
            [entryDate]: (prev[entryDate] || []).map((p) =>
              p.id === photo.id ? syncedPhoto : p
            ),
          }));
        } catch (err) {
          console.error('Photo backup queued for sync:', err);
        }
      }
      showToast('Photo attached.');
    },
    [photosByEntry, entriesMap, saveEntry, user, isOnline, profile.vaultEnabled, vaultKey, showToast]
  );

  const updatePhotoCaption = useCallback(
    async (entryDate: string, photoId: string, caption: string) => {
      const list = photosByEntry[entryDate] || [];
      const target = list.find((p) => p.id === photoId);
      if (!target) return;
      const updated: DiaryPhoto = {
        ...target,
        caption: caption.slice(0, LIMITS.PHOTO_CAPTION_MAX),
        updatedAtMs: Date.now(),
        cloudSynced: false,
      };
      setPhotosByEntry((prev) => ({
        ...prev,
        [entryDate]: (prev[entryDate] || []).map((p) => (p.id === photoId ? updated : p)),
      }));
      await saveLocalPhoto(updated);

      if (user && isOnline && (!profile.vaultEnabled || vaultKey)) {
        try {
          await upsertCloudPhoto(user.uid, updated, profile.vaultEnabled ? vaultKey : null);
          const syncedPhoto: DiaryPhoto = { ...updated, cloudSynced: true };
          await saveLocalPhoto(syncedPhoto);
          setPhotosByEntry((prev) => ({
            ...prev,
            [entryDate]: (prev[entryDate] || []).map((p) =>
              p.id === photoId ? syncedPhoto : p
            ),
          }));
        } catch (err) {
          console.error('Photo caption sync queued:', err);
        }
      }
    },
    [photosByEntry, user, isOnline, profile.vaultEnabled, vaultKey]
  );

  const removePhoto = useCallback(
    async (entryDate: string, photoId: string) => {
      const nextList = (photosByEntry[entryDate] || []).filter((p) => p.id !== photoId);
      setPhotosByEntry((prev) => ({ ...prev, [entryDate]: nextList }));
      await deleteLocalPhoto(photoId);

      const baseEntry = entriesMap[entryDate];
      if (baseEntry) {
        await saveEntry({ ...baseEntry, photoCount: nextList.length });
      }
      if (user && isOnline) {
        try {
          await deleteCloudPhoto(user.uid, entryDate, photoId);
        } catch (err) {
          console.error('Failed to delete cloud photo:', err);
        }
      }
      showToast('Photo removed.');
    },
    [photosByEntry, entriesMap, saveEntry, user, isOnline, showToast]
  );

  const updateGoals = useCallback(
    async (goals: {
      displayName: string;
      dailyCalorieGoal: number;
      dailyWaterGoal: number;
      dailyExerciseGoal: number;
    }) => {
      const nextProfile: UserProfile = {
        ...profile,
        displayName: goals.displayName.slice(0, LIMITS.DISPLAY_NAME_MAX),
        dailyCalorieGoal: goals.dailyCalorieGoal,
        dailyWaterGoal: goals.dailyWaterGoal,
        dailyExerciseGoal: goals.dailyExerciseGoal,
      };
      setProfile(nextProfile);
      saveLocalProfileMeta({
        displayName: nextProfile.displayName,
        vaultEnabled: nextProfile.vaultEnabled,
        vaultSalt: nextProfile.vaultSalt,
        vaultVerifier: nextProfile.vaultVerifier,
        dailyCalorieGoal: nextProfile.dailyCalorieGoal,
        dailyWaterGoal: nextProfile.dailyWaterGoal,
        dailyExerciseGoal: nextProfile.dailyExerciseGoal,
      });

      if (user && isOnline) {
        await updateCloudUserGoals(user.uid, goals);
      }
      showToast('Preferences saved.');
    },
    [profile, user, isOnline, showToast]
  );

  const enableVaultEncryption = useCallback(
    async (passphrase: string) => {
      const salt = generateSaltBase64();
      const key = await deriveKeyFromPassphrase(passphrase, salt);
      const verifier = await createVaultVerifier(key);

      setVaultKey(key);
      const nextProfile: UserProfile = {
        ...profile,
        vaultEnabled: true,
        vaultSalt: salt,
        vaultVerifier: verifier,
      };
      setProfile(nextProfile);
      saveLocalProfileMeta({
        displayName: nextProfile.displayName,
        vaultEnabled: true,
        vaultSalt: salt,
        vaultVerifier: verifier,
        dailyCalorieGoal: nextProfile.dailyCalorieGoal,
        dailyWaterGoal: nextProfile.dailyWaterGoal,
        dailyExerciseGoal: nextProfile.dailyExerciseGoal,
      });

      if (user && isOnline) {
        setIsSyncing(true);
        try {
          await updateCloudVaultConfig(user.uid, {
            vaultEnabled: true,
            vaultSalt: salt,
            vaultVerifier: verifier,
          });
          // Re-encrypt existing cloud entries & photos with the new vault key
          for (const entry of Object.values(entriesMap)) {
            if (!entry.locked) {
              await upsertCloudEntry(user.uid, { ...entry, isEncrypted: true }, key);
              const ePhotos = photosByEntry[entry.date] || [];
              for (const p of ePhotos) {
                if (!p.locked) {
                  await upsertCloudPhoto(user.uid, { ...p, isEncrypted: true }, key);
                }
              }
            }
          }
        } finally {
          setIsSyncing(false);
        }
      }
      showToast('AES-256-GCM Privacy Vault enabled.');
    },
    [profile, user, isOnline, entriesMap, photosByEntry, showToast]
  );

  const unlockVault = useCallback(
    async (passphrase: string): Promise<boolean> => {
      if (!profile.vaultSalt || !profile.vaultVerifier) return false;
      const candidateKey = await deriveKeyFromPassphrase(passphrase, profile.vaultSalt);
      const ok = await verifyVaultKey(profile.vaultVerifier, candidateKey);
      if (!ok) return false;
      setVaultKey(candidateKey);
      loadedCloudPhotosRef.current.clear();
      if (rawCloudDocsRef.current.length > 0) {
        await applyCloudDocs(rawCloudDocsRef.current, candidateKey);
      }
      showToast('Privacy Vault unlocked.');
      return true;
    },
    [profile.vaultSalt, profile.vaultVerifier, applyCloudDocs, showToast]
  );

  const lockVault = useCallback(() => {
    setVaultKey(null);
    loadedCloudPhotosRef.current.clear();
    showToast('Diary locked.');
  }, [showToast]);

  const disableVaultEncryption = useCallback(async () => {
    const nextProfile: UserProfile = {
      ...profile,
      vaultEnabled: false,
      vaultSalt: '',
      vaultVerifier: '',
    };
    setProfile(nextProfile);
    setVaultKey(null);
    saveLocalProfileMeta({
      displayName: nextProfile.displayName,
      vaultEnabled: false,
      vaultSalt: '',
      vaultVerifier: '',
      dailyCalorieGoal: nextProfile.dailyCalorieGoal,
      dailyWaterGoal: nextProfile.dailyWaterGoal,
      dailyExerciseGoal: nextProfile.dailyExerciseGoal,
    });

    if (user && isOnline) {
      setIsSyncing(true);
      try {
        await updateCloudVaultConfig(user.uid, {
          vaultEnabled: false,
          vaultSalt: '',
          vaultVerifier: '',
        });
        for (const entry of Object.values(entriesMap)) {
          if (!entry.locked) {
            await upsertCloudEntry(user.uid, { ...entry, isEncrypted: false }, null);
            const ePhotos = photosByEntry[entry.date] || [];
            for (const p of ePhotos) {
              if (!p.locked) {
                await upsertCloudPhoto(user.uid, { ...p, isEncrypted: false }, null);
              }
            }
          }
        }
      } finally {
        setIsSyncing(false);
      }
    }
    showToast('Passphrase lock removed. On-device storage remains encrypted.');
  }, [profile, user, isOnline, entriesMap, photosByEntry, showToast]);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in — cloud backup active.');
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== 'auth/popup-closed-by-user') {
        showToast('Could not complete Google sign-in.');
      }
    }
  }, [showToast]);

  const signOutAccount = useCallback(async () => {
    await signOut(auth);
    showToast('Signed out. Local encrypted entries remain on this device.');
  }, [showToast]);

  const loadSampleDay = useCallback(
    async (targetDate?: string) => {
      const date = targetDate || selectedDate;
      const sampleEntry = recomputeEntryTotals({
        ...createEmptyEntry(date),
        title: 'Quiet morning run and focused afternoon',
        notes:
          'Started early along the riverside path before the fog lifted. Keeping my phone in airplane mode for the first ninety minutes made a noticeable difference in calm and clarity. Cooked a balanced grain bowl for lunch and wrapped up reading two chapters before dinner.',
        moodCheckins: [
          {
            id: 'sm_1',
            time: '07:45',
            moodId: 'calm',
            label: 'Calm',
            score: 4,
            note: 'Cool air and steady pace on the trail',
          },
          {
            id: 'sm_2',
            time: '14:20',
            moodId: 'energized',
            label: 'Energized',
            score: 5,
            note: 'Cleared deep work block without distraction',
          },
          {
            id: 'sm_3',
            time: '21:10',
            moodId: 'content',
            label: 'Content',
            score: 4,
            note: 'Winding down with tea and light reading',
          },
        ],
        activities: [
          { id: 'sa_1', label: 'Outdoor Walk', time: '07:15', durationMinutes: 25, category: 'Wellness' },
          { id: 'sa_2', label: 'Deep Work', time: '09:30', durationMinutes: 120, category: 'Focus' },
          { id: 'sa_3', label: 'Cooking', time: '12:15', durationMinutes: 35, category: 'Home' },
          { id: 'sa_4', label: 'Reading', time: '20:30', durationMinutes: 40, category: 'Rest' },
        ],
        exercises: [
          {
            id: 'se_1',
            type: 'Run',
            minutes: 38,
            intensity: 'Moderate',
            calories: 360,
            time: '07:05',
            note: '6.2 km riverside loop, easy breathing',
          },
          {
            id: 'se_2',
            type: 'Stretching',
            minutes: 15,
            intensity: 'Light',
            calories: 45,
            time: '18:15',
            note: 'Hip mobility and shoulders',
          },
        ],
        meals: [
          {
            id: 'sf_1',
            slot: 'Breakfast',
            name: 'Steel-cut oats with blueberries & toasted walnuts',
            calories: 430,
            proteinGrams: 16,
            time: '08:15',
            note: 'With green tea',
          },
          {
            id: 'sf_2',
            slot: 'Lunch',
            name: 'Roasted zucchini, avocado & poached egg grain bowl',
            calories: 640,
            proteinGrams: 28,
            time: '12:50',
            note: 'Fresh dill & pumpkin seeds',
          },
          {
            id: 'sf_3',
            slot: 'Dinner',
            name: 'Baked salmon with steamed greens and jasmine rice',
            calories: 710,
            proteinGrams: 42,
            time: '19:10',
            note: 'Light ginger-soy glaze',
          },
        ],
        waterGlasses: 7,
      });

      await saveEntry(sampleEntry);

      try {
        const [trailDataUrl, mealDataUrl] = await Promise.all([
          compressImageUrl('/src/assets/images/sample_trail_run_1796267864935.jpg'),
          compressImageUrl('/src/assets/images/sample_meal_bowl_1796267864522.jpg'),
        ]);
        await addPhoto(date, trailDataUrl, 'Early morning riverside trail run');
        await addPhoto(date, mealDataUrl, 'Lunch grain bowl with avocado and poached egg');
      } catch {
        // Entry is still saved even if sample images cannot be converted
      }
      showToast('Sample day loaded — try editing or exporting a PDF report.');
    },
    [selectedDate, saveEntry, addPhoto, showToast]
  );

  const exportLocalBackupJson = useCallback(() => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      profile: {
        displayName: profile.displayName,
        dailyCalorieGoal: profile.dailyCalorieGoal,
        dailyWaterGoal: profile.dailyWaterGoal,
        dailyExerciseGoal: profile.dailyExerciseGoal,
      },
      entries: Object.values(entriesMap).filter((e) => !e.locked),
      photos: Object.values(photosByEntry)
        .flat()
        .filter((p) => !p.locked),
    };
    return JSON.stringify(payload, null, 2);
  }, [profile, entriesMap, photosByEntry]);

  const importLocalBackupJson = useCallback(
    async (jsonText: string): Promise<number> => {
      const parsed = JSON.parse(jsonText) as {
        entries?: DiaryEntry[];
        photos?: DiaryPhoto[];
      };
      let imported = 0;
      if (Array.isArray(parsed.entries)) {
        for (const entry of parsed.entries) {
          if (entry && typeof entry.date === 'string' && LIMITS.DATE_REGEX.test(entry.date)) {
            await saveEntry({ ...createEmptyEntry(entry.date), ...entry });
            imported += 1;
          }
        }
      }
      if (Array.isArray(parsed.photos)) {
        for (const p of parsed.photos) {
          if (p && p.entryId && p.dataUrl && LIMITS.DATE_REGEX.test(p.entryId)) {
            await addPhoto(p.entryId, p.dataUrl, p.caption || '');
          }
        }
      }
      showToast(`Imported ${imported} diary ${imported === 1 ? 'entry' : 'entries'}.`);
      return imported;
    },
    [saveEntry, addPhoto, showToast]
  );

  const entriesList = useMemo(
    () => Object.values(entriesMap).sort((a, b) => b.date.localeCompare(a.date)),
    [entriesMap]
  );

  const currentEntry = useMemo(
    () => entriesMap[selectedDate] || createEmptyEntry(selectedDate),
    [entriesMap, selectedDate]
  );

  const currentPhotos = useMemo(
    () => photosByEntry[selectedDate] || [],
    [photosByEntry, selectedDate]
  );

  const pendingCount = useMemo(
    () =>
      Object.values(entriesMap).filter((e) => e.syncStatus === 'pending' && !e.locked).length,
    [entriesMap]
  );

  const vaultLocked = profile.vaultEnabled && !vaultKey;

  const value: DiaryContextValue = {
    user,
    authReady,
    profile,
    entriesMap,
    entriesList,
    photosByEntry,
    selectedDate,
    setSelectedDate,
    currentEntry,
    currentPhotos,
    isOnline,
    isSyncing,
    lastSyncedAt,
    pendingCount,
    vaultLocked,
    toastMessage,
    showToast,
    signInWithGoogle,
    signOutAccount,
    saveEntry,
    removeEntry,
    addPhoto,
    updatePhotoCaption,
    removePhoto,
    updateGoals,
    enableVaultEncryption,
    unlockVault,
    lockVault,
    disableVaultEncryption,
    syncNow,
    loadSampleDay,
    exportLocalBackupJson,
    importLocalBackupJson,
  };

  return <DiaryContext.Provider value={value}>{children}</DiaryContext.Provider>;
};

export function useDiary() {
  const ctx = useContext(DiaryContext);
  if (!ctx) throw new Error('useDiary must be used inside DiaryProvider');
  return ctx;
}
