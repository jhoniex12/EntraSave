import type { SessionUser } from '@/lib/types';

/** A native-app session: a bearer token kept in the iOS Keychain / Android Keystore. */
export interface MobileSession {
  token: string;
  /** ISO time the token stops working. */
  expiresAt: string;
}

export interface MeResponse {
  authenticated: true;
  user: SessionUser;
}

export type SignInProvider = 'google' | 'facebook' | 'apple';

export const PROVIDER_LABEL: Record<SignInProvider, string> = {
  google: 'Google',
  facebook: 'Facebook',
  apple: 'Apple',
};

/** The currencies the server accepts (server/src/utils/currencies.ts). */
export const CURRENCIES: { code: string; name: string }[] = [
  { code: 'AUD', name: 'Australian Dollar' },
  { code: 'USD', name: 'US Dollar' },
  { code: 'PHP', name: 'Philippine Peso' },
  { code: 'EUR', name: 'Euro' },
  { code: 'GBP', name: 'British Pound' },
  { code: 'CAD', name: 'Canadian Dollar' },
  { code: 'JPY', name: 'Japanese Yen' },
  { code: 'SGD', name: 'Singapore Dollar' },
  { code: 'NZD', name: 'New Zealand Dollar' },
  { code: 'INR', name: 'Indian Rupee' },
];

export const ACCOUNT_TYPE_LABEL: Record<string, string> = { SAVINGS: 'Savings', CASH: 'Cash', OTHER: 'Other' };
