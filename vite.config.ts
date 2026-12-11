import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

// One HTML file per page, written from index.html by scripts/gen-pages.mjs.
execSync('node scripts/gen-pages.mjs', { stdio: 'inherit' });
const pages = JSON.parse(readFileSync('pages.json', 'utf8')) as Record<string, string>;

// base './' so the built site works from any folder or static host.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
    // Every page, plus kit.html (the 3D component kit).
    rollupOptions: { input: { ...pages, kit: 'kit.html' } },
  },
});
