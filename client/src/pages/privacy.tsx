import { InlineLink, LegalList, LegalPage, LegalSection, LegalSubheading, MailLink } from '@/components/legal-page';

export function PrivacyPage() {
  return (
    <LegalPage
      path="/privacy"
      title="Privacy Policy"
      summary="This policy explains what personal information EntraSave collects, why, who it is shared with, how long it is kept and the rights you have under the Philippine Data Privacy Act of 2012 (Republic Act No. 10173)."
    >
      <LegalSection title="Who we are">
        <p>
          EntraSave (&quot;EntraSave&quot;, &quot;we&quot;, &quot;us&quot;) is a personal finance tracker available at
          entrasave.com. EntraSave is operated from the Philippines and is the personal information controller for the
          information described in this policy.
        </p>
        <p>
          For any privacy question or request, including requests to our data protection officer, email <MailLink subject="Privacy request" />.
        </p>
      </LegalSection>

      <LegalSection title="Information we collect">
        <LegalSubheading>Account information you give us</LegalSubheading>
        <LegalList>
          <li>Email address and, if you add one, a display name.</li>
          <li>Your password, if you sign up with email. We store only a one-way hash of it, never the password itself.</li>
          <li>Your preferences, such as your base currency.</li>
        </LegalList>

        <LegalSubheading>Information from Google, Facebook or Apple</LegalSubheading>
        <p>
          If you choose to sign in with Google or Facebook, we receive your account identifier with that provider, your
          email address, your name and a link to your profile picture. We ask only for basic sign-in permissions
          (Google: <em>openid, email, profile</em>; Facebook: <em>email, public_profile</em>). We cannot see your Gmail,
          Google Drive, contacts, posts, friends or any other data in those accounts.
        </p>
        <p>
          If you choose to sign in with Apple, we receive your Apple account identifier for EntraSave and your email
          address, which may be a private relay address if you choose Hide My Email. On the first sign-in, Apple may
          also share the name you choose to give. We cannot see anything else in your Apple account.
        </p>

        <LegalSubheading>Financial records you enter</LegalSubheading>
        <p>EntraSave does not connect to banks. It only holds what you type in:</p>
        <LegalList>
          <li>Accounts: name, type, currency, opening balance and whether the account is archived.</li>
          <li>Transactions and transfers: amount, currency, date, account, category, description and notes.</li>
          <li>Categories, monthly budgets and any starting balances you set for a month.</li>
          <li>Calendar notes and reminders: the date, title, optional details, whether the note repeats monthly and the days you mark it done.</li>
        </LegalList>

        <LegalSubheading>Shared accounts</LegalSubheading>
        <p>
          If you share an account, we record who it is shared with and when, and the invite links you create. We store
          only a scrambled (hashed) form of each link, which works once and expires after 7 days.
        </p>

        <LegalSubheading>Password vault</LegalSubheading>
        <p>
          If you use the password vault, each entry is encrypted in your browser before it is sent to us, so we store
          only encrypted data. To check your 6-digit PIN without storing it, we keep a protected verifier and a count of
          wrong attempts so we can lock the vault after repeated failures.
        </p>

        <LegalSubheading>Security and technical information</LegalSubheading>
        <p>
          When you use EntraSave, our servers record your IP address, browser and device type (user agent), and the time
          and type of security-relevant actions, such as sign-ins, sign-outs and account changes. We use this to keep
          accounts secure, limit abuse and investigate problems. These records never contain your password or the amounts
          you enter.
        </p>

        <LegalSubheading>Stored only in your browser</LegalSubheading>
        <p>
          Your light, dark or system theme choice is saved in your browser&apos;s local storage and is not sent to us.
          See the <InlineLink to="/cookies">Cookie Policy</InlineLink>.
        </p>
      </LegalSection>

      <LegalSection title="How we use your information">
        <LegalList>
          <li><strong>To provide EntraSave:</strong> to create and run your account, store your records and show your balances, budgets and summaries. We need this information to provide the service you signed up for.</li>
          <li><strong>To keep EntraSave secure:</strong> to authenticate you, prevent fraud and abuse, enforce rate limits and investigate incidents. This is in our and our users&apos; legitimate interest.</li>
          <li><strong>To meet legal obligations:</strong> for example, responding to lawful requests from authorities.</li>
          <li><strong>To help you:</strong> to answer your questions and handle your privacy requests.</li>
        </LegalList>
        <p>
          We do not sell your personal information, show advertising, use analytics or advertising cookies, or use your
          financial records to profile you. We do not make automated decisions that have legal or similarly significant
          effects on you.
        </p>
      </LegalSection>

      <LegalSection title="Who we share it with">
        <p>We share personal information only with these parties, and only as much as they need:</p>
        <LegalList>
          <li><strong>Our hosting provider</strong>, which runs the servers and database that store EntraSave data in Singapore.</li>
          <li><strong>Cloudflare</strong>, which delivers the website and protects it from attacks. It processes your IP address and request details when you visit.</li>
          <li><strong>Google, Facebook or Apple</strong>, only if you choose to sign in with them, to complete the sign-in. If you delete an account that uses Sign in with Apple, we may also ask Apple to end EntraSave&apos;s access.</li>
          <li><strong>People you share an account with</strong>, only if you choose to. They see that account&apos;s name, type, currency, balance and transactions (amount, date, description and category name, but not your notes), plus your name and email. You see their name and email in the list of people with access. They see none of your other accounts or data, and they cannot change anything. You can remove them at any time, and they can leave. If someone shares an account with you, they see your name and email the same way.</li>
          <li><strong>Authorities</strong>, if the law requires it or to protect the rights, property or safety of EntraSave, our users or others.</li>
          <li><strong>A successor</strong>, if EntraSave is transferred to another operator. They must continue to protect your information under this policy, and we will tell you before that happens.</li>
        </LegalList>
        <p>
          To estimate totals across currencies, our servers download published European Central Bank reference rates.
          No personal information is sent in that request.
        </p>
      </LegalSection>

      <LegalSection title="International transfers">
        <p>
          EntraSave data is stored on servers in Singapore, and Cloudflare may process traffic in other countries close to
          where you connect. When your information is transferred outside the Philippines, we remain responsible for it
          and use providers that are bound to protect it to a standard comparable to Philippine law.
        </p>
      </LegalSection>

      <LegalSection title="How we protect it">
        <LegalList>
          <li>All connections use HTTPS.</li>
          <li>Passwords are stored as one-way hashes.</li>
          <li>On the website, your sign-in session is held in a secure cookie that page scripts cannot read, and it expires after a limited time.</li>
          <li>In the iPhone app, your sign-in is kept in the iPhone&apos;s Keychain on that device only, and lasts up to 30 days or until you sign out.</li>
          <li>Every request is checked so that you can reach only your own records.</li>
          <li>Repeated failed sign-in and PIN attempts are limited.</li>
          <li>Password vault entries are encrypted in your browser before they are stored.</li>
        </LegalList>
        <p>
          No system is perfectly secure. If a personal data breach is likely to put you at risk, we will notify you and the
          National Privacy Commission as the law requires.
        </p>
      </LegalSection>

      <LegalSection title="The iPhone app">
        <p>
          The EntraSave iPhone app uses the same account and the same records as the website; nothing extra is
          collected. It keeps only your sign-in on the phone. While the app is in beta, it is installed through
          Apple&apos;s TestFlight. Under Apple&apos;s terms, TestFlight may share with us crash reports, your device
          model and iOS version, and any feedback or screenshots you choose to send. The app shows no ads and has no
          analytics.
        </p>
      </LegalSection>

      <LegalSection title="How long we keep it">
        <LegalList>
          <li>We keep your account and records while your account is open.</li>
          <li>Some records you delete in the app, such as transactions and accounts, disappear from your view straight away but stay in our database marked as deleted until your EntraSave account is deleted. Password vault entries and calendar notes you delete are removed immediately.</li>
          <li>When you delete your EntraSave account yourself, your account and all of its records, including the ones marked as deleted, are erased straight away. If you ask us by email instead, we do it within 30 days. Copies in backups are overwritten in the normal backup cycle.</li>
          <li>Security records are kept only as long as needed to protect the service and investigate misuse.</li>
          <li>A share ends, and its record is removed, when either person ends it, when the shared account is deleted, or when either person deletes their EntraSave account. Archiving a shared account hides it from the people it is shared with.</li>
        </LegalList>
        <p>See <InlineLink to="/data-deletion">how to delete your account</InlineLink>.</p>
      </LegalSection>

      <LegalSection title="Your rights">
        <p>Under the Data Privacy Act of 2012 you have the right to:</p>
        <LegalList>
          <li>be informed about how your personal information is processed;</li>
          <li>access your personal information;</li>
          <li>correct inaccurate or incomplete information;</li>
          <li>object to processing, and to have your information erased or blocked;</li>
          <li>get a copy of your information in a commonly used electronic format (data portability);</li>
          <li>be paid damages for harm caused by unlawful processing; and</li>
          <li>file a complaint with the National Privacy Commission (<a href="https://privacy.gov.ph" className="font-medium text-money underline underline-offset-2" rel="noopener noreferrer" target="_blank">privacy.gov.ph</a>).</li>
        </LegalList>
        <p>
          You can view and correct most of your information directly in the app. For anything else, email <MailLink subject="Privacy request" />
          from the address on your account. We may ask you to confirm the account is yours, and we aim to respond within 30 days.
        </p>
        <p>If you live outside the Philippines, you may also have rights under your local law. Contact us and we will help.</p>
      </LegalSection>

      <LegalSection title="Children">
        <p>EntraSave is for people aged 18 and over. We do not knowingly collect information from children. If you believe a child has created an account, contact us and we will delete it.</p>
      </LegalSection>

      <LegalSection title="Changes to this policy">
        <p>
          When we change this policy, we will update the date at the top of this page. If a change materially affects how
          we use your information, we will tell you in the app before it takes effect.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
