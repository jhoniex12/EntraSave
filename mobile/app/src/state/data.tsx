import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { api } from '@/lib/endpoints';
import type { AccountDTO, CategoryDTO } from '@/lib/types';

/**
 * Lists several screens share (accounts, categories), plus a revision number
 * every screen reloads on: call `didChange()` after any create/edit/delete and
 * every summary refreshes (AGENTS.md: mutations refresh every affected summary).
 */
interface DataValue {
  accounts: AccountDTO[];
  activeAccounts: AccountDTO[];
  categories: CategoryDTO[];
  revision: number;
  account: (id: string | null | undefined) => AccountDTO | undefined;
  category: (id: string | null | undefined) => CategoryDTO | undefined;
  loadLists: () => Promise<void>;
  didChange: () => Promise<void>;
  reset: () => void;
}

const DataContext = createContext<DataValue | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const [accounts, setAccounts] = useState<AccountDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [revision, setRevision] = useState(0);

  const loadLists = useCallback(async () => {
    const [nextAccounts, nextCategories] = await Promise.all([
      api.accounts.list(true).catch(() => null),
      api.categories.list().catch(() => null),
    ]);
    if (nextAccounts) setAccounts(nextAccounts);
    if (nextCategories) setCategories(nextCategories);
  }, []);

  const value = useMemo<DataValue>(() => ({
    accounts,
    activeAccounts: accounts.filter((account) => !account.isArchived),
    categories,
    revision,
    account: (id) => (id ? accounts.find((account) => account.id === id) : undefined),
    category: (id) => (id ? categories.find((category) => category.id === id) : undefined),
    loadLists,
    didChange: async () => {
      await loadLists();
      setRevision((n) => n + 1);
    },
    reset: () => {
      setAccounts([]);
      setCategories([]);
      setRevision(0);
    },
  }), [accounts, categories, revision, loadLists]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataValue {
  const value = useContext(DataContext);
  if (!value) throw new Error('useData outside DataProvider');
  return value;
}
