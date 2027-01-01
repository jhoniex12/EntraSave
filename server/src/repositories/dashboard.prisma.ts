import { prisma } from '@/config/prisma';
import type {
  DashboardRepository,
  DashboardAllTime,
  DashboardOverview,
  DashboardCategoryTotal,
  DashboardTypeTotal,
  MonthRange,
  TrendRange,
} from '@/repositories/dashboard.repository';

/** Start of the first year the API can show (the `year` minimum in its schemas). */
const EARLIEST_SHOWN = new Date(Date.UTC(2000, 0, 1));

/**
 * Dashboard — Prisma adapter (ARCHITECTURE.md §1, §10, §11). The ONLY place
 * Prisma is touched for dashboard reads. Uses SQL aggregates (`groupBy`,
 * `count`) scoped to `userId`, grouped by currency so the service can convert
 * multi-currency totals. Amounts leave here as Decimal strings.
 */
class PrismaDashboardRepository implements DashboardRepository {
  async overview(
    userId: string,
    ranges: MonthRange[],
    yearToDate: { start: Date; end: Date },
    focusMonth: MonthRange,
    accountId?: string,
  ): Promise<DashboardOverview> {
    const [accountCount, monthAggs, categoryBreakdown, yearToDateCategoryBreakdown, first] = await Promise.all([
      prisma.account.count({
        where: { userId, deletedAt: null, isArchived: false, ...(accountId ? { id: accountId } : {}) },
      }),
      Promise.all(ranges.map((range) => typeSums(userId, range, accountId))),
      categorySums(userId, focusMonth, accountId),
      categorySums(userId, yearToDate, accountId),
      this.firstActivity(userId, accountId),
    ]);

    return {
      accountCount,
      months: ranges.map((r, i) => ({
        key: r.key,
        label: r.label,
        totals: monthAggs[i] ?? [],
      })),
      categoryBreakdown,
      yearToDateCategoryBreakdown,
      firstActivity: first,
    };
  }

  async firstActivity(userId: string, accountId?: string): Promise<Date | null> {
    const first = await prisma.transaction.aggregate({
      _min: { occurredAt: true },
      where: { userId, deletedAt: null, occurredAt: { gte: EARLIEST_SHOWN }, ...(accountId ? { accountId } : {}) },
    });
    return first._min.occurredAt ?? null;
  }

  async allTime(userId: string, ranges: TrendRange[], end: Date, accountId?: string): Promise<DashboardAllTime> {
    const [buckets, categoryBreakdown] = await Promise.all([
      Promise.all(ranges.map((range) => typeSums(userId, range, accountId))),
      categorySums(userId, { end }, accountId),
    ]);
    return { buckets, categoryBreakdown };
  }
}

/** `[start, end)`, or everything before `end` when there is no `start`. */
interface Window {
  start?: Date;
  end: Date;
}

function occurredIn({ start, end }: Window) {
  return { ...(start ? { gte: start } : {}), lt: end };
}

/**
 * Totals by (type, currency). All four types are returned; the service decides
 * how transfers count (income/expense for a single account, balance-only across
 * all accounts).
 */
async function typeSums(userId: string, window: Window, accountId?: string): Promise<DashboardTypeTotal[]> {
  const rows = await prisma.transaction.groupBy({
    by: ['type', 'currency'],
    _sum: { amount: true },
    where: {
      userId,
      deletedAt: null,
      type: { in: ['INCOME', 'EXPENSE', 'TRANSFER_IN', 'TRANSFER_OUT'] },
      occurredAt: occurredIn(window),
      ...(accountId ? { accountId } : {}),
    },
  });
  return rows.map((row) => ({ type: row.type, currency: row.currency, amount: row._sum.amount?.toString() ?? '0' }));
}

/** Income and expense totals by (category, currency). */
async function categorySums(userId: string, window: Window, accountId?: string): Promise<DashboardCategoryTotal[]> {
  const rows = await prisma.transaction.groupBy({
    by: ['categoryId', 'type', 'currency'],
    _sum: { amount: true },
    where: {
      userId,
      deletedAt: null,
      type: { in: ['INCOME', 'EXPENSE'] },
      occurredAt: occurredIn(window),
      ...(accountId ? { accountId } : {}),
    },
  });
  return rows.map((row) => ({
    categoryId: row.categoryId,
    type: row.type === 'INCOME' ? 'INCOME' as const : 'EXPENSE' as const,
    currency: row.currency,
    amount: row._sum.amount?.toString() ?? '0',
  }));
}

export const dashboardRepository: DashboardRepository = new PrismaDashboardRepository();
