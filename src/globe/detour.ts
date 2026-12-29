import type { World } from '../sim/data';
import type { Track } from './vessels';

/** Two plans for the very same ship, starting at its position when it changed course. */
export interface Detour {
  track: Track;
  original: Float32Array;
  extraDays: number;
}

export function findDetour(w: World, before: Track[], after: Track[]): Detour | null {
  const { n, mask, edges, passages } = w.net;
  const suez = passages.findIndex(p => p.id === 'suez'), cape = passages.findIndex(p => p.id === 'good_hope');
  if (suez < 0 || cape < 0) return null;
  const gates = new Map<number, number>();
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const a = edges[2 * i], b = edges[2 * i + 1];
    gates.set(a * n + b, mask[i]);
    gates.set(b * n + a, mask[i]);
  }
  function crosses(nodes: number[], from: number, passage: number) {
    for (let i = from + 1; i < nodes.length; i++) {
      if ((gates.get(nodes[i - 1] * n + nodes[i]) ?? 0) & (1 << passage)) return true;
    }
    return false;
  }

  // Prefer a laden container ship in the Indian Ocean, with both routes in view
  // and enough sailing time for the viewer to board it. Never invent a reroute.
  let best: Detour | null = null, score = Infinity;
  for (const track of after) {
    const v = track.v, old = before[v.id];
    if (!old || old === track || v.status !== 2 || !v.laden || v.stop >= 0 || old.v.stop >= 0) continue;
    if (v.from !== old.v.from || v.to !== old.v.to || v.departed !== old.v.departed || v.t0 < old.v.t0) continue;
    const extraDays = v.eta - old.v.eta;
    if (!Number.isFinite(extraDays) || extraDays < 1 || v.eta - v.t0 < 16) continue;
    const target = w.gateways[v.to];
    if (v.lon < 42 || v.lon > 94 || v.lat < -15 || v.lat > 23 || target.lon > 35 || target.lat < 30) continue;
    const sailed = (v.t0 - old.v.t0) * old.v.speed;
    let first = 1;
    while (first < old.cum.length && old.cum[first] <= sailed) first++;
    if (!crosses(old.v.nodes, first - 1, suez) || !crosses(v.nodes, 0, cape) || crosses(v.nodes, 0, suez)) continue;
    const rank = (v.cls === 0 ? 0 : 80) + Math.hypot(v.lon - 66, v.lat - 8) + Math.abs(target.lon - 5) * 0.6;
    if (rank >= score) continue;
    score = rank;
    const original = old.xyz.slice(3 * (first - 1));
    original.set(track.xyz.subarray(0, 3));
    best = { track, original, extraDays };
  }
  return best;
}
