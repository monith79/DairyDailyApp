import React, { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  compact?: boolean;
  alwaysShowGuide?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  alwaysShowGuide = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled && !alwaysShowGuide) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 text-white font-medium transition-colors hover:bg-blue-700 active:scale-[0.98] whitespace-nowrap shrink-0 ${
          compact ? 'min-h-[40px] px-3 py-2 text-xs' : 'min-h-[44px] w-full px-4 py-2.5 text-sm'
        }`}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS || alwaysShowGuide) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-medium transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 ${
            compact ? 'min-h-[40px] px-3 py-2 text-xs' : 'min-h-[44px] w-full px-4 py-2.5 text-sm'
          }`}
        >
          <Smartphone className="h-4 w-4 shrink-0" />
          <span>{isIOS ? 'Install on iOS' : 'Mobile App Setup'}</span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
            onClick={() => setShowGuide(false)}
          >
            <div
              className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Install Daymark on Mobile
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Works offline like a native app on iOS and Android
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install instructions"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-5 space-y-4 text-sm text-slate-700 dark:text-slate-300">
                <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    iPhone & iPad (Safari)
                  </p>
                  <ol className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400 list-decimal list-inside">
                    <li>
                      Tap the <Share className="inline h-3.5 w-3.5 mx-0.5 -mt-0.5" />{' '}
                      <strong className="text-slate-800 dark:text-slate-200">Share</strong> button in
                      the Safari toolbar.
                    </li>
                    <li>
                      Scroll down and select{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        Add to Home Screen
                      </strong>
                      .
                    </li>
                    <li>Tap Add to launch Daymark full-screen with offline sync.</li>
                  </ol>
                </div>

                <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Android (Chrome / Edge)
                  </p>
                  <ol className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400 list-decimal list-inside">
                    <li>Open the browser menu (three dots in the upper right).</li>
                    <li>
                      Tap{' '}
                      <strong className="text-slate-800 dark:text-slate-200">Install app</strong> or{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        Add to Home screen
                      </strong>
                      .
                    </li>
                  </ol>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-6 w-full min-h-[44px] rounded-xl bg-slate-900 dark:bg-blue-600 py-2.5 text-sm font-medium text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-4 z-40 flex items-center gap-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/95 px-3.5 py-2 text-xs font-medium text-amber-900 dark:text-amber-200 shadow-md"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline mode — changes encrypted locally and queued to sync</span>
    </div>
  );
};
