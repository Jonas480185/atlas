import { describe, expect, it } from 'vitest';
import { clockPeriod, deadline, recordedEvents, ruler } from '../src/ui/day-clock';

describe('simulation clock', () => {
  it('uses a daily scale at cruise speed and a weekly scale in fast forward', () => {
    expect([.03, .25, 1, 3, 8].map(clockPeriod)).toEqual([1, 1, 1, 7, 7]);
  });

  it('labels actual quarter-day expiries without rounding up to the next day', () => {
    expect(deadline(30.875)).toBe('30 · 21:00');
    expect(deadline(30.999999)).toBe('30 · 23:59');
    expect([90, 90.25, 90.5, 90.75].map(deadline)).toEqual(['90', '90 · 06:00', '90 · 12:00', '90 · 18:00']);
  });

  it('divides the exact time axis into whole days, excluding major tick marks', () => {
    for (const step of [10, 30, 90, 100, 300, 2400]) {
      const ticks = ruler(step, 6);
      expect(ticks.every(n => Number.isInteger(n) && n > 0 && n < step * 6 && n % step !== 0)).toBe(true);
      expect(ticks.at(0)! + ticks.at(-1)!).toBe(step * 6);
      expect(ticks.length).toBeLessThan(60);
    }
    expect(ruler(10, 1)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('only shows interventions known on the replay day, including exact expiries', () => {
    const marks = [
      { id: 1, start: 5.25, end: 9.5 },
      { id: 2, start: 6, end: null },
      { id: 3, start: 10, end: null },
    ];
    expect(recordedEvents(marks, 5)).toEqual([]);
    expect(recordedEvents(marks, 5.25)).toEqual([{ id: 1, start: 5.25, active: true, duration: 0 }]);
    expect(recordedEvents(marks, 7)).toEqual([
      { id: 1, start: 5.25, active: true, duration: 1.75 },
      { id: 2, start: 6, active: true, duration: 1 },
    ]);
    expect(recordedEvents(marks, 9.5)[0]).toEqual({ id: 1, start: 5.25, active: false, duration: 4.25 });
  });
});
