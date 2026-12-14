import type { NextFunction, Request, Response } from 'express';
import { env } from '@/config/env';
import { logger } from '@/utils/logger';

/**
 * Explicit CSRF defense for the cookie-based session (SECURITY.md §Cross-origin).
 *
 * The session lives in a `SameSite=Lax` cookie, which already blocks most
 * cross-site sends. This is the deliberate, defense-in-depth companion OWASP
 * recommends: every state-changing request must originate from the single
 * allowlisted client origin — the same origin CORS trusts. The browser always
 * sends `Origin` on non-GET/HEAD requests (same- or cross-origin), so a missing
 * or foreign origin on an unsafe method is rejected before auth, body parsing,
 * or any handler runs.
 *
 * Safe methods (GET/HEAD/OPTIONS) pass through: by contract they must not mutate
 * state, and the OAuth start/callback GETs are protected by signed state + PKCE
 * instead. CORS controls whether JS may *read* a response; it does not stop the
 * request from being processed — that is precisely what this guard adds.
 */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const ALLOWED_ORIGIN = new URL(env.CLIENT_URL).origin;

/**
 * Native-app sign-in endpoints. They neither read nor set cookies (the session
 * comes back in the body as a bearer token), so a cross-site page gains nothing
 * by calling them, and CORS stops it reading the answer.
 */
const NATIVE_AUTH_PATHS = new Set([
  '/api/auth/mobile/signin',
  '/api/auth/mobile/signup',
  '/api/auth/mobile/exchange',
  '/api/auth/mobile/apple',
]);

/**
 * Apple's website sign-in answers with a cross-site form POST. That handler only
 * re-issues the answer as a same-site GET redirect; the GET callback does the
 * work under the usual signed-state checks.
 */
const APPLE_FORM_POST_PATH = '/api/auth/oauth/apple/callback';

export function csrfGuard(req: Request, res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  // A native app authenticates with a bearer token, which a browser never
  // attaches on its own (CORS blocks custom Authorization headers cross-site),
  // so a request carrying one and no session cookie is not a forgery risk.
  if (hasBearer(req) && !hasSessionCookie(req)) {
    next();
    return;
  }
  if (NATIVE_AUTH_PATHS.has(req.path) || (req.path === APPLE_FORM_POST_PATH && req.method === 'POST')) {
    next();
    return;
  }

  if (requestOrigin(req) === ALLOWED_ORIGIN) {
    next();
    return;
  }

  logger.warn('csrf.blocked', { requestId: req.requestId, method: req.method, path: req.path });
  res.status(403).json({
    ok: false,
    error: { code: 'FORBIDDEN', message: 'Cross-site request blocked.', requestId: req.requestId },
  });
}

function hasBearer(req: Request): boolean {
  return /^Bearer \S+$/.test(req.get('authorization') ?? '');
}

/** Runs before cookie parsing, so the raw header is checked. */
function hasSessionCookie(req: Request): boolean {
  return /(?:^|;\s*)entrasave_session=/.test(req.get('cookie') ?? '');
}

/** The request's initiating origin: the `Origin` header, or the `Referer`'s origin. */
function requestOrigin(req: Request): string | null {
  const origin = req.get('origin');
  if (origin) {
    try {
      return new URL(origin).origin;
    } catch {
      return null;
    }
  }
  const referer = req.get('referer');
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}
