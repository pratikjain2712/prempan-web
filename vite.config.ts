import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' so the built site works from any folder or static host.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
    // index.html is the homepage; kit.html is the 3D component kit.
    rollupOptions: { input: { index: 'index.html', kit: 'kit.html' } },
  },
});
