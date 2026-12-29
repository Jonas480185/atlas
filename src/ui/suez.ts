import { findDetour } from '../globe/detour';
import { SCENARIOS } from './scenarios';
import { addEvents, arm, endStory, getGlobe, onStop, select, setFleet, useAtlas } from './store';

const get = useAtlas.getState, set = useAtlas.setState;

/** An optional close-up of the existing 90-day scenario, in the current run.
 * The event is committed only on arrival. Taking the camera back afterwards
 * releases the visual comparison but leaves the simulation alone. */
export function closeSuez() {
  const g = getGlobe(), w = get().world, scenario = SCENARIOS.find(s => s.id === 'suez')!;
  if (!g || !w || get().suez || get().review != null || get().busy) return;
  const events = scenario.events(w), passage = events[0].passage!;
  if (get().snap!.events.some(e => e.passage === passage)) return;
  endStory();
  arm(null);
  select(null);
  setFleet(-1);
  set({ drawer: false, suez: { shot: 'approach', detour: null } });

  let timer: ReturnType<typeof setTimeout> | undefined;
  let previous: typeof g.ships.tracks | null = null;
  let eventId: number | undefined;
  const stop = () => {
    unsubscribe();
    clearTimeout(timer);
    onStop(null);
    g.ctl.cancelFlight();
    g.showDetour(null);
    set({ suez: null });
  };
  const unsubscribe = useAtlas.subscribe(s => {
    if (!s.suez || s.review != null || s.tray || s.tool || s.drawer || s.bare || s.model || s.fleet >= 0 || s.status !== 'ready') {
      stop();
      return;
    }
    const closure = s.snap!.events.find(e => e.passage === passage);
    if (s.suez.shot === 'approach' && (s.busy || closure)) { stop(); return; }
    if (eventId != null) {
      const t = s.suez.detour?.track;
      if (closure?.id !== eventId || closure.severity < 0.97 || (t && g.ships.tracks[t.v.id] !== t)) stop();
    } else if (previous && closure) {
      eventId = closure.id;
      const detour = findDetour(w, previous, g.ships.tracks);
      previous = null;
      const show = () => {
        // A fast clock can finish this voyage while the camera is pulling back.
        if (detour && g.ships.tracks[detour.track.v.id] !== detour.track) { stop(); return; }
        g.showDetour(detour);
        set({ suez: { shot: 'map', detour } });
      };
      const pullBack = () => g.ctl.fly({ lon: 34, lat: 6, dist: 3.95, tilt: 0.06 }, 2.8, show);
      if (g.ctl.calm) pullBack();
      else timer = setTimeout(pullBack, 1500);
    }
  });
  onStop(stop);
  g.ctl.fly({ ...g.marks.gates[passage], dist: 1.12, tilt: 1.18, heading: -32 }, 2.15, () => {
    previous = g.ships.tracks.slice();
    set({ suez: { shot: 'gate', detour: null } });
    addEvents(events);
  });
}
