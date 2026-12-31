import { describe, expect, it } from 'vitest';
import { loadWorld } from '../src/sim/nodeWorld';
import { destinations } from '../src/sim/destinations';
import { Engine } from '../src/sim/engine';
import { closePassage } from '../src/ui/scenarios';

const w = loadWorld();
describe('passage exposure', () => {
  it('ranks actual receiving ports and reconciles each share with the complete baseline', () => {
    const { mask0 } = new Engine(w, 200).freight;
    const rows = destinations(w, mask0);
    expect(rows).toHaveLength(w.net.passages.length);
    rows.forEach(({ total, links }, p) => {
      const byPort = new Map<number, number>();
      mask0.forEach((bits, i) => {
        if (bits & 1 << p) {
          const port = w.flows.d[i];
          byPort.set(port, (byPort.get(port) ?? 0) + w.flows.t[i]);
        }
      });
      const ranked = [...byPort.values()].sort((a, b) => b - a);
      expect(total).toBeCloseTo(ranked.reduce((a, b) => a + b, 0), 2);
      expect(links.map(l => l.tonnes)).toEqual(ranked.slice(0, 6));
      for (const l of links) expect(byPort.get(l.port)).toBe(l.tonnes);
    });
  });
  it('distinguishes ships holding at Hormuz from those still approaching it', () => {
    const engine = new Engine(w, 2200);
    const closure = engine.add(closePassage(w, 'hormuz', 1, 60));
    expect(engine.fleet.drain().some(v => v.held === closure.passage && v.stop > 0)).toBe(true);
    engine.remove(closure.id);
    expect(engine.fleet.drain().every(v => v.held !== closure.passage)).toBe(true);
  });
});
