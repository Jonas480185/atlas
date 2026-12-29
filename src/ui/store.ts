import { create } from 'zustand';
import { fetchWorld, type World } from '../sim/data';
import type { AreaDetail, Lane, NewsItem, Snapshot } from '../sim/engine';
import type { NewEvent } from '../sim/events';
import type { FromWorker, ToWorker } from '../sim/worker';
import { CASE_FLEET, type CaseId, type Experiment, type Trial } from '../sim/trials';
import type { View } from '../globe/controller';
import { closePassage } from './scenarios';
import type { Globe, Layer, Pick, Target, Tool } from '../globe/Globe';
import type { Detour } from '../globe/detour';
import { altitude, setSound, strike } from './sound';

export interface Sample { day: number; gdp: number; cpi: number; arrivals: number; energy: number; box: number; tanker: number; bulk: number; waiting: number; rerouted: number }
export interface Mark { id: number; label: string; start: number; end: number | null }
export interface State {
  study: CaseId | null;
  rideDetour: Detour | null;
  suez: { shot: 'approach' | 'gate' | 'map'; detour: Detour | null }
    | { shot: 'arrival' | 'impact'; port: number; since: number; detour: null } | null;
  status: 'loading' | 'ready' | 'error'; step: string; error: string; world: World | null; snap: Snapshot | null; lanes: Lane[]; news: NewsItem[]; history: Sample[]; marks: Mark[];
  speed: number; playing: boolean; layer: Layer; fleet: number; sel: Pick; detail: AreaDetail | null; pass0: Float32Array; perMarker: number; span: number; model: boolean; toast: string; busy: boolean;
  /** armed event tool, and the first country of a tariff */ tool: Tool | null; first: Target | null; tray: boolean; drawer: boolean; review: number | null; caption: { text: string; i: number; n: number } | null; riding: boolean; intro: boolean; bare: boolean; sound: boolean; clouds: boolean; sun: number;
}
export const SPEEDS = [0.25, 1, 3, 8];
const blank = { study: null, review: null, news: [], history: [], marks: [], detail: null, toast: '', suez: null, rideDetour: null };
export const useAtlas = create<State>(() => ({ status: 'loading', step: 'Loading the chart', error: '', world: null, snap: null, lanes: [], speed: 1, playing: true, layer: 'output', fleet: -1, sel: null, pass0: new Float32Array(17), perMarker: 1, span: 0.005, model: false, busy: false, tool: null, first: null, tray: false, drawer: false, caption: null, riding: false, intro: false, bare: false, sound: false, clouds: true, sun: 0.5, ...blank }));
const set = useAtlas.setState, get = useAtlas.getState;
let worker: Worker | null = null; let globe: Globe | null = null;
const send = (m: ToWorker) => worker?.postMessage(m);
// A hidden tab suspends the experiment and the camera together. Keep the
// user's play/pause choice, including the much slower rate while on board.
let hiddenAt: number | null = null, hiddenTime = 0;
export const viewTime = () => (hiddenAt ?? performance.now()) - hiddenTime;
function syncSpeed() {
  const s = get(), rate = s.playing && hiddenAt == null ? s.speed : 0;
  send({ type: 'speed', daysPerSecond: rate });
  if (!rate && globe && s.review == null && !s.study) globe.clock(globe.day, 0);
}
function visibility() {
  if (document.hidden) {
    hiddenAt ??= performance.now();
    globe?.suspend();
  } else if (hiddenAt != null) {
    hiddenTime += performance.now() - hiddenAt;
    hiddenAt = null;
    if (globeReady) globe?.start();
  }
  if (globeReady) syncSpeed();
}
// Skipping and branching emit intermediate daily snapshots. Only the final
// acknowledgement for each queued action releases the timeline.
let pending = 0;
function change(m: Exclude<ToWorker, { type: 'init' | 'speed' | 'select' | 'trial' }>) {
  pending++;
  set({ busy: true });
  send(m);
}
export const getGlobe = () => globe;
/** the run so far, day by day, for the timeline */
let snaps: Snapshot[] = [], nets: { day: number; edge: Float32Array; lanes: Lane[] }[] = [];

/** One point per day, starting with the day the ship changed course. An
 * edit can produce a second snapshot without another delivery that day. */
export function importTrace(area: number, since: number, until: number, records = snaps) {
  const points: { day: number; value: number }[] = [];
  for (const s of records) {
    if (s.day < since - 1e-6 || s.day > until + 1e-6) continue;
    const day = Math.floor(s.day + 1e-6);
    if (points.at(-1)?.day === day) points.pop();
    points.push({ day, value: s.arrivals[area] });
  }
  let low = 0;
  for (let i = 1; i < points.length; i++) if (points[i].value < points[low].value) low = i;
  return { points, low };
}

function sample(s: Snapshot): Sample { return { day: s.day, gdp: s.world.gdp, cpi: s.world.cpi, arrivals: s.world.arrivals, energy: s.price[1], box: s.rate[0], tanker: s.rate[1], bulk: s.rate[3], waiting: s.waiting, rerouted: s.rerouted }; }
/** Events come and go; the timeline keeps what happened. */
export function mergeMarks(old: Mark[], s: Snapshot): Mark[] {
  const live = new Map(s.events.map((e) => [e.id, e])), out = old.map((m) => { const e = live.get(m.id); live.delete(m.id); return e ? { ...m, label: e.label, end: null } : m.end == null ? { ...m, end: s.day } : m; });
  for (const e of live.values()) out.push({ id: e.id, label: e.label, start: e.start, end: null }); return out;
}
/** Keeps the whole run but thins old samples so charts stay cheap. */
export function pushSample(h: Sample[], x: Sample): Sample[] {
  const l = h[h.length - 1]; if (l && x.day - l.day < 1e-6) return [...h.slice(0, -1), x]; const n = [...h, x]; return n.length > 900 ? n.filter((_, i) => i > 450 || i % 2 === 0) : n;
}

/** Charts and news must end at the selected day. A retained snapshot can
 * still have a precise value even when an old chart sample was thinned. */
export function visibleHistory({ history, review, snap }: PickHistory): Sample[] {
  if (review == null || !snap) return history;
  const h = history.filter(q => q.day < snap.day - 1e-6);
  h.push(sample(snap));
  return h;
}
interface PickHistory { history: Sample[]; review: number | null; snap: Snapshot | null }
export function visibleNews({ news, review }: { news: NewsItem[]; review: number | null }) {
  return review == null ? news : news.filter(n => n.day <= review + 1e-6);
}

export async function boot(canvas: HTMLCanvasElement, labels: HTMLElement) {
  document.addEventListener('visibilitychange', visibility);
  visibility();
  const base = new URL(import.meta.env.BASE_URL, document.baseURI).href, q = new URLSearchParams(location.search), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = Math.min(innerWidth, innerHeight) < 600 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 4, low = q.get('q') === 'low' || (small && q.get('q') !== 'high');
  try {
    const ships = low ? 2200 : 4200; worker = new Worker(new URL('../sim/worker.ts', import.meta.url), { type: 'module' });
    worker.onerror = (e) => set({ status: 'error', error: e.message || 'The simulation stopped' }); worker.onmessage = (e: MessageEvent<FromWorker>) => receive(e.data); send({ type: 'init', base, ships });
    const [world, { Globe }] = await Promise.all([fetchWorld(base), import('../globe/Globe')]); if (get().status === 'error') return; set({ world, step: 'Drawing coasts and depths' });
    globe = new Globe(canvas, labels, world, Math.max(ships,CASE_FLEET), calm, !low); globe.onPick = (p) => { if (get().tool || dropped) { dropped = false; return; } select(p, false); }; const g0 = globe, tap = g0.ctl.onTap; g0.ctl.onTap = (x, y) => (get().tool ? dropAt(x, y) : tap(x, y)); g0.ctl.onTouch = () => stopStory?.(); setInterval(() => altitude(g0.stats().alt), 250); await globe.load(base); globe.start(); if (calm) globe.ctl.fly(HOME, 0);
    set({ step: 'Balancing the world economy' }); globeReady = true; tryStart();
  } catch (e) { const m = e instanceof Error ? e.message : String(e); set({ status: 'error', error: /webgl/i.test(m) ? 'This browser could not start WebGL 2, which the globe needs. Turn on hardware acceleration or try another browser.' : m }); }
}
/** set while the guided story runs, so that touching the globe hands over control */
let stopStory: (() => void) | null = null; export const onStop = (f: (() => void) | null) => { stopStory = f; };
export const endStory = () => stopStory?.();
let globeReady = false, first: Extract<FromWorker, { type: 'ready' }> | null = null;
function tryStart() {
  if (!globeReady || !first || !globe) return; const m = first; first = null;
  const firstVisit = get().status !== 'ready';
  if (get().review != null) globe.replay(null);
  globe.setBase(m.edge0); globe.setEdges(m.edge, true); globe.ships.clear(); globe.setVoyages(m.voyages, -1e9); globe.day = 0; globe.clock(m.snapshot.day, 0); const span = globe.paint(get().layer, m.snapshot); snaps = [m.snapshot]; nets = [{ day: 0, edge: m.edge, lanes: m.lanes }];
  set({ status: 'ready', span, snap: m.snapshot, lanes: m.lanes, pass0: m.pass0, perMarker: m.perMarker, ...blank, history: [sample(m.snapshot)], busy: pending > 0 });
  syncSpeed();
  if (firstVisit && !globe.ctl.calm) opening();
}
const HOME = { lon: 52, lat: 14, dist: 3.7, tilt: 0.1 };
/** Opening shot: from the night side out to the whole globe while the sun comes up. Any input ends it. */
function opening() {
  const g = globe!, t0 = viewTime(), quiet = () => { removeEventListener('pointerdown', stop, true); removeEventListener('keydown', stop, true); removeEventListener('wheel', stop, true); clearInterval(timer); g.sun = get().sun; set({ intro: false }); setTimeout(() => { g.ctl.drift = !get().sel && !get().caption && !get().suez && !get().study && g.ctl.idle > 3; }, 3000); };
  const stop = (e: Event) => { if (e.type === 'pointerdown') e.stopPropagation(); quiet(); g.ctl.fly(HOME, 1.4); }, timer = setInterval(() => { const t = (viewTime() - t0) / 7600; if (t >= 1) return quiet(); g.sun = 0.13 + (get().sun - 0.13) * Math.max(0, Math.min(1, (t - 0.12) / 0.6)) ** 1.6; }, 40);
  g.sun = 0.13; Object.assign(g.ctl.cur, { lon: 113, lat: 14, dist: 1.42, tilt: 0.98, heading: 24 }); g.ctl.fly(HOME, 7.4); set({ intro: true }); addEventListener('pointerdown', stop, true); addEventListener('keydown', stop, true); addEventListener('wheel', stop, { capture: true, passive: true });
}
function receive(m: FromWorker) {
  switch (m.type) {
    case 'trial':
    case 'trialError':
      if (m.ticket === ticket) {
        const done = result;
        result = null;
        done?.(m.type === 'trial' ? m.run : m.message);
      }
      break;
    case 'ready': first = m; tryStart(); break;
    case 'clock': globe?.clock(m.day, get().playing && hiddenAt == null ? m.rate : 0); break;
    case 'voyages': {
      const { riding, sel, world, caption } = get();
      const ship = riding && sel?.kind === 'ship' ? globe?.ships.tracks[sel.id]?.v : null;
      globe?.setVoyages(m.voyages, m.day);
      if (ship) {
        const next = globe?.ships.tracks[ship.id]?.v;
        // A port stay or a new cargo ends the ride. A new course for the
        // same cargo still belongs to the current voyage.
        if (!next?.nodes.length || next.departed !== ship.departed) {
          leave();
          if (!caption && world) say(`Reached ${world.gateways[ship.to].name}`);
        }
      }
      break;
    }
    case 'network': {
      while (nets.length > 1 && nets[nets.length - 1].day >= m.day) nets.pop();
      nets.push(m);
      if (nets.length > 500) nets.splice(1, 1);
      if (get().review == null) {
        if (!get().study) globe?.setEdges(m.edge);
        set({ lanes: m.lanes });
      }
      break;
    }
    case 'tick': {
      const snap = m.snapshot, s = get();
      if (snaps.length && snaps[snaps.length - 1].day > snap.day - 1e-6) snaps.pop();
      snaps.push(snap);
      if (snaps.length > 1500) snaps = snaps.filter((_, i) => i > 700 || i % 2 === 0);
      // A worker message already in flight can arrive after the timeline
      // has been scrubbed. Retain the data without moving the view forward.
      const current = s.review == null;
      if (current) for (const n of m.news) if (n.text.startsWith('Ended')) strike(true);
      const history = pushSample(s.history, sample(snap)), marks = mergeMarks(s.marks, snap);
      const news = m.news.length ? [...m.news.reverse(), ...s.news].slice(0, 120) : s.news;
      set({ history, marks, news, ...(current && { snap, span: s.study ? s.span : globe?.paint(s.layer, snap) ?? s.span }) });
      break;
    }
    case 'detail': {
      const { review, sel } = get();
      if (review == null && sel?.kind === 'area' && sel.area === m.detail.area) {
        set({ detail: m.detail });
        globe?.select(m.detail.area, m.detail);
      }
      break;
    }
    case 'settled': if (--pending === 0) set({ busy: false }); break;
    case 'error': set({ status: 'error', error: m.message });
  }
}
// --- actions
let ticket = 0, result: ((r: Trial | string) => void) | null = null;
let saved: { view: View; playing: boolean; drift: boolean; sel: Pick; drawer: boolean } | null = null;

/** Cases use the worker's baked baseline and a separate fleet. Preserve the
 * existing event log and pause the sandbox, even during tab switches. */
export function beginStudy(id: CaseId) {
  const s = get(), g = globe;
  if (!g || s.busy || s.review != null || s.study) return;
  endStory();
  saved = { view: { ...g.ctl.cur }, playing: s.playing, drift: g.ctl.drift, sel: s.sel, drawer: s.drawer };
  setPlaying(false);
  arm(null);
  select(null);
  g.setFilter(-1);
  g.labelsOn = false;
  g.sun = .5;
  g.ctl.drift = false;
  set({ study: id, drawer: false, toast: '' });
}
export function computeTrial(experiment: Experiment | null, done: typeof result = null) {
  result = done;
  send({ type: 'trial', ticket: ++ticket, experiment });
}
export function endStudy() {
  const s = get(), g = globe;
  if (!s.study || !g || !saved) return;
  const back = saved;
  saved = null;
  computeTrial(null);
  g.ride(null);
  g.selectShip(-1);
  g.destination(null);
  g.showDetour(null);
  g.momentAt(null);
  g.ships.preview(null);
  g.replay(null);
  g.setEdges(nets.at(-1)!.edge, true);
  g.setFilter(s.fleet);
  g.sun = s.sun;
  g.labelsOn = true;
  const span = g.paint(s.layer, s.snap!);
  g.ctl.fly(back.view, 2.4, () => { g.ctl.drift = back.drift; });
  set({ study: null, span, drawer: back.drawer });
  if (back.sel) select(back.sel,false);
  setPlaying(back.playing);
}
export function setPlaying(playing: boolean) { if (playing && get().review != null) live(); set({ playing }); syncSpeed(); }
export function setSpeed(speed: number) { if (get().review != null) live(); set({ speed, playing: true }); syncSpeed(); }
/** Looks at an earlier day. The simulation waits; ships, colours and figures are the recorded ones. */
export function lookBack(day: number) {
  const last = snaps[snaps.length - 1];
  if (!last || !globe || get().busy) return;
  if (day >= last.day - 1e-6) { if (get().review != null) live(); return; }
  if (get().playing) setPlaying(false);
  if (get().riding) leave();
  const { sel, review, layer } = get();
  if (review == null && sel?.kind === 'area') {
    globe.select(sel.area);
    send({ type: 'select', area: null });
  }
  let s = snaps[0], n = nets[0];
  for (const x of snaps) if (x.day <= day + 1e-6) s = x;
  for (const x of nets) if (x.day <= day + 1e-6) n = x;
  globe.replay(day);
  globe.setEdges(n.edge, true);
  set({ review: day, snap: s, lanes: n.lanes, detail: null, span: globe.paint(layer, s) });
}
function refreshArea() {
  const { sel } = get();
  if (sel?.kind === 'area') send({ type: 'select', area: sel.area });
}
export function live() {
  const snap = snaps[snaps.length - 1], n = nets[nets.length - 1];
  if (!snap || !globe) return;
  globe.replay(null);
  globe.setEdges(n.edge, true);
  set({ review: null, snap, lanes: n.lanes, span: globe.paint(get().layer, snap) });
  refreshArea();
}
/** Drops everything after the day being viewed and lets history run again from there. */
export function branch() {
  const day = get().review;
  if (day == null || !globe) return;
  globe.replay(null);
  set({ review: null });
  change({ type: 'branch', day });
  refreshArea();
  setPlaying(true);
}
const place = (e: NewEvent, w: World) => e.passage != null ? w.net.passages[e.passage] : e.gateway != null ? w.gateways[e.gateway] : e.area != null ? w.areas[e.area] : e.to ? w.areas[e.to[0]] : null;
export function addEvents(e: NewEvent[]) {
  if (get().review != null) branch(); const w = get().world!; e.forEach((x, i) => { const p = place(x, w); if (p) setTimeout(() => globe?.shock(p.lon, p.lat), i * 350); }); strike(); change({ type: 'add', events: e }); if (!get().playing) setPlaying(true); }
export const editEvent = (id: number, p: { severity?: number; duration?: number | null }) => { if (get().review != null) return; change({ type: 'edit', id, ...p }); };
export const removeEvent = (id: number) => { if (get().review != null) return; change({ type: 'remove', id }); };
export const skip = (days: number) => { if (get().review != null) return; change({ type: 'skip', days }); };
export const reset = () => {
  if (get().suez) endStory();
  if (get().riding) leave();
  select(null);
  set({ drawer: false });
  change({ type: 'reset' });
};
export function setLayer(layer: Layer) { set({ layer }); const s = get().snap; if (s && globe) set({ span: globe.paint(layer, s) }); }
export const TOOLS: { id: Tool; name: string; hint: string; days: number }[] = [
  { id: 'passage', name: 'Close a strait', hint: 'Drop it on a strait or canal', days: 60 }, { id: 'port', name: 'Close a port', hint: 'Drop it on a port', days: 21 }, { id: 'blockade', name: 'Blockade', hint: 'Drop it on a country', days: 60 },
  { id: 'lockdown', name: 'Lockdown', hint: 'Drop it on a country', days: 45 }, { id: 'tariff', name: 'Tariff', hint: 'Pick the country that raises it, then its target', days: 0 }];
export function arm(tool: Tool | null) { set({ tool, first: null, tray: false }); globe?.aim(null, !!tool); if (tool && globe) { if (globe.ctl.ride) leave(); globe.ctl.drift = false; } }
/** a tap that placed something also reaches the label below it; that second click is ignored */
/** the click that ends a drop must not also select what lies under it; the next press clears this */
let dropped = false; if (typeof window !== 'undefined') addEventListener('pointerdown', () => { dropped = false; }, true);
/** uses the armed tool at a point of the screen; returns whether it hit something */
export function dropAt(x: number, y: number): boolean {
  const { tool, first, world: w } = get(); if (!tool || !w || !globe) return false; const t = globe.hit(tool, x, y); if (!t) { say(tool === 'passage' ? 'No strait there. Aim for a named passage.' : tool === 'port' ? 'No port there. Zoom in and aim for one.' : 'That is not a country Atlas models on its own.'); return false; }
  const T = TOOLS.find((q) => q.id === tool)!, d = T.days;
  if (tool === 'tariff') { if (!first) { set({ first: t }); return true; } if (first.i === t.i) { say('Pick a different country as the target'); return false; } addEvents([{ kind: 'tariff', from: [t.i], to: [first.i], severity: 0.5, duration: null, label: `${first.name} tariff of 50% on ${t.name}` }]); }
  else if (tool === 'passage') addEvents([closePassage(w, w.net.passages[t.i].id, 1, d)]); else if (tool === 'port') addEvents([{ kind: 'port', gateway: t.i, severity: 1, duration: d, label: `Port of ${t.name} closed` }]);
  else if (tool === 'blockade') addEvents([{ kind: 'blockade', area: t.i, severity: 1, duration: d, label: `Blockade of ${t.name}` }]); else addEvents([{ kind: 'output', area: t.i, severity: 0.3, duration: d, label: `Lockdown in ${t.name}` }]);
  arm(null); dropped = true; return true;
}
let before = 1;
export function ride(id: number, rideDetour: Detour | null = null) {
  if (!globe?.ships.tracks[id]?.v.nodes.length || get().review != null) return;
  if (get().suez) endStory();
  select({ kind: 'ship', id }, false);
  if (!get().riding) before = get().speed;
  setSpeed(0.03);
  globe.ride(id);
  set({ riding: true, rideDetour, tool: null, drawer: false });
}
export function leave() {
  if (!get().riding) return;
  globe?.ride(null);
  set({ riding: false, rideDetour: null, speed: before });
  syncSpeed();
}
export const look = { sound: (sound: boolean) => { set({ sound }); setSound(sound); }, clouds: (clouds: boolean) => { set({ clouds }); if (globe) globe.planet.cloudOn = clouds ? 1 : 0; }, sun: (sun: number) => { set({ sun }); if (globe) globe.sun = sun; } };
/** places worth a visit, each with the light that suits it */
export const SIGHTS: { name: string; go: () => void }[] = [
  { name: 'Port of Rotterdam', go: () => visit('Rotterdam', 0.6) }, { name: 'Singapore at dusk', go: () => visit('Singapore', 0.64) }, { name: 'New York by night', go: () => visit('New York', 0.08) },
  { name: 'Northern lights', go: () => { look.sun(0.1); globe?.ctl.fly({ lon: -60, lat: 48, dist: 1.75, tilt: 0.85 }, 3); } }, { name: 'Himalaya', go: () => { look.sun(0.42); globe?.ctl.fly({ lon: 85, lat: 27.3, dist: 1.05, tilt: 1.14, heading: 8 }, 3); } },
  { name: 'On board a ship', go: () => { const g = globe; if (!g) return; look.sun(0.5); const i = g.ships.tracks.findIndex((t) => t && t.v.cls === 0 && t.v.laden && t.v.stop < 0 && t.cum[t.cum.length - 1] - (g.day - t.v.t0) * t.v.speed > 6000 && g.day > t.v.t0); if (i >= 0) ride(i); } }];
function visit(name: string, sun: number) { const w = get().world, i = w ? w.gateways.findIndex((p) => p.name.startsWith(name)) : -1; if (i < 0 || !globe) return; look.sun(sun); select(null); globe.ctl.fly(globe.ports.view(i), 3.4); }
export function bare(on: boolean) { set({ bare: on, tray: false, tool: null }); if (on) say('Press H or Escape to bring the controls back'); }
export function setFleet(fleet: number) { set({ fleet }); globe?.setFilter(fleet); }
export function select(sel: Pick, fly = true) {
  const { world: w, riding, sel: old } = get();
  if (riding && (sel?.kind !== 'ship' || old?.kind !== 'ship' || sel.id !== old.id)) leave();
  set({ sel, detail: null, drawer: !!sel || (get().drawer && !sel && old == null) });
  globe?.select(null); globe?.selectShip(sel?.kind === 'ship' ? sel.id : -1); if (globe) globe.ctl.drift = false;
  if (sel?.kind === 'area') globe?.select(sel.area); send({ type: 'select', area: get().review == null && sel?.kind === 'area' ? sel.area : null }); if (!w || !sel || !globe) return; const d = globe.ctl.to.dist;
  if (sel.kind === 'passage') { const p = w.net.passages[sel.passage]; globe.ctl.fly({ lon: p.lon, lat: p.lat, dist: Math.min(d, 1.32) }); }
  else if (sel.kind === 'area' && fly) { const a = w.areas[sel.area]; globe.ctl.fly({ lon: a.lon, lat: Math.max(-40, Math.min(48, a.lat)), dist: 2.4 }); }
}
export const say = (toast: string) => { set({ toast }); setTimeout(() => { if (get().toast === toast) set({ toast: '' }); }, 4200); };
