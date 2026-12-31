import { describe, expect, it } from 'vitest';
import { Engine } from '../src/sim/engine';
import { referenceRate } from '../src/sim/markets';
import { loadWorld } from '../src/sim/nodeWorld';
import { trace } from '../src/ui/market-analysis';
import { sample, visibleHistory } from '../src/ui/store';
import { axisLabels, modelCsv, monthly, monthLabel, observedName, ordered, rankTraffic, ratio, trafficSpread, windowStart } from '../src/ui/terminal';

const world = loadWorld();
const initial = new Engine(world, 50).snapshot();
const base = sample(initial);

describe('observed traffic', () => {
  it('finds the widest absolute gap within the selected window and preserves direction', () => {
    const a = [90, 2, 1, 2], b = [0, 3, 5, 0];
    expect(trafficSpread(a, b, 1)).toEqual({ values: [-1, -4, 2], widest: 2, max: 4 });
    expect(trafficSpread(b, a, 1)).toEqual({ values: [1, 4, -2], widest: 2, max: 4 });
    expect(trafficSpread(a, a, 2)).toEqual({ values: [0, 0], widest: 2, max: 0 });
  });

  it('orders by the selected month without mutating the source or ranking missing ratios first', () => {
    const observations = [['A', 30, 60], ['B', 0, 75], ['C', 80, 40]] as const;
    const rows = observations.map(([name, base, last]) => ({
      name, last, values: [base, ...Array(11).fill(1), last],
    }));
    expect(rankTraffic(rows, 0, 'volume', -1).map(r => r.name)).toEqual(['C', 'A', 'B']);
    expect(rankTraffic(rows, 12, 'year', -1).map(r => r.name)).toEqual(['A', 'C', 'B']);
    expect(rankTraffic(rows, 12, 'year', 1).map(r => r.name)).toEqual(['C', 'A', 'B']);
    expect(rows.map(r => r.name)).toEqual(['A', 'B', 'C']);
  });

  it('only links exact passage matches to the map', () => {
    const find = (id: string) => world.net.passages.find(p => p.id === id)!;
    expect(observedName(find('suez'))).toBe('Suez Canal');
    expect(observedName(find('good_hope'))).toBe('Cape of Good Hope');
    expect(observedName(find('horn'))).toBeNull();
    expect(observedName(find('danish'))).toBeNull();
  });

  it('uses the common calendar and omits the incomplete last month at every passage', () => {
    const { dates, locations } = monthly(world.portwatch);
    expect(dates).toHaveLength(95);
    expect(locations).toHaveLength(28);
    expect(monthLabel(dates[0])).toBe('Jan 2019');
    expect(monthLabel(dates.at(-1)!)).toBe('Nov 2026');
    for (const { name, values, last } of locations) {
      expect(world.portwatch[name].ym.slice(0, -1)).toEqual(dates);
      expect(values).toHaveLength(dates.length);
      expect(last).toBe(values.at(-1));
    }
    const suez = locations.find(row => row.name === 'Suez Canal')!;
    expect(suez.values[dates.indexOf(202312)]).toBeCloseTo(71.4);
    expect(suez.values[dates.indexOf(202403)]).toBeCloseTo(38.9);
  });

  it('distinguishes no comparison from a complete drop in activity', () => {
    expect(ratio(3, 0)).toBeNull();
    expect(ratio(3)).toBeNull();
    expect(ratio(0, 3)).toBe(0);
    expect(ratio(3, 2)).toBe(1.5);
  });
});

describe('scenario terminal', () => {
  it('selects by elapsed model days even if samples have been thinned', () => {
    const history = [0, 1, 21, 22.25, 30, 45, 50, 52.25].map(day => ({ ...base, day }));
    expect(windowStart(history, 7)).toBe(6);
    expect(windowStart(history, 30)).toBe(3);
    expect(windowStart(history, 90)).toBe(0);
    expect(windowStart(history, 0)).toBe(0);
  });

  it('exports the visible replay only and converts stocks and FX into their display units', () => {
    const history = [base, { ...base, day: 20, us500: .88 }, { ...base, day: 90 }];
    const snap = { ...initial, day: 21, markets: { ...initial.markets, de40: .925, usdJpy: 1.01 } };
    const data = visibleHistory({ history, snap, review: 21 });
    const [names, first, last, extra] = modelCsv(data.slice(windowStart(data, 7))).trim().split('\r\n');
    expect(names.split(',')).toHaveLength(14);
    expect(first.split(',').slice(0, 2)).toEqual(['20', '88']);
    const values = last.split(',').map(Number);
    expect(values[0]).toBe(21);
    expect(values[ordered.indexOf('de40') + 1]).toBe(92.5);
    expect(values[ordered.indexOf('usdJpy') + 1]).toBeCloseTo(referenceRate('usdJpy') * 1.01, 7);
    expect(values[ordered.indexOf('box') + 1]).toBe(1);
    expect(extra).toBeUndefined();
  });

  it('keeps all five baseline ticks distinct in the plotted units', () => {
    for (const key of ordered) {
      const { top, bottom } = trace([base], key, 260, 82);
      const ticks = axisLabels(key, top, bottom);
      expect(new Set(ticks).size, key).toBe(5);
      if (key === 'rerouted') expect(bottom).toBe(0);
    }
  });
});
