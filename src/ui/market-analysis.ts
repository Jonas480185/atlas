import { FX, referenceRate, type Basket, type Pair } from '../sim/markets';
import type { Indicator, Sample } from './store';
import { extremes, isBasket, isPair, isStock, measures, nearest } from './impact';

export function marketTitle(key: Indicator) {
  if (key === 'us500') return 'S&P 500';
  if (key === 'de40') return 'DAX';
  if (key === 'equity') return 'World stocks';
  if (isPair(key)) return FX[key].join('/');
  return measures[key].name;
}

export function convert(pair: Pair, ratio: number, amount: number, reverse: boolean) {
  const [base, quote] = FX[pair];
  const initial = referenceRate(pair), rate = initial * ratio;
  const before = reverse ? amount / initial : amount * initial;
  const now = reverse ? amount / rate : amount * rate;
  return { from: reverse ? quote : base, to: reverse ? base : quote, now, before, change: now - before };
}

export function groupOf(key: Indicator) {
  return isStock(key) ? 'Stocks' : isPair(key) ? 'FX' : 'Economy';
}

/** Stock indices share a 100-point scale. Overlay only comparable series.
 * Values cover the same observed days, including partial days on intervention. */
export function comparison(key: Indicator): Basket | null {
  return isBasket(key) ? (key === 'us500' ? 'de40' : 'us500') : null;
}

export function trace(data: Sample[], key: Indicator, width: number, height: number, compare = false) {
  const { normal, range } = measures[key];
  const { high, low } = extremes(data, key);
  const peer = compare ? comparison(key) : null;
  const other = peer && extremes(data, peer);
  const bottom = key === 'rerouted' ? 0 : Math.min(normal - range, low[key], peer && other ? other.low[peer] : normal);
  const top = Math.max(normal + range, high[key], peer && other ? other.high[peer] : normal);
  const first = data[0].day;
  const span = data[data.length - 1].day - first || 1;
  const x = (p: Sample) => ((p.day - first) / span) * width;
  const y = (v: number) => 4 + (top - v) / (top - bottom) * (height - 8);
  const path = (k: Indicator) => data.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(2)} ${y(p[k]).toFixed(2)}`).join('');
  return { line: path(key), x, y, top, bottom, base: y(normal), high, low, peer, second: peer && path(peer) };
}

// Earnings and household prices step once per whole day. A partial-day
// snapshot (e.g. at expiry) repeats that day's markets. Never substitute
// an older observation if the preceding daily reading was thinned.
export function dailyRatio(data: Sample[], key: Indicator, index: number) {
  if (!isStock(key) && !isPair(key)) return null;
  const end = data[index], day = Math.floor(end.day) - 1;
  const prior = data[nearest(data, day)];
  if (Math.abs(day - prior.day) > 1e-6 || prior[key] <= 0) return null;
  return end[key] / prior[key];
}

export function turningPoint(metric: Indicator, low: Sample, high: Sample) {
  const m = measures[metric];
  const trough = isPair(metric)
    ? Math.abs(low[metric] - 1) >= Math.abs(high[metric] - 1)
    : m.adverse < 0 ? low[metric] < m.normal : high[metric] <= m.normal;
  return { trough, peak: trough ? low : high, significant: m.format(high[metric]) !== m.format(low[metric]) };
}
