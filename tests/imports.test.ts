import { describe, expect, it } from 'vitest';
import { Engine } from '../src/sim/engine';
import { loadWorld } from '../src/sim/nodeWorld';
import { dailyImports, formatGap, importGap } from '../src/ui/imports';
import { closePassage } from '../src/ui/scenarios';

const w = loadWorld();

describe('daily goods imports', () => {
  it('uses the same goods and domestic-flow boundary as the economy, for all modes', () => {
    // Each origin × destination has two goods sectors and a service.
    const T = Float32Array.of(365, 365, 365, 730, 1, 365, 365, .5, 365, 730, 730, 730);
    const small = { ...w, R: 2, S: 3, G: 2, T, sea: new Float32Array(4 * w.C) };
    const daily = dailyImports(small);
    expect([...daily]).toEqual([1, 2]);
    expect(dailyImports(small)).toBe(daily);
    expect(dailyImports(w).length).toBe(w.R);
    expect(dailyImports(w).reduce((a, b) => a + b, 0)).toBeCloseTo(45229.5373, 3);
  });

  it('reconciles daily regional values with the world total, including during recovery', () => {
    const sim = new Engine(w, 50);
    expect(importGap(w, sim.snapshot())).toBe(0);
    sim.add(closePassage(w, 'suez', 1, 90));
    sim.advance(22);
    const low = sim.snapshot();
    sim.advance(98);
    const rebound = sim.snapshot();
    expect(formatGap(importGap(w, low))).toBe('−$4.74B');
    expect(formatGap(importGap(w, low, w.areaOf.DEU))).toBe('−$370M');
    expect(formatGap(importGap(w, rebound))).toBe('+$2.57B');
    for (const snap of [low, rebound]) {
      const sum = w.areas.reduce((value, _, area) => value + importGap(w, snap, area), 0);
      // The worker rounds area indices to Float32 before posting a snapshot.
      expect(sum).toBeCloseTo(importGap(w, snap), 2);
    }
  });

  it('keeps signs through the change of unit and suppresses sub-million rounding noise', () => {
    expect(formatGap(-10544.11)).toBe('−$10.54B');
    expect(formatGap(968.39)).toBe('+$968M');
    expect(formatGap(-999.6)).toBe('−$1.00B');
    expect(formatGap(-.5)).toBe('−$1M');
    for (const v of [0, -.49, .49]) expect(formatGap(v)).toBe('$0');
    expect(formatGap(NaN)).toBe('—');
  });
});
