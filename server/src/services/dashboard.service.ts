import type { AuthContext } from '@/utils/auth-context';
import { fromUnits, toUnits } from '@/utils/money';
import { dashboardRepository } from '@/repositories/dashboard.prisma';
import type {
  DashboardRepository,
  DashboardTypeTotal,
  MonthRange,
} from '@/repositories/dashboard.repository';
import type { DashboardMonthDTO, DashboardSummaryDTO, DashboardWithSharedDTO } from '@/dto/dashboard.dto';
import { shareService, type SharedDashboardTotals } from '@/services/share.service';
import { fxService } from '@/services/fx.service';
import { mergeCategoryTotals, transactionService } from '@/services/transaction.service';
import { ValidationError } from '@/utils/app-error';

/**
 * Dashboard — service layer (ARCHITECTURE.md §8, §10). Owns the (pure) date
 * windowing logic and assembles the summary DTO. All money is shown in one
 * currency: the scoped account's own, or the user's base currency for the
 * all-accounts view, with other currencies converted at estimated rates.
 */
export class DashboardService {
  constructor(private readonly repo: DashboardRepository) {}

  /**
   * `year` defaults to the current year and may be any past year (never a future
   * one). The monthly trend covers that whole year, or January → this month for
   * the current year. `month` picks the month the *ThisMonth figures and the
   * monthly category breakdown describe: by default the latest month shown.
   * The total balance is always today's.
   */
  async getSummary(
    ctx: AuthContext,
    input: { accountId?: string; year?: number; month?: number } = {},
  ): Promise<DashboardSummaryDTO> {
    const { accountId } = input;
    const now = new Date();
    const thisYear = now.getUTCFullYear();
    const thisMonth = now.getUTCMonth();
    const year = input.year ?? thisYear;
    if (year > thisYear) throw new ValidationError({ year: ['That year has not started yet.'] });
    const lastMonth = year === thisYear ? thisMonth : 11;
    const month = Math.min(input.month ?? lastMonth, lastMonth);

    const ranges = yearMonths(year, lastMonth);
    const focus = ranges[month] as MonthRange;
    const yearToDate = {
      start: new Date(Date.UTC(year, 0, 1)),
      end: new Date(Date.UTC(year, lastMonth + 1, 1)),
    };
    const showsToday = year === thisYear && month === thisMonth;
    // `accountId` (optional) scopes the whole summary — balances, monthly trend,
    // year totals and category breakdowns — to one account. getMonthSummary
    // also proves the caller owns that account and picks the display currency.
    // The shown month uses the same month summary as the Transactions page, so
    // both agree; today's summary also supplies the current balance.
    const [overview, todaySummary, focusSummary, shared] = await Promise.all([
      this.repo.overview(ctx.userId, ranges, yearToDate, focus, accountId),
      transactionService.getMonthSummary(ctx, thisYear, thisMonth, accountId),
      showsToday ? Promise.resolve(null) : transactionService.getMonthSummary(ctx, year, month, accountId),
      // Accounts shared with the caller join only the all-accounts view. The
      // own summary is in the base currency there, so convert into it.
      accountId ? Promise.resolve(null) : shareService.dashboardTotals(ctx, ctx.baseCurrency, ranges),
    ]);
    const shownSummary = focusSummary ?? todaySummary;

    const converter = await fxService.converter(todaySummary.currency, [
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

    const todayKey = monthKey(thisYear, thisMonth);
    const monthly: DashboardMonthDTO[] = overview.months.map((m) => {
      const exact = m.key === focus.key ? shownSummary : m.key === todayKey ? todaySummary : null;
      if (exact) {
        return { key: m.key, label: m.label, income: exact.income, expense: exact.expense, net: exact.net };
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
    const shown = monthly[month];
    // The month ranges tile the year-to-date window exactly, so the year's
    // totals are the sum of the monthly figures.
    const ytdIncome = monthly.reduce((total, m) => total + toUnits(m.income), 0n);
    const ytdExpense = monthly.reduce((total, m) => total + toUnits(m.expense), 0n);

    const categoryBreakdown = mergeCategoryTotals(overview.categoryBreakdown, converter);
    const yearToDateCategoryBreakdown = mergeCategoryTotals(overview.yearToDateCategoryBreakdown, converter);

    return {
      year,
      month,
      firstYear: Math.min(overview.firstActivity?.getUTCFullYear() ?? thisYear, thisYear),
      totalBalance: todaySummary.currentBalance,
      accountCount: overview.accountCount,
      currency: todaySummary.currency,
      ratesAsOf: todaySummary.ratesAsOf ?? shownSummary.ratesAsOf ?? converter.ratesAsOf,
      incomeThisMonth: shown?.income ?? '0',
      expenseThisMonth: shown?.expense ?? '0',
      netThisMonth: shown?.net ?? '0',
      yearToDate: {
        income: fromUnits(ytdIncome),
        expense: fromUnits(ytdExpense),
        net: fromUnits(ytdIncome - ytdExpense),
      },
      categoryBreakdown,
      yearToDateCategoryBreakdown,
      monthly,
      withShared: shared && shared.converter.target === todaySummary.currency
        ? combineWithShared(todaySummary.currentBalance, monthly, month, shared)
        : null,
    };
  }
}

/** The caller's own headline figures plus the shared accounts' (both already in one currency). */
function combineWithShared(
  ownBalance: string,
  monthly: DashboardMonthDTO[],
  month: number,
  shared: SharedDashboardTotals,
): DashboardWithSharedDTO {
  const income = monthly.map((m, i) => toUnits(m.income) + (shared.months[i]?.income ?? 0n));
  const expense = monthly.map((m, i) => toUnits(m.expense) + (shared.months[i]?.expense ?? 0n));
  const monthIncome = income[month] ?? 0n;
  const monthExpense = expense[month] ?? 0n;
  const ytdIncome = income.reduce((total, units) => total + units, 0n);
  const ytdExpense = expense.reduce((total, units) => total + units, 0n);
  return {
    accountCount: shared.accountCount,
    totalBalance: fromUnits(toUnits(ownBalance) + shared.balance),
    incomeThisMonth: fromUnits(monthIncome),
    expenseThisMonth: fromUnits(monthExpense),
    netThisMonth: fromUnits(monthIncome - monthExpense),
    yearToDate: { income: fromUnits(ytdIncome), expense: fromUnits(ytdExpense), net: fromUnits(ytdIncome - ytdExpense) },
    ratesAsOf: shared.converter.ratesAsOf,
  };
}

/** January → `lastMonth` (0-based) of `year`, as UTC month windows. */
function yearMonths(year: number, lastMonth: number): MonthRange[] {
  const ranges: MonthRange[] = [];
  for (let month = 0; month <= lastMonth; month++) {
    const start = new Date(Date.UTC(year, month, 1));
    const end = new Date(Date.UTC(year, month + 1, 1));
    const label = start.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
    ranges.push({ key: monthKey(year, month), label, start, end });
  }
  return ranges;
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}`;
}

export const dashboardService = new DashboardService(dashboardRepository);
