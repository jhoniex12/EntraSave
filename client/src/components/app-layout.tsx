import { Brand } from '@/components/brand';
import { useEffect, useState } from 'react';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { TooltipHost } from '@/components/tooltip-host';

const NAV = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/accounts', label: 'Accounts' },
  { to: '/transactions', label: 'Transactions' },
  // Shown in the bar from lg up; below that it lives in the profile menu.
  { to: '/calendar', label: 'Calendar', wideOnly: true },
  { to: '/budgets', label: 'Budgets' },
  { to: '/settings', label: 'Settings' },
];

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/accounts': 'Accounts',
  '/transactions': 'Transactions',
  '/calendar': 'Calendar',
  '/budgets': 'Budgets',
  '/settings': 'Settings',
  '/settings/currency': 'Currency',
  '/settings/appearance': 'Appearance',
  '/settings/categories': 'Categories',
  '/settings/budget': 'Manage budgets',
  '/manage-account': 'Manage account',
  '/vault': 'Password vault',
};

const MOBILE_ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V10',
  wallet: 'M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm13 5h3',
  activity: 'M4 7h11M4 7l3-3M4 7l3 3M20 17H9M20 17l-3-3M20 17l-3 3',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.6 7.6 0 0 0-.1-1l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-1.7-1l-.4-2.5H9.2L8.8 6a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 1.7 1l.4 2.5h5.6l.4-2.5a7.6 7.6 0 0 0 1.7-1l2.4 1 2-3.4-2-1.6c.06-.32.1-.66.1-1Z',
} as const;

const MOBILE_LEFT = [
  { to: '/dashboard', label: 'Home', icon: MOBILE_ICONS.home },
  { to: '/accounts', label: 'Accounts', icon: MOBILE_ICONS.wallet },
];

const MOBILE_RIGHT = [
  { to: '/transactions', label: 'Activity', icon: MOBILE_ICONS.activity },
  { to: '/settings', label: 'Settings', icon: MOBILE_ICONS.settings },
];

/**
 * Authenticated application shell and responsive navigation.
 * Redirects to /sign-in when there is no session — the server still enforces
 * auth on every API call, so this is purely a navigation gate.
 */
export function AppLayout() {
  const { user, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  // Dashboards grow with the screen (more room, never a narrow column floating
  // in white space); the calendar widens on desktop to fit its notes column;
  // forms and content pages stay at a readable width.
  const width = pathname === '/dashboard'
    ? 'max-w-5xl xl:max-w-7xl min-[1800px]:max-w-[1640px]'
    : pathname === '/calendar' ? 'max-w-5xl lg:max-w-7xl' : 'max-w-5xl';

  useEffect(() => {
    document.title = `${PAGE_TITLES[pathname] ?? 'EntraSave'} | EntraSave`;
  }, [pathname]);

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-page text-muted">Loading…</div>;
  }
  if (!user) return <Navigate to="/sign-in" replace />;

  async function handleSignOut() {
    await signOut();
    navigate('/', { replace: true });
  }

  const initial = (user.displayName ?? user.email).charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-page text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-5 lg:px-8 lg:py-4">
          <div className="flex items-center gap-2 lg:gap-12">
            <Brand />

            <nav className="hidden items-center sm:flex md:gap-1">
              {NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `${'wideOnly' in item ? 'hidden lg:inline-flex' : 'inline-flex'} min-h-11 items-center rounded-full px-1.5 text-[13px] font-semibold md:px-3 md:text-sm lg:px-5 ${
                      isActive
                        ? 'bg-money/10 text-money'
                        : 'text-ink-2 hover:bg-soft hover:text-ink'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center">
            <div className="relative" onKeyDown={e => { if (e.key === 'Escape') setMenuOpen(false); }}>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="grid h-11 w-11 touch-manipulation place-items-center overflow-hidden rounded-full bg-forest text-sm font-semibold text-on-forest ring-offset-2 ring-offset-card transition hover:ring-2 hover:ring-money/30"
                aria-label="Profile menu"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
              >
                {user.avatarUrl ? <img src={user.avatarUrl} alt="Profile" className="h-full w-full object-cover" referrerPolicy="no-referrer" /> : initial}
              </button>
              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 z-20 mt-2 max-h-[calc(100dvh-8rem)] w-56 overflow-y-auto rounded-2xl border border-line bg-card p-2 shadow-pop" role="menu">
                    <div className="px-3 py-2">
                      <p className="truncate text-sm font-medium text-neutral-900">{user.displayName ?? 'Account'}</p>
                      <p className="truncate text-xs text-neutral-500">{user.email}</p>
                    </div>
                    <NavLink to="/calendar" onClick={() => setMenuOpen(false)} className="block min-h-11 rounded-lg px-3 py-3 text-sm font-medium text-ink-2 hover:bg-soft lg:hidden" role="menuitem">Calendar</NavLink>
                    <NavLink to="/budgets" onClick={() => setMenuOpen(false)} className="block min-h-11 rounded-lg px-3 py-3 text-sm font-medium text-ink-2 hover:bg-soft sm:hidden" role="menuitem">Budgets</NavLink>
                    <NavLink to="/manage-account" onClick={() => setMenuOpen(false)} className="block min-h-11 rounded-lg px-3 py-3 text-sm font-medium text-neutral-600 hover:bg-neutral-50" role="menuitem">Manage account</NavLink>
                    <NavLink to="/vault" onClick={() => setMenuOpen(false)} className="block min-h-11 rounded-lg px-3 py-3 text-sm font-medium text-neutral-600 hover:bg-neutral-50" role="menuitem">Password vault</NavLink>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="mt-1 min-h-11 w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-600 hover:bg-rose-50"
                      role="menuitem"
                    >
                      Sign out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className={`mobile-main mx-auto w-full min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-8 ${width}`}>
        <Outlet />
      </main>
      <TooltipHost />

      <nav className="mobile-nav fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 backdrop-blur sm:hidden" aria-label="Mobile navigation">
        <div className="mx-auto flex max-w-md items-stretch justify-between px-2">
          {MOBILE_LEFT.map((item) => <MobileNavItem key={item.to} {...item} />)}

          <div className="flex flex-1 justify-center">
            <NavLink
              // The calendar adds in place (on the day being viewed); elsewhere the
              // Transactions page opens its add dialog.
              to={pathname === '/calendar' ? '/calendar?add=1' : '/transactions?add=1'}
              aria-label="Add transaction"
              className="-mt-6 flex h-14 w-14 touch-manipulation items-center justify-center rounded-full bg-forest text-on-forest shadow-lg ring-4 ring-card transition hover:bg-money active:scale-95"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" className="h-7 w-7" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </NavLink>
          </div>

          {MOBILE_RIGHT.map((item) => <MobileNavItem key={item.to} {...item} />)}
        </div>
      </nav>
    </div>
  );
}

function MobileNavItem({ to, label, icon }: { to: string; label: string; icon: string }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `flex flex-1 touch-manipulation flex-col items-center gap-1 py-2.5 text-[11px] ${
          isActive ? 'font-bold text-money' : 'font-medium text-muted'
        }`
      }
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="size-[22px]" aria-hidden="true">
        <path d={icon} />
      </svg>
      <span>{label}</span>
    </NavLink>
  );
}
