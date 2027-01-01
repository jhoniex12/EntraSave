/**
 * Display helpers (CODING_STANDARDS.md §5). Money is a string everywhere in the
 * app; `Number()` here is for Intl formatting ONLY — never for storage or
 * arithmetic. Mirrors the server's `shared/money.ts` and `shared/currencies.ts`.
 */
export const SUPPORTED_CURRENCIES = [
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$' },
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$' },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
];

export function formatMoney(value: string, currency = 'AUD'): string {
  const n = Number(value);
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(
    Number.isFinite(n) ? n : 0,
  );
}

/**
 * Card precision: whole units from 1,000 up ("₱142,350"), the currency's own
 * minor units below that. The exact value belongs in the tooltip.
 */
export function formatMoneyShort(value: string, currency = 'AUD'): string {
  const n = Number(value);
  const safe = Number.isFinite(n) ? n : 0;
  // Set both bounds: older Safari throws a RangeError when max < the currency's default min.
  const whole = Math.abs(safe) >= 1000 ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {};
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, ...whole }).format(safe);
}

/** Axis labels: "₱150K", "A$1.2M". */
export function formatMoneyCompact(value: number, currency = 'AUD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

/**
 * An exchange rate as "₱37.12" (per 1 unit of the other currency): two decimals
 * from 10 up, four below so small rates like JPY→PHP 0.3812 keep meaning.
 */
export function formatRate(rate: string, currency: string): string {
  const n = Number(rate);
  const digits = Math.abs(n) >= 10 ? 2 : 4;
  // Both bounds set: older Safari throws when max < the currency's default min.
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits })
    .format(Number.isFinite(n) ? n : 0);
}

/** "+₱42,650" / "−₱1,200" (true minus sign), for nets and signed movements. */
export function formatSignedMoney(value: string, currency = 'AUD', short = true): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n === 0) return short ? formatMoneyShort('0', currency) : formatMoney('0', currency);
  const abs = String(Math.abs(n));
  return `${n > 0 ? '+' : '−'}${short ? formatMoneyShort(abs, currency) : formatMoney(abs, currency)}`;
}

/** Share of a total: never "0.0%" for a real but tiny share. */
export function formatShare(pct: number): string {
  if (!Number.isFinite(pct) || pct <= 0) return '0%';
  if (pct < 0.1) return '<0.1%';
  if (pct < 1) return `${pct.toFixed(1)}%`;
  return `${Math.round(pct)}%`;
}

/** "2026-11-27" -> "27 Nov 2026", for exchange-rate dates. */
export function formatRateDate(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * Transaction dates are timezone-independent wall-clock values: the date/time the
 * user types is stored and shown verbatim, regardless of the server's or the
 * viewer's timezone. These two helpers bridge a `datetime-local` input (a bare
 * "YYYY-MM-DDTHH:mm" wall-clock string) and the ISO value we store. Because
 * storage and display both render in UTC, we deliberately do NOT apply the local
 * timezone offset here — the typed wall clock is stored as-is.
 */

/** The viewer's current calendar month, "YYYY-MM" (transaction dates are local wall-clock values). */
export function localMonthKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** Current local wall clock as a `datetime-local` value ("YYYY-MM-DDTHH:mm"). */
export function toDateTimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Convert a `datetime-local` value ("YYYY-MM-DDTHH:mm") to the stored ISO string
 * by treating the typed wall clock as UTC, so it round-trips unchanged through
 * storage and UTC display no matter where the server or viewer sits.
 */
export function dateTimeLocalToISO(value: string): string {
  return new Date(`${value}Z`).toISOString();
}

const TYPE_LABELS: Record<string, string> = {
  CHECKING: 'Checking',
  SAVINGS: 'Savings',
  CASH: 'Cash',
  CREDIT_CARD: 'Credit Card',
  INVESTMENT: 'Investment',
  OTHER: 'Other',
};

export function accountTypeLabel(type: string): string {
  return TYPE_LABELS[type] ?? type;
}
