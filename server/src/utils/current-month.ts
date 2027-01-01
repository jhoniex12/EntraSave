import { z } from 'zod';

/** The caller's local calendar month, "YYYY-MM" (1-based, as in an ISO date). */
export const LocalMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Invalid month');

const HOUR_MS = 60 * 60_000;

/**
 * The month that is "now" for the caller. Transaction dates are local wall-clock
 * values stored as UTC, so near a month's end the server's UTC month can be one
 * off for the caller. `localMonth` is believed only when it is the current month
 * somewhere on Earth (UTC-12 to UTC+14); otherwise, or when absent, UTC decides.
 */
export function currentMonth(localMonth?: string, now: Date = new Date()): {
  year: number;
  /** 0-based, as elsewhere in the API. */
  month: number;
  start: Date;
  /** Exclusive: the first moment of the next month. */
  end: Date;
} {
  const candidates = [0, -12, 14].map((hours) => new Date(now.getTime() + hours * HOUR_MS));
  const match = candidates.find((date) => date.toISOString().slice(0, 7) === localMonth) ?? now;
  const year = match.getUTCFullYear();
  const month = match.getUTCMonth();
  return { year, month, start: new Date(Date.UTC(year, month, 1)), end: new Date(Date.UTC(year, month + 1, 1)) };
}
