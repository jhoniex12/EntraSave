import { createHash, createPublicKey, createPrivateKey, sign, verify, type KeyObject } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { env } from '@/config/env';

/**
 * Sign in with Apple (docs/ARCHITECTURE.md §4, SECURITY.md §2).
 *
 * - Identity tokens (RS256 JWTs) are verified against Apple's published keys:
 *   signature, issuer, audience (the app's bundle ID or the website's Services
 *   ID), expiry and nonce.
 * - The token endpoint needs a client secret: a short-lived ES256 JWT signed
 *   with the team's Sign in with Apple key (.p8, read from a file path).
 * - Tokens are revoked when an account is deleted, as Apple requires.
 *
 * Nothing here logs tokens, codes or email addresses.
 */
const APPLE_ISSUER = 'https://appleid.apple.com';
const KEYS_URL = 'https://appleid.apple.com/auth/keys';
const TOKEN_URL = 'https://appleid.apple.com/auth/token';
const REVOKE_URL = 'https://appleid.apple.com/auth/revoke';
const KEYS_TTL_MS = 60 * 60 * 1000;

export interface AppleIdentity {
  /** Apple's stable user id for this team. */
  sub: string;
  /** Present on first sign-in and whenever Apple shares it; may be a private relay address. */
  email: string | null;
}

/** The iOS app can use Sign in with Apple (identity tokens only need Apple's public keys). */
export function isAppleNativeEnabled(): boolean {
  return Boolean(env.APPLE_BUNDLE_ID);
}

/** The website flow and token revocation need the Services ID and the signing key. */
export function isAppleWebEnabled(): boolean {
  return Boolean(env.APPLE_SERVICES_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY_FILE);
}

const JwtHeaderSchema = z.object({ alg: z.literal('RS256'), kid: z.string().min(1) }).passthrough();
const ClaimsSchema = z.object({
  iss: z.literal(APPLE_ISSUER),
  aud: z.string().min(1),
  exp: z.number().int(),
  iat: z.number().int(),
  sub: z.string().min(1).max(255),
  nonce: z.string().optional(),
  email: z.string().email().max(254).optional(),
  email_verified: z.union([z.boolean(), z.enum(['true', 'false'])]).optional(),
}).passthrough();

/**
 * Verify an Apple identity token. `nonce` is the exact value the client sent to
 * Apple (the website sends it raw; the iOS app sends the SHA-256 of its raw nonce,
 * see `nativeNonce`).
 */
export async function verifyAppleIdToken(
  idToken: string,
  expected: { audience: string; nonce: string },
): Promise<AppleIdentity> {
  const [headerPart, payloadPart, signaturePart, ...rest] = idToken.split('.');
  if (!headerPart || !payloadPart || !signaturePart || rest.length) throw new Error('Malformed Apple identity token');
  const header = JwtHeaderSchema.parse(JSON.parse(Buffer.from(headerPart, 'base64url').toString('utf8')));
  const key = await appleKey(header.kid);
  const valid = verify(
    'sha256',
    Buffer.from(`${headerPart}.${payloadPart}`),
    key,
    Buffer.from(signaturePart, 'base64url'),
  );
  if (!valid) throw new Error('Apple identity token signature is invalid');

  const claims = ClaimsSchema.parse(JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8')));
  const now = Math.floor(Date.now() / 1000);
  if (claims.aud !== expected.audience || claims.exp <= now || claims.iat > now + 60 || claims.nonce !== expected.nonce) {
    throw new Error('Apple identity token claims are invalid');
  }
  const verified = claims.email_verified === true || claims.email_verified === 'true';
  return { sub: claims.sub, email: claims.email && verified ? claims.email.toLowerCase() : null };
}

/** The nonce the iOS app gives Apple: hex SHA-256 of the raw nonce it sends us. */
export function nativeNonce(rawNonce: string): string {
  return createHash('sha256').update(rawNonce).digest('hex');
}

/** Exchange an authorization code; returns the identity token and refresh token. */
export async function exchangeAppleCode(
  code: string,
  clientId: string,
  redirectUri?: string,
): Promise<{ idToken: string; refreshToken: string | null }> {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret(clientId),
      code,
      grant_type: 'authorization_code',
      ...(redirectUri ? { redirect_uri: redirectUri } : {}),
    }),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Apple token exchange failed');
  const body = z.object({ id_token: z.string().min(1), refresh_token: z.string().min(1).optional() })
    .passthrough().parse(await response.json());
  return { idToken: body.id_token, refreshToken: body.refresh_token ?? null };
}

/**
 * Revoke a user's Apple tokens (account deletion). Best effort: the account is
 * deleted whether or not Apple answers, and the caller logs only the outcome.
 */
export async function revokeAppleToken(token: string, clientId: string, hint: 'refresh_token' | 'access_token'): Promise<boolean> {
  const response = await fetch(REVOKE_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret(clientId),
      token,
      token_type_hint: hint,
    }),
    cache: 'no-store',
  });
  return response.ok;
}

/** ES256 client secret for Apple's token endpoints (valid for five minutes). */
function clientSecret(clientId: string): string {
  if (!env.APPLE_TEAM_ID || !env.APPLE_KEY_ID || !env.APPLE_PRIVATE_KEY_FILE) {
    throw new Error('Sign in with Apple key is not configured');
  }
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'ES256', kid: env.APPLE_KEY_ID })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    iss: env.APPLE_TEAM_ID,
    iat: now,
    exp: now + 300,
    aud: APPLE_ISSUER,
    sub: clientId,
  })).toString('base64url');
  const signature = sign('sha256', Buffer.from(`${header}.${payload}`), {
    key: signingKey(),
    dsaEncoding: 'ieee-p1363',
  }).toString('base64url');
  return `${header}.${payload}.${signature}`;
}

let cachedSigningKey: KeyObject | null = null;
function signingKey(): KeyObject {
  cachedSigningKey ??= createPrivateKey(readFileSync(env.APPLE_PRIVATE_KEY_FILE as string, 'utf8'));
  return cachedSigningKey;
}

let keyCache: { at: number; keys: Map<string, KeyObject> } | null = null;

async function appleKey(kid: string): Promise<KeyObject> {
  const fresh = keyCache && Date.now() - keyCache.at < KEYS_TTL_MS;
  // Apple rotates keys; an unknown kid triggers one refetch.
  if (!fresh || !keyCache?.keys.has(kid)) keyCache = { at: Date.now(), keys: await fetchKeys() };
  const key = keyCache.keys.get(kid);
  if (!key) throw new Error('Unknown Apple signing key');
  return key;
}

async function fetchKeys(): Promise<Map<string, KeyObject>> {
  const response = await fetch(KEYS_URL, { cache: 'no-store' });
  if (!response.ok) throw new Error('Apple keys unavailable');
  const body = z.object({
    keys: z.array(z.object({ kty: z.literal('RSA'), kid: z.string(), n: z.string(), e: z.string() }).passthrough()),
  }).parse(await response.json());
  return new Map(body.keys.map((jwk) => [jwk.kid, createPublicKey({ key: { kty: 'RSA', n: jwk.n, e: jwk.e }, format: 'jwk' })]));
}
