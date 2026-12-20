import type { AuthContext } from '@/utils/auth-context';
import { NotFoundError, ValidationError } from '@/utils/app-error';
import { fromUnits, toUnits, type CurrencyAmount } from '@/utils/money';
import { fxService } from '@/services/fx.service';
import { accountRepository } from '@/repositories/account.prisma';
import type { AccountRepository } from '@/repositories/account.repository';
import {
  toAccountDTO,
  type AccountBalancesDTO,
  type AccountDTO,
  type AccountSummaryDTO,
} from '@/dto/account.dto';
import type {
  CreateAccountInput,
  UpdateAccountInput,
  DeleteAccountInput,
  ListAccountsInput,
  ReorderAccountsInput,
} from '@/schemas/account.schema';

/**
 * Accounts — service layer (ARCHITECTURE.md §8, §10). Business logic lives ONLY
 * here. Receives the validated input + `ctx` (never re-reads the request) and
 * returns DTOs. Depends on the repository INTERFACE; the concrete Prisma adapter
 * is injected so the service stays persistence-agnostic and testable.
 */
export class AccountService {
  constructor(private readonly repo: AccountRepository) {}

  async create(ctx: AuthContext, input: CreateAccountInput): Promise<AccountDTO> {
    // Each account holds money in its own currency; all-account summaries
    // convert to the user's base currency at estimated rates (FxService).
    const currency = input.currency ?? ctx.baseCurrency;
    const position = await this.repo.countForUser(ctx.userId); // append to the end (newest at the bottom)
    const account = await this.repo.create({
      userId: ctx.userId,
      name: input.name,
      type: input.type,
      currency,
      openingBalance: input.openingBalance,
      position,
      idempotencyKey: input.idempotencyKey,
    });
    return toAccountDTO(account);
  }

  async reorder(ctx: AuthContext, input: ReorderAccountsInput): Promise<{ count: number }> {
    await this.repo.setPositions(ctx.userId, input.orderedIds);
    return { count: input.orderedIds.length };
  }

  async list(ctx: AuthContext, input: ListAccountsInput): Promise<AccountDTO[]> {
    const accounts = await this.repo.listForUser(ctx.userId, input.includeArchived);
    return accounts.map(toAccountDTO);
  }

  async listWithSummary(
    ctx: AuthContext,
    input: ListAccountsInput,
  ): Promise<AccountSummaryDTO[]> {
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const records = await this.repo.listSummariesForUser(
      ctx.userId,
      input.includeArchived,
      monthStart,
      monthEnd,
    );
    // Best-effort base-currency estimate for foreign accounts; the page still
    // loads (without estimates) when exchange rates are unavailable.
    const converter = await fxService.tryConverter(
      ctx.baseCurrency,
      records.map((record) => record.account.currency),
    );
    return records.map((record) => {
      const currency = record.account.currency;
      const estimate = converter !== null && currency !== ctx.baseCurrency;
      return {
        ...toAccountDTO(record.account),
        currentBalance: record.currentBalance,
        incomeThisMonth: record.incomeThisMonth,
        expenseThisMonth: record.expenseThisMonth,
        netThisMonth: record.netThisMonth,
        baseCurrencyBalance: estimate ? fromUnits(converter.units(record.currentBalance, currency)) : null,
        exchangeRate: estimate ? converter.rate(currency) : null,
        ratesAsOf: estimate ? converter.ratesAsOf : null,
      };
    });
  }

  /**
   * Today's balance in each currency the user holds: opening balances plus every
   * movement through the end of this month (the same window as the account and
   * dashboard balances), summed exactly per currency with no conversion.
   */
  async balancesByCurrency(ctx: AuthContext): Promise<AccountBalancesDTO> {
    const now = new Date();
    const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const [openings, movements] = await Promise.all([
      this.repo.openingBalancesByCurrency(ctx.userId),
      this.repo.movementsByCurrency(ctx.userId, monthEnd),
    ]);
    const totals = new Map<string, bigint>();
    const add = (currency: string, units: bigint) => totals.set(currency, (totals.get(currency) ?? 0n) + units);
    for (const row of openings) add(row.currency, toUnits(row.amount));
    for (const row of movements) {
      const units = toUnits(row.amount);
      add(row.currency, row.type === 'INCOME' || row.type === 'TRANSFER_IN' ? units : -units);
    }
    const balances = [...totals]
      .map(([currency, units]) => ({ currency, amount: fromUnits(units) }))
      .sort((a, b) =>
        a.currency === ctx.baseCurrency ? -1
          : b.currency === ctx.baseCurrency ? 1
            : a.currency.localeCompare(b.currency));
    return { baseCurrency: ctx.baseCurrency, balances };
  }

  /** Opening balances across the user's accounts, one total per currency. */
  async openingBalances(ctx: AuthContext): Promise<CurrencyAmount[]> {
    return this.repo.openingBalancesByCurrency(ctx.userId);
  }

  async getOwned(ctx: AuthContext, id: string): Promise<AccountDTO> {
    const account = await this.repo.findByIdForUser(ctx.userId, id);
    if (!account) throw new NotFoundError('Account not found');
    return toAccountDTO(account);
  }

  /** Ownership assertion used by the action wrapper's `ownership` hook. */
  async assertOwned(ctx: AuthContext, id: string): Promise<void> {
    const account = await this.repo.findByIdForUser(ctx.userId, id);
    if (!account) throw new NotFoundError('Account not found');
  }

  async update(ctx: AuthContext, input: UpdateAccountInput): Promise<AccountDTO> {
    try {
      const account = await this.repo.update(ctx.userId, input.id, {
        name: input.name,
        type: input.type,
        balance: input.openingBalance,
        isArchived: input.isArchived,
        currency: input.currency,
      });
      return toAccountDTO(account);
    } catch (err) {
      if (err instanceof Error && err.message === 'ACCOUNT_NOT_FOUND') {
        throw new NotFoundError('Account not found');
      }
      throw err;
    }
  }

  async remove(
    ctx: AuthContext,
    input: DeleteAccountInput,
  ): Promise<{ id: string; deletedTransactions: number }> {
    const account = await this.repo.findByIdForUser(ctx.userId, input.id);
    if (!account) throw new NotFoundError('Account not found');
    if (input.confirmation !== account.name) {
      throw new ValidationError(
        { confirmation: ['Enter the exact account name to confirm deletion'] },
        'Account name does not match',
      );
    }

    try {
      const result = await this.repo.softDeleteWithTransactions(ctx.userId, input.id);
      return { id: input.id, deletedTransactions: result.transactionCount };
    } catch (err) {
      if (err instanceof Error && err.message === 'ACCOUNT_NOT_FOUND') {
        throw new NotFoundError('Account not found');
      }
      throw err;
    }
  }
}

export const accountService = new AccountService(accountRepository);
