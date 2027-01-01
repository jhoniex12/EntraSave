import { prisma } from '@/config/prisma';
import type { UserRepository } from '@/repositories/user.repository';

class PrismaUserRepository implements UserRepository {
  async getProfile(userId: string) {
    return prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: {
        displayName: true,
        email: true,
        avatarUrl: true,
        passwordHash: true,
        googleId: true,
        facebookId: true,
        appleId: true,
      },
    });
  }

  async updateDisplayName(userId: string, displayName: string): Promise<number> {
    const result = await prisma.user.updateMany({
      where: { id: userId, deletedAt: null },
      data: { displayName },
    });
    return result.count;
  }

  async updateBaseCurrency(userId: string, currency: string): Promise<void> {
    await prisma.user.update({
      where: { id: userId },
      data: { baseCurrency: currency },
    });
  }

  async deleteUser(userId: string): Promise<void> {
    // Children first, in dependency order: several relations are NoAction
    // (SQL Server allows one cascade path), so nothing is left to the cascade.
    await prisma.$transaction(async (tx) => {
      const where = { userId };
      // Shares end with either side: as owner (their accounts) or as viewer.
      await tx.accountShare.deleteMany({ where: { OR: [{ ownerId: userId }, { viewerId: userId }] } });
      await tx.accountShareInvite.deleteMany({ where: { ownerId: userId } });
      await tx.calendarNoteDone.deleteMany({ where });
      await tx.calendarNote.deleteMany({ where });
      await tx.vaultItem.deleteMany({ where });
      await tx.vaultKey.deleteMany({ where });
      await tx.budget.deleteMany({ where });
      await tx.monthlyBalance.deleteMany({ where });
      await tx.transaction.deleteMany({ where });
      await tx.account.deleteMany({ where });
      await tx.category.deleteMany({ where });
      await tx.userRole.deleteMany({ where });
      await tx.auditLog.updateMany({ where: { actorUserId: userId }, data: { actorUserId: null } });
      await tx.user.delete({ where: { id: userId } });
    }, { timeout: 60_000 });
  }
}

export const userRepository: UserRepository = new PrismaUserRepository();
