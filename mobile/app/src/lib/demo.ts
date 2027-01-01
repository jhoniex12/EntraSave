/**
 * Sample data for development builds started with EXPO_PUBLIC_DEMO=1 (see
 * config.ts): every screen runs without a server account, for simulator and
 * browser checks. Release builds never use it (IS_DEMO is false there).
 */
type Row = Record<string, unknown>;

const now = new Date();
const year = now.getFullYear();
const month = now.getMonth();
const today = now.getDate();
const at = (day: number, time: string) =>
  `${year}-${String(month + 1).padStart(2, '0')}-${String(Math.min(day, today)).padStart(2, '0')}T${time}:00.000Z`;
const id = (prefix: string, n: number) => `${prefix}${String(n).padStart(25 - prefix.length, '0')}`;

let sequence = 100;
const accounts: Row[] = [
  { id: id('cacc', 1), name: 'BDO Savings', type: 'SAVINGS', currency: 'PHP', balance: '100000.0000', isArchived: false },
  { id: id('cacc', 2), name: 'Wallet', type: 'CASH', currency: 'PHP', balance: '5000.0000', isArchived: false },
  { id: id('cacc', 3), name: 'USD Account', type: 'SAVINGS', currency: 'USD', balance: '500.0000', isArchived: false },
];
const categories: Row[] = [
  { id: id('ccat', 1), name: 'Salary', kind: 'INCOME', color: null },
  { id: id('ccat', 2), name: 'Freelance', kind: 'INCOME', color: null },
  { id: id('ccat', 3), name: 'Groceries', kind: 'EXPENSE', color: null },
  { id: id('ccat', 4), name: 'Transport', kind: 'EXPENSE', color: null },
  { id: id('ccat', 5), name: 'Dining out', kind: 'EXPENSE', color: null },
  { id: id('ccat', 6), name: 'Utilities', kind: 'EXPENSE', color: null },
];
const tx = (n: number, account: number, category: number | null, type: string, amount: string, currency: string, description: string | null, when: string, transferId: string | null = null): Row => ({
  id: id('ctx', n), accountId: id('cacc', account), categoryId: category ? id('ccat', category) : null,
  type, amount, currency, description, notes: null, transferId, occurredAt: when, createdAt: when, updatedAt: when,
});
let transactions: Row[] = [
  tx(1, 1, 1, 'INCOME', '45000.0000', 'PHP', 'December salary', at(1, '09:00')),
  tx(2, 1, 3, 'EXPENSE', '2350.5000', 'PHP', 'SM Supermarket', at(1, '18:30')),
  tx(3, 2, 4, 'EXPENSE', '180.0000', 'PHP', null, at(2, '08:10')),
  tx(4, 1, 5, 'EXPENSE', '650.0000', 'PHP', 'Lunch with team', at(3, '12:15')),
  tx(5, 1, 6, 'EXPENSE', '3200.0000', 'PHP', 'Meralco bill', at(3, '19:00')),
  tx(6, 1, null, 'TRANSFER_OUT', '5000.0000', 'PHP', null, at(5, '10:00'), 'tr1'),
  tx(7, 2, null, 'TRANSFER_IN', '5000.0000', 'PHP', null, at(5, '10:00'), 'tr1'),
  tx(8, 3, 2, 'INCOME', '120.0000', 'USD', 'Freelance logo design', at(8, '14:00')),
  tx(9, 1, 5, 'EXPENSE', '2800.0000', 'PHP', 'Birthday dinner', at(12, '19:20')),
  tx(10, 1, 3, 'EXPENSE', '1250.0000', 'PHP', 'Puregold', at(14, '09:30')),
];
const sorted = () => [...transactions].sort((a, b) => String(b.occurredAt).localeCompare(String(a.occurredAt)));
const labels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export async function demoRespond(path: string, raw: unknown): Promise<unknown> {
  await new Promise((resolve) => setTimeout(resolve, 250));
  const body = (raw ?? {}) as Row;
  switch (path) {
    case '/auth/providers':
      return { googleEnabled: true, facebookEnabled: true, appleEnabled: true, appleNativeEnabled: true };
    case '/auth/me':
      return {
        authenticated: true,
        user: {
          email: 'demo@entrasave.com', displayName: 'Sheen Demo', avatarUrl: null, baseCurrency: 'PHP', roles: ['USER'],
          permissions: [], hasPassword: true, googleLinked: true, facebookLinked: false, appleLinked: false,
        },
      };
    case '/auth/mobile/signin':
    case '/auth/mobile/signup':
    case '/auth/mobile/exchange':
    case '/auth/mobile/apple':
      return { token: 'demo', expiresAt: '2099-01-01T00:00:00.000Z' };
    case '/dashboard/summary': {
      const shownYear = typeof body.year === 'number' ? body.year : year;
      const last = shownYear === year ? month : 11;
      const monthly = labels.slice(0, last + 1).map((label, i) => ({
        key: `${shownYear}-${String(i + 1).padStart(2, '0')}`, label,
        income: `${42000 + ((i * 1700 + shownYear) % 9000)}.0000`, expense: `${21000 + ((i * 2900 + shownYear) % 12000)}.0000`, net: '0',
      }));
      return {
        year: shownYear, month: last, firstYear: year - 1, totalBalance: '138585.5000', accountCount: 3, currency: 'PHP',
        ratesAsOf: '2026-12-12', incomeThisMonth: '51960.0000', expenseThisMonth: '10430.5000', netThisMonth: '41529.5000',
        yearToDate: { income: '0', expense: '0', net: '0' }, categoryBreakdown: [], yearToDateCategoryBreakdown: [], monthly,
      };
    }
    case '/accounts/summary':
      return accounts.map((account) => {
        const usd = account.currency === 'USD';
        return {
          ...account, currentBalance: usd ? '620.0000' : account.name === 'Wallet' ? '9820.0000' : '128450.5000',
          incomeThisMonth: '0', expenseThisMonth: '0', netThisMonth: usd ? '120.0000' : '-1250.0000',
          baseCurrencyBalance: usd ? '35650.0000' : null, exchangeRate: null, ratesAsOf: usd ? '2026-12-12' : null,
        };
      });
    case '/accounts/list':
      return accounts;
    case '/categories/list':
      return categories;
    case '/transactions/month': {
      const items = sorted().filter((row) => !body.accountId || row.accountId === body.accountId);
      return {
        items, nextCursor: null, currency: 'PHP', ratesAsOf: '2026-12-12', income: '51960.0000', expense: '10430.5000',
        net: '41529.5000', startingBalance: '100000.0000', currentBalance: '138585.5000', isManualStart: false, categorySummary: [],
      };
    }
    case '/transactions/list':
      return { items: sorted().slice(0, Number(body.pageSize ?? 20)), nextCursor: null };
    case '/transactions/create': {
      const account = accounts.find((row) => row.id === body.accountId);
      const row = tx(++sequence, 1, null, String(body.type), String(body.amount), String(account?.currency ?? 'PHP'), (body.description as string) ?? null, String(body.occurredAt));
      row.accountId = body.accountId;
      row.categoryId = body.categoryId ?? null;
      transactions.push(row);
      return row;
    }
    case '/transactions/delete': {
      const target = transactions.find((row) => row.id === body.id);
      transactions = transactions.filter((row) => row.id !== body.id && (!target?.transferId || row.transferId !== target.transferId));
      return { id: body.id };
    }
    case '/accounts/create': {
      const row = { id: id('cacc', ++sequence), name: body.name, type: body.type, currency: body.currency, balance: body.openingBalance, isArchived: false };
      accounts.push(row);
      return row;
    }
    default:
      return {};
  }
}
