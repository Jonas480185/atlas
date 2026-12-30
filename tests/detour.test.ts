import { Vector2, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { findDetour } from '../src/globe/detour';
import { Vessels } from '../src/globe/vessels';
import { Engine } from '../src/sim/engine';
import { loadWorld } from '../src/sim/nodeWorld';
import { closePassage } from '../src/ui/scenarios';

const world = loadWorld();

function sail(ships: number, day: number, passage: string) {
  const engine = new Engine(world, ships);
  const fleet = new Vessels(world, new Vector2(), new Vector3(), ships, {});
  engine.advance(day);
  fleet.set(engine.fleet.ships.map(s => engine.fleet.voyage(s.id)), day);
  engine.fleet.dirty.clear();
  const before = fleet.tracks.slice();
  engine.add(closePassage(world, passage, 1, 90));
  fleet.set(engine.fleet.drain(), day);
  return { before, after: fleet.tracks };
}

describe('ship comparison', () => {
  it.each([[2200, 0], [4200, 10.75], [2200, 50]])('follows one laden ship in a fleet of %i at day %f', (ships, day) => {
    const { before, after } = sail(ships, day, 'suez');
    const comparison = findDetour(world, before, after)!;
    const { track, original, extraDays } = comparison, { v } = track, old = before[v.id];
    expect(v.laden).toBe(true);
    expect(v.status).toBe(2);
    expect(v.departed).toBe(old.v.departed);
    expect(v.t0).toBe(day);
    expect(extraDays).toBeCloseTo(v.eta - old.v.eta);
    expect(extraDays).toBeGreaterThan(0);
    expect(original.slice(0, 3)).toEqual(track.xyz.slice(0, 3));
    expect(original.slice(-3)).toEqual(track.xyz.slice(-3));
    expect(original.slice(3, 6)).not.toEqual(old.xyz.slice(0, 3));
    expect(findDetour(world, after, after)).toBeNull();
    const nextVoyage = { ...v, departed: v.departed + 10 };
    expect(findDetour(world, before, [{ ...track, v: nextVoyage }])).toBeNull();
  });
  it('does not present a different disruption as a Suez diversion', () => {
    const { before, after } = sail(2200, 8, 'hormuz');
    expect(findDetour(world, before, after)).toBeNull();
  });
});
