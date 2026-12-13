import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Brand } from '@/components/brand';
import { LEGAL_UPDATED, LEGAL_UPDATED_ISO, SUPPORT_EMAIL, usePageMeta, type PublicPath } from '@/lib/seo';

/**
 * Shared chrome for the legal pages. The revision date lives in lib/seo.ts so
 * every page, and the sitemap, show the same one.
 */
export function LegalPage({
  path,
  title,
  summary,
  children,
}: {
  path: PublicPath;
  title: string;
  summary: string;
  children: ReactNode;
}) {
  usePageMeta(path);
  return (
    <div className="min-h-screen bg-page text-ink">
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-3 sm:px-6">
          <Brand />
          <Link to="/" className="inline-flex min-h-11 items-center text-sm font-medium text-ink-2 hover:text-money">Back to home</Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 py-10 sm:px-6 sm:py-16">
        <article className="rounded-3xl border border-line bg-card p-6 shadow-panel sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-money">Legal</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-ink-2 sm:text-base">{summary}</p>
          <p className="mt-3 text-xs text-muted">Last updated: <time dateTime={LEGAL_UPDATED_ISO}>{LEGAL_UPDATED}</time></p>
          <div className="mt-10 space-y-8 text-sm leading-7 text-ink-2 sm:text-base">{children}</div>
          <p className="mt-10 border-t border-line pt-6 text-sm text-muted">
            Questions? Email <MailLink /> and we&apos;ll get back to you.
          </p>
        </article>
      </main>

      <footer className="border-t border-line bg-card">
        <nav className="mx-auto flex max-w-4xl flex-wrap gap-x-5 px-5 py-4 text-sm text-ink-2 sm:px-6" aria-label="Legal">
          <Link to="/privacy" className="inline-flex min-h-11 items-center hover:text-money">Privacy</Link>
          <Link to="/terms" className="inline-flex min-h-11 items-center hover:text-money">Terms</Link>
          <Link to="/cookies" className="inline-flex min-h-11 items-center hover:text-money">Cookies</Link>
          <Link to="/data-deletion" className="inline-flex min-h-11 items-center hover:text-money">Data deletion</Link>
        </nav>
      </footer>
    </div>
  );
}

export function LegalSection({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6">
      <h2 className="text-lg font-semibold text-ink sm:text-xl">{title}</h2>
      <div className="mt-2 space-y-3">{children}</div>
    </section>
  );
}

export function LegalSubheading({ children }: { children: ReactNode }) {
  return <h3 className="pt-2 font-semibold text-ink">{children}</h3>;
}

export function LegalList({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-5 marker:text-money">{children}</ul>;
}

export function MailLink({ subject }: { subject?: string }) {
  const href = `mailto:${SUPPORT_EMAIL}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`;
  return <a href={href} className="font-medium text-money underline underline-offset-2">{SUPPORT_EMAIL}</a>;
}

export function InlineLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className="font-medium text-money underline underline-offset-2">{children}</Link>;
}
