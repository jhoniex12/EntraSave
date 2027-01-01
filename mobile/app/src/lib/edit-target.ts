import type { TransactionDTO } from '@/lib/types';

/**
 * The transaction a list just opened for editing. The API has no single-item
 * read, so the list hands over the row it already has instead of the form
 * searching for it.
 */
let target: TransactionDTO | null = null;

export function setEditTarget(tx: TransactionDTO) {
  target = tx;
}

export function takeEditTarget(id: string): TransactionDTO | null {
  const found = target?.id === id ? target : null;
  target = null;
  return found;
}
