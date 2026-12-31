import { create } from 'zustand';
import { fetchWorld, type World } from '../sim/data';
import type { AreaDetail, Lane, NewsItem, Snapshot } from '../sim/engine';
import { nextExpiry, type NewEvent } from '../sim/events';
import type { MarketKey, MarketValues } from '../sim/markets';
import type { FromWorker, ToWorker } from '../sim/worker';
import { extremes, indicators, milestones } from './impact';
import { intervention, TOOLS, type Place, type Settings } from './interventions';
import type { Globe, Layer, Pick, Tool } from '../globe/Globe';
import type { Detour } from '../globe/detour';
import { sampleCadence } from '../globe/frame-budget';
import { observedName } from './terminal';
import { altitude, setSound, strike } from './sound';

export interface Sample extends MarketValues { day: number; scheduledEnd?: number; equity: number; gdp: number; cpi: number; arrivals: number; energy: number; box: number; tanker: number; bulk: number; waiting: number; rerouted: number }
export type Indicator = MarketKey | 'equity' | 'box' | 'cpi' | 'arrivals' | 'energy' | 'gdp' | 'rerouted';
export type Overlay = 'market' | 'log' | 'layers';
export interface Mark { id: number; label: string; start: number; end: number | null }
export interface State {
  destinations: import('../sim/destinations').Catchment[];
  rideDetour: Detour | null;
  scene: import('./focus').Scene | null;
  status: 'loading' | 'ready' | 'error'; step: string; error: string; world: World | null; snap: Snapshot | null; lanes: Lane[]; news: NewsItem[]; history: Sample[]; marks: Mark[];
  speed: number; playing: boolean; layer: Layer; fleet: number; sel: Pick; detail: AreaDetail | null; pass0: Float32Array; perMarker: number; span: number; model: boolean; toast: string; busy: boolean;
  marketSource: 'auto' | 'traffic' | 'scenario';
  cartography: 'atlas' | 'satellite';
  observed: string; comparison: string;
  indicator: Indicator; marketDay: number | null; overlay: Overlay | null; settings: Settings;
  /** armed event tool, and the first country of a tariff */ tool: Tool | null; first: Place | null; tray: boolean; drawer: boolean; review: number | null; caption: { text: string; i: number; n: number } | null; riding: boolean; intro: boolean; bare: boolean; sound: boolean; clouds: boolean; sun: number;
}
export const SPEEDS = [0.25, 1, 3, 8];
const blank = { observed: 'Suez Canal', comparison: 'Cape of Good Hope', marketSource: 'auto' as const, overlay: null, marketDay: null, review: null, news: [], history: [], marks: [], detail: null, toast: '', scene: null, rideDetour: null };
export const useAtlas = create<State>(() => ({ destinations: [], cartography: 'atlas', status: 'loading', step: 'Loading the chart', error: '', world: null, snap: null, lanes: [], speed: 1, playing: true, layer: 'output', fleet: -1, sel: null, pass0: new Float32Array(17), perMarker: 1, span: 0.005, model: false, busy: false, tool: null, first: null, indicator: 'us500', settings: { severity: 1, duration: 60 }, tray: false, drawer: false, caption: null, riding: false, intro: false, bare: false, sound: false, clouds: true, sun: 0.5, ...blank }));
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
  if (!rate && globe && s.review == null) globe.clock(globe.day, 0);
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
function change(m: Exclude<ToWorker, { type: 'init' | 'speed' | 'select' }>) {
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

export function sample(s: Snapshot): Sample {
  const end = nextExpiry(s.events, s.day);
  return {
    day: s.day, scheduledEnd: Number.isFinite(end) ? end : undefined,
    ...s.markets, equity: s.world.equity, gdp: s.world.gdp, cpi: s.world.cpi, arrivals: s.world.arrivals,
    energy: s.price[1], box: s.rate[0], tanker: s.rate[1], bulk: s.rate[3],
    waiting: s.waiting, rerouted: s.rerouted,
  };
}
/** Events come and go; the timeline keeps what happened. */
export function mergeMarks(old: Mark[], s: Snapshot): Mark[] {
  const live = new Map(s.events.map((e) => [e.id, e])), out = old.map((m) => { const e = live.get(m.id); live.delete(m.id); return e ? { ...m, label: e.label, end: null } : m.end == null ? { ...m, end: s.day } : m; });
  for (const e of live.values()) out.push({ id: e.id, label: e.label, start: e.start, end: null }); return out;
}
/** Keeps the whole run but thins old samples so charts stay cheap. */
export function pushSample(h: Sample[], x: Sample, pinnedDay: number | null = null): Sample[] {
  const last = h[h.length - 1];
  if (last && x.day - last.day < 1e-6) return [...h.slice(0, -1), x];
  const next = [...h, x];
  if (next.length <= 900) return next;
  // Thinning must not erase a record or change the day a threshold was crossed.
  const keep = new Set(milestones(next).map(n => n.day));
  if (pinnedDay != null) keep.add(pinnedDay);
  for (const key of indicators) {
    const { high, low } = extremes(next, key);
    keep.add(high.day);
    keep.add(low.day);
  }
  return next.filter((p, i) => i > 450 || i % 2 === 0 || keep.has(p.day));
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

type OnClosure = (event: NewEvent) => boolean;
let focusClosure: OnClosure | undefined;
export async function boot(canvas: HTMLCanvasElement, labels: HTMLElement, focus: OnClosure) {
  focusClosure = focus;
  document.addEventListener('visibilitychange', visibility);
  visibility();
  const base = new URL(import.meta.env.BASE_URL, document.baseURI).href, q = new URLSearchParams(location.search), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = Math.min(innerWidth, innerHeight) < 600 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 4, low = q.get('q') === 'low' || (small && q.get('q') !== 'high');
  try {
    // Measure while the world and renderer load, before creating any 3D frames.
    const finishCadence = sampleCadence();
    const ships = low ? 2200 : 4200; worker = new Worker(new URL('../sim/worker.ts', import.meta.url), { type: 'module' });
    worker.onerror = (e) => set({ status: 'error', error: e.message || 'The simulation stopped' }); worker.onmessage = (e: MessageEvent<FromWorker>) => receive(e.data); send({ type: 'init', base, ships });
    const [world, { Globe }] = await Promise.all([fetchWorld(base), import('../globe/Globe')]); if (get().status === 'error') return; set({ world, step: 'Drawing coasts and depths' });
    globe = new Globe(canvas, labels, world, ships, calm, !low); globe.onPick = (p) => { if (get().tool || dropped) { dropped = false; return; } select(p, false); }; const g0 = globe, tap = g0.ctl.onTap; g0.ctl.onTap = (x, y) => (get().tool ? dropAt(x, y) : tap(x, y)); g0.ctl.onTouch = () => stopStory?.(); setInterval(() => altitude(g0.stats().alt), 250); await globe.load(base); globe.start(finishCadence()); if (calm) globe.ctl.fly(HOME, 0);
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
  set({ status: 'ready', span, snap: m.snapshot, lanes: m.lanes, pass0: m.pass0, destinations: m.destinations, perMarker: m.perMarker, ...blank, history: [sample(m.snapshot)], busy: pending > 0 });
  syncSpeed();
  if (firstVisit && !globe.ctl.calm) opening();
}
const HOME = { lon: 52, lat: 14, dist: 4.5, tilt: 0 };
/** Opening shot: from the night side out to the whole globe while the sun comes up. Any input ends it. */
function opening() {
  const g = globe!, t0 = viewTime(), quiet = () => { removeEventListener('pointerdown', stop, true); removeEventListener('keydown', stop, true); removeEventListener('wheel', stop, true); clearInterval(timer); g.sun = get().sun; set({ intro: false }); setTimeout(() => { g.ctl.drift = !get().sel && !get().caption && !get().scene && g.ctl.idle > 3; }, 3000); };
  const stop = (e: Event) => { if (e.type === 'pointerdown') e.stopPropagation(); quiet(); g.ctl.fly(HOME, 1.4); }, timer = setInterval(() => { const t = (viewTime() - t0) / 2800; if (t >= 1) return quiet(); g.sun = 0.13 + (get().sun - 0.13) * Math.max(0, Math.min(1, (t - 0.12) / 0.6)) ** 1.6; }, 40);
  g.sun = 0.13; Object.assign(g.ctl.cur, { lon: 113, lat: 14, dist: 1.42, tilt: 0.98, heading: 24 }); g.ctl.fly(HOME, 2.7); set({ intro: true }); addEventListener('pointerdown', stop, true); addEventListener('keydown', stop, true); addEventListener('wheel', stop, { capture: true, passive: true });
}
function receive(m: FromWorker) {
  switch (m.type) {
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
        globe?.setEdges(m.edge);
        set({ lanes: m.lanes });
      }
      break;
    }
    case 'tick': {
      const snap = m.snapshot, s = get();
      if (snaps.length && snaps[snaps.length - 1].day > snap.day - 1e-6) snaps.pop();
      snaps.push(snap);
      if (snaps.length > 1500) {
        const plotted = new Set(s.history.map(p => p.day));
        for (const n of s.news) plotted.add(n.day);
        snaps = snaps.filter((p, i) => i > 700 || i % 2 === 0 || plotted.has(p.day));
      }
      // A worker message already in flight can arrive after the timeline
      // has been scrubbed. Retain the data without moving the view forward.
      const current = s.review == null;
      if (current) for (const n of m.news) if (n.text.startsWith('Ended')) strike(true);
      const history = pushSample(s.history, sample(snap), s.marketDay), marks = mergeMarks(s.marks, snap);
      // Each local threshold can fire only once. Keep the start of the
      // intervention even during a wave of country reports.
      const news = m.news.length ? [...m.news.reverse(), ...s.news] : s.news;
      set({ history, marks, news, ...(current && { snap, span: globe?.paint(s.layer, snap) ?? s.span }) });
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
export function setPlaying(playing: boolean) { if (playing && get().review != null) live(); set({ playing }); syncSpeed(); }
export function setSpeed(speed: number) { if (get().review != null) live(); set({ speed, playing: true }); syncSpeed(); }
/** Looks at an earlier day. The simulation waits; ships, colours and figures are the recorded ones. */
export function lookBack(day: number) {
  const last = snaps[snaps.length - 1];
  if (!last || !globe || get().busy) return;
  if (get().marketSource === 'traffic') set({ marketSource: 'scenario' });
  // Scrubbing the main timeline takes precedence over a pinned chart.
  if (get().marketDay != null) set({ marketDay: null });
  if (day >= last.day - 1e-6) { if (get().review != null) live(); return; }
  if (get().playing) setPlaying(false);
  if (get().tool || get().tray) arm(null);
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
export function addEvents(events: NewEvent[], focus = true) {
  const branching = get().review != null;
  if (branching) branch();
  set({ marketSource: 'scenario' });
  const w = get().world!;
  // Capture ship plans before the worker replaces them. A branch still has
  // the old run's tracks until its acknowledgement, so never compare those.
  const site = events.find(x => x.passage != null) ?? events.find(x => x.gateway != null || x.kind === 'blockade');
  const guided = !!(site && focus && !branching && !get().caption && !get().busy && focusClosure?.(site));
  events.forEach((x, i) => {
    const p = place(x, w);
    if (p) setTimeout(() => globe?.shock(p.lon, p.lat), i * 350);
  });
  strike();
  change({ type: 'add', events });
  if (!get().playing) setPlaying(true);
  return guided;
}
export const editEvent = (id: number, p: { severity?: number; duration?: number | null }) => { if (get().review != null) return; change({ type: 'edit', id, ...p }); };
export const removeEvent = (id: number) => { if (get().review != null) return; change({ type: 'remove', id }); };
export const skip = (days: number) => {
  if (get().review != null) return;
  if (get().scene && get().scene?.shot !== 'arrival') {
    endStory();
    globe?.ctl.fly(HOME, 1.5);
  }
  change({ type: 'skip', days });
};
export const reset = () => {
  if (get().scene) endStory();
  if (get().riding) leave();
  select(null);
  arm(null);
  set({ drawer: false, overlay: null });
  change({ type: 'reset' });
};
export function setCartography(mode: State['cartography']) {
  globe?.setCartography(mode);
  set({ cartography: mode });
}
export function setLayer(layer: Layer) { set({ layer }); const s = get().snap; if (s && globe) set({ span: globe.paint(layer, s) }); }
export function arm(tool: Tool | null) {
  const definition = TOOLS.find(t => t.id === tool);
  if (tool) {
    if (get().riding) leave();
    if (get().sel) select(null);
    if (globe) globe.ctl.drift = false;
  }
  set({
    tool, first: null, tray: false, overlay: null, marketDay: null,
    ...(definition && { drawer: false, settings: { duration: definition.duration, severity: definition.severity } }),
  });
  globe?.aim(null, !!tool);
}

/** Market detail and the log can be read without abandoning a voyage. */
export function showOverlay(overlay: Overlay | null) {
  if (get().tool) arm(null);
  if (overlay === 'market' && get().drawer) {
    select(null);
    set({ drawer: false });
  }
  set({ overlay, tray: false, ...(overlay !== 'market' && { marketDay: null }) });
}

export function observePassage(observed: string) {
  const { comparison, observed: previous } = get();
  set({ observed, comparison: comparison === observed ? previous : comparison });
}

export function openTraffic() {
  showOverlay('market');
  set({ marketSource: 'traffic', marketDay: null });
}

export function openWorld() {
  arm(null);
  select(null);
  set({ drawer: true });
}

export function applyTarget(target: Place, fly = false): boolean {
  const { tool, first, settings, world } = get();
  if (!tool || !world || TOOLS.find(t => t.id === tool)?.target !== target.kind) return false;
  if (tool === 'tariff' && !first) {
    set({ first: target });
    return true;
  }
  const action = intervention(tool, target, first, settings);
  if (!action) { say('Choose a different trading partner'); return false; }
  arm(null);
  const guided = addEvents([action]);
  if (fly && !guided) {
    const point = target.kind === 'area' ? world.areas[target.i] : target.kind === 'port'
      ? world.gateways[target.i] : world.net.passages[target.i];
    globe?.ctl.fly({ lon: point.lon, lat: point.lat, dist: target.kind === 'port' ? 1.32 : 2.45 });
  }
  return true;
}

/** the click that ends a drop must not also select what lies under it; the next press clears this */
let dropped = false; if (typeof window !== 'undefined') addEventListener('pointerdown', () => { dropped = false; }, true);
/** uses the armed tool at a point of the screen; returns whether it hit something */
export function dropAt(x: number, y: number): boolean {
  const { tool, world: w } = get(); if (!tool || !w || !globe) return false; const t = globe.hit(tool, x, y); if (!t) { say(tool === 'passage' ? 'No strait there. Aim for a named passage.' : tool === 'port' ? 'No port there. Zoom in and aim for one.' : 'That is not a country Atlas models on its own.'); return false; }
  dropped = applyTarget(t);
  return dropped;
}
let before = 1;
export function ride(id: number, rideDetour: Detour | null = null) {
  if (!globe?.ships.tracks[id]?.v.nodes.length || get().review != null) return;
  if (get().scene) endStory();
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
  { name: 'Global overview', go: () => { look.sun(.5); globe?.ctl.fly(HOME, 1.5); } },
  { name: 'Port of Rotterdam', go: () => visit('Rotterdam', 0.6) }, { name: 'Singapore at dusk', go: () => visit('Singapore', 0.64) }, { name: 'New York by night', go: () => visit('New York', 0.08) },
  { name: 'Northern lights', go: () => { look.sun(0.1); globe?.ctl.fly({ lon: -60, lat: 48, dist: 1.75, tilt: 0.85 }, 3); } }, { name: 'Himalaya', go: () => { look.sun(0.42); globe?.ctl.fly({ lon: 85, lat: 27.3, dist: 1.05, tilt: 1.14, heading: 8 }, 3); } },
  { name: 'On board a ship', go: () => { const g = globe; if (!g) return; look.sun(0.5); const i = g.ships.tracks.findIndex((t) => t && t.v.cls === 0 && t.v.laden && t.v.stop < 0 && t.cum[t.cum.length - 1] - (g.day - t.v.t0) * t.v.speed > 6000 && g.day > t.v.t0); if (i >= 0) ride(i); } }];
function visit(name: string, sun: number) { const w = get().world, i = w ? w.gateways.findIndex((p) => p.name.startsWith(name)) : -1; if (i < 0 || !globe) return; look.sun(sun); select(null); globe.ctl.fly(globe.ports.view(i), 3.4); }
export function bare(on: boolean) {
  arm(null);
  set({ bare: on, toast: '' });
  if (on) say('Press H or Escape to bring the controls back');
}
export function setFleet(fleet: number) { set({ fleet }); globe?.setFilter(fleet); }
export function select(sel: Pick, fly = true) {
  const { world: w, riding, sel: old } = get();
  if (riding && (sel?.kind !== 'ship' || old?.kind !== 'ship' || sel.id !== old.id)) leave();
  if (sel?.kind === 'passage' && w) {
    // Update the linked archive selection without changing market tabs.
    const name = observedName(w.net.passages[sel.passage]);
    if (name && w.portwatch[name] && get().observed !== name) observePassage(name);
  }
  set({ sel, overlay: null, marketDay: null, tray: false, detail: null, drawer: !!sel || (get().drawer && !sel && old == null) });
  globe?.select(null); globe?.selectShip(sel?.kind === 'ship' ? sel.id : -1); if (globe) globe.ctl.drift = false;
  if (sel?.kind === 'area') globe?.select(sel.area); send({ type: 'select', area: get().review == null && sel?.kind === 'area' ? sel.area : null }); if (!w || !sel || !globe) return; const d = globe.ctl.to.dist;
  if (sel.kind === 'passage') { const p = w.net.passages[sel.passage]; globe.ctl.fly({ lon: p.lon, lat: p.lat, dist: Math.min(d, 1.32) }); }
  else if (sel.kind === 'port') globe.ctl.fly(globe.ports.view(sel.port), 3.2); else if (sel.kind === 'area' && fly) { const a = w.areas[sel.area]; globe.ctl.fly({ lon: a.lon, lat: Math.max(-40, Math.min(48, a.lat)), dist: 2.4 }); }
}
export const say = (toast: string) => { set({ toast }); setTimeout(() => { if (get().toast === toast) set({ toast: '' }); }, 4200); };
