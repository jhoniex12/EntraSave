import { InlineLink, LegalList, LegalPage, LegalSection } from '@/components/legal-page';

const COOKIES = [
  {
    name: 'entrasave_session',
    purpose: 'Keeps you signed in. Page scripts cannot read it.',
    lasts: 'Up to 8 hours, or until you sign out',
  },
  {
    name: 'entrasave_oauth_google, entrasave_oauth_facebook, entrasave_oauth_apple',
    purpose: 'Protects Google, Facebook or Apple sign-in against forged requests. Set only while you sign in with that provider.',
    lasts: '10 minutes, removed once sign-in finishes',
  },
];

export function CookiesPage() {
  return (
    <LegalPage
      path="/cookies"
      title="Cookie Policy"
      summary="EntraSave uses only the cookies and browser storage it needs to sign you in, keep the service secure and remember your theme. We do not use advertising or analytics cookies, so there is nothing to opt out of."
    >
      <LegalSection title="Essential cookies set by EntraSave">
        <div className="divide-y divide-line rounded-2xl border border-line">
          {COOKIES.map(({ name, purpose, lasts }) => (
            <dl key={name} className="grid gap-x-4 gap-y-1 p-4 text-sm sm:grid-cols-[7rem_1fr]">
              <dt className="text-muted">Name</dt>
              <dd className="break-words font-mono text-xs leading-6 text-ink">{name}</dd>
              <dt className="text-muted">Purpose</dt>
              <dd>{purpose}</dd>
              <dt className="text-muted">Lasts</dt>
              <dd>{lasts}</dd>
            </dl>
          ))}
        </div>
        <p>These cookies are strictly necessary. If you block them, signing in will not work.</p>
      </LegalSection>

      <LegalSection title="Cloudflare security cookies">
        <p>
          EntraSave is delivered through Cloudflare, which protects the site from bots and attacks. Cloudflare may set
          short-lived, strictly necessary security cookies such as <code className="font-mono text-xs">__cf_bm</code> or{' '}
          <code className="font-mono text-xs">cf_clearance</code>. They are not used for advertising or to track you across
          websites.
        </p>
      </LegalSection>

      <LegalSection title="Browser storage">
        <p>
          Your light, dark or system theme choice is saved in your browser&apos;s local storage under the key{' '}
          <code className="font-mono text-xs">theme</code>. It never leaves your device. You can clear it with your
          browser&apos;s site data settings.
        </p>
      </LegalSection>

      <LegalSection title="Google, Facebook and Apple sign-in">
        <p>
          If you choose to sign in with Google, Facebook or Apple, you are sent to that provider&apos;s website, which may set its
          own cookies under its own policies. EntraSave does not control those cookies.
        </p>
      </LegalSection>

      <LegalSection title="Managing cookies">
        <LegalList>
          <li>You can delete or block cookies in your browser settings. Blocking essential cookies will stop sign-in from working.</li>
          <li>If we ever add optional cookies, such as analytics, we will update this policy and ask for your consent first.</li>
        </LegalList>
        <p>For more about how we handle your information, read the <InlineLink to="/privacy">Privacy Policy</InlineLink>.</p>
      </LegalSection>
    </LegalPage>
  );
}
