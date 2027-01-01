import { get, post } from '@/lib/api';
import type { MeResponse, MobileSession } from '@/lib/app-types';
import type {
  AccountDTO,
  AccountSummaryDTO,
  AuthProvidersDTO,
  CategoryDTO,
  DashboardSummaryDTO,
  MonthResponse,
  Page,
  TransactionDTO,
} from '@/lib/types';

/** One typed function per endpoint the app uses (client/src/lib/endpoints.ts is the website's). */
export const api = {
  auth: {
    me: () => get<MeResponse>('/auth/me'),
    providers: () => get<AuthProvidersDTO>('/auth/providers'),
    signIn: (input: { email: string; password: string }) => post<MobileSession>('/auth/mobile/signin', input),
    signUp: (input: { email: string; password: string; displayName?: string }) =>
      post<MobileSession>('/auth/mobile/signup', input),
    /** Redeem the ticket an app-started Google/Facebook/Apple flow returned. */
    exchange: (input: { ticket: string; verifier: string }) => post<MobileSession>('/auth/mobile/exchange', input),
    apple: (input: { identityToken: string; nonce: string; givenName?: string; familyName?: string }) =>
      post<MobileSession>('/auth/mobile/apple', input),
    logout: () => post<{ authenticated: false }>('/auth/logout'),
  },

  users: {
    updateCurrency: (currency: string) => post<{ currency: string }>('/users/currency', { currency }),
    /** Permanently delete the account. `password` is required when one is set. */
    deleteAccount: (input: { password?: string; appleAuthorizationCode?: string }) =>
      post<{ deleted: true }>('/users/delete', { confirmation: 'DELETE', ...input }),
  },

  dashboard: {
    summary: (input: { year?: number; month?: number } = {}) => post<DashboardSummaryDTO>('/dashboard/summary', input),
  },

  accounts: {
    list: (includeArchived = true) => post<AccountDTO[]>('/accounts/list', { includeArchived }),
    summary: () => post<AccountSummaryDTO[]>('/accounts/summary', { includeArchived: false }),
    create: (input: { name: string; type: string; currency: string; openingBalance: string; idempotencyKey: string }) =>
      post<AccountDTO>('/accounts/create', input),
  },

  categories: {
    list: () => post<CategoryDTO[]>('/categories/list', {}),
  },

  transactions: {
    recent: (pageSize: number) => post<Page<TransactionDTO>>('/transactions/list', { pageSize }),
    /** One page of a month (0-based `month`); follow `nextCursor` for more. */
    month: (input: { year: number; month: number; accountId?: string; cursor?: string }) =>
      post<MonthResponse>('/transactions/month', input),
    create: (input: {
      accountId: string;
      categoryId?: string;
      type: 'INCOME' | 'EXPENSE';
      amount: string;
      description?: string;
      occurredAt: string;
      idempotencyKey: string;
    }) => post<TransactionDTO>('/transactions/create', input),
    transfer: (input: {
      fromAccountId: string;
      toAccountId: string;
      amount: string;
      toAmount?: string;
      description?: string;
      occurredAt: string;
      idempotencyKey: string;
    }) => post<{ out: TransactionDTO; in: TransactionDTO }>('/transactions/transfer', input),
    /** Explicit nulls clear a field. */
    update: (input: { id: string; categoryId: string | null; amount: string; description: string | null; occurredAt: string }) =>
      post<TransactionDTO>('/transactions/update', input),
    remove: (id: string) => post<{ id: string }>('/transactions/delete', { id }),
  },
};
