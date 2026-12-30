import type { World } from './data';
import type { SimEvent } from './events';
import type { Freight } from './freight';
import { P } from './params';

export function producerValue(output: number, cost: number) {
  return output * Math.max(0, 1 - (cost - 1) / P.equityMargin);
}

/**
 * A hypothetical equity basket with fixed selling prices and a constant
 * earnings multiple. Each economy × industry is one constituent. At a normal
 * unit sale of 1, every extra unit of input cost reduces the starting margin
 * one for one. Losses can wipe out a constituent but not its neighbours.
 * This is a readout only. It never feeds back into the trade simulation.
 */
export function producerIndex(normal: Float64Array, output: Float64Array, cost: Float64Array): number {
  let base = 0, value = 0;
  for (let i = 0; i < normal.length; i++) {
    base += normal[i];
    value += producerValue(output[i], cost[i]);
  }
  return base ? value / base : 1;
}

const RING = 160;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);

/**
 * Daily adaptive regional input-output model (after Hallegatte 2008, Henriet et al. 2012, Pichler et al. 2020)
 * on 92 areas x 14 sectors. Imports and home output of a commodity meet in one national stock; producers
 * draw on it, ration when it runs low, and reorder. Goods in transit sit in a ring buffer indexed by arrival day.
 */
export class Economy {
  readonly n: number; readonly po: Int32Array; readonly pd: Int32Array; readonly ps: Int32Array;
  /** normal shipment, $M per day */ readonly t0: Float32Array; readonly sh0: Float32Array;
  readonly ship: Float32Array; readonly av: Float32Array; readonly blocked: Float32Array; private lead: Float32Array; private lead0: Float64Array; private seaW: Float32Array;
  readonly tariffTo: Float32Array; readonly tariff: Float32Array;
  private ring: Float32Array; private trapped: Float32Array; private cls: Uint8Array; private fA: Float32Array; private fB: Float32Array; private km0: Float32Array; private km: Float32Array;
  readonly x0: Float64Array; readonly x: Float64Array; readonly D: Float64Array; readonly phi: Float64Array; readonly cap: Float64Array;
  readonly va: Float64Array; private a: Float64Array;
  readonly q0: Float64Array; readonly stock: Float64Array; readonly target: Float64Array; readonly fill: Float64Array; readonly use: Float64Array; readonly want: Float64Array;
  readonly pipe: Float64Array; readonly sub: Float64Array; private queue: Float64Array; readonly imp0: Float64Array;
  readonly fd0: Float64Array; readonly price: Float64Array; readonly cost: Float64Array; private vaCost: Float64Array; private cpiW: Float64Array;
  readonly worldPrice: Float64Array; readonly income: Float64Array; readonly gdp: Float64Array; readonly cpi: Float64Array; readonly gdp0: Float64Array;
  readonly rate = new Float64Array(5).fill(1); private fleet = new Float64Array(5).fill(1);
  readonly arrivalsByArea: Float64Array;
  private readonly imports0: Float64Array;
  day = 0; tradeIndex = 1; arrivalsIndex = 1; queueIndex = 0;
  private ord: Float64Array; private lost: Float64Array; private eff: Float64Array; private frt: Float64Array; private arr: Float64Array; private leadT: Float64Array;
  private crit: Float64Array;

  constructor(readonly w: World, readonly f: Freight) {
    const { R, S, G, C, T } = w, idx: number[] = [], dom = new Float64Array(R * S);
    for (let o = 0; o < R; o++) for (let d = 0; d < R; d++) for (let s = 0; s < S; s++) {
      const v = T[(o * R + d) * S + s];
      if (o === d) dom[d * S + s] += v; else if (v > 1) idx.push((o * R + d) * S + s); else dom[d * S + s] += v;
    }
    const n = (this.n = idx.length + R * S);
    const fl = () => new Float32Array(n), db = (k: number) => new Float64Array(k), rs = R * S;
    this.po = new Int32Array(n); this.pd = new Int32Array(n); this.ps = new Int32Array(n);
    this.t0 = fl(); this.sh0 = fl(); this.ship = fl(); this.av = fl().fill(1); this.blocked = fl(); this.lead = fl(); this.seaW = fl(); this.tariff = fl(); this.tariffTo = fl();
    this.trapped = fl(); this.cls = new Uint8Array(n); this.fA = fl(); this.fB = fl(); this.km0 = fl(); this.km = fl();
    this.x0 = db(rs); this.q0 = db(rs); this.imp0 = db(rs);
    this.arrivalsByArea = db(R).fill(1);
    this.imports0 = db(R);
    for (let i = 0; i < n; i++) {
      let o, d, s, v;
      if (i < rs) { o = d = (i / S) | 0; s = i % S; v = dom[i]; } else { const k = idx[i - rs]; s = k % S; const od = (k / S) | 0; o = (od / R) | 0; d = od % R; v = T[k]; }
      v = Math.max(v, 1e-3) / 365;
      this.po[i] = o; this.pd[i] = d; this.ps[i] = s; this.t0[i] = v; this.x0[o * S + s] += v; this.q0[d * S + s] += v; if (o !== d) this.imp0[d * S + s] += v;
      if (o !== d && s < G) this.imports0[d] += v;
    }
    for (let i = 0; i < n; i++) {
      const o = this.po[i], d = this.pd[i], s = this.ps[i]; this.sh0[i] = this.t0[i] / this.q0[d * S + s];
      if (o === d || s >= G) continue;
      let sw = 0, best = 0;
      for (let c = 0; c < C; c++) { const x = w.sectorClass[s][c] * w.sea[(o * R + d) * C + c]; sw += x; if (x > best) { best = x; this.cls[i] = c; } }
      this.seaW[i] = sw * (1 - P.air[s]);
      const [fa, fb] = P.freightCost[this.cls[i]], k = (w.tonnesPerK[s] / 1000) * this.seaW[i];
      // cap: a few bulk goods have unit values too low for the class average
      const km = f.oKm0[(o * R + d) * C + this.cls[i]] || 0, tot = k * (fa + (fb * km) / 1000), cut = tot > 0.35 ? 0.35 / tot : 1;
      this.fA[i] = k * fa * cut; this.fB[i] = (k * fb * cut) / 1000; this.km0[i] = this.km[i] = km;
    }
    this.x = this.x0.slice(); this.D = this.x0.slice(); this.phi = db(rs).fill(1); this.cap = db(rs).fill(1);
    this.a = db(R * S * S); this.crit = db(R * S * S); this.va = db(rs); this.fd0 = db(rs); this.vaCost = db(rs); this.cpiW = db(rs);
    for (let d = 0; d < R; d++) {
      let ch = 0; for (let s = 0; s < S; s++) ch += w.FH[d * S + s];
      for (let j = 0; j < S; j++) {
        const x = this.x0[d * S + j]; let in_ = 0;
        for (let s = 0; s < S; s++) {
          const v = w.U[(d * S + s) * S + j] / 365 / x; this.a[(d * S + s) * S + j] = v; in_ += v;
        }
        for (let s = 0; s < S; s++) this.crit[(d * S + s) * S + j] = P.criticality[s] * Math.min(1, Math.sqrt(this.a[(d * S + s) * S + j] / 0.05));
        this.va[d * S + j] = w.VA[d * S + j] / 365 / x; this.vaCost[d * S + j] = 1 - in_;
        this.cpiW[d * S + j] = w.FH[d * S + j] / (ch || 1);
      }
      for (let s = 0; s < S; s++) { // final demand closes the pool exactly
        let u = 0; for (let j = 0; j < S; j++) u += this.a[(d * S + s) * S + j] * this.x0[d * S + j];
        this.fd0[d * S + s] = this.q0[d * S + s] - u;
      }
    }
    this.target = db(rs); for (let i = 0; i < rs; i++) this.target[i] = this.q0[i] * P.stockDays[i % S];
    this.stock = this.target.slice(); this.fill = db(rs).fill(1); this.use = this.q0.slice(); this.want = this.q0.slice();
    this.pipe = db(rs); this.sub = db(rs); this.queue = db(rs); this.price = db(rs).fill(1); this.cost = db(rs).fill(1);
    this.worldPrice = db(S).fill(1); this.income = db(R).fill(1); this.gdp = db(R).fill(1); this.cpi = db(R).fill(1); this.gdp0 = db(R);
    for (let i = 0; i < rs; i++) this.gdp0[(i / S) | 0] += this.va[i] * this.x0[i];
    this.ord = db(rs); this.lost = db(rs); this.eff = db(rs); this.frt = db(rs); this.arr = db(rs); this.leadT = db(rs);
    this.ring = new Float32Array(RING * n);
    this.onNetwork(false); this.ship.set(this.t0); this.lead0 = db(rs); for (let i = rs; i < n; i++) this.lead0[this.pd[i] * S + this.ps[i]] += this.sh0[i] * (this.lead[i] - 1);
    for (let i = 0; i < n; i++) { // steady state: the pipeline is already full
      if (i < rs || this.ps[i] >= G) continue;
      const L = this.lead[i], k = Math.floor(L), fr = L - k;
      for (let q = 1; q <= k; q++) this.ring[q * n + i] = this.t0[i];
      this.ring[(k + 1) * n + i] = this.t0[i] * fr; this.pipe[this.pd[i] * S + this.ps[i]] += this.t0[i] * L;
    }
  }

  /** Pulls new delays, distances and blockages from the freight layer; moves cargo caught at sea. */
  onNetwork(caught: boolean) {
    const { R, S, G, C } = this.w, { f, n } = this, sc = this.w.sectorClass;
    for (let i = R * S; i < n; i++) {
      const s = this.ps[i];
      // Services have no route to recalculate. Clear the previous policy
      // before onPolicy applies any restrictions still in force.
      if (s >= G) { this.blocked[i] = 0; continue; }
      const q = (this.po[i] * R + this.pd[i]) * C; let days = 0, blk = 0, w = 0, sf = 0, sa = 0, se = 0, sl = 0;
      for (let c = 0; c < C; c++) {
        const x = sc[s][c] * this.w.sea[q + c]; if (!x || !f.oDays0[q + c]) continue;
        w += x; days += x * f.oDays[q + c]; blk += x * f.oBlocked[q + c];
        if (caught && f.shiftFrac[q + c]) { sf += x * f.shiftFrac[q + c]; sa += x * f.shiftAfter[q + c]; se += x * f.shiftExtra[q + c]; sl += x * f.shiftLost[q + c]; }
      }
      const sw = Math.min(w, 1) * (1 - P.air[s]), old = this.trapped[i];
      this.lead[i] = clamp(P.landDays + (w ? sw * (days / w - P.landDays) : 0), 1, RING - 40);
      this.blocked[i] = w ? (blk / w) * sw : 0;
      const k1 = f.oKm[q + this.cls[i]]; if (k1) this.km[i] = k1;
      if (sf > 0.004) {
        const fr = (sf / w) * sw, after = sa / sf, stuck = sl / sf, extra = Math.round(clamp(se / Math.max(sf - sl, 1e-6), 1, 60));
        for (let k = RING - 62; k > after; k--) {
          const a = ((this.day + k) % RING) * n + i, v = this.ring[a]; if (!v) continue;
          const mv = v * fr; this.ring[a] -= mv; this.trapped[i] += mv * stuck; this.ring[((this.day + k + extra) % RING) * n + i] += mv * (1 - stuck);
        }
      }
      if (old > 0 && this.blocked[i] < 0.3 && !caught) { // reopened: the trapped ships arrive over the following weeks
        const L = Math.ceil(this.lead[i] / 2) + 1;
        for (let k = 0; k < 12; k++) this.ring[((this.day + L + k) % RING) * n + i] += old / 12;
        this.trapped[i] = 0;
      }
    }
  }

  /** Non-network events: tariffs, embargoes, production losses. */
  onPolicy(events: SimEvent[]) {
    const { R, S, G } = this.w; this.cap.fill(1); this.tariffTo.fill(0);
    const emb = new Uint8Array(R * R), pairs: SimEvent[] = [];
    for (const e of events) {
      if (e.kind === 'output') for (let s = 0; s < S; s++) { if (e.sector == null || e.sector === s) this.cap[e.area! * S + s] *= 1 - e.severity * (e.sector == null && s >= G ? 0.6 : 1); }
      else if (e.kind === 'tariff') pairs.push(e);
      else if (e.kind === 'blockade') { for (let b = 0; b < R; b++) if (b !== e.area) emb[e.area! * R + b] = emb[b * R + e.area!] = Math.max(emb[b * R + e.area!], Math.round(e.severity * 184)); }
      else if (e.kind === 'embargo') for (const a of e.from!) for (const b of e.to!) if (a !== b) emb[a * R + b] = emb[b * R + a] = Math.max(emb[a * R + b], Math.round(e.severity * 200));
    }
    for (let i = R * S; i < this.n; i++) {
      const o = this.po[i], d = this.pd[i], s = this.ps[i];
      if (emb[o * R + d]) this.blocked[i] = Math.max(this.blocked[i], emb[o * R + d] / 200);
      if (s < G) for (const e of pairs) if (e.from!.includes(o) && e.to!.includes(d) && (e.sector == null || e.sector === s)) this.tariffTo[i] += e.severity;
    }
  }

  step() {
    const { R, S, G } = this.w, { n, po, pd, ps, a } = this, rs = R * S;
    this.day++;
    const slot = (this.day % RING) * n, { arr, ord, lost, eff, frt, leadT } = this;
    arr.fill(0);
    for (let i = rs; i < n; i++) { const v = this.ring[slot + i]; if (v) { arr[pd[i] * S + ps[i]] += v; this.ring[slot + i] = 0; } }
    let qu = 0, im = 0, landed = 0;
    this.arrivalsByArea.fill(0);
    for (let i = 0; i < rs; i++) { // imports pass through ports of finite capacity
      if (i % S >= G) continue;
      const want = this.queue[i] + arr[i], ok = Math.min(want, this.imp0[i] * P.portHandling + 1e-9);
      landed += ok;
      this.arrivalsByArea[(i / S) | 0] += ok;
      this.queue[i] = want - ok; this.pipe[i] -= ok; this.stock[i] += ok + this.ship[i]; qu += this.queue[i]; im += this.imp0[i];
    }
    // Value of imports cleared today, after port queues. Domestic deliveries
    // and services never enter this measure, including on the baseline day.
    this.arrivalsIndex = im > 0 ? landed / im : 1;
    for (let d = 0; d < R; d++) {
      this.arrivalsByArea[d] = this.imports0[d] > 0 ? this.arrivalsByArea[d] / this.imports0[d] : 1;
    }
    this.queueIndex = im > 0 ? qu / im : 0;

    // desired output, rationing, production
    for (let d = 0; d < R; d++) {
      const D0 = d * S;
      for (let j = 0; j < S; j++) this.x[D0 + j] = Math.min(this.D[D0 + j], this.x0[D0 + j] * this.cap[D0 + j] * (1 + P.spareCapacity[j]));
      for (let s = 0; s < S; s++) {
        const i = D0 + s; let u = 0; for (let j = 0; j < S; j++) u += a[i * S + j] * this.x[D0 + j];
        const cons = this.fd0[i] * Math.pow(this.price[i], -P.demandElasticity[s]) * (1 + P.incomeMultiplier * (this.income[d] - 1));
        this.want[i] = u + cons;
        if (s < G) { const r = this.stock[i] / this.target[i]; this.fill[i] = r >= 1 ? 1 : 1 - Math.pow(1 - Math.max(r, 0), P.stockSpread); }
        else this.fill[i] += (this.phi[i] - this.fill[i]) * 0.3;
      }
      let g = 0;
      for (let j = 0; j < S; j++) {
        let lim = 1; for (let s = 0; s < S; s++) { const v = 1 - this.crit[(D0 + s) * S + j] * (1 - this.fill[D0 + s]); if (v < lim) lim = v; }
        this.x[D0 + j] *= lim; g += this.va[D0 + j] * this.x[D0 + j];
        this.phi[D0 + j] = this.D[D0 + j] > 1e-9 ? this.x[D0 + j] / this.D[D0 + j] : 1;
      }
      this.gdp[d] = g / this.gdp0[d]; this.income[d] += (this.gdp[d] - P.priceLoss * (this.cpi[d] - 1) - this.income[d]) / P.incomeDays;
      for (let s = 0; s < S; s++) {
        const i = D0 + s; let u = 0; for (let j = 0; j < S; j++) u += a[i * S + j] * this.x[D0 + j];
        const cons = this.fd0[i] * Math.pow(this.price[i], -P.demandElasticity[s]) * (1 + P.incomeMultiplier * (this.income[d] - 1));
        this.use[i] = u + cons * this.fill[i]; if (s < G) this.stock[i] = Math.max(0, this.stock[i] - this.use[i]);
      }
    }

    // sourcing: what cannot be delivered is partly re-ordered elsewhere
    lost.fill(0); eff.fill(0); frt.fill(0); leadT.fill(0);
    const rateF = this.rate.map((r) => 1 + P.spotShare * (r - 1));
    for (let i = 0; i < n; i++) {
      const k = pd[i] * S + ps[i], open = 1 - this.blocked[i];
      this.av[i] += (open * Math.min(1, this.phi[po[i] * S + ps[i]]) - this.av[i]) * 0.1;
      if (this.tariffTo[i] !== this.tariff[i]) this.tariff[i] += (this.tariffTo[i] - this.tariff[i]) / P.tariffDays;
      const t = this.tariff[i] > 1e-4 ? Math.pow(1 + this.tariff[i], -P.tariffElasticity) : 1, w = this.sh0[i] * t * this.av[i];
      eff[k] += w; lost[k] += this.sh0[i] - w; if (i >= rs) leadT[k] += this.sh0[i] * (this.lead[i] - 1);
      const c = this.cost[po[i] * S + ps[i]], fr = (this.fA[i] + this.fB[i] * this.km[i]) * rateF[this.cls[i]] - this.fA[i] - this.fB[i] * this.km0[i];
      frt[k] += w * (c * (1 + this.tariff[i]) + fr);
    }
    const need = new Float64Array(S);
    for (let k = 0; k < rs; k++) {
      const s = k % S; this.sub[k] += (P.substitution[s] * Math.max(0, lost[k]) - this.sub[k]) / P.substitutionDays;
      if (s < G) {
        const gap = this.target[k] - this.stock[k] + P.pipelineRefill * (this.want[k] * leadT[k] - this.pipe[k]);
        const base = Math.max(this.want[k], this.q0[k] * 0.3), wish = Math.max(0, this.want[k] + gap / P.restockDays);
        const late = Math.max(0, lost[k]) / 0.01 + Math.max(0, leadT[k] - this.lead0[k]) / P.onScheduleDays; // rebuild stock only when deliveries are back to normal
        ord[k] = Math.min(wish, (1 + (P.maxRestock - 1) * clamp(1 - late, 0, 1)) * base); need[s] += Math.min(wish, P.maxOverOrder * base);
      } else ord[k] = this.want[k];
    }
    this.D.fill(0);
    for (let i = 0; i < n; i++) {
      const k = pd[i] * S + ps[i], t = this.tariff[i] > 1e-4 ? Math.pow(1 + this.tariff[i], -P.tariffElasticity) : 1, open = 1 - this.blocked[i];
      const q = ord[k] * (this.sh0[i] * t * open + (eff[k] > 1e-6 ? (this.sub[k] * this.sh0[i] * t * this.av[i]) / eff[k] : 0) * open);
      this.ship[i] = q; this.D[po[i] * S + ps[i]] += q;
    }
    // shipments, limited by what suppliers actually made
    let tr = 0, tr0 = 0; const made = new Float64Array(S);
    for (let i = 0; i < n; i++) {
      const s = ps[i], o = po[i] * S + s, q = this.ship[i] * (this.D[o] > 0 ? Math.min(1, this.x[o] / this.D[o]) : 0);
      this.ship[i] = q; made[s] += q;
      if (i >= rs) {
        tr += q; tr0 += this.t0[i];
        if (s < G) {
          const L = this.lead[i], f0 = Math.floor(L), fr = L - f0; this.pipe[pd[i] * S + s] += q;
          this.ring[((this.day + f0) % RING) * n + i] += q * (1 - fr); this.ring[((this.day + f0 + 1) % RING) * n + i] += q * fr;
        }
      }
    }
    this.tradeIndex = tr / tr0;

    // prices
    for (let s = 0; s < G; s++) {
      const r = clamp(made[s] / need[s], 0.4, 1.05), tgt = clamp(Math.pow(r, -P.scarcity[s]), 0.75, P.maxWorldPrice);
      this.worldPrice[s] += (tgt - this.worldPrice[s]) / P.worldPriceDays;
    }
    for (let d = 0; d < R; d++) {
      let c = 0;
      for (let s = 0; s < S; s++) {
        const k = d * S + s, wsum = eff[k] || 1, local = 1 + 0.6 * P.scarcity[s] * (1 - this.fill[k]);
        const home = this.sh0[k], wp = 1 + (this.worldPrice[s] - 1) * (1 - home * (1 - P.worldPass[s]));
        this.price[k] += (clamp((frt[k] / wsum) * wp * local, 0.5, 6) - this.price[k]) / P.passDays[s]; c += this.cpiW[k] * this.price[k];
      }
      this.cpi[d] = c;
      for (let j = 0; j < S; j++) { let m = this.vaCost[d * S + j]; for (let s = 0; s < S; s++) m += a[(d * S + s) * S + j] * this.price[d * S + s]; this.cost[d * S + j] = m; }
    }
    // freight market
    for (let c = 0; c < 5; c++) {
      const r = this.f.work0[c] ? this.f.work[c] / this.f.work0[c] : 1; this.fleet[c] += (r - this.fleet[c]) / P.fleetAdaptDays;
      const u = r / Math.max(this.fleet[c], 1) / (1 + P.speedUp * clamp(this.rate[c] - 1, 0, 1));
      this.rate[c] += (clamp(Math.pow(u, P.freightSteepness[c]), 0.55, P.maxFreight) - this.rate[c]) / P.freightDays;
    }
  }
  worldGDP() { let a = 0, b = 0; for (let d = 0; d < this.w.R; d++) { a += this.gdp[d] * this.gdp0[d]; b += this.gdp0[d]; } return a / b; }
  worldCPI() { let a = 0, b = 0; for (let d = 0; d < this.w.R; d++) { a += this.cpi[d] * this.gdp0[d]; b += this.gdp0[d]; } return a / b; }
  cover(d: number, s: number) { const k = d * this.w.S + s; return this.stock[k] / this.target[k]; }
}
