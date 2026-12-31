import { describe, expect, it } from 'vitest';
import { BASKETS } from '../src/sim/markets';
import { treemap } from '../src/ui/treemap';

describe('industry treemap', () => {
  for (const [name, rows] of Object.entries(BASKETS)) {
    const weights = rows.map(row => row.weight);
    it.each([.5, 1, 1.6, 2, 3.5])(`${name} fills the panel without overlap at aspect %s`, aspect => {
      const tiles = treemap(weights, aspect);
      expect(tiles).toHaveLength(weights.length);
      expect(tiles).toEqual(treemap(weights, aspect));
      expect(tiles[0]).toMatchObject({ x: 0, y: 0 });
      let area = 0;
      tiles.forEach(({ x, y, width, height }, i) => {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x + width).toBeLessThanOrEqual(1);
        expect(y + height).toBeLessThanOrEqual(1);
        expect(width * height).toBeCloseTo(weights[i], 12);
        area += width * height;
        for (const other of tiles.slice(0, i)) {
          const dx = Math.min(x + width, other.x + other.width) - Math.max(x, other.x);
          const dy = Math.min(y + height, other.y + other.height) - Math.max(y, other.y);
          expect(Math.min(dx, dy)).toBeLessThanOrEqual(1e-12);
        }
      });
      expect(area).toBeCloseTo(1, 12);
    });
  }

  it('uses the longer screen dimension and keeps the original indices', () => {
    const weights = [1, 3] as const;
    expect(treemap(weights, 2)).toEqual([
      { x: .75, y: 0, width: .25, height: 1 }, { x: 0, y: 0, width: .75, height: 1 },
    ]);
    expect(treemap(weights, .5)).toEqual([
      { x: 0, y: .75, width: 1, height: .25 }, { x: 0, y: 0, width: 1, height: .75 },
    ]);
  });

  it('reserves no area for empty holdings', () => {
    expect(treemap([], 2)).toEqual([]);
    expect(treemap([0, 3], 2)).toEqual([
      { x: 0, y: 0, width: 0, height: 0 }, { x: 0, y: 0, width: 1, height: 1 },
    ]);
  });
});
