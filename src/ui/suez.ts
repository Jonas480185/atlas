import { findDetour, type Detour } from '../globe/detour';
import { SCENARIOS } from './scenarios';
import { addEvents, arm, endStory, getGlobe, leave, onStop, select, setFleet, setPlaying, skip, useAtlas } from './store';

const get = useAtlas.getState, set = useAtlas.setState;

/** An optional close-up of the existing 90-day scenario, in the current run.
 * The event is committed only on arrival. Taking the camera back afterwards
 * releases the visual comparison but leaves the simulation alone. */
export function closeSuez() {
  follow(null);
}

export function stepOff() {
  const { rideDetour } = get();
  leave();
  if (rideDetour) follow(rideDetour);
}

/** Visit the destination three weeks further into the same run. This is a
 * look at the whole economy, independent of the selected vessel's ETA. */
export function visitDestination() {
  const { suez, busy } = get(), g = getGlobe();
  if (!g || busy || suez?.shot !== 'map' || !suez.detour) return;
  const { to: port, t0: since } = suez.detour.track.v, view = g.destination(port);
  if (!view) return;
  g.showDetour(null);
  set({ marketDay: null, suez: { shot: 'arrival', port, since, detour: null } });
  setPlaying(false);
  skip(21);
  g.ctl.fly(view, 3.8, () => {
    if (get().suez?.shot === 'arrival') set({ suez: { shot: 'impact', port, since, detour: null } });
  });
}

function follow(returning: Detour | null) {
  const g = getGlobe(), w = get().world, scenario = SCENARIOS.find(s => s.id === 'suez')!;
  if (!g || !w || get().suez || get().review != null || get().busy) return;
  const events = scenario.events(w), passage = events[0].passage!;
  const active = get().snap!.events.find(e => e.passage === passage);
  if (returning) {
    if (!active || active.severity < .97 || g.ships.tracks[returning.track.v.id] !== returning.track) return;
  } else if (active) return;
  endStory();
  arm(null);
  select(null);
  setFleet(-1);
  set({ drawer: false, suez: { shot: returning ? 'gate' : 'approach', detour: null } });

  let timer: ReturnType<typeof setTimeout> | undefined;
  let previous: typeof g.ships.tracks | null = null;
  let eventId = active?.id;
  const stop = () => {
    unsubscribe();
    clearTimeout(timer);
    onStop(null);
    g.ctl.cancelFlight();
    g.showDetour(null);
    g.destination(null);
    set({ suez: null });
  };
  const compare = (detour: Detour | null) => {
    g.ctl.fly({ lon: 34, lat: 6, dist: 3.95, tilt: .06 }, 2.8, () => {
      // A fast clock can finish this voyage while the camera is pulling back.
      if (detour && g.ships.tracks[detour.track.v.id] !== detour.track) { stop(); return; }
      g.showDetour(detour);
      set({ suez: { shot: 'map', detour } });
    });
  };
  const unsubscribe = useAtlas.subscribe(s => {
    if (!s.suez || s.review != null || s.tray || s.tool || s.drawer || s.bare || s.model || s.fleet >= 0 || s.status !== 'ready') {
      stop();
      return;
    }
    // At the port the visit can outlast the closure or the individual voyage.
    if (s.suez.shot === 'arrival' || s.suez.shot === 'impact') return;
    const closure = s.snap!.events.find(e => e.passage === passage);
    if (s.suez.shot === 'approach' && (s.busy || closure)) { stop(); return; }
    if (eventId != null) {
      const t = s.suez.detour?.track;
      if (closure?.id !== eventId || closure.severity < 0.97 || (t && g.ships.tracks[t.v.id] !== t)) stop();
    } else if (previous && closure) {
      eventId = closure.id;
      const detour = findDetour(w, previous, g.ships.tracks);
      previous = null;
      const pullBack = () => compare(detour);
      if (g.ctl.calm) pullBack();
      else timer = setTimeout(pullBack, 1500);
    }
  });
  onStop(stop);
  if (returning) return compare(returning);
  g.ctl.fly({ ...g.marks.gates[passage], dist: 1.12, tilt: 1.18, heading: -32 }, 2.15, () => {
    previous = g.ships.tracks.slice();
    set({ suez: { shot: 'gate', detour: null } });
    addEvents(events);
  });
}
