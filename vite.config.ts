import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// link previews need an absolute address; without SITE_URL the path stays relative
const site = process.env.SITE_URL ? process.env.SITE_URL.replace(/\/*$/, '/') : './';

export default defineConfig({
  base: './',
  plugins: [react(), { name: 'site-url', transformIndexHtml: (h) => h.replaceAll('%SITE%', site) }],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 900, rollupOptions: { output: { manualChunks: { three: ['three'], react: ['react', 'react-dom'] } } } },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60000 },
});
