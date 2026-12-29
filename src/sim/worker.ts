/// <reference lib="webworker" />
import { fetchWorld } from './data';
import { Engine, type AreaDetail, type Lane, type NewsItem, type Snapshot, type Voyage } from './engine';
import type { NewEvent } from './events';
import { CASE_FLEET, simulateTrial, type Experiment, type Trial } from './trials';

export type ToWorker =
  | { type: 'init'; base: string; ships: number }
  | { type: 'trial'; ticket: number; experiment: Experiment | null }
  | { type: 'speed'; daysPerSecond: number }
  | { type: 'add'; events: NewEvent[] } | { type: 'edit'; id: number; severity?: number; duration?: number | null } | { type: 'remove'; id: number }
  | { type: 'select'; area: number | null } | { type: 'reset' } | { type: 'skip'; days: number }
  /** goes back to a day and carries on from there, dropping everything after it */ | { type: 'branch'; day: number };
export type FromWorker =
  | { type: 'trial'; ticket: number; run: Trial }
  | { type: 'trialError'; ticket: number; message: string }
  | { type: 'ready'; snapshot: Snapshot; voyages: Voyage[]; lanes: Lane[]; perMarker: number; edge0: Float32Array; edge: Float32Array; pass0: Float32Array }
  | { type: 'clock'; day: number; rate: number }
  | { type: 'tick'; snapshot: Snapshot; news: NewsItem[] }
  | { type: 'voyages'; voyages: Voyage[]; day: number }
  | { type: 'network'; edge: Float32Array; lanes: Lane[]; day: number }
  | { type: 'settled' }
  | { type: 'detail'; detail: AreaDetail } | { type: 'error'; message: string };

let eng: Engine | null = null, speed = 0, last = 0, lastTick = -1, sel: number | null = null, told = 0, ships = 4200, lastDetail = 0;
let world: Awaited<ReturnType<typeof fetchWorld>>;
const post = (m: FromWorker, t: Transferable[] = []) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m, t);

let sentNetwork = 0;
function start() {
  eng = new Engine(world, ships); sentNetwork = eng.networkVersion; told = 0; lastTick = -1; eng.fleet.dirty.clear();
  const e0 = eng.freight.edgeLoad0.slice(), e = eng.freight.edgeLoad.slice();
  post({ type: 'ready', snapshot: eng.snapshot(), voyages: eng.fleet.ships.map((s) => eng!.fleet.voyage(s.id)), lanes: eng.lanes(), perMarker: eng.fleet.perMarker, edge0: e0, edge: e, pass0: Float32Array.from(eng.freight.passMt0) });
}
function flush(force = false) {
  if (!eng) return;
  const v = eng.fleet.drain(); if (v.length) post({ type: 'voyages', voyages: v, day: eng.time });
  if (sentNetwork !== eng.networkVersion) {
    sentNetwork = eng.networkVersion;
    const edge = eng.freight.edgeLoad.slice();
    post({ type: 'network', edge, lanes: eng.lanes(), day: eng.time }, [edge.buffer]);
  }
  const d = Math.floor(eng.time);
  if (force || d !== lastTick) {
    lastTick = d; const news = eng.news.slice(told); told = eng.news.length; post({ type: 'tick', snapshot: eng.snapshot(), news });
    const now = performance.now(); if (sel != null && (force || now - lastDetail > 250)) { lastDetail = now; post({ type: 'detail', detail: eng.detail(sel) }); }
  }
}
let log: { at: number; run: (e: Engine) => void }[] = [];
/** every user action is logged, so an earlier day can be rebuilt exactly by running it again */
function act(run: (e: Engine) => void) { log.push({ at: eng!.time, run }); run(eng!); flush(true); }
function branch(day: number) {
  log = log.filter((l) => l.at <= day); start(); for (const l of log) { catchUp(l.at); l.run(eng!); flush(true); } catchUp(day); flush(true); post({ type: 'clock', day: eng!.time, rate: speed });
}
function catchUp(day: number) {
  while (eng!.time < day - 1e-6) {
    const next = Math.floor(eng!.time + 1e-9) + 1;
    eng!.advance(Math.min(day, next) - eng!.time);
    flush();
  }
}
let timer: ReturnType<typeof setTimeout> | undefined;
function setRate(next: number) {
  const wasRunning = speed > 0;
  speed = next;
  if (speed > 0 && !wasRunning) {
    last = performance.now();
    timer = setTimeout(loop, 33);
  } else if (speed === 0 && wasRunning) {
    clearTimeout(timer);
    if (eng) post({ type: 'clock', day: eng.time, rate: 0 });
  }
}
function loop() {
  const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000); last = now;
  if (eng && speed > 0) {
    // Take daily snapshots at the boundary, even when a fast frame crosses
    // several days. Live play, skips and branching then share one clock.
    catchUp(eng.time + dt * speed);
    post({ type: 'clock', day: eng.time, rate: speed });
  }
  timer = setTimeout(loop, 33);
}
// The free globe and its event log survive a case, including cancellation.
// Only a single experimental engine needs to be live alongside the sandbox.
let latest = 0;
async function trial(ticket: number, experiment: Experiment | null) {
  latest = ticket;
  if (!experiment) return;
  try {
    const steps = simulateTrial(world, CASE_FLEET, experiment);
    while (ticket === latest) {
      const step = steps.next();
      if (step.done) {
        post({ type: 'trial', ticket, run: step.value }, [step.value.sea.edge.buffer]);
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  } catch (e) {
    post({ type: 'trialError', ticket, message: e instanceof Error ? e.message : 'Could not run scenario' });
  }
}
self.onmessage = async (ev: MessageEvent<ToWorker>) => {
  const m = ev.data;
  try {
    if (m.type === 'init') { ships = m.ships; world = await fetchWorld(m.base); start(); return; }
    if (!eng) return;
    if (m.type === 'trial') return trial(m.ticket, m.experiment);
    if (m.type === 'speed') setRate(m.daysPerSecond);
    else if (m.type === 'add') act((g) => m.events.forEach((e) => g.add(e)));
    else if (m.type === 'edit') act((g) => g.edit(m.id, { ...(m.severity != null && { severity: m.severity }), ...(m.duration !== undefined && { duration: m.duration }) }));
    else if (m.type === 'remove') act((g) => g.remove(m.id));
    else if (m.type === 'branch') { branch(m.day); if (sel != null) post({ type: 'detail', detail: eng.detail(sel) }); }
    else if (m.type === 'select') { sel = m.area; if (sel != null) post({ type: 'detail', detail: eng.detail(sel) }); }
    else if (m.type === 'skip') { catchUp(eng.time + m.days); flush(true); post({ type: 'clock', day: eng.time, rate: speed }); }
    else if (m.type === 'reset') { log = []; start(); if (sel != null) post({ type: 'detail', detail: eng.detail(sel) }); }
    if (m.type !== 'speed' && m.type !== 'select') post({ type: 'settled' });
  } catch (e) { post({ type: 'error', message: e instanceof Error ? e.message : String(e) }); }
};
