import type { Prisma } from '@prisma/client';
import { DEFAULT_CURRENCY } from '@/utils/currencies';

/**
 * Money helpers (docs/ARCHITECTURE.md §9). Money is stored as Decimal(19,4) and
 * MUST NOT be turned into a JS float anywhere. At the DTO boundary we serialize
 * to a string so precision survives transport to the client and (future) APIs.
 */
export type DecimalLike = Prisma.Decimal | string | number;

/** Serialize a Decimal to a fixed-precision string for DTOs/transport. */
export function decimalToString(value: { toString(): string }): string {
  return value.toString();
}

/**
 * Format a money string for DISPLAY only. The Number() conversion here is for
 * presentation (Intl formatting) — never use it for storage or arithmetic.
 */
export function formatMoney(value: string, currency: string = DEFAULT_CURRENCY): string {
  const n = Number(value);
  // Let Intl apply each currency's own fraction rules (e.g. JPY has 0 decimals).
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).format(Number.isFinite(n) ? n : 0);
}

/** A money total in one currency (ISO 4217 code + Decimal string). */
export interface CurrencyAmount {
  currency: string;
  amount: string;
}

/**
 * Fixed-point money arithmetic without floats or Prisma. Money is carried as a
 * bigint count of 1/10,000 units, matching the Decimal(19,4) column scale.
 */
export const MONEY_SCALE = 10_000n;

/** Parse a Decimal string ("-12.5", "3.1415") into scaled integer units. */
export function toUnits(value: string): bigint {
  const match = /^(-)?(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!match) throw new Error('Invalid money value');
  const [, sign, whole = '0', fraction = ''] = match;
  const units = BigInt(whole) * MONEY_SCALE + BigInt(fraction.padEnd(4, '0').slice(0, 4) || '0');
  return sign ? -units : units;
}

/** Serialize scaled integer units back to a 4dp Decimal string. */
export function fromUnits(units: bigint): string {
  const negative = units < 0n;
  const absolute = negative ? -units : units;
  const whole = absolute / MONEY_SCALE;
  const fraction = (absolute % MONEY_SCALE).toString().padStart(4, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${fraction}`;
}

/** Integer division rounding half away from zero (bigint `/` truncates). */
export function divRound(numerator: bigint, denominator: bigint): bigint {
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  const absRemainder = remainder < 0n ? -remainder : remainder;
  const absDenominator = denominator < 0n ? -denominator : denominator;
  if (absRemainder * 2n < absDenominator) return quotient;
  return (numerator < 0n) !== (denominator < 0n) ? quotient - 1n : quotient + 1n;
}
