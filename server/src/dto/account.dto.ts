import type { Account } from '@prisma/client';
import { decimalToString } from '@/utils/money';

/**
 * Accounts — DTO layer (ARCHITECTURE.md §8). The ONLY shape that crosses the
 * service boundary back to the UI/API. Internal fields (userId, deletedAt) are
 * never exposed. Money is serialized to a string to preserve Decimal precision.
 */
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

export interface AccountSummaryDTO extends AccountDTO {
  currentBalance: string;
  incomeThisMonth: string;
  expenseThisMonth: string;
  netThisMonth: string;
  /**
   * Estimated current balance in the user's base currency, at the latest rate.
   * Null when the account already uses the base currency or rates are unavailable.
   */
  baseCurrencyBalance: string | null;
  /** Units of the base currency per 1 unit of the account currency (6 dp); null as above. */
  exchangeRate: string | null;
  /** Publication date ("YYYY-MM-DD") of the rate used; null as above. */
  ratesAsOf: string | null;
}

/**
 * Current balance held in each currency, in that currency's own units (never
 * converted), across every account including archived ones (matching the
 * dashboard's total balance). The base currency comes first, then by code.
 */
export interface AccountBalancesDTO {
  baseCurrency: string;
  balances: Array<{ currency: string; amount: string }>;
}

export function toAccountDTO(account: Account): AccountDTO {
  return {
    id: account.id,
    name: account.name,
    type: account.type,
    currency: account.currency,
    balance: decimalToString(account.balance),
    isArchived: account.isArchived,
    createdAt: account.createdAt.toISOString(),
    updatedAt: account.updatedAt.toISOString(),
  };
}
