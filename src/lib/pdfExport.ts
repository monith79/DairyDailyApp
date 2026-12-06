import { jsPDF } from 'jspdf';
import type { DiaryEntry, DiaryPhoto } from '../types/diary';
import { computeEndTime, formatDurationLabel, formatTime12h } from './timeUtils';

export interface PdfExportOptions {
  title: string;
  authorName: string;
  startDate: string;
  endDate: string;
  includeMood: boolean;
  includeJournal: boolean;
  includeActivities: boolean;
  includeExercise: boolean;
  includeFood: boolean;
  includePhotos: boolean;
}

function formatReadableDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function generateDiaryPdfReport(
  entries: DiaryEntry[],
  photosByEntry: Record<string, DiaryPhoto[]>,
  options: PdfExportOptions
): void {
  const filtered = entries
    .filter((e) => !e.locked && e.date >= options.startDate && e.date <= options.endDate)
    .sort((a, b) => a.date.localeCompare(b.date));

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const contentWidth = pageWidth - margin * 2;

  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(margin, y, contentWidth, 92, 6, 6, 'F');

  doc.setTextColor(248, 250, 252);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(options.title || 'Daymark Daily Diary Report', margin + 22, y + 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `${formatReadableDate(options.startDate)} — ${formatReadableDate(options.endDate)}`,
    margin + 22,
    y + 56
  );
  doc.text(
    `Prepared for ${options.authorName || 'Personal Archive'}  ·  ${filtered.length} day${filtered.length === 1 ? '' : 's'} logged`,
    margin + 22,
    y + 73
  );

  y += 112;

  // Aggregate summary metrics
  const moodEntries = filtered.filter((e) => e.moodScore > 0);
  const avgMood =
    moodEntries.length > 0
      ? (moodEntries.reduce((s, e) => s + e.moodScore, 0) / moodEntries.length).toFixed(1)
      : '—';
  const totalExerciseMin = filtered.reduce((s, e) => s + e.exerciseMinutes, 0);
  const totalCaloriesIn = filtered.reduce((s, e) => s + e.caloriesIn, 0);
  const avgCalories =
    filtered.length > 0 ? Math.round(totalCaloriesIn / filtered.length) : 0;
  const avgWater =
    filtered.length > 0
      ? (filtered.reduce((s, e) => s + e.waterGlasses, 0) / filtered.length).toFixed(1)
      : '0';

  const summaryItems = [
    { label: 'Average Mood', value: avgMood === '—' ? '—' : `${avgMood} / 5` },
    { label: 'Total Exercise', value: `${totalExerciseMin} min` },
    { label: 'Avg Calories / Day', value: `${avgCalories.toLocaleString()} kcal` },
    { label: 'Avg Water / Day', value: `${avgWater} glasses` },
  ];

  const colW = (contentWidth - 24) / 4;
  summaryItems.forEach((item, idx) => {
    const x = margin + idx * (colW + 8);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, colW, 54, 4, 4, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(item.label, x + 10, y + 19);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(item.value, x + 10, y + 39);
  });

  y += 76;

  if (filtered.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(71, 85, 105);
    doc.text('No unlocked diary entries found within the selected date range.', margin, y);
  }

  for (const entry of filtered) {
    ensureSpace(120);

    // Day divider + date heading
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, margin + contentWidth, y);
    y += 20;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(15, 23, 42);
    doc.text(formatReadableDate(entry.date), margin, y);

    if (entry.moodLabel && options.includeMood) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(37, 99, 235);
      const moodStr = `${entry.moodLabel} (${entry.moodScore}/5)`;
      const textWidth = doc.getTextWidth(moodStr);
      doc.text(moodStr, margin + contentWidth - textWidth, y);
    }
    y += 16;

    if (entry.title && options.includeJournal) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(30, 41, 59);
      const titleLines = doc.splitTextToSize(entry.title, contentWidth);
      ensureSpace(titleLines.length * 14 + 8);
      doc.text(titleLines, margin, y);
      y += titleLines.length * 14 + 4;
    }

    if (entry.notes && options.includeJournal) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(51, 65, 85);
      const noteLines = doc.splitTextToSize(entry.notes, contentWidth);
      for (const line of noteLines) {
        ensureSpace(15);
        doc.text(line, margin, y);
        y += 14;
      }
      y += 6;
    }

    if (options.includeMood && entry.moodCheckins.length > 0) {
      ensureSpace(34);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      doc.text('Mood Check-ins', margin, y);
      y += 13;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      const sortedMoods = [...entry.moodCheckins].sort((a, b) => a.time.localeCompare(b.time));
      for (const m of sortedMoods) {
        ensureSpace(15);
        const line = `${formatTime12h(m.time)}  ·  ${m.label} (${m.score}/5)${m.note ? ` — ${m.note}` : ''}`;
        const wrapped = doc.splitTextToSize(line, contentWidth - 10);
        doc.text(wrapped, margin + 8, y);
        y += wrapped.length * 13;
      }
      y += 6;
    }

    if (options.includeActivities && entry.activities.length > 0) {
      ensureSpace(32);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      const totalActMin = entry.activities.reduce((s, a) => s + (a.durationMinutes || 0), 0);
      doc.text(
        totalActMin > 0 ? `Activities (${formatDurationLabel(totalActMin)} tracked)` : 'Activities',
        margin,
        y
      );
      y += 13;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      const sortedActs = [...entry.activities].sort((a, b) => a.time.localeCompare(b.time));
      for (const a of sortedActs) {
        ensureSpace(15);
        const timePart = a.durationMinutes
          ? `${formatTime12h(a.time)} – ${formatTime12h(computeEndTime(a.time, a.durationMinutes))} (${formatDurationLabel(a.durationMinutes)})`
          : formatTime12h(a.time);
        const wrapped = doc.splitTextToSize(`${timePart}  ·  ${a.label}`, contentWidth - 10);
        doc.text(wrapped, margin + 8, y);
        y += wrapped.length * 13;
      }
      y += 6;
    }

    if (options.includeExercise && entry.exercises.length > 0) {
      ensureSpace(36);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `Exercise Log (${formatDurationLabel(entry.exerciseMinutes)} · ${entry.caloriesOut} kcal burned)`,
        margin,
        y
      );
      y += 13;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      const sortedEx = [...entry.exercises].sort((a, b) => a.time.localeCompare(b.time));
      for (const ex of sortedEx) {
        ensureSpace(15);
        const range = `${formatTime12h(ex.time)} – ${formatTime12h(computeEndTime(ex.time, ex.minutes))}`;
        const row = `${range}  ·  ${ex.type} — ${formatDurationLabel(ex.minutes)} (${ex.intensity}, ${ex.calories} kcal)${ex.note ? ` · ${ex.note}` : ''}`;
        const wrapped = doc.splitTextToSize(row, contentWidth - 10);
        doc.text(wrapped, margin + 8, y);
        y += wrapped.length * 13;
      }
      y += 6;
    }

    if (options.includeFood && (entry.meals.length > 0 || entry.waterGlasses > 0)) {
      ensureSpace(36);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `Nutrition & Hydration (${entry.caloriesIn} kcal · ${entry.waterGlasses} glasses of water)`,
        margin,
        y
      );
      y += 13;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      const sortedMeals = [...entry.meals].sort((a, b) => a.time.localeCompare(b.time));
      for (const meal of sortedMeals) {
        ensureSpace(15);
        const proteinPart = meal.proteinGrams ? `, ${meal.proteinGrams}g protein` : '';
        const row = `${formatTime12h(meal.time)}  ·  ${meal.slot}: ${meal.name} (${meal.calories} kcal${proteinPart})${meal.note ? ` — ${meal.note}` : ''}`;
        const wrapped = doc.splitTextToSize(row, contentWidth - 10);
        doc.text(wrapped, margin + 8, y);
        y += wrapped.length * 13;
      }
      y += 6;
    }

    if (options.includePhotos) {
      const entryPhotos = (photosByEntry[entry.date] || []).filter((p) => !p.locked && p.dataUrl);
      if (entryPhotos.length > 0) {
        ensureSpace(150);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(71, 85, 105);
        doc.text('Photo Attachments', margin, y);
        y += 12;

        const thumbW = (contentWidth - 14) / 2;
        const thumbH = 120;
        let col = 0;

        for (const photo of entryPhotos) {
          if (col === 0) {
            ensureSpace(thumbH + 26);
          }
          const px = margin + col * (thumbW + 14);
          try {
            doc.addImage(photo.dataUrl, 'JPEG', px, y, thumbW, thumbH, undefined, 'FAST');
            if (photo.caption) {
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(8.5);
              doc.setTextColor(100, 116, 139);
              doc.text(photo.caption.slice(0, 60), px, y + thumbH + 12);
            }
          } catch {
            // Skip non-JPEG or corrupted image gracefully
          }
          col += 1;
          if (col === 2) {
            col = 0;
            y += thumbH + 24;
          }
        }
        if (col === 1) {
          y += thumbH + 24;
        }
      }
    }

    y += 12;
  }

  // Page numbers in footer
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Daymark Personal Diary  ·  Page ${i} of ${totalPages}`,
      margin,
      pageHeight - 24
    );
  }

  const filename = `Daymark-Report-${options.startDate}-to-${options.endDate}.pdf`;
  doc.save(filename);
}
