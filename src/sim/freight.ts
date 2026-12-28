import type { World } from './data';
import type { SimEvent } from './events';
import { P } from './params';
import { Router } from './router';

const FULL = 0.97;

/**
 * Assigns every gateway-to-gateway cargo flow to a sea route under the current disruptions and
 * aggregates delay, distance and blockage to area pairs. Two routings are kept: `open`, where only
 * fully shut passages are avoided, and `avoid`, where partly restricted ones are avoided as well.
 * A passage at 60 % severity therefore sends 60 % of its traffic the long way round.
 */
export class Freight {
  readonly open: Router; readonly avoid: Router;
  /** per passage: 0..1 */ severity: Float64Array;
  readonly gwClosed: Float64Array;
  /** per flow */ readonly days0: Float32Array; readonly days: Float32Array; readonly km0: Float32Array; readonly km: Float32Array; readonly blocked: Float32Array;
  readonly mask0: Uint32Array;
  /** per [o,d,c] */ readonly oDays0: Float32Array; readonly oDays: Float32Array; readonly oKm0: Float32Array; readonly oKm: Float32Array; readonly oBlocked: Float32Array;
  readonly shiftFrac: Float32Array; readonly shiftAfter: Float32Array; readonly shiftExtra: Float32Array; readonly shiftLost: Float32Array;
  private wt: Float32Array;
  /** vessel transits per day */ readonly edgeLoad0: Float32Array; readonly edgeLoad: Float32Array;
  readonly passLoad0: Float64Array; readonly passLoad: Float64Array; readonly passClass: Float64Array; /** cargo, Mt per day */ readonly passMt: Float64Array; readonly passMt0: Float64Array;
  /** tonne-days at sea by class */ readonly work0: Float64Array; readonly work: Float64Array;
  readonly sisters: number[][];
  private first = true;

  constructor(readonly w: World) {
    const n = w.nFlows, np = w.net.passages.length, m = w.net.km.length, k = w.R * w.R * w.C;
    const z = { wait: new Float64Array(np) };
    this.open = new Router(w, z); this.avoid = new Router(w, z);
    this.severity = new Float64Array(np); this.gwClosed = new Float64Array(w.gateways.length);
    const f = () => new Float32Array(n), g = () => new Float32Array(k);
    this.days0 = f(); this.days = f(); this.km0 = f(); this.km = f(); this.blocked = f(); this.mask0 = new Uint32Array(n);
    this.oDays0 = g(); this.oDays = g(); this.oKm0 = g(); this.oKm = g(); this.oBlocked = g(); this.shiftFrac = g(); this.shiftAfter = g(); this.shiftExtra = g(); this.shiftLost = g(); this.wt = g();
    this.edgeLoad0 = new Float32Array(m); this.edgeLoad = new Float32Array(m);
    this.passLoad0 = new Float64Array(np); this.passLoad = new Float64Array(np); this.passClass = new Float64Array(np * w.C); this.passMt = new Float64Array(np); this.passMt0 = new Float64Array(np);
    this.work0 = new Float64Array(w.C); this.work = new Float64Array(w.C);
    this.sisters = w.gateways.map((a, i) => w.gateways.flatMap((b, j) => (j !== i && b.iso === a.iso ? [j] : [])));
    const { flows } = w;
    for (let i = 0; i < n; i++) this.wt[(flows.ao[i] * w.R + flows.ad[i]) * w.C + flows.c[i]] += flows.v[i] + 1e-6;
    this.update([], 0);
    this.days0.set(this.days); this.km0.set(this.km); this.oDays0.set(this.oDays); this.oKm0.set(this.oKm);
    this.edgeLoad0.set(this.edgeLoad); this.passLoad0.set(this.passLoad); this.passMt0.set(this.passMt); this.work0.set(this.work);
    this.first = false;
  }

  /** Recomputes routes. Returns true when cargo already at sea was newly caught (shift* arrays are then valid). */
  update(events: SimEvent[], now: number): boolean {
    const { w } = this, { flows, net, gateways, R, C } = w, np = net.passages.length;
    const old = this.severity, sev = new Float64Array(np), rem = new Float64Array(np), rise = new Float64Array(np);
    this.gwClosed.fill(0);
    for (const e of events) {
      if (e.kind === 'passage') {
        const p = e.passage!, r = e.duration == null ? Infinity : Math.max(0, e.start + e.duration - now);
        if (r <= 0) continue;
        if (e.severity >= sev[p]) { sev[p] = e.severity; rem[p] = r; }
      } else if (e.kind === 'port') this.gwClosed[e.gateway!] = Math.max(this.gwClosed[e.gateway!], e.severity);
      else if (e.kind === 'blockade') gateways.forEach((g, i) => { if (g.area === e.area) this.gwClosed[i] = Math.max(this.gwClosed[i], e.severity); });
    }
    let caught = false;
    for (let p = 0; p < np; p++) { rise[p] = Math.max(0, sev[p] - old[p]) / Math.max(1e-6, 1 - old[p]); if (rise[p] > 0.01) caught = true; }
    this.severity = sev;
    const wo = new Float64Array(np), wa = new Float64Array(np);
    let partial = false;
    for (let p = 0; p < np; p++) {
      if (sev[p] >= FULL) wo[p] = wa[p] = rem[p];
      else if (sev[p] > 0.02) { wa[p] = Infinity; partial = true; }
    }
    this.open.setState({ wait: wo }); this.avoid.setState({ wait: wa });

    for (const a of [this.oDays, this.oKm, this.oBlocked, this.shiftFrac, this.shiftAfter, this.shiftExtra, this.shiftLost, this.edgeLoad]) a.fill(0);
    this.passLoad.fill(0); this.passClass.fill(0); this.passMt.fill(0); this.work.fill(0);
    const A = { km: 0, mask: 0, after: new Float32Array(np) }, B = { km: 0, mask: 0, after: new Float32Array(np) };
    const A0 = (a: number, b: number, pr: number) => this.open.trace(a, b, pr, A).km;
    const waitOf = (mask: number) => { let m = 0; for (let b = mask, i = 0; b; b >>>= 1, i++) if (b & 1 && wo[i] > m) m = wo[i]; return m; };
    for (let i = 0; i < w.nFlows; i++) {
      const c = flows.c[i], pr = Router.profile(c), v = P.speed[c], g0 = flows.o[i], g1 = flows.d[i];
      const no = gateways[g0].node, nd = gateways[g1].node, trips = (flows.t[i] / (P.load[c] * P.loadByKm(this.first ? A0(no, nd, pr) : this.km0[i])) / 365) * 2;
      this.open.trace(no, nd, pr, A);
      let s = 0; // share diverted because a passage on the way is restricted
      if (partial && A.km < Infinity) for (let b = A.mask, k = 0; b; b >>>= 1, k++) if (b & 1 && sev[k] < FULL && sev[k] > s) s = sev[k];
      const wait = A.km < Infinity ? waitOf(A.mask) : Infinity;
      let kmO = A.km, blk = wait > P.holdLoadingAfter ? 1 - s : 0, km = 0, dys = 0;
      if (s > 0) this.avoid.trace(no, nd, pr, B); else B.km = 0;
      if (s > 0 && B.km === Infinity) blk += s;
      const okA = 1 - s, okB = s > 0 && B.km < Infinity ? s : 0;
      const seaA = kmO < Infinity && wait < Infinity;
      const wA = seaA ? okA : 0, W = wA + okB;
      if (W > 0) { km = (wA * (seaA ? kmO : 0) + okB * (okB ? B.km : 0)) / W; dys = (wA * (seaA ? kmO / v + wait : 0) + okB * (okB ? B.km / v : 0)) / W; }
      else { km = this.km0[i]; dys = this.days0[i] - P.portDays; }
      // sister ports: bypass pipelines for tankers, trucking for the rest
      const cl = Math.max(this.gwClosed[g0], this.gwClosed[g1]);
      if (!this.first && (blk > 0 || cl > 0)) {
        const iso = gateways[g0].iso;
        const viaSister = (g: number, end: number) => {
          for (const j of this.sisters[g]) {
            if (this.gwClosed[j] > 0.5) continue;
            const a = end ? no : gateways[j].node, b = end ? gateways[j].node : nd;
            this.open.trace(a, b, pr, B);
            if (B.km < Infinity && waitOf(B.mask) <= P.holdLoadingAfter) return B.km;
          }
          return 0;
        };
        let total = blk + (1 - blk) * cl;
        const k0 = viaSister(g0, 0), k1 = k0 ? 0 : viaSister(g1, 1), alt = k0 || k1;
        if (alt) {
          const share = c === 1 && k0 && P.bypass[iso] ? P.bypass[iso] : P.portDivert, moved = total * share, stay = 1 - total;
          if (stay + moved > 0) { km = (km * stay + alt * moved) / (stay + moved); dys = (dys * stay + (alt / v + 3) * moved) / (stay + moved); }
          total -= moved;
        }
        blk = total;
      }
      this.km[i] = km; this.days[i] = dys + P.portDays; this.blocked[i] = blk;
      const go = 1 - blk;
      this.work[c] += flows.t[i] * (go * dys + (this.first ? 0 : blk * P.blockedWork * (this.days0[i] - P.portDays)));
      // traffic by leg
      if (trips * go > 1e-4) {
        if (wA > 0 && wait <= P.holdLoadingAfter) this.load(this.open, no, nd, pr, trips * wA * (1 - cl), c, (flows.t[i] / 365e6) * wA * (1 - cl));
        if (okB > 0) this.load(this.avoid, no, nd, pr, trips * okB * (1 - cl), c, (flows.t[i] / 365e6) * okB * (1 - cl));
      }
      if (this.first) this.mask0[i] = A.mask;
      const q = (flows.ao[i] * R + flows.ad[i]) * C + c, wt = (flows.v[i] + 1e-6) / this.wt[q];
      this.oDays[q] += wt * this.days[i]; this.oKm[q] += wt * km; this.oBlocked[q] += wt * blk;
      if (caught && this.mask0[i]) { // cargo already sailing on the usual route
        let r = 0, k = -1;
        for (let b = this.mask0[i], j = 0; b; b >>>= 1, j++) if (b & 1 && rise[j] > r) { r = rise[j]; k = j; }
        if (r > 0.01) {
          this.shiftFrac[q] += wt * r;
          this.shiftAfter[q] += wt * r * Math.min(this.days0[i], this.afterDays(no, nd, pr, k, v));
          const extra = W > 0 ? Math.max(1, (okB ? B.km / v : dys) - (this.days0[i] - P.portDays)) : 0;
          if (W > 0) this.shiftExtra[q] += wt * r * extra; else this.shiftLost[q] += wt * r;
        }
      }
    }
    return caught;
  }
  private base?: Router;
  private T = { km: 0, mask: 0, after: new Float32Array(32) };
  private afterDays(a: number, b: number, pr: number, k: number, v: number) {
    this.base ??= new Router(this.w, { wait: new Float64Array(this.w.net.passages.length) });
    this.base.trace(a, b, pr, this.T); return this.T.after[k] / v + P.portDays;
  }
  private load(r: Router, from: number, to: number, pr: number, n: number, c: number, mt: number) {
    const t = r.tree(to, pr), { mask } = this.w.net, C = this.w.C; let u = from;
    while (u !== to) {
      const e = t.edge[u]; if (e < 0) return;
      this.edgeLoad[e] += n;
      for (let b = mask[e], i = 0; b; b >>>= 1, i++) if (b & 1) { this.passLoad[i] += n; this.passMt[i] += mt; this.passClass[i * C + c] += n; }
      u = t.next[u];
    }
  }
}
