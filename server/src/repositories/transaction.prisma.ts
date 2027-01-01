import { randomUUID } from 'node:crypto';
import type { Prisma, Transaction } from '@prisma/client';
import { prisma } from '@/config/prisma';
import type {
  TransactionRepository,
  CreateTransactionData,
  CreateTransferData,
  TransferLegs,
  UpdateTransactionData,
  ListTransactionsParams,
  TypeCurrencyTotal,
  CategoryCurrencyTotal,
} from '@/repositories/transaction.repository';

/**
 * Transactions — Prisma adapter (ARCHITECTURE.md §1, §10, §11). The ONLY place
 * Prisma is touched for transactions. Parameterized queries only; every query
 * scoped to `userId` + `deletedAt: null`. List uses keyset pagination against
 * the `[userId, occurredAt]` index.
 */
class PrismaTransactionRepository implements TransactionRepository {
  async create(data: CreateTransactionData): Promise<Transaction> {
    // Idempotent create: a retried submit (double-click, refresh, timeout) with
    // the same key returns the row the first request inserted instead of a
    // duplicate. Pre-check, then fall back to re-reading on the unique-index race.
    if (data.idempotencyKey) {
      const existing = await this.findByIdempotencyKey(data.userId, data.idempotencyKey);
      if (existing) return existing;
    }
    try {
      return await prisma.transaction.create({
        data: {
          userId: data.userId,
          accountId: data.accountId,
          categoryId: data.categoryId,
          type: data.type,
          amount: data.amount, // string -> Decimal(19,4)
          currency: data.currency,
          description: data.description,
          notes: data.notes,
          occurredAt: data.occurredAt,
          idempotencyKey: data.idempotencyKey,
        },
      });
    } catch (error) {
      if (data.idempotencyKey && isUniqueConstraintError(error)) {
        const existing = await this.findByIdempotencyKey(data.userId, data.idempotencyKey);
        if (existing) return existing;
      }
      throw error;
    }
  }

  private findByIdempotencyKey(userId: string, idempotencyKey: string): Promise<Transaction | null> {
    return prisma.transaction.findFirst({ where: { userId, idempotencyKey } });
  }

  async createTransfer(data: CreateTransferData): Promise<TransferLegs> {
    // Idempotent: a retried transfer with the same key returns the original legs
    // instead of moving the money twice.
    if (data.idempotencyKey) {
      const existing = await this.findTransferByKey(data.userId, data.idempotencyKey);
      if (existing) return existing;
    }
    const transferId = randomUUID();
    const legBase = {
      userId: data.userId,
      description: data.description,
      occurredAt: data.occurredAt,
      transferId,
    };
    try {
      // Both legs in one DB transaction: either the money moves on both accounts
      // or on neither — never a half-applied transfer.
      return await prisma.$transaction(async (tx) => {
        // Each leg carries its own account's currency and amount (strings ->
        // Decimal(19,4)); they differ only for a cross-currency transfer.
        const out = await tx.transaction.create({
          data: {
            ...legBase,
            accountId: data.fromAccountId,
            type: 'TRANSFER_OUT',
            amount: data.amount,
            currency: data.currency,
            idempotencyKey: data.idempotencyKey,
          },
        });
        const inLeg = await tx.transaction.create({
          data: {
            ...legBase,
            accountId: data.toAccountId,
            type: 'TRANSFER_IN',
            amount: data.toAmount,
            currency: data.toCurrency,
          },
        });
        return { out, in: inLeg };
      });
    } catch (error) {
      if (data.idempotencyKey && isUniqueConstraintError(error)) {
        const existing = await this.findTransferByKey(data.userId, data.idempotencyKey);
        if (existing) return existing;
      }
      throw error;
    }
  }

  private async findTransferByKey(userId: string, idempotencyKey: string): Promise<TransferLegs | null> {
    const out = await prisma.transaction.findFirst({ where: { userId, idempotencyKey } });
    if (!out?.transferId) return null;
    const inLeg = await prisma.transaction.findFirst({
      where: { userId, transferId: out.transferId, type: 'TRANSFER_IN' },
    });
    return inLeg ? { out, in: inLeg } : null;
  }

  async findByIdForUser(userId: string, id: string): Promise<Transaction | null> {
    return prisma.transaction.findFirst({
      where: { id, userId, deletedAt: null },
    });
  }

  async list(params: ListTransactionsParams): Promise<Transaction[]> {
    const where: Prisma.TransactionWhereInput = {
      userId: params.userId,
      deletedAt: null,
      ...(params.accountId ? { accountId: params.accountId } : {}),
      ...(params.categoryId ? { categoryId: params.categoryId } : {}),
    };

    // Date-range filter (e.g. a single month).
    if (params.from || params.to) {
      where.occurredAt = {
        ...(params.from ? { gte: params.from } : {}),
        ...(params.to ? { lt: params.to } : {}),
      };
    }

    // Keyset seek: rows strictly "older" than the cursor in (occurredAt, id) DESC.
    if (params.cursor) {
      where.OR = [
        { occurredAt: { lt: params.cursor.occurredAt } },
        { occurredAt: params.cursor.occurredAt, id: { lt: params.cursor.id } },
      ];
    }

    return prisma.transaction.findMany({
      where,
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: params.pageSize,
    });
  }

  async totalsByTypeAndCurrency(
    userId: string,
    range: { from?: Date; to: Date },
    accountId?: string,
  ): Promise<TypeCurrencyTotal[]> {
    const rows = await prisma.transaction.groupBy({
      by: ['type', 'currency'],
      _sum: { amount: true },
      where: {
        userId,
        deletedAt: null,
        type: { in: ['INCOME', 'EXPENSE', 'TRANSFER_IN', 'TRANSFER_OUT'] },
        occurredAt: { ...(range.from ? { gte: range.from } : {}), lt: range.to },
        ...(accountId ? { accountId } : {}),
      },
    });
    return rows.map((row) => ({
      type: row.type,
      currency: row.currency,
      amount: row._sum.amount?.toString() ?? '0',
    }));
  }

  async categoryTotals(
    userId: string,
    from: Date | undefined,
    to: Date,
    categoryId?: string,
    accountId?: string,
  ): Promise<CategoryCurrencyTotal[]> {
    const rows = await prisma.transaction.groupBy({
      by: ['categoryId', 'type', 'currency'],
      _sum: { amount: true },
      where: {
        userId,
        deletedAt: null,
        type: { in: ['INCOME', 'EXPENSE'] },
        ...(categoryId ? { categoryId } : {}),
        ...(accountId ? { accountId } : {}),
        occurredAt: { ...(from ? { gte: from } : {}), lt: to },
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
  }

  async update(userId: string, id: string, data: UpdateTransactionData): Promise<Transaction> {
    const result = await prisma.transaction.updateMany({
      where: { id, userId, deletedAt: null },
      data,
    });
    if (result.count === 0) {
      throw new Error('TRANSACTION_NOT_FOUND');
    }
    return prisma.transaction.findFirstOrThrow({ where: { id, userId } });
  }

  async softDelete(userId: string, id: string): Promise<number> {
    // Deleting either leg of a transfer removes both, atomically, so an account
    // is never left with a one-sided (orphan) transfer leg.
    return prisma.$transaction(async (tx) => {
      const target = await tx.transaction.findFirst({
        where: { id, userId, deletedAt: null },
        select: { transferId: true },
      });
      if (!target) return 0;
      const where = target.transferId
        ? { userId, transferId: target.transferId, deletedAt: null }
        : { id, userId, deletedAt: null };
      const result = await tx.transaction.updateMany({ where, data: { deletedAt: new Date() } });
      return result.count;
    });
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

export const transactionRepository: TransactionRepository = new PrismaTransactionRepository();
