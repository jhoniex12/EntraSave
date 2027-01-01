import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/auth-context';
import { Brand } from '@/components/brand';
import { ThemeSelector } from '@/components/theme-selector';
import { IOS_BETA_URL, usePageMeta } from '@/lib/seo';
import { BalancePreview } from './balance-preview';

const NAV = [
  ['#features', 'Features'],
  ['#how', 'How it works'],
  ['#security', 'Security'],
  ['#faq', 'FAQ'],
];

const FEATURES = [
  {
    title: 'All your accounts',
    description: 'See your cash, savings and everyday balances together.',
    icon: 'M20 9V7H5a2 2 0 0 1 0-4h13v4M3 5v13a2 2 0 0 0 2 2h15v-4m1-5h-5a2.5 2.5 0 0 0 0 5h5zM16.5 13.5h.1',
  },
  {
    title: 'Smarter budgets',
    description: 'Set monthly limits and see when you’re close to overspending.',
    icon: 'M10 3a9 9 0 1 0 11 11H10zM14 2v8h8a9 9 0 0 0-8-8Z',
  },
  {
    title: 'Spending insights',
    description: 'Spot patterns in your income and expenses throughout the year.',
    icon: 'M4 21v-6m7 6V11m7 10V8M3 10l6-5 4 2 7-5m-5 0h5v5',
  },
  {
    title: 'Multiple currencies',
    description: 'Keep each account in its own currency and see totals in yours.',
    icon: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18M12 3c-5.5 5-5.5 13 0 18 5.5-5 5.5-13 0-18Z',
  },
];

/** Also published as FAQPage structured data (src/prerender-entry.tsx), so keep answers factual. */
export const LANDING_FAQ = [
  ['Is EntraSave free?', 'Yes. EntraSave is free to use and you don’t need a credit card to sign up. If paid features are ever added, you’ll be told the price before anything is charged.'],
  ['Do I need to link my bank?', 'No. Add each account with a starting balance, then enter income, expenses and transfers yourself. You never need to enter your bank login.'],
  ['Can I use EntraSave on my phone?', 'Yes. The EntraSave iPhone app is in public beta through Apple’s TestFlight app, and you can also sign in from any phone’s browser. The same account works on your phone and your computer.'],
  ['How do currency conversions work?', 'Each account keeps its own currency. Choose a base currency in Settings and EntraSave estimates totals across accounts using European Central Bank reference rates. Individual transactions stay in their original currency.'],
  ['What happens when I reach a budget limit?', 'EntraSave highlights categories that are close to or over their monthly limits. You can open a category to review the transactions behind the total.'],
  ['Who can see my financial data?', 'Only you, unless you choose to share an account. Your records are private to your account, stored on servers in Singapore and never sold. EntraSave shows no ads and uses no analytics or advertising cookies.'],
  ['Can I share an account with someone?', 'Yes, view only. Create an invite link for one account and send it to another EntraSave user. Once they accept, they can see that account’s balance and transactions but can’t change anything, and they see none of your other accounts. You can remove them at any time, and they can leave.'],
  ['What is the password vault?', 'A private place to keep website logins. Entries are encrypted in your browser before they are saved and unlock with a 6-digit PIN. Repeated wrong PINs lock the vault for a while.'],
] as const;

const CONTAINER = 'mx-auto w-full max-w-[1256px] px-5 sm:px-10';
const PRIMARY = 'inline-flex items-center justify-center gap-3 rounded-full bg-forest font-semibold text-on-forest shadow-panel transition hover:bg-forest/90 motion-safe:hover:-translate-y-0.5';
const HEADING = 'text-balance text-[clamp(2rem,3.7vw,3.25rem)] font-semibold leading-[1.08] tracking-[-0.05em]';

function Icon({ path, className = 'size-6' }: { path: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

function SiteHeader() {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const links = NAV.map(([href, label]) => (
    <a key={href} href={href} onClick={() => setOpen(false)} className="flex min-h-11 items-center hover:text-money">{label}</a>
  ));
  const accountAction = user
    ? <button type="button" onClick={() => { setOpen(false); void signOut(); }} className="min-h-11 hover:text-money">Sign out</button>
    : <Link to="/sign-in" className="inline-flex min-h-11 items-center hover:text-money">Sign in</Link>;

  return (
    <header
      className="relative z-20"
      onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    >
      <div className={`${CONTAINER} flex h-[76px] max-[359px]:px-3 items-center justify-between text-[15px] font-semibold sm:h-[88px]`}>
        <Brand />
        <nav aria-label="Main" className="hidden gap-7 font-medium min-[960px]:flex lg:gap-10">{links}</nav>
        <div className="flex items-center gap-1 sm:gap-5">
          <ThemeSelector />
          <div className="whitespace-nowrap text-sm sm:text-[15px]">{accountAction}</div>
          <Link to={user ? '/dashboard' : '/sign-up'} className={`${PRIMARY} hidden min-h-11 px-6 sm:inline-flex`}>
            {user ? 'Dashboard' : 'Get started'}
          </Link>
          <button type="button" aria-label="Navigation menu" aria-expanded={open} aria-controls="mobile-links" onClick={event => { event.currentTarget.focus(); setOpen(!open); }} className="grid size-11 place-items-center min-[960px]:hidden">
            <Icon path={open ? 'M5 5l14 14M5 19 19 5' : 'M3 6h18M3 12h18M3 18h18'} />
          </button>
        </div>
      </div>
      {open && (
        <nav id="mobile-links" aria-label="Mobile" className="absolute inset-x-4 top-full rounded-2xl border border-line bg-card px-6 py-4 font-medium shadow-pop min-[960px]:hidden">
          {links}
        </nav>
      )}
    </header>
  );
}

function GetStarted() {
  const { user } = useAuth();
  return (
    <Link to={user ? '/dashboard' : '/sign-up'} className={`${PRIMARY} min-h-[50px] px-4 text-sm sm:min-h-14 sm:px-7 sm:text-base`}>
      {user ? 'Open dashboard' : 'Get started free'}
      <Icon path="M4 12h16m-7-7 7 7-7 7" className="size-5" />
    </Link>
  );
}

export function LandingPage() {
  const { user } = useAuth();
  usePageMeta('/');
  return (
    <div className="min-h-screen bg-card text-ink">
      <div className="relative isolate bg-page">
        <div className="lake absolute inset-0 -z-10" aria-hidden="true" />
        <SiteHeader />
        <section className={`${CONTAINER} grid items-start gap-7 pb-36 pt-6 sm:pt-10 min-[960px]:min-h-[clamp(580px,46vw,678px)] min-[960px]:grid-cols-2 min-[960px]:gap-0 min-[960px]:pb-28 min-[960px]:pt-[clamp(44px,4.5vw,78px)]`}>
          <div className="text-center min-[960px]:text-left">
            <h1 className="text-[clamp(2.65rem,13vw,4.8rem)] font-semibold leading-[1.04] tracking-[-0.055em] min-[960px]:text-[clamp(4rem,6.2vw,5.5rem)]">
              Your money,<br />
              <em className="font-serif font-medium tracking-[-0.055em] text-money">made simple.</em>
            </h1>
            <p className="mx-auto mt-6 max-w-[28rem] text-balance leading-relaxed text-ink-2 sm:text-[19px] min-[960px]:mx-0">
              Track your accounts, manage budgets and see where your money goes, all in one place.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 sm:gap-6 min-[960px]:justify-start">
              <GetStarted />
              <a href="#how" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold hover:text-money sm:text-base">
                <Icon path="M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM12 7.5v9m-4-4 4 4 4-4" />
                How it works
              </a>
            </div>
            {!user && (
              <p className="mt-3 flex items-center justify-center gap-2 text-[13px] text-ink-2 min-[960px]:justify-start">
                <Icon path="M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM8.5 12l2.5 2.5 5-5" className="size-[17px] text-money" />
                No credit card required
              </p>
            )}
          </div>
          <BalancePreview />
        </section>
      </div>

      <main>
        <section id="features" aria-label="Features" className={`${CONTAINER} grid gap-y-9 py-12 sm:grid-cols-2 sm:py-16 lg:grid-cols-4`}>
          {FEATURES.map(({ title, description, icon }) => (
            <div key={title} className="flex gap-4 sm:block sm:px-6 sm:even:border-l sm:even:border-line lg:border-l lg:border-line lg:px-9 lg:first:border-0 lg:first:pl-0 lg:last:pr-0">
              <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-chart/10 text-money">
                <Icon path={icon} className="size-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold tracking-[-0.035em] sm:mt-4">{title}</h2>
                <p className="mt-1.5 max-w-[30ch] text-[15px] leading-relaxed text-ink-2">{description}</p>
              </div>
            </div>
          ))}
        </section>

        <section id="how" className="bg-page">
          <div className={`${CONTAINER} grid items-center gap-12 py-16 lg:grid-cols-2 lg:gap-20 lg:py-24`}>
            <div>
              <p className="mb-4 text-sm font-bold text-money">How it works</p>
              <h2 className={HEADING}>Plan your month</h2>
              <ol className="mt-8 space-y-6">
                {[
                  ['Add your accounts', 'Give each account a name, a starting balance and a currency.'],
                  ['Record your spending', 'Log transactions as you go. Use categories that fit your day-to-day life.'],
                  ['Check your limits', 'Set a budget for each category and see how much you have left as the month goes on.'],
                ].map(([title, body], i) => (
                  <li key={title} className="flex gap-4">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full border border-money/25 text-sm font-semibold text-money">{i + 1}</span>
                    <div>
                      <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
                      <p className="mt-1 leading-relaxed text-ink-2">{body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <BudgetExample />
          </div>
        </section>

        <section id="security" className={`${CONTAINER} grid gap-10 py-16 lg:grid-cols-2 lg:gap-20 lg:py-24`}>
          <div>
            <Icon path="M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM8.5 12l2.5 2.5 5-5" className="mb-5 size-10 text-money" />
            <h2 className={HEADING}>Privacy and security</h2>
            <p className="mt-5 max-w-md leading-relaxed text-ink-2">
              Your accounts and transactions are private to your login. Sign in with email, Google, Facebook or Apple and start tracking without connecting your bank.
            </p>
            <Link to="/privacy" className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-money hover:underline">
              Read our privacy policy <Icon path="M4 12h16m-7-7 7 7-7 7" className="size-5" />
            </Link>
          </div>
          <div id="faq" className="scroll-mt-10">
            <h2 className="mb-4 text-2xl font-semibold tracking-tight">Frequently asked questions</h2>
            {LANDING_FAQ.map(([question, answer]) => (
              <details key={question} className="group border-b border-line">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-5 py-5 font-semibold [&::-webkit-details-marker]:hidden">
                  {question}
                  <Icon path="M4 12h16M12 4v16" className="size-5 shrink-0 text-money group-open:rotate-45" />
                </summary>
                <p className="pb-5 leading-relaxed text-ink-2">{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section id="iphone" aria-labelledby="iphone-heading" className={`${CONTAINER} pb-16 lg:pb-24`}>
          <div className="flex flex-col items-center gap-6 rounded-[28px] border border-line bg-page p-7 text-center sm:p-10 lg:flex-row lg:justify-between lg:text-left">
            <div className="flex flex-col items-center gap-5 lg:flex-row">
              <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-chart/10 text-money">
                <Icon path="M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM11 18.5h2" className="size-8" />
              </div>
              <div>
                <h2 id="iphone-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">EntraSave for iPhone</h2>
                <p className="mt-2 max-w-xl leading-relaxed text-ink-2">
                  Now in public beta. Install it with Apple’s free TestFlight app, then sign in with your EntraSave account.
                </p>
              </div>
            </div>
            <a href={IOS_BETA_URL} target="_blank" rel="noopener noreferrer" className={`${PRIMARY} min-h-[50px] shrink-0 px-6 text-sm sm:min-h-14 sm:px-7 sm:text-base`}>
              Get the iPhone app (beta)
              <Icon path="M7 17 17 7M8 7h9v9" className="size-5" />
            </a>
          </div>
        </section>

        <section className="bg-soft py-16 text-center">
          <h2 className={`${HEADING} mb-7 px-5`}>See where your money goes.</h2>
          <GetStarted />
        </section>
      </main>
      <footer className={`${CONTAINER} flex flex-wrap items-center justify-between gap-5 py-9`}>
        <Brand />
        <nav aria-label="Legal" className="flex flex-wrap gap-x-5 text-sm text-ink-2">
          {[['privacy', 'Privacy'], ['terms', 'Terms'], ['cookies', 'Cookies'], ['data-deletion', 'Data deletion']].map(([to, label]) => (
            <Link key={to} to={'/' + to} className="inline-flex min-h-11 items-center hover:text-money">{label}</Link>
          ))}
        </nav>
        <p className="text-sm text-muted">© {new Date().getFullYear()} EntraSave</p>
      </footer>
    </div>
  );
}

function BudgetExample() {
  return (
    <figure id="budgets" className="rounded-3xl border border-line bg-card p-6 shadow-panel sm:p-9">
      <figcaption className="text-xl font-semibold tracking-tight">Example monthly budget</figcaption>
      <p className="mt-4 text-sm text-muted"><strong className="text-3xl font-semibold tracking-tight text-ink">$2,720</strong> of $4,000 spent</p>
      <ul className="mt-7 space-y-6 border-t border-line pt-6">
        {[
          { name: 'Housing', amount: '$1,600 / $2,400', used: 67 },
          { name: 'Groceries', amount: '$680 / $800', used: 85 },
          { name: 'Transport', amount: '$260 / $400', used: 65 },
          { name: 'Dining out', amount: '$180 / $400', used: 45 },
        ].map(({ name, amount, used }) => (
          <li key={name}>
            <div className="mb-2 flex flex-wrap justify-between gap-1 text-sm font-semibold">
              {name}<span className="font-medium text-ink-2 tnum">{amount}</span>
            </div>
            <div className="rounded-full bg-soft">
              <div className={`h-2 rounded-full ${used >= 80 ? 'bg-warn' : 'bg-chart'}`} style={{ width: used + '%' }} />
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-6 rounded-xl bg-warn/10 px-4 py-3 text-sm">You’ve used 85% of your grocery budget. <strong>$120 left.</strong></p>
    </figure>
  );
}
