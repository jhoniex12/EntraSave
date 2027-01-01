import type { AuthContext } from '@/utils/auth-context';
import { currentMonth } from '@/utils/current-month';
import type { CategoryDTO } from '@/dto/category.dto';
import { NotFoundError, ValidationError } from '@/utils/app-error';
import type { Page } from '@/utils/pagination';
import { clampPageSize } from '@/utils/pagination';
import { fromUnits, toUnits, type CurrencyAmount } from '@/utils/money';
import { accountService } from '@/services/account.service';
import { fxService, type MoneyConverter } from '@/services/fx.service';
import { categoryService } from '@/services/category.service';
import { balanceService } from '@/services/balance.service';
import { transactionRepository } from '@/repositories/transaction.prisma';
import type {
  CategoryCurrencyTotal,
  TransactionRepository,
  TypeCurrencyTotal,
} from '@/repositories/transaction.repository';
import { toTransactionDTO, type TransactionDTO } from '@/dto/transaction.dto';
import type { AccountDTO } from '@/dto/account.dto';
import type {
  CreateTransactionInput,
  CreateTransferInput,
  UpdateTransactionInput,
  ListTransactionsInput,
} from '@/schemas/transaction.schema';

/**
 * Transactions — service layer (ARCHITECTURE.md §8, §10). Business logic lives
 * ONLY here. Cross-module access (verifying the target account is owned by the
 * caller) goes through the Accounts PUBLIC service, never its internals.
 */
/** Page size for the month/year transaction list (keyset-paginated). */
const MONTH_PAGE_SIZE = 100;

const INFLOW_TYPES = ['INCOME', 'TRANSFER_IN'];
const OUTFLOW_TYPES = ['EXPENSE', 'TRANSFER_OUT'];

/**
 * Period totals and running balances. Every money field is in `currency`: the
 * scoped account's own currency, or the user's base currency for the
 * all-accounts view (other currencies converted at the latest estimated rate).
 */
export interface MonthSummary {
  currency: string;
  /** Date of the exchange rates used, or null when nothing was converted. */
  ratesAsOf: string | null;
  /** Period income (debit). */
  income: string;
  /** Period expense (credit). */
  expense: string;
  /** income - expense. */
  net: string;
  /** Balance at the start of the period (computed, or the user override). */
  startingBalance: string;
  /** startingBalance + every balance movement in the period. */
  currentBalance: string;
  /** True when the starting balance came from a user override (not computed). */
  isManualStart: boolean;
}

export interface CategorySummaryRow {
  categoryId: string | null;
  type: 'INCOME' | 'EXPENSE';
  amount: string;
}

/** Raw per-currency inputs for a period summary, before conversion. */
interface PeriodTotals {
  openings: CurrencyAmount[];
  period: TypeCurrencyTotal[];
  before: TypeCurrencyTotal[];
}

export class TransactionService {
  constructor(private readonly repo: TransactionRepository) {}

  async create(ctx: AuthContext, input: CreateTransactionInput): Promise<TransactionDTO> {
    // Domain rule: you may only post into an account you own. getOwned also gives
    // us the account's currency, which the transaction inherits (server-authoritative).
    const account = await accountService.getOwned(ctx, input.accountId);

    // If a category was chosen, it must belong to the caller too.
    if (input.categoryId) {
      await categoryService.assertOwned(ctx, input.categoryId);
    }

    const tx = await this.repo.create({
      userId: ctx.userId,
      accountId: input.accountId,
      categoryId: input.categoryId,
      type: input.type,
      amount: input.amount,
      currency: account.currency,
      description: input.description,
      notes: input.notes,
      occurredAt: input.occurredAt,
      idempotencyKey: input.idempotencyKey,
    });
    return toTransactionDTO(tx);
  }

  /**
   * Move money between two of the caller's own accounts as one atomic unit.
   * When the accounts use different currencies the caller supplies the amount
   * received (`toAmount`) — the rate actually applied by their bank — so each
   * leg is recorded in its own account's currency. The repository writes the
   * two legs in a single DB transaction.
   */
  async createTransfer(
    ctx: AuthContext,
    input: CreateTransferInput,
  ): Promise<{ out: TransactionDTO; in: TransactionDTO }> {
    const [from, to] = await Promise.all([
      accountService.getOwned(ctx, input.fromAccountId),
      accountService.getOwned(ctx, input.toAccountId),
    ]);
    let toAmount = input.amount;
    if (from.currency === to.currency) {
      if (input.toAmount !== undefined && toUnits(input.toAmount) !== toUnits(input.amount)) {
        throw new ValidationError(
          { toAmount: ['Both accounts use the same currency, so the amounts must match'] },
        );
      }
    } else {
      if (input.toAmount === undefined || toUnits(input.toAmount) <= 0n) {
        throw new ValidationError(
          { toAmount: [`Enter the amount received in ${to.currency}`] },
          'A cross-currency transfer needs the amount received',
        );
      }
      toAmount = input.toAmount;
    }

    const legs = await this.repo.createTransfer({
      userId: ctx.userId,
      fromAccountId: input.fromAccountId,
      toAccountId: input.toAccountId,
      amount: input.amount,
      currency: from.currency,
      toAmount,
      toCurrency: to.currency,
      description: input.description,
      occurredAt: input.occurredAt,
      idempotencyKey: input.idempotencyKey,
    });
    return { out: toTransactionDTO(legs.out), in: toTransactionDTO(legs.in) };
  }

  async list(ctx: AuthContext, input: ListTransactionsInput): Promise<Page<TransactionDTO>> {
    const pageSize = clampPageSize(input.pageSize);
    const cursor = decodeCursor(input.cursor);

    // Fetch one extra row to know whether another page exists.
    const rows = await this.repo.list({
      userId: ctx.userId,
      accountId: input.accountId,
      categoryId: input.categoryId,
      pageSize: pageSize + 1,
      cursor,
    });

    const hasMore = rows.length > pageSize;
    const items = hasMore ? rows.slice(0, pageSize) : rows;
    const last = items.at(-1);
    const nextCursor = hasMore && last ? encodeCursor(last.occurredAt, last.id) : null;

    return { items: items.map(toTransactionDTO), nextCursor };
  }

  /**
   * All transactions for a single calendar month (UTC), newest first, plus the
   * month's income/expense/net totals. `month` is 0-based (0 = January).
   * `period` widens that to the whole year, or to everything up to the end of
   * the current month ('all', which ignores `year` and `month`).
   */
  async getMonth(
    ctx: AuthContext,
    year: number,
    month: number,
    categoryId?: string,
    accountId?: string,
    period: 'month' | 'year' | 'all' = 'month',
    cursor?: string,
    localMonth?: string,
  ): Promise<MonthSummary & {
    items: TransactionDTO[];
    nextCursor: string | null;
    categorySummary: CategorySummaryRow[];
    /** Names for deleted categories that past transactions still use. */
    deletedCategories: CategoryDTO[];
  }> {
    if (categoryId) {
      await categoryService.assertReadable(ctx, categoryId);
    }
    // The account filter narrows the transaction list, per-category totals AND the
    // summary to one account. Fetching it both proves ownership (blocking scoping
    // by an account the caller doesn't own) and gives us its opening balance and
    // currency — the baseline and display currency for that account's view.
    const account = accountId ? await accountService.getOwned(ctx, accountId) : null;
    const isYear = period === 'year';
    const isAll = period === 'all';
    const today = currentMonth(localMonth);
    const from = isAll ? undefined : new Date(Date.UTC(year, isYear ? 0 : month, 1));
    const periodEnd = isAll ? undefined : new Date(Date.UTC(isYear ? year + 1 : year, isYear ? 0 : month + 1, 1));
    // For all time and the current year the figures stop at the end of this month,
    // like the dashboard's. The list keeps later rows, so they can be found and edited.
    const toDate = isAll || (isYear && year === today.year);
    const to = toDate || !periodEnd ? today.end : periodEnd;
    // Per-account summaries use the account's own opening balance and ignore the
    // user-set starting-balance override (an all-accounts, per-month concept).
    // Year and all-time views always use the computed running balance.
    const override = period !== 'month' || account ? null : await balanceService.getStartingBalance(ctx, year, month);
    // Keyset pagination: fetch one extra row to know whether another page exists.
    const seek = decodeCursor(cursor);
    const [rows, totals, categoryRows, deletedCategories, todaySummary] = await Promise.all([
      this.repo.list({ userId: ctx.userId, from, to: periodEnd, categoryId, accountId, cursor: seek, pageSize: MONTH_PAGE_SIZE + 1 }),
      this.loadPeriodTotals(ctx, from, to, account, override),
      this.repo.categoryTotals(ctx.userId, from, to, categoryId, accountId),
      categoryService.listDeleted(ctx),
      // These end today, so their balance is today's: the same figure as the
      // dashboard and month view, including this month's manual starting balance.
      toDate && !account ? this.getMonthSummary(ctx, today.year, today.month) : Promise.resolve(null),
    ]);
    const converter = await fxService.converter(account?.currency ?? ctx.baseCurrency, [
      ...periodCurrencies(totals),
      ...categoryRows.map((row) => row.currency),
    ]);
    const summary = composeSummary(totals, converter, account !== null, override);
    const categorySummary = mergeCategoryTotals(categoryRows, converter);

    const hasMore = rows.length > MONTH_PAGE_SIZE;
    const items = hasMore ? rows.slice(0, MONTH_PAGE_SIZE) : rows;
    const last = items.at(-1);
    const nextCursor = hasMore && last ? encodeCursor(last.occurredAt, last.id) : null;
    return {
      items: items.map(toTransactionDTO),
      nextCursor,
      ...summary,
      ...(todaySummary ? { currentBalance: todaySummary.currentBalance } : {}),
      categorySummary,
      deletedCategories,
      ratesAsOf: converter.ratesAsOf,
    };
  }

  /**
   * Current totals for a calendar month without loading its transaction rows.
   * When `accountId` is set the totals/balances are scoped to that account
   * (baseline = its own opening balance; transfers count toward its balance).
   */
  async getMonthSummary(
    ctx: AuthContext,
    year: number,
    month: number,
    accountId?: string,
  ): Promise<MonthSummary> {
    // Fetching the account proves ownership and gives its opening balance.
    const account = accountId ? await accountService.getOwned(ctx, accountId) : null;
    const from = new Date(Date.UTC(year, month, 1));
    const to = new Date(Date.UTC(year, month + 1, 1));
    // The per-month override is an all-accounts concept and is skipped when scoped.
    const override = account ? null : await balanceService.getStartingBalance(ctx, year, month);
    const totals = await this.loadPeriodTotals(ctx, from, to, account, override);
    const converter = await fxService.converter(account?.currency ?? ctx.baseCurrency, periodCurrencies(totals));
    return composeSummary(totals, converter, account !== null, override);
  }

  /**
   * Opening balances plus per-currency activity in, and (if needed) before, the
   * period. Without `from` the period has no beginning, so nothing precedes it.
   */
  private async loadPeriodTotals(
    ctx: AuthContext,
    from: Date | undefined,
    to: Date,
    account: AccountDTO | null,
    override: string | null,
  ): Promise<PeriodTotals> {
    const [openings, period, before] = await Promise.all([
      account
        ? Promise.resolve([{ currency: account.currency, amount: account.balance }])
        : accountService.openingBalances(ctx),
      this.repo.totalsByTypeAndCurrency(ctx.userId, { from, to }, account?.id),
      // A user override replaces the computed start, so prior history is unneeded.
      override === null && from
        ? this.repo.totalsByTypeAndCurrency(ctx.userId, { to: from }, account?.id)
        : Promise.resolve([]),
    ]);
    return { openings, period, before };
  }

  async assertOwned(ctx: AuthContext, id: string): Promise<void> {
    const tx = await this.repo.findByIdForUser(ctx.userId, id);
    if (!tx) throw new NotFoundError('Transaction not found');
  }

  async update(ctx: AuthContext, input: UpdateTransactionInput): Promise<TransactionDTO> {
    if (input.categoryId) {
      await categoryService.assertOwned(ctx, input.categoryId);
    }

    try {
      const tx = await this.repo.update(ctx.userId, input.id, {
        categoryId: input.categoryId,
        amount: input.amount,
        description: input.description,
        notes: input.notes,
        occurredAt: input.occurredAt,
      });
      return toTransactionDTO(tx);
    } catch (err) {
      if (err instanceof Error && err.message === 'TRANSACTION_NOT_FOUND') {
        throw new NotFoundError('Transaction not found');
      }
      throw err;
    }
  }

  async softDelete(ctx: AuthContext, id: string): Promise<{ id: string }> {
    const count = await this.repo.softDelete(ctx.userId, id);
    if (count === 0) throw new NotFoundError('Transaction not found');
    return { id };
  }
}

// ── Opaque keyset cursor codec (base64 of "occurredAtISO|id") ──
function encodeCursor(occurredAt: Date, id: string): string {
  return Buffer.from(`${occurredAt.toISOString()}|${id}`, 'utf8').toString('base64url');
}

function decodeCursor(raw?: string): { occurredAt: Date; id: string } | undefined {
  if (!raw) return undefined;
  try {
    const decoded = Buffer.from(raw, 'base64url').toString('utf8');
    const [iso, id] = decoded.split('|');
    if (!iso || !id) throw new Error('bad cursor');
    const occurredAt = new Date(iso);
    if (Number.isNaN(occurredAt.getTime())) throw new Error('bad cursor');
    return { occurredAt, id };
  } catch {
    throw new ValidationError({ cursor: ['Invalid pagination cursor'] });
  }
}

export const transactionService = new TransactionService(transactionRepository);

function periodCurrencies(totals: PeriodTotals): string[] {
  return [...totals.openings, ...totals.period, ...totals.before].map((row) => row.currency);
}

/**
 * Fold per-currency totals into one summary in the converter's currency.
 *
 * Scoped to one account, a transfer counts as income (received) or expense
 * (sent) on that account. The all-accounts view keeps income/expense pure —
 * internal transfers would otherwise inflate both totals with money that never
 * left the user's control — but transfers still move the balance. Same-currency
 * legs cancel exactly; cross-currency legs leave the estimated FX difference.
 */
function composeSummary(
  totals: PeriodTotals,
  converter: MoneyConverter,
  scopedToAccount: boolean,
  override: string | null,
): MonthSummary {
  const sumOf = (rows: TypeCurrencyTotal[], types: string[]) =>
    converter.sumUnits(rows.filter((row) => types.includes(row.type)));
  const movement = (rows: TypeCurrencyTotal[]) => sumOf(rows, INFLOW_TYPES) - sumOf(rows, OUTFLOW_TYPES);

  const income = sumOf(totals.period, scopedToAccount ? INFLOW_TYPES : ['INCOME']);
  const expense = sumOf(totals.period, scopedToAccount ? OUTFLOW_TYPES : ['EXPENSE']);
  const startingBalance = override !== null
    ? toUnits(override)
    : converter.sumUnits(totals.openings) + movement(totals.before);
  const currentBalance = startingBalance + movement(totals.period);

  return {
    currency: converter.target,
    ratesAsOf: converter.ratesAsOf,
    income: fromUnits(income),
    expense: fromUnits(expense),
    net: fromUnits(income - expense),
    startingBalance: fromUnits(startingBalance),
    currentBalance: fromUnits(currentBalance),
    isManualStart: !scopedToAccount && override !== null,
  };
}

/** Collapse per-currency category rows into one converted row per (category, type). */
export function mergeCategoryTotals(rows: CategoryCurrencyTotal[], converter: MoneyConverter): CategorySummaryRow[] {
  const merged = new Map<string, { categoryId: string | null; type: 'INCOME' | 'EXPENSE'; units: bigint }>();
  for (const row of rows) {
    const key = `${row.categoryId ?? ''}|${row.type}`;
    const entry = merged.get(key) ?? { categoryId: row.categoryId, type: row.type, units: 0n };
    entry.units += converter.units(row.amount, row.currency);
    merged.set(key, entry);
  }
  return [...merged.values()].map(({ categoryId, type, units }) => ({ categoryId, type, amount: fromUnits(units) }));
}
