import React, { useMemo, useState } from 'react';
import { FileDown } from 'lucide-react';
import { useDiary } from '../context/DiaryContext';
import { generateDiaryPdfReport } from '../lib/pdfExport';
import { formatDateISO, getTodayISO } from '../types/diary';
import { VaultLockScreen } from './VaultLockScreen';

function shiftDays(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return formatDateISO(new Date(y, (m || 1) - 1, (d || 1) + delta));
}

export const PdfExportView: React.FC = () => {
  const { entriesList, photosByEntry, profile, vaultLocked, showToast } = useDiary();
  const today = getTodayISO();

  const [reportTitle, setReportTitle] = useState('Daymark Personal Wellness & Diary Report');
  const [startDate, setStartDate] = useState(() => shiftDays(today, -6));
  const [endDate, setEndDate] = useState(today);
  const [includeMood, setIncludeMood] = useState(true);
  const [includeJournal, setIncludeJournal] = useState(true);
  const [includeActivities, setIncludeActivities] = useState(true);
  const [includeExercise, setIncludeExercise] = useState(true);
  const [includeFood, setIncludeFood] = useState(true);
  const [includePhotos, setIncludePhotos] = useState(true);
  const [exporting, setExporting] = useState(false);

  const matchedEntries = useMemo(
    () =>
      entriesList.filter((e) => !e.locked && e.date >= startDate && e.date <= endDate),
    [entriesList, startDate, endDate]
  );

  const matchedPhotosCount = useMemo(
    () =>
      matchedEntries.reduce(
        (sum, e) => sum + (photosByEntry[e.date] || []).filter((p) => !p.locked).length,
        0
      ),
    [matchedEntries, photosByEntry]
  );

  if (vaultLocked) {
    return <VaultLockScreen />;
  }

  const applyPreset = (preset: 'today' | '7d' | '30d' | 'all') => {
    if (preset === 'today') {
      setStartDate(today);
      setEndDate(today);
    } else if (preset === '7d') {
      setStartDate(shiftDays(today, -6));
      setEndDate(today);
    } else if (preset === '30d') {
      setStartDate(shiftDays(today, -29));
      setEndDate(today);
    } else if (preset === 'all') {
      if (entriesList.length > 0) {
        const sorted = [...entriesList].sort((a, b) => a.date.localeCompare(b.date));
        setStartDate(sorted[0].date);
        setEndDate(sorted[sorted.length - 1].date);
      } else {
        setStartDate(today);
        setEndDate(today);
      }
    }
  };

  const handleDownloadPdf = () => {
    setExporting(true);
    try {
      generateDiaryPdfReport(entriesList, photosByEntry, {
        title: reportTitle.trim() || 'Daymark Personal Diary Report',
        authorName: profile.displayName || 'Personal Archive',
        startDate,
        endDate,
        includeMood,
        includeJournal,
        includeActivities,
        includeExercise,
        includeFood,
        includePhotos,
      });
      showToast('PDF report downloaded.');
    } catch (err) {
      console.error('PDF export failed:', err);
      showToast('Could not generate PDF report.');
    } finally {
      setExporting(false);
    }
  };

  const sections = [
    { id: 'mood', label: 'Mood check-ins & daily ratings', checked: includeMood, set: setIncludeMood },
    { id: 'journal', label: 'Journal headlines & written reflections', checked: includeJournal, set: setIncludeJournal },
    { id: 'activities', label: 'Daily activities timeline', checked: includeActivities, set: setIncludeActivities },
    { id: 'exercise', label: 'Exercise sessions & calories burned', checked: includeExercise, set: setIncludeExercise },
    { id: 'food', label: 'Food log, calories & water intake', checked: includeFood, set: setIncludeFood },
    { id: 'photos', label: 'Embedded photo attachments & captions', checked: includePhotos, set: setIncludePhotos },
  ];

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Offline Report Generator · Instant local PDF download
        </p>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Export PDF Report
        </h1>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-6">
        {/* Report Title */}
        <div>
          <label
            htmlFor="pdf-report-title"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Report Title
          </label>
          <input
            id="pdf-report-title"
            type="text"
            value={reportTitle}
            maxLength={100}
            onChange={(e) => setReportTitle(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        {/* Date Range */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Date Range</p>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['today', 'Today'],
                  ['7d', 'Last 7 Days'],
                  ['30d', 'Last 30 Days'],
                  ['all', 'All Entries'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyPreset(key)}
                  className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* Section Checkboxes */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-5">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Included Sections
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {sections.map((s) => (
              <label
                key={s.id}
                className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                <input
                  type="checkbox"
                  checked={s.checked}
                  onChange={(e) => s.set(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>{s.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Summary & Download CTA */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs text-slate-600 dark:text-slate-400">
            Ready to compile{' '}
            <strong className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
              {matchedEntries.length}
            </strong>{' '}
            diary {matchedEntries.length === 1 ? 'day' : 'days'}
            {includePhotos && (
              <>
                {' '}
                and{' '}
                <strong className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                  {matchedPhotosCount}
                </strong>{' '}
                {matchedPhotosCount === 1 ? 'photo' : 'photos'}
              </>
            )}
            . Generated entirely on your device.
          </div>

          <button
            type="button"
            disabled={exporting}
            onClick={handleDownloadPdf}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <FileDown className="h-4 w-4" />
            <span>{exporting ? 'Generating PDF...' : 'Download PDF Report'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
