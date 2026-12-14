import { z } from 'zod';
import { isSupportedCurrency } from '@/utils/currencies';

/**
 * Users — Zod validation layer (ARCHITECTURE.md §8). The currency must be one of
 * the supported ISO codes; arbitrary input is rejected.
 */
export const UpdateBaseCurrencySchema = z.object({
  currency: z
    .string()
    .trim()
    .length(3)
    .toUpperCase()
    .refine(isSupportedCurrency, { message: 'Unsupported currency' }),
});
export type UpdateBaseCurrencyInput = z.infer<typeof UpdateBaseCurrencySchema>;

export const UpdateProfileSchema = z.object({
  displayName: z.string().trim().min(1, 'Display name is required').max(100),
}).strict();
export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;

/**
 * Permanently delete the signed-in user's account. Accounts with a password
 * must re-enter it. The iOS app may pass a fresh Sign in with Apple
 * authorization code so the user's Apple tokens can be revoked.
 */
export const DeleteAccountSchema = z.object({
  confirmation: z.literal('DELETE', { errorMap: () => ({ message: 'Type DELETE to confirm' }) }),
  password: z.string().min(1).max(128).optional(),
  appleAuthorizationCode: z.string().min(10).max(2_000).optional(),
}).strict();
export type DeleteAccountInput = z.infer<typeof DeleteAccountSchema>;
