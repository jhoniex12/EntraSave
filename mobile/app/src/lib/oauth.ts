import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { API_BASE, OAUTH_RETURN_URL } from '@/lib/config';
import { PROVIDER_LABEL, type SignInProvider } from '@/lib/app-types';

/**
 * Google, Facebook (and Apple on Android) in the system's secure browser sheet.
 * The flow carries an S256 challenge; the server answers
 * `entrasave://oauth?ticket=...`, and only this app — holding the verifier —
 * can redeem the ticket (POST /auth/mobile/exchange).
 */
export async function startWebSignIn(provider: SignInProvider): Promise<{ ticket: string; verifier: string } | null> {
  const verifier = base64Url(Crypto.getRandomBytes(48));
  const challenge = base64ToUrl(
    await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }),
  );
  const result = await WebBrowser.openAuthSessionAsync(
    `${API_BASE}/auth/oauth/${provider}?mobile=${encodeURIComponent(challenge)}`,
    OAUTH_RETURN_URL,
  );
  if (result.type !== 'success') return null; // cancelled or dismissed

  const params = queryParams(result.url);
  const ticket = params.get('ticket');
  if (ticket) return { ticket, verifier };
  throw new Error(signInErrorMessage(params.get('error') ?? null, provider));
}

/** Query parameters of a return URL (React Native's URL class is not relied on). */
function queryParams(url: string): Map<string, string> {
  const query = url.split('?')[1]?.split('#')[0] ?? '';
  const params = new Map<string, string>();
  for (const pair of query.split('&')) {
    const [key, value = ''] = pair.split('=');
    if (key) params.set(decodeURIComponent(key), decodeURIComponent(value.replace(/\+/g, ' ')));
  }
  return params;
}

export function signInErrorMessage(code: string | null, provider: SignInProvider): string {
  const label = PROVIDER_LABEL[provider];
  switch (code) {
    case 'account_exists':
      return `An account with this email already exists. Sign in with your email and password, then connect ${label} in Manage account on the website.`;
    case 'no_email':
      return `${label} didn’t share an email address. Allow EntraSave to see your email and try again.`;
    case 'account_inactive':
      return 'This account is not active.';
    case 'provider_unavailable':
      return `${label} sign-in isn’t available right now.`;
    case 'rate_limited':
      return 'Too many sign-in attempts. Please wait a few minutes and try again.';
    default:
      return `${label} sign-in didn’t finish. Please try again.`;
  }
}

/** A random nonce and its hex SHA-256 (what Sign in with Apple is given). */
export async function appleNonce(): Promise<{ raw: string; hashed: string }> {
  const raw = base64Url(Crypto.getRandomBytes(32));
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
  return { raw, hashed };
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return base64ToUrl(btoa(binary));
}

function base64ToUrl(value: string): string {
  return value.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
