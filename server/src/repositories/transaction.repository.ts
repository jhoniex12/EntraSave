import type { Transaction } from '@prisma/client';
import type { CurrencyAmount } from '@/utils/money';

/**
 * Transactions — repository INTERFACE (ARCHITECTURE.md §1 seam). Every method is
 * scoped by `userId`; ownership isolation is enforced in the query `where`.
 * Listing uses keyset pagination (ARCHITECTURE.md §10) for stable O(1) pages.
 */
export interface CreateTransactionData {
  userId: string;
  accountId: string;
  categoryId?: string;
  type: Transaction['type'];
  amount: string;
  currency: string;
  description?: string;
  notes?: string;
  occurredAt: Date;
  /** When set, a repeat create with the same (userId, key) returns the original row. */
  idempotencyKey?: string;
}

export interface UpdateTransactionData {
  categoryId?: string | null;
  amount?: string;
  description?: string | null;
  notes?: string | null;
  occurredAt?: Date;
}

export interface CreateTransferData {
  userId: string;
  fromAccountId: string;
  toAccountId: string;
  /** Amount leaving the source account, in `currency`. */
  amount: string;
  currency: string;
  /** Amount arriving in the destination account, in `toCurrency`. */
  toAmount: string;
  toCurrency: string;
  description?: string;
  occurredAt: Date;
  /** When set, a repeat create with the same (userId, key) returns the original legs. */
  idempotencyKey?: string;
}

/** The two atomic legs of a transfer: outflow on the source, inflow on the destination. */
export interface TransferLegs {
  out: Transaction;
  in: Transaction;
}

export interface ListTransactionsParams {
  userId: string;
  accountId?: string;
  categoryId?: string;
  pageSize: number;
  /** Inclusive lower bound on occurredAt (UTC). */
  from?: Date;
  /** Exclusive upper bound on occurredAt (UTC). */
  to?: Date;
  /** Decoded keyset cursor: list rows strictly older than this. */
  cursor?: { occurredAt: Date; id: string };
}

/** Sum of one transaction type in one currency. */
export interface TypeCurrencyTotal extends CurrencyAmount {
  type: string;
}

export interface CategoryCurrencyTotal extends CurrencyAmount {
  categoryId: string | null;
  type: 'INCOME' | 'EXPENSE';
}

export interface TransactionRepository {
  create(data: CreateTransactionData): Promise<Transaction>;
  /** Atomically create both legs of a transfer; idempotent on (userId, key). */
  createTransfer(data: CreateTransferData): Promise<TransferLegs>;
  findByIdForUser(userId: string, id: string): Promise<Transaction | null>;
  list(params: ListTransactionsParams): Promise<Transaction[]>;
  /**
   * Totals per (type, currency) for transactions in `[from, to)`; omit `from`
   * for "everything before `to`". Optionally scoped to one account. Amounts stay
   * in their own currency — conversion is the service's job.
   */
  totalsByTypeAndCurrency(
    userId: string,
    range: { from?: Date; to: Date },
    accountId?: string,
  ): Promise<TypeCurrencyTotal[]>;
  /** Income/expense totals per (category, type, currency) in `[from, to)`; no `from` means everything before `to`. */
  categoryTotals(
    userId: string,
    from: Date | undefined,
    to: Date,
    categoryId?: string,
    accountId?: string,
  ): Promise<CategoryCurrencyTotal[]>;
  update(userId: string, id: string, data: UpdateTransactionData): Promise<Transaction>;
  softDelete(userId: string, id: string): Promise<number>;
}
