import type { NewsItem } from '../sim/engine';
import { FX, referenceRate, type Basket, type Pair } from '../sim/markets';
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
const stockLevels = [.005, .01, .02, .05, .1, .2, .3, .5];

export const stockKeys = ['us500', 'de40', 'equity'] as const;
export const economyKeys = ['cpi', 'box', 'arrivals', 'gdp', 'energy', 'rerouted'] as const;
export const pairs = Object.keys(FX) as Pair[];
export const isPair = (key: Indicator): key is Pair => key in FX;
export const isBasket = (key: Indicator): key is Basket => key === 'us500' || key === 'de40';
export const isStock = (key: Indicator) => key === 'equity' || isBasket(key);

function stock(title: string, description: string): Measure {
  return { name: `${title} simulation`, short: `Sim. ${title}`, format: points, description, normal: 1, range: .001, adverse: -1, levels: stockLevels };
}

function fx(key: Pair): Measure {
  const title = FX[key].join('/');
  return {
    name: `${title} simulation`, short: `Sim. ${title}`, normal: 1, range: .0002, adverse: -1,
    description: 'The exchange rate follows relative household prices instantly. Interest rates and trading are outside this model.',
    format: value => (value * referenceRate(key)).toFixed(key === 'usdJpy' ? 2 : 4),
    levels: [.0005, .001, .0025, .005, .01, .02, .05],
  };
}

export const measures: Record<Indicator, Measure> = {
  us500: stock('S&P 500', 'US industry earnings weighted by the Vanguard 500 Index Fund’s sector mix in December 2023. Technology uses electronics as a proxy.'),
  de40: stock('DAX', 'The 40 positions of the Global X DAX Germany ETF in October 2023, mapped to Atlas industries in Germany, France and the US.'),
  eurUsd: fx('eurUsd'), usdJpy: fx('usdJpy'), usdCny: fx('usdCny'), gbpUsd: fx('gbpUsd'),
  equity: {
    name: 'Simulated world stocks', short: 'Sim. world stocks', normal: 1, range: .001, adverse: -1,
    description: 'World stocks track producers’ earnings, weighted by normal sales. Output sets sales volume. Higher input costs reduce a 10% margin at fixed selling prices. Normal is 100. No live quotes.',
    format: points, levels: stockLevels,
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

/** The axis stays fixed as the user drags across the start or end of
 * an intervention. Only show scheduled ends known at the selected time. */
export function timeAxis(history: Sample[], visible: Sample[]) {
  const { day: now, scheduledEnd } = history[history.length - 1];
  const next = visible[visible.length - 1].scheduledEnd;
  const horizon = Math.max(30, now * 1.05, scheduledEnd && scheduledEnd <= now + 180 ? scheduledEnd : 0);
  const step = horizon <= 60 ? 10 : horizon <= 180 ? 30 : horizon <= 540 ? 90 : Math.ceil(horizon / 6 / 100) * 100;
  const count = Math.ceil(horizon / step);
  return { now, count, step, span: step * count, next };
}

export type Bulletin = Omit<NewsItem, 'metric'> & { metric?: Indicator };

/** Global changes can matter long before a country alert is triggered.
 * Report only new levels, once per run. A jump across several levels on
 * one day produces a single entry with the actual value at that point. */
export function milestones(series: Sample[]): Bulletin[] {
  const items: Bulletin[] = [];
  for (const key of indicators) {
    const m = measures[key];
    const currency = isPair(key);
    let level = 0;
    for (const point of series) {
      const diff = currency ? Math.abs(point[key] - 1) : (point[key] - m.normal) * m.adverse;
      if (level >= m.levels.length) break;
      // Subtraction near 1 can place an exact threshold a few ulps below it.
      if (diff + Number.EPSILON < m.levels[level]) continue;
      while (level < m.levels.length && diff + Number.EPSILON >= m.levels[level]) level++;
      const amount = isStock(key) || currency ? pct(point[key]) : m.format(point[key]);
      items.push({
        day: point.day, metric: key, tone: key === 'rerouted' || currency ? 'info' : 'bad',
        text: key === 'rerouted' ? `${amount} ships on detours`
          : key === 'box' ? `Container freight at ${amount} normal` : `${m.name} ${amount} vs ${isStock(key) || currency ? 'start' : 'normal'}`,
      });
    }
  }
  return items.sort((a, b) => b.day - a.day);
}

const headlineMarkets = ['equity', 'cpi', 'box'] as const;
export type Move = { metric: Indicator; day: number };

/** A skip or fast clock may cross several thresholds. Show a single
 * reading, preserving all the others in the event log. */
export function nextMove(items: Bulletin[], after: number, watching: Indicator = 'equity'): Move | null {
  const order = isBasket(watching) || isPair(watching) ? [watching, ...headlineMarkets] : headlineMarkets;
  for (const metric of order) {
    const report = items.find(n => n.day > after && n.metric === metric);
    if (report) return { metric, day: report.day };
  }
  return null;
}

/** Keep updating a worsening shock, stopping at its actual peak if it
 * recovers. A 30-day jump can end long after the first threshold. */
export function movement(history: Sample[], { metric, day }: Move) {
  let peak = nearest(history, day);
  // A currency move can set a record in either direction. Follow the
  // original move to its high or low without reversing a pinned alert.
  const direction = isPair(metric) ? Math.sign(history[peak][metric] - 1) : measures[metric].adverse;
  for (let i = peak + 1; i < history.length; i++) {
    if ((history[i][metric] - history[peak][metric]) * direction > 0) peak = i;
  }
  return history.slice(Math.max(0, peak - 30), peak + 1);
}
