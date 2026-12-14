import { z } from 'zod';

const EmailSchema = z.string().trim().email().max(254).transform((value) => value.toLowerCase());

// Sign-in only bounds the length so existing accounts can always authenticate;
// the stored hash is the source of truth. Complexity is enforced at sign-up.
const PasswordSchema = z.string().min(8, 'Use at least 8 characters').max(128);

// New passwords must meet modern complexity rules: length plus character
// variety across uppercase, lowercase, digit, and special characters.
const StrongPasswordSchema = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(128)
  .regex(/[A-Z]/, 'Include at least one uppercase letter')
  .regex(/[a-z]/, 'Include at least one lowercase letter')
  .regex(/[0-9]/, 'Include at least one number')
  .regex(/[^A-Za-z0-9]/, 'Include at least one special character');

export const SignInSchema = z.object({ email: EmailSchema, password: PasswordSchema }).strict();
export type SignInInput = z.infer<typeof SignInSchema>;

export const SignUpSchema = z.object({
  email: EmailSchema,
  password: StrongPasswordSchema,
  displayName: z.string().trim().min(1).max(100).optional(),
}).strict();
export type SignUpInput = z.infer<typeof SignUpSchema>;

export const EmptyAuthSchema = z.object({}).strict();

export const OAuthProviderSchema = z.enum(['google', 'facebook', 'apple']);
export type OAuthProvider = z.infer<typeof OAuthProviderSchema>;

export const UnlinkProviderSchema = z.object({ provider: OAuthProviderSchema }).strict();
export type UnlinkProviderInput = z.infer<typeof UnlinkProviderSchema>;

// ── Native app (bearer sessions; see SECURITY.md §2) ──

/** Redeem the one-time ticket an app-started OAuth flow returned. */
export const MobileExchangeSchema = z.object({
  ticket: z.string().min(20).max(1_000),
  /** The secret whose S256 challenge started the flow (43–128 chars, RFC 7636). */
  verifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/),
}).strict();
export type MobileExchangeInput = z.infer<typeof MobileExchangeSchema>;

/** Native Sign in with Apple result from ASAuthorizationController. */
export const MobileAppleSchema = z.object({
  identityToken: z.string().min(20).max(8_000),
  /** The raw nonce; Apple saw its SHA-256. */
  nonce: z.string().min(16).max(128),
  /** Apple shares the name only on the first authorization, and only to the app. */
  givenName: z.string().trim().max(50).optional(),
  familyName: z.string().trim().max(50).optional(),
}).strict();
export type MobileAppleInput = z.infer<typeof MobileAppleSchema>;
