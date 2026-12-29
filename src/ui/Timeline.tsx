import { useRef, type PointerEvent as PE } from 'react';
import { lookBack, reset, setPlaying, setSpeed, skip, SPEEDS, useAtlas } from './store';

/** The run so far, drawn like the graduated border of a chart. Drag along it to look back. */
export function Timeline() {
  const { snap, marks, playing, speed, busy, history: h, review } = useAtlas(), ref = useRef<HTMLDivElement>(null), held = useRef(false), now = h[h.length - 1]?.day ?? 0, day = review ?? snap!.day, span = Math.max(120, Math.ceil((now * 1.12) / 30) * 30), x = (d: number) => `${(d / span) * 100}%`, seg = span <= 240 ? 10 : span <= 720 ? 30 : 90, n = Math.ceil(span / seg);
  const lab = span <= 120 ? 30 : span <= 360 ? 60 : span <= 720 ? 90 : 180, lo = Math.min(0.997, ...h.map((q) => q.gdp)), hi = Math.max(1.0004, ...h.map((q) => q.gdp)), Y = (g: number) => ((hi - g) / (hi - lo)) * 34 + 2, path = h.map((q, i) => `${i ? 'L' : 'M'}${((q.day / span) * 1000).toFixed(1)} ${Y(q.gdp).toFixed(1)}`).join('');
  const scrub = (e: PE) => { const r = ref.current!.getBoundingClientRect(); lookBack(Math.max(0, Math.min(now, ((e.clientX - r.left) / r.width) * span))); };
  return (
    <footer className="time" aria-busy={busy}>
      <button className="play" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Run'}><svg viewBox="0 0 16 16" aria-hidden>{playing ? <path d="M3.5 2h3v12h-3zM9.5 2h3v12h-3z" /> : <path d="M4 2l10 6-10 6z" />}</svg></button>
      <div className="ctl"><strong>Day {Math.floor(day)}</strong><span role="group" aria-label="Days per second">{SPEEDS.map((s) => <button key={s} aria-pressed={playing && speed === s} onClick={() => setSpeed(s)} title={`${s} days a second`}>{s === 0.25 ? '¼' : s}×</button>)}</span></div>
      <div className="track" ref={ref} role="slider" tabIndex={0} aria-label="Timeline. Move back to replay earlier days" aria-valuemin={0} aria-valuemax={Math.floor(now)} aria-valuenow={Math.floor(day)}
        onPointerDown={(e) => { held.current = true; e.currentTarget.setPointerCapture(e.pointerId); scrub(e); }} onPointerMove={(e) => held.current && scrub(e)} onPointerUp={() => (held.current = false)} onPointerCancel={() => (held.current = false)}
        onKeyDown={(e) => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (d) { e.preventDefault(); lookBack(Math.max(0, day + d * (e.shiftKey ? 10 : 1))); } }}>
        <svg className="gdp" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden><path className="area" d={h.length > 1 ? `${path}L${(now / span) * 1000} ${Y(1)}L0 ${Y(1)}Z` : ''} /><line x1="0" x2="1000" y1={Y(1)} y2={Y(1)} /><path d={path} /></svg>
        <div className="evbars">{marks.map((m) => <span key={m.id} style={{ left: x(m.start), width: x(Math.max(span * 0.003, (m.end ?? now) - m.start)) }} title={`${m.label}, from day ${Math.floor(m.start)}`} className={m.end == null ? 'live' : ''} />)}</div>
        <div className="ruler">{Array.from({ length: n }, (_, i) => <i key={i} className={i % 2 ? 'a' : ''} />)}</div><u style={{ left: x(day) }} />
        <div className="ticks">{Array.from({ length: Math.floor(span / lab) }, (_, i) => <span key={i} style={{ left: x(i * lab) }}>{i ? i * lab : 'Day 0'}</span>)}</div></div>
      <div className="jump"><button className="text" disabled={review != null || busy} onClick={() => skip(30)}>Skip 30 days</button><button className="text" onClick={reset}>Start over</button></div>
    </footer>
  );
}
