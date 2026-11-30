import type { Budget } from '@prisma/client';
import { prisma } from '@/config/prisma';
import type { BudgetRepository, BudgetSpending, BudgetYearSpending } from '@/repositories/budget.repository';

class PrismaBudgetRepository implements BudgetRepository {
  async listForUser(userId: string): Promise<Budget[]> {
    return prisma.budget.findMany({
      where: { userId, period: 'MONTHLY', deletedAt: null },
      orderBy: { name: 'asc' },
    });
  }

  async listWithSpending(userId: string, from: Date, to: Date): Promise<BudgetSpending> {
    const budgets = await this.listForUser(userId);
    if (budgets.length === 0) return { budgets, spending: [] };
    const spending = await prisma.transaction.groupBy({
      by: ['categoryId', 'currency'],
      _sum: { amount: true },
      where: {
        userId,
        deletedAt: null,
        type: 'EXPENSE',
        categoryId: { in: budgets.map((budget) => budget.categoryId) },
        occurredAt: { gte: from, lt: to },
      },
    });
    return {
      budgets,
      spending: spending.flatMap((row) => row.categoryId
        ? [{ categoryId: row.categoryId, currency: row.currency, amount: row._sum.amount?.toString() ?? '0' }]
        : []),
    };
  }

  async listYearWithSpending(userId: string, from: Date, to: Date): Promise<BudgetYearSpending> {
    const budgets = await this.listForUser(userId);
    if (budgets.length === 0) return { budgets, spending: [] };
    const spending = await prisma.transaction.findMany({
      where: {
        userId,
        deletedAt: null,
        type: 'EXPENSE',
        categoryId: { in: budgets.map((budget) => budget.categoryId) },
        occurredAt: { gte: from, lt: to },
      },
      select: { categoryId: true, occurredAt: true, currency: true, amount: true },
    });
    return {
      budgets,
      spending: spending.flatMap((transaction) => transaction.categoryId
        ? [{
            categoryId: transaction.categoryId,
            occurredAt: transaction.occurredAt,
            currency: transaction.currency,
            amount: transaction.amount.toString(),
          }]
        : []),
    };
  }

  async setMonthly(
    userId: string,
    categoryId: string,
    categoryName: string,
    amount: string,
  ): Promise<Budget> {
    return prisma.budget.upsert({
      where: { userId_categoryId_period: { userId, categoryId, period: 'MONTHLY' } },
      create: { userId, categoryId, name: categoryName, amount, period: 'MONTHLY' },
      update: { name: categoryName, amount, deletedAt: null, endsAt: null },
    });
  }

  async softDelete(userId: string, categoryId: string): Promise<number> {
    const result = await prisma.budget.updateMany({
      where: { userId, categoryId, period: 'MONTHLY', deletedAt: null },
      data: { deletedAt: new Date() },
    });
    return result.count;
  }
}

export const budgetRepository: BudgetRepository = new PrismaBudgetRepository();
