import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// One HTML file per page, written from index.html by scripts/gen-pages.mjs.
execSync('node scripts/gen-pages.mjs', { stdio: 'inherit' });
const pages = JSON.parse(readFileSync('pages.json', 'utf8')) as Record<string, string>;

// base './' so the built site works from any folder or static host.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      // Markdown pages in content/ (city pages, guides, service and industry
      // pages, /locations/ and /guides/) written into the build as plain
      // static HTML once vite has finished. See scripts/gen-content.mjs.
      name: 'content-pages',
      apply: 'build',
      async writeBundle(options) {
        const { buildContent } = await import(pathToFileURL(resolve('scripts/gen-content.mjs')).href);
        buildContent(resolve(options.dir ?? 'dist'));
      },
    },
    {
      // The home page gets the same canonical tag and plain page text that
      // gen-pages writes into the inner pages.
      name: 'home-seo',
      transformIndexHtml(html, ctx) {
        if (resolve(ctx.filename) !== resolve('index.html')) return html;
        const seo = JSON.parse(readFileSync(resolve('home-seo.json'), 'utf8'));
        return html
          .replace('</head>', `  <link rel="canonical" href="${seo.canonical}" />\n${seo.head}    <link rel="preload" as="image" type="image/avif" href="./hero/poster-phone.avif" media="(max-width: 900px)" fetchpriority="high" />\n    <link rel="preload" as="image" type="image/avif" href="./hero/poster.avif" media="(min-width: 901px)" fetchpriority="high" />\n  </head>`)
          .replace('<div id="root"></div>', `<div id="root">${seo.body}</div>`);
      },
    },
  ],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
    // Every page, plus kit.html (the 3D component kit).
    rollupOptions: { input: { ...pages, kit: 'kit.html' } },
  },
});
