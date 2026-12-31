import { describe, expect, it } from 'vitest';
import { Engine } from '../src/sim/engine';
import { loadWorld } from '../src/sim/nodeWorld';
import { BASKETS, FX, referenceRate, type Basket, type Pair } from '../src/sim/markets';
import { closePassage } from '../src/ui/scenarios';
import { visibleHistory } from '../src/ui/store';

const w = loadWorld();
const engine = () => new Engine(w, 50);
const stocks: Basket[] = ['us500', 'de40'];
const quotes = Object.keys(FX) as Pair[];

describe('equity and currency readings', () => {
  it('starts the two independent baskets at 100 and matches the dated ECB cross rates', () => {
    const m = engine().snapshot().markets;
    for (const id of stocks) {
      expect(m[id]).toBeCloseTo(1, 13);
      expect(BASKETS[id].reduce((s, row) => s + row.weight, 0)).toBeCloseTo(1, 12);
      expect(m.factors[id].every(x => x === 0)).toBe(true);
    }
    for (const key of quotes) expect(m[key]).toBeCloseTo(1, 12);
    expect(referenceRate('eurUsd')).toBe(1.105);
    expect(referenceRate('usdJpy')).toBeCloseTo(141.475113, 6);
    expect(referenceRate('usdCny')).toBeCloseTo(7.104887, 6);
    expect(referenceRate('gbpUsd')).toBeCloseTo(1.271503, 6);
  });

  it('links each move to its actual markets, countries and sectors', () => {
    const sim = engine();
    sim.eco.cost[w.areaOf.USA * w.S + 8] = 1.01;
    const us = sim.snapshot().markets;
    expect(us.us500).toBeCloseTo(1 - .289 * .1, 12);
    expect(us.de40).toBeCloseTo(1, 12);
    sim.eco.x[w.areaOf.FRA * w.S + 10] = 0;
    const de = sim.snapshot().markets;
    expect(de.us500).toEqual(us.us500);
    expect(de.de40).toBeCloseTo(1 - 3245950 / 46978863, 12);
    expect(us.de40).toBeCloseTo(1, 12);
    sim.eco.x.fill(0);
    for (const id of stocks) expect(sim.snapshot().markets[id]).toBe(0);
  });

  it('quotes units of the second currency and cancels common inflation', () => {
    const sim = engine();
    sim.eco.cpi.fill(1.07);
    for (const key of quotes) expect(sim.snapshot().markets[key]).toBeCloseTo(1, 12);
    sim.eco.cpi.fill(1);
    sim.eco.cpi[w.areaOf.USA] = 1.1;
    const dollar = sim.snapshot().markets;
    expect(dollar.eurUsd).toBeCloseTo(1.1, 12);
    expect(dollar.usdJpy).toBeCloseTo(1 / 1.1, 12);
    expect(dollar.usdCny * dollar.gbpUsd).toBeCloseTo(1, 12);
    sim.eco.cpi[w.areaOf.HRV] = 1.25;
    const euro = sim.snapshot().markets.eurUsd;
    expect(euro).toBeLessThan(1.1);
    expect(euro).toBeGreaterThan(1.09);
    sim.eco.cpi[w.areaOf.BGR] = 1.5;
    expect(sim.snapshot().markets.eurUsd).toBe(euro);
  });

  it('reconciles point contributions to market levels and reviews the saved day', () => {
    const sim = engine(), start = sim.snapshot();
    sim.add(closePassage(w, 'suez', 1, 90));
    sim.advance(45);
    const latest = sim.snapshot();
    expect(latest.markets.us500).not.toBe(latest.markets.de40);
    for (const id of stocks) {
      const total = latest.markets.factors[id].reduce((s, n) => s + n, 0);
      expect(total).toBeCloseTo(100 * (latest.markets[id] - 1), 10);
    }
    const [sample] = visibleHistory({ snap: latest, review: latest.day, history: [] });
    expect(sample.eurUsd).toBe(latest.markets.eurUsd);
    const [past] = visibleHistory({ snap: start, review: 0, history: [sample] });
    expect(past.us500).toBeCloseTo(1, 12);
    expect(past.factors.de40.every(v => v === 0)).toBe(true);
    expect(sim.snapshot()).toEqual(latest);
  });
});
