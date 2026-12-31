import type { World, Passage } from '../sim/data';
import type { Indicator, Sample } from './store';
import { FX, referenceRate } from '../sim/markets';
import { isPair, isStock, measures } from './impact';

// The archive also contains proxies for two model gates. Neither the Strait
// of Magellan nor the Øresund represents the full gate used by the model.
export function observedName(passage: Passage) {
  return passage.id === 'horn' || passage.id === 'danish' ? null : passage.pw;
}

export type Traffic = World['portwatch'];
export const monthLabel = (ym: number) => new Date(Date.UTC(Math.floor(ym / 100), ym % 100 - 1, 1))
  .toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

export function ratio(value: number, base?: number) {
  return base != null && base > 0 ? value / base : null;
}

// The final month of this extract is partial. Use the calendar dates in the
// file, never the scenario clock. All locations share the same monthly grid.
export function monthly(traffic: Traffic) {
  const keys = Object.keys(traffic);
  const dates = traffic[keys[0]].ym.slice(0, -1);
  const locations = keys.map(name => {
    const { n } = traffic[name];
    const last = dates.length - 1;
    return { name, values: n.slice(0, -1), last: n[last] };
  }).sort((a, b) => b.last - a.last);
  return { dates, locations };
}

export type SortKey = 'name' | 'volume' | 'year';
type Location = ReturnType<typeof monthly>['locations'][number];

export function rankTraffic(locations: Location[], month: number, key: SortKey, direction: number) {
  const reading = (row: Location) => key === 'volume' ? row.values[month] : ratio(row.values[month], row.values[month - 12]);
  return [...locations].sort((a, b) => {
    if (key === 'name') return direction * a.name.localeCompare(b.name, 'en');
    const x = reading(a), y = reading(b);
    // Keep unavailable year-on-year comparisons below measured changes in either order.
    return x == null || y == null ? Number(x == null) - Number(y == null) : direction * (x - y);
  });
}

// Use a common month index even when only the last year is visible.
export function trafficSpread(series: number[], peer: number[], first: number) {
  const values = series.slice(first).map((v, k) => v - peer[first + k]);
  const peak = values.reduce((best, v, k) => Math.abs(v) > Math.abs(values[best]) ? k : best, 0);
  return { values, widest: first + peak, max: Math.abs(values[peak]) };
}

export const periods = [7, 30, 90, 0];
export function windowStart(series: Sample[], days: number) {
  if (!days) return 0;
  const start = series.at(-1)!.day - days;
  return series.findIndex(p => p.day >= start - 1e-6);
}

export const ordered: Indicator[] = ['us500', 'de40', 'equity', 'eurUsd', 'usdJpy', 'usdCny', 'gbpUsd', 'box', 'cpi', 'arrivals', 'energy', 'gdp', 'rerouted'];

// Keep numeric columns unformatted for downstream analysis. Data starts
// at the active chart window and never extends past the visible replay.
export function modelCsv(series: Sample[]) {
  const name = (k: Indicator) => isStock(k) ? k + '_base100' : isPair(k) ? FX[k].join('_')
    : k === 'rerouted' ? 'rerouted_ships_estimate' : k + '_vs_normal_ratio';
  const value = (p: Sample, k: Indicator) => p[k] * (isStock(k) ? 100 : isPair(k) ? referenceRate(k) : 1);
  const rows = series.map(p => [p.day, ...ordered.map(k => Number(value(p, k).toFixed(8)))].join(','));
  return [['atlas_simulation_day', ...ordered.map(name)].join(','), ...rows].join('\r\n') + '\r\n';
}

export function exportWindow(series: Sample[]) {
  const url = URL.createObjectURL(new Blob([modelCsv(series)], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `atlas-simulation-${Math.floor(series[0].day)}-${Math.floor(series.at(-1)!.day)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function axisLabels(metric: Indicator, top: number, bottom: number) {
  const m = measures[metric];
  return Array.from({ length: 5 }, (_, i) => {
    const n = top + (bottom - top) * i / 4;
    if (metric === 'rerouted') return String(Math.round(n));
    return m.format(n);
  });
}
