import { describe, expect, it } from 'vitest';
import { initialScale } from '../src/globe/Globe';
import { Hulls } from '../src/globe/hulls';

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
