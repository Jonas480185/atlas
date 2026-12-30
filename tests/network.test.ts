import { describe, expect, it } from 'vitest';
import { loadWorld } from '../src/sim/nodeWorld';
import { Freight } from '../src/sim/freight';
import { Router, type Tree } from '../src/sim/router';
import type { SimEvent } from '../src/sim/events';

const w = loadWorld(), f = new Freight(w);
const pass = (id: string) => w.net.passages.findIndex((p) => p.id === id), gw = (n: string) => w.gateways.findIndex((g) => g.name === n);
const shut = (id: string, severity = 1): SimEvent => ({ id: 1, kind: 'passage', label: '', passage: pass(id), severity, start: 0, duration: null });
const nm = (a: string, b: string, closed: string[] = []) => {
  f.update(closed.map((c) => shut(c)), 0);
  const out = { km: 0, mask: 0, after: new Float32Array(w.net.passages.length) };
  f.open.trace(w.gateways[gw(a)].node, w.gateways[gw(b)].node, 0, out); return out.km / 1.852;
};

describe('sea routes', () => {
  it('reuses destination trees only while costs match, even if the caller mutates the waits', () => {
    const wait = new Float64Array(w.net.passages.length), router = new Router(w, { wait });
    const start = w.gateways[gw('Shanghai')].node, dest = w.gateways[gw('Rotterdam')].node;
    const open = router.tree(dest, 0), tanker = router.tree(dest, 1);
    router.setState({ wait: wait.slice() });
    expect(router.tree(dest, 0) === open).toBe(true);
    expect(router.tree(dest, 1) === tanker).toBe(true);
    wait[pass('suez')] = Infinity;
    router.setState({ wait });
    const closed = router.tree(dest, 0);
    expect(closed.dist[start]).toBeGreaterThan(open.dist[start]);
    expect(router.tree(dest, 1) === tanker).toBe(false);
    router.setState({ wait });
    expect(router.tree(dest, 0) === closed).toBe(true);
    wait[pass('suez')] = 0;
    router.setState({ wait });
    expect(router.tree(dest, 0).dist[start]).toBe(open.dist[start]);
  });
  // published port-to-port distances, nautical miles
  it.each([
    ['Shanghai', 'Rotterdam', [], 10525], ['Shanghai', 'Rotterdam', ['suez'], 13850], ['Singapore', 'Rotterdam', [], 8290], ['Singapore', 'Rotterdam', ['suez'], 11755],
    ['Shanghai', 'Los Angeles-Long Beach', [], 5710], ['Shanghai', 'New York-New Jersey', [], 10580], ['Santos', 'Shanghai', [], 11060]] as [string, string, string[], number][],
  )('%s to %s avoiding %s is within 5%% of the published distance', (a, b, c, d) => { expect(Math.abs(nm(a, b, c) / d - 1)).toBeLessThan(0.05); });
  it('reaches every gateway', () => { f.update([], 0); const t = f.open.tree(w.gateways[gw('Singapore')].node, 0); for (const g of w.gateways) expect(isFinite(t.dist[g.node])).toBe(true); });
  it.each(['suez', 'mandeb', 'panama', 'gibraltar', 'malacca'])('%s cannot be bypassed by a leg that slips past its gate', (id) => {
    f.update([shut(id, 0.5)], 0); const ex: number[] = [];
    for (let i = 0; i < w.nFlows; i++) if ((f.mask0[i] >> pass(id)) & 1 && f.blocked[i] < 0.1) ex.push(2 * (f.km[i] - f.km0[i]));
    ex.sort((a, b) => a - b); expect(ex[ex.length >> 1]).toBeGreaterThan(500);
  });
  it('blocks the Gulf when Hormuz is shut, with only bypass flows left', () => {
    f.update([shut('hormuz')], 0); const i = w.flows.o.findIndex((o, k) => o === gw('Hamad') && w.flows.c[k] === 1); expect(f.blocked[i]).toBe(1);
  });
});
describe('baseline cargo', () => {
  it('shares 397 shortest-path trees across all 35,430 baseline flows', () => {
    const router = new Router(w, { wait: new Float64Array(w.net.passages.length) });
    const trees = new Set<Tree>();
    for (let i = 0; i < w.nFlows; i++) {
      const dest = w.gateways[w.flows.d[i]].node;
      trees.add(router.tree(dest, Router.profile(w.flows.c[i])));
    }
    expect(w.nFlows).toBe(35430);
    expect(trees.size).toBe(397);
  });

  it.each([['suez', 'Suez Canal'], ['hormuz', 'Strait of Hormuz'], ['malacca', 'Malacca Strait'], ['gibraltar', 'Gibraltar Strait'], ['dover', 'Dover Strait'], ['taiwan', 'Taiwan Strait'], ['good_hope', 'Cape of Good Hope']])(
    '%s matches IMF PortWatch 2023 tonnage within 35%%', (id, n) => {
      const h = w.portwatch[n], v = h.cap.filter((_, k) => Math.floor(h.ym[k] / 100) === 2023), m = v.reduce((a, b) => a + b, 0) / v.length;
      expect(Math.abs(f.passMt0[pass(id)] / m - 1)).toBeLessThan(0.35);
    });
});
