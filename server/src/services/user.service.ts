import type { AuthContext } from '@/utils/auth-context';
import { userRepository } from '@/repositories/user.prisma';
import type { UserRepository } from '@/repositories/user.repository';
import type { DeleteAccountInput, UpdateBaseCurrencyInput, UpdateProfileInput } from '@/schemas/user.schema';
import type { UserProfileDTO } from '@/dto/user.dto';
import { NotFoundError, ValidationError } from '@/utils/app-error';
import { verifyPassword } from '@/utils/password';
import { exchangeAppleCode, isAppleWebEnabled, revokeAppleToken } from '@/utils/apple';
import { recordAccountDeletion } from '@/services/audit.service';
import { env } from '@/config/env';
import { logger } from '@/utils/logger';

/**
 * Users — service layer for authenticated profile settings.
 */
export class UserService {
  constructor(private readonly repo: UserRepository) {}

  async getProfile(ctx: AuthContext): Promise<UserProfileDTO> {
    const profile = await this.repo.getProfile(ctx.userId);
    if (!profile) throw new NotFoundError('User profile not found');
    return {
      displayName: profile.displayName,
      email: profile.email,
      avatarUrl: profile.avatarUrl,
      hasPassword: Boolean(profile.passwordHash),
      googleLinked: Boolean(profile.googleId),
      facebookLinked: Boolean(profile.facebookId),
      appleLinked: Boolean(profile.appleId),
    };
  }

  /**
   * Erase the account and all of its data at once (no grace period). Every
   * session ends with it: requireAuth finds no user afterwards.
   */
  async deleteAccount(ctx: AuthContext, input: DeleteAccountInput): Promise<{ deleted: true }> {
    const profile = await this.repo.getProfile(ctx.userId);
    if (!profile) throw new NotFoundError('User profile not found');
    if (profile.passwordHash) {
      if (!input.password) throw new ValidationError({ password: ['Enter your password to delete your account'] });
      if (!(await verifyPassword(input.password, profile.passwordHash))) {
        throw new ValidationError({ password: ['That password is not correct'] });
      }
    }
    if (profile.appleId && input.appleAuthorizationCode) await revokeApple(input.appleAuthorizationCode);
    await this.repo.deleteUser(ctx.userId);
    await recordAccountDeletion(ctx);
    logger.info('account.deleted', { userId: ctx.userId });
    return { deleted: true };
  }

  async updateProfile(
    ctx: AuthContext,
    input: UpdateProfileInput,
  ): Promise<{ displayName: string }> {
    const count = await this.repo.updateDisplayName(ctx.userId, input.displayName);
    if (count === 0) throw new NotFoundError('User profile not found');
    return { displayName: input.displayName };
  }

  async updateBaseCurrency(
    ctx: AuthContext,
    input: UpdateBaseCurrencyInput,
  ): Promise<{ currency: string }> {
    await this.repo.updateBaseCurrency(ctx.userId, input.currency);
    return { currency: input.currency };
  }
}

/**
 * Apple asks apps to revoke a deleted user's tokens. The app sends a fresh
 * authorization code; it is exchanged and the refresh token revoked. Best
 * effort: deletion goes ahead whatever Apple answers.
 */
async function revokeApple(code: string): Promise<void> {
  if (!isAppleWebEnabled() || !env.APPLE_BUNDLE_ID) return;
  try {
    const { refreshToken } = await exchangeAppleCode(code, env.APPLE_BUNDLE_ID);
    const revoked = refreshToken ? await revokeAppleToken(refreshToken, env.APPLE_BUNDLE_ID, 'refresh_token') : false;
    logger.info('account.apple_revoke', { revoked });
  } catch {
    logger.warn('account.apple_revoke', { revoked: false });
  }
}

export const userService = new UserService(userRepository);
