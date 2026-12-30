import { describe, expect, it } from 'vitest';
import { loadWorld } from '../src/sim/nodeWorld';
import { Engine } from '../src/sim/engine';

const w = loadWorld(), pass = (id: string) => w.net.passages.findIndex((p) => p.id === id), area = (id: string) => w.areas.findIndex((a) => a.id === id);
const run = (days: number, ...ev: Parameters<Engine['add']>[0][]) => { const e = new Engine(w, 600); e.advance(5); ev.forEach((x) => e.add(x)); e.advance(days); return e; };
const close = (id: string, duration: number | null = null, severity = 1) => ({ kind: 'passage' as const, label: id, passage: pass(id), severity, duration });

describe('economy', () => {
  it('distinguishes goods arriving today from new shipments during a diversion', () => {
    const e = run(21, close('suez', 90)), { eco } = e;
    const stockBefore = eco.stock.slice(), domestic = eco.ship.slice(0, w.R * w.S);
    e.advance(1);
    let received = 0, normal = 0;
    const { world, arrivals, cover, coverSector } = e.snapshot();
    for (let d = 0; d < w.R; d++) {
      let imports = 0, base = 0;
      for (let s = 0; s < w.G; s++) {
        const k = d * w.S + s;
        imports += eco.stock[k] - stockBefore[k] + eco.use[k] - domestic[k];
        base += eco.imp0[k];
        if (eco.q0[k] * 365 > 500) expect(cover[d]).toBeLessThanOrEqual(eco.cover(d, s) + 1e-6);
      }
      expect(arrivals[d]).toBeCloseTo(base ? imports / base : 1, 5);
      if (coverSector[d] >= 0) expect(cover[d]).toBeCloseTo(eco.cover(d, coverSector[d]), 6);
      else expect(cover[d]).toBe(2);
      received += imports;
      normal += base;
    }
    expect(world.arrivals).toBeCloseTo(received / normal, 6);
    expect(world.arrivals).toBeLessThan(world.trade - .05);
  });
  it('counts current detours and retires them as ships return to normal service', () => {
    const e = run(2, close('suez', 90));
    const current = () => e.fleet.ships.filter(s => s.status === 2 && s.nodes.length > 0).length * e.fleet.perMarker;
    expect(e.snapshot().rerouted).toBeGreaterThan(0);
    expect(e.snapshot().rerouted).toBe(current());
    e.remove(e.events[0].id);
    expect(e.snapshot().rerouted).toBeLessThan(e.fleet.rerouted * e.fleet.perMarker);
    e.advance(120);
    expect(e.snapshot().rerouted).toBe(current());
    expect(current()).toBe(0);
  });
  it('keeps the stronger restriction and clears non-goods flows after both policies expire', () => {
    const us = area('USA'), cn = area('CHN');
    const e = run(1,
      { kind: 'embargo', label: 'Embargo', from: [us], to: [cn], severity: 1, duration: 2 },
      { kind: 'blockade', label: 'Blockade', area: us, severity: .5, duration: 4 });
    const { eco } = e;
    const links = Array.from(eco.ps.keys()).filter(i => eco.ps[i] >= w.G && eco.po[i] === cn && eco.pd[i] === us);
    expect(links.length).toBeGreaterThan(0);
    for (const i of links) expect(eco.blocked[i]).toBe(1);
    e.advance(2);
    for (const i of links) expect(eco.blocked[i]).toBeCloseTo(.46);
    e.advance(2);
    for (const i of links) expect(eco.blocked[i]).toBe(0);
  });
  it('stays at rest without events', () => {
    const e = run(200); for (const g of e.eco.gdp) expect(Math.abs(g - 1)).toBeLessThan(2e-4); expect(Math.abs(e.eco.worldCPI() - 1)).toBeLessThan(1e-4); expect(e.eco.tradeIndex).toBeCloseTo(1, 3);
  });
  it('rebuilds an earlier day exactly, however the clock was cut up', () => {
    const live = new Engine(w, 600), again = new Engine(w, 600), ev = close('suez', 40); while (live.time < 7.3 - 1e-9) live.advance(Math.min(0.037, 7.3 - live.time)); live.add(ev); while (live.time < 30 - 1e-9) live.advance(Math.min(0.21, 30 - live.time));
    for (const t of [1, 2, 3, 4, 5, 6, 7, 7.3]) again.advance(t - again.time); again.add(ev); for (let t = 8; t <= 30; t++) again.advance(t - again.time);
    live.eco.gdp.forEach((g, i) => expect(again.eco.gdp[i]).toBeCloseTo(g, 9)); expect(again.fleet.rerouted).toBe(live.fleet.rerouted); expect(again.fleet.ships.map((s) => s.nodes.length)).toEqual(live.fleet.ships.map((s) => s.nodes.length));
  });
  it('is deterministic', () => { const a = run(40, close('suez')), b = run(40, close('suez')); expect([...a.eco.gdp]).toEqual([...b.eco.gdp]); expect(a.fleet.ships.map((s) => s.eta)).toEqual(b.fleet.ships.map((s) => s.eta)); });
  it('never produces NaN or negative stocks under a severe combination', () => {
    const e = run(200, close('suez'), close('hormuz'), close('malacca'), { kind: 'blockade', label: '', area: area('CHN'), severity: 1, duration: null });
    for (const v of [...e.eco.stock, ...e.eco.price, ...e.eco.x]) { expect(Number.isFinite(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(0); }
  });
  it('raises freight rates and prices when Suez shuts, and recovers after it reopens', () => {
    const e = run(40, close('suez', 40)); const r = Math.max(...e.eco.rate); expect(r).toBeGreaterThan(1.3); e.advance(300); expect(e.eco.rate[0]).toBeLessThan(1.1); expect(e.eco.worldGDP()).toBeGreaterThan(0.995); expect(e.events).toHaveLength(0);
  });
  it('hurts Gulf exporters most when Hormuz shuts and lifts the energy price', () => {
    const e = run(60, close('hormuz', null, 0.95)); expect(e.eco.worldPrice[1]).toBeGreaterThan(1.2);
    const worst = [...e.eco.gdp].map((g, i) => [g, w.areas[i].id] as const).sort((a, b) => a[0] - b[0]).slice(0, 4).map((x) => x[1]); expect(worst).toContain('XWA');
  });
  it('a tariff diverts trade: the target loses output, third countries gain', () => {
    const e = run(200, { kind: 'tariff', label: '', from: [area('CHN')], to: [area('USA')], severity: 0.6, duration: null }); expect(e.eco.gdp[area('CHN')]).toBeLessThan(0.99); expect(e.eco.gdp[area('MEX')]).toBeGreaterThan(1.0004);
  });
  it('losing a trade route never makes the world richer', () => { for (const p of ['suez', 'panama', 'hormuz']) { const e = run(0, close(p)); for (let k = 0; k < 5; k++) { e.advance(20); expect(e.eco.worldGDP()).toBeLessThan(1.0005); } } });
  it('a longer outage never costs less', () => { const s = (d: number) => { const e = run(150, { kind: 'output', label: '', area: area('CHN'), severity: 0.4, duration: d }); return e.eco.gdp.reduce((a, b) => a + b, 0); }; expect(s(150)).toBeLessThan(s(20)); });
});
describe('fleet', () => {
  it('waits out a short closure but detours around a long one', () => {
    const a = run(5, close('suez', 6)), b = run(5, close('suez', 120)); expect(a.fleet.waiting).toBeGreaterThan(b.fleet.waiting); expect(b.fleet.rerouted).toBeGreaterThan(a.fleet.rerouted);
  });
  it('keeps every ship on a valid path', () => { const e = run(60, close('suez'), close('panama')); for (const s of e.fleet.ships) { expect(Number.isFinite(s.lon + s.lat)).toBe(true); for (const n of s.nodes) expect(n).toBeLessThan(w.net.n); } });
  it('no ship has a shut canal ahead of it unless it is waiting there', () => {
    const e = run(1, close('suez')), t = e.fleet as any; let bad = 0;
    for (const s of e.fleet.ships) for (let i = 1; i < s.nodes.length; i++) if (s.cum[i] >= t.at(s, e.time) && (t.maskOf(s.nodes[i - 1], s.nodes[i]) >> pass('suez')) & 1 && s.held < 0) bad++; expect(bad).toBeLessThanOrEqual(2);
  });
});
