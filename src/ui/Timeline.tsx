import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Icon } from './Symbols';
import { measures, nearest, timeAxis } from './impact';
import { getGlobe, lookBack, reset, setPlaying, setSpeed, skip, SPEEDS, useAtlas, visibleHistory } from './store';

function Clock() {
  const running = useAtlas(s => s.playing), speed = useAtlas(s => s.speed);
  const review = useAtlas(s => s.review), busy = useAtlas(s => s.busy);
  const time = useAtlas(s => s.snap!.day), day = Math.floor(review ?? time);
  const hand = useRef<SVGGElement>(null), counter = useRef<HTMLSpanElement>(null);
  const lastDay = useRef(day);
  useEffect(() => {
    if (busy) return;
    if (review == null && day - lastDay.current >= 7 && !getGlobe()?.ctl.calm) {
      counter.current?.animate([
        { color: '#ffeaad', transform: 'translateY(-3px)' },
        { color: '#f1f5f4', transform: 'translateY(0)' },
      ], { duration: 650, easing: 'ease-out' });
    }
    lastDay.current = day;
  }, [busy, day, review]);
  useEffect(() => {
    const globe = getGlobe(), node = hand.current;
    if (!globe || !node || globe.ctl.calm) return;
    let previous = -1;
    const update = () => {
      // Read the same interpolated clock as the ships, with no React frame loop.
      const pace = useAtlas.getState().speed;
      const angle = Math.round(((globe.day / Math.max(1, pace)) % 1) * 360);
      if (previous !== angle) node.setAttribute('transform', `rotate(${angle} 32 32)`);
      previous = angle;
    };
    globe.overlays.add(update);
    return () => { globe.overlays.delete(update); };
  }, []);
  return <div className="transport">
    <button className="play" aria-label={running ? 'Pause' : 'Run'} onClick={() => setPlaying(!running)}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="30" className="rim" />
        <circle cx="32" cy="32" r="26" className="gradations" pathLength="48" strokeDasharray=".24 .76" />
        <circle cx="32" cy="32" r="21" className="face" />
        <g ref={hand}><path d="M29 0h6l-3 8z" /></g>
        <path className="keyline" d={running ? 'M25 23h5v18h-5zM34 23h5v18h-5z' : 'M26 21l17 11-17 11z'} />
      </svg>
    </button>
    <div className="ctl">
      <strong>Day <span className="digits" ref={counter}>{String(day).padStart(3, '0').split('').map((d, i) =>
        <i key={i}><b className={!busy && running && speed <= 3 ? 'advance' : ''} key={d}>{d}</b></i>)}</span>
      </strong>
      <span className="pace">{review != null ? 'Review' : busy ? 'Updating' : running ? (speed === .03 ? 'On board' : 'Running') : 'Paused'}</span>
    </div>
    <div className="speed" role="group" aria-label="Days per second">
      {SPEEDS.map(s => <button key={s} aria-label={`${s} days per second`} aria-pressed={speed === s}
        onClick={() => setSpeed(s)} title={`${s} days a second`}>{s === .25 ? '¼' : s}×</button>)}
    </div>
  </div>;
}

export function Timeline() {
  const { snap, history, review, marks, busy, indicator } = useAtlas();
  const data = useMemo(() => visibleHistory({ snap, history, review }), [snap, history, review]);
  const [probe, setProbe] = useState<number | null>(null);
  const day = review ?? snap!.day;
  const m = measures[indicator];
  const { now, count, step, span, next } = timeAxis(history, data);
  const x = (n: number) => `${100 * n / span}%`;
  const date = (e: PointerEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const day = ((e.clientX - rect.left) / rect.width) * span;
    return Math.max(0, Math.min(now, Math.round(day * 1000) / 1000));
  };
  const path = useMemo(() => {
    const lo = Math.min(m.normal - m.range, ...data.map(p => p[indicator]));
    const hi = Math.max(m.normal + m.range, ...data.map(p => p[indicator]));
    const y = (v: number) => 2 + 25 * (hi - v) / (hi - lo);
    return {
      line: data.map((p, i) => `${i ? 'L' : 'M'}${(1000 * p.day / span).toFixed(2)} ${y(p[indicator]).toFixed(1)}`).join(''),
      base: y(m.normal),
    };
  }, [data, m, indicator, span]);
  const point = probe != null && probe <= day ? data[nearest(data, probe)] : null;
  const past = review == null ? marks : marks.filter(q => q.start <= day);
  return <footer className="time" aria-busy={busy}>
    <Clock />
    <div className="track" role="slider" tabIndex={0} aria-label={`Timeline. ${m.name}. Move back to review earlier days`}
      aria-valuemin={0} aria-valuemax={Math.floor(now)} aria-valuenow={Math.floor(day)} aria-valuetext={`Day ${Math.floor(day)}`}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setProbe(null); lookBack(date(e)); }}
      onPointerMove={e => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) lookBack(date(e));
        else if (e.pointerType === 'mouse') setProbe(date(e));
      }} onPointerLeave={() => setProbe(null)}
      onKeyDown={e => {
        const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
        if (d || e.key === 'Home' || e.key === 'End') {
          e.preventDefault();
          lookBack(e.key === 'Home' ? 0 : e.key === 'End' ? now : Math.max(0, day + d * (e.shiftKey ? 10 : 1)));
        }
      }}>
      <div className="track-label">
        {next != null && next <= span && next > day && <span>{snap!.events.length > 1 ? 'First expiry' : 'Ends'} on day {Math.floor(next)}</span>}
        {m.name}
      </div>
      <svg className="strip" viewBox="0 0 1000 30" preserveAspectRatio="none" aria-hidden="true">
        <path d={`M0 ${path.base}H1000`} className="guide" />
        <path d={path.line} className="observed" />
      </svg>
      <div className="evbars">{past.map(e => <span key={e.id} style={{ left: x(e.start), width: x(Math.max(0, Math.min(e.end ?? day, day) - e.start)) }}
        title={`${e.label}, day ${Math.floor(e.start)}`} className={e.end == null || e.end > day ? 'live' : ''} />)}</div>
      <div className="ticks">{Array.from({ length: count + 1 }, (_, i) =>
        <span key={i} style={{ left: x(i * step) }}>{i * step}</span>)}</div>
      {next != null && next <= span && next > day && <i className="due" style={{ left: x(next) }} title={`Next scheduled end on day ${Math.floor(next)}`} />}
      <i className="needle" style={{ left: x(day) }} />
      {point && <output style={{ left: `${Math.max(14, Math.min(86, point.day * 100 / span))}%` }}>
        Day {Math.floor(point.day)} · {m.name} {m.format(point[indicator])}
      </output>}
    </div>
    <div className="jump">
      <button disabled={review != null || busy} onClick={() => skip(30)} aria-label="Skip 30 days"><Icon name="skip" />+30<span> days</span></button>
      <button onClick={reset} disabled={busy} title="Start over" aria-label="Start over"><Icon name="reset" /></button>
    </div>
  </footer>;
}
