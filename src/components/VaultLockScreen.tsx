import React, { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { useDiary } from '../context/DiaryContext';

export const VaultLockScreen: React.FC = () => {
  const { unlockVault } = useDiary();
  const [passphrase, setPassphrase] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passphrase.trim()) {
      setError('Enter your privacy passphrase to decrypt your diary.');
      return;
    }
    setUnlocking(true);
    setError('');
    try {
      const ok = await unlockVault(passphrase);
      if (!ok) {
        setError('Incorrect passphrase. Please try again.');
      } else {
        setPassphrase('');
      }
    } finally {
      setUnlocking(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-12 px-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
          <Lock className="h-5 w-5" />
        </div>
        <h2 className="mt-4 font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
          Diary Vault Locked
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          Your entries and photos are protected with AES-256-GCM encryption. Enter your passphrase
          to decrypt and view them on this device.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="vault-unlock-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Passphrase
            </label>
            <div className="relative">
              <input
                id="vault-unlock-input"
                type={showPass ? 'text' : 'password'}
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                autoFocus
                placeholder="Enter your vault passphrase"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-3.5 pr-11 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'Hide passphrase' : 'Show passphrase'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {error && <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
          </div>

          <button
            type="submit"
            disabled={unlocking}
            className="w-full min-h-[44px] rounded-xl bg-slate-900 dark:bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-60 transition-colors"
          >
            {unlocking ? 'Decrypting...' : 'Unlock Diary'}
          </button>
        </form>
      </div>
    </div>
  );
};
