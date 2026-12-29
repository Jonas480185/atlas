import type { Trial, CaseId } from '../sim/trials';
import type { Globe } from './Globe';
import type { View } from './controller';
import { BAY, bayX } from './cargo';
import { makeTrack, Vessels, type Track } from './vessels';
import type { Sailing } from './sailing';

export type Chapter = 'route' | 'ship' | 'port' | 'impact';
export const views: Record<CaseId, View> = {
  suez: { lon: 31, lat: 10, dist: 3.98, tilt: .06, heading: 0 },
  hormuz: { lon: 59.4, lat: 25.3, dist: 1.59, tilt: .36, heading: 0 },
  china: { lon: -178, lat: 35, dist: 3.9, tilt: .12, heading: 0 },
};

/** Remove the portion already sailed on day zero from the reference course. */
export function remaining(track: Track, day: number): Float32Array {
  const { xyz, cum, v } = track;
  const km = Vessels.along(v, cum[cum.length-1], day);
  let i = 1;
  while (i < cum.length && cum[i] <= km) i++;
  if (i === cum.length) return new Float32Array();
  const part = xyz.slice(3*i-3), f = (km-cum[i-1]) / (cum[i]-cum[i-1]);
  for (let k=0; k<3; k++) part[k] += (part[k+3]-part[k])*f;
  return part;
}

function board(g: Globe, run: Trial, high: boolean, inspect: boolean, held: boolean) {
  const { id, original } = run;
  g.ports.handle(-1,-2);
  const focus = inspect && id !== 'hormuz' ? bayX(BAY) : 0;
  g.ride(original.id, id === 'china' ? 16 : id === 'hormuz' ? 6 : 3,focus);
  const ride = g.ctl.ride;
  if (!ride) return;
  ride.r *= high ? 2.22 : .91;
  if (held && id === 'suez') { ride.pitch = .255; ride.yaw = -.78; }
  if (high) { ride.pitch = .63; ride.yaw = .7; }
  if (inspect) {
    ride.pitch = id === 'hormuz' ? .39 : .385;
    ride.yaw = id === 'hormuz' ? -2.54 : -2.63;
    ride.r *= id === 'hormuz' ? .64 : .49;
  }
}

/** When the user boards during playback the fleet checkpoint would
 * rewind the journey. Hold the selected quarter-day and its exact orders. */
export function boardAt(g: Globe, run: Trial, course: Sailing, day: number, high: boolean, inspect: boolean) {
  const moment = course.at(day);
  g.showDetour(null);
  g.destination(null);
  g.ships.preview([moment.track.v]);
  g.traceVoyage(day,moment.km,0);
  board(g,run,high,inspect,moment.held);
}

/** One live WebGL scene throughout. The ship view plays the remaining
 * fraction of a fleet tick slowly. No path extends through a closed gate. */
export function positionScene(g: Globe, run: Trial, chapter: Chapter, high: boolean, previous?: Trial, inspect = false, origin = false) {
  const { original, sea, id } = run, ship = sea.voyages[original.id];
  const port = origin ? original.from : original.to, ctl = g.ctl;
  g.showDetour(null);
  g.destination(null);
  ctl.spin = 0;
  ctl.drift = false;
  const ocean = chapter === 'route' || chapter === 'ship';
  if (ocean) {
    if (g.ships.tracks.length !== sea.voyages.length || g.ships.tracks[ship.id]?.v !== ship) g.ships.preview(sea.voyages);
    g.momentAt(sea.snapshot.day, chapter === 'ship' ? .019 : .013);
    g.paint('none', sea.snapshot);
    g.setEdges(sea.edge, true);
    if (chapter === 'ship') {
      board(g,run,high,inspect,ship.stop>=0);
      return;
    }
    const track = g.ships.tracks[ship.id];
    const planned = id === 'china' ? new Float32Array() : remaining(makeTrack(g.w, original), 0);
    // A ship at anchor has no confirmed onward sailing. Only the original
    // dashed plan remains, with a gap at the restricted passage.
    const alternative = previous?.sea.voyages[original.id];
    const otherTrack = alternative && alternative.stop < 0 && ship.stop >= 0
      ? makeTrack(g.w,alternative).xyz : undefined;
    g.showDetour({
      track: ship.stop < 0 ? track : { ...track, xyz: new Float32Array() },
      original: planned, alternative: otherTrack,
    }, id);
    ctl.fly(views[id], 2.55);
    return;
  }

  const angle = chapter === 'impact' ? (id === 'hormuz' ? 'tanks' : 'yard')
    : inspect ? (run.berth ? 'crane' : 'tanks') : high ? 'wide' : 'berth';
  if (chapter === 'port' && run.berth) g.ports.handle(port,0);
  const light = id === 'hormuz' ? 1 : origin ? 7 : id === 'china' ? 14 : 4;
  const view = g.portView(port, angle, chapter === 'port' && run.berth ? ship.id : -1, angle === 'crane' ? 9 : light);
  if (!view) return;
  const travel = Math.abs(view.lat - ctl.cur.lat) > 2 || Math.abs((view.lon - ctl.cur.lon) % 360) > 2;
  if (chapter === 'port' && !inspect) {
    if (!run.berth) g.ships.missingClass=original.cls;
    else if (!ctl.calm && travel) g.ships.mooring=0;
  }
  ctl.fly(view, travel ? 3.65 : 1.5);
  ctl.orbit = true;
}

/** Show the sampled ships actually in port at this moment. On arrival the
 * selected voyage takes priority. At the impact date the berth may be empty. */
export function portMoment(g: Globe, run: Trial, chapter: Chapter, day: number, previous?: Trial, compare = false, tanks = false, origin = false) {
  const impact = chapter === 'impact', o = run.days[day];
  const stop = !impact && run.berth ? run.berth : o;
  g.momentAt(stop.day);
  g.ships.preview(origin ? o.origin ?? [] : stop.docked);
  g.marks.set([]);
  g.ports.closures([]);
  if (origin) {
    g.ports.gauge(run.original.from,'yard',o.other,previous?.days[day].other,compare);
  } else if (impact || tanks) {
    g.ports.gauge(run.original.to, run.id === 'hormuz' ? 'tanks' : 'yard', o.local, previous?.days[day].local, compare);
  } else g.ports.gauge();
}
