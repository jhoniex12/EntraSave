import { z } from 'zod';
import { LocalMonthSchema } from '@/utils/current-month';
import { isSupportedCurrency } from '@/utils/currencies';

/**
 * Accounts — Zod validation layer (ARCHITECTURE.md §8). All untrusted input is
 * parsed here before reaching the service. Every string is length-bounded
 * (request-size / abuse defense).
 */
export const ACCOUNT_TYPES = [
  'SAVINGS',
  'CASH',
  'OTHER',
] as const;

const CurrencySchema = z
  .string()
  .trim()
  .length(3)
  .toUpperCase()
  .refine(isSupportedCurrency, { message: 'Unsupported currency' });

export const CreateAccountSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  type: z.enum(ACCOUNT_TYPES),
  // Each account holds money in its own currency. Omitted -> the user's base currency.
  currency: CurrencySchema.optional(),
  // Money as a string -> validated to a 2-or-4dp decimal; never parsed as float.
  openingBalance: z
    .string()
    .trim()
    .regex(/^-?\d{1,15}(\.\d{1,4})?$/, 'Invalid amount')
    .default('0'),
  // Optional client-generated key so a retried create (double-click, refresh,
  // timeout) returns the original account instead of inserting a duplicate.
  idempotencyKey: z.string().uuid().optional(),
});
export type CreateAccountInput = z.infer<typeof CreateAccountSchema>;

export const UpdateAccountSchema = z.object({
  id: z.string().cuid(),
  name: z.string().trim().min(1).max(80).optional(),
  type: z.enum(ACCOUNT_TYPES).optional(),
  openingBalance: z
    .string()
    .trim()
    .regex(/^-?\d{1,15}(\.\d{1,4})?$/, 'Invalid amount')
    .optional(),
  // Relabels the account (and its transactions) without converting amounts —
  // a correction for an account recorded in the wrong currency.
  currency: CurrencySchema.optional(),
  isArchived: z.boolean().optional(),
});
export type UpdateAccountInput = z.infer<typeof UpdateAccountSchema>;

export const DeleteAccountSchema = z.object({
  id: z.string().cuid(),
  confirmation: z.string().trim().min(1).max(80),
});
export type DeleteAccountInput = z.infer<typeof DeleteAccountSchema>;

export const ListAccountsSchema = z.object({
  includeArchived: z.boolean().default(false),
});
export type ListAccountsInput = z.infer<typeof ListAccountsSchema>;

/** `localMonth`: the caller's own current month, which today's balances run through. */
export const AccountSummarySchema = ListAccountsSchema.extend({ localMonth: LocalMonthSchema.optional() });
export type AccountSummaryInput = z.infer<typeof AccountSummarySchema>;

export const AccountBalancesSchema = z.object({ localMonth: LocalMonthSchema.optional() }).strict();
export type AccountBalancesInput = z.infer<typeof AccountBalancesSchema>;

export const ReorderAccountsSchema = z.object({
  orderedIds: z.array(z.string().cuid()).min(1).max(200),
});
export type ReorderAccountsInput = z.infer<typeof ReorderAccountsSchema>;
