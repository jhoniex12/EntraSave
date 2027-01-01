import { InlineLink, LegalList, LegalPage, LegalSection, MailLink } from '@/components/legal-page';

export function TermsPage() {
  return (
    <LegalPage
      path="/terms"
      title="Terms of Service"
      summary="These terms are the agreement between you and EntraSave when you create an account or use the service. Please read them together with our Privacy Policy."
    >
      <LegalSection title="1. Agreeing to these terms">
        <p>
          By creating an account or using EntraSave, you agree to these terms and to the{' '}
          <InlineLink to="/privacy">Privacy Policy</InlineLink>. If you do not agree, do not use EntraSave.
        </p>
      </LegalSection>

      <LegalSection title="2. What EntraSave is">
        <p>EntraSave is a personal finance tracker. It lets you:</p>
        <LegalList>
          <li>keep accounts with opening balances, each in its own currency;</li>
          <li>record income, expenses and transfers between your accounts;</li>
          <li>organise transactions into income and expense categories;</li>
          <li>set monthly budgets per category and see when you are near or over them;</li>
          <li>view monthly and yearly summaries, with totals estimated in a base currency you choose; and</li>
          <li>store website logins in a password vault encrypted in your browser and unlocked with a PIN.</li>
        </LegalList>
        <p>
          EntraSave does not connect to your bank and does not move money. It is not a bank, payment service, accountant
          or financial, tax, investment or legal adviser.
        </p>
      </LegalSection>

      <LegalSection title="3. Who can use EntraSave">
        <p>You must be at least 18 years old and able to enter into a binding agreement. You may use EntraSave only for your own personal, lawful purposes.</p>
      </LegalSection>

      <LegalSection title="4. Your account">
        <LegalList>
          <li>You can sign up with email and a password, or with Google, Facebook or Apple, on the website or in the iPhone app.</li>
          <li>Give accurate information and keep your password, PIN and sign-in accounts secure.</li>
          <li>You are responsible for activity in your account. Tell us straight away at <MailLink subject="Unauthorised account access" /> if you think someone else has accessed it.</li>
        </LegalList>
      </LegalSection>

      <LegalSection title="5. Your data">
        <p>
          You own the information you enter. You allow us to store, process, back up and display it only to provide and
          protect EntraSave for you, as described in the Privacy Policy.
        </p>
        <p>
          You are responsible for the accuracy of what you enter. Balances, budgets and summaries are calculated from your
          entries, and currency conversions are estimates based on published reference rates. They are not suitable for
          tax, accounting or legal purposes without your own checks. Keep your own copies of records that matter to you.
        </p>
        <p>
          You can share an account, view only, with other EntraSave users you invite. Share only with people you trust,
          and only accounts you are entitled to share. Anyone who sees a shared account may remember or copy what they
          see, so removing them stops future access but cannot undo what they have already seen. Information in an
          account someone shares with you belongs to them: use it only for the purpose they shared it for.
        </p>
      </LegalSection>

      <LegalSection title="6. Password vault">
        <p>
          Vault entries are encrypted in your browser and unlocked with your PIN. If you forget your PIN, we cannot recover
          your entries. Resetting the vault permanently deletes them. Repeated wrong PINs lock the vault for increasing
          periods of time.
        </p>
      </LegalSection>

      <LegalSection title="7. No financial advice">
        <p>
          Nothing in EntraSave is financial, investment, tax, accounting or legal advice. Consider getting professional
          advice before making important financial decisions.
        </p>
      </LegalSection>

      <LegalSection title="8. Acceptable use">
        <p>You must not:</p>
        <LegalList>
          <li>use EntraSave for anything illegal, fraudulent or harmful;</li>
          <li>try to access another person&apos;s account or data;</li>
          <li>upload malicious code or interfere with the security or operation of the service;</li>
          <li>probe, scan or overload the service, or use automated tools to access it in a way that harms it; or</li>
          <li>copy, resell or reverse engineer the service, except where the law allows it.</li>
        </LegalList>
      </LegalSection>

      <LegalSection title="9. Price">
        <p>
          EntraSave is currently free. If we introduce paid features, we will show the price and terms before you are
          charged, and you will not be charged unless you choose to sign up for them.
        </p>
      </LegalSection>

      <LegalSection title="10. Availability and changes">
        <p>
          We work to keep EntraSave available and secure, but we do not promise it will always be available or error-free.
          It may be interrupted for maintenance, updates, outages or problems with services we rely on. We may change or
          remove features. If we decide to shut EntraSave down, we will give you at least 30 days&apos; notice so you can
          copy your information.
        </p>
      </LegalSection>

      <LegalSection title="11. Ending your account">
        <p>
          You can stop using EntraSave at any time and delete your account yourself in Manage account. Deletion is
          immediate and permanent. See the <InlineLink to="/data-deletion">data deletion instructions</InlineLink>.
        </p>
        <p>
          We may suspend or close an account if it breaks these terms, puts the service or other users at risk, or if the
          law requires it. Where it is reasonable and lawful, we will tell you why first.
        </p>
      </LegalSection>

      <LegalSection title="12. Our intellectual property">
        <p>The EntraSave name, logo, software and design belong to EntraSave and its licensors. These terms do not give you any rights to them beyond using the service.</p>
      </LegalSection>

      <LegalSection title="13. Disclaimer">
        <p>
          EntraSave is provided &quot;as is&quot; and &quot;as available&quot;. To the extent the law allows, we do not
          guarantee that it will meet your needs, that calculations or exchange-rate estimates will always be accurate, or
          that data will never be lost.
        </p>
      </LegalSection>

      <LegalSection title="14. Limitation of liability">
        <p>
          To the extent the law allows, EntraSave is not liable for indirect or consequential losses, or for lost profits,
          savings or data, arising from your use of the service. Our total liability to you for any claim is limited to the
          greater of the amount you paid us in the 12 months before the claim and ₱5,000.
        </p>
        <p>
          Nothing in these terms limits liability for fraud, gross negligence or wilful misconduct, or any right you have
          under the Consumer Act of the Philippines or other law that cannot be excluded by agreement.
        </p>
      </LegalSection>

      <LegalSection title="15. Indemnity">
        <p>
          If you break these terms or the law while using EntraSave and that causes a claim against us, you agree to cover
          our reasonable losses and costs from that claim.
        </p>
      </LegalSection>

      <LegalSection title="16. Changes to these terms">
        <p>
          We may update these terms. We will change the date at the top of this page and, for material changes, tell you in
          the app before they take effect. If you keep using EntraSave after that, the new terms apply.
        </p>
      </LegalSection>

      <LegalSection title="17. Governing law and disputes">
        <p>
          These terms are governed by the laws of the Republic of the Philippines. Please contact us first so we can try to
          resolve any problem informally. If we cannot, disputes will be decided by the courts of the Philippines, without
          affecting any mandatory consumer rights you have where you live.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
