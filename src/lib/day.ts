/* ==========================================================================
   PURE DATE MATHS (no translations, no browser-only code), so the SAME file is
   used by the frontend and by the server (server/ imports it). Deadlines are
   whole days. src/lib/dates.ts re-exports these and adds formatting.
   ========================================================================== */
import { addDays, differenceInCalendarDays, format, parseISO, startOfDay } from 'date-fns';

/** Today at midnight. All "days left" maths starts from here. */
export function today(): Date {
  return startOfDay(new Date());
}

/** Date → "2026-12-01" */
export function toISO(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

/** Today shifted by N days, as an ISO string. */
export function fromToday(days: number): string {
  return toISO(addDays(today(), days));
}

/** Days from today until the date. Negative = in the past (overdue). */
export function daysUntil(date: string): number {
  return differenceInCalendarDays(parseISO(date), today());
}
