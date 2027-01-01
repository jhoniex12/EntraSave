import type { CurrencyAmount } from '@/utils/money';

/**
 * Account sharing — repository INTERFACE (ARCHITECTURE.md §1 seam). A share
 * grants one user read-only access to one account another user owns.
 *
 * Scoping (SECURITY.md, "Shared accounts"): owner operations are scoped by the
 * owner's `userId`; viewer reads are scoped by the viewer's `userId` THROUGH an
 * existing share (`account.shares.some.viewerId`), so a viewer can never reach
 * an account that was not shared with them. The invite lookup by token hash is
 * the one unscoped read: the token is the secret that proves the invitation.
 */

/** A balance-moving transaction total in one currency. */
export interface ShareTypeTotal extends CurrencyAmount {
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER_IN' | 'TRANSFER_OUT';
}

export interface SharePerson {
  displayName: string | null;
  email: string;
}

export interface OwnedAccountRecord {
  id: string;
  name: string;
  isArchived: boolean;
}

export interface ShareViewerRecord {
  shareId: string;
  createdAt: Date;
  viewer: SharePerson;
}

export interface ShareInviteRecord {
  id: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface InviteLookupRecord {
  id: string;
  accountId: string;
  ownerId: string;
  expiresAt: Date;
  acceptedAt: Date | null;
  account: { name: string; currency: string; isArchived: boolean; deletedAt: Date | null };
  owner: SharePerson;
}

/** A shared account as its viewer sees it, with the owner's name and today's figures. */
export interface SharedAccountRecord {
  shareId: string;
  accountId: string;
  name: string;
  type: string;
  currency: string;
  owner: SharePerson;
  sharedAt: Date;
  currentBalance: string;
  incomeThisMonth: string;
  expenseThisMonth: string;
}

export interface SharedTransactionRecord {
  id: string;
  type: string;
  amount: string;
  currency: string;
  description: string | null;
  occurredAt: Date;
  category: { name: string; color: string | null } | null;
}

export interface SharedMonthRecord {
  account: SharedAccountRecord;
  /** The account's opening balance (Decimal string). */
  openingBalance: string;
  /** Totals dated before the month. */
  before: ShareTypeTotal[];
  /** Totals dated within the month. */
  period: ShareTypeTotal[];
  /** The month's transactions, newest first, at most `limit` + 1. */
  transactions: SharedTransactionRecord[];
}

export interface ShareRepository {
  // ── Owner side (scoped by ownerId) ──
  findOwnedAccount(ownerId: string, accountId: string): Promise<OwnedAccountRecord | null>;
  /** Viewers and still-valid invites on one owned account. */
  listAccess(ownerId: string, accountId: string, now: Date): Promise<{ viewers: ShareViewerRecord[]; invites: ShareInviteRecord[] }>;
  /** Per owned account, how many people it is shared with (accounts with none are omitted). */
  viewerCounts(ownerId: string): Promise<Array<{ accountId: string; viewerCount: number }>>;
  /** Removes the owner's expired or used invites for the account, then creates a new one. */
  createInvite(data: { ownerId: string; accountId: string; tokenHash: string; expiresAt: Date; now: Date }): Promise<ShareInviteRecord>;
  /** Deletes a pending invite; returns the number removed (0 when not the owner's). */
  deleteInvite(ownerId: string, inviteId: string): Promise<number>;
  /** Deletes a share on one of the owner's accounts; returns its accountId, or null. */
  deleteShareAsOwner(ownerId: string, shareId: string): Promise<string | null>;

  // ── Invite acceptance ──
  findInviteByTokenHash(tokenHash: string): Promise<InviteLookupRecord | null>;
  /** The viewer's existing share on the account, if any. */
  findShareId(viewerId: string, accountId: string): Promise<string | null>;
  countViewers(accountId: string): Promise<number>;
  /**
   * Marks the invite used and creates the share in one transaction. Returns
   * null when the invite was already used (a concurrent accept won).
   */
  acceptInvite(data: { inviteId: string; accountId: string; ownerId: string; viewerId: string; now: Date }): Promise<{ shareId: string } | null>;

  // ── Viewer side (scoped by viewerId through the share) ──
  /** Deletes the viewer's own share; returns its accountId, or null. */
  deleteShareAsViewer(viewerId: string, shareId: string): Promise<string | null>;
  listSharedAccounts(viewerId: string, monthStart: Date, monthEnd: Date): Promise<SharedAccountRecord[]>;
  /** One period of a shared account; `today` is the current month, for the account's own summary. */
  sharedMonth(
    viewerId: string,
    shareId: string,
    period: { start: Date; end: Date },
    today: { start: Date; end: Date },
    limit: number,
  ): Promise<SharedMonthRecord | null>;
  /**
   * Inputs for the dashboard's "with shared" figures across every account shared
   * with the viewer. A range without `start` covers everything before its `end`.
   */
  dashboardTotals(
    viewerId: string,
    ranges: Array<{ start?: Date; end: Date }>,
    balanceBefore: Date,
  ): Promise<{ accountCount: number; months: ShareTypeTotal[][]; openings: CurrencyAmount[]; movements: ShareTypeTotal[] }>;
}
