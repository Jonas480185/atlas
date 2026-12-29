import type { Trial } from '../sim/trials';
import type { Chapter } from '../globe/journey';
import { cases, settingName, shipHeld } from './lessons';
import { fmt } from './charts';

interface Props {
  chapter: Chapter;
  run: Trial;
  previous?: Trial;
  day: number;
  comparing: boolean;
  toggle: () => void;
}

/** One caption on the model itself. The chart always retains both lines.
 * Switching the pictured run leaves time and the orbit camera untouched. */
export function SceneLabel({ chapter, run, previous, day, comparing, toggle }: Props) {
  const { id, original, sea, berth } = run;
  const ship = sea.voyages[original.id];
  if (chapter === 'ship') {
    const held = shipHeld(run);
    const speed = held ? '0' : (ship.speed / 44.45).toFixed(1);
    return <div className="scene-label">
      <b>{held ? 'At anchor' : ship.status === 2 ? 'Rerouted' : 'Under way'}</b>
      <span>{id === 'hormuz' ? 'Gas carrier' : 'Container ship'} · {speed} kn</span>
    </div>;
  }
  if (chapter === 'port') return <div className="scene-label">
    <b>{berth ? `Alongside · day ${berth.day}` : 'Still at Hormuz'}</b>
    <span>Due on day {Math.ceil(original.eta * 4)/4}</span>
  </div>;
  if (chapter !== 'impact') return null;
  const picture = comparing && previous ? previous : run;
  const value = Math.round(picture.days[day].local*100);
  const title = cases[id].measures[0];
  const mode = settingName(id,picture.value);
  const other = settingName(id,comparing ? run.value : previous?.value ?? run.value);
  return <div className={`scene-label meter-label ${comparing ? 'past' : ''}`}>
    <b>{title} · {value}/100</b>
    <span>{mode} · 100 = normal</span>
    {previous && <button className="swap" onClick={toggle} aria-pressed={comparing}
      aria-label={`Show ${other} at the same time. ${title} ${fmt.pct((comparing ? run : previous).days[day].local)}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h17l-4-4M21 16H4l4 4" /></svg>
      Show {other}
    </button>}
  </div>;
}
