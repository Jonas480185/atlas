import { useMemo, useState, type PointerEvent } from 'react';
import { DayClock, JumpControls } from './DayClock';
import { deadline, ruler } from './day-clock';
import { measures, nearest, timeAxis } from './impact';
import { lookBack, useAtlas, visibleHistory } from './store';

export function Timeline() {
  const { snap, history, review, marks, busy, indicator, marketDay } = useAtlas();
  const data = useMemo(() => visibleHistory({ snap, history, review }), [snap, history, review]);
  const [probe, setProbe] = useState<number | null>(null);
  const day = review ?? snap!.day;
  const m = measures[indicator];
  const { now, count, step, span, next } = timeAxis(history, data);
  const ticks = useMemo(() => ruler(step, count).map(d => `M${d * 1000 / span} 0v4`).join(''), [step, count, span]);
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
    const line = data.map((p, i) => `${i ? 'L' : 'M'}${(1000 * p.day / span).toFixed(2)} ${y(p[indicator]).toFixed(1)}`).join('');
    return {
      line, base: y(m.normal),
      area: `${line}L${1000 * data[data.length - 1].day / span} 30H0Z`,
    };
  }, [data, m, indicator, span]);
  const until = next != null && next <= span && next > day ? next : null;
  // Match lookBack: a position just before a tick must never preview its result.
  let point = null;
  if (probe != null && probe <= day) {
    const i = nearest(data, probe);
    point = data[i > 0 && data[i].day > probe + 1e-6 ? i - 1 : i];
  }
  const past = review == null ? marks : marks.filter(q => q.start <= day);
  return <footer className="time" aria-busy={busy}>
    <DayClock />
    <div className="track" role="slider" tabIndex={0} aria-label={`Timeline. ${m.name}. Move back to review earlier days`}
      aria-disabled={busy} aria-valuemin={0} aria-valuemax={Math.floor(now)} aria-valuenow={Math.floor(day)} aria-valuetext={`Day ${Math.floor(day)}, ${m.name} ${m.format(data[data.length - 1][indicator])}`}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0 || busy) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setProbe(null);
        lookBack(date(e));
      }}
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
        {until != null && <span>{snap!.events.length > 1 ? 'First expiry' : 'Ends'} on day {deadline(until)}</span>}
        <em title={m.name}>{m.name}</em>
      </div>
      <svg className="strip" viewBox="0 0 1000 30" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="track-fill" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="var(--chart)" stopOpacity=".23" /><stop offset="1" stopColor="var(--chart)" stopOpacity=".01" />
          </linearGradient>
        </defs>
        <path className="under-line" d={path.area} />
        <path d={`M0 ${path.base}H1000`} className="guide" />
        <path d={path.line} className="observed" />
      </svg>
      <div className="evbars">
        <i className="elapsed" style={{ width: x(day) }} />
        {until != null && <i className="scheduled" style={{ left: x(day), width: x(until - day) }} />}
        {past.map(e => <span key={e.id} style={{ left: x(e.start), width: x(Math.max(0, Math.min(e.end ?? day, day) - e.start)) }}
          title={`${e.label}, day ${Math.floor(e.start)}`} className={e.end == null || e.end > day ? 'live' : ''} />)}
      </div>
      <div className="ticks" aria-hidden="true">
        <svg viewBox="0 0 1000 4" preserveAspectRatio="none"><path d={ticks} /></svg>
        {Array.from({ length: count + 1 }, (_, i) =>
          <span key={i} style={{ left: x(i * step) }}>{i * step}</span>)}
      </div>
      {until != null && <i className="due" style={{ left: x(until) }} title={`Next scheduled end on day ${deadline(until)}`} />}
      {marketDay != null && marketDay < day && <i className="needle pinned" style={{ left: x(marketDay) }} aria-hidden="true" />}
      <i className="needle" style={{ left: x(day) }} />
      {point && <output style={{ left: x(point.day) }}
        className={point.day < span / 3 ? 'start' : point.day > span * 2 / 3 ? 'end' : ''}>
        Day {Math.floor(point.day)} · {m.name} <b>{m.format(point[indicator])}</b>
      </output>}
    </div>
    <JumpControls />
  </footer>;
}
