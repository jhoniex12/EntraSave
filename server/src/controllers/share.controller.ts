import { defineRoute } from '@/utils/define-route';
import { shareService } from '@/services/share.service';
import {
  EmptyShareSchema,
  InviteTokenSchema,
  ShareAccountSchema,
  ShareIdSchema,
  ShareInviteIdSchema,
  SharedAccountsSchema,
  SharedMonthSchema,
} from '@/schemas/share.schema';

/**
 * Account sharing — controllers (docs/ARCHITECTURE.md §8). Owner actions need
 * `accounts.share` and are scoped to the owner's accounts in the service;
 * viewer actions need only `accounts.read` and are scoped through the
 * viewer's own shares. Audit entries carry ids only (no names, emails, tokens
 * or amounts).
 */

// ── Owner ──

export const shareAccess = defineRoute({
  name: 'share.access',
  permission: 'accounts.share',
  rateLimit: 'share.read',
  schema: ShareAccountSchema,
  handler: ({ ctx, input }) => shareService.access(ctx, input.accountId),
  audit: false,
});

export const shareCounts = defineRoute({
  name: 'share.counts',
  permission: 'accounts.read',
  rateLimit: 'share.read',
  schema: EmptyShareSchema,
  handler: ({ ctx }) => shareService.viewerCounts(ctx),
  audit: false,
});

export const createShareInvite = defineRoute({
  name: 'share.invite',
  permission: 'accounts.share',
  rateLimit: 'share.invite',
  schema: ShareAccountSchema,
  handler: ({ ctx, input }) => shareService.createInvite(ctx, input.accountId),
  audit: ({ input, output }) => ({
    action: 'share.invite',
    resourceType: 'account',
    resourceId: input.accountId,
    metadata: { inviteId: output.invite.id },
  }),
});

export const cancelShareInvite = defineRoute({
  name: 'share.invite_cancel',
  permission: 'accounts.share',
  rateLimit: 'share.write',
  schema: ShareInviteIdSchema,
  handler: ({ ctx, input }) => shareService.cancelInvite(ctx, input.inviteId),
  audit: ({ input }) => ({ action: 'share.invite_cancel', resourceType: 'share_invite', resourceId: input.inviteId }),
});

export const removeShareViewer = defineRoute({
  name: 'share.remove',
  permission: 'accounts.share',
  rateLimit: 'share.write',
  schema: ShareIdSchema,
  handler: ({ ctx, input }) => shareService.removeViewer(ctx, input.shareId),
  audit: ({ output }) => ({ action: 'share.remove', resourceType: 'account', resourceId: output.accountId, metadata: { shareId: output.shareId } }),
});

// ── Viewer ──

export const previewShareInvite = defineRoute({
  name: 'share.preview',
  permission: 'accounts.read',
  rateLimit: 'share.accept',
  schema: InviteTokenSchema,
  handler: ({ ctx, input }) => shareService.previewInvite(ctx, input.token),
  audit: false,
});

export const acceptShareInvite = defineRoute({
  name: 'share.accept',
  permission: 'accounts.read',
  rateLimit: 'share.accept',
  schema: InviteTokenSchema,
  handler: ({ ctx, input }) => shareService.acceptInvite(ctx, input.token),
  audit: ({ output }) => ({ action: 'share.accept', resourceType: 'share', resourceId: output.shareId }),
});

export const leaveShare = defineRoute({
  name: 'share.leave',
  permission: 'accounts.read',
  rateLimit: 'share.write',
  schema: ShareIdSchema,
  handler: ({ ctx, input }) => shareService.leave(ctx, input.shareId),
  audit: ({ output }) => ({ action: 'share.leave', resourceType: 'share', resourceId: output.shareId }),
});

export const sharedAccounts = defineRoute({
  name: 'share.accounts',
  permission: 'accounts.read',
  rateLimit: 'share.read',
  schema: SharedAccountsSchema,
  handler: ({ ctx, input }) => shareService.sharedAccounts(ctx, input.localMonth),
  audit: false,
});

export const sharedMonth = defineRoute({
  name: 'share.month',
  permission: 'accounts.read',
  rateLimit: 'share.read',
  schema: SharedMonthSchema,
  handler: ({ ctx, input }) => shareService.sharedMonth(ctx, input),
  audit: false,
});
