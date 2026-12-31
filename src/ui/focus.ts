import { findDetour, fitDetour, type Detour } from '../globe/detour';
import type { NewEvent, SimEvent } from '../sim/events';
import { closePassage } from './scenarios';
import { addEvents, arm, endStory, getGlobe, leave, onStop, select, setFleet, setPlaying, SIGHTS, skip, useAtlas } from './store';

type Shot = 'approach' | 'gate' | 'pullback' | 'map' | 'arrival' | 'impact';
export interface Scene {
  shot: Shot;
  event: NewEvent;
  id?: number;
  detour: Detour | null;
  port?: number;
  since?: number;
  move: (shot: 'gate' | 'map') => void;
}

const get = useAtlas.getState, set = useAtlas.setState;
// IDs repeat after reset. Track identity also has to match the current run.
const comparisons = new Map<number, { severity: number; detour: Detour }>();

export function closeSuez() {
  launchClosure('suez', 90);
}

/** Only an explicit preview waits for the camera before committing a closure.
 * Actions from the tools, inspector and command bar always take effect now. */
export function launchClosure(passage: string, days: number) {
  const { world, busy, review, snap } = get();
  if (!world || busy || review != null) return;
  const event = closePassage(world, passage, 1, days);
  if (!snap?.events.some(e => e.passage === event.passage)) begin(event, 'preview');
}

export function focusClosure(event: NewEvent) { return begin(event, 'immediate'); }

export function revisit(event: SimEvent) {
  if (get().review != null || get().busy) return;
  const entry = comparisons.get(event.id);
  const same = entry && entry.severity === event.severity && entry.detour.passage === event.passage &&
    getGlobe()?.ships.tracks[entry.detour.track.v.id] === entry.detour.track;
  begin(event, 'revisit', event.id, same ? entry.detour : undefined);
}

export function stepOff() {
  const { rideDetour, snap } = get();
  leave();
  if (!rideDetour) return;
  const event = snap?.events.find(e => e.passage === rideDetour.passage);
  if (event && getGlobe()?.ships.tracks[rideDetour.track.v.id] === rideDetour.track) {
    begin(event, 'revisit', event.id, rideDetour);
  }
}

export function overview() {
  endStory();
  SIGHTS[0].go();
  document.querySelector('canvas')?.focus({ preventScroll: true });
}

/** A 21-day model horizon, independent of the ship's ETA. */
export function visitDestination() {
  const { scene, busy } = get(), g = getGlobe();
  if (!g || busy || scene?.shot !== 'map' || !scene.detour) return;
  const { to: port, t0: since } = scene.detour.track.v, view = g.destination(port);
  if (!view) return;
  g.showDetour(null);
  const arrival = { ...scene, port, since, detour: null };
  set({ marketDay: null, scene: { ...arrival, shot: 'arrival' } });
  setPlaying(false);
  skip(21);
  g.ctl.fly(view, 3.8, () => {
    if (get().scene?.shot === 'arrival') set({ scene: { ...arrival, shot: 'impact' } });
  });
}

function begin(event: NewEvent, mode: 'immediate' | 'preview' | 'revisit', id?: number, returning?: Detour) {
  const g = getGlobe(), w = get().world;
  if (!g || !w || !get().snap || get().review != null || get().busy || get().bare || get().model) return false;
  const { passage, area, gateway } = event;
  const place = passage != null ? g.marks.gates[passage] : gateway != null ? w.gateways[gateway]
    : area != null ? w.areas[area] : null;
  if (!place) return false;
  // A blockade is national. The port is a view into the affected economy.
  const port = gateway ?? (area == null ? undefined : w.gateways.reduce<number | undefined>((top, p, i) =>
    p.area === area && (top == null || p.calls > w.gateways[top].calls) ? i : top, undefined));
  endStory();
  arm(null);
  select(null);
  setFleet(-1);
  const region = { lon: place.lon, lat: place.lat, dist: area != null ? 2.45 : 1.86, tilt: .4 };
  const existing = new Set(get().snap!.events.map(e => e.id));
  let previous = mode === 'immediate' && passage != null ? g.ships.tracks.slice() : null;
  let active = true;
  // At high playback rates a short closure or the voyage itself could end
  // before the route is visible. Hold only while framing that comparison.
  let resume = false;
  const release = () => {
    if (!resume) return;
    resume = false;
    if (get().review == null && !get().busy) setPlaying(true);
  };
  const publish = (shot: Shot, detour = get().scene?.detour ?? null) => {
    if (active) set({ scene: { event, shot, port, detour, id, move } });
  };
  const stop = () => {
    active = false;
    unsubscribe();
    onStop(null);
    g.ctl.cancelFlight();
    g.showDetour(null);
    g.destination(null);
    set({ scene: null });
    release();
  };
  function move(shot: 'gate' | 'map') {
    if (!active || !g) return;
    if (shot === 'gate') {
      g.showDetour(null);
      if (passage != null) g.passageLight(passage);
      const view = passage != null ? g.marks.closeup(passage) : port != null ? g.destination(port) : null;
      publish('gate');
      release();
      g.ctl.fly(view ?? region, 2.6, release);
      return;
    }
    const detour = get().scene?.detour;
    publish('pullback');
    g.destination(null);
    const aspect = Math.max(.3, (innerWidth - (innerWidth >= 860 ? 510 : 0)) / Math.max(240, innerHeight - 190));
    g.ctl.fly(detour ? fitDetour(detour, aspect) : region, 2.6, () => {
      if (!active) return;
      const comparison = get().scene?.detour;
      g.showDetour(comparison ?? null);
      publish('map');
      release();
    });
  }
  const unsubscribe = useAtlas.subscribe(s => {
    const scene = s.scene;
    if (s.playing || s.review != null) resume = false;
    if (!scene || s.review != null || s.tray || s.tool || s.drawer || s.bare || s.model || s.fleet >= 0 || s.status !== 'ready') {
      stop();
      return;
    }
    if (scene.shot === 'arrival' || scene.shot === 'impact') return;
    if (scene.shot === 'approach') {
      if (s.busy || s.overlay) stop();
      return;
    }
    if (id == null) {
      const match = s.snap!.events.find(e => !existing.has(e.id) && e.kind === event.kind &&
        e.passage === passage && e.gateway === gateway && e.area === area);
      if (!match) return;
      id = match.id;
      const detour = previous && passage != null ? findDetour(w, previous, g.ships.tracks, passage) : null;
      previous = null;
      if (detour) {
        // Keep only comparisons whose ship is still on this plan.
        for (const [key, entry] of comparisons) {
          const t = entry.detour.track;
          if (!s.snap!.events.some(e => e.id === key) || g.ships.tracks[t.v.id] !== t) comparisons.delete(key);
        }
        comparisons.set(id, { detour, severity: event.severity });
      }
      publish(scene.shot, detour);
      const remaining = Math.min(event.duration ?? Infinity, detour ? detour.track.v.eta - s.snap!.day : Infinity);
      if (!g.ctl.calm && s.playing && remaining < s.speed * (detour ? 12 : 4)) {
        resume = true;
        setPlaying(false);
      }
      if (g.ctl.calm && detour) move('map');
      return;
    }
    const live = s.snap!.events.find(e => e.id === id);
    if (!live || live.severity !== event.severity) { stop(); return; }
    const t = scene.detour?.track;
    if (t && g.ships.tracks[t.v.id] !== t) {
      g.showDetour(null);
      publish(scene.shot, null);
    }
  });
  set({ drawer: false, scene: { event, shot: mode === 'preview' ? 'approach' : 'gate', port, detour: returning ?? null, id, move } });
  onStop(stop);
  if (returning) {
    if (get().playing && !g.ctl.calm && returning.track.v.eta - get().snap!.day < get().speed * 4) {
      resume = true;
      setPlaying(false);
    }
    move('map');
  } else if (passage == null) move(port == null ? 'map' : 'gate');
  else {
    g.passageLight(passage);
    const close = g.marks.closeup(passage);
    const sweep = { ...close, dist: 1 + (close.dist - 1) * 1.28, heading: close.heading - 17, tilt: close.tilt - .12 };
    g.ctl.fly(g.ctl.calm ? close : sweep, 2.45, () => {
      if (mode === 'preview') {
        previous = g.ships.tracks.slice();
        publish('gate');
        addEvents([event], false);
      }
      if (!g.ctl.calm) g.ctl.fly(close, 3.25, () => {
        if (get().scene?.detour && !get().overlay) move('map');
        else release();
      });
    });
  }
  return true;
}
