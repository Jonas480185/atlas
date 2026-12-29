import { describe, expect, it } from 'vitest';
import { Vector2, Vector3 } from 'three';
import { Harbours } from '../src/globe/harbours';
import { Vessels } from '../src/globe/vessels';
import { toXYZ, type World } from '../src/sim/data';
import type { Voyage } from '../src/sim/ships';

describe('ships at the quay', () => {
  it.each([2, 3, 4])('keeps %i berths apart and puts the tracked arrival near the centre', n => {
    const slots = Array.from({ length: n }, (_, i) => Harbours.offset(n, i));
    expect(Math.abs(slots[0])).toBeLessThan(.57);
    for (const x of slots) {
      expect(Math.abs(x)).toBeLessThan(n * .56);
      expect(slots.filter(y => Math.abs(x - y) < 1)).toHaveLength(1);
    }
  });

  it('can pick a moored ship near the water without corrupting the free fleet', () => {
    const world = { net: { xyz: toXYZ(35, 0, new Float32Array(3)) } } as World;
    const eye = new Vector3(0, .003, 1.001), fleet = new Vessels(world, new Vector2(), eye, 3, {});
    const dock = (id: number, cls: number): Voyage => ({ id, cls, lon: 0, lat: 0, nodes: [],
      from: 6, to: 6, status: 0, departed: 2, t0: 8, stop: 0, resume: 10, speed: 500, eta: 10, flow: 4, laden: true });
    const live = { ...dock(0, 3), nodes: [0] };
    fleet.set([live], 1);
    const original = fleet.tracks[0];
    fleet.preview([dock(0, 1), dock(1, 1), dock(2, 0)]);
    fleet.model = 1;
    fleet.len = .0011;
    fleet.alongside = 2;
    fleet.berth = (_, q, len, p, d) => {
      p.set(q * 1.12 * len, 0, 1).normalize();
      d.set(1, 0, 0);
      return q < 2;
    };
    fleet.update(8, 0);
    expect(fleet.unloading.get(6)).toBe(1);
    expect([...fleet.rendered.keys()]).toEqual([2, 1]);
    expect(fleet.pickHull(eye, new Vector3(0,0,1.00035).sub(eye).normalize())).toBe(2);
    expect(fleet.pickHull(eye, new Vector3(0,1,0))).toBe(-1);
    fleet.preview(null);
    fleet.update(2, 1);
    expect(fleet.unloading.size).toBe(0);
    expect(fleet.tracks).toEqual([original]);
    expect(fleet.tracks[0].v).toBe(live);
  });
});
