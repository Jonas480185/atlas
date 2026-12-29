import type { World } from '../sim/data';
import { HORIZON, type Trial } from '../sim/trials';
import { makeTrack, Vessels, type Track } from './vessels';

export const plannedCall = (run: Trial) => Math.ceil(run.original.eta * 4) / 4;

function along(t: Track, day: number) {
  return Vessels.along(t.v, t.cum[t.cum.length-1], day);
}

/** Course changes, including the release from a queue, come from the
 * engine. Distance starts at the day-zero position, not the home port. */
export function sailing(w: World, steps: Trial['course'], arrival: number | null) {
  const legs = steps.map(({day,ship}) => makeTrack(w,ship,day));
  const points: number[] = [];
  const offsets = [-along(legs[0],0)];
  for (let i=0; i<legs.length; i++) {
    const t = legs[i], next = legs[i+1];
    if (i) offsets.push(offsets[i-1]+along(legs[i-1],t.at)-along(t,t.at));
    // Stop at each new instruction. The next leg begins at the exact
    // handoff, even if the ship is still in the queue.
    const start = along(t,t.at);
    const end = next ? along(t,next.at) : along(t,arrival ?? HORIZON);
    if (start >= end) continue;
    const add = (distance: number) => {
      const {x,y,z}=point(t,distance);
      points.push(x,y,z);
    };
    add(start);
    for (let j=1; j<t.cum.length; j++) {
      if (t.cum[j] > start && t.cum[j] < end) points.push(t.xyz[j*3],t.xyz[j*3+1],t.xyz[j*3+2]);
    }
    if (!next) add(end);
  }
  const route = new Float32Array(points);

  const at = (day: number) => {
    let i=legs.length-1;
    while (i>0 && legs[i].at>day) i--;
    const t = legs[i], v=t.v;
    const distance = along(t,day);
    const arrived = arrival != null && day>=arrival;
    const held = !arrived && v.stop>=0 && distance>=v.stop && day<v.resume;
    const km = offsets[i]+distance;
    return { track:t, km, distance, held, arrived };
  };
  return { track:{...legs[0],xyz:route}, at, arrival };
}
export type Sailing = ReturnType<typeof sailing>;

/** A planned arrival is a time marker, never a fabricated berthed ship. */
export function passage(w: World, run: Trial, previous?: Trial) {
  const own = sailing(w, run.course,run.berth?.day ?? null);
  const split = run.id==='suez' && previous && run.berth?.day!==previous.berth?.day;
  const ref = run.id==='china' ? null : split ? sailing(w, previous.course,previous.berth!.day)
    : sailing(w,[{day:0,ship:run.original}],plannedCall(run));
  const end = Math.max(own.arrival ?? run.sea.snapshot.day,ref?.arrival ?? 0);
  return { own, ref, alternative:split ? previous.value : null, end };
}
export type Passage = ReturnType<typeof passage>;

/** A spherical position for each pin, including the last point when
 * the voyage ends. No network queries or path allocations during playback. */
function point(track: Track, distance: number) {
  const {xyz,cum} = track;
  let i=1;
  while (i<cum.length-1 && cum[i]<distance) i++;
  const length=cum[i]-cum[i-1], theta=length/6371, sin=Math.sin(theta);
  const f=length>0 ? (distance-cum[i-1])/length : 0;
  const a=sin>1e-6 ? Math.sin((1-f)*theta)/sin : 1-f;
  const b=sin>1e-6 ? Math.sin(f*theta)/sin : f;
  const axis=(k:number)=>a*xyz[3*i-3+k]+b*xyz[3*i+k];
  return {x:axis(0),y:axis(1),z:axis(2)};
}

export function location({track,distance}: ReturnType<Sailing['at']>) {
  const {x,y,z}=point(track,distance);
  return {lon:Math.atan2(x,z)*180/Math.PI, lat:Math.asin(Math.max(-1,Math.min(1,y)))*180/Math.PI};
}
