/**
 * Client-side mirror of the API DTO contracts. These intentionally duplicate the
 * server's `*.dto.ts` shapes (the two apps are separate packages — see
 * CODING_STANDARDS.md §3). Money is always a string; dates are ISO strings.
 */

export type ActionError = {
  code: string;
  message: string;
  fieldErrors?: Record<string, string[]>;
  requestId?: string;
  retryAfter?: number;
};

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ActionError };

export interface SessionUser {
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
  baseCurrency: string;
  roles: string[];
  permissions: string[];
  hasPassword: boolean;
  googleLinked: boolean;
  facebookLinked: boolean;
  appleLinked: boolean;
}

/** Which sign-in providers the server has configured. */
export interface AuthProvidersDTO {
  googleEnabled: boolean;
  facebookEnabled: boolean;
  /** Website "Continue with Apple". */
  appleEnabled: boolean;
  /** Sign in with Apple in the iOS app. */
  appleNativeEnabled: boolean;
}

export type OAuthProvider = 'google' | 'facebook' | 'apple';

export interface AccountDTO {
  id: string;
  name: string;
  type: string;
  currency: string;
  balance: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Today's balance in each currency held, in that currency (never converted),
 * across all accounts including archived ones. Base currency first.
 */
export interface AccountBalancesDTO {
  baseCurrency: string;
  balances: Array<{ currency: string; amount: string }>;
}

export interface AccountSummaryDTO extends AccountDTO {
  currentBalance: string;
  incomeThisMonth: string;
  expenseThisMonth: string;
  netThisMonth: string;
  /** Estimated current balance in the base currency; null if same currency or rates unavailable. */
  baseCurrencyBalance: string | null;
  /** Base-currency units per 1 account-currency unit; null if same currency or rates unavailable. */
  exchangeRate: string | null;
  /** Date ("YYYY-MM-DD") of the rate used; null as above. */
  ratesAsOf: string | null;
}

export interface CategoryDTO {
  id: string;
  name: string;
  kind: string; // INCOME | EXPENSE
  color: string | null;
}

export interface BudgetDTO {
  id: string;
  categoryId: string;
  amount: string;
  period: 'MONTHLY';
}

export interface BudgetStatusDTO {
  categoryId: string;
  budgetAmount: string;
  spentAmount: string;
  usagePercent: number;
  status: 'SAFE' | 'NEAR' | 'OVER';
}

export interface BudgetYearStatusDTO {
  year: number;
  months: BudgetStatusDTO[][];
}

export interface UserProfileDTO {
  displayName: string | null;
  email: string;
  avatarUrl: string | null;
  hasPassword: boolean;
  googleLinked: boolean;
  facebookLinked: boolean;
  appleLinked: boolean;
}

/** Password vault: KDF parameters, lock state, and ciphertext only. */
export interface VaultKeyDTO {
  /** PIN for current vaults; PASSWORD for legacy vaults awaiting conversion. */
  scheme: 'PIN' | 'PASSWORD';
  kdf: 'PBKDF2-SHA256';
  kdfSalt: string;
  kdfIterations: number;
  /** Legacy PASSWORD vaults only. */
  verifierIv: string | null;
  verifier: string | null;
  lockedUntil: string | null;
  keyVersion: number;
}

export interface VaultStateDTO {
  key: VaultKeyDTO | null;
}

export interface VaultItemDTO {
  id: string;
  iv: string;
  ciphertext: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionDTO {
  id: string;
  accountId: string;
  categoryId: string | null;
  type: string;
  amount: string;
  currency: string;
  description: string | null;
  notes: string | null;
  transferId: string | null;
  occurredAt: string;
  createdAt: string;
  updatedAt: string;
}

/** A calendar note or reminder. MONTHLY notes repeat on the same day each month. */
export interface NoteDTO {
  id: string;
  title: string;
  details: string | null;
  repeat: 'NONE' | 'MONTHLY';
  /** "YYYY-MM-DD": the note's day, or the first day a MONTHLY note repeats from. */
  startDate: string;
  createdAt: string;
  updatedAt: string;
}

/** A note as it falls in a requested month. */
export interface NoteOccurrenceDTO extends NoteDTO {
  /** "YYYY-MM-DD" day of this occurrence. */
  date: string;
  /** Whether this occurrence has been ticked off (each month separately). */
  done: boolean;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface MonthResponse {
  items: TransactionDTO[];
  nextCursor: string | null;
  /** Currency of every summary amount (account currency, or base for all accounts). */
  currency: string;
  /** Date of the exchange rates used, or null when nothing was converted. */
  ratesAsOf: string | null;
  income: string;
  expense: string;
  net: string;
  startingBalance: string;
  currentBalance: string;
  isManualStart: boolean;
  categorySummary: Array<{
    categoryId: string | null;
    type: 'INCOME' | 'EXPENSE';
    amount: string;
  }>;
  /** Names for deleted categories that past transactions still use. */
  deletedCategories: CategoryDTO[];
}

export interface DashboardMonthDTO {
  key: string;
  label: string;
  income: string;
  expense: string;
  net: string;
}

/** Everything recorded up to the end of the current month. */
export interface DashboardAllTimeDTO {
  /** "YYYY-MM" of the earliest activity. */
  firstMonth: string;
  /** Months from `firstMonth` through the current one, at least 1. */
  months: number;
  income: string;
  expense: string;
  net: string;
  categoryBreakdown: Array<{ categoryId: string | null; type: 'INCOME' | 'EXPENSE'; amount: string }>;
  /** What one trend entry covers: months for a short history, otherwise years. */
  trendUnit: 'month' | 'year';
  /** Oldest first. Keys are "YYYY-MM" or "YYYY"; the oldest years may be folded into one ("To 2015"). */
  trend: DashboardMonthDTO[];
}

export interface DashboardSummaryDTO {
  /** The year shown. */
  year: number;
  /** The month shown (0-based) by the *ThisMonth fields and categoryBreakdown. */
  month: number;
  /** Earliest year with activity: the lower bound for year navigation. */
  firstYear: number;
  /** Always today's balance, whatever period is shown. */
  totalBalance: string;
  accountCount: number;
  currency: string;
  /** Date of the exchange rates used, or null when nothing was converted. */
  ratesAsOf: string | null;
  incomeThisMonth: string;
  expenseThisMonth: string;
  netThisMonth: string;
  yearToDate: { income: string; expense: string; net: string };
  categoryBreakdown: Array<{ categoryId: string | null; type: 'INCOME' | 'EXPENSE'; amount: string }>;
  yearToDateCategoryBreakdown: Array<{ categoryId: string | null; type: 'INCOME' | 'EXPENSE'; amount: string }>;
  /** The shown year, January → December (→ the present month for the current year). */
  monthly: DashboardMonthDTO[];
  /** All-time figures; null unless requested with `allTime`. */
  allTime: DashboardAllTimeDTO | null;
  /** Names for deleted categories that the breakdowns can still contain. */
  deletedCategories: CategoryDTO[];
  /**
   * The headline figures including accounts shared with you, in `currency`.
   * Null with nothing shared, a one-account filter, or no exchange rates.
   */
  withShared: DashboardWithSharedDTO | null;
}

export interface DashboardWithSharedDTO {
  accountCount: number;
  totalBalance: string;
  incomeThisMonth: string;
  expenseThisMonth: string;
  netThisMonth: string;
  yearToDate: { income: string; expense: string; net: string };
  /** Null unless requested with `allTime`. */
  allTime: { income: string; expense: string; net: string } | null;
  ratesAsOf: string | null;
}

// ── Account sharing (read-only) ──

export interface SharePersonDTO {
  /** Display name, or the email when no name is set. */
  name: string;
  email: string;
}

export interface ShareAccessDTO {
  accountId: string;
  viewers: Array<{ shareId: string; viewer: SharePersonDTO; sharedAt: string }>;
  invites: ShareInviteDTO[];
  /** Viewers plus pending invites allowed per account. */
  limit: number;
}

export interface ShareInviteDTO {
  id: string;
  createdAt: string;
  expiresAt: string;
}

export type InviteStatus = 'valid' | 'expired' | 'used' | 'own' | 'joined' | 'unavailable' | 'full';

export interface InvitePreviewDTO {
  status: InviteStatus;
  accountName: string | null;
  currency: string | null;
  owner: SharePersonDTO | null;
  shareId: string | null;
}

export interface SharedAccountDTO {
  shareId: string;
  name: string;
  type: string;
  currency: string;
  owner: SharePersonDTO;
  sharedAt: string;
  currentBalance: string;
  incomeThisMonth: string;
  expenseThisMonth: string;
  netThisMonth: string;
  baseCurrencyBalance: string | null;
  exchangeRate: string | null;
  ratesAsOf: string | null;
}

export interface SharedTransactionDTO {
  id: string;
  type: string;
  amount: string;
  currency: string;
  description: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  occurredAt: string;
}

export interface SharedAccountMonthDTO {
  account: SharedAccountDTO;
  year: number;
  /** 0-based. */
  month: number;
  startingBalance: string;
  /** Includes transfers received. */
  income: string;
  /** Includes transfers sent. */
  expense: string;
  net: string;
  endingBalance: string;
  transactions: SharedTransactionDTO[];
  truncated: boolean;
}

export interface FxRatesDTO {
  base: string;
  asOf: string;
  source: string;
  /** Units of each currency per 1 unit of `base`. */
  rates: Record<string, string>;
}

export interface FxConversionDTO {
  amount: string;
  currency: string;
  ratesAsOf: string | null;
}

export const ACCOUNT_TYPES = [
  'SAVINGS',
  'CASH',
  'OTHER',
] as const;

export const TRANSACTION_TYPES = ['INCOME', 'EXPENSE'] as const;
