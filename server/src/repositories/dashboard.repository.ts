import type { CurrencyAmount } from '@/utils/money';

/**
 * Dashboard — repository INTERFACE (ARCHITECTURE.md §1 seam, §10). Aggregation
 * is pushed into the persistence layer (SQL `SUM`/`COUNT`), not done by loading
 * rows into JS. Totals are grouped by currency; the service converts them into
 * one display currency.
 *
 * NOTE: this is a read-heavy summary; ARCHITECTURE.md §18 marks dashboard
 * summary caching (Redis) as a future optimization behind this same interface.
 */
export interface MonthRange {
  key: string;
  label: string;
  /** UTC, inclusive. */
  start: Date;
  /** UTC, exclusive. */
  end: Date;
}

/** One bar of a trend. Without `start` it covers everything before `end`. */
export interface TrendRange {
  key: string;
  label: string;
  /** UTC, inclusive. */
  start?: Date;
  /** UTC, exclusive. */
  end: Date;
}

/** Sum of one transaction type in one currency. */
export interface DashboardTypeTotal extends CurrencyAmount {
  type: string;
}

export interface DashboardCategoryTotal extends CurrencyAmount {
  categoryId: string | null;
  type: 'INCOME' | 'EXPENSE';
}

export interface DashboardOverview {
  accountCount: number;
  /** Per-month totals by (type, currency), in `ranges` order. */
  months: Array<{ key: string; label: string; totals: DashboardTypeTotal[] }>;
  /** Category totals for `focusMonth`. */
  categoryBreakdown: DashboardCategoryTotal[];
  yearToDateCategoryBreakdown: DashboardCategoryTotal[];
  /** As `DashboardRepository.firstActivity`. */
  firstActivity: Date | null;
}

export interface DashboardAllTime {
  /** Totals by (type, currency), in `ranges` order. */
  buckets: DashboardTypeTotal[][];
  /** Category totals for everything before `end`. */
  categoryBreakdown: DashboardCategoryTotal[];
}

export interface DashboardRepository {
  /**
   * Date of the earliest (non-deleted) transaction from 2000 on, optionally in
   * one account; null if none. 2000 is the first year the API can show: an older
   * date is almost certainly mistyped and must not stretch the history.
   */
  firstActivity(userId: string, accountId?: string): Promise<Date | null>;
  /** Totals per range, plus category totals for everything before `end`. */
  allTime(userId: string, ranges: TrendRange[], end: Date, accountId?: string): Promise<DashboardAllTime>;
  /**
   * When `accountId` is set, every aggregate (monthly, category breakdowns) is
   * scoped to that single account.
   */
  overview(
    userId: string,
    ranges: MonthRange[],
    yearToDate: { start: Date; end: Date },
    focusMonth: MonthRange,
    accountId?: string,
  ): Promise<DashboardOverview>;
}
