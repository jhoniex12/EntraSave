import { prisma } from '@/config/prisma';
import type {
  DashboardRepository,
  DashboardOverview,
  DashboardCategoryTotal,
  MonthRange,
} from '@/repositories/dashboard.repository';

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
    const accountScope = accountId ? { accountId } : {};
    // All four types are returned; the service decides how transfers count
    // (income/expense for a single account, balance-only across all accounts).
    const typeSums = (start: Date, end: Date) =>
      prisma.transaction.groupBy({
        by: ['type', 'currency'],
        _sum: { amount: true },
        where: {
          userId,
          deletedAt: null,
          type: { in: ['INCOME', 'EXPENSE', 'TRANSFER_IN', 'TRANSFER_OUT'] },
          occurredAt: { gte: start, lt: end },
          ...accountScope,
        },
      });

    const categorySums = async (start: Date, end: Date): Promise<DashboardCategoryTotal[]> => {
      const rows = await prisma.transaction.groupBy({
        by: ['categoryId', 'type', 'currency'],
        _sum: { amount: true },
        where: {
          userId,
          deletedAt: null,
          type: { in: ['INCOME', 'EXPENSE'] },
          occurredAt: { gte: start, lt: end },
          ...accountScope,
        },
      });
      return rows
        .filter((row) => row.type === 'INCOME' || row.type === 'EXPENSE')
        .map((row) => ({
          categoryId: row.categoryId,
          type: row.type === 'INCOME' ? 'INCOME' as const : 'EXPENSE' as const,
          currency: row.currency,
          amount: row._sum.amount?.toString() ?? '0',
        }));
    };

    const [accountCount, monthAggs, categoryBreakdown, yearToDateCategoryBreakdown, first] = await Promise.all([
      prisma.account.count({
        where: { userId, deletedAt: null, isArchived: false, ...(accountId ? { id: accountId } : {}) },
      }),
      Promise.all(ranges.map((r) => typeSums(r.start, r.end))),
      categorySums(focusMonth.start, focusMonth.end),
      categorySums(yearToDate.start, yearToDate.end),
      prisma.transaction.aggregate({
        _min: { occurredAt: true },
        where: { userId, deletedAt: null, ...accountScope },
      }),
    ]);

    return {
      accountCount,
      months: ranges.map((r, i) => ({
        key: r.key,
        label: r.label,
        totals: (monthAggs[i] ?? []).map((row) => ({
          type: row.type,
          currency: row.currency,
          amount: row._sum.amount?.toString() ?? '0',
        })),
      })),
      categoryBreakdown,
      yearToDateCategoryBreakdown,
      firstActivity: first._min.occurredAt ?? null,
    };
  }
}

export const dashboardRepository: DashboardRepository = new PrismaDashboardRepository();
