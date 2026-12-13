import { InlineLink, LegalList, LegalPage, LegalSection, MailLink } from '@/components/legal-page';

export function DataDeletionPage() {
  return (
    <LegalPage
      path="/data-deletion"
      title="Delete your account and data"
      summary="You can ask us to delete your EntraSave account and everything in it at any time, including information we received through Google or Facebook sign-in."
    >
      <LegalSection title="How to ask for deletion">
        <LegalList>
          <li>Email <MailLink subject="Delete my EntraSave account" /> from the email address on your EntraSave account.</li>
          <li>Use the subject &quot;Delete my EntraSave account&quot;. You don&apos;t need to give a reason.</li>
          <li>Never send your password, PIN or any sign-in codes. We will never ask for them.</li>
          <li>If we cannot confirm the request came from the account owner, we will reply and ask you to confirm before anything is deleted.</li>
        </LegalList>
        <p>Accounts can&apos;t yet be deleted from inside the app. Until then, email is the way to do it.</p>
      </LegalSection>

      <LegalSection title="What happens next">
        <LegalList>
          <li>We confirm we have received your request.</li>
          <li>Within 30 days we delete your account, profile, accounts, transactions, categories, budgets and password vault, including records you deleted earlier in the app.</li>
          <li>We email you to confirm when it is done.</li>
          <li>Copies in backups are overwritten in the normal backup cycle. We keep only what the law requires, and security records without your financial data for a limited time to protect the service.</li>
        </LegalList>
        <p>Deletion is permanent. If you might want your records later, keep your own copy first.</p>
      </LegalSection>

      <LegalSection title="Signed in with Google or Facebook?">
        <p>
          Deleting your EntraSave account also deletes the information we received from Google or Facebook. You can also
          remove EntraSave&apos;s access in your Google Account (Security, then Third-party connections) or in Facebook
          (Settings, then Apps and websites). Removing access stops future sign-ins but does not delete data already in
          EntraSave, so send the email above as well.
        </p>
      </LegalSection>

      <LegalSection title="Delete only some data">
        <p>
          You can delete individual transactions, accounts, categories, budgets and vault entries yourself in the app.
          Resetting the password vault deletes every vault entry. See the{' '}
          <InlineLink to="/privacy">Privacy Policy</InlineLink> for how long deleted items are kept.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
