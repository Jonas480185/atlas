import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// link previews need an absolute address; without SITE_URL the path stays relative
const site = process.env.SITE_URL ? process.env.SITE_URL.replace(/\/*$/, '/') : './';

// Atlas is a static page that talks to no other server. The dev server needs inline scripts, so this applies to builds only.
export const csp = "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'";

export default defineConfig({
  base: './',
  plugins: [react(), { name: 'page-extras', transformIndexHtml: (h, c) => h.replaceAll('%SITE%', site).replace('<!--csp-->', c.server ? '' : `<meta http-equiv="Content-Security-Policy" content="${csp}" />`),
    generateBundle() {
      const notices = ['LICENSE', 'THIRD-PARTY-NOTICES.md', 'DATA.md'].map(path => readFileSync(path, 'utf8'));
      this.emitFile({ type: 'asset', fileName: 'licences.txt', source: notices.join('\n\n') });
    } }],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 900, rollupOptions: { output: { manualChunks: { three: ['three'], react: ['react', 'react-dom'] } } } },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60000 },
});
