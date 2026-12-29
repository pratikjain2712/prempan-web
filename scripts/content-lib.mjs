// Content pages: Markdown in content/**/*.md turned into complete static HTML
// pages (no React, no three.js). Used by scripts/gen-content.mjs (writes the
// pages into dist after `vite build`) and scripts/gen-pages.mjs (adds them to
// the sitemap).
//
// Frontmatter (YAML):
//   title        <title>, under 60 characters
//   description  meta description, under 160 characters
//   h1           visible page heading
//   path         folder the page is served from, e.g. warehouse-in-pune or guides/what-is-a-3pl
//   kind         city | service | industry | guide | faq | hub | legal
//   updated      YYYY-MM-DD (sitemap lastmod, dateModified)
//   faq          optional list of { q, a }: visible FAQ + FAQPage JSON-LD
//   related      optional list of paths (content pages or the site's own pages)
//   city, state  optional (city pages): areaServed in the Service JSON-LD
//   published    optional YYYY-MM-DD (guides: datePublished; defaults to updated)
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { Marked } from 'marked';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SITE = 'https://prempan.com/';
export const KINDS = ['city', 'service', 'industry', 'guide', 'faq', 'hub', 'legal', 'case'];

/* ---------- facts taken from the app's own source (never typed in twice) ---------- */

/** The site's React pages from src/site.ts: id, path, title, nav. */
export function sitePages() {
  const src = readFileSync(join(root, 'src/site.ts'), 'utf8');
  const re = /id: '([a-z0-9]+)',\s*path: '([^']*)',\s*title: '([^']*)',\s*description:\s*'([^']*)',\s*h1: '([^']*)',\s*lede: '([^']*)',\s*nav: '([^']*)'/g;
  return [...src.matchAll(re)].map((m) => ({ id: m[1], path: m[2], title: m[3], description: m[4], h1: m[5], lede: m[6], nav: m[7] }));
}

/** Phones and email from CONTACT_INFO in src/content.ts. */
export function contactInfo() {
  const src = readFileSync(join(root, 'src/content.ts'), 'utf8');
  const block = src.match(/export const CONTACT_INFO = \{([\s\S]*?)\} as const;/);
  if (!block) throw new Error('content: CONTACT_INFO not found in src/content.ts');
  const phones = [...(block[1].match(/phones: \[([^\]]*)\]/)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const email = block[1].match(/email: '([^']+)'/)?.[1];
  const whatsapp = block[1].match(/whatsapp: '([^']+)'/)?.[1];
  const a = src.match(/export const ADDRESS = \{([\s\S]*?)\} as const;/)?.[1] ?? '';
  const f = (k) => a.match(new RegExp(`${k}: '([^']+)'`))?.[1];
  const address = { street: f('street'), locality: f('locality'), city: f('city'), region: f('region'), postalCode: f('postalCode'), country: f('country') };
  if (!address.street || !address.postalCode) throw new Error('content: ADDRESS not found in src/content.ts');
  const addressLine = `${address.street}, ${address.locality}, ${address.city}, ${address.region} ${address.postalCode}`;
  return { phones, email, whatsapp, address, addressLine };
}

/** City names and states from src/cities.ts. */
export function cities() {
  const src = readFileSync(join(root, 'src/cities.ts'), 'utf8');
  return [...src.matchAll(/\{ name: '([^']+)', state: '([^']+)'/g)].map((m) => ({ name: m[1], state: m[2] }));
}

/* ---------- loading ---------- */

const walk = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.md') && !e.name.startsWith('_') ? [join(dir, e.name)] : [],
      )
    : [];

const asDate = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v == null ? undefined : String(v).trim());

/**
 * Every Markdown page under content/, parsed and checked. Problems that would
 * publish a broken page (no title, bad path, duplicate path) stop the build;
 * style issues (long title) are warnings.
 */
export function loadContent({ quiet = false } = {}) {
  const dir = join(root, 'content');
  const files = walk(dir).sort();
  const pages = [];
  const errors = [];
  const warn = (f, msg) => !quiet && console.warn(`content: ${f}: ${msg}`);
  for (const file of files) {
    const rel = relative(root, file);
    const raw = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!m) {
      errors.push(`${rel}: no frontmatter (--- ... ---) at the top`);
      continue;
    }
    let fm;
    try {
      fm = parseYaml(m[1]) ?? {};
    } catch (e) {
      errors.push(`${rel}: frontmatter is not valid YAML (${e.message.split('\n')[0]}). Quote values that contain ": "`);
      continue;
    }
    const p = {
      file: rel,
      title: String(fm.title ?? '').trim(),
      description: String(fm.description ?? '').trim().replace(/\s+/g, ' '),
      h1: String(fm.h1 ?? fm.title ?? '').trim(),
      path: String(fm.path ?? '').trim().replace(/^\/+|\/+$/g, ''),
      kind: String(fm.kind ?? '').trim(),
      updated: asDate(fm.updated),
      published: asDate(fm.published),
      city: fm.city ? String(fm.city) : undefined,
      state: fm.state ? String(fm.state) : undefined,
      faq: Array.isArray(fm.faq) ? fm.faq : [],
      related: Array.isArray(fm.related) ? fm.related.map((r) => String(r).replace(/^\/+|\/+$/g, '')) : [],
      body: m[2].replace(/<!--[\s\S]*?-->/g, ''),
    };
    const bad = [];
    if (!p.title) bad.push('title is missing');
    if (!p.description) bad.push('description is missing');
    if (!p.path || !/^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/.test(p.path))
      bad.push(`path "${p.path}" must be lower-case words joined by "-" (folders by "/")`);
    if (!KINDS.includes(p.kind)) bad.push(`kind "${p.kind}" must be one of ${KINDS.join(', ')}`);
    if (!p.updated || !/^\d{4}-\d{2}-\d{2}$/.test(p.updated)) bad.push(`updated "${p.updated ?? ''}" must be YYYY-MM-DD`);
    if (p.published && !/^\d{4}-\d{2}-\d{2}$/.test(p.published)) bad.push(`published "${p.published}" must be YYYY-MM-DD`);
    p.faq.forEach((f, i) => {
      if (!f || !f.q || !f.a) bad.push(`faq item ${i + 1} needs both q and a`);
    });
    if (bad.length) {
      errors.push(...bad.map((b) => `${rel}: ${b}`));
      continue;
    }
    p.faq = p.faq.map((f) => ({ q: String(f.q).trim(), a: String(f.a).trim() }));
    if (p.title.length > 60) warn(rel, `title is ${p.title.length} characters (aim for under 60)`);
    if (p.description.length > 160) warn(rel, `description is ${p.description.length} characters (aim for under 160)`);
    if (/^#\s/m.test(p.body)) warn(rel, 'body has a "# " heading; the page already has its h1, use ## and ###');
    pages.push(p);
  }
  // Paths must be unique and must not take over one of the app's own pages.
  const seen = new Map();
  const reserved = new Set(sitePages().map((s) => s.path).filter(Boolean));
  for (const p of pages) {
    if (seen.has(p.path)) errors.push(`${p.file}: path "${p.path}" is also used by ${seen.get(p.path)}`);
    seen.set(p.path, p.file);
    if (reserved.has(p.path)) errors.push(`${p.file}: path "${p.path}" is one of the site's own pages (src/site.ts)`);
    if (p.kind === 'hub' && !HUBS[p.path]) errors.push(`${p.file}: kind hub is only for ${Object.keys(HUBS).join(', ')}`);
  }
  if (errors.length) throw new Error('content: fix these and build again:\n  ' + errors.join('\n  '));
  return pages;
}

/* ---------- hubs ---------- */

/** Auto-generated index pages. A content file with kind: hub and the same path replaces the intro. */
export const HUBS = {
  locations: {
    kind: 'city',
    title: 'Locations: warehousing and logistics by city | PREMPAN',
    description: 'Warehousing, fulfilment and distribution support from PREMPAN, city by city: Pune, Mumbai, Bengaluru, Delhi and more. Head office and warehouse in Pune.',
    h1: 'Locations',
    nav: 'Locations',
    intro: 'PREMPAN is headquartered in Pune. These pages cover warehousing, fulfilment and distribution support city by city.',
    empty: 'City pages are on their way. Until then, tell us where your stock needs to go and we will tell you how we can help.',
  },
  guides: {
    kind: 'guide',
    title: 'Warehousing and logistics guides | PREMPAN',
    description: 'Plain guides for brands on warehousing, choosing a 3PL, C&F agents, GST, returns, and ecommerce and quick commerce fulfilment in India.',
    h1: 'Guides',
    nav: 'Guides',
    intro: 'Plain answers to the questions brands ask before they hand over their stock: warehousing, 3PL, C&F, ecommerce and quick commerce.',
    empty: 'Guides are on their way.',
  },
  'case-studies': {
    kind: 'case',
    title: 'Case studies: brands we work with | PREMPAN',
    description: 'How PREMPAN runs warehousing, fulfilment, C&F and dark store operations for 14 brands across personal care, Ayurvedic, food and pharma.',
    h1: 'Case studies',
    nav: 'Case studies',
    intro: 'How we run warehousing and fulfilment for the brands we work with: what they needed, and what we run for them today. Together these 14 brands send us about 14 lakh orders and dispatches a month. Each brand has approved being named.',
    empty: 'Case studies are on their way.',
  },
};

/** Every URL the content system publishes, for the sitemap. */
export function contentSitemapEntries() {
  const pages = loadContent({ quiet: true });
  const out = [];
  for (const [path, hub] of Object.entries(HUBS)) {
    const kids = pages.filter((p) => p.kind === hub.kind);
    const own = pages.find((p) => p.kind === 'hub' && p.path === path);
    const dates = [...kids.map((p) => p.updated), own?.updated].filter(Boolean).sort();
    out.push({ loc: `${SITE}${path}/`, lastmod: dates.at(-1) });
  }
  for (const p of pages) if (p.kind !== 'hub') out.push({ loc: `${SITE}${p.path}/`, lastmod: p.updated });
  return out;
}


/* ---------- page header pictures ----------
 * Rendered scenes from the homepage, reused as header pictures. Each has
 * .avif/.webp/.jpg at full size and .avif/.webp "-phone" versions. */
const IMAGES = {
  'warehouse/poster': { w: 1600, h: 1000, alt: 'Racks of PREMPAN cartons in a warehouse aisle' },
  'home/warehouse-floor': { w: 1280, h: 800, alt: 'A forklift beside racks of PREMPAN cartons' },
  'inventory/poster': { w: 1600, h: 1000, alt: 'A stock screen listing SKUs by batch, expiry and bin location' },
  'network/poster': { w: 1600, h: 900, alt: 'A map of India with routes from Pune to other cities' },
  'closing/poster': { w: 1600, h: 900, alt: 'A PREMPAN truck at the loading dock' },
  'journey/poster': { w: 928, h: 1001, alt: 'A packed and labelled PREMPAN carton, ready to ship' },
  'solutions/b2b': { w: 800, h: 600, alt: 'A wrapped pallet of PREMPAN cartons beside a forklift' },
  'solutions/ecom': { w: 800, h: 600, alt: 'A PREMPAN carton passing a scanner on a conveyor' },
  'solutions/qc': { w: 800, h: 600, alt: 'Shelves of small orders and crates at a dark store packing table' },
  'solutions/cf': { w: 800, h: 600, alt: 'Cartons loaded into a PREMPAN truck for distributors' },
  'hero/poster': { w: 1600, h: 900, alt: 'A PREMPAN warehouse with racks, conveyors and a forklift' },
};
const IMAGE_FOR_PATH = {
  'case-studies/zepto': 'solutions/qc',
  'case-studies/blinkit': 'solutions/qc',
  'case-studies/androwash': 'solutions/cf',
  'case-studies/bhs-pharma': 'solutions/cf',
  'case-studies/idli-express': 'warehouse/poster',
  'case-studies/waayu': 'home/warehouse-floor',
  'case-studies/milletology': 'solutions/b2b',
  'guides/3pl-returns-handling': 'journey/poster',
  'guides/b2b-vs-b2c-fulfillment': 'solutions/b2b',
  'guides/choose-3pl-warehouse-pune': 'warehouse/poster',
  'guides/godown-to-3pl': 'home/warehouse-floor',
  'guides/gst-and-warehousing': 'inventory/poster',
  'guides/logistics-companies-pune-what-to-compare': 'closing/poster',
  'guides/quick-commerce-vs-ecommerce-fulfillment': 'solutions/qc',
  'guides/shared-vs-dedicated-warehousing': 'warehouse/poster',
  'guides/supplying-quick-commerce-dark-stores': 'solutions/qc',
  'guides/what-does-a-cf-agent-do': 'solutions/cf',
  'fmcg-warehousing': 'solutions/b2b',
  'food-and-beverage-warehousing': 'journey/poster',
  'pharma-warehousing': 'inventory/poster',
  'personal-care-ayurvedic-warehousing': 'solutions/ecom',
  'cf-agent-in-pune': 'solutions/cf',
  'ecommerce-fulfillment-pune': 'solutions/ecom',
  'warehouse-in-pune': 'warehouse/poster',
  locations: 'network/poster',
  guides: 'home/warehouse-floor',
  'case-studies': 'hero/poster',
};
const IMAGE_FOR_KIND = { case: 'solutions/ecom', city: 'network/poster', guide: 'warehouse/poster', industry: 'solutions/b2b', service: 'warehouse/poster' };
export function headImage(path, kind) {
  const key = IMAGE_FOR_PATH[path] ?? IMAGE_FOR_KIND[kind];
  return key && IMAGES[key] ? { key, ...IMAGES[key] } : null;
}

/* ---------- rendering ---------- */

export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) =>
  s.toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;|&#\d+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64) || 'section';
const tel = (n) => `tel:${n.replace(/[^\d+]/g, '')}`;
const longDate = (d) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
/** Inline Markdown (FAQ answers) without a wrapping <p>. */
const inline = (md, s) => md.parseInline(s);

/** Markdown renderer for one page: heading ids, root links made relative, tables that scroll on phones. */
function markdown(rel) {
  const ids = new Set();
  const md = new Marked({ gfm: true });
  md.use({
    walkTokens(t) {
      if ((t.type === 'link' || t.type === 'image') && /^\/(?!\/)/.test(t.href)) t.href = rel + t.href.slice(1);
    },
    renderer: {
      heading({ tokens, depth }) {
        const text = this.parser.parseInline(tokens);
        let id = slug(text);
        while (ids.has(id)) id += '-2';
        ids.add(id);
        return `<h${depth} id="${id}">${text}</h${depth}>\n`;
      },
      table(token) {
        // Default table markup, inside a scroll box for narrow screens.
        const cell = (c, tag) => `<${tag}${c.align ? ` style="text-align:${c.align}"` : ''}>${this.parser.parseInline(c.tokens)}</${tag}>`;
        const head = `<tr>${token.header.map((c) => cell(c, 'th')).join('')}</tr>`;
        const body = token.rows.map((r) => `<tr>${r.map((c) => cell(c, 'td')).join('')}</tr>`).join('\n');
        return `<div class="table-wrap" tabindex="0" role="region" aria-label="Table"><table>\n<thead>${head}</thead>\n<tbody>${body}</tbody>\n</table></div>\n`;
      },
      link({ href, title, tokens }) {
        const text = this.parser.parseInline(tokens);
        const ext = /^https?:\/\//.test(href) && !href.startsWith(SITE);
        return `<a href="${esc(href)}"${title ? ` title="${esc(title)}"` : ''}${ext ? ' rel="noopener"' : ''}>${text}</a>`;
      },
    },
  });
  return md;
}

const MARK =
  '<svg class="mark" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M12 3 20.5 7.5v9L12 21l-8.5-4.5v-9z" /><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9" /><path class="mark-tape" d="M7.75 5.25 16.25 9.75v3.1" /></svg>';

/**
 * Render every content page and hub. Returns [{ path, html }].
 * assets: { css, fonts: [file names in assets/], year }
 */
export function renderAll(assets) {
  const pages = loadContent();
  const site = sitePages();
  const info = contactInfo();
  const cityList = cities();
  const sitePath = (id) => site.find((s) => s.id === id)?.path;

  // Titles for "related" links: content pages, hubs and the app's own pages.
  const known = new Map();
  for (const s of site) known.set(s.path, { label: s.h1 || s.nav, text: s.description });
  for (const [path, h] of Object.entries(HUBS)) known.set(path, { label: h.h1, text: h.description });
  for (const p of pages) if (p.kind !== 'hub') known.set(p.path, { label: p.h1, text: p.description, kind: p.kind });

  const org = {
    '@type': 'LocalBusiness',
    '@id': `${SITE}#organization`,
    name: 'PREMPAN',
    url: SITE,
    logo: `${SITE}apple-touch-icon.png`,
    email: info.email,
    telephone: info.phones[0],
    image: `${SITE}hero/poster.jpg`,
    address: {
      '@type': 'PostalAddress',
      streetAddress: `${info.address.street}, ${info.address.locality}`,
      addressLocality: info.address.city,
      addressRegion: info.address.region,
      postalCode: info.address.postalCode,
      addressCountry: info.address.country,
    },
    contactPoint: info.phones.map((n) => ({ '@type': 'ContactPoint', telephone: n, email: info.email, contactType: 'sales', areaServed: 'IN' })),
  };

  /** Shared page frame: head, header, breadcrumbs, footer. */
  const frame = ({ path, title, description, h1, crumbs, updated, main, graph, ogType = 'website', active, image, showDate = false }) => {
    const rel = '../'.repeat(path.split('/').length);
    const url = `${SITE}${path}/`;
    // The four ways to fulfil, shown under Solutions. Keep in step with src/ui/TopBar.tsx.
    const solutions = [
      { id: 'b2b', text: 'Bulk orders to distributors and retail chains' },
      { id: 'ecom', text: 'Website and marketplace orders, packed and shipped' },
      { id: 'qc', text: 'Purchase orders prepared for quick commerce platforms' },
      { id: 'cf', text: 'Factory-to-distributor stock, billing and dispatch' },
    ].map((m) => ({ ...m, href: `${rel}${sitePath(m.id)}/`, label: site.find((x) => x.id === m.id).nav }));
    const nav = [
      { href: `${rel}${sitePath('warehousing')}/`, label: 'Warehousing', id: 'warehousing' },
      { href: `${rel}#solutions`, label: 'Solutions', sub: solutions },
      { href: `${rel}${sitePath('stock')}/`, label: 'Stock visibility', id: 'stock' },
      { href: `${rel}${sitePath('industries')}/`, label: 'Industries', id: 'industries' },
      { href: `${rel}#network`, label: 'Network' },
    ];
    const cur = (id) => (id && id === active ? ' aria-current="page"' : '');
    const deskNav = nav
      .map((n) =>
        n.sub
          ? `<div class="dd"><a href="${n.href}"${n.sub.some((m) => m.id === active) ? ' class="is-here"' : ''}>${esc(n.label)}<span class="dd-caret" aria-hidden="true"></span></a><div class="dd-panel"><ul>${n.sub
              .map((m) => `<li><a href="${m.href}"${cur(m.id)}><span class="dd-t">${esc(m.label)}</span><span class="dd-d">${esc(m.text)}</span></a></li>`)
              .join('')}</ul></div></div>`
          : `<a href="${n.href}"${cur(n.id)}>${esc(n.label)}</a>`,
      )
      .join('');
    const mobileNav = nav
      .map(
        (n) =>
          `<div class="menu-group"><a href="${n.href}"${cur(n.id)}>${esc(n.label)}</a>${(n.sub ?? [])
            .map((m) => `<a class="menu-sub" href="${m.href}"${cur(m.id)}>${esc(m.label)}</a>`)
            .join('')}</div>`,
      )
      .join('');
    const foot = [
      ...site.filter((s) => s.id !== 'home').map((s) => ({ href: `${rel}${s.path}/`, label: s.nav })),
      { href: `${rel}locations/`, label: 'Locations' },
      { href: `${rel}guides/`, label: 'Guides' },
      { href: `${rel}case-studies/`, label: 'Case studies' },
      { href: `${rel}faq/`, label: 'FAQ' },
      { href: `${rel}privacy/`, label: 'Privacy' },
      { href: `${rel}terms/`, label: 'Terms' },
    ];
    const crumbItems = [{ name: 'Home', path: '' }, ...crumbs];
    const crumbHtml = crumbItems
      .map((c, i) =>
        i === crumbItems.length - 1
          ? `<li aria-current="page">${esc(c.name)}</li>`
          : `<li><a href="${rel}${c.path ? c.path + '/' : ''}">${esc(c.name)}</a></li>`,
      )
      .join('');
    const ld = {
      '@context': 'https://schema.org',
      '@graph': [
        org,
        {
          '@type': 'WebPage',
          '@id': `${url}#webpage`,
          url,
          name: title,
          description,
          inLanguage: 'en-IN',
          isPartOf: { '@type': 'WebSite', '@id': `${SITE}#website`, url: SITE, name: 'PREMPAN', publisher: { '@id': org['@id'] } },
          ...(updated ? { dateModified: updated } : {}),
          breadcrumb: { '@id': `${url}#breadcrumb` },
        },
        {
          '@type': 'BreadcrumbList',
          '@id': `${url}#breadcrumb`,
          itemListElement: crumbItems.map((c, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: c.name,
            item: `${SITE}${c.path ? c.path + '/' : ''}`,
          })),
        },
        ...graph,
      ],
    };
    // "</" inside JSON-LD would end the script element early.
    const ldJson = JSON.stringify(ld).replace(/</g, '\\u003c');
    const preload = assets.fonts
      .filter((f) => /latin-wght/.test(f))
      .map((f) => `<link rel="preload" href="${rel}assets/${f}" as="font" type="font/woff2" crossorigin />`)
      .join('\n    ');
    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}" />
    <link rel="canonical" href="${url}" />
    <meta name="theme-color" content="#080D18" />
    <meta property="og:type" content="${ogType}" />
    <meta property="og:site_name" content="PREMPAN" />
    <meta property="og:locale" content="en_IN" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${SITE}${image ? image.key : 'hero/poster'}.jpg" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(title)}" />
    <meta name="twitter:description" content="${esc(description)}" />
    <meta name="twitter:image" content="${SITE}${image ? image.key : 'hero/poster'}.jpg" />
    <link rel="icon" href="${rel}favicon.svg" type="image/svg+xml" />
    <link rel="icon" href="${rel}favicon.ico" sizes="32x32" />
    <link rel="apple-touch-icon" href="${rel}apple-touch-icon.png" />
    ${preload}
    <link rel="stylesheet" href="${rel}assets/${assets.css}" />
    <script type="application/ld+json">${ldJson}</script>
  </head>
  <body class="cp">
    <a class="skip" href="#main">Skip to content</a>
    <header class="top">
      <a class="brand" href="${rel}" translate="no" aria-label="PREMPAN home">${MARK}<span>PREMPAN</span></a>
      <nav class="nav" aria-label="Main">${deskNav}</nav>
      <a class="btn fill top-cta" href="${rel}${sitePath('contact')}/">Get in touch</a>
      <details class="mnav">
        <summary aria-label="Menu"><span></span><span></span></summary>
        <nav aria-label="Main, mobile">${mobileNav}<a href="${rel}locations/">Locations</a><a href="${rel}guides/">Guides</a><a class="btn fill" href="${rel}${sitePath('contact')}/">Get in touch</a></nav>
      </details>
    </header>
    <main id="main">
      <header class="cp-head${image ? ' has-img' : ''}">
        <div class="cp-head-text">
        <nav class="crumbs" aria-label="Breadcrumb"><ol>${crumbHtml}</ol></nav>
        <h1>${esc(h1)}</h1>
        ${updated && showDate ? `<p class="cp-meta">Updated <time datetime="${updated}">${longDate(updated)}</time></p>` : ''}
        </div>
        ${
          image
            ? `<figure class="cp-head-img"><picture><source media="(max-width: 900px)" type="image/avif" srcset="${rel}${image.key}-phone.avif" /><source media="(max-width: 900px)" type="image/webp" srcset="${rel}${image.key}-phone.webp" /><source type="image/avif" srcset="${rel}${image.key}.avif" /><source type="image/webp" srcset="${rel}${image.key}.webp" /><img src="${rel}${image.key}.jpg" width="${image.w}" height="${image.h}" alt="${esc(image.alt)}" fetchpriority="high" decoding="async" /></picture></figure>`
            : ''
        }
      </header>
${main}
      <section class="cp-cta" aria-labelledby="cta-t">
        <h2 id="cta-t">Tell us what you need to move</h2>
        <p>Share your product type, monthly volumes and where your orders go. We will come back with a plan and pricing.</p>
        <p class="cp-cta-row">
          <a class="btn fill big" href="${rel}${sitePath('contact')}/">Talk to our team</a>
          ${info.phones.map((n) => `<a class="cp-reach" href="${tel(n)}">${esc(n)}</a>`).join('\n          ')}
          <a class="cp-reach" href="mailto:${esc(info.email)}">${esc(info.email)}</a>
        </p>
      </section>
    </main>
    <footer class="foot">
      <a class="brand" href="${rel}" translate="no" aria-label="PREMPAN home">${MARK}<span>PREMPAN</span></a>
      <nav aria-label="Footer">${foot.map((n) => `<a href="${n.href}">${esc(n.label)}</a>`).join('')}</nav>
      <p class="foot-reach"><a href="mailto:${esc(info.email)}">${esc(info.email)}</a>${info.phones.map((n) => `<a href="${tel(n)}">${esc(n)}</a>`).join('')}</p>
      <address class="foot-addr">${esc(info.addressLine)}</address>
      <p class="foot-c">© ${assets.year} <span translate="no">PREMPAN</span>. Warehousing and logistics, Pune, India.</p>
    </footer>
  </body>
</html>
`;
  };

  const faqBlock = (p, md) =>
    p.faq.length
      ? `      <section class="cp-faq" aria-labelledby="faq-t">
        <h2 id="faq-t">Frequently asked questions</h2>
${p.faq.map((f) => `        <details><summary><h3>${esc(f.q)}</h3></summary><p>${inline(md, f.a)}</p></details>`).join('\n')}
      </section>\n`
      : '';
  const faqLd = (p) =>
    p.faq.length
      ? [
          {
            '@type': 'FAQPage',
            '@id': `${SITE}${p.path}/#faq`,
            mainEntity: p.faq.map((f) => ({
              '@type': 'Question',
              name: f.q,
              acceptedAnswer: { '@type': 'Answer', text: f.a.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`]/g, '') },
            })),
          },
        ]
      : [];

  const card = (rel, path, k) =>
    `<li><a href="${rel}${path ? path + '/' : ''}"><span class="cp-card-t">${esc(k.label)}</span>${k.text ? `<span class="cp-card-d">${esc(k.text)}</span>` : ''}${k.updated ? `<span class="cp-card-m">Updated ${longDate(k.updated)}</span>` : ''}</a></li>`;

  const relatedBlock = (p, rel) => {
    if (p.kind === 'legal') return '';
    let list = p.related.filter((r) => r !== p.path);
    const missing = list.filter((r) => !known.has(r));
    if (missing.length) console.warn(`content: ${p.file}: related ${missing.map((r) => `"${r}"`).join(', ')} not found yet, left out`);
    list = list.filter((r) => known.has(r));
    if (!list.length) list = pages.filter((q) => q.kind === p.kind && q.path !== p.path && q.kind !== 'hub').slice(0, 3).map((q) => q.path);
    if (!list.length) return '';
    return `      <nav class="cp-related" aria-labelledby="rel-t">
        <h2 id="rel-t">Related</h2>
        <ul class="cp-cards">${list.map((r) => card(rel, r, known.get(r))).join('')}</ul>
      </nav>\n`;
  };

  const areaServed = (p) => {
    const hit =
      (p.city && cityList.find((c) => c.name.toLowerCase() === p.city.toLowerCase())) ||
      cityList.find((c) => new RegExp(`(^|[-/])${slug(c.name)}($|[-/])`).test(p.path));
    if (p.city || hit) {
      const name = p.city ?? hit.name;
      const state = p.state ?? hit?.state;
      return {
        '@type': 'City',
        name,
        ...(state ? { containedInPlace: { '@type': 'State', name: state, containedInPlace: { '@type': 'Country', name: 'India' } } } : {}),
      };
    }
    return { '@type': 'Country', name: 'India' };
  };

  const crumbsFor = (p) => {
    if (p.kind === 'city') return [{ name: 'Locations', path: 'locations' }];
    if (p.kind === 'guide') return [{ name: 'Guides', path: 'guides' }];
    if (p.kind === 'case') return [{ name: 'Case studies', path: 'case-studies' }];
    if (p.kind === 'industry') return [{ name: 'Industries', path: sitePath('industries') }];
    return [];
  };

  /** Which main-menu item a content page sits under. */
  const activeFor = (p) => {
    if (p.kind === 'industry') return 'industries';
    if (/^cf-agent/.test(p.path)) return 'cf';
    if (/^ecommerce-fulfillment/.test(p.path)) return 'ecom';
    return undefined;
  };

  const out = [];
  for (const p of pages.filter((q) => q.kind !== 'hub')) {
    const rel = '../'.repeat(p.path.split('/').length);
    const md = markdown(rel);
    const body = md.parse(p.body);
    const h2s = [...body.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)];
    const toc =
      p.kind === 'guide' && h2s.length >= 4
        ? `        <nav class="cp-toc" aria-labelledby="toc-t"><h2 id="toc-t">On this page</h2><ol>${h2s.map((h) => `<li><a href="#${h[1]}">${h[2].replace(/<[^>]+>/g, '')}</a></li>`).join('')}${p.faq.length ? '<li><a href="#faq-t">Frequently asked questions</a></li>' : ''}</ol></nav>\n`
        : '';
    const url = `${SITE}${p.path}/`;
    const graph = [];
    if (p.kind === 'guide') {
      graph.push({
        '@type': 'Article',
        '@id': `${url}#article`,
        headline: p.h1,
        description: p.description,
        datePublished: p.published ?? p.updated,
        dateModified: p.updated,
        author: { '@id': org['@id'] },
        publisher: { '@id': org['@id'] },
        mainEntityOfPage: { '@id': `${url}#webpage` },
        image: `${SITE}hero/poster.jpg`,
        inLanguage: 'en-IN',
      });
    } else if (['city', 'service', 'industry'].includes(p.kind)) {
      graph.push({
        '@type': 'Service',
        '@id': `${url}#service`,
        name: p.h1,
        description: p.description,
        serviceType: p.h1,
        url,
        provider: { '@id': org['@id'] },
        areaServed: areaServed(p),
      });
    }
    graph.push(...faqLd(p));
    const main = `      <div class="cp-body">
${toc}        <article class="prose">
${body}        </article>
${faqBlock(p, md)}${relatedBlock(p, rel)}      </div>`;
    out.push({
      path: p.path,
      html: frame({ path: p.path, title: p.title, description: p.description, h1: p.h1, crumbs: [...crumbsFor(p), { name: p.h1, path: p.path }], updated: p.updated, main, graph, ogType: p.kind === 'guide' ? 'article' : 'website', active: activeFor(p), image: headImage(p.path, p.kind), showDate: p.kind === 'guide' }),
    });
  }

  for (const [path, hub] of Object.entries(HUBS)) {
    const own = pages.find((q) => q.kind === 'hub' && q.path === path);
    const rel = '../';
    const md = markdown(rel);
    let kids = pages.filter((q) => q.kind === hub.kind);
    kids =
      hub.kind === 'guide'
        ? kids.sort((a, b) => b.updated.localeCompare(a.updated) || a.h1.localeCompare(b.h1))
        : // Head office first, then A to Z.
          kids.sort((a, b) => (b.city === 'Pune') - (a.city === 'Pune') || (a.city ?? a.h1).localeCompare(b.city ?? b.h1));
    const intro = own ? md.parse(own.body) : `<p>${esc(hub.intro)}</p>\n`;
    const list = kids.length
      ? `        <ul class="cp-cards cp-cards-hub">${kids.map((k) => card(rel, k.path, { label: k.h1, text: k.description, updated: hub.kind === 'guide' ? k.updated : undefined })).join('')}</ul>\n`
      : `        <p class="cp-empty">${esc(hub.empty)}</p>\n`;
    const url = `${SITE}${path}/`;
    const graph = [
      {
        '@type': 'ItemList',
        '@id': `${url}#list`,
        itemListElement: kids.map((k, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}${k.path}/`, name: k.h1 })),
      },
      ...(own ? faqLd({ ...own, path }) : []),
    ];
    const lastmod = [...kids.map((k) => k.updated), own?.updated].filter(Boolean).sort().at(-1);
    const main = `      <div class="cp-body cp-hub">
        <div class="prose">${intro}</div>
${list}${own ? faqBlock(own, md) : ''}      </div>`;
    out.push({
      path,
      html: frame({
        path,
        title: own?.title ?? hub.title,
        description: own?.description ?? hub.description,
        h1: own?.h1 ?? hub.h1,
        crumbs: [{ name: hub.nav, path }],
        updated: lastmod,
        main,
        graph,
        image: headImage(path, 'hub'),
      }),
    });
  }

  // "Page not found": served by the host for any missing address (see public/.htaccess).
  // It can be shown at any depth, so links resolve from a <base> set to the site root
  // (or the preview's /prempan-web/ folder), and it is kept out of search results.
  {
    const pick = [
      ['warehousing', 'Warehousing in Pune'],
      ['b2b', null],
      ['ecom', null],
      ['qc', null],
      ['cf', null],
      ['stock', null],
      ['industries', null],
      ['contact', 'Talk to our team'],
    ];
    const cards = pick
      .map(([id, label]) => {
        const s = site.find((x) => x.id === id);
        if (!s) return '';
        return `<li><a href="../${s.path}/"><span class="cp-card-t">${esc(label ?? s.nav)}</span><span class="cp-card-d">${esc(s.description)}</span></a></li>`;
      })
      .concat([
        `<li><a href="../locations/"><span class="cp-card-t">Locations</span><span class="cp-card-d">The cities we serve across India.</span></a></li>`,
        `<li><a href="../guides/"><span class="cp-card-t">Guides</span><span class="cp-card-d">Plain answers on warehousing, fulfilment and C&amp;F.</span></a></li>`,
      ])
      .join('');
    const main = `      <div class="cp-body cp-hub cp-404">
        <div class="prose"><p>The address may have a typo, or the page has moved. <a href="../">Go to the home page</a>, or pick one of the pages people look for most.</p></div>
        <ul class="cp-cards">${cards}</ul>
      </div>`;
    let html = frame({
      path: '404',
      title: 'Page not found | PREMPAN',
      description: 'This page could not be found. Find warehousing, fulfilment and C&F services from PREMPAN, Pune.',
      h1: 'We could not find that page',
      crumbs: [{ name: 'Page not found', path: '404' }],
      main,
      graph: [],
    });
    html = html
      .replace(/(href|src)="\.\.\//g, '$1="')
      .replace(/href=""/g, 'href="./"')
      // With a <base>, "#main" would point at the home page: move focus instead.
      .replace('<a class="skip" href="#main">', `<a class="skip" href="#main" onclick="var m=document.getElementById('main');m.setAttribute('tabindex','-1');m.focus();return false">`)
      .replace(/ *<link rel="canonical"[^>]*>\n/, '')
      .replace(/ *<meta property="og:url"[^>]*>\n/, '')
      .replace(/ *<script type="application\/ld\+json">.*<\/script>\n/, '')
      .replace(
        '<meta name="viewport"',
        `<base id="root-base" href="/" />
    <script>if (location.pathname.indexOf('/prempan-web/') === 0) document.getElementById('root-base').href = '/prempan-web/';</script>
    <meta name="robots" content="noindex" />
    <meta name="viewport"`,
      );
    out.push({ path: '404', file: '404.html', html });
  }
  return out;
}
