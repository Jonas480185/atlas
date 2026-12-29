import { useEffect, useRef, useState, type PointerEvent as PE } from 'react';
import type { SimEvent } from '../sim/events';
import { editEvent, getGlobe, removeEvent, select, useAtlas } from './store';

const R = 27, C = 2 * Math.PI * R;
/** One ring per event, standing on the globe where it happens. Turn it to change how hard the event bites. */
export function Dials() {
  const { snap, world: w, review } = useAtlas(), root = useRef<HTMLDivElement>(null), ev = snap!.events;
  const spot = (e: SimEvent) => e.passage != null ? getGlobe()!.marks.gates[e.passage] : e.gateway != null ? w!.gateways[e.gateway] : e.area != null ? w!.areas[e.area] : e.to ? w!.areas[e.to[0]] : null;
  useEffect(() => {
    const g = getGlobe(); if (!g) return; const tick = () => { const k = root.current?.children; if (!k) return; const used: [number, number][] = []; for (let i = 0; i < k.length; i++) { const el = k[i] as HTMLElement, p = g.screen(+el.dataset.lon!, +el.dataset.lat!), W = innerWidth, H = innerHeight; const hide = !p || g.ctl.ride || p.x < (W < 860 ? 36 : 122) || p.x > W - (W >= 860 && useAtlas.getState().drawer ? 410 : 36) || p.y < 60 || p.y > H - 90; el.classList.toggle('on', !hide); if (hide || !p) continue; let y = p.y - 78; while (used.some((u) => Math.abs(u[0] - p.x) < 74 && Math.abs(u[1] - y) < 74)) y -= 78; if (y < (W < 860 ? 142 : 96)) y = p.y + 78; used.push([p.x, y]); el.style.transform = `translate(${p.x.toFixed(1)}px,${y.toFixed(1)}px)`; el.style.setProperty('--stem', `${(p.y - y).toFixed(0)}px`); el.classList.toggle('below', y > p.y); } }; g.overlays.add(tick); return () => { g.overlays.delete(tick); };
  }, []);
  return <div className="dials" ref={root}>{ev.map((e) => { const p = spot(e); return p && <Dial key={e.id} e={e} lon={p.lon} lat={p.lat} locked={review != null} />; })}</div>;
}
function Dial({ e, lon, lat, locked }: { e: SimEvent; lon: number; lat: number; locked: boolean }) {
  const max = e.kind === 'tariff' ? 1.5 : 1, [v, setV] = useState(e.severity), ref = useRef<HTMLDivElement>(null), held = useRef(false), last = useRef(0), day = useAtlas((s) => s.snap!.day); useEffect(() => { if (!held.current) setV(e.severity); }, [e.severity]);
  const reopen = useAtlas(s => s.suez?.shot === 'map' && e.passage != null && s.world?.net.passages[e.passage]?.id === 'suez');
  const at = (x: PE) => { const r = ref.current!.getBoundingClientRect(), a = (Math.atan2(x.clientX - r.left - r.width / 2, -(x.clientY - r.top - r.height / 2)) / (2 * Math.PI) + 1) % 1; let f = a; if (last.current > 0.8 && a < 0.25) f = 1; else if (last.current < 0.2 && a > 0.75) f = 0; if (f === a) last.current = a; return Math.max(0.05, Math.round(f * max * 20) / 20); };
  const commit = (n: number) => { if (Math.abs(n - e.severity) > 0.004) editEvent(e.id, { severity: n }); }, key = (d: number) => { const n = Math.max(0.05, Math.min(max, Math.round((v + d) * 20) / 20)); setV(n); commit(n); }, f = v / max, left = e.duration == null ? '' : `${Math.max(0, Math.ceil(e.start + e.duration - day))} d left`;
  const go = () => e.passage != null ? select({ kind: 'passage', passage: e.passage }) : e.gateway != null ? select({ kind: 'port', port: e.gateway }) : useAtlas.setState({ drawer: true });
  return (<div className={`dial ${locked ? 'locked' : ''}`} data-lon={lon} data-lat={lat}><div className="ring" ref={ref} role="slider" tabIndex={locked ? -1 : 0} aria-disabled={locked} aria-label={`${e.label}: strength`} aria-valuemin={5} aria-valuemax={max * 100} aria-valuenow={Math.round(v * 100)} title={locked ? 'Recorded strength' : 'Turn to change the strength'}
    onPointerDown={(x) => { if (locked) return; held.current = true; last.current = f; x.currentTarget.setPointerCapture(x.pointerId); setV(at(x)); }} onPointerCancel={() => { held.current = false; setV(e.severity); }} onPointerMove={(x) => !locked && held.current && setV(at(x))} onPointerUp={(x) => { if (held.current) { held.current = false; if (!locked) commit(at(x)); } }}
    onKeyDown={(x) => { if (locked) return; if (x.key === 'ArrowUp' || x.key === 'ArrowRight') { key(0.05); x.preventDefault(); } else if (x.key === 'ArrowDown' || x.key === 'ArrowLeft') { key(-0.05); x.preventDefault(); } else if (x.key === 'Delete') removeEvent(e.id); }}>
    <svg viewBox="0 0 68 68" aria-hidden><circle cx="34" cy="34" r={R} className="rail" /><circle cx="34" cy="34" r={R} className="val" strokeDasharray={`${C * f} ${C}`} transform="rotate(-90 34 34)" /><circle r="4.5" className="knob" cx={34 + R * Math.sin(f * 2 * Math.PI)} cy={34 - R * Math.cos(f * 2 * Math.PI)} /></svg><b>{Math.round(v * 100)}<small>%</small></b></div>
    <div className="cap"><button onClick={go}>{e.label}</button>{left && <span>{left}</span>}</div>{!locked && <button className={reopen ? 'end reopen' : 'end'} onClick={() => removeEvent(e.id)} aria-label={reopen ? 'Reopen Suez' : `End ${e.label}`}>{reopen ? 'Reopen' : 'End'}</button>}</div>);
}
