import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/components/app-layout';
import { LandingPage } from '@/pages/landing';
import { SignInPage } from '@/pages/sign-in';
import { SignUpPage } from '@/pages/sign-up';
import { DashboardPage } from '@/pages/dashboard';
import { AccountsPage } from '@/pages/accounts';
import { SettingsPage } from '@/pages/settings';
import { SettingsCurrencyPage } from '@/pages/settings-currency';
import { SettingsAppearancePage } from '@/pages/settings-appearance';
import { SettingsCategoriesPage } from '@/pages/settings-categories';
import { SettingsBudgetPage } from '@/pages/settings-budget';
import { ManageAccountPage } from '@/pages/manage-account';
import { VaultPage } from '@/pages/vault';
import { TransactionsPage } from '@/pages/transactions';
import { BudgetsPage } from '@/pages/budgets';
import { CalendarPage } from '@/pages/calendar';
import { PrivacyPage } from '@/pages/privacy';
import { TermsPage } from '@/pages/terms';
import { CookiesPage } from '@/pages/cookies';
import { DataDeletionPage } from '@/pages/data-deletion';
import { ShareInvitePage } from '@/pages/share-invite';
import { SharedAccountPage } from '@/pages/shared-account';

/**
 * Route table. Public routes are reachable signed-out; everything under
 * <AppLayout> requires a session (the layout redirects to /sign-in otherwise).
 * The API independently enforces auth on every request — this is only a UX gate
 * (mirrors the "middleware is a coarse navigation gate" rule, SECURITY.md §2).
 *
 * Public pages render without waiting for the session check, so the static
 * HTML prerendered for them (scripts/prerender.mjs) is not replaced by a
 * loading screen; <AppLayout> waits for it before deciding to redirect.
 */
export function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/sign-up" element={<SignUpPage />} />

      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/cookies" element={<CookiesPage />} />
      <Route path="/data-deletion" element={<DataDeletionPage />} />
      {/* Invite links (/share#token): handles its own sign-in redirect so the token survives it. */}
      <Route path="/share" element={<ShareInvitePage />} />

      <Route element={<AppLayout />}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/accounts" element={<AccountsPage />} />
        <Route path="/shared/:shareId" element={<SharedAccountPage />} />
        <Route path="/transactions" element={<TransactionsPage />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/budgets" element={<BudgetsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/settings/currency" element={<SettingsCurrencyPage />} />
        <Route path="/settings/appearance" element={<SettingsAppearancePage />} />
        <Route path="/settings/categories" element={<SettingsCategoriesPage />} />
        <Route path="/settings/budget" element={<SettingsBudgetPage />} />
        <Route path="/manage-account" element={<ManageAccountPage />} />
        <Route path="/vault" element={<VaultPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
