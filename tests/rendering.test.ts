import { describe, expect, it } from 'vitest';
import { initialScale } from '../src/globe/Globe';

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
