import { ServiceUnavailableError, ValidationError } from '@/utils/app-error';
import { logger } from '@/utils/logger';
import { env } from '@/config/env';
import { SUPPORTED_CURRENCY_CODES } from '@/utils/currencies';
import { divRound, fromUnits, toUnits, type CurrencyAmount } from '@/utils/money';
import { fxRateProvider } from '@/repositories/fx.http';
import type { FxRateProvider } from '@/repositories/fx.repository';
import type { FxConversionDTO, FxRatesDTO } from '@/dto/fx.dto';

/**
 * Exchange rates — service layer. Converts money between the supported
 * currencies for ESTIMATED multi-currency totals. Every amount converts at the
 * latest published rate (not the rate on the transaction date), so converted
 * totals are an approximation; stored amounts are never rewritten.
 *
 * Rates are shared by every user, so they are cached process-wide. A failed
 * refresh keeps serving the last good snapshot; only a cold cache with an
 * unreachable provider surfaces an error — and only when a conversion is
 * actually needed (single-currency users never trigger a fetch).
 *
 * All arithmetic is bigint fixed-point: no floats touch money.
 */
/** Rates are held as bigint scaled by 10^RATE_DIGITS. */
const RATE_DIGITS = 12;
const RETRY_AFTER_FAILURE_MS = 5 * 60_000;
const UNAVAILABLE_MESSAGE = 'Exchange rates are unavailable right now. Please try again shortly.';

interface RateTable {
  asOf: string;
  fetchedAt: number;
  /** Units of each currency per 1 quote-base unit, scaled by 10^RATE_DIGITS. */
  rates: Map<string, bigint>;
}

/**
 * Converts amounts into one `target` currency. `ratesAsOf` is null until a
 * conversion has actually been applied (everything was already in `target`).
 */
export interface MoneyConverter {
  readonly target: string;
  readonly ratesAsOf: string | null;
  /** Convert a Decimal string in `currency` to target units. */
  units(amount: string, currency: string): bigint;
  /** Convert and add per-currency totals, in target units. */
  sumUnits(rows: Iterable<CurrencyAmount>): bigint;
  /** Units of target per 1 unit of `currency`, as a Decimal string (6 dp). */
  rate(currency: string): string;
}

export class FxService {
  private table: RateTable | null = null;
  private inflight: Promise<RateTable | null> | null = null;
  private lastFailureAt = 0;

  constructor(private readonly provider: FxRateProvider) {}

  /**
   * A converter into `target` for amounts in `currencies`. Throws a 503 when
   * conversion is required but no rates have ever been loaded.
   */
  async converter(target: string, currencies: Iterable<string>): Promise<MoneyConverter> {
    const foreign = new Set([...currencies].filter((code) => code !== target));
    if (foreign.size === 0) return identityConverter(target);
    const table = await this.loadTable();
    if (!table) throw new ServiceUnavailableError(UNAVAILABLE_MESSAGE);
    for (const code of [target, ...foreign]) {
      if (!table.rates.has(code)) {
        throw new ServiceUnavailableError(`No exchange rate is available for ${code}.`);
      }
    }
    return tableConverter(target, table);
  }

  /** Like `converter`, but resolves to null instead of throwing when rates are unavailable. */
  async tryConverter(target: string, currencies: Iterable<string>): Promise<MoneyConverter | null> {
    try {
      return await this.converter(target, currencies);
    } catch (err) {
      if (err instanceof ServiceUnavailableError) return null;
      throw err;
    }
  }

  /** Estimate `amount` in `from` expressed in `to`. */
  async convert(amount: string, from: string, to: string): Promise<FxConversionDTO> {
    const converter = await this.converter(to, [from]);
    return {
      amount: fromUnits(converter.units(amount, from)),
      currency: to,
      ratesAsOf: converter.ratesAsOf,
    };
  }

  /** Rates for the supported currencies, expressed per 1 unit of `base`. */
  async rates(base: string): Promise<FxRatesDTO> {
    const table = await this.loadTable();
    const baseRate = table?.rates.get(base);
    if (!table || !baseRate) throw new ServiceUnavailableError(UNAVAILABLE_MESSAGE);
    const rates: Record<string, string> = {};
    for (const code of SUPPORTED_CURRENCY_CODES) {
      const rate = table.rates.get(code);
      if (rate === undefined) continue;
      // Units of `code` per 1 `base`, at 6 decimal places for display.
      rates[code] = formatScaled(divRound(rate * 1_000_000n, baseRate), 6);
    }
    return { base, asOf: table.asOf, source: 'European Central Bank via Frankfurter', rates };
  }

  private async loadTable(): Promise<RateTable | null> {
    const now = Date.now();
    if (this.table && now - this.table.fetchedAt < env.FX_CACHE_TTL_SECONDS * 1000) return this.table;
    // Back off after a failure so an outage doesn't add latency to every request.
    if (now - this.lastFailureAt < RETRY_AFTER_FAILURE_MS) return this.table;
    this.inflight ??= this.refresh().finally(() => {
      this.inflight = null;
    });
    // Stale-while-revalidate: only a cold cache waits for the provider.
    return this.table ?? this.inflight;
  }

  private async refresh(): Promise<RateTable | null> {
    try {
      const snapshot = await this.provider.fetchLatest(SUPPORTED_CURRENCY_CODES);
      const rates = new Map<string, bigint>();
      for (const [code, value] of Object.entries(snapshot.rates)) {
        rates.set(code, parseScaled(value, RATE_DIGITS));
      }
      this.table = { asOf: snapshot.asOf, fetchedAt: Date.now(), rates };
      logger.info('fx.rates.refreshed', { asOf: snapshot.asOf, count: rates.size });
    } catch (err) {
      this.lastFailureAt = Date.now();
      logger.warn('fx.rates.refresh_failed', {
        error: err instanceof Error ? err.message : 'unknown',
        servingStale: this.table !== null,
      });
    }
    return this.table;
  }
}

function identityConverter(target: string): MoneyConverter {
  const units = (amount: string, currency: string): bigint => {
    if (currency !== target) throw new Error(`Unexpected currency ${currency} for ${target} converter`);
    return toUnits(amount);
  };
  const rate = (currency: string): string => {
    if (currency !== target) throw new Error(`Unexpected currency ${currency} for ${target} converter`);
    return '1';
  };
  return { target, ratesAsOf: null, units, sumUnits: (rows) => sum(rows, units), rate };
}

function tableConverter(target: string, table: RateTable): MoneyConverter {
  let converted = false;
  const ratesFor = (currency: string): { fromRate: bigint; toRate: bigint } => {
    const fromRate = table.rates.get(currency);
    const toRate = table.rates.get(target);
    if (!fromRate || !toRate) {
      throw new ValidationError({ currency: [`Unsupported currency ${currency}`] });
    }
    return { fromRate, toRate };
  };
  const units = (amount: string, currency: string): bigint => {
    const value = toUnits(amount);
    if (currency === target) return value;
    const { fromRate, toRate } = ratesFor(currency);
    converted = true;
    // amount / rate[from] = value in quote base; × rate[to] = value in target.
    return divRound(value * toRate, fromRate);
  };
  return {
    target,
    get ratesAsOf() {
      return converted ? table.asOf : null;
    },
    units,
    sumUnits: (rows) => sum(rows, units),
    rate(currency) {
      if (currency === target) return '1';
      const { fromRate, toRate } = ratesFor(currency);
      converted = true;
      return formatScaled(divRound(toRate * 1_000_000n, fromRate), 6);
    },
  };
}

function sum(rows: Iterable<CurrencyAmount>, units: (amount: string, currency: string) => bigint): bigint {
  let total = 0n;
  for (const row of rows) total += units(row.amount, row.currency);
  return total;
}

function parseScaled(value: string, digits: number): bigint {
  const [whole = '0', fraction = ''] = value.split('.');
  return BigInt(whole) * 10n ** BigInt(digits) + BigInt(fraction.padEnd(digits, '0').slice(0, digits) || '0');
}

function formatScaled(value: bigint, digits: number): string {
  const scale = 10n ** BigInt(digits);
  const fraction = (value % scale).toString().padStart(digits, '0').replace(/0+$/, '');
  return fraction ? `${value / scale}.${fraction}` : `${value / scale}`;
}

export const fxService = new FxService(fxRateProvider);
