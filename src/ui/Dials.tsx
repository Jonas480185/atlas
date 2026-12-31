import { useEffect, useRef, useState, type PointerEvent as PE } from 'react';
import type { SimEvent } from '../sim/events';
import { editEvent, getGlobe, removeEvent, select, showOverlay, useAtlas } from './store';
import { activeName, daysLeft } from './interventions';
import { shortView } from './layout';

const R = 26, C = 2 * Math.PI * R;
const labels: Record<SimEvent['kind'], [string, string]> = {
  passage: ['Traffic stopped', 'Reopen'],
  port: ['Traffic stopped', 'Reopen port'],
  blockade: ['Blockade strength', 'Lift blockade'],
  tariff: ['Import tariff', 'Lift tariff'],
  embargo: ['Trade blocked', 'Lift embargo'],
  output: ['Capacity cut', 'End lockdown'],
};

/** Lay the dial and its controls out as one unit. Prefer above the location,
 * fall back below, then try the opposite side. If the screen fills up, the
 * event log still offers every control, including for off-globe locations. */
export function Dials() {
  const events = useAtlas(s => s.snap!.events), w = useAtlas(s => s.world)!;
  const locked = useAtlas(s => s.review != null);
  const root = useRef<HTMLDivElement>(null);
  const spot = (e: SimEvent) => e.passage != null ? getGlobe()!.marks.gates[e.passage]
    : e.gateway != null ? w.gateways[e.gateway] : e.area != null ? w.areas[e.area] : e.to ? w.areas[e.to[0]] : null;
  useEffect(() => {
    const g = getGlobe();
    if (!g) return;
    const tick = () => {
      const nodes = root.current?.children;
      if (!nodes?.length) return;
      const s = useAtlas.getState();
      const short = shortView(), phone = innerWidth < 860 && !short, wide = innerWidth >= 980 && !short;
      const rails = wide && !s.scene;
      const left = phone || s.scene && short ? 6 : short ? 135 : rails ? Math.max(196, Math.min(260, innerWidth * .163)) + 14 : 170;
      const right = innerWidth - (phone ? 6 : s.drawer || s.overlay === 'log' ? 390 : short ? 225
        : rails ? Math.max(330, Math.min(508, innerWidth * .295))
        : s.scene ? Math.max(250, Math.min(360, innerWidth * .217)) : 8);
      const top = short ? 44 : phone ? 152 : wide ? 96 : 104;
      const bottom = innerHeight - (short ? 64 : phone ? s.scene ? 228 : 171 : 102);
      for (let i = nodes.length - 1; i >= 0; i--) {
        const el = nodes[i] as HTMLElement, p = g.screen(+el.dataset.lon!, +el.dataset.lat!);
        const hidden = phone && (s.drawer || s.overlay === 'log') || s.scene &&
          (s.scene.shot !== 'map' || s.scene.detour && (short || nodes.length > 1 || phone && innerHeight < 750));
        if (!p || g.ctl.ride || s.tool || hidden || p.x < left + 35 || p.x > right - 35 || p.y < 48 || p.y > innerHeight - 80) {
          el.classList.remove('on');
          continue;
        }
        // On a short screen put the Suez dial west of the African coast.
        const x = Math.max(74, p.x - innerHeight * .52);
        const side = short && p.x >= 140 && p.y >= 82 && p.y < innerHeight - 176 && el.dataset.reopen === 'true'
          && g.reserveDial(x - 70, p.y - 36, x + 70, p.y + 105);
        el.classList.toggle('side', side);
        if (side) {
          el.classList.add('on');
          el.classList.remove('left', 'below');
          el.style.transform = `translate(${x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
          el.style.setProperty('--stem', `${(p.x - x).toFixed(0)}px`);
          continue;
        }
        const width = +el.dataset.width!;
        let shown = false;
        for (const offset of [-78, 78, -154, 154]) {
          const y = p.y + offset;
          if (y - 35 < top || y + 35 > bottom) continue;
          // Keep the control away from the highlighted ship east of Suez.
          const west = !!s.scene && offset > 0;
          for (const flip of [west, !west]) {
            const l = p.x - (flip ? width : 36), r = p.x + (flip ? 36 : width);
            if (l < left || r > right || !g.reserveDial(l, y - 38, r, y + 38)) continue;
            el.style.transform = `translate(${p.x.toFixed(1)}px,${y.toFixed(1)}px)`;
            el.style.setProperty('--stem', `${-offset}px`);
            el.classList.toggle('below', offset > 0);
            el.classList.toggle('left', flip);
            shown = true;
            break;
          }
          if (shown) break;
        }
        el.classList.toggle('on', shown);
      }
    };
    g.overlays.add(tick);
    return () => { g.overlays.delete(tick); };
  }, []);
  return <div className="dials" ref={root}>{events.map(e => {
    const p = spot(e);
    return p && <Dial key={e.id} e={e} lon={p.lon} lat={p.lat} locked={locked} multi={events.length > 1} />;
  })}</div>;
}

function Dial({ e, lon, lat, locked, multi }: { e: SimEvent; lon: number; lat: number; locked: boolean; multi: boolean }) {
  const w = useAtlas(s => s.world)!, name = activeName(w, e);
  const [measure, action] = labels[e.kind];
  const end = e.kind === 'output' && !name.startsWith('Lockdown') ? 'Restore output' : action;
  const caption = multi ? name : measure;
  const max = e.kind === 'tariff' ? 1.5 : 1, [v, setV] = useState(e.severity);
  const ref = useRef<HTMLDivElement>(null), held = useRef(false), last = useRef(0);
  const day = useAtlas(s => s.snap!.day), left = daysLeft(e, day);
  useEffect(() => { if (!held.current) setV(e.severity); }, [e.severity]);
  const reopen = useAtlas(s => s.scene?.shot === 'map' && s.scene.id === e.id);
  const at = (x: PE) => {
    const r = ref.current!.getBoundingClientRect();
    const a = (Math.atan2(x.clientX - r.left - r.width / 2, -(x.clientY - r.top - r.height / 2)) / (2 * Math.PI) + 1) % 1;
    let f = a;
    if (last.current > .8 && a < .25) f = 1;
    else if (last.current < .2 && a > .75) f = 0;
    else last.current = a;
    return Math.max(.05, Math.round(f * max * 20) / 20);
  };
  const commit = (n: number) => { if (Math.abs(n - e.severity) > .004) editEvent(e.id, { severity: n }); };
  const change = (d: number) => {
    const n = Math.max(.05, Math.min(max, Math.round((v + d) * 20) / 20));
    setV(n); commit(n);
  };
  const f = v / max;
  const go = () => {
    if (e.passage != null) select({ kind: 'passage', passage: e.passage });
    else if (e.gateway != null) select({ kind: 'port', port: e.gateway });
    else showOverlay('log');
  };
  const width = multi ? 210 : e.kind === 'passage' || e.kind === 'port' ? 148 : 60 + Math.max(76, caption.length * 6.35);
  return <div className={`dial ${locked ? 'locked' : ''}`} data-reopen={reopen} data-lon={lon} data-lat={lat} data-width={width}>
    <div className="ring" ref={ref} role={locked ? "img" : "slider"} tabIndex={locked ? -1 : 0} aria-disabled={locked} aria-label={`${name}: ${measure}${locked ? ' ' + Math.round(v * 100) + '%' : ''}`}
      aria-valuemin={locked ? undefined : 5} aria-valuemax={locked ? undefined : max * 100}
      aria-valuenow={locked ? undefined : Math.round(v * 100)} aria-valuetext={locked ? undefined : `${Math.round(v * 100)}%`}
      title={locked ? 'Recorded strength' : 'Turn to change the strength'}
      onPointerDown={x => {
        if (locked || !x.isPrimary || x.button !== 0) return;
        held.current = true; last.current = f;
        x.currentTarget.setPointerCapture(x.pointerId);
        setV(at(x));
      }}
      onPointerCancel={() => { held.current = false; setV(e.severity); }}
      onPointerMove={x => !locked && held.current && x.isPrimary && setV(at(x))}
      onPointerUp={x => { if (held.current && x.isPrimary) { held.current = false; if (!locked) commit(at(x)); } }}
      onKeyDown={x => {
        if (locked) return;
        if (x.key === 'ArrowUp' || x.key === 'ArrowRight') { change(.05); x.preventDefault(); }
        else if (x.key === 'ArrowDown' || x.key === 'ArrowLeft') { change(-.05); x.preventDefault(); }
        else if (x.key === 'Delete') removeEvent(e.id);
      }}>
      <svg viewBox="0 0 68 68" aria-hidden="true">
        <circle cx="34" cy="34" r="31" className="calibration" pathLength="40" strokeDasharray=".22 .78" />
        <circle cx="34" cy="34" r={R} className="rail" />
        <circle cx="34" cy="34" r={R} className="val" strokeDasharray={`${C * f} ${C}`} transform="rotate(-90 34 34)" />
        <circle r="4.25" className="knob" cx={34 + R * Math.sin(f * 2 * Math.PI)} cy={34 - R * Math.cos(f * 2 * Math.PI)} />
      </svg>
      <b>{Math.round(v * 100)}<small>%</small></b>
    </div>
    <div className="cap">
      <button onClick={go} aria-label={`Inspect ${name}`} title={name}>{caption}</button>
      {locked ? <span>{left == null ? 'Open-ended' : `${left} days left`}</span>
        : <button className="end" onClick={() => removeEvent(e.id)} aria-label={reopen && e.passage != null ? `Reopen ${w.net.passages[e.passage].name}` : `End ${name}`}>{end}</button>}
    </div>
  </div>;
}
