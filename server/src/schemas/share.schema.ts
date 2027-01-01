import { z } from 'zod';
import { LocalMonthSchema } from '@/utils/current-month';

/**
 * Account sharing — Zod validation layer (ARCHITECTURE.md §8). Invite tokens
 * are 32 random bytes in base64url (43 characters).
 */
const Id = z.string().cuid();
const InviteToken = z.string().trim().regex(/^[A-Za-z0-9_-]{43}$/, 'Invalid invite link');

export const ShareAccountSchema = z.object({ accountId: Id }).strict();
export type ShareAccountInput = z.infer<typeof ShareAccountSchema>;

export const ShareInviteIdSchema = z.object({ inviteId: Id }).strict();
export type ShareInviteIdInput = z.infer<typeof ShareInviteIdSchema>;

export const ShareIdSchema = z.object({ shareId: Id }).strict();
export type ShareIdInput = z.infer<typeof ShareIdSchema>;

export const InviteTokenSchema = z.object({ token: InviteToken }).strict();
export type InviteTokenInput = z.infer<typeof InviteTokenSchema>;

export const EmptyShareSchema = z.object({}).strict();

/** `localMonth`: the viewer's own current month, which today's balances run through. */
export const SharedAccountsSchema = z.object({ localMonth: LocalMonthSchema.optional() }).strict();

export const SharedMonthSchema = z.object({
  shareId: Id,
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(0).max(11),
  localMonth: LocalMonthSchema.optional(),
}).strict();
export type SharedMonthInput = z.infer<typeof SharedMonthSchema>;
