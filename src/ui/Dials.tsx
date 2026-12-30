import { useEffect, useRef, useState, type PointerEvent as PE } from 'react';
import type { SimEvent } from '../sim/events';
import { editEvent, getGlobe, removeEvent, select, useAtlas } from './store';
import { activeName } from './interventions';
import { shortView } from './layout';

const R = 27, C = 2 * Math.PI * R;
/** One ring per event, standing on the globe where it happens. Turn it to change how hard the event bites. */
export function Dials() {
  const { snap, world: w, review } = useAtlas(), root = useRef<HTMLDivElement>(null), ev = snap!.events;
  const spot = (e: SimEvent) => e.passage != null ? getGlobe()!.marks.gates[e.passage] : e.gateway != null ? w!.gateways[e.gateway] : e.area != null ? w!.areas[e.area] : e.to ? w!.areas[e.to[0]] : null;
  useEffect(() => {
    const g = getGlobe();
    if (!g) return;
    const tick = () => {
      const nodes = root.current?.children;
      if (!nodes?.length) return;
      const used: [number, number][] = [], narrow = innerWidth < 860;
      const short = shortView(), left = narrow || short ? 0 : 86, right = innerWidth - (!narrow && useAtlas.getState().drawer ? 374 : 0);
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i] as HTMLElement, p = g.screen(+el.dataset.lon!, +el.dataset.lat!);
        const hide = !p || g.ctl.ride || p.x < left + 36 || p.x > right - 36 || p.y < 60 || p.y > innerHeight - 90;
        el.classList.toggle('on', !hide);
        if (hide || !p) continue;
        // Move the dial to the left margin instead of covering the route down
        // the African coast on short screens.
        const side = short && p.x >= 135 && p.y >= 82 && p.y < innerHeight - 200 && el.dataset.reopen === 'true';
        el.classList.toggle('side', side);
        if (side) {
          const x = Math.max(50, p.x - innerHeight * .52);
          used.push([x, p.y]);
          g.dialBounds.push([x - 50, p.y - 36, x + 50, p.y + 128]);
          el.classList.remove('left', 'below');
          el.style.transform = `translate(${x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
          el.style.setProperty('--stem', `${(p.x - x).toFixed(0)}px`);
          continue;
        }
        let y = p.y - 78;
        while (used.some(([x0, y0]) => Math.abs(x0 - p.x) < 74 && Math.abs(y0 - y) < 74)) y -= 78;
        if (y < (narrow ? 142 : 96)) y = p.y + 78;
        used.push([p.x, y]);
        const width = +el.dataset.width!, below = y > p.y;
        const flip = (right - p.x < width && p.x - left > right - p.x) ||
          (narrow && below && !!useAtlas.getState().suez && p.x > 145);
        // Keep place names away from the severity ring and its label. This
        // does not require measuring or laying out each label on every frame.
        g.dialBounds.push([p.x - (flip ? width : 36), y - 36, p.x + (flip ? 36 : width), y + 49]);
        el.style.transform = `translate(${p.x.toFixed(1)}px,${y.toFixed(1)}px)`;
        el.style.setProperty('--stem', `${(p.y - y).toFixed(0)}px`);
        el.classList.toggle('below', below);
        el.classList.toggle('left', flip);
      }
    };
    g.overlays.add(tick);
    return () => { g.overlays.delete(tick); };
  }, []);
  return <div className="dials" ref={root}>{ev.map((e) => { const p = spot(e); return p && <Dial key={e.id} e={e} lon={p.lon} lat={p.lat} locked={review != null} />; })}</div>;
}
function Dial({ e, lon, lat, locked }: { e: SimEvent; lon: number; lat: number; locked: boolean }) {
  const name = activeName(useAtlas(s => s.world)!, e);
  const max = e.kind === 'tariff' ? 1.5 : 1, [v, setV] = useState(e.severity), ref = useRef<HTMLDivElement>(null), held = useRef(false), last = useRef(0), day = useAtlas((s) => s.snap!.day); useEffect(() => { if (!held.current) setV(e.severity); }, [e.severity]);
  const reopen = useAtlas(s => s.suez?.shot === 'map' && e.passage != null && s.world?.net.passages[e.passage]?.id === 'suez');
  const at = (x: PE) => { const r = ref.current!.getBoundingClientRect(), a = (Math.atan2(x.clientX - r.left - r.width / 2, -(x.clientY - r.top - r.height / 2)) / (2 * Math.PI) + 1) % 1; let f = a; if (last.current > 0.8 && a < 0.25) f = 1; else if (last.current < 0.2 && a > 0.75) f = 0; if (f === a) last.current = a; return Math.max(0.05, Math.round(f * max * 20) / 20); };
  const commit = (n: number) => { if (Math.abs(n - e.severity) > 0.004) editEvent(e.id, { severity: n }); }, key = (d: number) => { const n = Math.max(0.05, Math.min(max, Math.round((v + d) * 20) / 20)); setV(n); commit(n); }, f = v / max, left = e.duration == null ? '' : `${Math.max(0, Math.ceil(e.start + e.duration - day))} d left`;
  const go = () => e.passage != null ? select({ kind: 'passage', passage: e.passage }) : e.gateway != null ? select({ kind: 'port', port: e.gateway }) : useAtlas.setState({ drawer: true });
  return (<div className={`dial ${locked ? 'locked' : ''}`} data-reopen={reopen} data-lon={lon} data-lat={lat} data-width={Math.max(120, 52 + name.length * 7.3)}><div className="ring" ref={ref} role="slider" tabIndex={locked ? -1 : 0} aria-disabled={locked} aria-label={`${name}: strength`} aria-valuemin={5} aria-valuemax={max * 100} aria-valuenow={Math.round(v * 100)} title={locked ? 'Recorded strength' : 'Turn to change the strength'}
    onPointerDown={(x) => { if (locked) return; held.current = true; last.current = f; x.currentTarget.setPointerCapture(x.pointerId); setV(at(x)); }} onPointerCancel={() => { held.current = false; setV(e.severity); }} onPointerMove={(x) => !locked && held.current && setV(at(x))} onPointerUp={(x) => { if (held.current) { held.current = false; if (!locked) commit(at(x)); } }}
    onKeyDown={(x) => { if (locked) return; if (x.key === 'ArrowUp' || x.key === 'ArrowRight') { key(0.05); x.preventDefault(); } else if (x.key === 'ArrowDown' || x.key === 'ArrowLeft') { key(-0.05); x.preventDefault(); } else if (x.key === 'Delete') removeEvent(e.id); }}>
    <svg viewBox="0 0 68 68" aria-hidden><circle cx="34" cy="34" r={R} className="rail" /><circle cx="34" cy="34" r={R} className="val" strokeDasharray={`${C * f} ${C}`} transform="rotate(-90 34 34)" /><circle r="4.5" className="knob" cx={34 + R * Math.sin(f * 2 * Math.PI)} cy={34 - R * Math.cos(f * 2 * Math.PI)} /></svg><b>{Math.round(v * 100)}<small>%</small></b></div>
    <div className="cap"><button onClick={go}>{name}</button>{left && <span>{left}</span>}</div>{!locked && <button className={reopen ? 'end reopen' : 'end'} onClick={() => removeEvent(e.id)} aria-label={reopen ? 'Reopen Suez' : `End ${name}`}>{reopen ? 'Reopen' : 'End'}</button>}</div>);
}
