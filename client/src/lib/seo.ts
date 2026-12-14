import { useEffect } from 'react';

/**
 * Search, social and AI-crawler metadata for the public pages. One source of
 * truth: the build-time prerender (src/prerender-entry.tsx) writes these tags
 * into each page's static HTML, and usePageMeta() keeps them in step during
 * client-side navigation.
 */
export const SITE_URL = 'https://entrasave.com';
export const SITE_NAME = 'EntraSave';
export const SUPPORT_EMAIL = 'support@entrasave.com';
/** Public TestFlight link for the iPhone app beta (Apple's beta app). Replace with the App Store link at launch. */
export const IOS_BETA_URL = 'https://testflight.apple.com/join/t1c25NRV';
export const OG_IMAGE = `${SITE_URL}/og-image.png`;

/** Date the legal pages were last revised. Shown on each page and used as the sitemap lastmod. */
export const LEGAL_UPDATED_ISO = '2026-12-14';
export const LEGAL_UPDATED = '14 December 2026';

export type PublicPath = '/' | '/privacy' | '/terms' | '/cookies' | '/data-deletion';

export interface PageMeta {
  title: string;
  description: string;
}

export const PUBLIC_PAGES: Record<PublicPath, PageMeta> = {
  '/': {
    title: 'EntraSave: Free Personal Finance and Budget Tracker',
    description: 'Free personal finance tracker. See all your accounts in one place, set monthly category budgets and track spending across currencies. No bank login needed.',
  },
  '/privacy': {
    title: 'Privacy Policy | EntraSave',
    description: 'How EntraSave collects, uses, stores and protects your personal and financial information, and your rights under the Philippine Data Privacy Act of 2012.',
  },
  '/terms': {
    title: 'Terms of Service | EntraSave',
    description: 'The terms that apply when you create an account with or use EntraSave, the free personal finance and budget tracker.',
  },
  '/cookies': {
    title: 'Cookie Policy | EntraSave',
    description: 'The cookies and browser storage EntraSave uses: essential sign-in and security cookies only. No advertising or analytics cookies.',
  },
  '/data-deletion': {
    title: 'Delete Your Account and Data | EntraSave',
    description: 'Delete your EntraSave account and all its data yourself, straight away, including data linked to Google, Facebook or Apple sign-in. Or ask us by email.',
  },
};

export const PUBLIC_PATHS = Object.keys(PUBLIC_PAGES) as PublicPath[];

export function canonicalUrl(path: string): string {
  return path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`;
}

/** Keeps title, description, canonical and social tags current after client-side navigation. */
export function usePageMeta(path: PublicPath): void {
  useEffect(() => {
    const { title, description } = PUBLIC_PAGES[path];
    const url = canonicalUrl(path);
    document.title = title;
    setAttr('meta[name="description"]', 'content', description);
    setAttr('link[rel="canonical"]', 'href', url);
    setAttr('meta[property="og:title"]', 'content', title);
    setAttr('meta[property="og:description"]', 'content', description);
    setAttr('meta[property="og:url"]', 'content', url);
    setAttr('meta[name="twitter:title"]', 'content', title);
    setAttr('meta[name="twitter:description"]', 'content', description);
  }, [path]);
}

function setAttr(selector: string, attr: string, value: string): void {
  document.head.querySelector(selector)?.setAttribute(attr, value);
}
