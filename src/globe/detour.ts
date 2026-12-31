import { Vector3 } from 'three';
import type { World } from '../sim/data';
import type { Track } from './vessels';

/** Two plans for the very same ship, starting at its position when it changed course. */
export interface Detour {
  track: Track;
  original: Float32Array;
  passage: number;
  /** A passage newly used by the revised course, if it has one. */
  via: number | null;
  extraDays: number;
  extraKm: number;
}

export function findDetour(w: World, before: Track[], after: Track[], passage = w.net.passages.findIndex(p => p.id === 'suez')): Detour | null {
  const { n, mask, edges, passages } = w.net;
  if (!passages[passage]) return null;
  const gates = new Map<number, number>();
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const a = edges[2 * i], b = edges[2 * i + 1];
    gates.set(a * n + b, mask[i]);
    gates.set(b * n + a, mask[i]);
  }
  function crossings(nodes: number[], from: number) {
    let used = 0;
    for (let i = from + 1; i < nodes.length; i++) {
      used |= gates.get(nodes[i - 1] * n + nodes[i]) ?? 0;
    }
    return used;
  }

  const suez = passages[passage].id === 'suez', cape = passages.findIndex(p => p.id === 'good_hope');
  let best: Detour | null = null, score = Infinity, featured = false;
  for (const track of after) {
    const v = track.v, old = before[v.id];
    if (!old || old === track || v.status !== 2 || !v.laden || !old.v.laden || v.stop >= 0 || old.v.stop >= 0) continue;
    if (v.id !== old.v.id || v.from !== old.v.from || v.to !== old.v.to || v.departed !== old.v.departed || v.t0 < old.v.t0) continue;
    if (v.flow !== old.v.flow || v.speed !== old.v.speed) continue;
    const extraDays = v.eta - old.v.eta;
    if (!Number.isFinite(extraDays) || extraDays <= 0) continue;
    // xyz starts with a position, then one point per node. Discard the sailed
    // prefix before testing for a crossing, including gates already behind us.
    const sailed = (v.t0 - old.v.t0) * old.v.speed;
    let first = 1;
    while (first < old.cum.length && old.cum[first] <= sailed) first++;
    const planned = crossings(old.v.nodes, first - 1), revised = crossings(v.nodes, 0);
    if (!(planned & ~revised & (1 << passage))) continue;

    const added = revised & ~planned;
    const via = cape >= 0 && (added & (1 << cape)) ? cape : passages.findIndex((_, i) => added & (1 << i));
    const days = v.eta - v.t0, target = w.gateways[v.to];
    // Keep the original Indian Ocean to Europe example when possible.
    // Else favour a compact comparison that leaves time to board.
    const preferred = suez && via >= 0 && via === cape && extraDays >= 1 && days >= 16
      && v.lon >= 42 && v.lon <= 94 && v.lat >= -15 && v.lat <= 23 && target.lon <= 35 && target.lat >= 30;
    const rank = preferred
      ? (v.cls === 0 ? 0 : 80) + Math.hypot(v.lon - 66, v.lat - 8) + Math.abs(target.lon - 5) * 0.6
      : Math.abs(old.v.eta - v.t0 - 6) + Math.max(0, 12 - days) + (via < 0 ? 1 : 0);
    if (featured && !preferred) continue;
    if (featured === preferred && rank >= score) continue;
    featured = preferred;
    score = rank;
    const original = old.xyz.slice(3 * (first - 1));
    original.set(track.xyz.subarray(0, 3));
    best = { track, original, passage, via: via < 0 ? null : via, extraDays, extraKm: extraDays * v.speed };
  }
  return best;
}

/** Frame both courses from above. Work in globe coordinates so the date line
 * and uneven spacing of waypoints do not skew the centre of the view. */
export function fitDetour({ original, track }: Detour, aspect = 1) {
  const points = [original, track.xyz].flatMap(xyz =>
    Array.from({ length: xyz.length / 3 }, (_, i) => new Vector3().fromArray(xyz, i * 3)));
  const centre = points[0].clone();
  // Approach the centre of the enclosing spherical cap by repeatedly
  // incorporating its most distant point. No per-frame work.
  for (let i = 1; i <= 32; i++) {
    const far = points.reduce((a, b) => a.dot(centre) < b.dot(centre) ? a : b);
    centre.multiplyScalar(i).add(far).normalize();
  }
  const lon = Math.atan2(centre.x, centre.z), lat = Math.asin(centre.y);
  const east = new Vector3(Math.cos(lon), 0, -Math.sin(lon));
  const north = new Vector3().crossVectors(centre, east);

  // Globe.resize reserves at least .86 of its nominal 32° lens for the
  // shorter edge. Leave room for labels and keep the endpoints above the limb.
  const tan = Math.tan(16 * Math.PI / 180) * .86 * .84;
  const width = tan * Math.max(1, aspect), height = tan * Math.max(1, 1 / aspect);
  let dist = 1.3;
  // Projected coordinates divide by (dist - z). Visibility additionally
  // requires dist * z > 1. Allow space for the fading edge of the globe.
  for (const p of points) {
    const z = p.dot(centre);
    dist = Math.max(dist, z + Math.abs(p.dot(east)) / width, z + Math.abs(p.dot(north)) / height, 1.16 / Math.max(.2, z));
  }
  return { lon: lon * 180 / Math.PI, lat: lat * 180 / Math.PI, dist, tilt: 0 };
}
