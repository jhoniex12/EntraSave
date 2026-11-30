import type { AuthContext } from '@/utils/auth-context';
import { fromUnits, toUnits } from '@/utils/money';
import { dashboardRepository } from '@/repositories/dashboard.prisma';
import type {
  DashboardRepository,
  DashboardTypeTotal,
  MonthRange,
} from '@/repositories/dashboard.repository';
import type { DashboardMonthDTO, DashboardSummaryDTO } from '@/dto/dashboard.dto';
import { fxService } from '@/services/fx.service';
import { mergeCategoryTotals, transactionService } from '@/services/transaction.service';

/**
 * Dashboard — service layer (ARCHITECTURE.md §8, §10). Owns the (pure) date
 * windowing logic and assembles the summary DTO. All money is shown in one
 * currency: the scoped account's own, or the user's base currency for the
 * all-accounts view, with other currencies converted at estimated rates.
 */
export class DashboardService {
  constructor(private readonly repo: DashboardRepository) {}

  async getSummary(ctx: AuthContext, accountId?: string): Promise<DashboardSummaryDTO> {
    const ranges = currentYearMonths();
    const now = new Date();
    const yearToDate = {
      start: new Date(Date.UTC(now.getUTCFullYear(), 0, 1)),
      end: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
    };
    // `accountId` (optional) scopes the whole summary — balances, monthly trend,
    // year-to-date and category breakdowns — to one account. getMonthSummary
    // also proves the caller owns that account and picks the display currency.
    const [overview, currentSummary] = await Promise.all([
      this.repo.overview(ctx.userId, ranges, yearToDate, accountId),
      transactionService.getMonthSummary(ctx, now.getUTCFullYear(), now.getUTCMonth(), accountId),
    ]);

    const converter = await fxService.converter(currentSummary.currency, [
      ...overview.months.flatMap((m) => m.totals.map((row) => row.currency)),
      ...overview.categoryBreakdown.map((row) => row.currency),
      ...overview.yearToDateCategoryBreakdown.map((row) => row.currency),
    ]);
    // Scoped to one account, transfers count as income (received) / expense
    // (sent); across all accounts they are internal moves and are excluded.
    const incomeTypes = accountId ? ['INCOME', 'TRANSFER_IN'] : ['INCOME'];
    const expenseTypes = accountId ? ['EXPENSE', 'TRANSFER_OUT'] : ['EXPENSE'];
    const sumOf = (rows: DashboardTypeTotal[], types: string[]) =>
      converter.sumUnits(rows.filter((row) => types.includes(row.type)));

    const currentKey = ranges.at(-1)?.key;
    const monthly: DashboardMonthDTO[] = overview.months.map((m) => {
      if (m.key === currentKey) {
        return {
          key: m.key,
          label: m.label,
          income: currentSummary.income,
          expense: currentSummary.expense,
          net: currentSummary.net,
        };
      }
      const income = sumOf(m.totals, incomeTypes);
      const expense = sumOf(m.totals, expenseTypes);
      return {
        key: m.key,
        label: m.label,
        income: fromUnits(income),
        expense: fromUnits(expense),
        net: fromUnits(income - expense),
      };
    });
    const current = monthly.at(-1);
    // The month ranges tile January → end of this month, i.e. exactly the
    // year-to-date window, so YTD is the sum of the monthly figures.
    const ytdIncome = monthly.reduce((total, m) => total + toUnits(m.income), 0n);
    const ytdExpense = monthly.reduce((total, m) => total + toUnits(m.expense), 0n);

    const categoryBreakdown = mergeCategoryTotals(overview.categoryBreakdown, converter);
    const yearToDateCategoryBreakdown = mergeCategoryTotals(overview.yearToDateCategoryBreakdown, converter);

    return {
      totalBalance: currentSummary.currentBalance,
      accountCount: overview.accountCount,
      currency: currentSummary.currency,
      ratesAsOf: currentSummary.ratesAsOf ?? converter.ratesAsOf,
      incomeThisMonth: current?.income ?? '0',
      expenseThisMonth: current?.expense ?? '0',
      netThisMonth: current?.net ?? '0',
      yearToDate: {
        income: fromUnits(ytdIncome),
        expense: fromUnits(ytdExpense),
        net: fromUnits(ytdIncome - ytdExpense),
      },
      categoryBreakdown,
      yearToDateCategoryBreakdown,
      monthly,
    };
  }
}

/** Current calendar year (UTC), January → present month. */
function currentYearMonths(): MonthRange[] {
  const now = new Date();
  const ranges: MonthRange[] = [];
  for (let month = 0; month <= now.getUTCMonth(); month++) {
    const start = new Date(Date.UTC(now.getUTCFullYear(), month, 1));
    const end = new Date(Date.UTC(now.getUTCFullYear(), month + 1, 1));
    const key = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = start.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
    ranges.push({ key, label, start, end });
  }
  return ranges;
}

export const dashboardService = new DashboardService(dashboardRepository);
