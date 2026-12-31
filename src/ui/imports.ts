import type { World } from '../sim/data';
import type { Snapshot } from '../sim/engine';

interface Baseline { areas: Float64Array; total: number }
const cache = new WeakMap<World, Baseline>();

function baseline(w: World): Baseline {
  const saved = cache.get(w);
  if (saved) return saved;
  const { R, S, G, T } = w;
  const areas = new Float64Array(R);
  // Match Economy.imports0. T holds annual USD millions per origin,
  // destination and supplying sector. Flows up to $1M count as domestic.
  // Goods cover all transport modes. The sea fractions govern routing only.
  for (let o = 0; o < R; o++) {
    for (let d = 0; d < R; d++) {
      if (o === d) continue;
      const offset = (o * R + d) * S;
      for (let s = 0; s < G; s++) {
        const value = T[offset + s];
        if (value > 1) areas[d] += value / 365;
      }
    }
  }
  const result = { areas, total: areas.reduce((a, b) => a + b, 0) };
  cache.set(w, result);
  return result;
}

/** Baseline imports in USD millions per day, by destination, including
 * regional groups. Shared per world, so callers must leave the array intact. */
export function dailyImports(w: World): Float64Array {
  return baseline(w).areas;
}

/** Signed difference from normal in goods cleared after queues on the
 * snapshot day, in USD millions at baseline prices. Late arrivals can
 * lift this above zero. Summing shortfalls would overstate lasting losses. */
export function importGap(w: World, snap: Snapshot, area?: number): number {
  const { areas, total } = baseline(w);
  return area == null ? total * (snap.world.arrivals - 1) : areas[area] * (snap.arrivals[area] - 1);
}

/** Rounds to the nearest $1M below $1B and $10M above it. */
export function formatGap(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs < .5) return '$0';
  const amount = abs < 999.5 ? `${Math.round(abs)}M` : `${(Math.round(abs / 10) / 100).toFixed(2)}B`;
  return (value < 0 ? '−$' : '+$') + amount;
}
