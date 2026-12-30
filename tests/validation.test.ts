import { expect, it } from 'vitest';
import { panamaChart } from '../scripts/panama-chart';
import { Engine } from '../src/sim/engine';
import { loadWorld } from '../src/sim/nodeWorld';
import { SCENARIOS } from '../src/ui/scenarios';
import comparisons from '../src/ui/validation.json';

it('reproduces the first 30 days of container freight in the README', async () => {
  const world = loadWorld(), sim = new Engine(world, 800);
  const c = world.classes.indexOf('Container');
  const [drought] = SCENARIOS.find(s => s.id === 'panama')!.events(world);
  expect(drought.severity).toBe(0.45);
  sim.advance(7);
  sim.add(drought);
  const days = Array.from({ length: 31 }, (_, day) => {
    if (day > 0) sim.advance(1);
    const { work, work0 } = sim.freight;
    return { rate: sim.eco.rate[c], work: work[c] / work0[c] };
  });

  // The new routes take effect immediately. Spot rates adjust once a day.
  expect(days[0].rate).toBe(1);
  expect(days[0].work).toBeCloseTo(1.028, 3);
  const usage = days[0].work / (1 + (days[0].work - 1) / 420);
  expect(days[1].rate).toBeCloseTo(1 + (usage ** 8.5 - 1) / 14, 8);
  expect(days[30].rate).toBeCloseTo(1.169, 3);
  await expect(panamaChart(days)).toMatchFileSnapshot('../docs/media/containerfracht.svg');
});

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
