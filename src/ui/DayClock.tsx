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
  const value = digits(day);
  useLayoutEffect(() => {
    const before = last.current;
    last.current = { day, review };
    const node = counter.current;
    if (!node || review || before.review || day <= before.day || getGlobe()?.ctl.calm ||
        matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    if (day - before.day > 1) {
      const landing = node.animate([{ transform: 'translateY(-3px)', color: '#ffcf83' }, { transform: 'none' }],
        { duration: 460, easing: 'ease-out' });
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
      {value.split('').map((d, i) => <i key={i}><b>{d}</b></i>)}
    </span>
  </strong>;
}, (prev, next) => next.busy || (prev.day === next.day && prev.review === next.review && prev.speed === next.speed));

function Chronometer({ running, period }: { running: boolean; period: number }) {
  const hand = useRef<SVGGElement>(null);
  useEffect(() => {
    const globe = getGlobe(), node = hand.current;
    if (!globe || !node || globe.ctl.calm) return;
    // The ships and the hand share one interpolated clock and one render loop.
    let previous = -1;
    const update = () => {
      const angle = Math.round((globe.day / period % 1) * 360);
      if (angle !== previous) node.style.transform = `rotate(${angle}deg)`;
      previous = angle;
    };
    globe.overlays.add(update);
    return () => { globe.overlays.delete(update); };
  }, [period]);

  const action = running ? 'Pause' : 'Run';
  return <button className="play" aria-label={action} aria-keyshortcuts="Space"
    title={`${action} (Space) · One turn per ${period === 1 ? 'day' : 'week'}`} onClick={() => setPlaying(!running)}>
    <svg viewBox="0 0 80 80" aria-hidden="true">
      <defs>
        <linearGradient id="chronometer-rim" x1="0" x2=".8" y1="0" y2="1">
          <stop stopColor="#ffe8ab" /><stop offset=".35" stopColor="#ac7737" />
          <stop offset=".58" stopColor="#754f27" /><stop offset="1" stopColor="#efc68b" />
        </linearGradient>
        <linearGradient id="chronometer-key" x1="0" x2=".18" y1="0" y2="1">
          <stop stopColor="#fff0b9" /><stop offset=".48" stopColor="#ffcf83" /><stop offset="1" stopColor="#d59d52" />
        </linearGradient>
      </defs>
      <circle cx="40" cy="40" r="37" fill="#09121b" stroke="url(#chronometer-rim)" strokeWidth="2" />
      <circle cx="40" cy="40" r="32" fill="none" stroke="#ae8d56" strokeWidth="4"
        pathLength={period === 1 ? 48 : 49} strokeDasharray=".22 .78" />
      <circle cx="40" cy="40" r="32" fill="none" stroke="#ffe0a2" strokeWidth="7" transform="rotate(-90 40 40)"
        pathLength={period === 1 ? 12 : 7} strokeDasharray=".076 .924" />
      <circle cx="40" cy="41.5" r="26" fill="#935b27" />
      <circle cx="40" cy="39.5" r="25" fill="url(#chronometer-key)" stroke="#ffedba" />
      <circle cx="40" cy="39.5" r="22.5" fill="none" stroke="#aa6829" strokeOpacity=".6" />
      <g ref={hand} className="clock-hand">
        <path d="M35 0h10l-5 12Z" stroke="#081419" strokeLinejoin="round" fill="#fff3c8" />
      </g>
      <path fill="#192328" d={running ? 'M31 29h6v21h-6zM43 29h6v21h-6z' : 'M33 27l20 12.5L33 52z'} />
    </svg>
  </button>;
}

const speedLabel = (speed: number) => `${speed} ${speed === 1 ? 'day' : 'days'} per second`;
const speedMarks = ['M8 1.5v7M11 1l5 4-5 4', 'M10 1l5 4-5 4', 'M6 1l5 4-5 4M13 1l5 4-5 4', 'M3 1l5 4-5 4M10 1l5 4-5 4M17 1l5 4-5 4'];

export function DayClock() {
  const running = useAtlas(s => s.playing), speed = useAtlas(s => s.speed);
  const review = useAtlas(s => s.review), busy = useAtlas(s => s.busy);
  const time = useAtlas(s => s.snap!.day), day = Math.floor(review ?? time);
  return <div className="transport">
    <Chronometer running={running} period={clockPeriod(speed)} />
    <div className="ctl">
      <Register day={day} review={review != null} busy={busy} speed={speed} />
      <span className="pace">{review != null ? 'Review' : busy ? 'Updating' : running ? (speed === .03 ? 'On board' : `${speed === .25 ? '¼' : speed} d/s`) : 'Paused'}</span>
    </div>
    <div className="speed" role="group" aria-label="Days per second">
      {SPEEDS.map((s, i) => <button key={s} aria-label={speedLabel(s)} aria-pressed={speed === s}
        onClick={() => setSpeed(s)} title={speedLabel(s)}>
        <svg viewBox="0 0 24 10" aria-hidden="true"><path d={speedMarks[i]} /></svg>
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
