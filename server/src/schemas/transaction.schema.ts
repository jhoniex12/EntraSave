import { z } from 'zod';
import { LocalMonthSchema } from '@/utils/current-month';

/**
 * Transactions — Zod validation layer (ARCHITECTURE.md §8). Money is accepted as
 * a bounded decimal STRING (never a float). All strings are length-capped.
 */
export const TRANSACTION_TYPES = ['INCOME', 'EXPENSE'] as const;

export const CreateTransactionSchema = z.object({
  accountId: z.string().cuid(),
  categoryId: z.string().cuid().optional(),
  type: z.enum(TRANSACTION_TYPES),
  amount: z
    .string()
    .trim()
    .regex(/^\d{1,15}(\.\d{1,4})?$/, 'Invalid amount'), // positive decimal, <=4dp
  // No currency field: it is derived server-side from the selected account.
  description: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(1000).optional(),
  occurredAt: z.coerce.date(),
  // Optional client-generated key so a retried create (double-click, refresh,
  // timeout) returns the original transaction instead of inserting a duplicate.
  idempotencyKey: z.string().uuid().optional(),
});
export type CreateTransactionInput = z.infer<typeof CreateTransactionSchema>;

/**
 * A transfer moves money between two of the user's own accounts. It is recorded
 * as two atomic legs (TRANSFER_OUT + TRANSFER_IN), so the create input names both
 * accounts rather than a single account + category.
 */
export const CreateTransferSchema = z.object({
  fromAccountId: z.string().cuid(),
  toAccountId: z.string().cuid(),
  amount: z
    .string()
    .trim()
    .regex(/^\d{1,15}(\.\d{1,4})?$/, 'Invalid amount'), // positive decimal, <=4dp
  // Amount received, in the destination account's currency. Required only when
  // the two accounts use different currencies (the user confirms the rate).
  toAmount: z
    .string()
    .trim()
    .regex(/^\d{1,15}(\.\d{1,4})?$/, 'Invalid amount')
    .optional(),
  description: z.string().trim().max(200).optional(),
  occurredAt: z.coerce.date(),
  idempotencyKey: z.string().uuid().optional(),
}).refine((value) => value.fromAccountId !== value.toAccountId, {
  message: 'Choose two different accounts',
  path: ['toAccountId'],
});
export type CreateTransferInput = z.infer<typeof CreateTransferSchema>;

export const UpdateTransactionSchema = z.object({
  id: z.string().cuid(),
  categoryId: z.string().cuid().nullable().optional(),
  amount: z
    .string()
    .trim()
    .regex(/^\d{1,15}(\.\d{1,4})?$/, 'Invalid amount')
    .optional(),
  description: z.string().trim().max(200).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  occurredAt: z.coerce.date().optional(),
});
export type UpdateTransactionInput = z.infer<typeof UpdateTransactionSchema>;

export const DeleteTransactionSchema = z.object({
  id: z.string().cuid(),
});
export type DeleteTransactionInput = z.infer<typeof DeleteTransactionSchema>;

/** Keyset pagination query (ARCHITECTURE.md §10). */
export const ListTransactionsSchema = z.object({
  accountId: z.string().cuid().optional(),
  categoryId: z.string().cuid().optional(),
  pageSize: z.number().int().min(1).max(100).optional(),
  /** Opaque cursor returned by the previous page. */
  cursor: z.string().optional(),
});
export type ListTransactionsInput = z.infer<typeof ListTransactionsSchema>;

/**
 * Read query for a single calendar month (UTC). `month` is 0-based (0 = January)
 * to match the API and MonthlyBalance model.
 */
export const GetMonthSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(0).max(11),
  categoryId: z.string().cuid().optional(),
  accountId: z.string().cuid().optional(),
  // 'month' reads a single calendar month; 'year' aggregates the whole year;
  // 'all' covers everything (year and month are then ignored). Its figures, and
  // those of the current year, stop at the end of the current month like the
  // dashboard's; the list still includes later rows.
  period: z.enum(['month', 'year', 'all']).default('month'),
  /** The caller's own current month, where those figures stop (UTC's month if omitted). */
  localMonth: LocalMonthSchema.optional(),
  /** Opaque keyset cursor from the previous page (for the transaction list). */
  cursor: z.string().optional(),
});
export type GetMonthInput = z.infer<typeof GetMonthSchema>;
