import type { AuthContext } from '@/utils/auth-context';
import { currentMonth } from '@/utils/current-month';
import { fromUnits, toUnits } from '@/utils/money';
import { dashboardRepository } from '@/repositories/dashboard.prisma';
import type {
  DashboardRepository,
  DashboardTypeTotal,
  MonthRange,
  TrendRange,
} from '@/repositories/dashboard.repository';
import type { DashboardAllTimeDTO, DashboardMonthDTO, DashboardSummaryDTO, DashboardWithSharedDTO } from '@/dto/dashboard.dto';
import { categoryService } from '@/services/category.service';
import { shareService, type SharedDashboardTotals } from '@/services/share.service';
import { fxService } from '@/services/fx.service';
import { mergeCategoryTotals, transactionService } from '@/services/transaction.service';
import { ValidationError } from '@/utils/app-error';

/** Up to this many months of history, the all-time trend is monthly; beyond it, yearly. */
const MAX_TREND_MONTHS = 18;
/** Most years the all-time trend lists; older ones fold into the first entry. */
const MAX_TREND_YEARS = 12;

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
   * The total balance is always today's. `allTime` adds the figures for
   * everything recorded up to the end of the current month. `localMonth` is the
   * caller's own current month; without it, UTC's is used.
   */
  async getSummary(
    ctx: AuthContext,
    input: { accountId?: string; year?: number; month?: number; allTime?: boolean; localMonth?: string } = {},
  ): Promise<DashboardSummaryDTO> {
    const { accountId } = input;
    const today = currentMonth(input.localMonth);
    const { year: thisYear, month: thisMonth } = today;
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
    const history = input.allTime
      ? allTimeHistory(await this.repo.firstActivity(ctx.userId, accountId), thisYear, thisMonth)
      : null;
    const showsToday = year === thisYear && month === thisMonth;
    // `accountId` (optional) scopes the whole summary — balances, monthly trend,
    // year totals and category breakdowns — to one account. getMonthSummary
    // also proves the caller owns that account and picks the display currency.
    // The shown month uses the same month summary as the Transactions page, so
    // both agree; today's summary also supplies the current balance.
    const [overview, todaySummary, focusSummary, shared, allTimeTotals, deletedCategories] = await Promise.all([
      this.repo.overview(ctx.userId, ranges, yearToDate, focus, accountId),
      transactionService.getMonthSummary(ctx, thisYear, thisMonth, accountId),
      showsToday ? Promise.resolve(null) : transactionService.getMonthSummary(ctx, year, month, accountId),
      // Accounts shared with the caller join only the all-accounts view. The
      // own summary is in the base currency there, so convert into it.
      // The all-time total rides along as one extra range after the months: a
      // shared account's history can start before the caller's own.
      accountId
        ? Promise.resolve(null)
        : shareService.dashboardTotals(ctx, ctx.baseCurrency, history ? [...ranges, { end: history.end }] : ranges, today.end),
      history ? this.repo.allTime(ctx.userId, history.ranges, history.end, accountId) : Promise.resolve(null),
      categoryService.listDeleted(ctx),
    ]);
    const shownSummary = focusSummary ?? todaySummary;

    const converter = await fxService.converter(todaySummary.currency, [
      ...overview.months.flatMap((m) => m.totals.map((row) => row.currency)),
      ...overview.categoryBreakdown.map((row) => row.currency),
      ...overview.yearToDateCategoryBreakdown.map((row) => row.currency),
      ...(allTimeTotals?.buckets.flat() ?? []).map((row) => row.currency),
      ...(allTimeTotals?.categoryBreakdown ?? []).map((row) => row.currency),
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
      return toMonthDTO(m, sumOf(m.totals, incomeTypes), sumOf(m.totals, expenseTypes));
    });
    const shown = monthly[month];
    // The month ranges tile the year-to-date window exactly, so the year's
    // totals are the sum of the monthly figures.
    const yearFigures = sumFigures(monthly);

    const categoryBreakdown = mergeCategoryTotals(overview.categoryBreakdown, converter);
    const yearToDateCategoryBreakdown = mergeCategoryTotals(overview.yearToDateCategoryBreakdown, converter);

    let allTime: DashboardAllTimeDTO | null = null;
    if (history && allTimeTotals) {
      const trend = history.ranges.map((range, i) => {
        const totals = allTimeTotals.buckets[i] ?? [];
        return toMonthDTO(range, sumOf(totals, incomeTypes), sumOf(totals, expenseTypes));
      });
      allTime = {
        firstMonth: history.firstMonth,
        months: history.months,
        // The ranges tile the whole history, so the trend adds up to the totals.
        ...sumFigures(trend),
        categoryBreakdown: mergeCategoryTotals(allTimeTotals.categoryBreakdown, converter),
        trendUnit: history.unit,
        trend,
      };
    }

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
      yearToDate: yearFigures,
      categoryBreakdown,
      yearToDateCategoryBreakdown,
      monthly,
      allTime,
      deletedCategories,
      withShared: shared && shared.converter.target === todaySummary.currency
        ? combineWithShared(todaySummary.currentBalance, monthly, month, allTime, shared)
        : null,
    };
  }
}

/** The caller's own headline figures plus the shared accounts' (both already in one currency). */
function combineWithShared(
  ownBalance: string,
  monthly: DashboardMonthDTO[],
  month: number,
  allTime: DashboardAllTimeDTO | null,
  shared: SharedDashboardTotals,
): DashboardWithSharedDTO {
  // The all-time range, when asked for, follows the months.
  const sharedAllTime = shared.months[monthly.length];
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
    yearToDate: figures(ytdIncome, ytdExpense),
    allTime: allTime && sharedAllTime
      ? figures(toUnits(allTime.income) + sharedAllTime.income, toUnits(allTime.expense) + sharedAllTime.expense)
      : null,
    ratesAsOf: shared.converter.ratesAsOf,
  };
}

function figures(income: bigint, expense: bigint) {
  return { income: fromUnits(income), expense: fromUnits(expense), net: fromUnits(income - expense) };
}

function sumFigures(rows: Array<{ income: string; expense: string }>) {
  return figures(
    rows.reduce((total, row) => total + toUnits(row.income), 0n),
    rows.reduce((total, row) => total + toUnits(row.expense), 0n),
  );
}

function toMonthDTO(range: { key: string; label: string }, income: bigint, expense: bigint): DashboardMonthDTO {
  return { key: range.key, label: range.label, ...figures(income, expense) };
}

interface History {
  firstMonth: string;
  months: number;
  /** End of the current month: like the balance, all time leaves out later months. */
  end: Date;
  unit: 'month' | 'year';
  /** Tile everything before `end`. */
  ranges: TrendRange[];
}

/**
 * The all-time window and its trend: one entry per month while the history is
 * short, then one per year. The oldest entry is open-ended, so the trend covers
 * everything and its length is bounded whatever dates were typed.
 */
export function allTimeHistory(firstActivity: Date | null, thisYear: number, thisMonth: number): History {
  const last = thisYear * 12 + thisMonth;
  const first = firstActivity
    ? Math.min(firstActivity.getUTCFullYear() * 12 + firstActivity.getUTCMonth(), last)
    : last;
  const firstYear = Math.floor(first / 12);
  const months = last - first + 1;
  const end = new Date(Date.UTC(thisYear, thisMonth + 1, 1));
  const firstMonth = monthKey(firstYear, first % 12);

  if (months <= MAX_TREND_MONTHS) {
    const ranges = Array.from({ length: months }, (_, i): TrendRange => {
      const { start, ...range } = monthRange(Math.floor((first + i) / 12), (first + i) % 12);
      return i === 0 ? range : { ...range, start };
    });
    return { firstMonth, months, end, unit: 'month', ranges };
  }

  const from = Math.max(firstYear, thisYear - MAX_TREND_YEARS + 1);
  const ranges = Array.from({ length: thisYear - from + 1 }, (_, i): TrendRange => {
    const year = from + i;
    return {
      key: String(year),
      label: i === 0 && firstYear < from ? `To ${year}` : String(year),
      ...(i === 0 ? {} : { start: new Date(Date.UTC(year, 0, 1)) }),
      end: year === thisYear ? end : new Date(Date.UTC(year + 1, 0, 1)),
    };
  });
  return { firstMonth, months, end, unit: 'year', ranges };
}

/** January → `lastMonth` (0-based) of `year`, as UTC month windows. */
function yearMonths(year: number, lastMonth: number): MonthRange[] {
  const ranges: MonthRange[] = [];
  for (let month = 0; month <= lastMonth; month++) ranges.push(monthRange(year, month));
  return ranges;
}

function monthRange(year: number, month: number): MonthRange {
  const start = new Date(Date.UTC(year, month, 1));
  const end = new Date(Date.UTC(year, month + 1, 1));
  const label = start.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  return { key: monthKey(year, month), label, start, end };
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}`;
}

export const dashboardService = new DashboardService(dashboardRepository);
