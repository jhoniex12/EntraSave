/**
 * Exchange rates — DTO layer. Rates and converted amounts are Decimal strings.
 * Conversions are estimates at the latest published rate.
 */
export interface FxRatesDTO {
  /** Rates are quoted per 1 unit of this currency. */
  base: string;
  /** Publication date of the rates, "YYYY-MM-DD". */
  asOf: string;
  source: string;
  rates: Record<string, string>;
}

export interface FxConversionDTO {
  amount: string;
  currency: string;
  /** Rate date used, or null when no conversion was needed. */
  ratesAsOf: string | null;
}
