import type { AuthContext } from '@/utils/auth-context';
import { ValidationError } from '@/utils/app-error';
import { fromUnits, toUnits } from '@/utils/money';
import { categoryService } from '@/services/category.service';
import { fxService } from '@/services/fx.service';
import { budgetRepository } from '@/repositories/budget.prisma';
import type { BudgetRepository } from '@/repositories/budget.repository';
import { toBudgetDTO, type BudgetDTO, type BudgetStatusDTO, type BudgetYearStatusDTO } from '@/dto/budget.dto';
import type { SetBudgetInput } from '@/schemas/budget.schema';

export class BudgetService {
  constructor(private readonly repo: BudgetRepository) {}

  async list(ctx: AuthContext): Promise<BudgetDTO[]> {
    return (await this.repo.listForUser(ctx.userId)).map(toBudgetDTO);
  }

  async set(ctx: AuthContext, input: SetBudgetInput): Promise<BudgetDTO> {
    const category = await categoryService.getOwned(ctx, input.categoryId);
    if (category.kind !== 'EXPENSE') {
      throw new ValidationError({ categoryId: ['Budgets can only be set for expense categories'] });
    }
    if (toUnits(input.amount) <= 0n) {
      throw new ValidationError({ amount: ['Budget must be greater than zero'] });
    }
    return toBudgetDTO(
      await this.repo.setMonthly(ctx.userId, category.id, category.name, input.amount),
    );
  }

  async remove(ctx: AuthContext, categoryId: string): Promise<{ categoryId: string }> {
    await categoryService.assertOwned(ctx, categoryId);
    await this.repo.softDelete(ctx.userId, categoryId);
    return { categoryId };
  }

  async getMonthStatus(ctx: AuthContext, year: number, month: number): Promise<BudgetStatusDTO[]> {
    const from = new Date(Date.UTC(year, month, 1));
    const to = new Date(Date.UTC(year, month + 1, 1));
    const { budgets, spending } = await this.repo.listWithSpending(ctx.userId, from, to);
    // Budgets are set in the base currency; spending in other currencies is
    // converted at the latest estimated rate.
    const converter = await fxService.converter(ctx.baseCurrency, spending.map((row) => row.currency));
    const spent = new Map<string, bigint>();
    for (const row of spending) {
      spent.set(row.categoryId, (spent.get(row.categoryId) ?? 0n) + converter.units(row.amount, row.currency));
    }
    return budgets.map((budget) =>
      toBudgetStatus(budget.categoryId, budget.amount.toString(), fromUnits(spent.get(budget.categoryId) ?? 0n)),
    );
  }

  async getYearStatus(ctx: AuthContext, year: number): Promise<BudgetYearStatusDTO> {
    const from = new Date(Date.UTC(year, 0, 1));
    const to = new Date(Date.UTC(year + 1, 0, 1));
    const { budgets, spending } = await this.repo.listYearWithSpending(ctx.userId, from, to);
    const converter = await fxService.converter(ctx.baseCurrency, spending.map((row) => row.currency));
    const spentByMonth = Array.from({ length: 12 }, () => new Map<string, bigint>());
    for (const transaction of spending) {
      const month = transaction.occurredAt.getUTCMonth();
      const totals = spentByMonth[month];
      if (!totals) continue;
      totals.set(
        transaction.categoryId,
        (totals.get(transaction.categoryId) ?? 0n) + converter.units(transaction.amount, transaction.currency),
      );
    }
    return {
      year,
      months: spentByMonth.map((totals) => budgets.map((budget) =>
        toBudgetStatus(budget.categoryId, budget.amount.toString(), fromUnits(totals.get(budget.categoryId) ?? 0n)),
      )),
    };
  }
}

function toBudgetStatus(categoryId: string, budgetAmount: string, spentAmount: string): BudgetStatusDTO {
  const budgetUnits = toUnits(budgetAmount);
  const spentUnits = toUnits(spentAmount);
  const usageBasisPoints = budgetUnits === 0n ? 0n : (spentUnits * 10_000n) / budgetUnits;
  return {
    categoryId,
    budgetAmount,
    spentAmount,
    usagePercent: Number(usageBasisPoints) / 100,
    status: spentUnits > budgetUnits ? 'OVER' : usageBasisPoints >= 8_000n ? 'NEAR' : 'SAFE',
  };
}

export const budgetService = new BudgetService(budgetRepository);
