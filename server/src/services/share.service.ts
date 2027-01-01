import { createHash, randomBytes } from 'node:crypto';
import type { AuthContext } from '@/utils/auth-context';
import { env } from '@/config/env';
import { ConflictError, NotFoundError, ValidationError } from '@/utils/app-error';
import { fromUnits, toUnits } from '@/utils/money';
import { fxService, type MoneyConverter } from '@/services/fx.service';
import { shareRepository } from '@/repositories/share.prisma';
import type { ShareRepository, SharedAccountRecord, ShareTypeTotal } from '@/repositories/share.repository';
import {
  sharePerson,
  type CreatedShareInviteDTO,
  type InvitePreviewDTO,
  type ShareAccessDTO,
  type SharedAccountDTO,
  type SharedAccountMonthDTO,
} from '@/dto/share.dto';
import type { SharedMonthInput } from '@/schemas/share.schema';

/** People (viewers plus pending invites) one account can be shared with. */
export const SHARE_LIMIT = 10;
const INVITE_TTL_MS = 7 * 24 * 60 * 60_000;
/** Transactions returned for one month of a shared account. */
const MONTH_TRANSACTION_LIMIT = 500;

const INFLOW = new Set(['INCOME', 'TRANSFER_IN']);

/** Per-currency inputs for the dashboard's "with shared" figures. */
export interface SharedDashboardTotals {
  accountCount: number;
  converter: MoneyConverter;
  /** Shared INCOME / EXPENSE per requested range (transfers excluded), in the converter's currency. */
  months: Array<{ income: bigint; expense: bigint }>;
  /** Today's balance of every shared account, converted. */
  balance: bigint;
}

/**
 * Account sharing — service layer. An owner shares one account read-only with
 * other EntraSave users through single-use invite links; viewers can read its
 * balance and transactions and leave at any time. Nothing here can change the
 * shared account or its transactions.
 */
export class ShareService {
  constructor(private readonly repo: ShareRepository) {}

  // ── Owner ──

  async access(ctx: AuthContext, accountId: string): Promise<ShareAccessDTO> {
    await this.ownedAccount(ctx, accountId);
    const { viewers, invites } = await this.repo.listAccess(ctx.userId, accountId, new Date());
    return {
      accountId,
      viewers: viewers.map((v) => ({ shareId: v.shareId, viewer: sharePerson(v.viewer), sharedAt: v.createdAt.toISOString() })),
      invites: invites.map(toInviteDTO),
      limit: SHARE_LIMIT,
    };
  }

  async viewerCounts(ctx: AuthContext): Promise<Array<{ accountId: string; viewerCount: number }>> {
    return this.repo.viewerCounts(ctx.userId);
  }

  async createInvite(ctx: AuthContext, accountId: string): Promise<CreatedShareInviteDTO> {
    const account = await this.ownedAccount(ctx, accountId);
    if (account.isArchived) {
      throw new ValidationError({ accountId: ['Unarchive this account before sharing it.'] }, 'Archived accounts can’t be shared');
    }
    const now = new Date();
    const { viewers, invites } = await this.repo.listAccess(ctx.userId, accountId, now);
    if (viewers.length + invites.length >= SHARE_LIMIT) {
      throw new ConflictError(`An account can be shared with up to ${SHARE_LIMIT} people, including pending invites.`);
    }
    const token = randomBytes(32).toString('base64url');
    const invite = await this.repo.createInvite({
      ownerId: ctx.userId,
      accountId,
      tokenHash: hashToken(token),
      expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
      now,
    });
    // The token rides in the URL fragment, so it never reaches server logs.
    return { invite: toInviteDTO(invite), url: `${env.CLIENT_URL.replace(/\/$/, '')}/share#${token}` };
  }

  async cancelInvite(ctx: AuthContext, inviteId: string): Promise<{ id: string }> {
    const removed = await this.repo.deleteInvite(ctx.userId, inviteId);
    if (removed === 0) throw new NotFoundError('Invite not found');
    return { id: inviteId };
  }

  async removeViewer(ctx: AuthContext, shareId: string): Promise<{ shareId: string; accountId: string }> {
    const accountId = await this.repo.deleteShareAsOwner(ctx.userId, shareId);
    if (!accountId) throw new NotFoundError('Share not found');
    return { shareId, accountId };
  }

  // ── Viewer ──

  async previewInvite(ctx: AuthContext, token: string): Promise<InvitePreviewDTO> {
    return (await this.inspect(ctx, token)).preview;
  }

  async acceptInvite(ctx: AuthContext, token: string): Promise<{ shareId: string }> {
    const { invite, preview } = await this.inspect(ctx, token);
    if (!invite) throw new NotFoundError('This invite link isn’t valid.');
    if (preview.status === 'joined' && preview.shareId) return { shareId: preview.shareId };
    if (preview.status !== 'valid') throw new ConflictError(inviteProblem(preview.status));
    const result = await this.repo.acceptInvite({
      inviteId: invite.id,
      accountId: invite.accountId,
      ownerId: invite.ownerId,
      viewerId: ctx.userId,
      now: new Date(),
    });
    if (!result) throw new ConflictError(inviteProblem('used'));
    return { shareId: result.shareId };
  }

  async leave(ctx: AuthContext, shareId: string): Promise<{ shareId: string }> {
    const accountId = await this.repo.deleteShareAsViewer(ctx.userId, shareId);
    if (!accountId) throw new NotFoundError('Shared account not found');
    return { shareId };
  }

  async sharedAccounts(ctx: AuthContext): Promise<SharedAccountDTO[]> {
    const now = new Date();
    const records = await this.repo.listSharedAccounts(ctx.userId, monthStart(now), monthEnd(now));
    const converter = await fxService.tryConverter(ctx.baseCurrency, records.map((r) => r.currency));
    return records.map((record) => toSharedAccountDTO(record, ctx.baseCurrency, converter));
  }

  async sharedMonth(ctx: AuthContext, input: SharedMonthInput): Promise<SharedAccountMonthDTO> {
    const from = new Date(Date.UTC(input.year, input.month, 1));
    const to = new Date(Date.UTC(input.year, input.month + 1, 1));
    const record = await this.repo.sharedMonth(ctx.userId, input.shareId, from, to, MONTH_TRANSACTION_LIMIT);
    if (!record) throw new NotFoundError('Shared account not found');
    const converter = await fxService.tryConverter(ctx.baseCurrency, [record.account.currency]);
    // One account, one currency: plain per-type sums, transfers included.
    const flow = (rows: ShareTypeTotal[], inflow: boolean) =>
      rows.filter((row) => INFLOW.has(row.type) === inflow).reduce((sum, row) => sum + toUnits(row.amount), 0n);
    const start = toUnits(record.openingBalance) + flow(record.before, true) - flow(record.before, false);
    const income = flow(record.period, true);
    const expense = flow(record.period, false);
    const transactions = record.transactions.slice(0, MONTH_TRANSACTION_LIMIT);
    return {
      account: toSharedAccountDTO(record.account, ctx.baseCurrency, converter),
      year: input.year,
      month: input.month,
      startingBalance: fromUnits(start),
      income: fromUnits(income),
      expense: fromUnits(expense),
      net: fromUnits(income - expense),
      endingBalance: fromUnits(start + income - expense),
      transactions: transactions.map((t) => ({
        id: t.id,
        type: t.type,
        amount: t.amount,
        currency: t.currency,
        description: t.description,
        categoryName: t.category?.name ?? null,
        categoryColor: t.category?.color ?? null,
        occurredAt: t.occurredAt.toISOString(),
      })),
      truncated: record.transactions.length > MONTH_TRANSACTION_LIMIT,
    };
  }

  /**
   * Shared-account figures for the dashboard, converted into `target`: income
   * and expense per month (transfers excluded, as across all accounts) and
   * today's balance. Null when nothing is shared with the caller, or when the
   * rates needed to convert are unavailable (the dashboard then shows only the
   * caller's own figures).
   */
  async dashboardTotals(
    ctx: AuthContext,
    target: string,
    ranges: Array<{ start?: Date; end: Date }>,
  ): Promise<SharedDashboardTotals | null> {
    const totals = await this.repo.dashboardTotals(ctx.userId, ranges, monthEnd(new Date()));
    if (totals.accountCount === 0) return null;
    const converter = await fxService.tryConverter(target, [
      ...totals.openings.map((r) => r.currency),
      ...totals.movements.map((r) => r.currency),
      ...totals.months.flat().map((r) => r.currency),
    ]);
    if (!converter) return null;
    const sum = (rows: ShareTypeTotal[], keep: (type: string) => boolean) =>
      converter.sumUnits(rows.filter((row) => keep(row.type)));
    return {
      accountCount: totals.accountCount,
      converter,
      months: totals.months.map((rows) => ({
        income: sum(rows, (t) => t === 'INCOME'),
        expense: sum(rows, (t) => t === 'EXPENSE'),
      })),
      balance: converter.sumUnits(totals.openings)
        + sum(totals.movements, (t) => INFLOW.has(t))
        - sum(totals.movements, (t) => !INFLOW.has(t)),
    };
  }

  /** Looks the invite up by its token and works out what this caller may do with it. */
  private async inspect(ctx: AuthContext, token: string) {
    const invite = await this.repo.findInviteByTokenHash(hashToken(token));
    const none = (status: InvitePreviewDTO['status']): InvitePreviewDTO =>
      ({ status, accountName: null, currency: null, owner: null, shareId: null });
    if (!invite || invite.account.deletedAt || invite.account.isArchived) return { invite: null, preview: none('unavailable') };
    const details = { accountName: invite.account.name, currency: invite.account.currency, owner: sharePerson(invite.owner), shareId: null };
    const result = (status: InvitePreviewDTO['status'], shareId: string | null = null) =>
      ({ invite, preview: { ...details, status, shareId } satisfies InvitePreviewDTO });
    if (invite.ownerId === ctx.userId) return result('own');
    const existing = await this.repo.findShareId(ctx.userId, invite.accountId);
    if (existing) return result('joined', existing);
    // A dead link (e.g. forwarded after use) reveals nothing about the account or its owner.
    if (invite.acceptedAt) return { invite, preview: none('used') };
    if (invite.expiresAt <= new Date()) return { invite, preview: none('expired') };
    if ((await this.repo.countViewers(invite.accountId)) >= SHARE_LIMIT) return { invite, preview: none('full') };
    return result('valid');
  }

  private async ownedAccount(ctx: AuthContext, accountId: string) {
    const account = await this.repo.findOwnedAccount(ctx.userId, accountId);
    if (!account) throw new NotFoundError('Account not found');
    return account;
  }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function toInviteDTO(invite: { id: string; createdAt: Date; expiresAt: Date }) {
  return { id: invite.id, createdAt: invite.createdAt.toISOString(), expiresAt: invite.expiresAt.toISOString() };
}

function toSharedAccountDTO(record: SharedAccountRecord, baseCurrency: string, converter: MoneyConverter | null): SharedAccountDTO {
  const estimate = converter !== null && record.currency !== baseCurrency;
  return {
    shareId: record.shareId,
    name: record.name,
    type: record.type,
    currency: record.currency,
    owner: sharePerson(record.owner),
    sharedAt: record.sharedAt.toISOString(),
    currentBalance: record.currentBalance,
    incomeThisMonth: record.incomeThisMonth,
    expenseThisMonth: record.expenseThisMonth,
    netThisMonth: fromUnits(toUnits(record.incomeThisMonth) - toUnits(record.expenseThisMonth)),
    baseCurrencyBalance: estimate ? fromUnits(converter.units(record.currentBalance, record.currency)) : null,
    exchangeRate: estimate ? converter.rate(record.currency) : null,
    ratesAsOf: estimate ? converter.ratesAsOf : null,
  };
}

function inviteProblem(status: InvitePreviewDTO['status']): string {
  switch (status) {
    case 'own': return 'This is your own account.';
    case 'used': return 'This invite link has already been used. Ask for a new one.';
    case 'expired': return 'This invite link has expired. Ask for a new one.';
    case 'full': return 'This account is already shared with the maximum number of people.';
    default: return 'This invite link isn’t valid any more.';
  }
}

function monthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

function monthEnd(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

export const shareService = new ShareService(shareRepository);
