/**
 * Money arrives and leaves as exact decimal strings. Numbers are used only to
 * display them, never to store or send an amount.
 */
const formatters = new Map<string, Intl.NumberFormat>();

function formatter(currency: string, whole: boolean): Intl.NumberFormat {
  const key = `${currency}|${whole}`;
  let cached = formatters.get(key);
  if (!cached) {
    cached = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      ...(whole ? { maximumFractionDigits: 0, minimumFractionDigits: 0 } : {}),
    });
    formatters.set(key, cached);
  }
  return cached;
}

/** "₱1,234.50"; `signed` adds "+" to positive values; negatives use a true minus. */
export function formatMoney(value: string | number, currency: string, options: { signed?: boolean; whole?: boolean } = {}): string {
  const amount = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(amount)) return '—';
  const text = formatter(currency, options.whole ?? false).format(Math.abs(amount));
  if (amount < 0) return `−${text}`;
  return options.signed && amount > 0 ? `+${text}` : text;
}

/** What was typed, as the API's decimal string ("1234.5"), or null when it is not a valid amount. */
export function parseAmount(text: string, allowNegative = false): string | null {
  let cleaned = text.trim().replace(/,/g, '');
  let negative = false;
  if (allowNegative && cleaned.startsWith('-')) {
    negative = true;
    cleaned = cleaned.slice(1);
  }
  if (!/^\d{1,15}(\.\d{1,4})?$/.test(cleaned)) return null;
  return negative ? `-${cleaned}` : cleaned;
}

/** "45000.0000" -> "45000", "120.5000" -> "120.5" (to edit a stored amount). */
export function trimAmount(value: string): string {
  return value.includes('.') ? value.replace(/0+$/, '').replace(/\.$/, '') : value;
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Wall-clock times, as on the website: the local date and time picked are sent
 * as the UTC instant with the same digits, and shown back the same way.
 */
export function toWallClockISO(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:00.000Z`;
}

/** The local Date showing the same digits as a stored time. */
export function fromWallClockISO(iso: string): Date {
  const [y, m, d, h, min] = iso.slice(0, 16).split(/[-T:]/).map(Number);
  return new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1, h ?? 0, min ?? 0);
}

/** "Tuesday, 8 December" for a "YYYY-MM-DD" day. */
export function dayTitle(day: string): string {
  return fromWallClockISO(`${day}T12:00`).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** "8 Dec". */
export function shortDay(day: string): string {
  return fromWallClockISO(`${day}T12:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
}

/** "9:04 pm" from a stored time. */
export function timeOf(iso: string): string {
  return fromWallClockISO(iso).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' });
}

export function monthTitle(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString('en-AU', { month: 'long', year: 'numeric' });
}
