/**
 * Build step: writes static HTML for the public pages so search engines, link
 * previews and AI assistants that do not run JavaScript see real content.
 *
 * Runs after `vite build` (client bundle in dist/) and
 * `vite build --ssr src/prerender-entry.tsx --outDir dist-ssr`.
 *
 * Output (served by public/web.config):
 *   dist/index.html            home page
 *   dist/<page>.html           privacy, terms, cookies, data-deletion
 *   dist/app.html              empty, noindex shell for signed-in routes and unknown URLs
 *   dist/sitemap.xml
 */
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const ssrDir = path.join(root, 'dist-ssr');

const entry = await import(pathToFileURL(path.join(ssrDir, 'prerender-entry.js')).href);
const template = await readFile(path.join(dist, 'index.html'), 'utf8');

const SEO_BLOCK = /<!-- seo:start[\s\S]*?<!-- seo:end -->/;
const ROOT_DIV = '<div id="root"></div>';
if (!SEO_BLOCK.test(template) || !template.includes(ROOT_DIV)) {
  throw new Error('prerender: dist/index.html is missing the seo markers or the empty root element');
}

const page = (head, body) => template.replace(SEO_BLOCK, () => head).replace(ROOT_DIV, () => `<div id="root">${body}</div>`);

for (const route of entry.PUBLIC_PATHS) {
  const file = route === '/' ? 'index.html' : `${route.slice(1)}.html`;
  await writeFile(path.join(dist, file), page(entry.headFor(route), entry.render(route)));
  console.log(`prerendered ${route} -> dist/${file}`);
}

await writeFile(path.join(dist, 'app.html'), page(entry.appShellHead(), ''));
await writeFile(path.join(dist, 'sitemap.xml'), entry.sitemap(new Date().toISOString().slice(0, 10)));
await rm(ssrDir, { recursive: true, force: true });
console.log('wrote dist/app.html and dist/sitemap.xml');
