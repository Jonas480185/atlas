import { expect, it } from 'vitest';
import { Engine } from '../src/sim/engine';
import { loadWorld } from '../src/sim/nodeWorld';
import { SCENARIOS } from '../src/ui/scenarios';
import comparisons from '../src/ui/validation.json';

it('compares ship counts with ship counts for the Red Sea scenario', () => {
  const world = loadWorld(), sim = new Engine(world, 800);
  sim.advance(5);
  sim.add(SCENARIOS.find(s => s.id === 'redsea')!.events(world)[0]);

  for (const [id, label] of [['suez', 'Suez'], ['good_hope', 'Cape']]) {
    const row = comparisons.find(r => r.check.includes('Red Sea') && r.check.includes(label))!;
    const i = world.net.passages.findIndex(p => p.id === id);
    const { passLoad, passLoad0, passMt, passMt0 } = sim.freight;
    expect(Number(row.simulated)).toBeCloseTo(passLoad[i] / passLoad0[i], 2);
    expect(Number(row.simulated)).not.toBeCloseTo(passMt[i] / passMt0[i], 2);

    const data = world.portwatch[world.net.passages[i].pw];
    const counts = (first: number, last: number) => data.ym.flatMap((ym, j) =>
      ym >= first && ym <= last ? [data.n[j]] : []);
    const mean = (v: number[]) => v.reduce((sum, n) => sum + n, 0) / v.length;
    expect(Number(row.observed)).toBeCloseTo(mean(counts(202402, 202412)) / mean(counts(202301, 202310)), 2);
  }
});
