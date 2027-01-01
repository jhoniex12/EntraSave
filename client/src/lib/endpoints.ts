import { get, post } from '@/lib/api';
import { localMonthKey } from '@/lib/format';
import type {
  AuthProvidersDTO,
  OAuthProvider,
  AccountBalancesDTO,
  AccountDTO,
  AccountSummaryDTO,
  BudgetDTO,
  BudgetStatusDTO,
  BudgetYearStatusDTO,
  CategoryDTO,
  DashboardSummaryDTO,
  FxConversionDTO,
  FxRatesDTO,
  InvitePreviewDTO,
  ShareAccessDTO,
  ShareInviteDTO,
  SharedAccountDTO,
  SharedAccountMonthDTO,
  MonthResponse,
  NoteDTO,
  NoteOccurrenceDTO,
  Page,
  TransactionDTO,
  UserProfileDTO,
  VaultItemDTO,
  VaultKeyDTO,
  VaultStateDTO,
} from '@/lib/types';

/**
 * One typed function per API endpoint (CODING_STANDARDS.md §3). Mirrors the
 * server routers in server/src/modules/.../*.routes.ts. Names match the action
 * names so the mapping is obvious in review.
 */
/**
 * Sent wherever the server works out "today": dates are the viewer's local wall
 * clock, so near a month's end their month can differ from the server's (UTC).
 */
const localMonth = () => ({ localMonth: localMonthKey() });

export const api = {
  auth: {
    providers: () => get<AuthProvidersDTO>('/auth/providers'),
    signIn: (input: { email: string; password: string }) =>
      post<{ authenticated: true }>('/auth/signin', input),
    signUp: (input: { email: string; password: string; displayName?: string }) =>
      post<{ authenticated: true }>('/auth/signup', input),
    unlink: (provider: OAuthProvider) =>
      post<{ provider: string; unlinked: true }>('/auth/unlink', { provider }),
  },

  accounts: {
    list: (includeArchived = false) =>
      post<AccountDTO[]>('/accounts/list', { includeArchived }),
    summary: (includeArchived = false) =>
      post<AccountSummaryDTO[]>('/accounts/summary', { includeArchived, ...localMonth() }),
    /** Today's balance per currency held, unconverted. */
    balances: () => post<AccountBalancesDTO>('/accounts/balances', localMonth()),
    create: (input: {
      name: string;
      type: string;
      currency: string;
      openingBalance: string;
      idempotencyKey?: string;
    }) => post<AccountDTO>('/accounts/create', input),
    update: (input: {
      id: string;
      name?: string;
      type?: string;
      openingBalance?: string;
      /** Relabels the account and its transactions; amounts are not converted. */
      currency?: string;
      isArchived?: boolean;
    }) => post<AccountDTO>('/accounts/update', input),
    reorder: (orderedIds: string[]) =>
      post<{ count: number }>('/accounts/reorder', { orderedIds }),
    remove: (input: { id: string; confirmation: string }) =>
      post<{ id: string; deletedTransactions: number }>('/accounts/delete', input),
  },

  /** Read-only account sharing. Owner actions first, then the viewer's. */
  shares: {
    access: (accountId: string) => post<ShareAccessDTO>('/shares/access', { accountId }),
    counts: () => post<Array<{ accountId: string; viewerCount: number }>>('/shares/counts'),
    invite: (accountId: string) => post<{ invite: ShareInviteDTO; url: string }>('/shares/invite', { accountId }),
    cancelInvite: (inviteId: string) => post<{ id: string }>('/shares/cancel-invite', { inviteId }),
    remove: (shareId: string) => post<{ shareId: string; accountId: string }>('/shares/remove', { shareId }),
    preview: (token: string) => post<InvitePreviewDTO>('/shares/preview', { token }),
    accept: (token: string) => post<{ shareId: string }>('/shares/accept', { token }),
    leave: (shareId: string) => post<{ shareId: string }>('/shares/leave', { shareId }),
    accounts: () => post<SharedAccountDTO[]>('/shares/accounts', localMonth()),
    month: (input: { shareId: string; year: number; month: number }) => post<SharedAccountMonthDTO>('/shares/month', { ...input, ...localMonth() }),
  },

  transactions: {
    list: (input: { accountId?: string; categoryId?: string; pageSize?: number; cursor?: string } = {}) =>
      post<Page<TransactionDTO>>('/transactions/list', input),
    month: (input: { year: number; month: number; categoryId?: string; accountId?: string; period?: 'month' | 'year' | 'all'; cursor?: string }) =>
      post<MonthResponse>('/transactions/month', { ...input, ...localMonth() }),
    create: (input: {
      accountId: string;
      categoryId?: string;
      type: string;
      amount: string;
      description?: string;
      notes?: string;
      occurredAt: string;
      idempotencyKey?: string;
    }) => post<TransactionDTO>('/transactions/create', input),
    transfer: (input: {
      fromAccountId: string;
      toAccountId: string;
      amount: string;
      /** Amount received, in the destination currency (cross-currency transfers only). */
      toAmount?: string;
      description?: string;
      occurredAt: string;
      idempotencyKey?: string;
    }) => post<{ out: TransactionDTO; in: TransactionDTO }>('/transactions/transfer', input),
    update: (input: {
      id: string;
      categoryId?: string | null;
      amount?: string;
      description?: string | null;
      notes?: string | null;
      occurredAt?: string;
    }) => post<TransactionDTO>('/transactions/update', input),
    remove: (input: { id: string }) => post<{ id: string }>('/transactions/delete', input),
  },

  categories: {
    list: () => post<CategoryDTO[]>('/categories/list', {}),
    create: (input: { name: string; kind: string; color?: string }) =>
      post<CategoryDTO>('/categories/create', input),
    update: (input: { id: string; name: string; kind: string; color?: string }) =>
      post<CategoryDTO>('/categories/update', input),
    remove: (input: { id: string }) =>
      post<{ id: string; hardDeleted: boolean }>('/categories/delete', input),
    reorder: (orderedIds: string[]) =>
      post<{ count: number }>('/categories/reorder', { orderedIds }),
  },

  budgets: {
    list: () => post<BudgetDTO[]>('/budgets/list', {}),
    status: (input: { year: number; month: number }) =>
      post<BudgetStatusDTO[]>('/budgets/status', input),
    yearStatus: (year: number) => post<BudgetYearStatusDTO>('/budgets/year-status', { year }),
    set: (input: { categoryId: string; amount: string }) =>
      post<BudgetDTO>('/budgets/set', input),
    remove: (categoryId: string) =>
      post<{ categoryId: string }>('/budgets/delete', { categoryId }),
  },

  notes: {
    /** Occurrences in one month; `month` is 0-based. */
    list: (input: { year: number; month: number }) => post<NoteOccurrenceDTO[]>('/notes/list', input),
    create: (input: { date: string; title: string; details?: string; repeat: 'NONE' | 'MONTHLY' }) =>
      post<NoteDTO>('/notes/create', input),
    update: (input: { id: string; date?: string; title?: string; details?: string | null; repeat?: 'NONE' | 'MONTHLY' }) =>
      post<NoteDTO>('/notes/update', input),
    remove: (id: string) => post<{ id: string }>('/notes/delete', { id }),
    /** Tick or untick one occurrence (`date` is the occurrence's day). */
    setDone: (input: { id: string; date: string; done: boolean }) =>
      post<{ id: string; date: string; done: boolean }>('/notes/done', input),
  },

  balances: {
    set: (input: { year: number; month: number; startingBalance: string }) =>
      post<{ ok: boolean }>('/balances/set', input),
    reset: (input: { year: number; month: number }) =>
      post<{ ok: boolean }>('/balances/reset', input),
  },

  dashboard: {
    /** `year` defaults to the current one; `month` (0-based) to the latest month shown; `allTime` adds the all-time figures. */
    summary: (input: { accountId?: string; year?: number; month?: number; allTime?: boolean } = {}) =>
      post<DashboardSummaryDTO>('/dashboard/summary', { ...input, ...localMonth() }),
  },

  fx: {
    rates: (base?: string) => post<FxRatesDTO>('/fx/rates', base ? { base } : {}),
    convert: (input: { amount: string; from: string; to: string }) =>
      post<FxConversionDTO>('/fx/convert', input),
  },

  users: {
    profile: () => post<UserProfileDTO>('/users/profile', {}),
    updateCurrency: (input: { currency: string }) =>
      post<{ currency: string }>('/users/currency', input),
    updateProfile: (input: { displayName: string }) =>
      post<{ displayName: string }>('/users/profile/update', input),
    /** Permanently delete the account and all its data. `password` is required when one is set. */
    deleteAccount: (input: { password?: string }) =>
      post<{ deleted: true }>('/users/delete', { confirmation: 'DELETE', ...input }),
  },

  vault: {
    state: () => post<VaultStateDTO>('/vault/state', {}),
    setup: (input: { kdfSalt: string; kdfIterations: number; pinProof: string; secret: string }) =>
      post<VaultKeyDTO>('/vault/setup', input),
    unlock: (pinProof: string) => post<{ secret: string }>('/vault/unlock', { pinProof }),
    list: () => post<VaultItemDTO[]>('/vault/list', {}),
    create: (input: { keyVersion: number; iv: string; ciphertext: string }) =>
      post<VaultItemDTO>('/vault/create', input),
    update: (input: { id: string; keyVersion: number; iv: string; ciphertext: string }) =>
      post<VaultItemDTO>('/vault/update', input),
    remove: (id: string) => post<{ id: string }>('/vault/delete', { id }),
    rekey: (input: {
      keyVersion: number;
      kdfSalt: string;
      kdfIterations: number;
      pinProof: string;
      secret: string;
      currentPinProof?: string;
      items: Array<{ id: string; iv: string; ciphertext: string }>;
    }) => post<VaultKeyDTO>('/vault/rekey', input),
    reset: () => post<{ reset: true }>('/vault/reset', { confirmation: 'DELETE' }),
  },
};
