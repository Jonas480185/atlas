import { useLayoutEffect, useRef } from 'react';
import { location, plannedCall, type Passage } from '../globe/sailing';
import type { Trial } from '../sim/trials';
import { settingName } from './lessons';
import { getGlobe, viewTime } from './store';
import { pinLayout } from './pinLayout';
import { fmt } from './charts';

export interface Clock { day: number; playing: boolean }
interface Props {
  run: Trial;
  path: Passage;
  clock: Clock;
  suspended: boolean;
  set: (t: Clock | null) => void;
  port: () => void;
  board: () => void;
}
const comparison = (p: Passage) => p.alternative == null ? 'Plan' : settingName('suez',p.alternative);

export function VoyageText({ run, path, day, aboard }: { run: Trial; path: Passage; day: number; aboard: boolean }) {
  const { own, ref } = path, { arrived, held, track } = own.at(day);
  const { id, value } = run, ship = track.v, d = run.days[Math.floor(day)];
  const other = ref?.at(day);
  const [title, body] = id === 'china'
    ? [arrived ? 'On time in LA' : 'Across the Pacific', 'This cargo sailed before the production cut. Follow the drop in new shipments through to US deliveries under Impact.']
    : id === 'hormuz'
      ? [other?.arrived ? 'Missed delivery' : held ? 'At anchor' : 'Leaving the Gulf',
        other?.arrived ? 'The blue marker shows when the tanker was due in Karachi. The gas is still on board in the Gulf.'
          : 'Blue shows the planned journey. The gold tanker can only go as far as the restriction allows.']
      : arrived
        ? ['Alongside in Rotterdam', other && !other.arrived
          ? 'The short closure’s cargo has reached the quay. The same ship is still at sea on the longer route.'
          : 'The cargo has reached Rotterdam. Follow the gold container from the deck to the quay.']
        : held ? [day<value ? 'Waiting at Suez' : 'Canal open, still waiting', day<value
          ? `The canal reopens on day ${value}. The ship must then wait its turn in the queue.`
          : `The canal reopened on day ${value}. This ship clears the queue on day ${ship.resume.toFixed(2)}.`]
        : ship.status === 2 ? ['Around the Cape', other?.arrived
          ? 'The blue marker has already reached Rotterdam. The gold ship is still completing the detour.'
          : 'The gold ship turns south to bypass Suez. Blue follows the same cargo on the other route.']
        : [ship.stop>=0 && day>=ship.resume ? 'Through the canal' : 'Bound for Suez',
          'The ship follows its original route. Every hour spent waiting at Suez pushes back its arrival.'];
  const status = (done: boolean, waiting: boolean, eta: number | null) =>
    done ? `Day ${eta} · arrived` : waiting ? 'At anchor' : 'At sea';
  const deck = () => {
    if (held && id === 'suez') return body;
    if (id === 'hormuz') return held
      ? `The gas is still on board. This carrier was due in Karachi on day ${plannedCall(run)} and stays in the Gulf for all 60 days.`
      : 'The tanker is heading for the Strait of Hormuz. There is no second route out of the Gulf by sea.';
    const remaining = own.at(own.arrival!).km - own.at(day).km;
    const destination = id === 'suez' ? 'Rotterdam' : 'Los Angeles';
    const comparison = other?.arrived ? `The ${path.alternative ? 'shorter closure' : 'original plan'} would have put it at the quay by now.`
      : `It will reach the quay on day ${own.arrival}.`;
    return `This ship has ${fmt.n(remaining)} km left to ${destination}. ${comparison}`;
  };
  return <>
    <h2>{title}</h2><p>{aboard ? deck() : body}</p>
    <div className="reading voyage-reading">
      {id === 'china' ? <><span>Sent from China</span><b>{fmt.pct(d.other)}</b><i>Due in the US · {fmt.pct(d.local)}</i></>
      : <><span>{settingName(id,value)}</span><b>{status(arrived,held,own.arrival)}</b>
        {other && <i>{comparison(path)} · {status(other.arrived,other.held,ref!.arrival)}</i>}</>}
    </div>
  </>;
}

/** Update only the two projected pins and the distance uniforms per frame.
 * React sees the engine's quarter days. The renderer interpolates within them. */
export function Voyage({run,path,clock,suspended,set,port,board}: Props) {
  const globe=getGlobe()!, { own, ref, end }=path;
  const root=useRef<HTMLDivElement>(null), time=useRef(clock.day);
  const day=Math.min(end,clock.day), playing=clock.playing;
  const destination=globe.w.gateways[run.original.to];
  const gate=globe.marks.gates[globe.w.net.passages.findIndex(q=>q.id===run.id)];
  const closedUntil=run.id==='suez' ? Math.max(run.value,path.alternative ?? 0) : Infinity;
  const seek = (t: number, live=false) => {
    time.current=t;
    set({day:t,playing:live});
  };
  useLayoutEffect(() => {
    const pins=pinLayout(root.current!);
    globe.marks.set([]);
    globe.showDetour({track:own.track,original:new Float32Array(),alternative:ref?.track.xyz},'');
    time.current=day;
    let pilot=-1, last=viewTime(), shown=day, hold=0, done=false;
    const update=()=>{
      const now=viewTime(), dt=Math.max(0,now-last);
      last=now;
      if (playing && !suspended && !globe.ctl.flying && !done) {
        const duration=Math.max(6400,Math.min(12600,end*520));
        time.current=Math.min(end,time.current+dt*end/duration);
        const tick=Math.floor(time.current*4)/4;
        if(tick!==shown) { shown=tick; set({day:tick,playing:true}); }
        if(time.current>=end) {
          hold+=dt;
          if(hold>1350){ done=true; port(); return; }
        }
      }
      const t=time.current, a=own.at(t), b=ref?.at(t);
      const leg=a.arrived ? Infinity : a.track.at;
      if (pilot!==leg) {
        pilot=leg;
        globe.ships.preview(a.arrived ? [] : [a.track.v]);
      }
      globe.traceVoyage(t,a.km,b?.km??0);
      const point=(v: ReturnType<typeof own.at>)=>{
        const where=v.arrived ? destination : location(v);
        return globe.screen(where.lon,where.lat);
      };
      const here=point(a), other=b && point(b);
      pins.draw([here,other,globe.screen(destination.lon,destination.lat),
        gate && t<closedUntil ? globe.screen(gate.lon,gate.lat) : null]);
    };
    update();
    globe.overlays.add(update);
    return () => {
      pins.close();
      globe.overlays.delete(update);
    };
  },[globe,run,path,playing,suspended]);
  const a=own.at(day), b=ref?.at(day);
  const status=(arrived:boolean,held:boolean)=>arrived?'arrived':held?'waiting':'at sea';
  const separate=path.alternative!=null && day>=Math.min(path.alternative,run.value);
  return <>
    <div className="pins sailing" ref={root}>
      <button className={a.held?'pin-ship blocked':'pin-ship'} onClick={a.arrived?port:board}
        disabled={suspended} aria-label={a.arrived ? 'Visit the berth' : `Board the ship on day ${day}`}>
        <span>{settingName(run.id,run.value)} · {status(a.arrived,a.held)} ↗</span>
      </button>
      <div className="pin-ghost"><span>{comparison(path)}{b && ` · ${status(b.arrived,b.held)}`}</span></div>
      <div><span>{run.id==='china'?'Los Angeles':destination.name}</span></div>
      <div className="restricted"><span>{run.id==='suez'
        ? separate ? `Suez closed in ${closedUntil}-day run` : 'Suez closed'
        : 'Hormuz'}</span></div>
    </div>
    <div className="scene-label handling voyage-clock">
      <b>Day {day} <span>· Due on day {plannedCall(run)}</span></b>
      <div className="transport">
        <button onClick={()=>seek(!playing && day>=end ? 0 : day,!playing)}>{playing?'Pause':day>=end?'Replay':'Play'}</button>
        <input type="range" min="0" max={end} step=".25" value={day}
          aria-label="Trace voyage" aria-valuetext={`Day ${day} of ${end}`} onChange={e=>seek(+e.target.value)}/>
        <button onClick={()=>set(null)}>Full fleet</button>
      </div>
    </div>
  </>;
}
