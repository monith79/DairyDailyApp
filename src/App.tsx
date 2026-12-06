import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Cloud,
  FileDown,
  Lock,
  Moon,
  Settings,
  Sun,
} from 'lucide-react';
import { DiaryProvider, useDiary } from './context/DiaryContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TodayView } from './components/TodayView';
import { HistoryView } from './components/HistoryView';
import { InsightsView } from './components/InsightsView';
import { PdfExportView } from './components/PdfExportView';
import { SettingsView } from './components/SettingsView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { useTheme } from './hooks/useTheme';

type NavTab = 'today' | 'history' | 'insights' | 'export' | 'settings';

const NAV_ITEMS: { id: NavTab; label: string; mobileLabel: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'today', label: 'Today', mobileLabel: 'Today', icon: BookOpen },
  { id: 'history', label: 'History', mobileLabel: 'History', icon: CalendarDays },
  { id: 'insights', label: 'Insights', mobileLabel: 'Insights', icon: BarChart3 },
  { id: 'export', label: 'Export PDF', mobileLabel: 'PDF', icon: FileDown },
  { id: 'settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings },
];

const DaymarkShell: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const { theme, setTheme, toggleTheme } = useTheme();
  const {
    user,
    profile,
    vaultLocked,
    lockVault,
    signInWithGoogle,
    setSelectedDate,
    toastMessage,
  } = useDiary();

  const handleOpenEntryFromHistory = (date: string) => {
    setSelectedDate(date);
    setActiveTab('today');
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-6">
        <div className="px-2">
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap"
          >
            Daymark
          </button>
        </div>

        <nav className="mt-7 flex-1 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full min-h-[44px] flex items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 dark:bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-2.5 border-t border-slate-200 dark:border-slate-800 pt-4">
          <PWAInstallButton />

          {profile.vaultEnabled && !vaultLocked && (
            <button
              type="button"
              onClick={lockVault}
              className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Lock Vault</span>
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="flex-1 min-w-0 min-h-[42px] flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Cloud className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                  {user.displayName || user.email}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="flex-1 min-h-[42px] rounded-xl bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                Cloud Backup
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Compact Top Header (52px) */}
      <header className="lg:hidden sticky top-0 z-30 h-[52px] pt-safe flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md px-4">
        <button
          type="button"
          onClick={() => setActiveTab('today')}
          className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
        >
          Daymark
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <PWAInstallButton compact />
          {profile.vaultEnabled && !vaultLocked && (
            <button
              type="button"
              onClick={lockVault}
              aria-label="Lock diary vault"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Lock className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-12">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {activeTab === 'today' && <TodayView onOpenExport={() => setActiveTab('export')} />}
          {activeTab === 'history' && <HistoryView onSelectEntry={handleOpenEntryFromHistory} />}
          {activeTab === 'insights' && <InsightsView />}
          {activeTab === 'export' && <PdfExportView />}
          {activeTab === 'settings' && <SettingsView theme={theme} onSetTheme={setTheme} />}
        </div>
      </main>

      {/* Mobile Fixed Bottom Thumb-Zone Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center h-full min-h-[48px] transition-colors ${
                  active
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="mt-1 text-[10px] font-medium tracking-tight">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Offline Connectivity Indicator */}
      <OfflineIndicator />

      {/* Quiet Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 right-4 z-50 rounded-xl bg-slate-900 dark:bg-slate-100 px-4 py-2.5 text-xs font-medium text-white dark:text-slate-900 shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <DiaryProvider>
        <DaymarkShell />
      </DiaryProvider>
    </ErrorBoundary>
  );
}
