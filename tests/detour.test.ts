import { PerspectiveCamera, Vector2, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { findDetour, fitDetour } from '../src/globe/detour';
import { Vessels } from '../src/globe/vessels';
import { toXYZ } from '../src/sim/data';
import { Engine } from '../src/sim/engine';
import { loadWorld } from '../src/sim/nodeWorld';
import { closePassage } from '../src/ui/scenarios';

const world = loadWorld();
const gate = (id: string) => world.net.passages.findIndex(p => p.id === id);

function sail(ships: number, day: number, passage: string, severity = 1) {
  const engine = new Engine(world, ships);
  const fleet = new Vessels(world, new Vector2(), new Vector3(), ships, {});
  engine.advance(day);
  fleet.set(engine.fleet.ships.map(s => engine.fleet.voyage(s.id)), day);
  engine.fleet.dirty.clear();
  const before = fleet.tracks.slice();
  engine.add(closePassage(world, passage, severity, 90));
  fleet.set(engine.fleet.drain(), day);
  return { before, after: fleet.tracks };
}

describe('ship comparison', () => {
  it.each([[2200, 0], [4200, 10.75], [2200, 50]])('follows one laden ship in a fleet of %i at day %f', (ships, day) => {
    const { before, after } = sail(ships, day, 'suez');
    const comparison = findDetour(world, before, after)!;
    const { track, original, extraDays } = comparison, { v } = track, old = before[v.id];
    expect(comparison.passage).toBe(gate('suez'));
    expect(comparison.via).toBe(gate('good_hope'));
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
  it.each([
    { gateId: 'malacca', severity: 1, via: 'lombok' },
    { gateId: 'panama', severity: .45, via: 'horn' },
    { gateId: 'dover', severity: 1, via: null },
  ])('pairs two remaining routes for $gateId and fits them in both orientations', ({ gateId, severity, via }) => {
    const { before, after } = sail(4200, 0, gateId, severity);
    const detour = findDetour(world, before, after, gate(gateId))!;
    const { track, original, extraDays, extraKm } = detour, { v } = track, old = before[v.id];
    expect(detour.passage).toBe(gate(gateId));
    expect(detour.via).toBe(via ? gate(via) : null);
    expect(extraDays).toBeCloseTo(v.eta - old.v.eta);
    expect(extraKm).toBeCloseTo(track.cum.at(-1)! - (old.v.eta - v.t0) * old.v.speed, 1);
    expect(original.slice(0, 3)).toEqual(track.xyz.slice(0, 3));
    expect(original.slice(-3)).toEqual(track.xyz.slice(-3));
    expect(findDetour(world, before, after)).toBeNull();

    for (const aspect of [.52, 1.65]) {
      const view = fitDetour(detour, aspect);
      const fov = 360 / Math.PI * Math.atan(Math.tan(Math.PI * 16 / 180) * .86 / Math.min(1, aspect));
      const camera = new PerspectiveCamera(fov, aspect, .1, 16);
      camera.position.fromArray(toXYZ(view.lon, view.lat, [])).multiplyScalar(view.dist);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      for (const path of [original, track.xyz]) {
        for (let i = 0; i < path.length; i += 3) {
          const point = new Vector3().fromArray(path, i);
          expect(camera.position.dot(point)).toBeGreaterThan(1);
          const { x, y } = point.project(camera);
          expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(.9);
        }
      }
    }
  });

  it.each(['hormuz', 'bosporus'])('does not present a hold at %s as a detour', id => {
    const { before, after } = sail(2200, 8, id);
    expect(after.some(t => t.v.stop >= 0 && !Number.isFinite(t.v.eta))).toBe(true);
    expect(findDetour(world, before, after, gate(id))).toBeNull();
    expect(findDetour(world, before, after)).toBeNull();
  });
});
