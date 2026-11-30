import type { Budget } from '@prisma/client';

/** Spending per (category, currency); amounts stay in their own currency. */
export interface BudgetSpending {
  budgets: Budget[];
  spending: Array<{ categoryId: string; currency: string; amount: string }>;
}

export interface BudgetYearSpending {
  budgets: Budget[];
  spending: Array<{ categoryId: string; occurredAt: Date; currency: string; amount: string }>;
}

export interface BudgetRepository {
  listForUser(userId: string): Promise<Budget[]>;
  listWithSpending(userId: string, from: Date, to: Date): Promise<BudgetSpending>;
  listYearWithSpending(userId: string, from: Date, to: Date): Promise<BudgetYearSpending>;
  setMonthly(userId: string, categoryId: string, categoryName: string, amount: string): Promise<Budget>;
  softDelete(userId: string, categoryId: string): Promise<number>;
}
