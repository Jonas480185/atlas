import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Raycaster, Sphere, Vector2, Vector3 } from 'three';
import { initialScale } from '../src/globe/Globe';
import { Hulls } from '../src/globe/hulls';
import { Tiles } from '../src/globe/tiles';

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
  it('only builds a detailed hull for the container ship being followed and reuses it', () => {
    const hulls = new Hulls({}, {});
    const draw = (c: number, selected: number, aboard: boolean) =>
      hulls.push(c, 0, 0, 1, 1, 0, 0, .0011, 1, 1, 0, selected, .5, aboard);
    hulls.begin();
    draw(0, 1, false);
    draw(0, 0, true);
    draw(1, 1, true);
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
