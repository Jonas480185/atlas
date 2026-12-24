/// <reference lib="webworker" />
import { fetchWorld } from './data';
import { Engine, type AreaDetail, type Lane, type NewsItem, type Snapshot, type Voyage } from './engine';
import type { NewEvent } from './events';

export type ToWorker =
  | { type: 'init'; base: string; ships: number }
  | { type: 'speed'; daysPerSecond: number }
  | { type: 'add'; events: NewEvent[] } | { type: 'edit'; id: number; severity?: number; duration?: number | null } | { type: 'remove'; id: number }
  | { type: 'select'; area: number | null } | { type: 'reset' } | { type: 'skip'; days: number };
export type FromWorker =
  | { type: 'ready'; snapshot: Snapshot; voyages: Voyage[]; lanes: Lane[]; perMarker: number; edge0: Float32Array; edge: Float32Array; pass0: Float32Array }
  | { type: 'clock'; day: number; rate: number }
  | { type: 'tick'; snapshot: Snapshot; news: NewsItem[] }
  | { type: 'voyages'; voyages: Voyage[] }
  | { type: 'network'; edge: Float32Array; lanes: Lane[] }
  | { type: 'detail'; detail: AreaDetail } | { type: 'error'; message: string };

let eng: Engine | null = null, speed = 0, last = 0, lastTick = -1, sel: number | null = null, told = 0, ships = 4200, lastDetail = 0;
let world: Awaited<ReturnType<typeof fetchWorld>>;
const post = (m: FromWorker, t: Transferable[] = []) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m, t);

function start() {
  eng = new Engine(world, ships); told = 0; lastTick = -1; eng.fleet.dirty.clear();
  const e0 = eng.freight.edgeLoad0.slice(), e = eng.freight.edgeLoad.slice();
  post({ type: 'ready', snapshot: eng.snapshot(), voyages: eng.fleet.ships.map((s) => eng!.fleet.voyage(s.id)), lanes: eng.lanes(), perMarker: eng.fleet.perMarker, edge0: e0, edge: e, pass0: Float32Array.from(eng.freight.passMt0) });
}
function flush(net: boolean, force = false) {
  if (!eng) return;
  const v = eng.fleet.drain(); if (v.length) post({ type: 'voyages', voyages: v });
  if (net) { const edge = eng.freight.edgeLoad.slice(); post({ type: 'network', edge, lanes: eng.lanes() }, [edge.buffer]); }
  const d = Math.floor(eng.time);
  if (force || d !== lastTick) {
    lastTick = d; const news = eng.news.slice(told); told = eng.news.length; post({ type: 'tick', snapshot: eng.snapshot(), news });
    const now = performance.now(); if (sel != null && (force || now - lastDetail > 250)) { lastDetail = now; post({ type: 'detail', detail: eng.detail(sel) }); }
  }
}
let edgeSum = 0;
const netKey = () => { let s = 0; const l = eng!.freight.passMt; for (let i = 0; i < l.length; i++) s += l[i] * (i + 1.37); return s; };
function loop() {
  const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000); last = now;
  if (eng && speed > 0) {
    eng.advance(dt * speed); const k = netKey(), net = Math.abs(k - edgeSum) > 1e-6; edgeSum = k;
    flush(net); post({ type: 'clock', day: eng.time, rate: speed });
  }
  setTimeout(loop, 33);
}
self.onmessage = async (ev: MessageEvent<ToWorker>) => {
  const m = ev.data;
  try {
    if (m.type === 'init') { ships = m.ships; world = await fetchWorld(m.base); start(); edgeSum = netKey(); last = performance.now(); loop(); return; }
    if (!eng) return;
    if (m.type === 'speed') speed = m.daysPerSecond;
    else if (m.type === 'add') { m.events.forEach((e) => eng!.add(e)); flush(true, true); }
    else if (m.type === 'edit') { eng.edit(m.id, { ...(m.severity != null && { severity: m.severity }), ...(m.duration !== undefined && { duration: m.duration }) }); flush(true, true); }
    else if (m.type === 'remove') { eng.remove(m.id); flush(true, true); }
    else if (m.type === 'select') { sel = m.area; if (sel != null) post({ type: 'detail', detail: eng.detail(sel) }); }
    else if (m.type === 'skip') { for (let k = 0; k < m.days; k++) { eng.advance(1); flush(false); } flush(true, true); post({ type: 'clock', day: eng.time, rate: speed }); }
    else if (m.type === 'reset') { start(); if (sel != null) post({ type: 'detail', detail: eng.detail(sel) }); }
  } catch (e) { post({ type: 'error', message: e instanceof Error ? e.message : String(e) }); }
};
