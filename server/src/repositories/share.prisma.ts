import { Prisma } from '@prisma/client';
import { prisma } from '@/config/prisma';
import type {
  InviteLookupRecord,
  OwnedAccountRecord,
  ShareInviteRecord,
  ShareRepository,
  SharedAccountRecord,
  SharedMonthRecord,
  ShareTypeTotal,
  ShareViewerRecord,
} from '@/repositories/share.repository';
import type { CurrencyAmount } from '@/utils/money';

const BALANCE_TYPES = ['INCOME', 'EXPENSE', 'TRANSFER_IN', 'TRANSFER_OUT'];
const PERSON = { select: { displayName: true, email: true } } as const;

/**
 * Accounts the viewer can read: live (not archived, not deleted) accounts with
 * a share naming the viewer. Every viewer read goes through this filter, which
 * carries the viewer's userId into the query.
 */
function sharedWith(viewerId: string, shareId?: string): Prisma.AccountWhereInput {
  return {
    deletedAt: null,
    isArchived: false,
    userId: { not: viewerId },
    shares: { some: { viewerId, ...(shareId ? { id: shareId } : {}) } },
  };
}

/**
 * Account sharing — Prisma adapter (ARCHITECTURE.md §1, §11). The only place
 * Prisma touches AccountShare / AccountShareInvite (plus the explicit cleanup in
 * the account and user repositories). Money leaves as Decimal strings.
 */
class PrismaShareRepository implements ShareRepository {
  async findOwnedAccount(ownerId: string, accountId: string): Promise<OwnedAccountRecord | null> {
    return prisma.account.findFirst({
      where: { id: accountId, userId: ownerId, deletedAt: null },
      select: { id: true, name: true, isArchived: true },
    });
  }

  async listAccess(ownerId: string, accountId: string, now: Date) {
    const [shares, invites] = await Promise.all([
      prisma.accountShare.findMany({
        where: { ownerId, accountId },
        orderBy: { createdAt: 'asc' },
        select: { id: true, createdAt: true, viewer: PERSON },
      }),
      prisma.accountShareInvite.findMany({
        where: { ownerId, accountId, acceptedAt: null, expiresAt: { gt: now } },
        orderBy: { createdAt: 'asc' },
        select: { id: true, createdAt: true, expiresAt: true },
      }),
    ]);
    const viewers: ShareViewerRecord[] = shares.map((s) => ({ shareId: s.id, createdAt: s.createdAt, viewer: s.viewer }));
    return { viewers, invites };
  }

  async viewerCounts(ownerId: string) {
    const rows = await prisma.accountShare.groupBy({
      by: ['accountId'],
      _count: { _all: true },
      where: { ownerId, account: { userId: ownerId, deletedAt: null } },
    });
    return rows.map((row) => ({ accountId: row.accountId, viewerCount: row._count._all }));
  }

  async createInvite(data: { ownerId: string; accountId: string; tokenHash: string; expiresAt: Date; now: Date }): Promise<ShareInviteRecord> {
    return prisma.$transaction(async (tx) => {
      await tx.accountShareInvite.deleteMany({
        where: {
          ownerId: data.ownerId,
          accountId: data.accountId,
          OR: [{ acceptedAt: { not: null } }, { expiresAt: { lte: data.now } }],
        },
      });
      return tx.accountShareInvite.create({
        data: { ownerId: data.ownerId, accountId: data.accountId, tokenHash: data.tokenHash, expiresAt: data.expiresAt },
        select: { id: true, createdAt: true, expiresAt: true },
      });
    });
  }

  async deleteInvite(ownerId: string, inviteId: string): Promise<number> {
    const result = await prisma.accountShareInvite.deleteMany({ where: { id: inviteId, ownerId, acceptedAt: null } });
    return result.count;
  }

  async deleteShareAsOwner(ownerId: string, shareId: string): Promise<string | null> {
    return prisma.$transaction(async (tx) => {
      const share = await tx.accountShare.findFirst({ where: { id: shareId, ownerId }, select: { accountId: true } });
      if (!share) return null;
      await tx.accountShare.deleteMany({ where: { id: shareId, ownerId } });
      return share.accountId;
    });
  }

  async findInviteByTokenHash(tokenHash: string): Promise<InviteLookupRecord | null> {
    return prisma.accountShareInvite.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        accountId: true,
        ownerId: true,
        expiresAt: true,
        acceptedAt: true,
        account: { select: { name: true, currency: true, isArchived: true, deletedAt: true } },
        owner: PERSON,
      },
    });
  }

  async findShareId(viewerId: string, accountId: string): Promise<string | null> {
    const share = await prisma.accountShare.findFirst({ where: { viewerId, accountId }, select: { id: true } });
    return share?.id ?? null;
  }

  async countViewers(accountId: string): Promise<number> {
    return prisma.accountShare.count({ where: { accountId } });
  }

  async acceptInvite(data: { inviteId: string; accountId: string; ownerId: string; viewerId: string; now: Date }) {
    try {
      return await this.acceptInTransaction(data);
    } catch (error) {
      // Two invites to the same account accepted at once by the same viewer: the
      // loser's transaction rolled back (its invite stays unused); return the share.
      if (isUniqueConstraintError(error)) {
        const shareId = await this.findShareId(data.viewerId, data.accountId);
        if (shareId) return { shareId };
      }
      throw error;
    }
  }

  private async acceptInTransaction(data: { inviteId: string; accountId: string; ownerId: string; viewerId: string; now: Date }) {
    return prisma.$transaction(async (tx) => {
      // The conditional update makes acceptance single-use under concurrency.
      const used = await tx.accountShareInvite.updateMany({
        where: { id: data.inviteId, acceptedAt: null, expiresAt: { gt: data.now } },
        data: { acceptedAt: data.now },
      });
      if (used.count === 0) return null;
      const existing = await tx.accountShare.findFirst({
        where: { accountId: data.accountId, viewerId: data.viewerId },
        select: { id: true },
      });
      if (existing) return { shareId: existing.id };
      const share = await tx.accountShare.create({
        data: { accountId: data.accountId, ownerId: data.ownerId, viewerId: data.viewerId },
        select: { id: true },
      });
      return { shareId: share.id };
    });
  }

  async deleteShareAsViewer(viewerId: string, shareId: string): Promise<string | null> {
    return prisma.$transaction(async (tx) => {
      const share = await tx.accountShare.findFirst({ where: { id: shareId, viewerId }, select: { accountId: true } });
      if (!share) return null;
      await tx.accountShare.deleteMany({ where: { id: shareId, viewerId } });
      return share.accountId;
    });
  }

  async listSharedAccounts(viewerId: string, monthStart: Date, monthEnd: Date): Promise<SharedAccountRecord[]> {
    return this.summaries(viewerId, monthStart, monthEnd);
  }

  async sharedMonth(viewerId: string, shareId: string, from: Date, to: Date, limit: number): Promise<SharedMonthRecord | null> {
    const now = new Date();
    const thisMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const thisMonthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const [account] = await this.summaries(viewerId, thisMonthStart, thisMonthEnd, shareId);
    if (!account) return null;
    const scope = { deletedAt: null, accountId: account.accountId, account: sharedWith(viewerId, shareId) };
    const typeTotals = (occurredAt: Prisma.DateTimeFilter) =>
      prisma.transaction.groupBy({
        by: ['type', 'currency'],
        _sum: { amount: true },
        where: { ...scope, type: { in: BALANCE_TYPES }, occurredAt },
      });
    const [opening, before, period, rows] = await Promise.all([
      prisma.account.findFirst({ where: { id: account.accountId, ...sharedWith(viewerId, shareId) }, select: { balance: true } }),
      typeTotals({ lt: from }),
      typeTotals({ gte: from, lt: to }),
      prisma.transaction.findMany({
        where: { ...scope, type: { in: BALANCE_TYPES }, occurredAt: { gte: from, lt: to } },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        select: {
          id: true,
          type: true,
          amount: true,
          currency: true,
          description: true,
          occurredAt: true,
          category: { select: { name: true, color: true } },
        },
      }),
    ]);
    if (!opening) return null;
    return {
      account,
      openingBalance: opening.balance.toString(),
      before: toTypeTotals(before),
      period: toTypeTotals(period),
      transactions: rows.map((row) => ({ ...row, amount: row.amount.toString() })),
    };
  }

  async dashboardTotals(viewerId: string, ranges: Array<{ start?: Date; end: Date }>, balanceBefore: Date) {
    const account = sharedWith(viewerId);
    const typeTotals = (occurredAt: Prisma.DateTimeFilter) =>
      prisma.transaction.groupBy({
        by: ['type', 'currency'],
        _sum: { amount: true },
        where: { deletedAt: null, type: { in: BALANCE_TYPES }, occurredAt, account },
      });
    const accountCount = await prisma.account.count({ where: account });
    if (accountCount === 0) return { accountCount, months: [], openings: [], movements: [] };
    const [months, openingRows, movements] = await Promise.all([
      Promise.all(ranges.map((r) => typeTotals({ ...(r.start ? { gte: r.start } : {}), lt: r.end }))),
      prisma.account.groupBy({ by: ['currency'], _sum: { balance: true }, where: account }),
      typeTotals({ lt: balanceBefore }),
    ]);
    const openings: CurrencyAmount[] = openingRows.map((row) => ({
      currency: row.currency,
      amount: row._sum.balance?.toString() ?? '0',
    }));
    return { accountCount, months: months.map(toTypeTotals), openings, movements: toTypeTotals(movements) };
  }

  /** Shared accounts with today's balance and the given month's income/expense (transfers included, as on Accounts). */
  private async summaries(viewerId: string, monthStart: Date, monthEnd: Date, shareId?: string): Promise<SharedAccountRecord[]> {
    const accountWhere = sharedWith(viewerId, shareId);
    const shares = await prisma.accountShare.findMany({
      where: { viewerId, ...(shareId ? { id: shareId } : {}), account: accountWhere },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        createdAt: true,
        owner: PERSON,
        account: { select: { id: true, name: true, type: true, currency: true, balance: true } },
      },
    });
    if (shares.length === 0) return [];
    const accountIds = shares.map((s) => s.account.id);
    const sums = (occurredAt: Prisma.DateTimeFilter) =>
      prisma.transaction.groupBy({
        by: ['accountId', 'type'],
        _sum: { amount: true },
        where: { deletedAt: null, type: { in: BALANCE_TYPES }, occurredAt, accountId: { in: accountIds }, account: accountWhere },
      });
    const [through, inMonth] = await Promise.all([sums({ lt: monthEnd }), sums({ gte: monthStart, lt: monthEnd })]);
    const byAccount = (rows: typeof through) => {
      const map = new Map<string, { inflow: Prisma.Decimal; outflow: Prisma.Decimal }>();
      for (const row of rows) {
        const entry = map.get(row.accountId) ?? { inflow: new Prisma.Decimal(0), outflow: new Prisma.Decimal(0) };
        const amount = row._sum.amount ?? new Prisma.Decimal(0);
        if (row.type === 'INCOME' || row.type === 'TRANSFER_IN') entry.inflow = entry.inflow.plus(amount);
        else entry.outflow = entry.outflow.plus(amount);
        map.set(row.accountId, entry);
      }
      return map;
    };
    const totals = byAccount(through);
    const monthly = byAccount(inMonth);
    const zero = { inflow: new Prisma.Decimal(0), outflow: new Prisma.Decimal(0) };
    return shares.map((share) => {
      const total = totals.get(share.account.id) ?? zero;
      const month = monthly.get(share.account.id) ?? zero;
      return {
        shareId: share.id,
        accountId: share.account.id,
        name: share.account.name,
        type: share.account.type,
        currency: share.account.currency,
        owner: share.owner,
        sharedAt: share.createdAt,
        currentBalance: share.account.balance.plus(total.inflow).minus(total.outflow).toString(),
        incomeThisMonth: month.inflow.toString(),
        expenseThisMonth: month.outflow.toString(),
      };
    });
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

function toTypeTotals(rows: Array<{ type: string; currency: string; _sum: { amount: Prisma.Decimal | null } }>): ShareTypeTotal[] {
  return rows
    .filter((row): row is typeof row & { type: ShareTypeTotal['type'] } => BALANCE_TYPES.includes(row.type))
    .map((row) => ({ type: row.type, currency: row.currency, amount: row._sum.amount?.toString() ?? '0' }));
}

export const shareRepository: ShareRepository = new PrismaShareRepository();
