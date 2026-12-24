import { create } from 'zustand';
import { fetchWorld, type World } from '../sim/data';
import type { AreaDetail, Lane, NewsItem, Snapshot } from '../sim/engine';
import type { NewEvent } from '../sim/events';
import type { FromWorker, ToWorker } from '../sim/worker';
import type { Globe, Layer, Pick } from '../globe/Globe';

export interface Sample { day: number; gdp: number; cpi: number; trade: number; energy: number; box: number; tanker: number; bulk: number; waiting: number; rerouted: number }
export interface Mark { id: number; label: string; start: number; end: number | null }
export interface State {
  status: 'loading' | 'ready' | 'error'; step: string; error: string; world: World | null; snap: Snapshot | null; lanes: Lane[]; news: NewsItem[]; history: Sample[]; marks: Mark[];
  speed: number; playing: boolean; layer: Layer; fleet: number; sel: Pick; detail: AreaDetail | null; pass0: Float32Array; perMarker: number; span: number; model: boolean; toast: string; busy: boolean;
}
export const SPEEDS = [0.25, 1, 3, 8];
const blank = { news: [], history: [], marks: [], detail: null, toast: '' };
export const useAtlas = create<State>(() => ({ status: 'loading', step: 'Loading the chart', error: '', world: null, snap: null, lanes: [], speed: 1, playing: true, layer: 'output', fleet: -1, sel: null, pass0: new Float32Array(17), perMarker: 1, span: 0.005, model: false, busy: false, ...blank }));
const set = useAtlas.setState, get = useAtlas.getState;
let worker: Worker | null = null; let globe: Globe | null = null;
const send = (m: ToWorker) => worker?.postMessage(m);
export const getGlobe = () => globe;

function sample(s: Snapshot): Sample { return { day: s.day, gdp: s.world.gdp, cpi: s.world.cpi, trade: s.world.trade, energy: s.price[1], box: s.rate[0], tanker: s.rate[1], bulk: s.rate[3], waiting: s.waiting, rerouted: s.rerouted }; }
/** Events come and go; the timeline keeps what happened. */
export function mergeMarks(old: Mark[], s: Snapshot): Mark[] {
  const live = new Map(s.events.map((e) => [e.id, e])), out = old.map((m) => { const e = live.get(m.id); live.delete(m.id); return e ? { ...m, label: e.label, end: null } : m.end == null ? { ...m, end: s.day } : m; });
  for (const e of live.values()) out.push({ id: e.id, label: e.label, start: e.start, end: null }); return out;
}
/** Keeps the whole run but thins old samples so charts stay cheap. */
export function pushSample(h: Sample[], x: Sample): Sample[] {
  const l = h[h.length - 1]; if (l && x.day - l.day < 0.5) return [...h.slice(0, -1), x]; const n = [...h, x]; return n.length > 900 ? n.filter((_, i) => i > 450 || i % 2 === 0) : n;
}

export async function boot(canvas: HTMLCanvasElement, labels: HTMLElement) {
  const base = new URL(import.meta.env.BASE_URL, document.baseURI).href, q = new URLSearchParams(location.search), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = Math.min(innerWidth, innerHeight) < 600 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 4, low = q.get('q') === 'low' || (small && q.get('q') !== 'high');
  try {
    const ships = low ? 2200 : 4200; worker = new Worker(new URL('../sim/worker.ts', import.meta.url), { type: 'module' });
    worker.onerror = (e) => set({ status: 'error', error: e.message || 'The simulation stopped' }); worker.onmessage = (e: MessageEvent<FromWorker>) => receive(e.data); send({ type: 'init', base, ships });
    const [world, { Globe }] = await Promise.all([fetchWorld(base), import('../globe/Globe')]); if (get().status === 'error') return; set({ world, step: 'Drawing coasts and depths' });
    globe = new Globe(canvas, labels, world, ships, calm); globe.onPick = (p) => select(p, false); await globe.load(base, !low); globe.start(); globe.ctl.fly({ lon: 52, lat: 16, dist: 4.15 }, 3.2); if (!calm) setTimeout(() => { if (globe) globe.ctl.drift = !get().sel && globe.ctl.idle > 3; }, 3600);
    set({ step: 'Balancing the world economy' }); globeReady = true; tryStart();
  } catch (e) { const m = e instanceof Error ? e.message : String(e); set({ status: 'error', error: /webgl/i.test(m) ? 'This browser could not start WebGL 2, which the globe needs. Turn on hardware acceleration or try another browser.' : m }); }
}
let globeReady = false, first: Extract<FromWorker, { type: 'ready' }> | null = null;
function tryStart() {
  if (!globeReady || !first || !globe) return; const m = first; first = null;
  globe.setBase(m.edge0); globe.setEdges(m.edge, true); globe.ships.tracks = []; globe.setVoyages(m.voyages); globe.day = 0; globe.clock(m.snapshot.day, 0); const span = globe.paint(get().layer, m.snapshot);
  set({ status: 'ready', span, snap: m.snapshot, lanes: m.lanes, pass0: m.pass0, perMarker: m.perMarker, ...blank, history: [sample(m.snapshot)], busy: false }); send({ type: 'speed', daysPerSecond: get().playing ? get().speed : 0 });
}
function receive(m: FromWorker) {
  switch (m.type) {
    case 'ready': first = m; tryStart(); break;
    case 'clock': globe?.clock(m.day, get().playing ? m.rate : 0); break;
    case 'voyages': globe?.setVoyages(m.voyages); break;
    case 'network': globe?.setEdges(m.edge); set({ lanes: m.lanes }); break;
    case 'tick': { const s = get(), span = globe?.paint(s.layer, m.snapshot) ?? s.span; set({ span, snap: m.snapshot, history: pushSample(s.history, sample(m.snapshot)), marks: mergeMarks(s.marks, m.snapshot), news: m.news.length ? [...m.news.reverse(), ...s.news].slice(0, 120) : s.news, busy: false }); break; }
    case 'detail': { const s = get().sel; if (s?.kind === 'area' && s.area === m.detail.area) { set({ detail: m.detail }); globe?.select(m.detail.area, m.detail); } break; }
    case 'error': set({ status: 'error', error: m.message });
  }
}
// --- actions
export function setPlaying(playing: boolean) { set({ playing }); send({ type: 'speed', daysPerSecond: playing ? get().speed : 0 }); if (!playing && globe) globe.clock(globe.day, 0); }
export function setSpeed(speed: number) { set({ speed, playing: true }); send({ type: 'speed', daysPerSecond: speed }); }
export function addEvents(e: NewEvent[]) { set({ busy: true }); send({ type: 'add', events: e }); if (!get().playing) setPlaying(true); }
export const editEvent = (id: number, p: { severity?: number; duration?: number | null }) => { set({ busy: true }); send({ type: 'edit', id, ...p }); };
export const removeEvent = (id: number) => { set({ busy: true }); send({ type: 'remove', id }); };
export const skip = (days: number) => { set({ busy: true }); send({ type: 'skip', days }); };
export const reset = () => { set({ busy: true }); send({ type: 'reset' }); };
export function setLayer(layer: Layer) { set({ layer }); const s = get().snap; if (s && globe) set({ span: globe.paint(layer, s) }); }
export function setFleet(fleet: number) { set({ fleet }); globe?.setFilter(fleet); }
export function select(sel: Pick, fly = true) {
  const w = get().world; set({ sel, detail: null }); globe?.select(null); globe?.selectShip(sel?.kind === 'ship' ? sel.id : -1); if (globe) globe.ctl.drift = false;
  if (sel?.kind === 'area') globe?.select(sel.area); send({ type: 'select', area: sel?.kind === 'area' ? sel.area : null }); if (!w || !sel || !globe) return; const d = globe.ctl.to.dist;
  if (sel.kind === 'passage') { const p = w.net.passages[sel.passage]; globe.ctl.fly({ lon: p.lon, lat: p.lat, dist: Math.min(d, 1.9) }); }
  else if (sel.kind === 'port') { const g = w.gateways[sel.port]; globe.ctl.fly({ lon: g.lon, lat: g.lat, dist: Math.min(d, 1.5) }); } else if (sel.kind === 'area' && fly) { const a = w.areas[sel.area]; globe.ctl.fly({ lon: a.lon, lat: Math.max(-40, Math.min(48, a.lat)), dist: 2.4 }); }
}
export const say = (toast: string) => { set({ toast }); setTimeout(() => { if (get().toast === toast) set({ toast: '' }); }, 4200); };
