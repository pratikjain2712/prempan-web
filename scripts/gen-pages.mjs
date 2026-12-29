// Writes one HTML file per inner page from index.html, each with its own
// <title>, description and data-page / data-root, so every page is a real
// address with its own metadata. Run before `vite` and `vite build`.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contentSitemapEntries } from './content-lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'src/site.ts'), 'utf8');
const tpl = readFileSync(join(root, 'index.html'), 'utf8');

// Pull the page entries out of site.ts (path, title, description, id).
const pages = [];
const re = /id: '([a-z0-9]+)',\s*path: '([^']*)',\s*title: '([^']*)',\s*description:\s*'([^']*)',\s*h1: '([^']*)',\s*lede: '([^']*)',\s*nav: '([^']*)'/g;
for (const m of src.matchAll(re))
  pages.push({ id: m[1], path: m[2], title: m[3], description: m[4], h1: m[5], lede: m[6], nav: m[7] });
if (pages.length < 9) throw new Error(`gen-pages: found only ${pages.length} pages in site.ts`);

// Launch address. Canonical tags and the sitemap use it.
const SITE = 'https://prempan.com/';
const url = (p) => SITE + (p.path ? p.path + '/' : '');

// Plain text that search engines and AI crawlers read before any script runs.
// React replaces it as soon as the page starts.
const staticBody = (p, rel) => {
  const links = pages
    .filter((q) => q.id !== p.id)
    .map((q) => `<li><a href="${rel}${q.path ? q.path + '/' : ''}">${esc(q.nav)}</a></li>`)
    .join('');
  // First screen captured from the app (scripts/snapshot-shells.cjs): paints
  // from HTML + CSS before any script runs, and React swaps in the identical
  // live version. The page list stays for crawlers (hidden while scripts run).
  const shellFile = join(root, 'shells', `${p.id}.html`);
  if (existsSync(shellFile)) {
    return readFileSync(shellFile, 'utf8').trim() +
      `<nav class="seo-static" aria-label="All pages"><ul>${links}</ul></nav>`;
  }
  const h1 = p.h1 || 'PREMPAN: warehousing, fulfilment and logistics in India';
  return `<main class="seo-static"><h1>${esc(h1)}</h1><p>${esc(p.lede || p.description)}</p>` +
    (p.lede ? `<p>${esc(p.description)}</p>` : '') +
    `<nav aria-label="Pages"><ul>${links}</ul></nav></main>`;
};
// Page questions (src/pageFaq.json), shown on the page and written as FAQPage markup.
const PAGE_FAQ = JSON.parse(readFileSync(join(root, 'src/pageFaq.json'), 'utf8'));
const faqLd = (p) => {
  const items = PAGE_FAQ[p.id];
  if (!items?.length) return '';
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
  return `    <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n`;
};
// Share preview (Open Graph and X/Twitter cards) for each page: title,
// description, address and a picture of that page's own scene.
const OG_IMAGE = {
  home: ['hero/poster', 1600, 900, 'A PREMPAN warehouse with racks, conveyors and a forklift'],
  warehousing: ['warehouse/poster', 1600, 1000, 'Racks of PREMPAN cartons in a warehouse aisle'],
  b2b: ['solutions/b2b', 800, 600, 'A wrapped pallet of PREMPAN cartons beside a forklift'],
  ecom: ['solutions/ecom', 800, 600, 'A PREMPAN carton passing a scanner on a conveyor'],
  qc: ['solutions/qc', 800, 600, 'Shelves of small orders and crates at a dark store packing table'],
  cf: ['solutions/cf', 800, 600, 'Cartons loaded into a PREMPAN truck for distributors'],
  stock: ['inventory/poster', 1600, 1000, 'A stock screen listing SKUs by batch, expiry and bin location'],
  industries: ['warehouse/poster', 1600, 1000, 'Racks of PREMPAN cartons in a warehouse aisle'],
  contact: ['closing/poster', 1600, 900, 'A PREMPAN truck at the loading dock'],
};
const ogTags = (p) => {
  const [img, w, h, alt] = OG_IMAGE[p.id] ?? OG_IMAGE.home;
  const src = `${SITE}${img}.jpg`;
  return [
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="PREMPAN" />',
    '<meta property="og:locale" content="en_IN" />',
    `<meta property="og:title" content="${esc(p.title)}" />`,
    `<meta property="og:description" content="${esc(p.description)}" />`,
    `<meta property="og:url" content="${url(p)}" />`,
    `<meta property="og:image" content="${src}" />`,
    `<meta property="og:image:width" content="${w}" />`,
    `<meta property="og:image:height" content="${h}" />`,
    `<meta property="og:image:alt" content="${esc(alt)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${esc(p.title)}" />`,
    `<meta name="twitter:description" content="${esc(p.description)}" />`,
    `<meta name="twitter:image" content="${src}" />`,
    `<meta name="twitter:image:alt" content="${esc(alt)}" />`,
  ].map((t) => `    ${t}\n`).join('');
};
const withSeo = (html, p, rel) =>
  html
    .replace('</head>', `    <link rel="canonical" href="${url(p)}" />\n${ogTags(p)}${faqLd(p)}  </head>`)
    .replace('<div id="root"></div>', `<div id="root">${staticBody(p, rel)}</div>`);

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const inputs = { index: 'index.html' };
for (const p of pages) {
  if (!p.path) continue;
  let html = tpl
    .replace(/<html lang="en"[^>]*>/, `<html lang="en" data-theme="night" data-page="${p.id}" data-root="../">`)
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(p.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(p.description)}" />`)
    .replace(/\s*<meta name="claude:search"[^>]*\/>/, '');
  html = withSeo(html, p, '../');
  const out = join(root, p.path, 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  inputs[p.id] = `${p.path}/index.html`;
}
// Home page: the template itself gets the same treatment, written to a
// generated copy so index.html stays the clean template.
const home = pages.find((p) => p.id === 'home');
writeFileSync(join(root, 'public', 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  [
    ...pages.map((p) => `  <url><loc>${url(p)}</loc></url>`),
    // Markdown content pages and their hubs (scripts/content-lib.mjs).
    ...contentSitemapEntries().map((e) => `  <url><loc>${e.loc}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ''}</url>`),
  ].join('\n') + `\n</urlset>\n`);
writeFileSync(join(root, 'public', 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
writeFileSync(join(root, 'home-seo.json'), JSON.stringify({ canonical: url(home), head: ogTags(home), body: staticBody(home, './') }) + '\n');
writeFileSync(join(root, 'pages.json'), JSON.stringify(inputs, null, 2) + '\n');
console.log(`gen-pages: ${Object.keys(inputs).length - 1} inner pages`);
