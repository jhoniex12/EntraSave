/**
 * Account sharing — DTO layer (ARCHITECTURE.md §8). A share is read-only.
 * Internal ids of the other user (owner or viewer), and the owner's account
 * id, never reach the viewer: a viewer addresses a shared account by shareId;
 * each side sees the other's display name and email, which they agreed to by
 * sharing or accepting. Money is serialized as a string.
 */
export interface SharePersonDTO {
  /** Display name, or the email when no name is set. */
  name: string;
  email: string;
}

export interface ShareViewerDTO {
  shareId: string;
  viewer: SharePersonDTO;
  sharedAt: string;
}

export interface ShareInviteDTO {
  id: string;
  createdAt: string;
  expiresAt: string;
}

/** Who can see one of the owner's accounts. */
export interface ShareAccessDTO {
  accountId: string;
  viewers: ShareViewerDTO[];
  invites: ShareInviteDTO[];
  /** Viewers plus pending invites allowed per account. */
  limit: number;
}

/** A new invite. `url` holds the secret token and is shown only this once. */
export interface CreatedShareInviteDTO {
  invite: ShareInviteDTO;
  url: string;
}

export type InviteStatus = 'valid' | 'expired' | 'used' | 'own' | 'joined' | 'unavailable' | 'full';

export interface InvitePreviewDTO {
  status: InviteStatus;
  /** Account and owner details; null for an unknown or unavailable invite. */
  accountName: string | null;
  currency: string | null;
  owner: SharePersonDTO | null;
  /** The viewer's share when status is 'joined'. */
  shareId: string | null;
}

/** An account shared with the caller (view only). */
export interface SharedAccountDTO {
  /** The viewer's handle for this account; the owner's account id is never sent. */
  shareId: string;
  name: string;
  type: string;
  currency: string;
  owner: SharePersonDTO;
  sharedAt: string;
  currentBalance: string;
  /** This month, including transfers (as on the Accounts page). */
  incomeThisMonth: string;
  expenseThisMonth: string;
  netThisMonth: string;
  /** Estimated current balance in the caller's base currency; null if same currency or rates unavailable. */
  baseCurrencyBalance: string | null;
  exchangeRate: string | null;
  ratesAsOf: string | null;
}

export interface SharedTransactionDTO {
  id: string;
  /** INCOME | EXPENSE | TRANSFER_IN | TRANSFER_OUT */
  type: string;
  amount: string;
  currency: string;
  description: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  occurredAt: string;
}

/** One month of a shared account, in the account's own currency. */
export interface SharedAccountMonthDTO {
  account: SharedAccountDTO;
  year: number;
  /** 0-based. */
  month: number;
  startingBalance: string;
  /** Money in during the month, including transfers received. */
  income: string;
  /** Money out during the month, including transfers sent. */
  expense: string;
  net: string;
  endingBalance: string;
  transactions: SharedTransactionDTO[];
  /** True when the month has more transactions than were returned. */
  truncated: boolean;
}

export function sharePerson(person: { displayName: string | null; email: string }): SharePersonDTO {
  return { name: person.displayName?.trim() || person.email, email: person.email };
}
