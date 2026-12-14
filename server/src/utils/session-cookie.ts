import type { Request, Response } from 'express';
import { env, isProd } from '@/config/env';
import {
  createSessionToken,
  sessionKind,
  sessionTtlSeconds,
  verifySessionToken,
  SESSION_COOKIE_NAME,
  type SessionClaims,
} from '@/utils/jwt';

/**
 * Session cookie I/O (docs/ARCHITECTURE.md §4, SECURITY.md §2).
 *
 * The single place the `entrasave_session` cookie is written, cleared, or read.
 * Production cookies are `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, and
 * bounded by the configured TTL.
 */
export async function setSessionCookie(
  res: Response,
  input: { userId: string; sessionVersion: number },
): Promise<void> {
  const token = await createSessionToken(input);
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: env.SESSION_TTL_SECONDS * 1000, // express expects milliseconds
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
  });
}

export async function readSessionCookie(req: Request): Promise<SessionClaims | null> {
  const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const claims = token ? await verifySessionToken(token) : null;
  return claims && sessionKind(claims) === 'web' ? claims : null;
}

/** A native-app session handed to the app in a response body (never a cookie). */
export interface MobileSessionDTO {
  token: string;
  /** ISO time the token stops working; the app signs in again after it. */
  expiresAt: string;
}

export async function createMobileSession(input: { userId: string; sessionVersion: number }): Promise<MobileSessionDTO> {
  const token = await createSessionToken(input, 'mobile');
  return { token, expiresAt: new Date(Date.now() + sessionTtlSeconds('mobile') * 1000).toISOString() };
}

/** The `Authorization: Bearer` token of a native-app request, if any. */
export function bearerToken(req: Request): string | null {
  const header = req.get('authorization');
  const match = header ? /^Bearer ([A-Za-z0-9_.-]{20,4096})$/.exec(header) : null;
  return match?.[1] ?? null;
}

/**
 * The caller's session: the website's HttpOnly cookie, or a native app's bearer
 * token. Each kind is accepted only through its own channel.
 */
export async function readSession(req: Request): Promise<SessionClaims | null> {
  const fromCookie = await readSessionCookie(req);
  if (fromCookie) return fromCookie;
  const token = bearerToken(req);
  const claims = token ? await verifySessionToken(token) : null;
  return claims && sessionKind(claims) === 'mobile' ? claims : null;
}
