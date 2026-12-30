import { describe, expect, it } from 'vitest';
import { loadWorld } from '../src/sim/nodeWorld';
import { parse } from '../src/ui/command';
import { SCENARIOS } from '../src/ui/scenarios';
const w = loadWorld(), ev = (s: string) => { const c = parse(w, s); if (c.do !== 'events') throw new Error(`${s} -> ${c.text}`); return c.events[0]; };
describe('commands', () => {
  it('closes passages with duration and severity', () => { expect(ev('Close Suez for 30 days')).toMatchObject({ kind: 'passage', duration: 30, severity: 1 }); expect(ev('close hormuz 95% 3 weeks')).toMatchObject({ severity: 0.95, duration: 21 }); expect(ev('shut the red sea').duration).toBeNull(); });
  it('labels ports once and distinguishes partial closures from a full stop', () => {
    expect(ev('close port klang').label).toBe('Port Klang closed');
    expect(ev('restrict shanghai 40%').label).toBe('Port of Shanghai at 60% capacity');
  });
  it('tells ports, passages and countries apart', () => { expect(ev('close shanghai 2 weeks').kind).toBe('port'); expect(ev('close taiwan').kind).toBe('blockade'); expect(ev('close taiwan strait').kind).toBe('passage'); });
  it('reads tariffs as importer first', () => { const e = ev('tariff us on china 60%'); expect(w.areas[e.to![0]].id).toBe('USA'); expect(w.areas[e.from![0]].id).toBe('CHN'); expect(e.severity).toBe(0.6); });
  it('cuts a single sector', () => { expect(ev('cut taiwan electronics 50% 60 days')).toMatchObject({ kind: 'output', sector: 8, severity: 0.5 }); });
  it('explains what went wrong', () => { expect(parse(w, 'close atlantis')).toMatchObject({ do: 'error' }); expect(parse(w, 'tariff china')).toMatchObject({ do: 'error' }); expect(parse(w, 'go rotterdam')).toMatchObject({ do: 'go' }); });
  it('scenarios resolve to real places', () => { for (const s of SCENARIOS) for (const e of s.events(w)) for (const k of ['passage', 'area'] as const) if (e[k] !== undefined) expect(e[k]).toBeGreaterThanOrEqual(0); });
});
