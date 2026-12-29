import type { World } from './data';
import type { Freight } from './freight';
import { P } from './params';
import { Router } from './router';

export function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** What the renderer needs to draw a ship until its next message: position is a pure function of time. */
export interface Voyage {
  id: number; cls: number; laden: boolean; from: number; to: number; flow: number;
  /** start position */ lon: number; lat: number; nodes: number[]; t0: number; speed: number;
  /** km along the path where the ship anchors, or -1; and when it moves again */ stop: number; resume: number;
  status: 0 | 1 | 2; /* sailing, waiting, rerouted */ departed: number; eta: number;
}
interface Ship extends Voyage { xyz: Float64Array; cum: Float64Array; u: number; held: number; idleTo: number }

const KM = 6371;
/**
 * A sample of the merchant fleet. Each marker stands for `perMarker` ships and sails real cargo flows:
 * laden from origin to destination, then to a nearby next cargo. Positions are never streamed;
 * the worker only announces departures, reroutings, stops and releases.
 */
export class Fleet {
  ships: Ship[] = []; dirty = new Set<number>(); perMarker: number;
  private cumTrips: Float64Array[]; private rnd = rng(20231); rerouted = 0; waiting = 0;
  constructor(readonly w: World, readonly f: Freight, readonly target = 4200) {
    const n = w.nFlows, trips = new Float64Array(n), sea = new Float64Array(n); let fleet = 0;
    this.cumTrips = w.classes.map(() => new Float64Array(n)); const acc = w.classes.map(() => 0); let b = 0;
    const cumSea = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const c = w.flows.c[i]; trips[i] = w.flows.t[i] / (P.load[c] * P.loadByKm(f.km0[i])) / 365; sea[i] = trips[i] * (f.days0[i] - P.portDays);
      acc[c] += trips[i]; this.cumTrips.forEach((x, q) => (x[i] = acc[q])); b += sea[i]; cumSea[i] = b; fleet += 2 * sea[i];
    }
    this.perMarker = fleet / target;
    for (let k = 0; k < target; k++) {
      const i = this.pick(cumSea), laden = this.rnd() < 0.5, g0 = w.flows.o[i], g1 = w.flows.d[i];
      const s = { id: k, cls: w.flows.c[i], u: this.rnd(), held: -1, idleTo: 0, departed: 0 } as Ship; this.ships.push(s);
      this.sail(s, laden ? g0 : g1, laden ? g1 : g0, i, laden || w.flows.c[i] === 0, 0, this.rnd());
    }
  }
  private pick(cum: Float64Array) {
    const x = this.rnd() * cum[cum.length - 1]; let a = 0, b = cum.length - 1;
    while (a < b) { const m = (a + b) >> 1; if (cum[m] < x) a = m + 1; else b = m; } return a;
  }
  private avoids(s: Ship) { let m = 0; for (const v of this.f.severity) if (v < 0.97 && v > m) m = v; return s.u < m; }
  /** a passage this ship will not enter */
  private shut(p: number, s: Ship) { const v = this.f.severity[p]; return v >= 0.97 || (v > 0.02 && s.u < v); }
  private router(s: Ship) { return this.avoids(s) ? this.f.avoid : this.f.open; }

  /** Puts a ship on the best route; returns false if there is none. */
  private sail(s: Ship, from: number, to: number, flow: number, laden: boolean, t: number, progress = 0): boolean {
    const g = this.w.gateways, nodes = this.router(s).path(g[from].node, g[to].node, Router.profile(s.cls));
    s.from = from; s.to = to; s.flow = flow; s.laden = laden;
    if (!nodes || nodes.length < 2) { this.anchor(s, t, 3); return false; }
    s.lon = this.w.net.lonlat[2 * nodes[0]]; s.lat = this.w.net.lonlat[2 * nodes[0] + 1]; s.status = 0; s.departed = t;
    this.setPath(s, nodes.slice(1), t);
    if (progress) { const L = s.cum[s.cum.length - 1]; s.t0 = t - (progress * L) / s.speed; s.departed = s.t0; s.eta = s.t0 + L / s.speed; }
    return true;
  }
  private anchor(s: Ship, t: number, days: number) { s.idleTo = t + days * (0.6 + 0.8 * this.rnd()); s.nodes = []; s.t0 = t; s.stop = 0; s.resume = s.idleTo; s.eta = s.idleTo; s.xyz = new Float64Array(3); this.xyz(s.lon, s.lat, s.xyz); s.cum = new Float64Array(1); this.dirty.add(s.id); }
  private xyz(lon: number, lat: number, o: Float64Array, k = 0) { const a = (lon * Math.PI) / 180, b = (lat * Math.PI) / 180, c = Math.cos(b); o[k] = c * Math.sin(a); o[k + 1] = Math.sin(b); o[k + 2] = c * Math.cos(a); }

  private setPath(s: Ship, nodes: number[], t: number) {
    const n = nodes.length + 1; s.nodes = nodes; s.xyz = new Float64Array(3 * n); s.cum = new Float64Array(n); this.xyz(s.lon, s.lat, s.xyz);
    for (let i = 1; i < n; i++) {
      const k = nodes[i - 1] * 3; for (let q = 0; q < 3; q++) s.xyz[3 * i + q] = this.w.net.xyz[k + q];
      const d = s.xyz[3 * i] * s.xyz[3 * i - 3] + s.xyz[3 * i + 1] * s.xyz[3 * i - 2] + s.xyz[3 * i + 2] * s.xyz[3 * i - 1];
      s.cum[i] = s.cum[i - 1] + Math.acos(Math.min(1, Math.max(-1, d))) * KM;
    }
    s.t0 = t; s.speed = P.speed[s.cls] * (0.94 + 0.12 * s.u); s.stop = -1; s.resume = 0; s.held = -1; s.idleTo = 0;
    // anchor short of a passage that is shut
    for (let i = 1; i < n; i++) {
      const m = i === 1 ? 0 : this.maskOf(nodes[i - 2], nodes[i - 1]); let hit = -1;
      for (let b = m, p = 0; b; b >>>= 1, p++) if (b & 1 && this.shut(p, s)) hit = p;
      if (hit >= 0) { s.stop = Math.max(0, s.cum[i - 1] - 25 - 260 * s.u * s.u); s.resume = Infinity; s.held = hit; break; }
    }
    s.eta = s.held >= 0 ? Infinity : t + s.cum[n - 1] / s.speed; this.dirty.add(s.id);
  }
  private maskOf(a: number, b: number) { const r = this.f.open; for (let q = r.start[a]; q < r.start[a + 1]; q++) if (r.adj[q] === b) return this.w.net.mask[r.adjE[q]]; return 0; }

  /** km sailed along the current path at time t */
  private at(s: Ship, t: number) {
    const L = s.cum[s.cum.length - 1]; let d = Math.max(0, t - s.t0) * s.speed;
    if (s.stop >= 0 && d > s.stop) d = t < s.resume ? s.stop : s.stop + Math.max(0, Math.min(d - s.stop, (t - s.resume) * s.speed));
    return Math.min(d, L);
  }
  /** Rebase only when replacing the path. On an unchanged course lon/lat
   * remain the start at t0, even when a new full snapshot is requested. */
  private rebase(s: Ship, d: number, i: number) {
    const seg = s.cum[i] - s.cum[i - 1], f = seg > 0 ? (d - s.cum[i - 1]) / seg : 0, o = seg / KM, so = Math.sin(o);
    const a = so > 1e-9 ? Math.sin((1 - f) * o) / so : 1 - f, b = so > 1e-9 ? Math.sin(f * o) / so : f, v = [0, 1, 2].map((q) => a * s.xyz[3 * i - 3 + q] + b * s.xyz[3 * i + q]);
    s.lon = (Math.atan2(v[0], v[2]) * 180) / Math.PI; s.lat = (Math.asin(Math.min(1, Math.max(-1, v[1]))) * 180) / Math.PI;
  }

  /** Every ship reconsiders its route after the passages change. */
  reroute(t: number) {
    for (const s of this.ships) {
      if (!s.nodes.length) continue;
      const L = s.cum[s.cum.length - 1], d = this.at(s, t); if (d >= L) continue;
      if (s.held >= 0 && !this.shut(s.held, s)) { // reopened: leave in convoy
        s.resume = t + (this.queueRank(s) * this.perMarker) / (1.4 * Math.max(20, this.f.passLoad0[s.held])); s.eta = s.resume + (L - s.stop) / s.speed; s.held = -1; s.status = 1; this.dirty.add(s.id); continue;
      }
      let i = 1;
      while (i < s.cum.length - 1 && s.cum[i] < d) i++;
      const r = this.router(s), dest = this.w.gateways[s.to].node, tree = r.tree(dest, Router.profile(s.cls));
      const next = s.nodes[i - 1], prev = i > 1 ? s.nodes[i - 2] : this.w.gateways[s.from].node;
      // still crossing the passage itself: carry on
      const inside = i > 1 && this.maskOf(prev, next) !== 0 && d - s.cum[i - 1] > 5;
      const viaNext = s.cum[i] - d + tree.dist[next], viaPrev = d - s.cum[i - 1] + tree.dist[prev];
      if (!isFinite(viaNext) && !isFinite(viaPrev)) { // nowhere to go: hold position before the passage
        this.rebase(s,d,i);
        const was = s.held; const keep = s.nodes.slice(i - 1); this.setPath(s, keep, t); if (s.held >= 0 && was < 0) s.status = 1; continue;
      }
      const back = !inside && viaPrev < viaNext - 40, tail = r.path(back ? prev : next, dest, Router.profile(s.cls))!;
      const old = s.nodes.slice(i - 1); if (!back && old.length === tail.length && old.every((v, q) => v === tail[q]) && s.held < 0 && !this.crossesShut(tail, s)) continue;
      this.rebase(s,d,i);
      const before = s.held; const wasShorter = L - d; this.setPath(s, tail, t);
      if (s.held >= 0) s.status = 1; else if (s.cum[s.cum.length - 1] > wasShorter + 200 || before >= 0) { s.status = 2; this.rerouted++; } else s.status = 0;
    }
  }
  private crossesShut(p: number[], s: Ship) { for (let i = 1; i < p.length; i++) { const m = this.maskOf(p[i - 1], p[i]); for (let b = m, q = 0; b; b >>>= 1, q++) if (b & 1 && this.shut(q, s)) return true; } return false; }
  private queueRank(s: Ship) { return s.u * this.ships.filter((x) => x.held === s.held).length; }

  tick(t: number) {
    let wait = 0; const { flows, gateways: g } = this.w;
    for (const s of this.ships) {
      if (s.held >= 0 && this.at(s, t) >= s.stop) wait++;
      if (s.nodes.length ? t < s.eta : t < s.idleTo) continue;
      if (s.nodes.length) { // arrived: port stay, then next cargo
        s.lon = g[s.to].lon; s.lat = g[s.to].lat; const k = this.w.net.lonlat, n = g[s.to].node; s.lon = k[2 * n]; s.lat = k[2 * n + 1]; s.status = 0; this.anchor(s, t, 2); s.from = s.to; continue;
      }
      const here = s.to;
      if (s.laden || s.flow < 0) { // choose the nearest of a few cargoes offered
        let best = -1, bd = Infinity;
        for (let q = 0; q < 14; q++) {
          const i = this.pick(this.cumTrips[s.cls]); if (this.f.blocked[i] > this.rnd()) continue;
          const o = g[flows.o[i]], h = g[here], dx = this.w.net.xyz, a = 3 * o.node, b = 3 * h.node, dd = Math.acos(Math.min(1, dx[a] * dx[b] + dx[a + 1] * dx[b + 1] + dx[a + 2] * dx[b + 2]));
          if (dd < bd) { bd = dd; best = i; }
        }
        if (best < 0) { this.anchor(s, t, 1.5); continue; }
        if (flows.o[best] === here) this.sail(s, here, flows.d[best], best, true, t); else this.sail(s, here, flows.o[best], best, s.cls === 0, t);
        if (flows.o[best] !== here) s.laden = false;
      } else if (this.f.blocked[s.flow] > 0.5 || flows.o[s.flow] !== here) { s.flow = -1; this.anchor(s, t, 1.5); } else this.sail(s, here, flows.d[s.flow], s.flow, true, t);
    }
    this.waiting = wait;
  }
  /** Current estimates. The cumulative reroute counter can include several
   * decisions about the same ship, and vessels that have already arrived. */
  atSea(day: number) {
    let waiting = 0, rerouted = 0;
    for (const s of this.ships) {
      if (!s.nodes.length) continue;
      if (s.stop >= 0 && day < s.resume && this.at(s, day) >= s.stop) waiting++;
      else if (s.status === 2) rerouted++;
    }
    return { waiting: waiting * this.perMarker, rerouted: rerouted * this.perMarker };
  }
  voyage(id: number): Voyage {
    const { cls, laden, from, to, flow, lon, lat, nodes, t0, speed, stop, resume, status, departed, eta } = this.ships[id];
    return { id, cls, laden, from, to, flow, lon, lat, nodes, t0, speed, stop, resume, status, departed, eta };
  }
  drain(): Voyage[] { const o = [...this.dirty].map((i) => this.voyage(i)); this.dirty.clear(); return o; }
}
