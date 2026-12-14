import type { Request, Response } from 'express';
import { defineRoute } from '@/utils/define-route';
import { authService } from '@/services/auth.service';
import { userService } from '@/services/user.service';
import {
  EmptyAuthSchema,
  MobileAppleSchema,
  MobileExchangeSchema,
  SignInSchema,
  SignUpSchema,
  UnlinkProviderSchema,
} from '@/schemas/auth.schema';
import { setSessionCookie, clearSessionCookie, createMobileSession } from '@/utils/session-cookie';
import { requireAuth } from '@/utils/require-auth';
import { isOAuthProviderEnabled, redeemMobileTicket } from '@/utils/oauth';
import { isAppleNativeEnabled, nativeNonce, verifyAppleIdToken } from '@/utils/apple';
import { ConflictError, ForbiddenError, ServiceUnavailableError, isAppError } from '@/utils/app-error';
import { ok, fail } from '@/utils/result';
import { env } from '@/config/env';

/**
 * Auth — controllers (docs/ARCHITECTURE.md §4, SECURITY.md §2). Credential
 * sign-in/sign-up use the explicit PUBLIC defineRoute mode with mandatory per-IP
 * rate limits; logout is a normal protected route. The session cookie is set or
 * cleared here (the only mutation site besides the OAuth callback).
 */
export const signIn = defineRoute({
  name: 'auth.signin',
  authentication: 'public',
  rateLimit: 'auth.signin',
  schema: SignInSchema,
  handler: async ({ input, res }) => {
    const session = await authService.signIn(input);
    await setSessionCookie(res, session);
    return { authenticated: true as const };
  },
  audit: false,
});

export const signUp = defineRoute({
  name: 'auth.signup',
  authentication: 'public',
  rateLimit: 'auth.signup',
  schema: SignUpSchema,
  handler: async ({ input, res }) => {
    const session = await authService.signUp(input);
    await setSessionCookie(res, session);
    return { authenticated: true as const };
  },
  audit: false,
});

export const logout = defineRoute({
  name: 'auth.logout',
  rateLimit: 'auth.logout',
  schema: EmptyAuthSchema,
  handler: async ({ ctx, res }) => {
    await authService.logout(ctx.userId);
    clearSessionCookie(res);
    return { authenticated: false as const };
  },
  audit: ({ ctx }) => ({
    action: 'auth.logout',
    resourceType: 'session',
    targetUserId: ctx.userId,
  }),
});

/**
 * Disconnect a linked OAuth provider from the current account. The service
 * refuses to remove the last remaining sign-in method, so an account can never
 * be locked out by unlinking.
 */
export const unlinkProvider = defineRoute({
  name: 'auth.unlink',
  rateLimit: 'auth.unlink',
  schema: UnlinkProviderSchema,
  handler: async ({ ctx, input }) => {
    await authService.unlinkProvider(ctx.userId, input.provider);
    return { provider: input.provider, unlinked: true as const };
  },
  audit: ({ ctx, input }) => ({
    action: 'auth.unlink',
    resourceType: 'user',
    targetUserId: ctx.userId,
    metadata: { provider: input.provider },
  }),
});

/**
 * Session bootstrap for the SPA. Returns the current identity (reloaded from
 * SQL Server by requireAuth) or 401. Never exposes credentials or tokens — only
 * display fields plus the resolved roles/permissions the UI may use to hint
 * (authorization itself is always re-checked server-side per request).
 */
export async function me(req: Request, res: Response): Promise<void> {
  try {
    const ctx = await requireAuth(req);
    const profile = await userService.getProfile(ctx);
    res.status(200).json(ok({
      authenticated: true,
      user: {
        email: ctx.email,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
        baseCurrency: ctx.baseCurrency,
        roles: ctx.roles,
        permissions: [...ctx.permissions],
        hasPassword: profile.hasPassword,
        googleLinked: profile.googleLinked,
        facebookLinked: profile.facebookLinked,
        appleLinked: profile.appleLinked,
      },
    }));
  } catch (err) {
    if (isAppError(err)) {
      res.status(err.status).json(fail({ code: err.code, message: err.message }));
      return;
    }
    res.status(401).json(fail({ code: 'UNAUTHENTICATED', message: 'Not authenticated' }));
  }
}

/**
 * Public: which OAuth providers are configured. The (unauthenticated) sign-in
 * screen needs this to enable/disable its provider buttons.
 */
export function providers(_req: Request, res: Response): void {
  res.status(200).json(ok({
    googleEnabled: isOAuthProviderEnabled('google'),
    facebookEnabled: isOAuthProviderEnabled('facebook'),
    /** Website "Continue with Apple". */
    appleEnabled: isOAuthProviderEnabled('apple'),
    /** Native Sign in with Apple in the iOS app. */
    appleNativeEnabled: isAppleNativeEnabled(),
  }));
}

// ── Native app sign-in (SECURITY.md §2) ──
// The same account rules as the website, but the session comes back in the
// body as a bearer token for the app's Keychain; no cookie is set.

export const mobileSignIn = defineRoute({
  name: 'auth.mobile.signin',
  authentication: 'public',
  rateLimit: 'auth.signin',
  schema: SignInSchema,
  handler: async ({ input }) => createMobileSession(await authService.signIn(input)),
  audit: false,
});

export const mobileSignUp = defineRoute({
  name: 'auth.mobile.signup',
  authentication: 'public',
  rateLimit: 'auth.signup',
  schema: SignUpSchema,
  handler: async ({ input }) => createMobileSession(await authService.signUp(input)),
  audit: false,
});

/** Redeem the one-time ticket a Google/Facebook/Apple flow started by the app returned. */
export const mobileExchange = defineRoute({
  name: 'auth.mobile.exchange',
  authentication: 'public',
  rateLimit: 'auth.oauth',
  schema: MobileExchangeSchema,
  handler: async ({ input }) => {
    const session = redeemMobileTicket(input.ticket, input.verifier);
    if (!session) throw new ForbiddenError('This sign-in has expired. Please try again.');
    return createMobileSession(session);
  },
  audit: false,
});

/** Native Sign in with Apple: verify Apple's identity token, then sign in or create the account. */
export const mobileApple = defineRoute({
  name: 'auth.mobile.apple',
  authentication: 'public',
  rateLimit: 'auth.oauth',
  schema: MobileAppleSchema,
  handler: async ({ input }) => {
    if (!isAppleNativeEnabled() || !env.APPLE_BUNDLE_ID) throw new ServiceUnavailableError('Sign in with Apple is not available.');
    const identity = await verifyAppleIdToken(input.identityToken, {
      audience: env.APPLE_BUNDLE_ID,
      nonce: nativeNonce(input.nonce),
    }).catch(() => {
      throw new ForbiddenError('Sign in with Apple could not be verified. Please try again.');
    });
    const name = [input.givenName, input.familyName].filter(Boolean).join(' ').trim();
    const session = await authService.signInWithOAuth({
      provider: 'apple',
      providerId: identity.sub,
      email: identity.email ?? '',
      ...(name ? { displayName: name } : {}),
    }).catch((error: unknown) => {
      // Same guidance the website gives for an email that already has an account.
      if (isAppError(error) && error.code === 'CONFLICT') {
        throw new ConflictError('An account with this email already exists. Sign in with your email and password, then connect Apple in Manage account on the website.');
      }
      throw error;
    });
    return createMobileSession(session);
  },
  audit: false,
});
