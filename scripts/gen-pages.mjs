// Writes one HTML file per inner page from index.html, each with its own
// <title>, description and data-page / data-root, so every page is a real
// address with its own metadata. Run before `vite` and `vite build`.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'src/site.ts'), 'utf8');
const tpl = readFileSync(join(root, 'index.html'), 'utf8');

// Pull the page entries out of site.ts (path, title, description, id).
const pages = [];
const re = /id: '([a-z0-9]+)',\s*path: '([^']*)',\s*title: '([^']*)',\s*description:\s*'([^']*)'/g;
for (const m of src.matchAll(re)) pages.push({ id: m[1], path: m[2], title: m[3], description: m[4] });

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const inputs = { index: 'index.html' };
for (const p of pages) {
  if (!p.path) continue;
  let html = tpl
    .replace(/<html lang="en"[^>]*>/, `<html lang="en" data-theme="night" data-page="${p.id}" data-root="../">`)
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(p.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(p.description)}" />`)
    .replace(/\s*<meta name="claude:search"[^>]*\/>/, '');
  const out = join(root, p.path, 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  inputs[p.id] = `${p.path}/index.html`;
}
writeFileSync(join(root, 'pages.json'), JSON.stringify(inputs, null, 2) + '\n');
console.log(`gen-pages: ${Object.keys(inputs).length - 1} inner pages`);
