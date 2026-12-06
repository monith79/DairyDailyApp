import React, { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Download,
  Lock,
  LogOut,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Unlock,
  Upload,
} from 'lucide-react';
import { useDiary } from '../context/DiaryContext';
import type { ThemeMode } from '../hooks/useTheme';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  theme: ThemeMode;
  onSetTheme: (mode: ThemeMode) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ theme, onSetTheme }) => {
  const {
    user,
    profile,
    isOnline,
    isSyncing,
    lastSyncedAt,
    pendingCount,
    vaultLocked,
    signInWithGoogle,
    signOutAccount,
    updateGoals,
    enableVaultEncryption,
    lockVault,
    disableVaultEncryption,
    syncNow,
    exportLocalBackupJson,
    importLocalBackupJson,
    showToast,
  } = useDiary();

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [calorieGoal, setCalorieGoal] = useState(String(profile.dailyCalorieGoal));
  const [exerciseGoal, setExerciseGoal] = useState(String(profile.dailyExerciseGoal));
  const [waterGoal, setWaterGoal] = useState(String(profile.dailyWaterGoal));
  const [savingGoals, setSavingGoals] = useState(false);

  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [vaultError, setVaultError] = useState('');
  const [vaultBusy, setVaultBusy] = useState(false);

  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setCalorieGoal(String(profile.dailyCalorieGoal));
    setExerciseGoal(String(profile.dailyExerciseGoal));
    setWaterGoal(String(profile.dailyWaterGoal));
  }, [profile]);

  const handleSaveGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGoals(true);
    try {
      await updateGoals({
        displayName: displayName.trim() || 'Personal Diary',
        dailyCalorieGoal: Math.max(500, Math.min(10000, parseInt(calorieGoal, 10) || 2100)),
        dailyExerciseGoal: Math.max(5, Math.min(600, parseInt(exerciseGoal, 10) || 40)),
        dailyWaterGoal: Math.max(1, Math.min(30, parseInt(waterGoal, 10) || 8)),
      });
    } finally {
      setSavingGoals(false);
    }
  };

  const handleEnableVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passphrase.length < 6) {
      setVaultError('Choose a passphrase of at least 6 characters.');
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setVaultError('Passphrases do not match.');
      return;
    }
    setVaultError('');
    setVaultBusy(true);
    try {
      await enableVaultEncryption(passphrase);
      setPassphrase('');
      setConfirmPassphrase('');
    } finally {
      setVaultBusy(false);
    }
  };

  const handleDownloadJsonBackup = () => {
    const json = exportLocalBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daymark-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup file downloaded.');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importLocalBackupJson(text);
    } catch {
      showToast('Invalid backup file format.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Account, Security & Device Preferences
        </p>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Settings
        </h1>
      </div>

      {/* Cloud Backup & Sync */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {isOnline ? (
              <Cloud className="h-5 w-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
            ) : (
              <CloudOff className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
            )}
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Cloud Backup & Cross-Device Sync
              </h2>
              {user ? (
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  Signed in as <strong className="text-slate-900 dark:text-slate-200">{user.email}</strong>
                  {' · '}
                  {pendingCount > 0
                    ? `${pendingCount} pending ${pendingCount === 1 ? 'entry' : 'entries'}`
                    : 'All entries synced'}
                  {lastSyncedAt
                    ? ` · Last backup ${new Date(lastSyncedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`
                    : ''}
                </p>
              ) : (
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  Your entries are encrypted locally on this device. Sign in with Google to back up
                  securely to the cloud and sync across iOS, Android, and desktop.
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <>
                <button
                  type="button"
                  disabled={isSyncing || !isOnline}
                  onClick={() => void syncNow()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSyncing ? 'Syncing...' : 'Sync Now'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void signOutAccount()}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                Sign in with Google
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Local Data Encryption & Privacy Vault */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Local Encryption & Privacy Vault
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Offline storage in IndexedDB is always encrypted at rest with a non-extractable
              AES-256-GCM device key. Add a personal passphrase below for zero-knowledge end-to-end
              encryption across cloud backups and manual diary locking.
            </p>
          </div>
        </div>

        {profile.vaultEnabled ? (
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-700 dark:text-slate-300">
              <strong className="text-emerald-700 dark:text-emerald-400">
                Passphrase Vault Active
              </strong>{' '}
              · AES-256-GCM (PBKDF2 150,000 iterations)
            </div>
            <div className="flex items-center gap-2">
              {!vaultLocked && (
                <button
                  type="button"
                  onClick={lockVault}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-blue-600 px-3.5 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-blue-500 whitespace-nowrap"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Lock Now</span>
                </button>
              )}
              {!vaultLocked && (
                <button
                  type="button"
                  onClick={() => void disableVaultEncryption()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  <span>Remove Passphrase</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleEnableVault}
            className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="New passphrase (min 6 chars)"
                className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100"
              />
              <input
                type="password"
                value={confirmPassphrase}
                onChange={(e) => setConfirmPassphrase(e.target.value)}
                placeholder="Confirm passphrase"
                className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            {vaultError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{vaultError}</p>
            )}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Your passphrase never leaves your device and cannot be recovered if forgotten.
              </p>
              <button
                type="submit"
                disabled={vaultBusy}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-blue-600 px-4 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>{vaultBusy ? 'Encrypting...' : 'Enable Passphrase Vault'}</span>
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Appearance (Light / Dark Mode) */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Appearance
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Switch between daylight and comfortable nighttime reading modes
            </p>
          </div>
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-1">
            <button
              type="button"
              onClick={() => onSetTheme('light')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-medium transition-colors ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() => onSetTheme('dark')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-medium transition-colors ${
                theme === 'dark'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              <span>Dark</span>
            </button>
          </div>
        </div>
      </section>

      {/* Daily Wellness Goals */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Daily Targets & Profile
        </h2>
        <form onSubmit={handleSaveGoals} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Name on PDF Reports
            </label>
            <input
              type="text"
              value={displayName}
              maxLength={100}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Daily Calories (kcal)
              </label>
              <input
                type="number"
                min={500}
                max={10000}
                value={calorieGoal}
                onChange={(e) => setCalorieGoal(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Daily Exercise (min)
              </label>
              <input
                type="number"
                min={5}
                max={600}
                value={exerciseGoal}
                onChange={(e) => setExerciseGoal(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Daily Water (glasses)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={waterGoal}
                onChange={(e) => setWaterGoal(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingGoals}
            className="min-h-[44px] rounded-xl bg-slate-900 dark:bg-blue-600 px-5 text-sm font-medium text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-60 transition-colors"
          >
            {savingGoals ? 'Saving...' : 'Save Preferences'}
          </button>
        </form>
      </section>

      {/* Cross-Platform Mobile App & JSON Archive */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Mobile App & Portable Backups
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Install Daymark on iOS or Android for full-screen standalone access, or export a local
            JSON archive of your entries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <div className="w-full sm:w-auto">
            <PWAInstallButton alwaysShowGuide />
          </div>
          <button
            type="button"
            onClick={handleDownloadJsonBackup}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>Export JSON Backup</span>
          </button>
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            <span>Import JSON</span>
          </button>
          <input
            ref={importRef}
            type="file"
            accept="application/json"
            onChange={handleImportJson}
            className="hidden"
          />
        </div>
      </section>
    </div>
  );
};
