import { describe, expect, it } from 'vitest';
import { gapDay, shipHeld } from '../src/ui/lessons';
import { loadWorld } from '../src/sim/nodeWorld';
import { HORIZON, intervention, simulateTrial, type CaseId } from '../src/sim/trials';

const w = loadWorld();
function run(id: CaseId, value: number, ships = 2200) {
  const gen = simulateTrial(w, ships, { id, value });
  let step = gen.next();
  while (!step.done) step = gen.next();
  const result = step.value;
  expect(result.days).toHaveLength(HORIZON + 1);
  expect(result.days[result.low].local).toEqual(Math.min(...result.days.map(d => d.local)));
  expect(result.days.every(d => d.docked.every(s => s.to === result.original.to && !s.nodes.length))).toBe(true);
  return result;
}

describe('scenario journeys', () => {
  it('compares the same cargo, stopping at its actual berth on both routes', () => {
    const short = run('suez', 6), long = run('suez', 90);
    expect(short.original).toEqual(long.original);
    const { id, departed } = short.original;
    const anchored = short.sea.voyages[id];
    expect(shipHeld(short)).toBe(true);
    expect(shipHeld(long)).toBe(false);
    expect(gapDay(short,long,'local')).toBe(23);
    expect(gapDay(short,long,'other')).toBe(36);
    expect(gapDay(long,short,'local')).toBe(gapDay(short,long,'local'));
    expect(gapDay(short,short,'local')).toBeNull();
    expect(anchored.stop).toBeGreaterThan(0);
    expect(anchored.stop / anchored.speed + anchored.t0).toBeLessThan(short.sea.snapshot.day);
    expect(long.sea.voyages[id].status).toBe(2);
    expect(short.sea.snapshot.waiting).toBeGreaterThan(long.sea.snapshot.waiting);
    expect(short.berth!.day).toBeLessThan(long.berth!.day);
    for (const r of [short, long]) {
      const alongside = r.berth!.docked.find(s => s.id === id)!;
      expect(alongside.departed).toBe(departed);
      expect(alongside.to).toBe(short.original.to);
      expect(alongside.t0).toBe(r.berth!.day);
      expect(alongside.nodes).toEqual([]);
    }
    expect(long.days[long.high].other).toBeGreaterThan(2);
    expect(short.days[short.high].other).toBeLessThan(2);
  }, 20000);

  it('leaves the gas carrier at anchor without inventing a delivery', () => {
    const r = run('hormuz', 95, 4200), v = r.sea.voyages[r.original.id];
    expect(v.cls).toBe(2);
    expect(v.resume).toBe(Infinity);
    expect(r.berth).toBeNull();
    expect(r.days[5].local).toBeCloseTo(1, 3);
    expect(r.days[5].other).toBeGreaterThan(1.1);
    expect(r.days[60].local).toBeLessThan(.85);
    expect(r.days.every(d => !d.docked.some(s => s.id === v.id))).toBe(true);
  }, 15000);

  it('separates departures, a shipment already at sea and the delayed drop in goods due', () => {
    const r = run('china', 15), v = r.sea.voyages[r.original.id];
    expect(v.departed).toBeLessThan(0);
    // Reviewing the route must not move its origin while leaving the
    // original sailing time and waypoints in place.
    expect(v).toEqual(r.original);
    expect(r.berth!.day).toBe(Math.ceil(r.original.eta * 4) / 4);
    expect(r.days[5].other).toBeLessThan(.96);
    expect(r.days[5].local).toBeCloseTo(1, 5);
    expect(r.low).toBeGreaterThan(15);
    expect(r.days[r.low].local).toBeLessThan(.9);
    expect(r.days[r.low].other).toBeGreaterThan(.97);
    expect(r.days[r.low].imports).toBeGreaterThan(r.days[r.low].local);
  }, 15000);

  it('distinguishes overlapping deliveries from dispatches at the end of the horizon', () => {
    const medium = run('china', 45), long = run('china', 90);
    expect(gapDay(medium,long,'local')).toBeNull();
    expect(gapDay(medium,long,'other')).toBe(60);
    expect(medium.days[60].other-long.days[60].other).toBeGreaterThan(.1);
  }, 20000);

  it('keeps incompatible settings out of a comparison', () => {
    expect(() => intervention(w, { id: 'suez', value: 95 })).toThrow();
    expect(intervention(w, { id: 'hormuz', value: 50 })).toMatchObject({ duration: null, severity: .5 });
    expect(intervention(w, { id: 'china', value: 15 })).toMatchObject({ duration: 15, severity: .25 });
  });
});
