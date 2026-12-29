import { HORIZON, type Trial } from '../sim/trials';
import { cases, firstDrop, gapDay, settingName } from './lessons';
import { fmt } from './charts';

interface Props {
  run: Trial;
  previous?: Trial;
  day: number;
  seek: (day: number) => void;
  field: 'local' | 'other';
  choose: (field: 'local' | 'other') => void;
}

/** One horizontal time scale and a common baseline, including the last
 * experiment. The thumb and the record at the quay always refer to one day. */
export function EffectChart({ run, previous, day, seek, field, choose }: Props) {
  const spec = cases[run.id], local = field === 'local';
  const values = run.days.map(o => o[field]);
  // Before a second run is chosen, China has a natural pair on one scale.
  // After that, both lines always compare the selected measure.
  const lag = run.id === 'china' && !previous;
  const past = lag ? run.days.map(o => local ? o.other : o.local) : previous?.days.map(o => o[field]) ?? [];
  const reference = lag ? '#d4e5e6' : '#75dfeb';
  const start = lag ? firstDrop(run,field) : undefined;
  const max = Math.max(1.005, ...values, ...past), min = Math.min(.995, ...values, ...past);
  const x = (n: number) => 4 + 308 * n/HORIZON;
  const y = (v: number) => 7 + 68*(max - v)/(max - min);
  const line = (xs: number[]) => xs.map((v, i) => `${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
  const format = (v: number) => run.id === 'suez' && !local ? fmt.x(v) : fmt.pct(v);
  const bottom = local || run.id === 'china';
  const extreme = bottom ? values.indexOf(Math.min(...values)) : run.high;
  const label = spec.measures[local ? 0 : 1];
  const gap = previous && gapDay(run,previous,field);
  const same = previous && gap == null;
  return <div className="effect">
    <div className="metrics" role="group" aria-label="Measure to plot">
      {(['local','other'] as const).map((f,i) =>
        <button key={f} onClick={() => {
          choose(f);
          if (previous && run.id !== 'china') {
            const d = gapDay(run,previous,f);
            if (d != null) seek(d);
          }
        }} aria-pressed={field === f}>
          {spec.measures[i]}
          <b>{f === 'other' && run.id === 'suez' ? fmt.x(run.days[day][f]) : fmt.pct(run.days[day][f])}</b>
        </button>)}
    </div>
    <div className="trace">
      <svg viewBox="0 0 316 82" preserveAspectRatio="none" aria-hidden="true">
        <line x1="4" x2="312" y1={y(1)} y2={y(1)} stroke="#99b8be" strokeDasharray="2 4" />
        {past.length > 0 && <polyline stroke={reference} strokeDasharray="5 3" points={line(past)} />}
        <polyline stroke="#ffbf64" points={line(values)} />
        {start != null && <circle cx={x(start)} cy={y(values[start])} r="3" stroke="#ffbf64" fill="#05131f" />}
        <line x1={x(day)} x2={x(day)} y1="0" y2="82" stroke="#f8f6e8" />
        {past.length > 0 && <circle cx={x(day)} cy={y(past[day])} r="3" fill={reference} />}
        <circle cx={x(day)} cy={y(values[day])} r="4" fill="#ffbf64" />
      </svg>
      <input type="range" min="0" max={HORIZON} value={day} step="1" aria-label="Day at the port"
        aria-valuetext={`Day ${day}, ${label} ${format(values[day])} against normal`}
        onChange={e => seek(Number(e.target.value))} />
    </div>
    <div className="day-row"><span>Day 0</span>
      {start != null && <button onClick={() => seek(start)} aria-label={`First drop in ${label} on day ${start}`}>First dip · {start}</button>}
      {gap !== extreme && <button onClick={() => seek(extreme)}>{extreme===HORIZON ? 'At' : bottom ? 'Low ·' : 'Peak ·'} day {extreme}{!previous && !lag && ` · ${format(values[extreme])}`}</button>}
      {gap != null && <button aria-label={`Largest gap on day ${gap}`} onClick={() => seek(gap)}>Max gap · {gap}</button>}
      {same && <span>Same curve</span>}
      <span>60</span>
    </div>
    {lag ? <div className="keyline lag">
      <span>{label}</span>
      <span>{spec.measures[local ? 1 : 0]}</span>
      <i>vs normal</i>
    </div> : <div className="keyline">
      <span>{settingName(run.id, run.value)} <b>{format(values[day])}</b></span>
      {previous ? <span>{settingName(previous.id, previous.value)} <b>{format(past[day])}</b></span> : <i>vs normal</i>}
    </div>}
  </div>;
}
