import { describe, expect, it } from 'vitest';
import { Engine } from '../src/sim/engine';
import { producerIndex } from '../src/sim/economy';
import { loadWorld } from '../src/sim/nodeWorld';
import { closePassage } from '../src/ui/scenarios';
import { visibleHistory } from '../src/ui/store';

describe('simulated stock index', () => {
  const values = (a: number[], b: number[], c: number[]) =>
    producerIndex(Float64Array.from(a), Float64Array.from(b), Float64Array.from(c));

  it('starts at par and follows current sales volume at unchanged prices', () => {
    expect(values([1, 3], [1, 3], [1, 1])).toBe(1);
    expect(values([1, 3], [0, 3], [1, 1])).toBe(.75);
    expect(values([1], [1.01], [1])).toBe(1.01);
  });

  it('lets a cost shock eat into a ten percent margin, with a floor per constituent', () => {
    expect(values([1], [1], [1.01])).toBeCloseTo(.9);
    expect(values([1, 3], [1, 3], [4, 1])).toBe(.75);
    expect(values([1], [1], [.99])).toBeCloseTo(1.1);
    expect(values([1], [1], [2])).toBe(0);
  });

  it('reads the economy once per snapshot and restores the correct day in review', () => {
    const w = loadWorld(), sim = new Engine(w, 200);
    sim.advance(4);
    expect(sim.snapshot().world.equity).toBeCloseTo(1, 7);
    sim.add(closePassage(w, 'suez', 1, 90));
    const gate = sim.snapshot();
    expect(gate.world.equity).toBeCloseTo(1, 7);
    sim.advance(21);
    const later = sim.snapshot();
    expect(later.world.equity).toBeLessThan(.999);
    expect(later.world.equity).toBeGreaterThan(.9);
    expect(sim.snapshot()).toEqual(later);
    const point = visibleHistory({ snap: later, review: later.day, history: [] })[0];
    expect(point.equity).toBe(later.world.equity);
    const early = visibleHistory({ snap: gate, review: gate.day, history: [point] });
    expect(early.map(p => p.equity)).toEqual([gate.world.equity]);
  });
});
