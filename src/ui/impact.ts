import type { NewsItem } from '../sim/engine';
import { fmt } from './charts';
import type { Indicator, Sample } from './store';

interface Measure {
  name: string;
  short: string;
  description: string;
  format: (n: number) => string;
  normal: number;
  range: number;
  adverse: 1 | -1;
  levels: number[];
}

const pct = (n: number) => fmt.pct(n, 2);
const points = (v: number) => (v * 100).toFixed(2);
export const measures: Record<Indicator, Measure> = {
  equity: {
    name: 'Simulated stocks', short: 'Sim. stocks', normal: 1, range: .001, adverse: -1,
    description: 'An earnings-based index of producers. Sales follow output. Higher input costs eat into a 10% margin at fixed selling prices. Normal is 100.',
    format: points, levels: [.005, .01, .02, .05, .1, .2, .3, .5],
  },
  cpi: {
    name: 'Consumer prices', short: 'Consumer prices', normal: 1, range: .0005, adverse: 1,
    description: 'What households pay for their usual basket, compared with normal. Economies are weighted by output. This is a price level, not an annual inflation rate.',
    format: pct, levels: [.0005, .001, .0025, .005, .01, .02, .05, .1],
  },
  box: {
    name: 'Container rate', short: 'Freight', normal: 1, range: .04, adverse: 1,
    description: 'The cost of container shipping relative to normal. Longer voyages tie up vessels, leaving fewer available for the next load.',
    format: fmt.x, levels: [.1, .25, .5, 1, 2, 3],
  },
  arrivals: {
    name: 'Goods arriving', short: 'Imports', normal: 1, range: .003, adverse: -1,
    description: 'The value of goods imports that cleared their queues today, compared with normal. Delayed cargo can arrive in a rush later.',
    format: v => fmt.pct(v, 1), levels: [.01, .025, .05, .1, .2, .3, .5],
  },
  gdp: {
    name: 'World output', short: 'Output', normal: 1, range: .0005, adverse: -1,
    description: 'Total value added relative to normal. Firms can draw on inventories before late deliveries force them to slow production.',
    format: pct, levels: [.001, .005, .01, .02, .05, .1],
  },
  energy: {
    name: 'Energy prices', short: 'Energy', normal: 1, range: .005, adverse: 1,
    description: 'The world price of oil, gas and coal in the model, relative to normal. It can rise even when fewer ships are taking detours.',
    format: v => fmt.pct(v, 1), levels: [.025, .05, .1, .25, .5, 1],
  },
  rerouted: {
    name: 'Ships rerouted', short: 'Rerouted', normal: 0, range: 10, adverse: 1,
    description: 'Estimated number of vessels still at sea that changed course during their voyage. New departures on a different route do not count.',
    format: v => v ? `≈${fmt.n(v)}` : '0', levels: [50, 250, 500, 1000, 2000, 4000],
  },
};

export const indicators = Object.keys(measures) as Indicator[];

export function deviation(key: Indicator, value: number) {
  const m = measures[key];
  const d = (value - m.normal) * m.adverse;
  return m.format(value) === m.format(m.normal) ? 'flat' : d > 0 ? 'adverse' : 'relief';
}

/** Keep the earliest observation on a plateau. Never manufacture a peak
 * by interpolating between days or looking ahead from a replay. */
export function extremes(series: Sample[], key: Indicator) {
  let high = series[0], low = high;
  for (const point of series) {
    if (point[key] > high[key]) high = point;
    if (point[key] < low[key]) low = point;
  }
  return { low, high };
}

export function nearest(series: Sample[], day: number) {
  let lo = 0, hi = series.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (series[mid].day < day) lo = mid + 1;
    else hi = mid;
  }
  return lo && day - series[lo - 1].day < series[lo].day - day ? lo - 1 : lo;
}

export type Bulletin = Omit<NewsItem, 'metric'> & { metric?: Indicator };

/** Global changes can matter long before a country alert is triggered.
 * Report only new levels, once per run. A jump across several levels on
 * one day produces a single entry with the actual value at that point. */
export function milestones(series: Sample[]): Bulletin[] {
  const items: Bulletin[] = [];
  for (const key of indicators) {
    const m = measures[key];
    let level = 0;
    for (const point of series) {
      const diff = (point[key] - m.normal) * m.adverse;
      if (level >= m.levels.length) break;
      // Subtraction near 1 can place an exact threshold a few ulps below it.
      if (diff + Number.EPSILON < m.levels[level]) continue;
      while (level < m.levels.length && diff + Number.EPSILON >= m.levels[level]) level++;
      const amount = key === 'equity' ? pct(point[key]) : m.format(point[key]);
      items.push({
        day: point.day, metric: key, tone: key === 'rerouted' ? 'info' : 'bad',
        text: key === 'rerouted' ? `${amount} ships on detours`
          : key === 'box' ? `Container freight at ${amount} normal` : `${m.name} ${amount} vs normal`,
      });
    }
  }
  return items.sort((a, b) => b.day - a.day);
}
