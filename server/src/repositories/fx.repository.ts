/**
 * Exchange rates — provider INTERFACE. The FX service depends on this seam, not
 * on a specific HTTP API, so the source (Frankfurter today) can be swapped or
 * stubbed in tests without touching conversion logic.
 */
export interface FxRateSnapshot {
  /** Currency every rate is quoted against (1 base = rate units of currency). */
  base: string;
  /** Provider's publication date for the rates, "YYYY-MM-DD". */
  asOf: string;
  /** Decimal strings keyed by ISO 4217 code; always includes `base` = "1". */
  rates: Record<string, string>;
}

export interface FxRateProvider {
  /** Latest published rates for `symbols`. Throws on network/format failure. */
  fetchLatest(symbols: string[]): Promise<FxRateSnapshot>;
}
