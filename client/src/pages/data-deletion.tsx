import { InlineLink, LegalList, LegalPage, LegalSection, MailLink } from '@/components/legal-page';

export function DataDeletionPage() {
  return (
    <LegalPage
      path="/data-deletion"
      title="Delete your account and data"
      summary="You can delete your EntraSave account and everything in it yourself at any time, including information we received through Google, Facebook or Apple sign-in."
    >
      <LegalSection title="Delete your account yourself">
        <LegalList>
          <li>Sign in, open the menu under your profile picture and choose <strong>Manage account</strong>.</li>
          <li>Under <strong>Delete account</strong>, choose <strong>Delete my account</strong>.</li>
          <li>Type DELETE to confirm. If your account has a password, enter it too.</li>
        </LegalList>
        <p>Your account is deleted straight away and you are signed out on every device.</p>
      </LegalSection>

      <LegalSection title="Or ask us by email">
        <LegalList>
          <li>Email <MailLink subject="Delete my EntraSave account" /> from the email address on your EntraSave account, with the subject &quot;Delete my EntraSave account&quot;. You don&apos;t need to give a reason.</li>
          <li>Never send your password, PIN or any sign-in codes. We will never ask for them.</li>
          <li>If we cannot confirm the request came from the account owner, we will reply and ask you to confirm before anything is deleted.</li>
          <li>We delete the account within 30 days and email you when it is done.</li>
        </LegalList>
      </LegalSection>

      <LegalSection title="What is deleted">
        <LegalList>
          <li>Your account, profile, accounts, transactions, categories, budgets, starting balances, calendar notes and password vault, including records you deleted earlier in the app.</li>
          <li>Every share you are part of: people you shared accounts with lose access, and you lose access to accounts others shared with you. Pending invite links stop working.</li>
          <li>Copies in backups are overwritten in the normal backup cycle. We keep only what the law requires, and security records without your financial data for a limited time to protect the service.</li>
        </LegalList>
        <p>Deletion is permanent and cannot be undone. If you might want your records later, keep your own copy first.</p>
      </LegalSection>

      <LegalSection title="Signed in with Google, Facebook or Apple?">
        <p>
          Deleting your EntraSave account also deletes the information we received from Google, Facebook or Apple. You
          can also remove EntraSave&apos;s access in your Google Account (Security, then Third-party connections), in
          Facebook (Settings, then Apps and websites) or in your Apple Account settings (Sign in with Apple). Removing
          access stops future sign-ins but does not delete data already in EntraSave, so delete your account as well.
        </p>
      </LegalSection>

      <LegalSection title="Delete only some data">
        <p>
          You can delete individual transactions, accounts, categories, budgets, calendar notes and vault entries
          yourself in the app. Resetting the password vault deletes every vault entry. See the{' '}
          <InlineLink to="/privacy">Privacy Policy</InlineLink> for how long deleted items are kept.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
