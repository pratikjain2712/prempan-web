// Captures each page as the app renders it (skip link, top bar, every section
// and the footer) into shells/<page>.html. gen-pages.mjs writes these into the
// built HTML, so the first screen paints from HTML + CSS alone and crawlers
// that do not run JavaScript (AI answer engines) read the full page text;
// React then replaces it with the identical live version. 3D canvases and the
// large India map outline are left out.
//
// Run after changing the top bar or any page's first section:
//   npx vite build && python3 -m http.server 4199 --directory dist &
//   node scripts/snapshot-shells.cjs http://localhost:4199/
const { chromium } = require('playwright');
const { writeFileSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

const base = process.argv[2] || 'http://localhost:4199/';
const root = join(__dirname, '..');
const pages = JSON.parse(readFileSync(join(root, 'pages.json'), 'utf8'));

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => sessionStorage.setItem('prempan-intro-seen', '1'));
  for (const [id, file] of Object.entries(pages)) {
    const path = file === 'index.html' ? '' : file.replace(/index\.html$/, '');
    const page = await ctx.newPage();
    await page.goto(base + path);
    await page.waitForSelector('#main > *', { state: 'attached' });
    await page.waitForTimeout(800);
    const html = await page.evaluate(() => {
      const r = document.getElementById('root').cloneNode(true);
      r.querySelectorAll('.gl, canvas').forEach((e) => e.remove());
      const main = r.querySelector('#main');
      // The map outline alone is ~28 KB of path data; crawlers need its labels, not its shape.
      r.querySelectorAll('svg.m2').forEach((e) => e.remove());
      r.querySelectorAll('.is-live').forEach((e) => e.classList.remove('is-live'));
      // Inline styles set by scroll/scene code at run time are not part of the first frame.
      r.querySelectorAll('[style]').forEach((e) => {
        if (!/^--/.test(e.getAttribute('style').trim())) e.removeAttribute('style');
      });
      const keep = [r.querySelector('a.skip'), r.querySelector('header.top'), main, r.querySelector('footer.foot')].filter(Boolean);
      return keep.map((e) => e.outerHTML).join('');
    });
    // Asset links are written relative to the page; gen-pages rewrites ROOT per page.
    writeFileSync(join(root, 'shells', `${id === 'index' ? 'home' : id}.html`), html + '\n');
    console.log(id, html.length, 'chars');
    await page.close();
  }
  await browser.close();
})();
