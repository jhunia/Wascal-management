/* ==========================================================================
   DATE HELPERS: every "due in 7 days" / "3 days late" calculation lives here.
   Uses date-fns (https://date-fns.org). Deadlines are whole days (no times).
   ========================================================================== */
import { addDays, format, parseISO } from 'date-fns';
import { enGB, fr } from 'date-fns/locale';
import i18n from '@/i18n';
import type { ISODate } from '@/types/domain';
import { daysUntil } from './day';

// The pure maths lives in ./day.ts (shared with the server).
export { today, toISO, fromToday, daysUntil } from './day';

function locale() {
  return i18n.language?.startsWith('fr') ? fr : enGB;
}

/** "12 Dec 2026" */
export function formatDate(date: ISODate): string {
  return format(parseISO(date), 'd MMM yyyy', { locale: locale() });
}

/** "12 Dec" (no year), for compact lists */
export function formatShort(date: ISODate): string {
  return format(parseISO(date), 'd MMM', { locale: locale() });
}

/** "Mon 12" */
export function formatDay(date: Date): string {
  return format(date, 'EEE d', { locale: locale() });
}

/** "Wed 9 Dec", for lists where the day of the week helps */
export function formatWeekday(date: ISODate): string {
  return format(parseISO(date), 'EEE d MMM', { locale: locale() });
}

/** "Sunday 6 December", today's date above a page title */
export function formatLongDay(date: Date): string {
  return format(date, 'EEEE d MMMM', { locale: locale() });
}

/** "Aug 2026" (project start/end on the project page). */
export function formatMonthYear(date: ISODate): string {
  return format(parseISO(date), 'MMM yyyy', { locale: locale() });
}

/** "December 2026" */
export function formatMonth(date: Date): string {
  return format(date, 'MMMM yyyy', { locale: locale() });
}

/** Human countdown: "Today", "Tomorrow", "In 5 days", "3 days late" (translated). */
export function relativeDue(date: ISODate): string {
  const d = daysUntil(date);
  if (d === 0) return i18n.t('due.today');
  if (d === 1) return i18n.t('due.tomorrow');
  if (d > 1) return i18n.t('due.inDays', { count: d });
  return i18n.t('due.late', { count: Math.abs(d) });
}

/** Urgency bucket used for colours on the DueChip. */
export type Urgency = 'overdue' | 'urgent' | 'soon' | 'later' | 'done';

export function urgencyOf(due: ISODate, done = false): Urgency {
  if (done) return 'done';
  const d = daysUntil(due);
  if (d < 0) return 'overdue';
  if (d <= 7) return 'urgent';
  if (d <= 30) return 'soon';
  return 'later';
}

export { parseISO, addDays };
