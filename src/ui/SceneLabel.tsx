import { useEffect, useState } from 'react';
import type { Trial } from '../sim/trials';
import type { Chapter } from '../globe/journey';
import type { Sailing } from '../globe/sailing';
import { cases, settingName, shipHeld } from './lessons';
import { CargoHandling } from './CargoHandling';
import { fmt } from './charts';
import { getGlobe } from './store';

interface Props {
  chapter: Chapter;
  run: Trial;
  previous?: Trial;
  day: number;
  comparing: boolean;
  toggle: () => void;
  inspect: boolean;
  suspended: boolean;
  focus: () => void;
  origin: boolean;
  course?: Sailing;
}

function Call({ run }: { run: Trial }) {
  const [approaching, show] = useState(false);
  useEffect(() => {
    const g=getGlobe()!;
    let active=false;
    const read=()=>{
      const next = g.ships.mooring < 1;
      if (next!==active) { active=next; show(next); }
    };
    read();
    g.overlays.add(read);
    return () => { g.overlays.delete(read); };
  }, []);
  if (!run.berth) return <><b>Missed call</b><span>Carrier still in the Gulf</span></>;
  return <><b>{approaching ? 'Coming alongside' : 'At the quay'}</b>
    <span>{cases[run.id].destination} · day {run.berth.day}</span></>;
}

/** One caption on the model itself. The chart always retains both lines.
 * Switching the pictured run leaves time and the orbit camera untouched. */
export function SceneLabel({ chapter, run, previous, day, comparing, toggle, inspect, focus, suspended, origin, course }: Props) {
  const { id, original, sea, berth } = run;
  const inspectButton = (text: string) => <button className="inspect" onClick={focus} aria-pressed={inspect}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 9a7 7 0 1 1 14 0A7 7 0 1 1 2 9M14 14l7 7M6 9h6M9 6v6" /></svg>
    {inspect ? 'Pull back' : text}
  </button>;
  if (chapter === 'ship') {
    const moment = course?.at(day);
    const held = moment?.held ?? shipHeld(run), ship = moment?.track.v ?? sea.voyages[original.id];
    const speed = held ? '0' : (ship.speed / 44.45).toFixed(1);
    return <div className="scene-label">
      <b>{held ? 'At anchor' : ship.status === 2 ? 'Rerouted' : 'Under way'}</b>
      <span>{id === 'hormuz' ? 'Gas carrier' : 'Container ship'} · {speed} kn</span>
      {inspectButton(id === 'hormuz' ? 'Inspect tanks' : 'Inspect cargo')}
    </div>;
  }
  if (chapter === 'port' && inspect && berth) {
    return <CargoHandling port={original.to} suspended={suspended} back={focus} />;
  }
  if (chapter === 'port' && inspect) return <div className="scene-label">
    <b>Fuel stocks · {Math.round(run.days[day].local*100)}/100</b>
    <span>Pakistan · 100 = normal</span>
    {inspectButton('Inspect tanks')}
  </div>;
  if (chapter === 'port') return <div className="scene-label">
    <Call run={run} />
    {inspectButton(berth ? 'Watch unloading' : 'Inspect tanks')}
  </div>;
  if (chapter !== 'impact') return null;
  const picture = comparing && previous ? previous : run;
  const metric = origin ? 'other' : 'local';
  const value = Math.round(picture.days[day][metric]*100);
  const title = id==='hormuz' ? 'Pakistan’s fuel stocks' : cases[id].measures[origin ? 1 : 0];
  const mode = settingName(id,picture.value);
  const other = settingName(id,comparing ? run.value : previous?.value ?? run.value);
  const delta = previous ? Math.round((comparing ? run : previous).days[day][metric]*100)-value : 0;
  const more = delta > 0 ? other : mode;
  const accent = (delta > 0) !== comparing ? 'Blue' : 'Gold';
  const key = id === 'hormuz' ? '100 = normal' : delta === 0 ? '1 bay = 1% of a normal day'
    : `${accent} · ${Math.abs(delta)} extra bay${Math.abs(delta) === 1 ? '' : 's'} with ${more}`;
  return <div className={`scene-label meter-label ${comparing ? 'past' : ''}`}>
    <b>{title} · {value}/100</b>
    <span>{mode} · {key}</span>
    {previous && <button className="swap" onClick={toggle} aria-pressed={comparing}
      aria-label={`Show ${other} at the same time. ${title} ${fmt.pct((comparing ? run : previous).days[day][metric])}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h17l-4-4M21 16H4l4 4" /></svg>
      Show {other}
    </button>}
  </div>;
}
