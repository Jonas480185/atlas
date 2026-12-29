import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Raycaster, Sphere, Vector2, Vector3 } from 'three';
import { initialScale } from '../src/globe/Globe';
import { Hulls } from '../src/globe/hulls';
import { Tiles } from '../src/globe/tiles';
import { Vessels } from '../src/globe/vessels';
import { toXYZ, type World } from '../src/sim/data';
import type { Voyage } from '../src/sim/ships';

describe('initial rendering scale', () => {
  it('budgets the first frames on large Retina displays', () => {
    expect(initialScale(1440, 900, 2, true)).toBeCloseTo(1.25);
    expect(initialScale(3840, 2160, 2, true)).toBe(0.6);
  });
  it('keeps native resolution when it fits and respects the low quality limit', () => {
    expect(initialScale(1440, 900, 1, true)).toBe(1);
    expect(initialScale(390, 844, 3, false)).toBe(1.5);
    expect(initialScale(390, 844, 3, true)).toBe(2);
    expect(initialScale(800, 600, 0.5, false)).toBe(0.5);
  });
});

describe('ship models', () => {
  it('clears the camera sightline only while aboard, preserving the rest of the traffic', () => {
    const world = { net: { xyz: toXYZ(30, 0, new Float32Array(3)) } } as World;
    const cam = new Vector3();
    const fleet = new Vessels(world, new Vector2(), cam, 3, {});
    // A car carrier in the foreground, the ship we are on, and a distant tanker.
    const sail = (id: number, cls: number, lon: number): Voyage => ({
      id, cls, lon, lat: 0, laden: true, from: 0, to: 1, nodes: [0], flow: 0, t0: 1,
      speed: 500, stop: -1, resume: 0, status: 2, departed: 0, eta: 7,
    });
    fleet.set([sail(0, 4, -.08), sail(1, 0, 0), sail(2, 1, .22)], 1);
    fleet.model = 1;
    fleet.sel = 1;
    fleet.update(1, 0);
    cam.fromArray(fleet.pos, 3).setLength(1.00061);
    cam.x -= .0025;
    const visibility = () => [0, 1, 2].map(i => fleet.mesh.geometry.getAttribute('q').getW(i));
    fleet.aboard = true;
    fleet.update(1, 0);
    expect(visibility()).toEqual([0, 1, 1]);
    expect(fleet.hulls.n).toEqual([0, 1, 0, 0, 0, 1]);
    // At 1x, one frame can carry both ships several hull lengths forward.
    // The camera is still at the last displayed position during this update.
    fleet.update(1.06, 1 / 60);
    expect(visibility()).toEqual([0, 1, 1]);
    fleet.aboard = false;
    fleet.update(1, 0);
    expect(visibility()).toEqual([1, 1, 1]);
    expect(fleet.hulls.n).toEqual([1, 1, 0, 0, 1, 0]);
  });
  it('only builds detailed cargo and gas hulls when needed and reuses them', () => {
    const hulls = new Hulls({}, {});
    const draw = (c: number, selected: number, aboard: boolean) =>
      hulls.push(c, 0, 0, 1, 1, 0, 0, .0011, 1, 1, 0, selected, .5, aboard);
    hulls.begin();
    draw(0, 1, false);
    draw(0, 0, true);
    draw(1, 1, false);
    hulls.end();
    expect(hulls.n).toEqual([2, 1, 0, 0, 0]);
    hulls.begin();
    draw(0, 1, true);
    draw(0, 0, true);
    hulls.end();
    expect(hulls.n).toEqual([1, 0, 0, 0, 0, 1]);
    const ship = hulls.group.children[5];
    hulls.begin();
    hulls.end();
    expect(hulls.group.visible).toBe(false);
    hulls.begin();
    draw(0, 1, true);
    hulls.end();
    expect(hulls.group.children[5]).toBe(ship);
    expect(hulls.group.visible).toBe(true);
    hulls.begin();
    draw(2, 1, true);
    draw(2, 0, true);
    hulls.end();
    expect(hulls.n).toEqual([0, 0, 1, 0, 0, 0, 1]);
    expect(hulls.group.children[6]).not.toBe(ship);
    hulls.begin();
    draw(1, 1, true);
    hulls.end();
    expect(hulls.n).toEqual([0, 0, 0, 0, 0, 0, 0, 1]);
  });
});

describe('terrain visibility', () => {
  it.each([.46, 1.6])('keeps the water under and ahead of a deck camera at aspect %f', aspect => {
    const tiles = new Tiles(40, 2, 8);
    const camera = new PerspectiveCamera(32, aspect, .0002, 16);
    camera.position.set(0, 0, 1.00064);
    camera.up.set(0, 0, 1);
    camera.lookAt(0, .002, 1.0003);
    camera.updateMatrixWorld();
    tiles.update(camera);
    const ray = new Raycaster(), sea = new Sphere(new Vector3(), 1.00025);
    // At this altitude all hits lie on the +Z cube face. Test the actual
    // per-instance offsets and axes used to draw the water.
    const attr = (name: string, i: number) => new Vector3().fromBufferAttribute(tiles.g.getAttribute(name), i);
    const boxes = Array.from({ length: tiles.count }, (_, i) => {
      const start = attr('o', i);
      return { start, end: start.clone().add(attr('ax', i)).add(attr('ay', i)) };
    });
    for (let x = -.99; x <= 1; x += .11) for (let y = -.99; y <= .4; y += .11) {
      ray.setFromCamera(new Vector2(x, y), camera);
      const p = ray.ray.intersectSphere(sea, new Vector3());
      if (!p) continue;
      p.divideScalar(p.z);
      expect(boxes.some(({ start, end }) => p.x >= start.x && p.x <= end.x && p.y >= start.y && p.y <= end.y)).toBe(true);
    }
  });
});
