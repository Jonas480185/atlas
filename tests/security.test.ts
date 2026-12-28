import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { csp } from '../vite.config';

const root = new URL('../', import.meta.url), text = (f: string) => readFileSync(new URL(f, root), 'utf8');
const files = (readdirSync(new URL('src', root), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => `src/${f}`);

describe('security', () => {
  it('ships a policy that only allows the page itself', () => {
    const p = Object.fromEntries(csp.split('; ').map((d) => { const [k, ...v] = d.split(' '); return [k, v.join(' ')]; }));
    expect(p['default-src']).toBe("'none'"); for (const k of ['script-src', 'worker-src', 'style-src', 'font-src', 'connect-src']) expect(p[k], k).toBe("'self'");
    expect(csp).not.toMatch(/unsafe|https?:|\*/); expect(text('index.html')).toContain('<!--csp-->');
  });
  it('uses no raw HTML, no evaluated code and no browser storage', () => { expect(files.length).toBeGreaterThan(15); for (const f of files) expect(text(f), f).not.toMatch(/dangerouslySetInnerHTML|innerHTML|\beval\(|new Function|localStorage|sessionStorage|document\.cookie/); });
  it('pins every workflow action to a commit', () => { const uses = text('.github/workflows/ci.yml').match(/uses: .*/g)!; expect(uses.length).toBeGreaterThan(3); for (const u of uses) expect(u).toMatch(/@[0-9a-f]{40} # v/); });
});
