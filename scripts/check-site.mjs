/** Check the static payload before uploading it to Pages, including project subpaths. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const read = name => readFileSync(name, 'utf8');
const page = read('dist/index.html');
const notices = read('dist/licences.txt');
const assets = readdirSync('dist/assets');
const routes = [...page.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1]).filter(x => !x.startsWith('data:'));
assert(routes.some(x => x.endsWith('.js')) && routes.some(x => x.endsWith('.css')));
for (const path of routes) assert(assets.some(file => path === `./assets/${file}`), `Invalid asset path: ${path}`);
const css = routes.filter(path => path.endsWith('.css')).map(path => read(join('dist', path))).join('\n');
const fonts = [...css.matchAll(/url\(["']?(\.\/[^"')]+\.woff2)["']?\)/g)].map(m => m[1]);
assert(fonts.length > 0, 'No bundled fonts');
for (const path of fonts) assert(assets.some(file => path === `./${file}`), `Missing font: ${path}`);
assert(assets.some(x => /^worker-.*\.js$/.test(x)), 'Missing simulation worker');
assert(page.includes('http-equiv="Content-Security-Policy"') && page.includes("connect-src 'self'"));
assert(!page.includes('%SITE%'));
if (process.env.SITE_URL) {
  const base = process.env.SITE_URL.replace(/\/*$/, '/');
  assert(page.includes(`content="${base}preview.jpg"`), 'Missing absolute sharing image');
}
for (const file of ['LICENSE', 'THIRD-PARTY-NOTICES.md', 'DATA.md']) {
  assert(notices.includes(read(file)), `Missing credits from ${file}`);
}
const files = readdirSync('public', { recursive: true, withFileTypes: true });
for (const entry of files) {
  if (entry.isDirectory()) continue;
  const source = join(entry.parentPath, entry.name);
  assert(entry.isFile() && /\.(?:bin|json|jpg|webp|png)$/.test(entry.name), `Unexpected public file: ${source}`);
  const target = source.replace(/^public/, 'dist');
  assert(readFileSync(source).equals(readFileSync(target)), `Changed file: ${target}`);
}
console.log(`Checked ${routes.length} entry assets, ${fonts.length} fonts, worker, policy, credits and ${files.filter(e => e.isFile()).length} public files.`);
