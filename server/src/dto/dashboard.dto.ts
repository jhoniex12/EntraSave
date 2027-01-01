import type { CategoryDTO } from '@/dto/category.dto';

/**
 * Dashboard — DTO layer (ARCHITECTURE.md §8). All money is serialized as a
 * string (Decimal precision preserved). No internal fields cross this boundary.
 */
export interface DashboardMonthDTO {
  /** "YYYY-MM" */
  key: string;
  /** Short month label, e.g. "Jun". */
  label: string;
  income: string;
  expense: string;
  net: string;
}

/** Everything recorded up to the end of the current month. */
export interface DashboardAllTimeDTO {
  /** "YYYY-MM" of the earliest activity (the current month when there is none). */
  firstMonth: string;
  /** Months from `firstMonth` through the current one, at least 1. */
  months: number;
  income: string;
  expense: string;
  net: string;
  categoryBreakdown: Array<{
    categoryId: string | null;
    type: 'INCOME' | 'EXPENSE';
    amount: string;
  }>;
  /** What one trend entry covers: months for a short history, otherwise years. */
  trendUnit: 'month' | 'year';
  /**
   * Oldest first, adding up to the totals above. Keys are "YYYY-MM" or "YYYY".
   * A very long history folds its oldest years into the first entry ("To 2015").
   */
  trend: DashboardMonthDTO[];
}

export interface DashboardSummaryDTO {
  /** The year shown (the current year unless one was asked for). */
  year: number;
  /** The month shown (0-based) by the *ThisMonth fields and categoryBreakdown. */
  month: number;
  /** Earliest year with activity (or the current year): the lower bound for year navigation. */
  firstYear: number;
  /** Always the balance today, whatever period is shown. */
  totalBalance: string;
  accountCount: number;
  currency: string;
  /** Date of the exchange rates used for converted totals, or null if none were converted. */
  ratesAsOf: string | null;
  incomeThisMonth: string;
  expenseThisMonth: string;
  netThisMonth: string;
  yearToDate: {
    income: string;
    expense: string;
    net: string;
  };
  categoryBreakdown: Array<{
    categoryId: string | null;
    type: 'INCOME' | 'EXPENSE';
    amount: string;
  }>;
  yearToDateCategoryBreakdown: Array<{
    categoryId: string | null;
    type: 'INCOME' | 'EXPENSE';
    amount: string;
  }>;
  /** The shown year, January → December (or → the present month for the current year). */
  monthly: DashboardMonthDTO[];
  /** All-time figures; null unless requested with `allTime`. */
  allTime: DashboardAllTimeDTO | null;
  /** Names for deleted categories that the breakdowns can still contain. */
  deletedCategories: CategoryDTO[];
  /**
   * The same headline figures including every account shared with the caller
   * (view only), converted into `currency`. Shared transfers move the balance
   * but are not income or expense. Null when nothing is shared with the caller,
   * when the summary is scoped to one account, or when rates are unavailable.
   */
  withShared: DashboardWithSharedDTO | null;
}

export interface DashboardWithSharedDTO {
  /** Shared accounts included. */
  accountCount: number;
  totalBalance: string;
  incomeThisMonth: string;
  expenseThisMonth: string;
  netThisMonth: string;
  yearToDate: { income: string; expense: string; net: string };
  /** Null unless requested with `allTime`. */
  allTime: { income: string; expense: string; net: string } | null;
  ratesAsOf: string | null;
}
