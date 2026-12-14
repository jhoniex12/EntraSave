import type { Request, Response } from 'express';
import { OAuthProviderSchema, type OAuthProvider } from '@/schemas/auth.schema';
import { authService } from '@/services/auth.service';
import {
  createMobileTicket,
  createOAuthAuthorization,
  exchangeAndVerifyOAuthCode,
  isOAuthProviderEnabled,
  MobileChallengeSchema,
  MOBILE_RETURN_URL,
  oauthFlowCookieName,
  verifyOAuthFlow,
} from '@/utils/oauth';
import { setSessionCookie } from '@/utils/session-cookie';
import { requireAuth } from '@/utils/require-auth';
import { enforceRateLimit } from '@/utils/ratelimit';
import { clientIp } from '@/utils/request-context';
import { isAppError } from '@/utils/app-error';
import { logger } from '@/utils/logger';
import { env, isProd } from '@/config/env';

/**
 * OAuth — external protocol boundary (docs/ARCHITECTURE.md §4, SECURITY.md §2).
 *
 * These handlers orchestrate protocol I/O only — parse provider/callback,
 * enforce the IP rate limit, delegate verification + the account decision to the
 * OAuth helper and AuthService, set/clear the signed flow cookie, and redirect.
 * Account creation/linking decisions stay in AuthService. Post-auth redirects
 * target the React client origin (CLIENT_URL) and only accept local return paths.
 *
 * Native app: `?mobile=<S256 challenge>` on the start URL runs the same flow in
 * the app's ASWebAuthenticationSession; the callback then redirects to
 * `entrasave://oauth` with a one-time ticket (or an error) instead of setting a
 * cookie. Only the app holding the challenge's secret can redeem the ticket.
 */
const FLOW_COOKIE_MAX_AGE_MS = 600 * 1000;

export async function startOAuth(req: Request, res: Response): Promise<void> {
  const mobileParam = req.query.mobile;
  const mobile = mobileParam === undefined ? null : MobileChallengeSchema.safeParse(mobileParam);
  if (mobile && !mobile.success) {
    redirectToApp(res, 'oauth_failed');
    return;
  }
  const fail = (error: string) => (mobile ? redirectToApp(res, error) : redirectToClient(res, `/sign-in?error=${error}`));

  const parsed = OAuthProviderSchema.safeParse(req.params.provider);
  if (!parsed.success || !isOAuthProviderEnabled(parsed.data)) {
    fail('provider_unavailable');
    return;
  }

  try {
    await enforceRateLimit('auth.oauth', clientIp(req) ?? 'unknown');
  } catch {
    fail('rate_limited');
    return;
  }

  const returnTo = typeof req.query.returnTo === 'string' ? req.query.returnTo : '/dashboard';
  const { authorizationUrl, flowCookie } = createOAuthAuthorization(
    parsed.data,
    returnTo,
    mobile?.success ? { mobileChallenge: mobile.data } : undefined,
  );
  setFlowCookie(res, parsed.data, flowCookie, FLOW_COOKIE_MAX_AGE_MS);
  res.redirect(authorizationUrl);
}

/**
 * Authenticated "connect this provider to my account" start. Unlike `startOAuth`
 * (which signs in / creates a user), this embeds the current user's id in the
 * signed flow cookie so the callback links instead of authenticating. Always
 * returns the user to /manage-account.
 */
export async function startOAuthLink(req: Request, res: Response): Promise<void> {
  const parsed = OAuthProviderSchema.safeParse(req.params.provider);
  if (!parsed.success || !isOAuthProviderEnabled(parsed.data)) {
    redirectToClient(res, '/manage-account?error=provider_unavailable');
    return;
  }

  let userId: string;
  try {
    ({ userId } = await requireAuth(req));
  } catch {
    redirectToClient(res, '/sign-in?error=oauth_failed');
    return;
  }

  try {
    await enforceRateLimit('auth.oauth', userId);
  } catch {
    redirectToClient(res, '/manage-account?error=rate_limited');
    return;
  }

  const { authorizationUrl, flowCookie } = createOAuthAuthorization(parsed.data, '/manage-account', {
    linkUserId: userId,
  });
  setFlowCookie(res, parsed.data, flowCookie, FLOW_COOKIE_MAX_AGE_MS);
  res.redirect(authorizationUrl);
}

export async function oauthCallback(req: Request, res: Response): Promise<void> {
  const parsed = OAuthProviderSchema.safeParse(req.params.provider);
  if (!parsed.success) {
    redirectToClient(res, '/sign-in?error=oauth_failed');
    return;
  }
  const provider = parsed.data;

  const state = typeof req.query.state === 'string' ? req.query.state : null;
  const code = typeof req.query.code === 'string' ? req.query.code : null;
  const flow = verifyOAuthFlow(provider, req.cookies?.[oauthFlowCookieName(provider)], state);

  if (!flow || !code || 'error' in req.query) {
    clearFlowCookie(res, provider);
    redirectToClient(res, '/sign-in?error=oauth_failed');
    return;
  }

  try {
    const identity = await exchangeAndVerifyOAuthCode(flow, code);

    // Link flow: attach the verified identity to the user who started it. The
    // signed cookie names that user; we still re-check it against the live
    // session so a changed/foreign session cannot complete someone else's link.
    if (flow.link) {
      const ctx = await requireAuth(req).catch(() => null);
      if (!ctx || ctx.userId !== flow.link) {
        clearFlowCookie(res, provider);
        redirectToClient(res, '/sign-in?error=oauth_failed');
        return;
      }
      await authService.linkOAuthIdentity(ctx.userId, identity);
      clearFlowCookie(res, provider);
      redirectToClient(res, appendQuery(flow.returnTo, `linked=${provider}`));
      return;
    }

    const session = await authService.signInWithOAuth(identity);
    clearFlowCookie(res, provider);
    if (flow.mobile) {
      redirectToApp(res, null, createMobileTicket({ ...session, challenge: flow.mobile }));
      return;
    }
    await setSessionCookie(res, session);
    redirectToClient(res, flow.returnTo);
  } catch (error) {
    logger.warn('auth.oauth.failed', {
      provider,
      error: error instanceof Error ? error.message : 'unknown',
    });
    clearFlowCookie(res, provider);
    const isConflict = isAppError(error) && error.code === 'CONFLICT';
    if (flow.mobile) {
      redirectToApp(res, isConflict ? 'account_exists' : appErrorCode(error) === 'VALIDATION' ? 'no_email'
        : appErrorCode(error) === 'FORBIDDEN' ? 'account_inactive' : 'oauth_failed');
    } else if (flow.link) {
      redirectToClient(res, `/manage-account?error=${isConflict ? 'link_conflict' : 'link_failed'}`);
    } else {
      // A CONFLICT here means the email already belongs to an existing account
      // (e.g. registered with a password). Tell the user how to recover instead
      // of a generic failure.
      redirectToClient(res, `/sign-in?error=${isConflict ? 'account_exists' : 'oauth_failed'}`);
    }
  }
}

/**
 * Apple's website flow answers with a cross-site form POST (response_mode
 * form_post), which carries no SameSite=Lax cookies. Re-issue the answer as a
 * top-level GET to the same callback, where the flow cookie (and, for links,
 * the session) is present and `oauthCallback` runs its usual checks. Only the
 * protocol fields are passed on; nothing else from the body is trusted.
 */
export function appleFormPost(req: Request, res: Response): void {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const query = new URLSearchParams();
  for (const field of ['state', 'code', 'error'] as const) {
    const value = body[field];
    if (typeof value === 'string' && value.length <= 2_048) query.set(field, value);
  }
  res.redirect(303, `/api/auth/oauth/apple/callback?${query.toString()}`);
}

function appErrorCode(error: unknown): string | null {
  return isAppError(error) ? error.code : null;
}

/** Back to the native app's ASWebAuthenticationSession with a ticket or an error code. */
function redirectToApp(res: Response, error: string | null, ticket?: string): void {
  const query = new URLSearchParams(ticket ? { ticket } : { error: error ?? 'oauth_failed' });
  res.redirect(`${MOBILE_RETURN_URL}?${query.toString()}`);
}

/** Append a query string to a local path, respecting any existing `?`. */
function appendQuery(path: string, query: string): string {
  return `${path}${path.includes('?') ? '&' : '?'}${query}`;
}

function setFlowCookie(res: Response, provider: OAuthProvider, value: string, maxAge: number): void {
  res.cookie(oauthFlowCookieName(provider), value, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: `/api/auth/oauth/${provider}/callback`,
    maxAge,
  });
}

function clearFlowCookie(res: Response, provider: OAuthProvider): void {
  res.clearCookie(oauthFlowCookieName(provider), {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: `/api/auth/oauth/${provider}/callback`,
  });
}

/** Redirect to a LOCAL path on the React client origin only (never an open redirect). */
function redirectToClient(res: Response, localPath: string): void {
  const safe = localPath.startsWith('/') && !localPath.startsWith('//') ? localPath : '/dashboard';
  res.redirect(`${env.CLIENT_URL}${safe}`);
}
