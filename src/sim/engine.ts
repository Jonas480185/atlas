import type { World } from './data';
import type { NewEvent, SimEvent } from './events';
import { Economy, producerIndex } from './economy';
import { marketReader, type MarketValues } from './markets';
import { Fleet, type Voyage } from './ships';
import { Freight } from './freight';
import { P } from './params';

export interface NewsItem { day: number; tone: 'event' | 'bad' | 'good' | 'info'; text: string; area?: number; passage?: number; gateway?: number;
  metric?: 'box' | 'energy';
}
export interface Snapshot {
  markets: MarketValues;
  day: number; gdp: Float32Array; cpi: Float32Array; world: { equity: number; gdp: number; cpi: number; trade: number; arrivals: number; queue: number };
  rate: number[]; price: number[]; passMt: Float32Array; passLoad: Float32Array; severity: Float32Array; waiting: number; rerouted: number; events: SimEvent[];
  /** Cleared goods imports by area, relative to a normal day. */
  arrivals: Float32Array;
  /** Lowest stock cover and corresponding goods sector per area. */
  cover: Float32Array; coverSector: Int8Array;
}
export interface Lane { name: string; from: string; to: string; cls: number; days0: number; days: number; km0: number; km: number; blocked: number }
export interface AreaDetail {
  area: number; gdp: number; cpi: number;
  sectors: { out: number; cover: number; price: number; share: number }[];
  suppliers: { area: number; sector: number; usdBn: number; now: number; days: number; blocked: number }[];
  customers: { area: number; sector: number; usdBn: number; now: number }[];
  exposure: { passage: number; share: number }[];
}

const LANES: [string, string, string, string, number][] = [
  ['Shanghai to Rotterdam', 'Shanghai', 'Rotterdam', 'CHN', 0], ['Shanghai to Los Angeles', 'Shanghai', 'Los Angeles-Long Beach', 'CHN', 0], ['Shanghai to New York', 'Shanghai', 'New York-New Jersey', 'CHN', 0],
  ['Mumbai to Genoa', 'Mumbai-Jawaharlal Nehru', 'Genova', 'IND', 0], ['Ras Tanura to Yokohama', 'Ras Tanura', 'Yokohama', 'SAU', 1], ['Ras Tanura to Rotterdam', 'Ras Tanura', 'Rotterdam', 'SAU', 1],
  ['Santos to Qingdao', 'Santos', 'Qingdao', 'BRA', 3], ['Houston to Rotterdam', 'Houston', 'Rotterdam', 'USA', 1]];

/** Couples routing, freight market, economy and ships. Deterministic: same events, same result. */
export class Engine {
  readonly freight: Freight; readonly eco: Economy; readonly fleet: Fleet;
  /** A passage can reopen between two ticks with the same aggregate flow. */
  networkVersion = 0;
  time = 0; events: SimEvent[] = []; news: NewsItem[] = []; private nextId = 1; private lastNet = -99; private told = new Map<string, number>();
  private readonly readMarkets: () => MarketValues;
  constructor(readonly w: World, ships = 4200) {
    this.freight = new Freight(w);
    this.eco = new Economy(w, this.freight);
    this.fleet = new Fleet(w, this.freight, ships);
    this.readMarkets = marketReader(w, this.eco);
  }

  add(e: NewEvent): SimEvent {
    const ev = { start: this.time, ...e, id: this.nextId++ } as SimEvent; this.events.push(ev);
    this.news.push({ day: this.time, tone: 'event', text: ev.label, passage: ev.passage, area: ev.area ?? ev.to?.[0], gateway: ev.gateway }); this.apply(); return ev;
  }
  edit(id: number, patch: Partial<Pick<SimEvent, 'severity' | 'duration'>>) { const e = this.events.find((x) => x.id === id); if (e) { Object.assign(e, patch); this.apply(); } }
  remove(id: number) {
    const e = this.events.find((x) => x.id === id); if (!e) return;
    this.events = this.events.filter((x) => x.id !== id); this.news.push({ day: this.time, tone: 'good', text: `Ended: ${e.label}`, passage: e.passage, area: e.area ?? e.to?.[0], gateway: e.gateway }); this.apply();
  }
  private apply() {
    const caught = this.freight.update(this.events, this.time); this.eco.onNetwork(caught); this.eco.onPolicy(this.events); this.fleet.reroute(this.time); this.lastNet = this.time; this.networkVersion++;
  }
  /** Advances by dt days; the economy moves in whole days. */
  /** Everything happens on a quarter-day grid, so a run does not depend on how the clock is cut up. */
  advance(dt: number) {
    const end = this.time + dt;
    while (this.time < end - 1e-9) {
      const grid = (Math.floor(this.time * 4 + 1e-6) + 1) / 4; if (grid > end + 1e-9) { this.time = end; break; } this.time = grid;
      for (const e of [...this.events]) if (e.duration != null && this.time >= e.start + e.duration - 1e-6) this.remove(e.id);
      if (this.events.some((e) => e.kind === 'passage' && e.duration != null && e.severity >= 0.97) && this.time - this.lastNet >= 5 - 1e-6) this.apply();
      if (Math.abs(this.time - Math.round(this.time)) < 1e-6) { this.eco.step(); this.report(); }
      this.fleet.tick(this.time);
    }
  }
  /** Reports the highest threshold crossed, once per threshold. */
  private say(key: string, value: number, levels: number[], tone: NewsItem['tone'], text: string, x: Partial<NewsItem> = {}) {
    let n = 0; for (const l of levels) if (value > l) n++;
    if (n <= (this.told.get(key) ?? 0)) return; this.told.set(key, n); this.news.push({ day: this.time, tone, text, ...x });
  }
  private report() {
    const { w, eco, freight: f } = this, pc = (v: number, k = 0) => (Math.abs(v - 1) * 100).toFixed(k);
    if (!this.events.length && !this.told.size) return;
    for (let c = 0; c < 5; c++) this.say('rate' + c, eco.rate[c], [1.25, 1.6, 2.2, 3.5], 'bad', `${w.classes[c]} freight rates ${pc(eco.rate[c])}% above normal`, { metric: c === 0 ? 'box' : undefined });
    for (const s of [0, 1, 4, 8]) this.say('price' + s, eco.worldPrice[s], [1.08, 1.2, 1.4, 2], 'bad', `World price of ${w.sectors[s].toLowerCase()} up ${pc(eco.worldPrice[s])}%`, { metric: s === 1 ? 'energy' : undefined });
    f.passMt.forEach((v, p) => { if (f.passMt0[p] > 0.25) { const r = v / f.passMt0[p]; this.say('pass' + p, r, [1.3, 1.8], 'info', `Cargo past ${w.net.passages[p].name} up ${pc(r)}%`, { passage: p }); } });
    for (let d = 0; d < w.R - 1; d++) {
      if (eco.gdp0[d] * 365 < 6e4) continue; const n = w.areas[d].name;
      this.say('gdp' + d, 1 - eco.gdp[d], [0.01, 0.03, 0.08, 0.2], 'bad', `${n}: output ${pc(eco.gdp[d], 1)}% below normal`, { area: d });
      for (let s = 1; s < w.G; s++) { const k = d * w.S + s; if (eco.q0[k] * 365 < 4000) continue; const r = eco.cover(d, s); this.say(`st${k}`, 1 - r, [0.4, 0.7], 'bad', `${n}: ${w.sectors[s].toLowerCase()} inventories at ${Math.round(r * 100)}% of normal`, { area: d }); }
      this.say('cpi' + d, eco.cpi[d], [1.03, 1.06, 1.12], 'bad', `${n}: consumer prices ${pc(eco.cpi[d], 1)}% above normal`, { area: d });
    }
  }
  snapshot(): Snapshot {
    const { eco, freight: f, w } = this, cover = new Float32Array(w.R);
    const coverSector = new Int8Array(w.R).fill(-1);
    for (let d = 0; d < w.R; d++) {
      let minimum = 2;
      for (let s = 0; s < w.G; s++) {
        if (eco.q0[d * w.S + s] * 365 <= 500) continue;
        const ratio = eco.cover(d, s);
        if (ratio < minimum) { minimum = ratio; coverSector[d] = s; }
      }
      cover[d] = minimum;
    }
    return { day: this.time, markets: this.readMarkets(), gdp: Float32Array.from(eco.gdp), cpi: Float32Array.from(eco.cpi), world: { equity: producerIndex(eco.x0, eco.x, eco.cost), gdp: eco.worldGDP(), cpi: eco.worldCPI(), trade: eco.tradeIndex, arrivals: eco.arrivalsIndex, queue: eco.queueIndex }, rate: [...eco.rate], price: [...eco.worldPrice],
      arrivals: Float32Array.from(eco.arrivalsByArea), cover, coverSector,
      passMt: Float32Array.from(f.passMt), passLoad: Float32Array.from(f.passLoad), severity: Float32Array.from(f.severity), ...this.fleet.atSea(this.time), events: this.events.map((e) => ({ ...e })) };
  }
  lanes(): Lane[] {
    const { w, freight: f } = this, g = (n: string) => w.gateways.findIndex((x) => x.name === n);
    return LANES.flatMap(([name, a, b, , cls]) => {
      const o = g(a), d = g(b); let k = -1; for (let i = 0; i < w.nFlows; i++) if (w.flows.o[i] === o && w.flows.d[i] === d && w.flows.c[i] === cls) { k = i; break; }
      return k < 0 ? [] : [{ name, from: a, to: b, cls, days0: f.days0[k], days: f.days[k], km0: f.km0[k], km: f.km[k], blocked: f.blocked[k] }];
    });
  }
  detail(d: number): AreaDetail {
    const { w, eco, freight: f } = this, { S, G, R } = w, sup: AreaDetail['suppliers'] = [], cus: AreaDetail['customers'] = [];
    for (let i = R * S; i < eco.n; i++) {
      const s = eco.ps[i]; if (s >= G) continue; const v = (eco.t0[i] * 365) / 1000;
      if (eco.pd[i] === d) sup.push({ area: eco.po[i], sector: s, usdBn: v, now: eco.ship[i] / eco.t0[i], days: f.oDays[(eco.po[i] * R + d) * w.C + 0] || P.landDays, blocked: eco.blocked[i] });
      else if (eco.po[i] === d) cus.push({ area: eco.pd[i], sector: s, usdBn: v, now: eco.ship[i] / eco.t0[i] });
    }
    const np = w.net.passages.length, ex = new Float64Array(np); let tot = 0;
    for (let i = 0; i < w.nFlows; i++) if (w.flows.ad[i] === d || w.flows.ao[i] === d) { const v = w.flows.v[i]; tot += v; for (let b = f.mask0[i], p = 0; b; b >>>= 1, p++) if (b & 1) ex[p] += v; }
    const top = <T extends { usdBn: number }>(a: T[]) => a.sort((x, y) => y.usdBn - x.usdBn).slice(0, 40), g0 = eco.gdp0[d];
    return { area: d, gdp: eco.gdp[d], cpi: eco.cpi[d], suppliers: top(sup), customers: top(cus),
      sectors: w.sectors.map((_, s) => { const k = d * S + s; return { out: eco.x[k] / eco.x0[k], cover: s < G ? eco.cover(d, s) : 1, price: eco.price[k], share: (eco.va[k] * eco.x0[k]) / g0 }; }),
      exposure: [...ex].map((v, p) => ({ passage: p, share: tot ? v / tot : 0 })).filter((x) => x.share > 0.01).sort((a, b) => b.share - a.share) };
  }
}
export type { Voyage };
