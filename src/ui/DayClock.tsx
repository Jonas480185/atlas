import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './Symbols';
import { clockPeriod } from './day-clock';
import { getGlobe, reset, setPlaying, setSpeed, skip, SPEEDS, useAtlas } from './store';

interface Reading {
  day: number;
  review: boolean;
  speed: number;
  busy: boolean;
}

const digits = (day: number) => String(day).padStart(3, '0');

/** Roll only wheels that actually changed. A skip commits a single landing
 * instead of flashing the worker's intermediate snapshots on screen. */
const Register = memo(function Register({ day, review, speed }: Reading) {
  const counter = useRef<HTMLSpanElement>(null);
  const last = useRef({ day, review });
  const value = digits(day), zeros = value.length - String(day).length;
  useLayoutEffect(() => {
    const before = last.current;
    last.current = { day, review };
    const node = counter.current;
    if (!node || review || before.review || day <= before.day || getGlobe()?.ctl.calm ||
        matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    if (day - before.day > 1) {
      const landing = node.animate([{ transform: 'translateY(-2px)', color: 'var(--gold)' }, { transform: 'none' }],
        { duration: 360, easing: 'ease-out' });
      return () => landing.cancel();
    }
    const prior = digits(before.day).padStart(value.length, '0');
    const rolls: Animation[] = [];
    node.querySelectorAll('b').forEach((wheel, i) => {
      if (value[i] === prior[i] || (speed > 3 && i === value.length - 1)) return;
      wheel.dataset.from = prior[i];
      rolls.push(wheel.animate([{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }],
        { duration: speed > 1 ? 115 : 245, easing: 'cubic-bezier(.2,.72,.26,1)' }));
    });
    return () => rolls.forEach(roll => roll.cancel());
  }, [day, review, speed, value]);
  return <strong role="timer" aria-label={`Day ${day}`}>
    <span className="day">Day</span>{' '}
    <span ref={counter} aria-hidden="true" className={`digits${value.length > 3 ? ' long' : ''}`}>
      {value.split('').map((d, i) => <i key={i} className={i < zeros ? 'padding-zero' : undefined}><b>{d}</b></i>)}
    </span>
  </strong>;
}, (prev, next) => next.busy || (prev.day === next.day && prev.review === next.review && prev.speed === next.speed));

function Playback({ running, period }: { running: boolean; period: number }) {
  const meter = useRef<SVGCircleElement>(null);
  useEffect(() => {
    const globe = getGlobe(), node = meter.current;
    if (!running || !globe || !node || globe.ctl.calm) return;
    // The ships and the progress ring share one interpolated clock and one render loop.
    let previous = -1;
    const update = () => {
      const percent = Math.floor((globe.day / period % 1) * 100);
      if (percent !== previous) node.style.strokeDashoffset = String(100 - percent);
      previous = percent;
    };
    globe.overlays.add(update);
    return () => { globe.overlays.delete(update); };
  }, [period, running]);

  const action = running ? 'Pause' : 'Run';
  return <button className="play" aria-label={action} aria-keyshortcuts="Space"
    title={`${action} (Space) · One rotation per ${period === 1 ? 'day' : 'week'}`} onClick={() => setPlaying(!running)}>
    <svg className="play-symbol" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {running
        ? <><rect x="5" y="4" width="5" height="16" rx="1.5" /><rect x="14" y="4" width="5" height="16" rx="1.5" /></>
        : <path d="M6.5 5.3q0-2.7 2.4-1.3l11 6.7q2 1.3 0 2.6L8.9 20q-2.4 1.4-2.4-1.3Z" />}
    </svg>
    <svg className="play-meter" viewBox="0 0 56 56" fill="none" strokeWidth="1.75" aria-hidden="true">
      <circle cx="28" cy="28" r="27" stroke="currentColor" opacity=".18" />
      <circle ref={meter} cx="28" cy="28" r="27" pathLength="100" stroke="currentColor" strokeDasharray="100" strokeDashoffset="100" />
    </svg>
  </button>;
}

const speedLabel = (speed: number) => `${speed} ${speed === 1 ? 'day' : 'days'} per second`;
export function DayClock() {
  const running = useAtlas(s => s.playing), speed = useAtlas(s => s.speed);
  const review = useAtlas(s => s.review), busy = useAtlas(s => s.busy);
  const time = useAtlas(s => s.snap!.day), day = Math.floor(review ?? time);
  return <div className="transport" data-running={running}>
    <div className="ctl">
      <Register day={day} review={review != null} busy={busy} speed={speed} />
      <span className="pace">{review != null ? 'Replay' : busy ? 'Updating' : running ? (speed === .03 ? 'On board' : `${speed === .25 ? '¼' : speed} d/s`) : 'Paused'}</span>
    </div>
    <Playback running={running} period={clockPeriod(speed)} />
    <div className="speed" role="group" aria-label="Days per second">
      {SPEEDS.map(s => <button key={s} aria-label={speedLabel(s)} aria-pressed={speed === s}
        onClick={() => setSpeed(s)} title={speedLabel(s)}>
        {s === .25 ? '¼' : s}×
      </button>)}
    </div>
  </div>;
}

export function JumpControls() {
  const [length, setLength] = useState(30);
  const busy = useAtlas(s => s.busy), review = useAtlas(s => s.review);
  const disabled = review != null || busy;
  const unit = length === 1 ? 'day' : 'days';
  return <div className="jump">
    <button className="advance-time" disabled={disabled} onClick={() => skip(length)}
      aria-label={`Skip ${length} ${unit}`} title={`Skip ${length} ${unit}`}>
      <Icon name="skip" />+{length}<span>{unit}</span>
    </button>
    <label className="jump-size" title="Days to skip">
      <Icon name="down" />
      <select aria-label="Days to skip" disabled={disabled} value={length} onChange={e => setLength(+e.target.value)}>
        {[1, 7, 30, 90].map(days => <option value={days} key={days}>{days} {days === 1 ? 'day' : 'days'}</option>)}
      </select>
    </label>
    <button onClick={reset} disabled={busy} title="Start over" aria-label="Start over"><Icon name="reset" /></button>
  </div>;
}
