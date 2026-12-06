/**
 * Phase 0: Payload-First Security Test Suite for Daymark Firestore Rules.
 * Verifies all 12 "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.
 * Intended to be executed with @firebase/rules-unit-testing against the Firebase Emulator.
 */
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, updateDoc, collection, serverTimestamp, Timestamp } from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

const VALID_PROFILE = (uid: string) => ({
  uid,
  displayName: 'Alex Rivera',
  vaultEnabled: false,
  vaultSalt: '',
  vaultVerifier: '',
  dailyCalorieGoal: 2200,
  dailyWaterGoal: 8,
  dailyExerciseGoal: 45,
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
});

const VALID_ENTRY = (userId: string, date = '2026-12-03') => ({
  userId,
  date,
  moodScore: 4,
  moodLabel: 'Calm',
  exerciseMinutes: 35,
  caloriesIn: 1850,
  caloriesOut: 320,
  waterGlasses: 7,
  activityCount: 3,
  photoCount: 0,
  isEncrypted: false,
  encryptedData: '',
  encryptedIv: '',
  title: 'Steady morning routine',
  notes: 'Felt grounded after a morning trail run.',
  moodCheckins: [{ id: 'm1', time: '08:30', label: 'Calm', score: 4, note: 'Rested' }],
  activities: [{ id: 'a1', label: 'Deep Work', time: '09:30' }],
  exercises: [{ id: 'e1', type: 'Run', minutes: 35, intensity: 'Moderate', calories: 320, note: 'Trail' }],
  meals: [{ id: 'f1', slot: 'Lunch', name: 'Grain bowl', calories: 620, time: '12:45' }],
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
});

export async function runDirtyDozenSecurityTests() {
  testEnv = await initializeTestEnvironment({
    projectId: 'daymark-security-test',
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });

  const owner = testEnv.authenticatedContext('user_owner', { email: 'owner@example.com', email_verified: true });
  const attacker = testEnv.authenticatedContext('user_attacker', { email: 'attacker@example.com', email_verified: true });
  const unverified = testEnv.authenticatedContext('user_unverified', { email: 'u@example.com', email_verified: false });

  // Setup valid owner profile
  await assertSucceeds(setDoc(doc(owner.firestore(), 'users/user_owner'), VALID_PROFILE('user_owner')));

  // 1. Cross-Tenant Profile Read
  await assertFails(getDoc(doc(attacker.firestore(), 'users/user_owner')));

  // 2. Unverified Email Write
  await assertFails(setDoc(doc(unverified.firestore(), 'users/user_unverified'), VALID_PROFILE('user_unverified')));

  // 3. Shadow Field Injection (Ghost Key)
  await assertFails(
    setDoc(doc(attacker.firestore(), 'users/user_attacker'), {
      ...VALID_PROFILE('user_attacker'),
      isAdmin: true,
    })
  );

  // 4. Identity Spoofing on Entry
  await assertFails(
    setDoc(doc(owner.firestore(), 'users/user_owner/entries/2026-12-03'), VALID_ENTRY('user_attacker'))
  );

  // 5. Orphaned Entry Without Parent Profile
  await assertFails(
    setDoc(doc(attacker.firestore(), 'users/user_attacker/entries/2026-12-03'), VALID_ENTRY('user_attacker'))
  );

  // 6. ID Poisoning (Malformed Entry ID)
  await assertFails(
    setDoc(doc(owner.firestore(), 'users/user_owner/entries/bad_id_123'), VALID_ENTRY('user_owner', 'bad_id_123'))
  );

  // 7. Client-Forged Timestamp
  await assertFails(
    setDoc(doc(owner.firestore(), 'users/user_owner/entries/2026-12-03'), {
      ...VALID_ENTRY('user_owner'),
      createdAt: Timestamp.fromDate(new Date('2020-01-01T00:00:00Z')),
    })
  );

  // Create valid entry for update tests
  await assertSucceeds(
    setDoc(doc(owner.firestore(), 'users/user_owner/entries/2026-12-03'), VALID_ENTRY('user_owner'))
  );

  // 8. Immutable Field Tampering
  await assertFails(
    updateDoc(doc(owner.firestore(), 'users/user_owner/entries/2026-12-03'), {
      date: '2026-12-04',
      updatedAt: serverTimestamp(),
    })
  );

  // 9. Denial-of-Wallet String Overflow
  await assertFails(
    updateDoc(doc(owner.firestore(), 'users/user_owner/entries/2026-12-03'), {
      notes: 'x'.repeat(10001),
      updatedAt: serverTimestamp(),
    })
  );

  // 10. Unbounded Array / Wrong Type Injection
  await assertFails(
    updateDoc(doc(owner.firestore(), 'users/user_owner/entries/2026-12-03'), {
      meals: ['not-a-map'],
      updatedAt: serverTimestamp(),
    })
  );

  // 11. Orphaned Photo Attachment
  await assertFails(
    setDoc(doc(owner.firestore(), 'users/user_owner/entries/2099-01-01/photos/photo_1'), {
      userId: 'user_owner',
      entryId: '2099-01-01',
      isEncrypted: false,
      dataUrl: 'data:image/jpeg;base64,AAAA',
      encryptedData: '',
      encryptedIv: '',
      caption: 'Orphan photo',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 12. Cross-User Subcollection List Scraping
  await assertFails(getDocs(collection(attacker.firestore(), 'users/user_owner/entries')));

  await testEnv.cleanup();
}
