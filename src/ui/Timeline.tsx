import { reset, setPlaying, setSpeed, skip, SPEEDS, useAtlas } from './store';

/** The run so far, drawn like the graduated border of a chart: each segment is ten days. */
export function Timeline() {
  const { snap, marks, playing, speed, busy, history: h } = useAtlas(), day = snap!.day, span = Math.max(120, Math.ceil((day * 1.15) / 30) * 30), x = (d: number) => `${(d / span) * 100}%`, seg = span <= 240 ? 10 : span <= 720 ? 30 : 90, n = Math.ceil(span / seg);
  const lab = span <= 120 ? 30 : span <= 360 ? 60 : span <= 720 ? 90 : 180, lo = Math.min(0.99, ...h.map((q) => q.gdp)), hi = Math.max(1.002, ...h.map((q) => q.gdp)), path = h.map((q, i) => `${i ? 'L' : 'M'}${((q.day / span) * 1000).toFixed(1)} ${(((hi - q.gdp) / (hi - lo)) * 30 + 1).toFixed(1)}`).join('');
  const rows: number[] = [], lane = marks.map((m) => { const e = m.end ?? day; let r = rows.findIndex((v) => v < m.start - span * 0.01); if (r < 0) r = rows.length; rows[r] = Math.max(e, m.start + span * 0.17); return r; });
  return (
    <footer className="time" aria-busy={busy}>
      <div className="ctl"><button className="play" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Run'}><svg viewBox="0 0 16 16" aria-hidden>{playing ? <path d="M3.5 2h3v12h-3zM9.5 2h3v12h-3z" /> : <path d="M4 2l10 6-10 6z" />}</svg></button>
        <div><strong>Day {Math.floor(day)}</strong><span role="group" aria-label="Days per second">{SPEEDS.map((s) => <button key={s} aria-pressed={playing && speed === s} onClick={() => setSpeed(s)} title={`${s} days a second`}>{s === 0.25 ? '¼' : s}</button>)}<em>days a second</em></span></div></div>
      <div className="track"><svg className="gdp" viewBox="0 0 1000 32" preserveAspectRatio="none" aria-hidden><line x1="0" x2="1000" y1={((hi - 1) / (hi - lo)) * 30 + 1} y2={((hi - 1) / (hi - lo)) * 30 + 1} /><path d={path} /></svg>
        <div className="evbars">{marks.map((m, i) => lane[i] < 3 && <span key={m.id} style={{ left: x(m.start), width: x(Math.max(span * 0.004, (m.end ?? day) - m.start)), top: lane[i] * 14 }} title={`${m.label}, from day ${Math.floor(m.start)}`} className={m.end == null ? 'live' : ''}><b>{m.label}</b></span>)}</div>
        <div className="ruler">{Array.from({ length: n }, (_, i) => <i key={i} className={i % 2 ? 'a' : ''} />)}<u style={{ left: x(day) }} /></div>
        <div className="ticks">{Array.from({ length: Math.floor(span / lab) }, (_, i) => <span key={i} style={{ left: x(i * lab) }}>{i ? i * lab : 'Day 0'}</span>)}</div></div>
      <div className="jump"><button className="text" onClick={() => skip(30)}>Skip 30 days</button><button className="text" onClick={reset}>Start over</button></div>
    </footer>
  );
}
