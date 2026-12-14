/** Exact money arithmetic on Decimal strings, as 4-decimal fixed-point bigints. */

const MONEY_SCALE = 10_000n;

export function moneyToScaledInteger(value: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,4}))?$/.exec(value);
  if (!match) return 0n;
  const whole = match[1] ?? '0';
  const fraction = (match[2] ?? '').padEnd(4, '0');
  return BigInt(whole) * MONEY_SCALE + BigInt(fraction);
}

export function scaledIntegerToMoney(value: bigint): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const whole = absolute / MONEY_SCALE;
  const fraction = (absolute % MONEY_SCALE).toString().padStart(4, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${fraction}`;
}

/** Round a Decimal string to the currency's minor units (2dp; 0 for JPY), half up. */
export function roundToCurrency(value: string, currency: string): string {
  const digits = new Intl.NumberFormat('en-US', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
  const units = moneyToScaledInteger(value);
  const step = 10n ** BigInt(4 - Math.min(digits, 4));
  const rounded = ((units + step / 2n) / step) * step;
  const text = scaledIntegerToMoney(rounded);
  return digits === 0 ? text.split('.')[0] ?? text : text.slice(0, text.length - (4 - digits));
}
