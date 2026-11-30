import { z } from 'zod';
import { env } from '@/config/env';
import type { FxRateProvider, FxRateSnapshot } from '@/repositories/fx.repository';

/**
 * Exchange rates — Frankfurter adapter (https://frankfurter.dev). Publishes the
 * European Central Bank reference rates once per working day; no API key. Only
 * currency codes are sent — never user data. The URL is fixed by configuration,
 * so this is not an SSRF surface.
 */
const QUOTE_BASE = 'EUR';
const TIMEOUT_MS = 5_000;

const ResponseSchema = z.object({
  base: z.literal(QUOTE_BASE),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rates: z.record(z.string().regex(/^[A-Z]{3}$/), z.number().positive().finite()),
});

class FrankfurterRateProvider implements FxRateProvider {
  async fetchLatest(symbols: string[]): Promise<FxRateSnapshot> {
    const url = new URL(env.FX_RATES_URL);
    url.searchParams.set('base', QUOTE_BASE);
    const quoted = symbols.filter((code) => code !== QUOTE_BASE);
    if (quoted.length > 0) url.searchParams.set('symbols', quoted.join(','));

    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`FX provider responded ${response.status}`);
    const body = ResponseSchema.parse(await response.json());

    const rates: Record<string, string> = { [QUOTE_BASE]: '1' };
    for (const [code, rate] of Object.entries(body.rates)) {
      // Provider rates carry at most ~6 significant digits, so their shortest
      // round-trip string is exact. Reject exponent notation outright.
      const text = String(rate);
      if (!/^\d+(\.\d+)?$/.test(text)) throw new Error('FX provider returned an unexpected rate format');
      rates[code] = text;
    }
    return { base: QUOTE_BASE, asOf: body.date, rates };
  }
}

export const fxRateProvider: FxRateProvider = new FrankfurterRateProvider();
