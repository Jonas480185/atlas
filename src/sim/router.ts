import type { World } from './data';
import { P } from './params';

/** State of the passages as seen by a routing pass: Infinity or a wait in days; 0 = open. */
export interface NetState { wait: Float64Array }

export interface Tree { dist: Float32Array; next: Int32Array; edge: Int32Array }

/**
 * Shortest sea routes on the visibility graph. Trees are grown from the destination, so any ship
 * anywhere can follow `next` pointers home, and a closure only needs the trees to be regrown.
 */
export class Router {
  readonly start: Int32Array; readonly adj: Int32Array; readonly adjE: Int32Array;
  private heapK: Float32Array; private heapV: Int32Array;
  private cache = new Map<number, Tree>();
  private cost: [Float32Array, Float32Array];
  private surcharges: number[][] = [[], []];
  constructor(readonly w: World, state: NetState) {
    const { n, edges } = w.net, m = edges.length / 2;
    this.start = new Int32Array(n + 1);
    for (let i = 0; i < 2 * m; i++) this.start[edges[i] + 1]++;
    for (let i = 0; i < n; i++) this.start[i + 1] += this.start[i];
    const at = this.start.slice(); this.adj = new Int32Array(2 * m); this.adjE = new Int32Array(2 * m);
    for (let e = 0; e < m; e++) {
      const a = edges[2 * e], b = edges[2 * e + 1];
      this.adj[at[a]] = b; this.adjE[at[a]++] = e; this.adj[at[b]] = a; this.adjE[at[b]++] = e;
    }
    this.heapK = new Float32Array(8 * m); this.heapV = new Int32Array(8 * m);
    this.cost = [new Float32Array(m), new Float32Array(m)];
    this.setState(state);
  }
  static profile(cls: number) { return cls === 1 || cls === 3 ? 1 : 0; }

  setState(state: NetState) {
    const { km, mask, passages } = this.w.net;
    // The sea graph is fixed. Tariffs, output cuts and many dial edits leave both
    // sets of transit costs unchanged, so their destination trees are still valid.
    let changed = false;
    for (let pr = 0; pr < 2; pr++) {
      const c = this.cost[pr], v = pr ? 545 : 711;
      const add = passages.map((p, i) => (P.toll[p.id]?.[pr] ?? 0) + (state.wait[i] ? state.wait[i] * v : 0));
      const previous = this.surcharges[pr];
      if (previous.length === add.length && add.every((x, i) => previous[i] === x)) continue;
      this.surcharges[pr] = add;
      changed = true;
      for (let e = 0; e < km.length; e++) {
        let k = km[e];
        for (let b = mask[e], i = 0; b; b >>>= 1, i++) if (b & 1) k += add[i];
        c[e] = k;
      }
    }
    if (changed) this.cache.clear();
  }

  tree(node: number, profile: number): Tree {
    const key = node * 2 + profile, hit = this.cache.get(key);
    if (hit) return hit;
    const n = this.w.net.n, dist = new Float32Array(n).fill(Infinity), next = new Int32Array(n).fill(-1), edge = new Int32Array(n).fill(-1);
    const K = this.heapK, V = this.heapV, c = this.cost[profile], { start, adj, adjE } = this;
    let h = 1; K[0] = 0; V[0] = node; dist[node] = 0;
    while (h) {
      const d = K[0], u = V[0]; h--;
      if (h) { // sift down
        const k = K[h], v = V[h]; let i = 0;
        for (;;) { let j = 2 * i + 1; if (j >= h) break; if (j + 1 < h && K[j + 1] < K[j]) j++; if (K[j] >= k) break; K[i] = K[j]; V[i] = V[j]; i = j; }
        K[i] = k; V[i] = v;
      }
      if (d > dist[u]) continue;
      for (let q = start[u]; q < start[u + 1]; q++) {
        const v = adj[q], nd = Math.fround(d + c[adjE[q]]);
        if (nd < dist[v]) {
          dist[v] = nd; next[v] = u; edge[v] = adjE[q];
          let i = h++; while (i) { const p = (i - 1) >> 1; if (K[p] <= nd) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = nd; V[i] = v;
        }
      }
    }
    const t = { dist, next, edge }; this.cache.set(key, t); return t;
  }

  /** Real sailing distance, passages crossed and distance still to go after the last crossing of each. */
  trace(from: number, to: number, profile: number, out: { km: number; mask: number; after: Float32Array }) {
    const t = this.tree(to, profile), { km, mask } = this.w.net;
    out.km = 0; out.mask = 0;
    if (!isFinite(t.dist[from])) { out.km = Infinity; return out; }
    let u = from;
    while (u !== to) {
      const e = t.edge[u]; out.km += km[e];
      for (let b = mask[e], i = 0; b; b >>>= 1, i++) if (b & 1) { out.mask |= 1 << i; out.after[i] = out.km; }
      u = t.next[u];
    }
    for (let i = 0; i < out.after.length; i++) if (out.mask & (1 << i)) out.after[i] = out.km - out.after[i];
    return out;
  }
  path(from: number, to: number, profile: number): number[] | null {
    const t = this.tree(to, profile);
    if (!isFinite(t.dist[from])) return null;
    const p = [from]; let u = from;
    while (u !== to) p.push((u = t.next[u]));
    return p;
  }
}
