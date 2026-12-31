import { useEffect, useRef, useState } from 'react';
import { Icon } from './Symbols';
import { clockPeriod, clockSuffix, deadline } from './day-clock';
import { getGlobe, lookBack, reset, setPlaying, setSpeed, skip, SPEEDS, useAtlas } from './store';

function ModelDay() {
  const running = useAtlas(s => s.playing), speed = useAtlas(s => s.speed);
  const review = useAtlas(s => s.review), busy = useAtlas(s => s.busy);
  const time = useAtlas(s => s.snap!.day), day = Math.floor(review ?? time);
  const latest = useAtlas(s => Math.floor(s.history.at(-1)!.day));
  const [editing, setEditing] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const target = useRef<HTMLInputElement>(null);
  const pace = review != null ? 'Review' : busy ? 'Updating' : !running ? 'Paused'
    : speed === .03 ? 'On board' : `${speed === .25 ? '¼' : speed} ${speed === 1 ? 'day' : 'days'}/s`;
  const close = () => {
    setEditing(false);
    trigger.current?.focus({ preventScroll: true });
  };

  return <div className="ctl" onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) setEditing(false);
  }} onKeyDown={e => {
    if (editing && e.key === 'Escape') { e.preventDefault(); close(); }
  }}>
    <button type="button" className="model-day" ref={trigger} disabled={busy} aria-expanded={editing}
      aria-label={`Model day ${deadline(review ?? time)}, ${pace}. Go to a day`}
      title={`Model day ${deadline(review ?? time)}. Go to a recorded day`}
      onClick={() => setEditing(!editing)}>
      <strong><span className="day">Day</span> <span className={day >= 1000 ? 'digits long' : 'digits'}>{day}</span><Icon name="down" /></strong>
      <span className="pace">{pace}{(review != null || (!running && !busy)) && <span className="snapshot-time">{clockSuffix(review ?? time)}</span>}</span>
    </button>
    {editing && <form className="day-picker" aria-label="Review a model day" onSubmit={e => {
      e.preventDefault();
      if (busy || !target.current) return;
      const at = target.current.valueAsNumber;
      setPlaying(false);
      lookBack(at);
      close();
    }}>
      <label htmlFor="model-day">Go to model day</label>
      <span id="available-days">0 – {latest}</span>
      <input ref={target} id="model-day" type="number" inputMode="numeric" min={0} step={1} max={latest}
        autoFocus required defaultValue={day} onFocus={e => e.currentTarget.select()} aria-describedby="available-days"
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }} />
      <button type="submit" disabled={busy} onMouseDown={e => e.preventDefault()}>View day</button>
    </form>}
  </div>;
}

function Playback({ running, period }: { running: boolean; period: number }) {
  // A thin progress line uses the ship clock without rendering React every frame.
  const meter = useRef<HTMLElement>(null);
  useEffect(() => {
    const globe = getGlobe(), node = meter.current;
    if (!running || !globe || !node || globe.ctl.calm) return;
    let previous = -1;
    const update = () => {
      const percent = Math.floor((globe.day / period % 1) * 100);
      if (percent !== previous) node.style.transform = `scaleX(${percent / 100})`;
      previous = percent;
    };
    globe.overlays.add(update);
    return () => { globe.overlays.delete(update); };
  }, [period, running]);

  const action = running ? 'Pause' : 'Run';
  return <button className="play" aria-label={action} aria-keyshortcuts="Space"
    title={`${action} (Space) · Progress per ${period === 1 ? 'day' : 'week'}`} onClick={() => setPlaying(!running)}>
    <svg className="play-symbol" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d={running ? 'M3 2h3.5v12H3zm6.5 0H13v12H9.5z' : 'M4 1.5 14 8 4 14.5Z'} />
    </svg>
    <span>{action}</span>
    <i className="play-meter" aria-hidden="true" ref={meter} />
  </button>;
}

const speedLabel = (speed: number) => `${speed} ${speed === 1 ? 'day' : 'days'} per second`;
export function DayClock() {
  const running = useAtlas(s => s.playing), speed = useAtlas(s => s.speed);
  return <div className="transport" data-running={running}>
    <ModelDay />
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
