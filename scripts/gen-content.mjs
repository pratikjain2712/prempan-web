// Writes the Markdown content pages (content/**/*.md) and the /locations/ and
// /guides/ hubs into the build output as plain static HTML. Runs after
// `vite build` (the content-pages plugin in vite.config.ts), or by hand:
//   node scripts/gen-content.mjs [outDir]     (default: dist)
// Styles: scripts/content.css, written to assets/ with a content hash. The
// Manrope files are the ones vite already put in assets/.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve, dirname } from 'node:path';
import { root, renderAll } from './content-lib.mjs';

export function buildContent(outDir = join(root, 'dist')) {
  const assetsDir = join(outDir, 'assets');
  mkdirSync(assetsDir, { recursive: true });

  // Reuse the self-hosted Manrope files from the app build; copy them in if
  // the app build did not produce them.
  const fontSrc = join(root, 'node_modules/@fontsource-variable/manrope/files');
  const fonts = {};
  for (const name of ['manrope-latin-wght-normal', 'manrope-latin-ext-wght-normal']) {
    let file = readdirSync(assetsDir).find((f) => f.startsWith(name + '-') && f.endsWith('.woff2'));
    if (!file) {
      const buf = readFileSync(join(fontSrc, `${name}.woff2`));
      file = `${name}-${createHash('sha256').update(buf).digest('hex').slice(0, 8)}.woff2`;
      copyFileSync(join(fontSrc, `${name}.woff2`), join(assetsDir, file));
    }
    fonts[name] = file;
  }
  const css = readFileSync(join(root, 'scripts/content.css'), 'utf8')
    .replace('__FONT_LATIN__', fonts['manrope-latin-wght-normal'])
    .replace('__FONT_LATIN_EXT__', fonts['manrope-latin-ext-wght-normal']);
  const cssFile = `content-${createHash('sha256').update(css).digest('hex').slice(0, 8)}.css`;
  writeFileSync(join(assetsDir, cssFile), css);

  const pages = renderAll({ css: cssFile, fonts: Object.values(fonts), year: new Date().getFullYear() });
  for (const p of pages) {
    const file = join(outDir, p.file ?? join(p.path, 'index.html'));
    if (existsSync(file) && !readFileSync(file, 'utf8').includes('<body class="cp">'))
      throw new Error(`gen-content: ${p.path}/index.html already exists in the build and is not a content page`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, p.html);
  }
  console.log(`gen-content: ${pages.length} pages (${pages.map((p) => p.path).join(', ')})`);
  return pages;
}

if (resolve(process.argv[1] ?? '') === resolve(new URL(import.meta.url).pathname)) {
  buildContent(process.argv[2] ? resolve(process.argv[2]) : undefined);
}
