import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { AuthProvider } from '@/auth/auth-context';
import { App } from '@/App';
import { LANDING_FAQ } from '@/pages/landing';
import {
  LEGAL_UPDATED_ISO, OG_IMAGE, PUBLIC_PAGES, PUBLIC_PATHS, SITE_NAME, SITE_URL, SUPPORT_EMAIL,
  canonicalUrl, type PublicPath,
} from '@/lib/seo';

/**
 * Build-time entry used only by scripts/prerender.mjs. It renders each public
 * page signed out, so crawlers, link previews and AI assistants that do not run
 * JavaScript still get the full content. The browser then starts the normal
 * single-page app over it (main.tsx).
 */
export { PUBLIC_PATHS };

export function render(path: PublicPath): string {
  return renderToString(
    <StrictMode>
      <StaticRouter location={path}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </StaticRouter>
    </StrictMode>,
  );
}

const esc = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const jsonLd = (data: object) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

/** Head tags for a prerendered public page. */
export function headFor(path: PublicPath): string {
  const { title, description } = PUBLIC_PAGES[path];
  const url = canonicalUrl(path);
  const tags = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta name="robots" content="index, follow, max-image-preview:large" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:locale" content="en_PH" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${OG_IMAGE}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="EntraSave: Your money, made simple." />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(description)}" />`,
    `<meta name="twitter:image" content="${OG_IMAGE}" />`,
  ];
  if (path === '/') tags.push(jsonLd(homeStructuredData()));
  return tags.join('\n    ');
}

/** Head for the app shell served to signed-in routes and unknown URLs: never indexed. */
export function appShellHead(): string {
  return [
    `<title>${SITE_NAME}</title>`,
    `<meta name="description" content="${esc(PUBLIC_PAGES['/'].description)}" />`,
    `<meta name="robots" content="noindex" />`,
  ].join('\n    ');
}

export function sitemap(buildDateIso: string): string {
  const urls = PUBLIC_PATHS.map((path) => {
    const lastmod = path === '/' ? buildDateIso : LEGAL_UPDATED_ISO;
    return `  <url><loc>${canonicalUrl(path)}</loc><lastmod>${lastmod}</lastmod></url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

function homeStructuredData() {
  const organization = {
    '@type': 'Organization',
    '@id': `${SITE_URL}/#organization`,
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    logo: `${SITE_URL}/icon-512.png`,
    email: SUPPORT_EMAIL,
    address: { '@type': 'PostalAddress', addressCountry: 'PH' },
    contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: SUPPORT_EMAIL },
  };
  return {
    '@context': 'https://schema.org',
    '@graph': [
      organization,
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        name: SITE_NAME,
        url: `${SITE_URL}/`,
        inLanguage: 'en',
        publisher: { '@id': `${SITE_URL}/#organization` },
      },
      {
        '@type': 'WebApplication',
        name: SITE_NAME,
        url: `${SITE_URL}/`,
        description: PUBLIC_PAGES['/'].description,
        applicationCategory: 'FinanceApplication',
        operatingSystem: 'Any (web browser)',
        browserRequirements: 'Requires JavaScript and a modern web browser.',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'PHP' },
        featureList: [
          'Track cash, savings and other accounts with opening balances',
          'Record income, expenses and transfers between accounts',
          'Keep each account in its own currency with estimated totals in a base currency',
          'Set monthly budgets per expense category with near- and over-budget alerts',
          'Monthly and yearly summaries, category breakdowns and trends',
          'Personal password vault encrypted in the browser and unlocked with a PIN',
          'Sign in with email, Google or Facebook',
          'Light and dark themes on desktop and mobile',
        ],
        publisher: { '@id': `${SITE_URL}/#organization` },
      },
      {
        '@type': 'FAQPage',
        mainEntity: LANDING_FAQ.map(([question, answer]) => ({
          '@type': 'Question',
          name: question,
          acceptedAnswer: { '@type': 'Answer', text: answer },
        })),
      },
    ],
  };
}
