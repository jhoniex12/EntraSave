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
  ratesAsOf: string | null;
}
